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
  if (req.auth?.role === 'student') {
    const student = await Student.findOne(tenantFilter(req, { _id: req.auth.id })).select('email');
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
    if (!departmentId) {
      return res.status(200).json({
        success: true,
        admission: null,
        offerings: [],
        message: 'The accepted admission has no department linked'
      });
    }
    query.status = 'open';
    query.programme = {
      $in: await Programme.distinct(
        '_id',
        tenantFilter(req, { department: departmentId })
      )
    };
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
      course: admission.course
    } : null,
    offerings
  });
};

const registerForOffering = async (req, res) => {
  try {
    const { offering, units } = req.body;
    if (!offering) return res.status(400).json({ success: false, message: 'Course offering is required' });

    const student = await Student.findOne(tenantFilter(req, { _id: req.auth.id })).select('email');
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
      units: units ?? 3,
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
