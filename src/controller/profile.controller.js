const Student = require('../models/student.schema');
const { handle, fail } = require('./platform.controller');
const { configured } = require('../services/whatsapp');

const self = async (req) => {
  const student = await Student.findOne({ _id: req.auth.id, tenant: req.tenantId });
  if (!student) throw fail(404, 'Student not found');
  return student;
};

const idCard = handle(async (req) => {
  const s = await self(req);
  return {
    school: req.tenant?.name || '', logoUrl: req.tenant?.logoUrl || null,
    student: { name: `${s.Firstname} ${s.Lastname}`, studentId: s.studentId, level: s.currentLevel, photo: s.photo },
    whatsapp: { available: configured(), on: Boolean(s.whatsappOptInAt), phone: s.phone }
  };
});

const savePhoto = handle(async (req) => {
  const photo = String(req.body?.photo || '');
  if (photo && (photo.length > 200000 || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(photo))) throw fail(400, 'Choose a JPG or PNG photo');
  await Student.updateOne({ _id: req.auth.id, tenant: req.tenantId }, { photo: photo || null });
  return { saved: true };
});

const saveWhatsApp = handle(async (req) => {
  await Student.updateOne({ _id: req.auth.id, tenant: req.tenantId }, { whatsappOptInAt: req.body?.on === true ? new Date() : null });
  return { on: req.body?.on === true };
});

module.exports = { idCard, savePhoto, saveWhatsApp };
