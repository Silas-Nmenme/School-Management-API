const mongoose = require('mongoose');

const applicationSchema = new mongoose.Schema({
  tenant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    index: true
  },
  studentId: {
    type: String,
    trim: true,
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
    trim: true,
    index: true
  },

  phone: {
    type: String,
    required: true,
    trim: true
  },

  age: {
    type: Number,
    min: 1,
    max: 120
  },

  admissionLevel: {
    type: String,
    enum: ['100L', '200L', '300L', '400L', '500L', '600L'],
    default: null
  },

  address: {
    type: String,
    trim: true
  },

  highSchool: {
    type: String,
    required: true,
    trim: true
  },

  gpa: {
    type: Number,
    min: 0,
    max: 4,
    default: null
  },

  satScore: {
    type: Number,
    min: 400,
    max: 1600,
    default: null
  },

  actScore: {
    type: Number,
    min: 1,
    max: 36,
    default: null
  },

  // 🔥 NEW: Proper references (Production-grade design)

  departmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
    required: true,
    index: true
  },

  facultyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Faculty',
    required: true,
    index: true
  },

  // 🔥 Snapshot strings (fast filtering + historical integrity)

  facultyName: {
    type: String,
    required: true,
    trim: true,
    index: true
  },

  departmentName: {
    type: String,
    required: true,
    trim: true,
    index: true
  },

  course: {
    type: String,
    required: true,
    trim: true
  },

  waec: {
    examNumber: String,
    examYear: Number,
    subjects: [{ _id: false, subject: String, grade: String }]
  },

  jamb: {
    registrationNumber: String,
    examYear: Number,
    score: { type: Number, min: 0, max: 400 }
  },

  consent: { acceptedAt: Date, noticeVersion: String },
  documents: [{
    _id: false,
    type: { type: String },
    originalName: String,
    mimeType: String,
    sizeBytes: Number,
    key: String,
    provider: String,
    resourceType: String,
    format: String
  }],

  nextOfKin: [{ _id: false, name: String, address: String, phone: String, email: String }],

  essay: {
    type: String,
    maxlength: 2000,
    trim: true
  },

  status: {
    type: String,
    enum: ['Pending', 'Under Review', 'Approved', 'Rejected', 'Accepted'],
    default: 'Pending',
    index: true
  },

  remarks: {
    type: String,
    trim: true,
    default: null
  },

  studentAccount: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student',
    default: null
  },

  credentialsSentAt: {
    type: Date,
    default: null
  },

  reviewedAt: {
    type: Date,
    default: null
  },

  submissionDate: {
    type: Date,
    default: Date.now,
    index: true
  }

}, {
  timestamps: true,
  versionKey: false
});


/* ===============================
   COMPOUND INDEXES (Optimized)
=================================*/

// Fast filtering by faculty + department
applicationSchema.index({ facultyId: 1, departmentId: 1 });

// Admin dashboard filtering
applicationSchema.index({ status: 1, submissionDate: -1 });

// Student lookup optimization
applicationSchema.index({ email: 1, studentId: 1 });
applicationSchema.index({ tenant: 1, email: 1 }, { unique: true, sparse: true });


const Application = mongoose.model('Application', applicationSchema);
module.exports = Application;