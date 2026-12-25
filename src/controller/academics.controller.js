const AcademicSession = require('../models/academic-session.schema');
const Semester = require('../models/semester.schema');
const Programme = require('../models/programme.schema');
const CourseOffering = require('../models/course-offering.schema');
const CourseRegistration = require('../models/course-registration.schema');
const Course = require('../models/course.schema');
const Faculty = require('../models/faculty.schema');
const Department = require('../models/department.schema');
const Student = require('../models/student.schema');
const { tenantFilter } = require('../middlewares/tenant');
const { findAcceptedAdmission } = require('../services/student-admission');
const { programmeMatchesAdmission } = require('../services/academic-eligibility');
const {
  CourseCurriculumError,
  normalizeCurriculumCourse,
  validateCurriculumReferences,
  validatePrerequisiteCourses
} = require('../services/course-curriculum');

const resolveAdmissionProgramme = async (req, admission, departmentId) => {
  const programmes = await Programme.find(tenantFilter(req, {
    department: departmentId,
    isActive: true
  })).select('_id name code');
  const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const choice = normalize(admission.course);
  const exact = programmes.filter(programme =>
    normalize(programme.name) === choice || normalize(programme.code) === choice
  );
  if (exact.length === 1) return exact[0];
  const related = programmes.filter(programme => {
    const name = normalize(programme.name);
    return choice && (name.includes(choice) || choice.includes(name));
  });
  if (related.length === 1) return related[0];
  return programmes.length === 1 ? programmes[0] : null;
};

const listCurriculumCourses = async (req, res) => {
  try {
    const query = tenantFilter(req, {
      department: { $exists: true, $ne: null },
      programme: { $exists: true, $ne: null }
    });
    let admission = null;
    let currentLevel = null;

    if (req.auth.role === 'student') {
      const student = await Student.findOne(tenantFilter(req, { _id: req.auth.id })).select('email currentLevel');
      if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
      admission = await findAcceptedAdmission(req, student.email);
      if (!admission) {
        return res.status(200).json({
          success: true,
          courses: [],
          admission: null,
          message: 'An accepted admission is required to view the course curriculum'
        });
      }
      const departmentId = admission.departmentId?._id || admission.departmentId;
      currentLevel = student.currentLevel || admission.admissionLevel;
      if (!departmentId || !currentLevel) {
        return res.status(200).json({
          success: true,
          courses: [],
          admission: { department: admission.departmentId, level: currentLevel },
          message: 'Your department or current level is not assigned. Contact the registrar.'
        });
      }
      const programme = await resolveAdmissionProgramme(req, admission, departmentId);
      if (!programme) {
        return res.status(200).json({
          success: true,
          courses: [],
          admission: { department: admission.departmentId, level: currentLevel },
          message: 'The admitted programme is not linked to an academic programme. Ask the school administrator to configure it.'
        });
      }
      query.department = departmentId;
      query.programme = programme._id;
      query.level = currentLevel;
      query.isActive = true;
    } else {
      if (req.query.department) query.department = req.query.department;
      if (req.query.level) query.level = req.query.level;
      if (req.query.semester) {
        const semester = Number(req.query.semester);
        if (![1, 2].includes(semester)) {
          return res.status(400).json({ success: false, message: 'Semester must be 1 or 2' });
        }
        query.semester = semester;
      }
      if (req.query.includeInactive !== 'true') query.isActive = true;
    }

    const courses = await Course.find(query)
      .populate('department', 'name departmentId')
      .populate('programme', 'name code durationSemesters')
      .sort({ level: 1, semester: 1, courseId: 1 });

    return res.status(200).json({
      success: true,
      courses,
      admission: admission ? {
        department: admission.departmentId,
        level: currentLevel,
        programme: admission.course
      } : undefined
    });
  } catch (error) {
    console.error('Failed to list curriculum courses:', error);
    return res.status(500).json({ success: false, message: 'Failed to load curriculum courses' });
  }
};

const createCurriculumCourse = async (req, res) => {
  try {
    const data = normalizeCurriculumCourse(req.body || {});
    await validateCurriculumReferences(req, data);
    await validatePrerequisiteCourses(req, data);
    const exists = await Course.exists(tenantFilter(req, { courseId: data.courseId }));
    if (exists) return res.status(409).json({ success: false, message: 'Course code already exists in this school' });
    const course = await Course.create({ ...data, tenant: req.tenantId, isActive: true });
    return res.status(201).json({ success: true, course });
  } catch (error) {
    console.error('Failed to create curriculum course:', error);
    if (error instanceof CourseCurriculumError || error.statusCode) {
      return res.status(error.statusCode || 400).json({ success: false, message: error.message });
    }
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'Course code already exists in this school' });
    return res.status(500).json({ success: false, message: 'Failed to create curriculum course' });
  }
};

