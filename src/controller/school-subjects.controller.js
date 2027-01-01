const Student = require('../models/student.schema');
const SchoolSubject = require('../models/school-subject.schema');
const Tenant = require('../models/tenant.schema');
const { tenantFilter } = require('../middlewares/tenant');
const { handle, fail } = require('./platform.controller');
const { buildSubjectSeeds, schoolTypeAllowsLevel, subjectLevels } = require('../services/school-subject-curriculum');

const listSubjects = async (req, res) => {
  const filter = tenantFilter(req, { isActive: true });
  if (req.auth.role === 'student') {
    const student = await Student.findOne(tenantFilter(req, { _id: req.auth.id })).select('currentLevel');
    if (!student) return res.status(404).json({ success: false, message: 'Student not found' });
    if (!subjectLevels.includes(student.currentLevel)) {
      return res.status(200).json({ success: true, subjects: [] });
    }
    filter.level = student.currentLevel;
  } else if (req.query.level) {
    if (!subjectLevels.includes(req.query.level)) {
      return res.status(400).json({ success: false, message: 'Choose a valid school level' });
    }
    filter.level = req.query.level;
  }
  const subjects = await SchoolSubject.find(filter).sort({ level: 1, name: 1 }).lean();
  return res.status(200).json({ success: true, subjects });
};

const seedSubjects = handle(async (req) => {
  const level = String(req.body?.level || '');
  if (!subjectLevels.includes(level)) throw fail(400, 'Choose a valid school level');

  const tenant = await Tenant.findById(req.tenantId).select('profile.schoolType').lean();
  const schoolType = tenant?.profile?.schoolType;
  if (!schoolTypeAllowsLevel(schoolType, level)) {
    throw fail(409, 'This level does not match the school type selected during onboarding');
  }

  const subjects = buildSubjectSeeds(schoolType, level);
  const result = await SchoolSubject.bulkWrite(subjects.map((subject) => ({
    updateOne: {
      filter: { tenant: req.tenantId, level, code: subject.code },
      update: { $setOnInsert: { ...subject, tenant: req.tenantId } },
      upsert: true
    }
  })));
  return {
    level,
    created: result.upsertedCount,
    total: subjects.length,
    framework: subjects[0]?.framework
  };
});

module.exports = { listSubjects, seedSubjects };
