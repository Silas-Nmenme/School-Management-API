const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  tenant: { type: mongoose.Schema.Types.ObjectId, ref: 'Tenant', required: true },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'Student', required: true },
  title: { type: String, required: true },
  body: { type: String, default: '' },
  readAt: { type: Date, default: null }
}, { timestamps: true, versionKey: false });
schema.index({ tenant: 1, student: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', schema);
