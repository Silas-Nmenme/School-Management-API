const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const connectDB = require('./src/config/db.js');
const studentRoutes = require('./src/routes/students.routes.js');
const adminRoutes = require('./src/routes/admin.routes.js');
const applicationsRoutes = require('./src/routes/applications.routes.js');
const facultyRoutes = require('./src/routes/faculty.routes.js');
const departmentRoutes = require('./src/routes/department.routes.js');
const seedRoutes = require('./src/routes/seed.routes.js');
const contactRoutes = require('./src/routes/contact.routes.js');
const visitRoutes = require('./src/routes/visit.routes.js');
const supportRoutes = require('./src/routes/support.routes.js');
const staffRoutes = require('./src/routes/staff.routes.js');
const tenantRoutes = require('./src/routes/tenant.routes.js');
const academicsRoutes = require('./src/routes/academics.routes.js');
const lmsRoutes = require('./src/routes/lms.routes.js');
const filesRoutes = require('./src/routes/files.routes.js');
const paymentsRoutes = require('./src/routes/payments.routes.js');
const examsRoutes = require('./src/routes/exams.routes.js');
const { resolveTenant } = require('./src/middlewares/tenant.js');
const { getAllStudents, getAllCourses } = require('./src/controller/admins.controller.js');
const { isAuthenticated } = require('./src/middlewares/isAuth.js');
const { getEmailService } = require("./src/emails/service.js");

const app = express();

// Initialize email service at startup
try {
    getEmailService();
    console.log('✓ Email service initialized at startup');
} catch (error) {
    console.error('✗ Email service initialization failed:', error.message);
}

// Middleware
app.use(express.json({
  limit: '1mb',
  verify: (req, res, buffer) => {
    req.rawBody = buffer;
  }
}));
app.use(morgan('dev'));
app.use((req, res, next) => {
  req.body ??= {};
  next();
});

const PORT = process.env.PORT || 3000;
const FRONTEND_URL = 'https://myedvora.vercel.app';
const configuredFrontendOrigins = [process.env.FRONTEND_URL, process.env.APP_URL]
  .flatMap((value) => String(value || '').split(','))
  .map((value) => value.trim())
  .filter(Boolean);
const allowedFrontendOrigins = new Set([FRONTEND_URL, ...configuredFrontendOrigins]);

// CORS Setup
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedFrontendOrigins.has(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Origin not allowed by CORS'));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-Tenant-Slug"],
  credentials: true
}));

app.use(resolveTenant);

// Health Check Route
app.get('/api/health', (req, res) => {
  res.status(200).json({
    message: 'Welcome to the Student Management API!',
    environment: process.env.NODE_ENV || 'development',
    frontend: FRONTEND_URL,
    status: 'OK'
  });
});


// API Routes
// Both must come before the routes they watch
app.use(require('./src/middlewares/error-alerts'));
app.use(['/api/students/login', '/api/staff/login', '/api/admin/login'], require('./src/middlewares/two-factor'));
app.use('/api/students', studentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/applications', applicationsRoutes);
app.use('/api/faculties', facultyRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/seed', seedRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/visits', visitRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/desk', require('./src/routes/desk.routes.js'));
app.use('/api/staff', staffRoutes);
app.use('/api/tenants', tenantRoutes);
app.use('/api/academics', academicsRoutes);
app.use('/api/lms', lmsRoutes);
app.use('/api/files', filesRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/exams', examsRoutes);
app.use('/api/platform', require('./src/routes/platform.routes.js'));
app.use('/api/school-deletion', require('./src/routes/school-deletion.routes.js'));
app.use('/api/billing', require('./src/routes/billing.routes.js'));
app.use('/api/account', require('./src/routes/account.routes.js'));
app.use('/api/tools', require('./src/routes/school-tools.routes.js'));
app.use('/api/helpdesk', require('./src/routes/helpdesk.routes.js'));

app.use(express.static(path.join(__dirname, 'frontend')));

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

app.use((error, req, res, next) => {
  console.error('Unhandled API error:', error);
  res.status(error.status || 500).json({
    success: false,
    message: error.status ? error.message : 'Internal server error'
  });
});

// Start server
connectDB().then(() => {
  return require('./src/services/subscription-migration').synchronizeExistingSubscriptions();
}).then(() => {
  app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`);
    console.log(`Allowed frontend origin: ${FRONTEND_URL}`);
  });
}).catch((error) => {
  console.error("MongoDB Connection Failed:", error.message);
  process.exit(1);
});
