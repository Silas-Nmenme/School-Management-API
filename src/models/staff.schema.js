const mongoose = require('mongoose');

const staffSchema = new mongoose.Schema({
  tenant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    index: true
  },
  firstName: {
    type: String,
    required: true,
    trim: true
  },
  lastName: {
    type: String,
    required: true,
    trim: true
  },
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true
  },
  phone: {
    type: String,
    required: true,
    trim: true
  },
  password: {
    type: String,
    required: true,
    minlength: 6
  },
  role: {
    type: String,
    required: true,
    enum: ['teacher', 'administrator', 'staff', 'lecturer', 'finance', 'librarian', 'registrar', 'exam_officer']
  },
  department: {
    type: String,
    required: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  mustChangePassword: {
    type: Boolean,
    default: true
  },
  lastLogin: {
    type: Date,
  },
  hireDate: {
    type: Date,
    default: Date.now
  },
  salary: {
    type: Number,
    min: 0
  }
}, {
  timestamps: true,
  versionKey: false
});

staffSchema.index({ tenant: 1, email: 1 }, { unique: true, sparse: true });
staffSchema.index({ tenant: 1, phone: 1 }, { unique: true, sparse: true });
staffSchema.plugin(require('./account-security'));
const Staff = mongoose.model('Staff', staffSchema);
module.exports = Staff;
