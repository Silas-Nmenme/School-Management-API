// WhatsApp Business (Cloud API) alerts, sent only to students who opted in.
const Student = require('../models/student.schema');

const configured = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_TEMPLATE);

// 0803... becomes 234803...
const toInternational = (phone) => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (/^0\d{10}$/.test(digits)) return `234${digits.slice(1)}`;
  return /^\d{11,15}$/.test(digits) ? digits : null;
};
// Template values may not contain line breaks
const clean = (value) => String(value).replace(/\s+/g, ' ').trim().slice(0, 600);

const sendTemplate = async (to, values) => {
  const root = process.env.WHATSAPP_API_URL || `https://graph.facebook.com/${process.env.WHATSAPP_API_VERSION || 'v23.0'}`;
  const response = await fetch(`${root}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template', template: {
      name: process.env.WHATSAPP_TEMPLATE, language: { code: process.env.WHATSAPP_TEMPLATE_LANGUAGE || 'en' },
      components: [{ type: 'body', parameters: values.map((value) => ({ type: 'text', text: clean(value) })) }]
    } }),
    signal: AbortSignal.timeout(8000)
  });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error?.message || `WhatsApp ${response.status}`);
};

const alertStudents = async (tenant, studentIds, title, body) => {
  if (!configured()) return;
  const students = await Student.find({ _id: { $in: studentIds }, tenant, whatsappOptInAt: { $ne: null } }).select('phone').limit(200).lean();
  for (let i = 0; i < students.length; i += 10) {
    await Promise.all(students.slice(i, i + 10).map(async (student) => {
      const to = toInternational(student.phone);
      if (to) await sendTemplate(to, [title, body]).catch((error) => console.error('WhatsApp error:', error.message));
    }));
  }
};

module.exports = { alertStudents, toInternational, configured };