const updateCurriculumCourse = async (req, res) => {
  try {
    const course = await Course.findOne(tenantFilter(req, { _id: req.params.courseId }));
    if (!course) return res.status(404).json({ success: false, message: 'Course not found' });
    if (!course.department || !course.programme) {
      return res.status(409).json({ success: false, message: 'This course is not a curriculum course' });
    }

    const data = normalizeCurriculumCourse(req.body || {}, course);
    await validateCurriculumReferences(req, data);
    await validatePrerequisiteCourses(req, data);
    Object.assign(course, data);
    await course.save();
    return res.status(200).json({ success: true, course });
  } catch (error) {
    console.error('Failed to update curriculum course:', error);
    if (error instanceof CourseCurriculumError || error.statusCode) {
      return res.status(error.statusCode || 400).json({ success: false, message: error.message });
    }
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'Course code already exists in this school' });
    return res.status(500).json({ success: false, message: 'Failed to update curriculum course' });
  }
};

const deactivateCurriculumCourse = async (req, res) => {
  try {
    const course = await Course.findOne(tenantFilter(req, { _id: req.params.courseId }));
    if (!course) return res.status(404).json({ success: false, message: 'Course not found' });
    if (!course.department || !course.programme) {
      return res.status(409).json({ success: false, message: 'This course is not a curriculum course' });
    }
    course.isActive = false;
    await course.save();
    return res.status(200).json({ success: true, course });
  } catch (error) {
    console.error('Failed to deactivate curriculum course:', error);
    return res.status(500).json({ success: false, message: 'Failed to deactivate curriculum course' });
  }
};

const createAcademicSession = async (req, res) => {
  try {
    const { name, code, startDate, endDate, status } = req.body;
    if (!name || !code || !startDate || !endDate) {
      return res.status(400).json({ success: false, message: 'Name, code, start date, and end date are required' });
    }
    if (new Date(endDate) <= new Date(startDate)) {
      return res.status(400).json({ success: false, message: 'End date must be after start date' });
    }
    const session = await AcademicSession.create({
      tenant: req.tenantId,
      name,
      code,
      startDate,
      endDate,
      status,
      isActive: status === 'active'
    });
    res.status(201).json({ success: true, session });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'Academic session code already exists' });
    res.status(500).json({ success: false, message: 'Failed to create academic session' });
  }
};

const listAcademicSessions = async (req, res) => {
  const sessions = await AcademicSession.find(tenantFilter(req)).sort({ startDate: -1 });
  res.status(200).json({ success: true, sessions });
};

const createSemester = async (req, res) => {
  try {
    const { academicSession, name, code, startDate, endDate, status } = req.body;
    if (!academicSession || !name || !code || !startDate || !endDate) {
      return res.status(400).json({ success: false, message: 'Session, name, code, start date, and end date are required' });
    }
    const session = await AcademicSession.findOne(tenantFilter(req, { _id: academicSession }));
    if (!session) return res.status(404).json({ success: false, message: 'Academic session not found' });

    const semester = await Semester.create({
      tenant: req.tenantId,
      academicSession,
      name,
      code,
      startDate,
      endDate,
      status
    });
    res.status(201).json({ success: true, semester });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'Semester code already exists in this session' });
    res.status(500).json({ success: false, message: 'Failed to create semester' });
  }
};

const listSemesters = async (req, res) => {
  const query = tenantFilter(req);
  if (req.query.academicSession) query.academicSession = req.query.academicSession;
  const semesters = await Semester.find(query).populate('academicSession', 'name code').sort({ startDate: -1 });
  res.status(200).json({ success: true, semesters });
};

const createProgramme = async (req, res) => {
  try {
    const { faculty, department, name, code, level, durationSemesters } = req.body;
    if (!faculty || !department || !name || !code || !level || !durationSemesters) {
      return res.status(400).json({ success: false, message: 'Faculty, department, name, code, level, and duration are required' });
    }
    const [facultyRecord, departmentRecord] = await Promise.all([
      Faculty.findOne(tenantFilter(req, { _id: faculty })),
      Department.findOne(tenantFilter(req, { _id: department }))
    ]);
    if (!facultyRecord || !departmentRecord) {
      return res.status(404).json({ success: false, message: 'Faculty or department not found' });
    }
    if (String(departmentRecord.faculty) !== String(faculty)) {
      return res.status(400).json({ success: false, message: 'Department does not belong to the selected faculty' });
    }

    const programme = await Programme.create({
      tenant: req.tenantId,
      faculty,
      department,
      name,
      code,
      level,
      durationSemesters
    });
    res.status(201).json({ success: true, programme });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'Programme code already exists' });
    res.status(500).json({ success: false, message: 'Failed to create programme' });
  }
};

