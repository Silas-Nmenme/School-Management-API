// Removes old single-school unique indexes. Back up the database first.
// Usage: node scripts/fix-indexes.js
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const names = ['faculty', 'department', 'settings', 'course', 'student', 'staff', 'admin'];

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  for (const name of names) {
    try {
      const Model = require(`../src/models/${name}.schema`);
      console.log(name, 'removed:', await Model.syncIndexes());
    } catch (error) {
      console.error(name, 'failed:', error.message);
      process.exitCode = 1;
    }
  }
})().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
