// One-off: completes and verifies courses that were generated earlier. Run: node scripts/verify-seeded-courses.js
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const connectDB = require('../src/config/db');
const Course = require('../src/models/course.schema');
const { completeSeededCourses } = require('../src/services/seeded-courses');

(async () => {
  await connectDB();
  for (const tenant of await Course.distinct('tenant', { seeded: true })) {
    console.log(`School ${tenant}: ${await completeSeededCourses(tenant)} courses updated`);
  }
  await mongoose.disconnect();
})().catch((error) => { console.error(error.message); process.exit(1); });
