// Preloaded by the integration test only: records mail instead of sending it.
const nodemailer = require('nodemailer');
nodemailer.createTransport = () => ({
  verify: (done) => done?.(null, true),
  sendMail: async (mail) => {
    process.stdout.write(`MAIL ${JSON.stringify({ to: mail.to, subject: mail.subject, html: String(mail.html).slice(0, 2000) })}\n`);
    return { messageId: 'test' };
  }
});
