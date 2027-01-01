// Creates starter courses and open offerings for every department. Safe to run again.
const Department = require('../models/department.schema');
const Programme = require('../models/programme.schema');
const Course = require('../models/course.schema');
const CourseOffering = require('../models/course-offering.schema');
const AcademicSession = require('../models/academic-session.schema');
const Semester = require('../models/semester.schema');
const { handle, fail, whole } = require('./platform.controller');
const Application = require('../models/application.schema');
const { resolveAdmissionProgramme, createProgramme } = require('../services/admission-programme');
const { completeSeededCourses } = require('../services/seeded-courses');

const COURSE_LEVELS = ['100L', '200L', '300L', '400L', '500L', '600L'];

const titles = {
  1: [['Introduction to {d} I', 'Foundations of {d}', 'Study and Communication Skills for {d}'], ['Introduction to {d} II', 'Quantitative Methods for {d}', 'Practical Skills in {d} I']],
  2: [['Principles of {d} I', 'Methods in {d}', 'Practical Skills in {d} II'], ['Principles of {d} II', 'Data Analysis for {d}', 'Ethics in {d}']],
  3: [['Intermediate {d} I', 'Research Methods in {d}', 'Applied {d}'], ['Intermediate {d} II', 'Professional Practice in {d}', 'Seminar in {d}']],
  4: [['Advanced {d} I', 'Special Topics in {d}', 'Project in {d} I'], ['Advanced {d} II', 'Contemporary Issues in {d}', 'Project in {d} II']],
  5: [['Advanced Practice in {d} I', 'Specialist Topics in {d} I', 'Clinical or Field Work in {d} I'], ['Advanced Practice in {d} II', 'Specialist Topics in {d} II', 'Clinical or Field Work in {d} II']],
  6: [['Professional {d} I', 'Capstone in {d} I', 'Internship in {d} I'], ['Professional {d} II', 'Capstone in {d} II', 'Internship in {d} II']]
};

const ensureCalendar = async (tenant) => {
  let session = await AcademicSession.findOne({ tenant, status: 'active' }).sort({ startDate: -1 })
    || await AcademicSession.findOne({ tenant, status: { $ne: 'closed' } }).sort({ startDate: -1 });
  if (!session) {
    const now = new Date();
    const y = now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
    session = await AcademicSession.create({ tenant, name: `${y}/${y + 1}`, code: `${y}-${y + 1}`, startDate: `${y}-09-01`, endDate: `${y + 1}-07-31`, status: 'active', isActive: true });
  }
  const semesters = await Semester.find({ tenant, academicSession: session._id }).sort({ startDate: 1 });
  const start = session.startDate.getTime(), half = (session.endDate.getTime() - start) / 2;
  for (let i = semesters.length; i < 2; i += 1) {
    semesters.push(await Semester.create({ tenant, academicSession: session._id, name: i ? 'Second Semester' : 'First Semester', code: i ? 'SECOND' : 'FIRST', startDate: new Date(start + half * i), endDate: new Date(start + half * (i + 1)), status: i ? 'upcoming' : 'active' }));
  }
  return { session, semesters };
};

const seed = async (req, departments, capacity = 200, selectedLevels = COURSE_LEVELS) => {
  const tenant = req.tenantId;
  if (!departments.length) throw fail(409, 'Add your departments first (Catalogues page), then run this again');
  const { session, semesters } = await ensureCalendar(tenant);
  const used = new Set((await Course.find({ tenant }).distinct('courseId')));
  let coursesCreated = 0, offeringsCreated = 0;

  for (const department of departments) {
    // Every admitted course must lead to a programme, or those students cannot register
    const admissions = await Application.find({ tenant, departmentId: department._id, status: 'Accepted' }).select('course').lean();
    for (const admission of admissions) {
      if (!await resolveAdmissionProgramme(req, admission, department._id)) await createProgramme(tenant, department, admission.course);
    }
    let programmes = await Programme.find({ tenant, department: department._id, isActive: true });
    if (!programmes.length) programmes = [await createProgramme(tenant, department)];
    const initials = department.name.replace(/[^A-Za-z ]/g, '').split(' ').filter((w) => w && !/^(and|of|the)$/i.test(w));
    const prefix = (initials.length > 1 ? initials.map((w) => w[0]).join('') : initials[0] || 'GEN').slice(0, 3).toUpperCase();
    for (const programme of programmes) {
      const years = Math.min(6, Math.ceil(programme.durationSemesters / 2));
      for (let year = 1; year <= years; year += 1) {
        if (!selectedLevels.includes(`${year}00L`)) continue;
        for (const term of [1, 2]) {
          const slot = { tenant, department: department._id, programme: programme._id, level: `${year}00L`, semester: term };
          let courses = await Course.find({ ...slot, isActive: true });
          if (!courses.length) {
            const fresh = titles[year][term - 1].map((title, i) => {
              let number = year * 100 + term * 10 + i + 1;
              while (used.has(`${prefix}${number}`)) number += 1000;
              used.add(`${prefix}${number}`);
              return { ...slot, courseId: `${prefix}${number}`, name: title.replace('{d}', department.name), creditUnits: i === 2 ? 2 : 3, classification: 'core', curriculumStatus: 'sample', seeded: true };
            });
            courses = await Course.insertMany(fresh);
            coursesCreated += courses.length;
          }
          const result = await CourseOffering.bulkWrite(courses.map((course) => {
            const key = { tenant, course: course._id, programme: programme._id, academicSession: session._id, semester: semesters[term - 1]._id };
            return { updateOne: { filter: key, update: { $setOnInsert: { ...key, capacity, status: 'open' } }, upsert: true } };
          }));
          offeringsCreated += result.upsertedCount;
        }
      }
    }
  }
  await completeSeededCourses(tenant);
  return { departments: departments.length, coursesCreated, offeringsCreated, session: session.name, levels: selectedLevels };
};

module.exports = handle(async (req) => {
  let levels = COURSE_LEVELS;
  if (req.body?.levels !== undefined) {
    if (!Array.isArray(req.body.levels) || !req.body.levels.length || req.body.levels.some((level) => !COURSE_LEVELS.includes(level))) {
      throw fail(400, 'Levels must be a non-empty array selected from 100L to 600L');
    }
    levels = [...new Set(req.body.levels)];
  }
  return seed(
    req,
    await Department.find({ tenant: req.tenantId, isActive: true }),
    whole(req.body?.capacity ?? 200, 1, 5000, 'Capacity'),
    levels
  );
});

// Called when an applicant is accepted. Only acts if their course has no programme yet.
module.exports.linkAdmission = async (req, application) => {
  try {
    const department = await Department.findOne({ _id: application.departmentId, tenant: req.tenantId });
    if (department && !await resolveAdmissionProgramme(req, application, department._id)) await seed(req, [department]);
  } catch (error) {
    console.error('Programme linking failed:', error.message);
  }
};
