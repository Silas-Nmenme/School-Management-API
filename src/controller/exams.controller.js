const crypto = require('crypto');
const Exam = require('../models/exam.schema');
const ExamAttempt = require('../models/exam-attempt.schema');
const ExamResult = require('../models/exam-result.schema');
const CourseOffering = require('../models/course-offering.schema');
require('../models/course.schema');
const CourseRegistration = require('../models/course-registration.schema');
const Student = require('../models/student.schema');
const { tenantFilter } = require('../middlewares/tenant');

const getAttemptDeadline = (attempt, exam) =>
  new Date(Math.min(
    exam.endsAt.getTime(),
    attempt.startedAt.getTime() + exam.durationMinutes * 60 * 1000
  ));

const createExam = async (req, res) => {
  try {
    const { offering, title, instructions, startsAt, endsAt, durationMinutes, maxScore, status } = req.body;
    if (!offering || !title || !startsAt || !endsAt || !durationMinutes || !maxScore) {
      return res.status(400).json({ success: false, message: 'Offering, title, dates, duration, and maximum score are required' });
    }
    if (new Date(endsAt) <= new Date(startsAt)) {
      return res.status(400).json({ success: false, message: 'Exam end time must be after start time' });
    }
    const offeringRecord = await CourseOffering.findOne(tenantFilter(req, { _id: offering }));
    if (!offeringRecord) return res.status(404).json({ success: false, message: 'Course offering not found' });
    const exam = await Exam.create({
      tenant: req.tenantId,
      offering,
      title,
      instructions,
      startsAt,
      endsAt,
      durationMinutes,
      maxScore,
      status,
      createdBy: req.auth.id
    });
    res.status(201).json({ success: true, exam });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'Exam already exists for this offering' });
    res.status(500).json({ success: false, message: 'Failed to create exam' });
  }
};

const listExams = async (req, res) => {
  const query = tenantFilter(req);
  let studentOfferingIds = null;
  if (req.auth.role === 'student') {
    studentOfferingIds = await CourseRegistration.distinct(
      'offering',
      tenantFilter(req, { student: req.auth.id, status: 'registered' })
    );
    query.offering = { $in: studentOfferingIds };
    query.status = 'published';
  } else if (req.auth.role !== 'admin' && req.auth.role !== 'superadmin' && req.auth.role !== 'staff' && req.auth.role !== 'teacher' && req.auth.role !== 'lecturer' && req.auth.role !== 'exam_officer') {
    query.status = 'published';
  }
  if (req.query.offering) {
    if (studentOfferingIds && !studentOfferingIds.some(id => String(id) === req.query.offering)) {
      return res.status(200).json({ success: true, exams: [] });
    }
    query.offering = req.query.offering;
  }
  const exams = await Exam.find(query)
    .populate({
      path: 'offering',
      populate: { path: 'course', select: 'courseId name' }
    })
    .sort({ startsAt: 1 });
  res.status(200).json({ success: true, exams });
};

