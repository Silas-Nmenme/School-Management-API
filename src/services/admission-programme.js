const Programme = require('../models/programme.schema');
const { tenantFilter } = require('../middlewares/tenant');

// "B.Sc. Environmental Management" and "Environmental Management" are the same course
const normalize = (value) => String(value || '').toLowerCase()
  .replace(/^\s*(b\.?\s?sc|b\.?\s?eng|b\.?\s?ed|b\.?a|ll\.?b|mbbs|hnd|nd)\.?\s+(in\s+|of\s+)?/, '')
  .replace(/[^a-z0-9]/g, '');

const resolveAdmissionProgramme = async (req, admission, departmentId) => {
  const programmes = await Programme.find(tenantFilter(req, { department: departmentId, isActive: true })).select('_id name code');
  const choice = normalize(admission.course);
  const exact = programmes.filter((p) => normalize(p.name) === choice || normalize(p.code) === choice);
  if (exact.length === 1) return exact[0];
  const related = programmes.filter((p) => choice && (normalize(p.name).includes(choice) || choice.includes(normalize(p.name))));
  if (related.length === 1) return related[0];
  return programmes.length === 1 ? programmes[0] : null;
};

const createProgramme = async (tenant, department, courseName) => {
  let code = `${department.departmentId}-UG`;
  while (await Programme.exists({ tenant, code })) code += 'X';
  return Programme.create({ tenant, faculty: department.faculty, department: department._id, name: courseName || department.name, code, level: 'undergraduate', durationSemesters: 8 });
};

module.exports = { resolveAdmissionProgramme, createProgramme };
