// Writing questions, sitting an exam, and marking it.
const crypto = require('crypto');
const mongoose = require('mongoose');
const Exam = require('../models/exam.schema');
const ExamAttempt = require('../models/exam-attempt.schema');
const ExamResult = require('../models/exam-result.schema');
const CourseOffering = require('../models/course-offering.schema');
require('../models/student.schema');
const { handle, fail, text } = require('./platform.controller');
const { getAttemptDeadline } = require('./exams.controller');

const GRACE = 30000; // allows for a slow connection at the final second
const valid = (id) => (mongoose.isValidObjectId(id) ? id : null);

const examFor = async (req, id) => {
  const exam = await Exam.findOne({ _id: valid(id), tenant: req.tenantId }).select('+questions');
  if (!exam) throw fail(404, 'Exam not found');
  if (['staff', 'teacher', 'lecturer'].includes(req.auth.role)) {
    const offering = await CourseOffering.findOne({ _id: exam.offering, tenant: req.tenantId });
    if (offering?.lecturer && String(offering.lecturer) !== String(req.auth.id)) throw fail(403, 'This course is assigned to another lecturer');
  }
  return exam;
};

const cleanQuestions = (input) => {
  if (!Array.isArray(input) || input.length > 100) throw fail(400, 'An exam can have up to 100 questions');
  return input.map((q, i) => {
    const label = `Question ${i + 1}`;
    const type = q?.type === 'text' ? 'text' : 'choice';
    const prompt = text(q?.prompt, 2000, `${label} text`);
    const marks = Number(q?.marks);
    if (!(marks > 0 && marks <= 100)) throw fail(400, `${label}: marks must be above 0 and at most 100`);
    if (type === 'text') return { type, prompt, marks };
    const options = Array.isArray(q.options) ? q.options.map((o) => String(o).trim()).filter(Boolean) : [];
    if (options.length < 2 || options.length > 6) throw fail(400, `${label}: give 2 to 6 options`);
    const correct = Number(q.correct);
    if (!Number.isInteger(correct) || correct < 0 || correct >= options.length) throw fail(400, `${label}: choose the correct option`);
    return { type, prompt, marks, options, correct };
  });
};

const getQuestions = handle(async (req) => {
  const exam = await examFor(req, req.params.examId);
  return { title: exam.title, startsAt: exam.startsAt, endsAt: exam.endsAt, durationMinutes: exam.durationMinutes, shuffle: exam.shuffle, questions: exam.questions || [], locked: Boolean(await ExamAttempt.exists({ tenant: req.tenantId, exam: exam._id })) };
});

const saveQuestions = handle(async (req) => {
  const exam = await examFor(req, req.params.examId);
  // Changing questions after someone has started would make marks unfair
  if (await ExamAttempt.exists({ tenant: req.tenantId, exam: exam._id })) throw fail(409, 'Students have started this exam, so its questions cannot change');
  exam.questions = cleanQuestions(req.body?.questions);
  if (exam.questions.length) exam.maxScore = exam.questions.reduce((sum, q) => sum + q.marks, 0);
  await exam.save();
  return { count: exam.questions.length, maxScore: exam.maxScore };
});

const updateExam = handle(async (req) => {
  const exam = await examFor(req, req.params.examId);
  const b = req.body || {};
  for (const field of ['startsAt', 'endsAt']) {
    if (b[field] === undefined) continue;
    if (Number.isNaN(new Date(b[field]).getTime())) throw fail(400, 'Enter a valid date and time');
    exam[field] = new Date(b[field]);
  }
  if (b.durationMinutes !== undefined) {
    const minutes = Number(b.durationMinutes);
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) throw fail(400, 'Duration must be from 1 to 600 minutes');
    exam.durationMinutes = minutes;
  }
  if (b.shuffle !== undefined) exam.shuffle = Boolean(b.shuffle);
  if (exam.endsAt <= exam.startsAt) throw fail(400, 'The end time must be after the start time');
  if (b.status !== undefined) {
    if (!['draft', 'published', 'closed'].includes(b.status)) throw fail(400, 'Choose a valid status');
    if (b.status === 'published' && exam.endsAt < new Date()) throw fail(409, 'The end time has passed. Change the dates first.');
    exam.status = b.status;
  }
  await exam.save();
  return { status: exam.status, startsAt: exam.startsAt, endsAt: exam.endsAt, durationMinutes: exam.durationMinutes, shuffle: exam.shuffle };
});

