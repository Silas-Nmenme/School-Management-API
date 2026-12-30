const mongoose = require('mongoose');

// One live code per account. Only a hash of the code is kept.
const schema = new mongoose.Schema({
  account: { type: String, required: true, unique: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true, expires: 0 }
}, { versionKey: false });

module.exports = mongoose.model('PasswordReset', schema);
