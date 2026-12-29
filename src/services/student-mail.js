const Student = require('../models/student.schema');
const { getEmailService } = require('../emails/service');
const { esc } = require('./platform.service');

const money = (currency, minor) => `${currency} ${(minor / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;

// Returns true only when the mail server accepted the message.
const emailStudent = async (studentId, subject, message) => {
  try {
    const student = studentId && await Student.findById(studentId).select('email Firstname tenant');
    if (student) await require('./notify-students').notifyStudents(student.tenant, [student._id], subject, message);
    if (!student?.email) return false;
    const Tenant = require('../models/tenant.schema');
    const tenant = await Tenant.findById(student.tenant).select('slug');
    const base = String(process.env.FRONTEND_URL || 'https://myedvora.vercel.app').split(',')[0].trim().replace(/\/$/, '');
    const url = `${base}/?school=${encodeURIComponent(tenant?.slug || '')}#/student`;
    const result = await getEmailService().sendEmail(student.email, subject,
      `<p>Dear ${esc(student.Firstname || 'student')},</p><p>${esc(message)}</p><p><a href="${esc(url)}">Open your dashboard</a></p>`);
    return result?.success !== false;
  } catch (error) {
    console.error('Student email error:', error.message);
    return false;
  }
};

module.exports = { emailStudent, money };
