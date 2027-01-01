// Completes generator-created courses while keeping them explicitly unverified samples.
const Course = require('../models/course.schema');
const Department = require('../models/department.schema');

const SOURCE_REFERENCE = 'School-created generic starter template. Not a NUC CCMAS syllabus or accreditation record. See https://www.nuc.edu.ng/ccmas/ for official discipline curricula.';

const slotNumber = (course) => (Number(course.level.slice(0, -1)) / 100 - 1) * 2 + course.semester - 1;
const position = (course) => Number(course.courseId.slice(-1));

const completeSeededCourses = async (tenant) => {
  const courses = await Course.find({ tenant, seeded: true }).lean();
  const departments = await Department.find({ tenant }).select('name').lean();
  const names = new Map(departments.map((d) => [String(d._id), d.name]));
  const slotKey = (course, slot) => `${course.programme}:${slot}:${position(course)}`;
  const codes = new Map(courses.map((course) => [slotKey(course, slotNumber(course)), course.courseId]));

  const updates = courses.map((course) => {
    const previous = codes.get(slotKey(course, slotNumber(course) - 1));
    return { course, previous };
  }).filter(({ course, previous }) =>
    course.curriculumStatus !== 'sample' ||
    !course.description ||
    !course.sourceReference ||
    (previous && !course.prerequisites?.length)
  ).map(({ course, previous }) => {
    const term = course.semester === 1 ? 'first' : 'second';
    return {
      updateOne: {
        filter: { _id: course._id, tenant },
        update: { $set: {
          curriculumStatus: 'sample',
          sourceReference: course.sourceReference || SOURCE_REFERENCE,
          description: course.description || `${course.name} is a ${course.creditUnits}-unit core course taken in the ${term} semester of ${course.level} in the ${names.get(String(course.department)) || 'department'}.`,
          prerequisites: course.prerequisites?.length ? course.prerequisites : previous ? [previous] : []
        } }
      }
    };
  });
  if (updates.length) await Course.bulkWrite(updates);
  return updates.length;
};

module.exports = { completeSeededCourses, SOURCE_REFERENCE };
