const mongoose = require('mongoose');

const facultySchema = new mongoose.Schema({
  tenant: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Tenant',
    index: true
  },
  facultyId: {
    type: String,
    required: true,
    uppercase: true,
    trim: true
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
  icon: {
    type: String,
    trim: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  order: {
    type: Number,
    default: 0
  }
}, {
  timestamps: true,
  versionKey: false
});

// Index for faster queries
facultySchema.index({ name: 1 });
facultySchema.index({ isActive: 1 });
facultySchema.index({ tenant: 1, facultyId: 1 }, { unique: true, sparse: true });

const Faculty = mongoose.model('Faculty', facultySchema);
module.exports = Faculty;
