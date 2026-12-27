const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema({
  tenant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    index: true
  },
  courseId: {
    type: String,
    required: true,
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  department: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Department',
    default: null,
    index: true
  },
  programme: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Programme',
    default: null,
    index: true
  },
  creditUnits: {
    type: Number,
    min: 1,
    validate: Number.isInteger
  },
  level: {
    type: String,
    enum: ['100L', '200L', '300L', '400L', '500L', '600L']
  },
  semester: {
    type: Number,
    enum: [1, 2]
  },
  classification: {
    type: String,
    enum: ['core', 'elective']
  },
  prerequisites: [{
    type: String,
    trim: true,
    uppercase: true
  }],
  curriculumStatus: {
    type: String,
    enum: ['sample', 'verified'],
    default: 'sample'
  },
  sourceReference: {
    type: String,
    trim: true,
    default: ''
  },
  instructor: {
    type: mongoose.Schema.Types.ObjectId,
    refPath: 'instructorModel'
  },
  instructorModel: {
    type: String,
    enum: ['Staff', 'Student', 'Admin']
  },
  students: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Student'
  }],
  maxStudents: {
    type: Number,
    min: 1
  },
  duration: {
    type: String
  },
  startTime: {
    type: String
  },
  endTime: {
    type: String
  },
  days: {
    type: [String],
    default: [],
    enum: ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']
  },
  // Created by the sample curriculum generator; does not count against the plan's course limit
  seeded: { type: Boolean, default: false },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true,
  versionKey: false
});

courseSchema.index({ tenant: 1, courseId: 1 }, { unique: true, sparse: true });
const Course = mongoose.model('Course', courseSchema);
module.exports = Course;