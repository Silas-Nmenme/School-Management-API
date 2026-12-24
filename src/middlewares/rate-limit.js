// In-memory limiter: per server instance. Move to Redis or similar when scaling out.
const rateLimit = ({ max = 10, windowMs = 15 * 60 * 1000 } = {}) => {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const email = String(req.body?.email || '').toLowerCase().trim();
    const key = `${req.tenantId || ''}:${email || req.ip}`;
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) entry = { count: 0, resetAt: now + windowMs };
    entry.count += 1;
    hits.set(key, entry);
    if (hits.size > 10000) hits.clear();
    if (entry.count > max) {
      return res.status(429).json({ success: false, message: 'Too many attempts. Please try again later.' });
    }
    next();
  };
};

module.exports = { rateLimit };
