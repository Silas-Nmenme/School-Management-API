// Holds back a successful login until the emailed code is entered, for accounts that asked for it.
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const TwoFactor = require('../models/two-factor.schema');
const { modelFor } = require('../services/account-model');
const { hashCode, seal } = require('../services/two-factor');
const { getEmailService } = require('../emails/service');

module.exports = (req, res, next) => {
  const send = res.json.bind(res);
  res.json = (body) => {
    const claims = res.statusCode < 300 && body?.token && jwt.decode(body.token);
    if (!claims || mongoose.connection.readyState !== 1) return send(body);
    (async () => {
      const account = await modelFor(claims.role).findById(claims.id).select('email twoFactor');
      if (!account?.twoFactor) return send(body);
      const code = String(crypto.randomInt(1000000)).padStart(6, '0');
      const challenge = crypto.randomBytes(24).toString('hex');
      await TwoFactor.create({ challenge, codeHash: hashCode(code), sealed: seal(body), expiresAt: new Date(Date.now() + 10 * 60000) });
      await getEmailService().sendEmail(account.email, 'Your sign-in code', `<p>Your sign-in code is <strong>${code}</strong>. It works for 10 minutes.</p><p>If this was not you, change your password.</p>`);
      return send({ success: true, twoFactorRequired: true, challenge });
    })().catch((error) => {
      // Never hand out the token if the second step could not be run
      console.error('Two-step sign-in error:', error.message);
      res.status(503);
      send({ success: false, message: 'Could not send your sign-in code. Try again shortly.' });
    });
    return res;
  };
  next();
};
