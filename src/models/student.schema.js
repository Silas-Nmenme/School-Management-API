const mongoose = require('mongoose');

const studentSchema = new mongoose.Schema({
  tenant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    index: true
  },
  Firstname: {
    type: String,
    required: true,
    trim: true
  },
    Lastname: {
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
  age: {
    type: Number,
    required: true,
    min: 0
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
  mustChangePassword: {
    type: Boolean,
    default: false
  },
  studentId: {
    type: String,
    required: true,
    trim: true
  },
  currentLevel: {
    type: String,
    enum: ['100L', '200L', '300L', '400L', '500L', '600L'],
    default: null
  },
  isAdmin: {
    type: Boolean,
    default: false
  },
  isActive: {
    type: Boolean,
    default: true
  },
  token: {
    type: String
  },
  otpHash: {
    type: String
  },
  otpExpiresAt: {
    type: Date
  },
  resetTokenHash: {
    type: String
  },
  resetTokenExpiresAt: {
    type: Date
  },
  otpverified: {
    type: Boolean,
    default: false
  },
  courses: [{
    courseId: {
      type: String,
      required: true
    },
    name: {
      type: String,
      required: true
    },
    description: {
      type: String
    },
    materials: [{
      type: String
    }]
  }],
  exams: [{
    courseId: {
      type: String,
      required: true
    },
    name: {
      type: String,
      required: true
    },
    description: {
      type: String
    },
    materials: [{
      type: String
    }]
  }],
  grades: [{
    courseId: {
      type: String,
      required: true
    },
    grade: {
      type: String,
      required: true
    },
    date: {
      type: Date,
      default: Date.now
    }
  }],
  recentActivity: [{
    action: {
      type: String,
      required: true
    },
    timestamp: {
      type: Date,
      default: Date.now
    },
    details: {
      type: String
    }
  }]
}, {
    timestamps: true,
    versionKey: false
});

studentSchema.index({ tenant: 1, email: 1 }, { unique: true, sparse: true });
studentSchema.index({ tenant: 1, phone: 1 }, { unique: true, sparse: true });
studentSchema.index({ tenant: 1, studentId: 1 }, { unique: true, sparse: true });

studentSchema.plugin(require('./account-security'));
studentSchema.add({ photo: { type: String, default: null }, whatsappOptInAt: { type: Date, default: null } });
const Student = mongoose.model('Student', studentSchema);
module.exports = Student;