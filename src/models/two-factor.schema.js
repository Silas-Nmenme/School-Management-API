const mongoose = require('mongoose');

// A sign-in waiting for its emailed code. The login answer is stored encrypted and expires.
const schema = new mongoose.Schema({
  challenge: { type: String, required: true, unique: true },
  codeHash: String,
  sealed: String,
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true, expires: 0 }
}, { versionKey: false });

module.exports = mongoose.model('TwoFactor', schema);