const listProgrammes = async (req, res) => {
  const query = tenantFilter(req);
  if (req.auth.role === 'student') {
    const student = await Student.findOne(tenantFilter(req, { _id: req.auth.id })).select('email');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const admission = await findAcceptedAdmission(req, student.email);
    const departmentId = admission?.departmentId?._id || admission?.departmentId;
    if (!departmentId) return res.status(200).json({ success: true, programmes: [] });
    query.department = departmentId;
  }
  const programmes = await Programme.find(query)
    .populate('faculty', 'name facultyId')
    .populate('department', 'name departmentId')
    .sort({ name: 1 });
  res.status(200).json({ success: true, programmes });
};

const createCourseOffering = async (req, res) => {
  try {
    const { course, programme, academicSession, semester, lecturer, capacity, status } = req.body;
    if (!course || !programme || !academicSession || !semester || !capacity) {
      return res.status(400).json({ success: false, message: 'Course, programme, session, semester, and capacity are required' });
    }
    const filter = tenantFilter(req);
    const [courseRecord, programmeRecord, sessionRecord, semesterRecord] = await Promise.all([
      Course.findOne({ ...filter, _id: course }),
      Programme.findOne({ ...filter, _id: programme }),
      AcademicSession.findOne({ ...filter, _id: academicSession }),
      Semester.findOne({ ...filter, _id: semester, academicSession })
    ]);
    if (!courseRecord || !programmeRecord || !sessionRecord || !semesterRecord) {
      return res.status(404).json({ success: false, message: 'Course, programme, session, or semester not found' });
    }
    if (courseRecord.isActive === false) {
      return res.status(409).json({ success: false, message: 'Deactivated courses cannot be offered' });
    }
    if (courseRecord.department && String(courseRecord.department) !== String(programmeRecord.department)) {
      return res.status(400).json({ success: false, message: 'Course does not belong to the selected programme department' });
    }
    if (courseRecord.department && !courseRecord.programme) {
      return res.status(400).json({ success: false, message: 'Curriculum courses must be assigned to a programme before they can be offered' });
    }
    if (courseRecord.programme && String(courseRecord.programme) !== String(programmeRecord._id)) {
      return res.status(400).json({ success: false, message: 'Course is assigned to a different programme' });
    }

    const offering = await CourseOffering.create({
      tenant: req.tenantId,
      course,
      programme,
      academicSession,
      semester,
      lecturer: lecturer || null,
      capacity,
      status
    });
    res.status(201).json({ success: true, offering });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'This course offering already exists' });
    res.status(500).json({ success: false, message: 'Failed to create course offering' });
  }
};

const listCourseOfferings = async (req, res) => {
  const query = tenantFilter(req);
  let admission = null;
  let currentLevel = null;
  if (req.auth?.role === 'student') {
    const student = await Student.findOne(tenantFilter(req, { _id: req.auth.id })).select('email currentLevel');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    admission = await findAcceptedAdmission(req, student.email);
    if (!admission) {
      return res.status(200).json({
        success: true,
        admission: null,
        offerings: [],
        message: 'No accepted admission is linked to this student account'
      });
    }
    const departmentId = admission.departmentId?._id || admission.departmentId;
    currentLevel = student.currentLevel || admission.admissionLevel;
    if (!currentLevel) {
      return res.status(200).json({
        success: true,
        admission: { department: admission.departmentId, level: null },
        offerings: [],
        message: 'Your current academic level is not assigned. Contact the registrar.'
      });
    }
    if (!departmentId) {
      return res.status(200).json({
        success: true,
        admission: null,
        offerings: [],
        message: 'The accepted admission has no department linked'
      });
    }
    const admittedProgramme = await resolveAdmissionProgramme(req, admission, departmentId);
    if (!admittedProgramme) {
      return res.status(200).json({
        success: true,
        admission: { department: admission.departmentId, level: currentLevel },
        offerings: [],
        message: 'The admitted programme is not linked to an academic programme. Ask the school administrator to configure it.'
      });
    }
    query.status = 'open';
    query.course = {
      $in: await Course.distinct('_id', tenantFilter(req, {
        department: departmentId,
        programme: admittedProgramme._id,
        level: currentLevel,
        isActive: true
      }))
    };
    query.programme = admittedProgramme._id;
  } else if (req.query.status) {
    query.status = req.query.status;
  }
  if (req.query.semester) query.semester = req.query.semester;
  const offerings = await CourseOffering.find(query)
    .populate('course', 'courseId name description')
    .populate({
      path: 'programme',
      select: 'name code department',
      populate: { path: 'department', select: 'name departmentId' }
    })
    .populate('academicSession', 'name code')
    .populate('semester', 'name code')
    .populate('lecturer', 'firstName lastName email')
    .sort({ createdAt: -1 });
  res.status(200).json({
    success: true,
    admission: admission ? {
      faculty: admission.facultyId,
      department: admission.departmentId,
      course: admission.course,
      level: currentLevel
    } : null,
    offerings
  });
};

