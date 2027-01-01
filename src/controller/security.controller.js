const bcrypt = require('bcryptjs');
const TwoFactor = require('../models/two-factor.schema');
const { modelFor } = require('../services/account-model');
const { hashCode, open } = require('../services/two-factor');
const { handle, fail } = require('./platform.controller');

const verifyTwoFactor = async (req, res) => {
  const wrong = () => res.status(400).json({ success: false, message: 'That code is wrong or has expired. Sign in again.' });
  try {
    const challenge = String(req.body?.challenge || '');
    // Count the attempt first, so parallel guesses cannot get past the limit
    const record = await TwoFactor.findOneAndUpdate({ challenge, expiresAt: { $gt: new Date() }, attempts: { $lt: 5 } }, { $inc: { attempts: 1 } }, { new: true });
    if (!record || record.codeHash !== hashCode(String(req.body?.code || ''))) return wrong();
    if (!(await TwoFactor.deleteOne({ _id: record._id })).deletedCount) return wrong();
    res.json(open(record.sealed));
  } catch (error) {
    console.error('Two-step verification error:', error.message);
    res.status(500).json({ success: false, message: 'Could not check the code' });
  }
};

const account = async (req) => {
  const user = await modelFor(req.auth.role).findById(req.auth.id);
  if (!user) throw fail(404, 'Account not found');
  return user;
};
const getSecurity = handle(async (req) => ({ twoFactor: (await account(req)).twoFactor }));
const saveSecurity = handle(async (req) => {
  const user = await account(req);
  if (!await bcrypt.compare(String(req.body?.password || ''), user.password)) throw fail(400, 'Your password is not correct');
  await user.constructor.updateOne({ _id: user._id }, { twoFactor: Boolean(req.body?.twoFactor) });
  return { twoFactor: Boolean(req.body?.twoFactor) };
});
const signOutEverywhere = handle(async (req) => {
  const user = await account(req);
  // One second ahead, so tokens issued during this same second are ended too
  await user.constructor.updateOne({ _id: user._id }, { tokensValidAfter: new Date(Math.floor(Date.now() / 1000) * 1000 + 1000) });
  return { message: 'Signed out on all devices' };
});

module.exports = { verifyTwoFactor, getSecurity, saveSecurity, signOutEverywhere };
