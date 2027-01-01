// Emails ALERT_EMAIL when the server fails a request, at most once per 15 minutes for each route.
const { getEmailService } = require('../emails/service');
const { esc } = require('../services/platform.service');

const last = new Map();

module.exports = (req, res, next) => {
  res.on('finish', () => {
    const to = process.env.ALERT_EMAIL;
    if (!to || res.statusCode < 500) return;
    const route = `${req.method} ${req.baseUrl}${req.route?.path || ''}`;
    if (Date.now() - (last.get(route) || 0) < 15 * 60000) return;
    if (last.size > 500) last.clear();
    last.set(route, Date.now());
    // No request body or address details: they can contain personal data
    Promise.resolve(getEmailService().sendEmail(to, `Server error ${res.statusCode}`, `<p>${esc(route)} failed at ${new Date().toISOString()}. Check the server logs.</p>`))
      .catch((error) => console.error('Alert email error:', error.message));
  });
  next();
};
