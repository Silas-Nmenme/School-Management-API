// 5-point scale: A 70+, B 60+, C 50+, D 45+, E 40+, F below 40.
const scale = [[70, 'A', 5], [60, 'B', 4], [50, 'C', 3], [45, 'D', 2], [40, 'E', 1], [0, 'F', 0]];

// A course is graded only when none of the student's results for it is still awaiting approval.
const buildTranscript = (results) => {
  const courses = new Map();
  for (const result of results) {
    const offering = result.exam?.offering;
    if (!offering?.course?.creditUnits) continue;
    const key = String(offering._id);
    const row = courses.get(key) || { offering, score: 0, max: 0, pending: false };
    if (result.published) {
      row.score += result.score;
      row.max += result.exam.maxScore;
    } else row.pending = true;
    courses.set(key, row);
  }

  const terms = new Map();
  for (const { offering, score, max, pending } of courses.values()) {
    if (pending || !max) continue;
    const total = Math.round((score / max) * 100);
    const [, grade, point] = scale.find(([minimum]) => total >= minimum);
    const key = `${offering.academicSession?._id}:${offering.semester?._id}`;
    const term = terms.get(key) || {
      session: offering.academicSession?.name || '',
      semester: offering.semester?.name || '',
      start: new Date(offering.semester?.startDate || 0).getTime(),
      courses: []
    };
    term.courses.push({ code: offering.course.courseId, name: offering.course.name, units: offering.course.creditUnits, total, grade, point });
    terms.set(key, term);
  }

  let allUnits = 0;
  let allPoints = 0;
  const semesters = [...terms.values()].sort((a, b) => a.start - b.start).map(({ start, ...term }) => {
    const units = term.courses.reduce((n, c) => n + c.units, 0);
    const points = term.courses.reduce((n, c) => n + c.units * c.point, 0);
    allUnits += units;
    allPoints += points;
    return { ...term, gpa: (points / units).toFixed(2), cgpa: (allPoints / allUnits).toFixed(2) };
  });
  return { semesters, units: allUnits, cgpa: allUnits ? (allPoints / allUnits).toFixed(2) : null };
};

module.exports = { buildTranscript };
