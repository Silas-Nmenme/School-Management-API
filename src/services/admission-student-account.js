const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const Student = require('../models/student.schema');
const { getEmailService } = require('../emails/service');
const { tenantFilter } = require('../middlewares/tenant');

const temporaryPasswordAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

const generateTemporaryPassword = () => Array.from(
  { length: 8 },
  () => temporaryPasswordAlphabet[crypto.randomInt(temporaryPasswordAlphabet.length)]
).join('');

class AdmissionAccountError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
  }
}

const sendTemporaryCredentials = async (req, application, student, password) => {
  try {
    const emailService = getEmailService();
    const result = await emailService.sendWelcomeEmail({
      Firstname: student.Firstname,
      Lastname: student.Lastname,
      studentId: student.studentId,
      email: student.email,
      age: student.age,
      phone: student.phone,
      tenantSlug: req.tenant?.slug
    }, password);

    if (!result?.success) {
      console.error(`Failed sending admission credentials to ${student.email}:`, result?.error || 'Email service returned no success result');
      return false;
    }

    application.credentialsSentAt = new Date();
    try {
      await application.save();
    } catch (error) {
      console.error(`Credentials email sent to ${student.email}, but delivery status could not be saved:`, error);
      return false;
    }
    return true;
  } catch (error) {
    console.error(`Failed sending admission credentials to ${student.email}:`, error);
    return false;
  }
};

const validAdmissionLevels = ['100L', '200L', '300L', '400L', '500L', '600L'];

const acceptApplicationAndProvisionStudent = async (req, application, { age, admissionLevel, remarks } = {}) => {
  const parsedAge = Number(age ?? application.age);
  if (!Number.isInteger(parsedAge) || parsedAge < 1 || parsedAge > 120) {
    throw new AdmissionAccountError('A valid applicant age (1-120) is required before acceptance', 400);
  }
  const assignedLevel = admissionLevel || application.admissionLevel;
  if (!validAdmissionLevels.includes(assignedLevel)) {
    throw new AdmissionAccountError('Choose an admission level from 100L to 600L before acceptance', 400);
  }

  let student;
  let temporaryPassword;
  let createdStudent = false;

  if (application.studentAccount) {
    student = await Student.findOne(tenantFilter(req, { _id: application.studentAccount }));
    if (!student) {
      throw new AdmissionAccountError('The linked student account could not be found', 409);
    }
    if (String(student.email).toLowerCase() !== String(application.email).toLowerCase()) {
      throw new AdmissionAccountError('The linked student account does not match this application', 409);
    }
    if (student.mustChangePassword && !application.credentialsSentAt) {
      temporaryPassword = generateTemporaryPassword();
      student.password = await bcrypt.hash(temporaryPassword, 10);
    }
    student.currentLevel = assignedLevel;
  } else {
    const existingStudent = await Student.findOne(tenantFilter(req, { email: application.email }));
    if (existingStudent) {
      throw new AdmissionAccountError('A student account already exists for this email. Review the account before accepting this application.', 409);
    }

    const subscription = await require('../models/subscription.schema').findOne(tenantFilter(req)).select('limits');
    const limit = subscription?.limits?.students;
    if (limit != null && await Student.countDocuments(tenantFilter(req)) >= limit) {
      throw new AdmissionAccountError(`Your plan allows ${limit} students. Upgrade under Plan and billing to admit more.`, 403);
    }

    temporaryPassword = generateTemporaryPassword();
    student = new Student({
      tenant: req.tenantId,
      studentId: application.studentId,
      Firstname: application.firstName,
      Lastname: application.lastName,
      email: application.email,
      age: parsedAge,
      phone: application.phone,
      password: await bcrypt.hash(temporaryPassword, 10),
      currentLevel: assignedLevel,
      mustChangePassword: true
    });
    try {
      await student.save();
    } catch (error) {
      if (error.code === 11000) {
        throw new AdmissionAccountError('A student ID, email, or phone number is already in use in this school. Resolve the duplicate record before accepting this application.', 409);
      }
      throw error;
    }
    createdStudent = true;
    application.studentAccount = student._id;
  }

  application.age = parsedAge;
  application.admissionLevel = assignedLevel;
  application.status = 'Accepted';
  application.remarks = remarks || '';
  application.reviewedAt = new Date();
  try {
    if (!createdStudent) await student.save();
    await application.save();
  } catch (error) {
    if (createdStudent) {
      await Student.deleteOne(tenantFilter(req, { _id: student._id }));
    }
    throw error;
  }

  await require('../controller/curriculum-seed.controller').linkAdmission(req, application);

  const credentialsSent = temporaryPassword
    ? await sendTemporaryCredentials(req, application, student, temporaryPassword)
    : Boolean(application.credentialsSentAt);

  return {
    student,
    credentialsSent,
    alreadyProvisioned: !createdStudent
  };
};

const resendApplicationCredentials = async (req, application) => {
  if (application.status !== 'Accepted' || !application.studentAccount) {
    throw new AdmissionAccountError('Accept the application before sending student credentials', 409);
  }

  const student = await Student.findOne(tenantFilter(req, {
    _id: application.studentAccount,
    email: application.email
  }));
  if (!student) {
    throw new AdmissionAccountError('The linked student account could not be found', 409);
  }
  if (!student.mustChangePassword) {
    throw new AdmissionAccountError('This student has already changed their temporary password. Use the password reset workflow instead.', 409);
  }

  const password = generateTemporaryPassword();
  student.password = await bcrypt.hash(password, 10);
  await student.save();
  application.credentialsSentAt = null;
  await application.save();

  return {
    credentialsSent: await sendTemporaryCredentials(req, application, student, password)
  };
};

module.exports = {
  generateTemporaryPassword,
  AdmissionAccountError,
  acceptApplicationAndProvisionStudent,
  resendApplicationCredentials
};