const listExamAttempts = async (req, res) => {
  const query = tenantFilter(req);
  if (req.query.exam) query.exam = req.query.exam;
  if (req.query.status) {
    if (!['in_progress', 'submitted', 'timed_out', 'cancelled'].includes(req.query.status)) {
      return res.status(400).json({ success: false, message: 'Invalid attempt status' });
    }
    query.status = req.query.status;
  }
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
  const [attempts, totalAttempts] = await Promise.all([
    ExamAttempt.find(query)
    .select('-answers -integrityHash')
    .populate('exam', 'title maxScore')
    .populate('student', 'Firstname Lastname studentId')
    .sort({ startedAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit),
    ExamAttempt.countDocuments(query)
  ]);
  const totalPages = Math.ceil(totalAttempts / limit);
  res.status(200).json({
    success: true,
    attempts,
    pagination: {
      currentPage: page,
      totalPages,
      totalAttempts,
      hasNext: page < totalPages,
      hasPrev: page > 1
    }
  });
};

const getExamAttempt = async (req, res) => {
  const attempt = await ExamAttempt.findOne(tenantFilter(req, { _id: req.params.attemptId }))
    .populate('exam', 'title maxScore')
    .populate('student', 'Firstname Lastname studentId');
  if (!attempt) {
    return res.status(404).json({ success: false, message: 'Exam attempt not found' });
  }
  res.status(200).json({ success: true, attempt });
};

const startExamAttempt = async (req, res) => {
  try {
    const exam = await Exam.findOne(tenantFilter(req, { _id: req.params.examId, status: 'published' }));
    if (!exam) return res.status(404).json({ success: false, message: 'Published exam not found' });
    const now = Date.now();

    const student = await Student.findOne(tenantFilter(req, { _id: req.auth.id }));
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    const registration = await CourseRegistration.findOne(tenantFilter(req, {
      offering: exam.offering,
      student: student._id,
      status: 'registered'
    }));
    if (!registration) return res.status(403).json({ success: false, message: 'Student is not registered for this exam' });

    let attempt = await ExamAttempt.findOne(tenantFilter(req, { exam: exam._id, student: student._id }));
    if (attempt && attempt.status !== 'in_progress') {
      return res.status(409).json({ success: false, message: 'An attempt has already been submitted for this exam' });
    }
    if (attempt && Date.now() > getAttemptDeadline(attempt, exam).getTime()) {
      attempt.status = 'timed_out';
      await attempt.save();
      return res.status(410).json({ success: false, message: 'The exam attempt has timed out' });
    }
    if (!attempt && (now < exam.startsAt.getTime() || now > exam.endsAt.getTime())) {
      return res.status(400).json({ success: false, message: 'Exam is outside its scheduled window' });
    }
    const isNewAttempt = !attempt;
    if (!attempt) {
      attempt = await ExamAttempt.create({
        tenant: req.tenantId,
        exam: exam._id,
        student: student._id,
        startedAt: new Date(),
        status: 'in_progress'
      });
    }
    res.status(isNewAttempt ? 201 : 200).json({
      success: true,
      attempt,
      durationMinutes: exam.durationMinutes,
      endsAt: exam.endsAt,
      expiresAt: getAttemptDeadline(attempt, exam)
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success: false, message: 'Exam attempt already exists' });
    res.status(500).json({ success: false, message: 'Failed to start exam attempt' });
  }
};

const submitExamAttempt = async (req, res) => {
  try {
    const attempt = await ExamAttempt.findOne(tenantFilter(req, {
      _id: req.params.attemptId,
      student: req.auth.id,
      status: 'in_progress'
    }));
    if (!attempt) return res.status(404).json({ success: false, message: 'Active exam attempt not found' });
    const exam = await Exam.findOne(tenantFilter(req, { _id: attempt.exam }));
    if (!exam) return res.status(404).json({ success: false, message: 'Exam not found' });
    if (Date.now() > getAttemptDeadline(attempt, exam).getTime()) {
      attempt.status = 'timed_out';
      await attempt.save();
      return res.status(410).json({ success: false, message: 'The exam attempt has timed out' });
    }
    const answers = req.body.answers || {};
    const integrityHash = crypto.createHash('sha256')
      .update(JSON.stringify(answers))
      .digest('hex');

    attempt.answers = answers;
    attempt.integrityHash = integrityHash;
    attempt.submittedAt = new Date();
    attempt.status = 'submitted';
    await attempt.save();
    res.status(200).json({ success: true, attemptId: attempt._id, integrityHash });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to submit exam attempt' });
  }
};

const saveExamResultDraft = async (req, res) => {
  try {
    const { exam, attempt, student, score } = req.body;
    if (!exam || !attempt || !student || score == null) {
      return res.status(400).json({ success: false, message: 'Exam, attempt, student, and score are required' });
    }
    const examRecord = await Exam.findOne(tenantFilter(req, { _id: exam })).select('+questions');
    if (!examRecord) return res.status(404).json({ success: false, message: 'Exam not found' });
    const attemptRecord = await ExamAttempt.findOne(tenantFilter(req, {
      _id: attempt,
      exam,
      student,
      status: 'submitted'
    }));
    if (!attemptRecord) {
      return res.status(400).json({ success: false, message: 'A submitted attempt for this exam and student is required' });
    }
    const numericScore = Number(score);
    if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > examRecord.maxScore) {
      return res.status(400).json({ success: false, message: `Score must be between 0 and ${examRecord.maxScore}` });
    }
    if (examRecord.questions?.length) {
      return res.status(409).json({ success: false, message: 'Use question-level marking for exams with a question paper' });
    }
    const existingResult = await ExamResult.findOne(tenantFilter(req, { exam, student }));
    if (existingResult?.published) {
      return res.status(409).json({ success: false, message: 'This result is already published and cannot be changed' });
    }
    attemptRecord.score = numericScore;
    await attemptRecord.save();
    const result = await ExamResult.findOneAndUpdate(
      tenantFilter(req, { exam, student }),
      {
        tenant: req.tenantId,
        exam,
        attempt,
        student,
        score: numericScore,
        approvalStatus: 'draft',
        published: false,
        publishedAt: null,
        gradedBy: req.auth.id,
        approvedBy: null,
        approvedAt: null
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
    res.status(200).json({ success: true, result, message: 'Result saved as a draft. Submit the exam results for administrator approval when marking is complete.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to publish exam result' });
  }
};

const submitExamResultsForApproval = async (req, res) => {
  try {
    const examId = req.body?.exam;
    if (!examId) return res.status(400).json({ success: false, message: 'Exam is required' });
    const exam = await Exam.findOne(tenantFilter(req, { _id: examId }));
    if (!exam) return res.status(404).json({ success: false, message: 'Exam not found' });

    const attemptsFilter = tenantFilter(req, { exam: exam._id });
    if (await ExamAttempt.exists({ ...attemptsFilter, status: 'in_progress' })) {
      return res.status(409).json({ success: false, message: 'Wait until every active exam attempt is submitted or timed out' });
    }
    if (await ExamAttempt.exists({ ...attemptsFilter, status: { $in: ['submitted', 'timed_out'] }, score: null })) {
      return res.status(409).json({ success: false, message: 'Mark every written answer before submitting results for approval' });
    }

    const staged = await ExamResult.updateMany(
      tenantFilter(req, { exam: exam._id, published: false, approvalStatus: 'draft' }),
      { $set: { approvalStatus: 'pending' } }
    );
    if (!staged.modifiedCount) {
      return res.status(409).json({ success: false, message: 'There are no completed draft results to submit for approval' });
    }
    res.status(200).json({ success: true, submitted: staged.modifiedCount });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to submit exam results for approval' });
  }
};

const listPublishedResults = async (req, res) => {
  const query = tenantFilter(req, { published: true });
  if (req.auth.role === 'student') query.student = req.auth.id;
  const results = await ExamResult.find(query)
    .populate({
      path: 'exam',
      select: 'title maxScore offering',
      populate: {
        path: 'offering',
        populate: { path: 'course', select: 'courseId name' }
      }
    })
    .populate('student', 'Firstname Lastname studentId')
    .sort({ publishedAt: -1 });
  res.status(200).json({ success: true, results });
};

module.exports = {
  createExam,
  listExams,
  listExamAttempts,
  getExamAttempt,
  startExamAttempt,
  submitExamAttempt,
  saveExamResultDraft,
  submitExamResultsForApproval,
  listPublishedResults,
  getAttemptDeadline
};
