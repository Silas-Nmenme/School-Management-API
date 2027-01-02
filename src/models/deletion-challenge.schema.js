const mongoose = require('mongoose');

const deletionChallengeSchema = new mongoose.Schema({
  purpose: { type: String, enum: ['tenant_request', 'tenant_request_submit', 'platform_delete', 'deletion_approval'], required: true },
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', default: null, index: true },
  deletionRequest: { type: mongoose.Schema.Types.ObjectId, ref: 'DeletionRequest', default: null, index: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true, index: true },
  actorEmail: { type: String, required: true },
  codeHash: { type: String, required: true },
  tokenHash: { type: String, default: null },
  attempts: { type: Number, default: 0 },
  verifiedAt: Date,
  consumedAt: Date,
  expiresAt: { type: Date, required: true, expires: 0 }
}, { timestamps: true, versionKey: false });

module.exports = mongoose.model('DeletionChallenge', deletionChallengeSchema);