// The same student always gets the same order, so resuming does not reshuffle
const order = (list, seed) => list.map((item, i) => [crypto.createHash('sha256').update(`${seed}:${i}`).digest('hex'), item])
  .sort((a, b) => a[0].localeCompare(b[0])).map(([, item]) => item);

const leftTab = handle(async (req) => {
  const { attempt } = await mine(req);
  attempt.leftCount = (attempt.leftCount || 0) + 1;
  await attempt.save();
  return { leftCount: attempt.leftCount };
});

// Scores completed attempts and keeps the result as a draft until the exam officer submits it.
const grade = async (attempt, exam, gradedBy = null) => {
  if (!exam.questions?.length) return;
  let score = 0, waiting = false;
  for (const q of exam.questions) {
    const answer = attempt.answers?.[String(q._id)];
    if (q.type === 'choice') {
      if (answer !== undefined && answer !== '' && Number(answer) === q.correct) score += q.marks;
    } else if (attempt.textMarks?.[String(q._id)] !== undefined) score += attempt.textMarks[String(q._id)];
    else if (String(answer || '').trim()) waiting = true;
  }
  attempt.score = waiting ? null : score;
  await attempt.save();
  if (waiting) return;
  const released = await ExamResult.exists({ tenant: attempt.tenant, exam: exam._id, student: attempt.student, published: true });
  if (!released) {
    await ExamResult.findOneAndUpdate({ tenant: attempt.tenant, exam: exam._id, student: attempt.student },
      { attempt: attempt._id, score, approvalStatus: 'draft', published: false, publishedAt: null, gradedBy, approvedBy: null, approvedAt: null },
      { upsert: true, setDefaultsOnInsert: true });
  }
};

const finish = async (attempt, exam, status) => {
  attempt.status = status;
  attempt.submittedAt = new Date();
  attempt.integrityHash = crypto.createHash('sha256').update(JSON.stringify(attempt.answers || {})).digest('hex');
  await attempt.save();
  await grade(attempt, exam);
};
const expired = (attempt, exam) => Date.now() > getAttemptDeadline(attempt, exam).getTime() + GRACE;

const mine = async (req) => {
  const attempt = await ExamAttempt.findOne({ _id: valid(req.params.attemptId), tenant: req.tenantId, student: req.auth.id });
  if (!attempt) throw fail(404, 'Exam attempt not found');
  const exam = await Exam.findOne({ _id: attempt.exam, tenant: req.tenantId }).select('+questions');
  if (!exam) throw fail(404, 'Exam not found');
  if (attempt.status !== 'in_progress') throw fail(409, 'You have already submitted this exam');
  if (expired(attempt, exam)) {
    await finish(attempt, exam, 'timed_out');
    throw fail(410, 'Time is up. The answers you had saved were submitted.');
  }
  return { attempt, exam };
};

// Only answers to real questions are kept
const answersFor = (exam, input) => {
  const out = {};
  for (const q of exam.questions || []) {
    const value = input?.[String(q._id)];
    if (value === undefined || value === null || value === '') continue;
    out[String(q._id)] = q.type === 'choice' ? Number(value) : String(value).slice(0, 5000);
  }
  return out;
};

