const FEATURES_BY_PLAN = Object.freeze({
  trial: ['lms', 'assignments', 'attendance'],
  basic: [],
  standard: ['lms', 'assignments', 'attendance'],
  premium: ['lms', 'assignments', 'attendance', 'exams', 'reports'],
  enterprise: ['lms', 'assignments', 'attendance', 'exams', 'reports', 'bulk_tools']
});

const DEFAULT_LIMITS_BY_PLAN = Object.freeze({
  trial: { students: 100, staff: 10, courses: 50 },
  basic: { students: 300, staff: 30, courses: 200 },
  standard: { students: 1000, staff: 100, courses: 600 },
  premium: { students: 3000, staff: 300, courses: 2000 },
  enterprise: { students: 10000, staff: 1000, courses: 10000 }
});

const ENTITLEMENTS_VERSION = 1;
const limitsForPlan = (plan) => {
  const defaults = DEFAULT_LIMITS_BY_PLAN[plan.key] || DEFAULT_LIMITS_BY_PLAN.trial;
  return {
    students: plan.studentLimit ?? defaults.students,
    staff: plan.staffLimit ?? defaults.staff,
    courses: plan.courseLimit ?? defaults.courses
  };
};
const featuresForPlan = (key) => [...(FEATURES_BY_PLAN[key] || [])];

module.exports = { FEATURES_BY_PLAN, DEFAULT_LIMITS_BY_PLAN, ENTITLEMENTS_VERSION, featuresForPlan, limitsForPlan };
