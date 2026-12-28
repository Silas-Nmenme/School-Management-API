const crypto = require('crypto');
const Student = require('../models/student.schema');
const Application = require('../models/application.schema');
const { tenantFilter } = require('../middlewares/tenant');

// "Bethel College" gives BET; "The Apex University" gives APE
const prefixFor = (schoolName) => {
  const letters = String(schoolName || '').replace(/^\s*the\s+/i, '').replace(/[^a-z]/gi, '').toUpperCase();
  return (letters || 'STU').slice(0, 3).padEnd(3, 'X');
};

// Server-generated and unique within the school
const generateStudentId = async (req) => {
  const prefix = prefixFor(req.tenant?.name);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const studentId = `${prefix}${String(crypto.randomInt(1000000)).padStart(6, '0')}`;
    const filter = tenantFilter(req, { studentId });
    if (!await Student.exists(filter) && !await Application.exists(filter)) return studentId;
  }
  throw new Error('Could not generate a unique student ID');
};

module.exports = { generateStudentId, prefixFor };