const paper = handle(async (req) => {
  const { attempt, exam } = await mine(req);
  return {
    title: exam.title,
    instructions: exam.instructions,
    secondsLeft: Math.max(0, Math.round((getAttemptDeadline(attempt, exam).getTime() - Date.now()) / 1000)),
    answers: attempt.answers || {},
    // The correct option is deliberately left out
    questions: (exam.shuffle ? order(exam.questions || [], attempt.id) : exam.questions || []).map((q) => {
      // value stays the original position, so marking is unaffected by shuffling
      const choices = (q.options || []).map((label, value) => ({ label, value }));
      return { id: q._id, type: q.type, prompt: q.prompt, marks: q.marks, choices: exam.shuffle ? order(choices, `${attempt.id}:${q._id}`) : choices };
    })
  };
});

const saveAnswers = handle(async (req) => {
  const { attempt, exam } = await mine(req);
  attempt.answers = answersFor(exam, req.body?.answers);
  attempt.markModified('answers');
  await attempt.save();
  return { saved: true };
});

const submit = handle(async (req) => {
  const { attempt, exam } = await mine(req);
  if (req.body?.answers && exam.questions?.length) attempt.answers = answersFor(exam, req.body.answers);
  else if (req.body?.answers) attempt.answers = req.body.answers;
  attempt.markModified('answers');
  await finish(attempt, exam, 'submitted');
  return { attemptId: attempt._id, integrityHash: attempt.integrityHash };
});

const marking = handle(async (req) => {
  const exam = await examFor(req, req.params.examId);
  const attempts = await ExamAttempt.find({ tenant: req.tenantId, exam: exam._id }).populate('student', 'Firstname Lastname studentId');
  // Close any sitting whose time ran out without a submit
  for (const attempt of attempts) if (attempt.status === 'in_progress' && expired(attempt, exam)) await finish(attempt, exam, 'timed_out');
  return {
    title: exam.title,
    maxScore: exam.maxScore,
    attempts: attempts.map((a) => ({
      _id: a._id,
      student: a.student && { name: `${a.student.Firstname} ${a.student.Lastname}`, studentId: a.student.studentId },
      status: a.status,
      score: a.score,
      leftCount: a.leftCount || 0,
      questions: a.status === 'in_progress' ? [] : (exam.questions || []).map((q) => {
        const answer = a.answers?.[String(q._id)];
        if (q.type === 'choice') {
          const selected = answer === undefined || answer === '' ? null : Number(answer);
          const correct = selected === q.correct;
          return {
            id: q._id,
            type: q.type,
            prompt: q.prompt,
            marks: q.marks,
            answer: selected === null ? '' : q.options?.[selected] || '',
            correctAnswer: q.options?.[q.correct] || '',
            correct,
            earned: correct ? q.marks : 0
          };
        }
        return {
          id: q._id,
          type: q.type,
          prompt: q.prompt,
          marks: q.marks,
          answer: answer || '',
          given: a.textMarks?.[String(q._id)] ?? null
        };
      })
    }))
  };
});

const mark = handle(async (req) => {
  const attempt = await ExamAttempt.findOne({ _id: valid(req.params.attemptId), tenant: req.tenantId, status: { $in: ['submitted', 'timed_out'] } });
  if (!attempt) throw fail(404, 'Submitted attempt not found');
  const exam = await examFor(req, attempt.exam);
  if (await ExamResult.exists({ tenant: req.tenantId, exam: exam._id, student: attempt.student, published: true }) && req.auth.role !== 'admin') {
    throw fail(409, 'This result is already released. Ask an administrator to change it.');
  }
  const textMarks = {};
  for (const q of (exam.questions || []).filter((x) => x.type === 'text')) {
    const value = req.body?.marks?.[String(q._id)];
    if (value === '' || value === undefined) throw fail(400, 'Give a mark for every written answer');
    if (!(Number(value) >= 0 && Number(value) <= q.marks)) throw fail(400, `Marks must be from 0 to ${q.marks}`);
    textMarks[String(q._id)] = Number(value);
  }
  attempt.textMarks = textMarks;
  await grade(attempt, exam, req.auth.id);
  return { score: attempt.score };
});

module.exports = { leftTab, getQuestions, saveQuestions, updateExam, paper, saveAnswers, submit, marking, mark };
