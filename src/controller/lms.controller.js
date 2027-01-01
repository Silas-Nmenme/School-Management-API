const Attendance = require('../models/attendance.schema');
const Assignment = require('../models/assignment.schema');
const AssignmentSubmission = require('../models/assignment-submission.schema');
const CourseMaterial = require('../models/course-material.schema');
const CourseOffering = require('../models/course-offering.schema');
const CourseRegistration = require('../models/course-registration.schema');
const Student = require('../models/student.schema');
const { tenantFilter } = require('../middlewares/tenant');
const { studentCourseMaterialFilter } = require('../services/course-material-access');

const requireOfferingAccess = async (req, offeringId) => {
  return CourseOffering.findOne(tenantFilter(req, { _id: offeringId }));
};

const recordAttendance = async (req, res) => {
  try {
    const { offering, student, date, status, remarks } = req.body;
    if (!offering || !student || !date || !status) {
      return res.status(400).json({ success: false, message: 'Offering, student, date, and status are required' });
    }
    if (!await requireOfferingAccess(req, offering)) {
      return res.status(404).json({ success: false, message: 'Course offering not found' });
    }
    const studentRecord = await Student.findOne(tenantFilter(req, { _id: student }));
    if (!studentRecord) return res.status(404).json({ success: false, message: 'Student not found' });

    const attendance = await Attendance.findOneAndUpdate(
      tenantFilter(req, { offering, student, date: new Date(date) }),
      {
        tenant: req.tenantId,
        offering,
        student,
        date: new Date(date),
        status,
        remarks,
        recordedBy: req.auth.id
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    res.status(200).json({ success: true, attendance });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to record attendance' });
  }
};

const listAttendance = async (req, res) => {
  const query = tenantFilter(req);
  if (req.query.offering) query.offering = req.query.offering;
  if (req.query.student) query.student = req.query.student;
  if (req.auth.role === 'student') query.student = req.auth.id;
  const attendance = await Attendance.find(query)
    .populate('student', 'Firstname Lastname studentId')
    .populate('offering')
    .sort({ date: -1 });
  res.status(200).json({ success: true, attendance });
};

const createAssignment = async (req, res) => {
  try {
    const { offering, title, instructions, dueAt, maxScore, status } = req.body;
    if (!offering || !title || !instructions || !dueAt) {
      return res.status(400).json({ success: false, message: 'Offering, title, instructions, and due date are required' });
    }
    if (!await requireOfferingAccess(req, offering)) {
      return res.status(404).json({ success: false, message: 'Course offering not found' });
    }
    const assignment = await Assignment.create({
      tenant: req.tenantId,
      offering,
      title,
      instructions,
      dueAt,
      maxScore,
      status,
      createdBy: req.auth.id
    });
    res.status(201).json({ success: true, assignment });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to create assignment' });
  }
};

const listAssignments = async (req, res) => {
  const query = tenantFilter(req);
  if (req.query.offering) query.offering = req.query.offering;
  if (req.auth.role === 'student') {
    query.status = 'published';
    query.offering = {
      $in: await CourseRegistration.distinct('offering', tenantFilter(req, {
        student: req.auth.id,
        status: 'registered'
      }))
    };
  }
  const assignments = await Assignment.find(query)
    .populate({
      path: 'offering',
      populate: [
        { path: 'course', select: 'courseId name description' },
        { path: 'academicSession', select: 'name code' },
        { path: 'semester', select: 'name code' }
      ]
    })
    .sort({ dueAt: 1 });
  res.status(200).json({ success: true, assignments });
};

const submitAssignment = async (req, res) => {
  try {
    const { assignment, text, fileKey } = req.body;
    if (!assignment || (!text && !fileKey)) {
      return res.status(400).json({ success: false, message: 'Assignment and submission content are required' });
    }
    const assignmentRecord = await Assignment.findOne(tenantFilter(req, { _id: assignment, status: 'published' }));
    if (!assignmentRecord) return res.status(404).json({ success: false, message: 'Published assignment not found' });
    if (assignmentRecord.dueAt.getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: 'Assignment deadline has passed' });
    }

    const student = await Student.findOne(tenantFilter(req, { _id: req.auth.id }));
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const registration = await CourseRegistration.findOne(tenantFilter(req, {
      offering: assignmentRecord.offering,
      student: student._id,
      status: 'registered'
    }));
    if (!registration) return res.status(403).json({ success: false, message: 'Student is not registered for this course' });

    const submission = await AssignmentSubmission.findOneAndUpdate(
      tenantFilter(req, { assignment: assignmentRecord._id, student: student._id }),
      {
        tenant: req.tenantId,
        assignment: assignmentRecord._id,
        student: student._id,
        text,
        fileKey,
        submittedAt: new Date()
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    res.status(200).json({ success: true, submission });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to submit assignment' });
  }
};

const gradeSubmission = async (req, res) => {
  try {
    const { score, feedback } = req.body;
    const submission = await AssignmentSubmission.findOne(tenantFilter(req, { _id: req.params.submissionId }));
    if (!submission) return res.status(404).json({ success: false, message: 'Submission not found' });
    const assignment = await Assignment.findOne(tenantFilter(req, { _id: submission.assignment }));
    if (!assignment) return res.status(404).json({ success: false, message: 'Assignment not found' });
    if (score == null || score < 0 || score > assignment.maxScore) {
      return res.status(400).json({ success: false, message: `Score must be between 0 and ${assignment.maxScore}` });
    }

    submission.score = score;
    submission.feedback = feedback || null;
    submission.gradedBy = req.auth.id;
    submission.gradedAt = new Date();
    await submission.save();
    res.status(200).json({ success: true, submission });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to grade submission' });
  }
};

const listSubmissions = async (req, res) => {
  const query = tenantFilter(req);
  if (req.query.assignment) query.assignment = req.query.assignment;
  if (req.query.student) query.student = req.query.student;
  if (req.auth.role === 'student') query.student = req.auth.id;
  const submissions = await AssignmentSubmission.find(query)
    .populate('assignment', 'title maxScore dueAt')
    .populate('student', 'Firstname Lastname studentId')
    .sort({ submittedAt: -1 });
  res.status(200).json({ success: true, submissions });
};

const uploadCourseMaterial = async (req, res) => {
  try {
    const { offering, title, description, fileKey, mimeType, sizeBytes, visibility } = req.body;
    if (!offering || !title || !fileKey || !mimeType || sizeBytes == null) {
      return res.status(400).json({ success: false, message: 'Offering, title, file key, MIME type, and size are required' });
    }
    if (!await requireOfferingAccess(req, offering)) {
      return res.status(404).json({ success: false, message: 'Course offering not found' });
    }
    const material = await CourseMaterial.create({
      tenant: req.tenantId,
      offering,
      title,
      description,
      fileKey,
      mimeType,
      sizeBytes,
      visibility,
      uploadedBy: req.auth.id
    });
    res.status(201).json({ success: true, material });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to add course material' });
  }
};

const listCourseMaterials = async (req, res) => {
  const query = tenantFilter(req, req.auth.role === 'student'
    ? await studentCourseMaterialFilter(req)
    : {});
  if (req.query.offering) query.offering = req.query.offering;
  const materials = await CourseMaterial.find(query)
    .populate('offering')
    .sort({ createdAt: -1 });
  res.status(200).json({ success: true, materials });
};

module.exports = {
  recordAttendance,
  listAttendance,
  createAssignment,
  listAssignments,
  submitAssignment,
  gradeSubmission,
  listSubmissions,
  uploadCourseMaterial,
  listCourseMaterials
};
