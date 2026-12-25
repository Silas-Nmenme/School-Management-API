// Usage: node scripts/create-superadmin.js you@example.com "StrongPassword" "Your Name"
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const Admin = require('../src/models/admin.schema');

(async () => {
  const [email, password, name = 'Platform Admin'] = process.argv.slice(2);
  if (!email || !password || password.length < 8) throw new Error('Provide an email and a password of 8+ characters');
  await mongoose.connect(process.env.MONGODB_URI);
  const address = email.toLowerCase().trim();
  if (await Admin.exists({ email: address, tenant: null })) throw new Error('An account with this email already exists');
  await Admin.create({ name, email: address, password: await bcrypt.hash(password, 12), role: 'superadmin' });
  console.log('Super administrator created');
})().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => mongoose.disconnect());
