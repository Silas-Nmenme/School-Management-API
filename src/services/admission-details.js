// WAEC, JAMB, next-of-kin and document rules for admission applications.
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const storage = require('./object-storage.service');

const WAEC_GRADES = ['A1', 'B2', 'B3', 'C4', 'C5', 'C6', 'D7', 'E8', 'F9'];
const IMAGE_TYPES = ['image/jpeg', 'image/png'];
const DOCUMENT_TYPES = {
  waecResult: { label: 'WAEC result', required: true, mimeTypes: ['application/pdf', ...IMAGE_TYPES] },
  jambResult: { label: 'JAMB result slip', required: true, mimeTypes: ['application/pdf', ...IMAGE_TYPES] },
  passportPhoto: { label: 'Passport photograph', required: true, mimeTypes: IMAGE_TYPES },
  birthCertificate: { label: 'Birth certificate', required: false, mimeTypes: ['application/pdf', ...IMAGE_TYPES] }
};
const MAX_BYTES = 5 * 1024 * 1024;

class AdmissionError extends Error {}
const fail = (message) => { throw new AdmissionError(message); };
const text = (value, label, max = 200) => {
  const result = typeof value === 'string' ? value.trim() : '';
  if (!result) fail(`${label} is required`);
  if (result.length > max) fail(`${label} is too long`);
  return result;
};
const year = (value, label) => {
  const result = Number(value);
  if (!Number.isInteger(result) || result < 1980 || result > new Date().getFullYear()) fail(`Enter a valid ${label}`);
  return result;
};

// Separate key: an upload token must never work as a login token.
const uploadSecret = () => crypto.createHmac('sha256', process.env.JWT_SECRET).update('admission-document').digest('hex');

const prepareDocumentUpload = async (tenantId, { type, originalName, mimeType, sizeBytes } = {}) => {
  const rule = Object.hasOwn(DOCUMENT_TYPES, type) ? DOCUMENT_TYPES[type] : null;
  if (!rule) fail('Unknown document type');
  const name = text(originalName, 'File name', 180);
  if (!rule.mimeTypes.includes(mimeType)) fail(`${rule.label} must be ${rule.mimeTypes === IMAGE_TYPES ? 'a JPG or PNG image' : 'a PDF, JPG or PNG file'}`);
  if (!(Number(sizeBytes) > 0 && Number(sizeBytes) <= MAX_BYTES)) fail(`${rule.label} must be 5 MB or smaller`);
  const tenant = String(tenantId || 'shared');
  const upload = await storage.createUploadUrl({ tenantId: tenant, purpose: 'admission-document', originalName: name, mimeType });
  const uploadToken = jwt.sign(
    { tenant, type, name, mimeType, key: upload.key, provider: upload.provider },
    uploadSecret(),
    { expiresIn: '2h' }
  );
  return { ...upload, uploadToken };
};

const verifyDocuments = async (tenantId, tokens) => {
  const found = new Map();
  for (const token of Array.isArray(tokens) ? tokens.slice(0, 8) : []) {
    let file;
    try { file = jwt.verify(token, uploadSecret()); } catch (_) { fail('A document upload has expired. Please submit again.'); }
    if (file.tenant !== String(tenantId || 'shared')) fail('A document belongs to a different school');
    found.set(file.type, file);
  }
  const documents = [];
  for (const [type, rule] of Object.entries(DOCUMENT_TYPES)) {
    const file = found.get(type);
    if (!file) {
      if (rule.required) fail(`${rule.label} is required`);
      continue;
    }
    let stored;
    try {
      stored = await storage.inspectObject({ key: file.key, provider: file.provider, mimeType: file.mimeType });
    } catch (error) {
      console.error('Admission document check failed:', error.error?.message || error.message);
      fail(`${rule.label} did not upload correctly. Please choose the file again.`);
    }
    if (stored.bytes > MAX_BYTES) fail(`${rule.label} must be 5 MB or smaller`);
    documents.push({
      type, originalName: file.name, mimeType: file.mimeType, sizeBytes: stored.bytes,
      key: file.key, provider: file.provider, resourceType: stored.resourceType, format: stored.format
    });
  }
  return documents;
};

const validateDetails = (body) => {
  const waec = body.waec || {};
  const subjects = (Array.isArray(waec.subjects) ? waec.subjects : []).slice(0, 9).map((row) => ({
    subject: text(row?.subject, 'WAEC subject', 80),
    grade: WAEC_GRADES.includes(row?.grade) ? row.grade : fail('Choose a grade for every WAEC subject')
  }));
  if (subjects.length < 5) fail('Enter at least 5 WAEC subjects');
  if (new Set(subjects.map((row) => row.subject.toLowerCase())).size !== subjects.length) fail('Each WAEC subject can only be entered once');

  const jamb = body.jamb || {};
  const score = Number(jamb.score);
  if (jamb.score === '' || jamb.score == null || !Number.isInteger(score) || score < 0 || score > 400) fail('JAMB score must be a whole number from 0 to 400');

  const kin = Array.isArray(body.nextOfKin) ? body.nextOfKin : [];
  if (kin.length !== 2) fail('Two next of kin are required');
  const nextOfKin = kin.map((person, index) => {
    const label = `Next of kin ${index + 1}`;
    const email = text(person?.email, `${label} email`).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(`${label} email is not valid`);
    return {
      name: text(person?.name, `${label} name`, 120),
      address: text(person?.address, `${label} address`, 300),
      phone: text(person?.phone, `${label} phone number`, 30),
      email
    };
  });

  return {
    waec: { examNumber: text(waec.examNumber, 'WAEC examination number', 30), examYear: year(waec.examYear, 'WAEC examination year'), subjects },
    jamb: { registrationNumber: text(jamb.registrationNumber, 'JAMB registration number', 30), examYear: year(jamb.examYear, 'JAMB examination year'), score },
    nextOfKin
  };
};

module.exports = { AdmissionError, DOCUMENT_TYPES, prepareDocumentUpload, verifyDocuments, validateDetails };
