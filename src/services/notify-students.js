const mongoose = require('mongoose');
const Notification = require('../models/notification.schema');

// A notice must never break the action that caused it
const notifyStudents = async (tenant, students, title, body) => {
  if (mongoose.connection.readyState !== 1 || !students?.length) return;
  try {
    await Notification.insertMany(students.map((student) => ({ tenant, student, title, body })));
    await require('./whatsapp').alertStudents(tenant, students, title, body);
  } catch (error) {
    console.error('Notification error:', error.message);
  }
};

module.exports = { notifyStudents };