const registerForOffering = async (req, res) => {
  try {
    const { offering, units } = req.body;
    if (!offering) return res.status(400).json({ success: false, message: 'Course offering is required' });

    const student = await Student.findOne(tenantFilter(req, { _id: req.auth.id })).select('email currentLevel');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const admission = await findAcceptedAdmission(req, student.email);
    if (!admission) {
      return res.status(403).json({ success: false, message: 'An accepted admission is required to register for courses' });
    }

    const offeringRecord = await CourseOffering.findOne(
      tenantFilter(req, { _id: offering, status: 'open' })
    ).populate('programme', 'department');
    if (!offeringRecord) return res.status(404).json({ success: false, message: 'Open course offering not found' });
    if (!programmeMatchesAdmission(offeringRecord.programme, admission)) {
      return res.status(403).json({ success: false, message: 'This course is outside your admitted department' });
    }
    const departmentId = admission.departmentId?._id || admission.departmentId;
    const admittedProgramme = await resolveAdmissionProgramme(req, admission, departmentId);
    if (!admittedProgramme || String(offeringRecord.programme._id) !== String(admittedProgramme._id)) {
      return res.status(403).json({ success: false, message: 'This course is outside your admitted programme' });
    }
    const course = await Course.findOne(tenantFilter(req, {
      _id: offeringRecord.course,
      department: departmentId,
      programme: admittedProgramme._id,
      level: student.currentLevel || admission.admissionLevel,
      isActive: true
    }));
    if (!course || !(student.currentLevel || admission.admissionLevel)) {
      return res.status(403).json({ success: false, message: 'This course is not available for your admitted department and current level' });
    }
    const existingCount = await CourseRegistration.countDocuments(tenantFilter(req, {
      offering: offeringRecord._id,
      status: { $in: ['pending', 'registered'] }
    }));
    if (existingCount >= offeringRecord.capacity) {
      return res.status(409).json({ success: false, message: 'Course offering is full' });
    }

    const registration = await CourseRegistration.create({
      tenant: req.tenantId,
      student: student._id,
      offering: offeringRecord._id,
      academicSession: offeringRecord.academicSession,
      semester: offeringRecord.semester,
      units: course.creditUnits || units || 3,
      status: 'pending'
    });
    res.status(201).json({ success: true, registration });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'Student is already registered for this offering' });
    res.status(500).json({ success: false, message: 'Failed to register for course offering' });
  }
};

const approveCourseRegistration = async (req, res) => {
  try {
    const registration = await CourseRegistration.findOneAndUpdate(
      tenantFilter(req, { _id: req.params.registrationId }),
      { status: 'registered', approvedBy: req.auth.id, approvedAt: new Date() },
      { new: true, runValidators: true }
    );
    if (!registration) return res.status(404).json({ success: false, message: 'Course registration not found' });
    res.status(200).json({ success: true, registration });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to approve course registration' });
  }
};

const listCourseRegistrations = async (req, res) => {
  const query = tenantFilter(req);
  if (req.auth.role === 'student') {
    query.student = req.auth.id;
  } else if (req.query.student) {
    query.student = req.query.student;
  }
  if (req.query.status) query.status = req.query.status;
  const registrations = await CourseRegistration.find(query)
    .populate('student', 'Firstname Lastname email studentId')
    .populate({
      path: 'offering',
      populate: [
        { path: 'course', select: 'courseId name' },
        { path: 'programme', select: 'name code department', populate: { path: 'department', select: 'name' } },
        { path: 'academicSession', select: 'name code' },
        { path: 'semester', select: 'name code' }
      ]
    })
    .populate('academicSession', 'name code')
    .populate('semester', 'name code')
    .sort({ createdAt: -1 });
  res.status(200).json({ success: true, registrations });
};

module.exports = {
  listCurriculumCourses,
  createCurriculumCourse,
  updateCurriculumCourse,
  deactivateCurriculumCourse,
  createAcademicSession,
  listAcademicSessions,
  createSemester,
  listSemesters,
  createProgramme,
  listProgrammes,
  createCourseOffering,
  listCourseOfferings,
  registerForOffering,
  approveCourseRegistration,
  listCourseRegistrations
};
