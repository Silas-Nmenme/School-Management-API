const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const schoolContext = require('../utils/school-context');
const layoutEmail = require('./layout');

const SITE = String(process.env.FRONTEND_URL || 'https://myedvora.vercel.app').split(',')[0].trim().replace(/\/$/, '');
const escapeText = (value) => String(value ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const schoolName = () => schoolContext.getStore()?.name || 'Edvora';
const normalise = (key) => key.toLowerCase().replace(/_/g, '');

// Fills placeholders and replaces the old hard-coded branding with the current school's
const render = (html, variables = {}) => {
  const school = schoolContext.getStore();
  const name = escapeText(schoolName());
  const values = {
    schoolname: schoolName(),
    supportemail: school?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
    supportphone: school?.contactPhone || process.env.SUPPORT_PHONE || '',
    admindashboardurl: frontendUrl('admin'),
    staffportalurl: frontendUrl('staff'),
    courseurl: frontendUrl('academics'),
    updatedate: new Date().toLocaleDateString('en-GB'),
    submissiondate: new Date().toLocaleDateString('en-GB'),
    updatedby: 'A school administrator',
    year: new Date().getFullYear(),
    currentyear: new Date().getFullYear()
  };
  Object.entries(variables).forEach(([key, value]) => { values[normalise(key)] = value; });
  return html
    .replace(/https:\/\/via\.placeholder\.com\/[^"')\s]+/g, school?.logoUrl || `${SITE}/logo.png`)
    .replace(/Bethel College|Student Management System/g, () => name)
    .replace(/©\s*20\d\d/g, `© ${new Date().getFullYear()}`)
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key) => {
      const value = values[normalise(key)];
      if (value === undefined) console.warn(`Email placeholder not filled: ${key}`);
      return /content|section|nextsteps|block/.test(normalise(key)) ? String(value ?? '') : escapeText(value);
    });
};
const frontendUrl = (route, user) => {
    const tenantSlug = user?.tenantSlug || user?.tenant?.slug || schoolContext.getStore()?.slug;
    return `${SITE}/${tenantSlug ? `?school=${encodeURIComponent(tenantSlug)}` : ''}#/${route}`;
};

// Validate email credentials on startup
const validateEmailConfig = () => {
    const emailUser = process.env.EMAIL_USER;
    const emailPass = process.env.EMAIL_PASS;
    
    if (!emailUser || !emailPass) {
        console.warn('⚠️ Email credentials not configured. Emails will fail to send.');
        console.warn('   Please set EMAIL_USER and EMAIL_PASS in your .env file');
        return false;
    }
    
    if (!emailUser.includes('@')) {
        console.warn('⚠️ EMAIL_USER appears to be invalid (should be an email address)');
        return false;
    }
    
    console.log('✓ Email configuration validated');
    return true;
};

// Run validation immediately
const isEmailConfigured = validateEmailConfig();

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

// Verify transporter connection on startup (only if credentials exist)
if (isEmailConfigured) {
    transporter.verify((error, success) => {
        if (error) {
            console.error('✗ Email transporter verification failed:', error.message);
            console.error('   Please check your EMAIL_USER and EMAIL_PASS in .env file');
            console.error('   For Gmail, make sure you\'re using an App Password, not your regular password');
        } else {
            console.log('✓ Email transporter verified and ready');
        }
    });
}

// Helper function to send email with template
const sendTemplateEmail = async (to, subject, templateName, variables) => {
    try {
        // Read the template file
        const templatePath = path.join(__dirname, 'templates', `${templateName}.html`);
        
        let htmlContent = '';
        try {
            htmlContent = fs.readFileSync(templatePath, 'utf-8');
        } catch (err) {
            console.warn(`Template not found: ${templateName}, using plain text`);
            htmlContent = `<p>${subject}</p><pre>${JSON.stringify(variables, null, 2)}</pre>`;
        }

        htmlContent = layoutEmail(render(htmlContent, variables));

        const mailOptions = {
            from: `"${schoolName().replace(/"/g, '')}" <${process.env.EMAIL_USER}>`,
            to,
            subject: subject.replace(/Student Management System/g, schoolName()),
            html: htmlContent
        };

        const info = await transporter.sendMail(mailOptions);
        console.log(`✓ Email sent to ${to}, messageId: ${info.messageId}`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error(`✗ Failed to send email to ${to}:`, error.message);
        return { success: false, error: error.message };
    }
};

const sendEmail = async (to, subject, html) => {
    try {
        const mailOptions = {
            from: `"${schoolName().replace(/"/g, '')}" <${process.env.EMAIL_USER}>`,
            to,
            subject,
            html: layoutEmail(html)
        };

        const info = await transporter.sendMail(mailOptions);
        console.log(`✓ Email sent to ${to}, messageId: ${info.messageId}`);
        return { success: true, messageId: info.messageId };
    } catch (error) {
        console.error(`✗ Failed to send email to ${to}:`, error.message);
        return { success: false, error: error.message };
    }
};

/**
 * Send welcome email to new student
 */
const sendWelcomeEmail = async (studentData, password) => {
    const variables = {
        firstname: studentData.firstname || studentData.firstName || studentData.Firstname || '',
        lastname: studentData.lastname || studentData.lastName || studentData.Lastname || '',
        studentId: studentData.studentId || '',
        email: studentData.email || '',
        age: studentData.age || '',
        phone: studentData.phone || '',
        registrationDate: studentData.registrationDate || new Date().toLocaleDateString(),
        loginUrl: frontendUrl('login', studentData),
        tempPassword: password || 'Check your email for password',
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        studentData.email,
        'Welcome to Student Management System!',
        'welcome-email',
        variables
    );
};

/**
 * Send login alert email
 */
const sendLoginAlert = async (loginData) => {
    const variables = {
        EMAIL: loginData.email || '',
        LOGIN_TIME: loginData.loginTime || new Date().toLocaleString(),
        IP_ADDRESS: loginData.ip || 'Unknown',
        LOCATION: loginData.location || 'Unknown',
        DEVICE_INFO: loginData.deviceInfo || 'Unknown Device',
        BROWSER_INFO: loginData.browserInfo || 'Unknown Browser',
        SESSION_ID: loginData.sessionId || 'N/A',
        SECURITY_STATUS: loginData.isSuspicious ? 'Suspicious' : 'Normal',
        RISK_LEVEL: loginData.riskLevel || (loginData.isSuspicious ? 'High' : 'Low'),
        AUTH_METHOD: loginData.authMethod || 'Password',
        SECURITY_URL: frontendUrl('profile', loginData)
    };

    const subject = loginData.isSuspicious ? '⚠️ Suspicious Login Detected' : 'New Login to Your Account';

    return await sendTemplateEmail(
        loginData.email,
        subject,
        'login-alert-email',
        variables
    );
};

/**
 * Send OTP verification email
 */
const sendOtpEmail = async (studentData, otp) => {
    const variables = {
        firstname: studentData.Firstname || studentData.firstName || '',
        email: studentData.email || '',
        otp: otp || '',
        resetUrl: frontendUrl('reset', studentData),
        requestTime: new Date().toLocaleString(),
        otpExpiry: '10 minutes',
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        studentData.email,
        'Your OTP Verification Code',
        'otp-verification-email',
        variables
    );
};

/**
 * Send password reset confirmation email
 */
const sendPasswordResetEmail = async (studentData) => {
    const variables = {
        firstname: studentData.Firstname || studentData.firstName || '',
        lastname: studentData.Lastname || studentData.lastName || '',
        email: studentData.email || '',
        resetTime: new Date().toLocaleString(),
        loginUrl: frontendUrl('login', studentData),
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        studentData.email,
        'Password Reset Successful',
        'password-reset-confirmation',
        variables
    );
};

/**
 * Alias for password reset confirmation (keeps older controller callers working)
 */
const sendPasswordResetConfirmationEmail = async (studentData) => {
    return await sendPasswordResetEmail(studentData);
};

/**
 * Send admin promotion email
 */
const sendAdminPromotionEmail = async (studentData) => {
    const variables = {
        firstname: studentData.Firstname || studentData.firstName || '',
        lastname: studentData.Lastname || studentData.lastName || '',
        email: studentData.email || '',
        STUDENT_ID: studentData.studentId || studentData._id || 'N/A',
        EMAIL: studentData.email || '',
        PROMOTION_DATE: new Date().toLocaleDateString(),
        PROMOTED_BY: studentData.promotedBy || 'System Administrator',
        ADMIN_DASHBOARD_URL: frontendUrl('admin', studentData),
        ADMIN_SUPPORT_EMAIL: process.env.SUPPORT_EMAIL || 'support@example.com',
        adminPortalUrl: frontendUrl('admin', studentData),
        promotionDate: new Date().toLocaleDateString(),
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        studentData.email,
        'You Have Been Promoted to Admin',
        'admin-promotion-email',
        variables
    );
};

/**
 * Send admin notification email
 */
const sendAdminNotificationEmail = async (adminEmail, subject, message, details = {}) => {
    const variables = {
        ADMIN_EMAIL: adminEmail || '',
        MESSAGE: message || `${subject}. ${Object.values(details).filter((v) => typeof v === 'string').join(', ')}`,
        NOTIFICATION_TIME: new Date().toLocaleString(),
        ...details
    };

    return await sendTemplateEmail(
        adminEmail,
        subject,
        'admin-notification-email',
        variables
    );
};

/**
 * Send course registration confirmation
 */
const sendCourseRegistrationEmail = async (studentData, courseData) => {
    const variables = {
        firstname: studentData.Firstname || studentData.firstName || '',
        lastname: studentData.Lastname || studentData.lastName || '',
        email: studentData.email || '',
        courseName: courseData.name || '',
        courseId: courseData.courseId || '',
        registrationDate: new Date().toLocaleDateString(),
        courseUrl: frontendUrl('academics', courseData),
        instructorName: courseData.instructor?.Firstname || courseData.instructor?.firstName || courseData.instructor?.name || 'Instructor',
        updateDate: new Date().toLocaleDateString(),
        updateTime: new Date().toLocaleTimeString(),
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        studentData.email,
        `Course Registration: ${courseData.name}`,
        'course-update-email',
        variables
    );
};

/**
 * Send application notification email (to applicant)
 */
const sendApplicationNotificationEmail = async (email, applicationData) => {
    // Format dates
    const submissionDate = applicationData.submissionDate 
        ? new Date(applicationData.submissionDate).toLocaleDateString('en-US', { year: 'numeric', month: 'numeric', day: 'numeric' })
        : new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'numeric', day: 'numeric' });
    
    const reviewDate = applicationData.reviewedAt 
        ? new Date(applicationData.reviewedAt).toLocaleDateString('en-US', { year: 'numeric', month: 'numeric', day: 'numeric' })
        : 'Pending';

    // Determine status class for CSS styling
    const statusClass = (applicationData.status || 'Pending').toLowerCase().replace(/\s+/g, '-');

    // Build next steps based on application status
    let nextStepsContent = '';
    switch (applicationData.status) {
        case 'Pending':
            nextStepsContent = '<p>Your application is currently in our review queue. Our admissions committee will carefully evaluate your qualifications and will contact you within 5-7 business days with a decision.</p>';
            break;
        case 'Under Review':
            nextStepsContent = '<p>Your application is currently being reviewed by our admissions committee. We will notify you of the outcome shortly. In the meantime, please ensure we have your correct contact information.</p>';
            break;
        case 'Approved':
            nextStepsContent = '<p>Congratulations! Your application has been approved. We will be in touch with you shortly regarding the next steps in the admission process, including enrollment details and required documentation.</p>';
            break;
        case 'Accepted':
            nextStepsContent = '<p>🎉 Welcome to our institution! Your application has been accepted. Please complete your enrollment process by following the instructions we\'ll send you shortly. If you have any questions, don\'t hesitate to contact our admissions office.</p>';
            break;
        case 'Rejected':
            nextStepsContent = '<p>Thank you for considering our institution. Unfortunately, at this time, we are unable to offer you admission. We encourage you to apply again in the future. For more information or to discuss your application, please contact our admissions office.</p>';
            break;
        default:
            nextStepsContent = '<p>Your application is being processed. We will contact you soon with an update on your application status.</p>';
    }

    // Build remarks section if remarks exist
    let remarksSection = '';
    if (applicationData.remarks && applicationData.remarks.trim()) {
        remarksSection = `<div class="remarks-section">
            <h4>📌 Remarks from Review Committee:</h4>
            <div class="remarks-content">
                ${applicationData.remarks}
            </div>
        </div>`;
    }

    const variables = {
        APPLICANT_NAME: applicationData.applicantName || 'Applicant',
        EMAIL: email || '',
        APPLICATION_ID: applicationData.id || 'N/A',
        APPLICATION_STATUS: applicationData.status || 'Pending',
        STATUS_CLASS: statusClass,
        SUBMISSION_DATE: submissionDate,
        SUBMISSION_TIME: applicationData.submissionDate ? new Date(applicationData.submissionDate).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }) : 'N/A',
        FACULTY: applicationData.facultyName || applicationData.faculty || 'Not specified',
        DEPARTMENT: applicationData.departmentName || applicationData.department || 'Not specified',
        COURSE: applicationData.course || 'Not specified',
        REMARKS: applicationData.remarks || '',
        REMARKS_SECTION: remarksSection,
        NEXT_STEPS_CONTENT: nextStepsContent,
        REVIEW_DATE: reviewDate,
        STUDENT_ID: applicationData.studentId || 'N/A',
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        SUPPORT_EMAIL: process.env.SUPPORT_EMAIL || 'support@example.com',
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || '',
        SUPPORT_PHONE: process.env.SUPPORT_PHONE || '+1-800-000-0000'
    };

    return await sendTemplateEmail(
        email,
        'Application Status Update',
        'application-notification-email',
        variables
    );
};

/**
 * Send application notification email to admin
 */
const sendAdminApplicationNotificationEmail = async (adminEmail, applicationData) => {
    const variables = {
        APPLICATION_ID: applicationData._id || applicationData.id || '',
        APPLICANT_NAME: `${applicationData.firstName} ${applicationData.lastName}` || '',
        APPLICANT_EMAIL: applicationData.email || '',
        APPLICANT_PHONE: applicationData.phone || '',
        APPLICANT_ADDRESS: applicationData.address || 'N/A',
        HIGH_SCHOOL: applicationData.highSchool || '',
        GPA: applicationData.gpa || 'Not provided',
        SAT_SCORE: applicationData.satScore || 'Not provided',
        ACT_SCORE: applicationData.actScore || 'Not provided',
        FACULTY: applicationData.facultyName || applicationData.faculty || '',
        DEPARTMENT: applicationData.departmentName || applicationData.department || '',
        COURSE: applicationData.course || '',
        ESSAY: applicationData.essay || 'No essay provided',
        APPLICATION_STATUS: applicationData.status || 'Pending',
        SUBMISSION_DATE: new Date(applicationData.submissionDate).toLocaleDateString() || new Date().toLocaleDateString(),
        SUBMISSION_TIME: new Date(applicationData.submissionDate).toLocaleTimeString() || new Date().toLocaleTimeString(),
        ADMIN_PORTAL_LINK: frontendUrl('applications', applicationData),
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        SUPPORT_EMAIL: process.env.SUPPORT_EMAIL || 'support@example.com',
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || '',
        SUPPORT_PHONE: process.env.SUPPORT_PHONE || '+1-800-000-0000'
    };

    return await sendTemplateEmail(
        adminEmail,
        'New Student Application Submitted - Action Required',
        'admin-application-notification',
        variables
    );
};

/**
 * Send visit confirmation email
 */
const sendVisitConfirmationEmail = async (visitorData, visitData) => {
    const variables = {
        firstname: visitorData.Firstname || visitorData.firstName || '',
        email: visitorData.email || '',
        visitDate: visitData.visitDate || '',
        visitTime: visitData.visitTime || '',
        purpose: visitData.purpose || '',
        confirmationNumber: visitData.confirmationNumber || '',
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        visitorData.email,
        'Visit Confirmation',
        'visit-confirmation-email',
        variables
    );
};

/**
 * Send visit status update email
 */
const sendVisitStatusUpdateEmail = async (visitData) => {
    const status = visitData.status || '';
    const statusLower = status.toLowerCase();
    
    // Build next steps based on status
    let nextSteps = '';
    if (statusLower === 'confirmed') {
        nextSteps = `<div class="next-steps">
            <ul>
                <li><strong>Arrival:</strong> Please arrive 15 minutes before your scheduled visit time</li>
                <li><strong>Duration:</strong> Plan for 1.5-2 hours for your campus tour and information session</li>
                <li><strong>Parking:</strong> Visitor parking is available in the main lot near the admissions building</li>
                <li><strong>ID:</strong> Bring a valid photo ID for check-in</li>
            </ul>
            <p><strong>Meeting Point:</strong> Admissions Office, Main Building</p>
        </div>`;
    }
    
    // Build status message based on status
    let statusMessage = '';
    if (statusLower === 'confirmed') {
        statusMessage = '<p>We look forward to seeing you on campus and showing you what makes Bethel College special!</p>';
    } else if (statusLower === 'cancelled') {
        statusMessage = "<p>We're sorry we won't be able to host your visit at this time. Please don't hesitate to contact us if you'd like to schedule a visit for a different date.</p>";
    } else if (statusLower === 'pending') {
        statusMessage = "<p>We'll be in touch soon with more details about your visit. Thank you for your patience.</p>";
    }
    
    // Build admin notes if present
    let adminNotes = '';
    if (visitData.adminNotes) {
        adminNotes = `<div class="next-steps">
            <h3>Additional Notes from Admissions:</h3>
            <p>${visitData.adminNotes}</p>
        </div>`;
    }

    const variables = {
        FIRST_NAME: visitData.visitor?.firstName || visitData.visitorName || '',
        LAST_NAME: visitData.visitor?.lastName || '',
        email: visitData.visitor?.email || '',
        visitDate: visitData.visitDate || '',
        visitTime: visitData.visitTime || '',
        purpose: visitData.purpose || '',
        STATUS: visitData.status || '',
        confirmationNumber: visitData.confirmationNumber || '',
        NEXT_STEPS: nextSteps,
        STATUS_MESSAGE: statusMessage,
        ADMIN_NOTES: adminNotes,
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        visitData.visitor?.email,
        'Visit Status Update',
        'visit-status-update-email',
        variables
    );
};

/**
 * Send visit deletion email
 */
const sendVisitDeletionEmail = async (visitData) => {
    const variables = {
        firstname: visitData.visitor?.firstName || visitData.visitorName || '',
        email: visitData.visitor?.email || '',
        visitDate: visitData.visitDate || '',
        visitTime: visitData.visitTime || '',
        purpose: visitData.purpose || '',
        confirmationNumber: visitData.confirmationNumber || '',
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        visitData.visitor?.email,
        'Visit Cancelled',
        'visit-notification-email',
        variables
    );
};

/**
 * Send profile update email
 */
const sendProfileUpdateEmail = async (studentData) => {
    const variables = {
        firstname: studentData.Firstname || studentData.firstName || '',
        lastname: studentData.Lastname || studentData.lastName || '',
        email: studentData.email || '',
        updateTime: new Date().toLocaleString(),
        profileUrl: frontendUrl('profile', studentData),
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        studentData.email,
        'Profile Updated',
        'settings-update-email',
        variables
    );
};

/**
 * Send course unregistration email
 */
const sendCourseUnregistrationEmail = async (studentData, courseData) => {
    const variables = {
        firstname: studentData.Firstname || studentData.firstName || '',
        lastname: studentData.Lastname || studentData.lastName || '',
        email: studentData.email || '',
        courseName: courseData.name || '',
        courseId: courseData.courseId || '',
        unregistrationDate: new Date().toLocaleDateString(),
        coursesUrl: frontendUrl('academics', studentData),
        instructorName: courseData.instructor?.Firstname || courseData.instructor?.firstName || courseData.instructor?.name || 'Instructor',
        updateDate: new Date().toLocaleDateString(),
        updateTime: new Date().toLocaleTimeString(),
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        studentData.email,
        `Course Unregistration: ${courseData.name}`,
        'course-update-email',
        variables
    );
};

/**
 * Send support request email
 */
const sendSupportRequest = async (supportData) => {
    const variables = {
        name: supportData.name || '',
        email: supportData.email || '',
        subject: supportData.subject || '',
        message: supportData.message || '',
        submissionTime: new Date().toLocaleString()
    };

    return await sendTemplateEmail(
        process.env.SUPPORT_EMAIL || 'support@example.com',
        `Support Request: ${supportData.subject || 'New Inquiry'}`,
        'contact-confirmation-email',
        variables
    );
};

/**
 * Send account deletion email
 */
const sendAccountDeletionEmail = async (userData, options = {}) => {
    const variables = {
        firstname: userData.Firstname || userData.firstName || '',
        lastname: userData.Lastname || userData.lastName || '',
        email: userData.email || '',
        studentId: userData.studentId || userData._id || 'N/A',
        deletionDate: new Date().toLocaleDateString(),
        deletionMethod: options.method || 'Self Deletion',
        REQUESTED_BY: options.adminEmail || options.requestedBy || 'Self',
        adminEmail: options.adminEmail || '',
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || '',
        SUPPORT_URL: frontendUrl('support', userData),
        SUPPORT_EMAIL: process.env.SUPPORT_EMAIL || 'support@example.com'
    };

    return await sendTemplateEmail(
        userData.email,
        'Account Deletion Confirmation',
        'account-deletion-email',
        variables
    );
};

/**
 * Send staff welcome email
 */
const sendStaffWelcomeEmail = async (staffData) => {
    const variables = {
        firstname: staffData.Firstname || staffData.firstName || staffData.firstname || '',
        lastname: staffData.Lastname || staffData.lastName || staffData.lastname || '',
        email: staffData.email || '',
        phone: staffData.phone || '',
        role: staffData.role || 'Staff',
        department: staffData.department || '',
        staffId: staffData.staffId || staffData._id || '',
        registrationDate: staffData.registrationDate || new Date().toLocaleDateString(),
        loginUrl: staffData.loginUrl || frontendUrl('login', staffData),
        tempPassword: staffData.tempPassword || 'Check your email for password',
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        staffData.email,
        'Welcome to the Team!',
        'staff-welcome-email',
        variables
    );
};

/**
 * Send course creation email
 */
const sendCourseCreationEmail = async (courseData) => {
    const variables = {
        MESSAGE: `New course created: ${courseData.name} (${courseData.courseId || 'no code'})`,
        courseName: courseData.name || '',
        courseId: courseData.courseId || '',
        instructor: courseData.instructor || '',
        creationDate: new Date().toLocaleDateString(),
        courseUrl: frontendUrl('academics', courseData),
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        schoolContext.getStore()?.contactEmail || process.env.ADMIN_EMAIL || process.env.EMAIL_USER,
        `New Course Created: ${courseData.name}`,
        'admin-notification-email',
        variables
    );
};

/**
 * Send course update email
 */
const sendCourseUpdateEmail = async (courseData) => {
    const instructorEmail = courseData.instructor?.email || courseData.instructorEmail || schoolContext.getStore()?.contactEmail || process.env.ADMIN_EMAIL || process.env.EMAIL_USER;
    const variables = {
        instructorName: courseData.instructor?.name || courseData.instructorName || '',
        courseName: courseData.name || '',
        courseId: courseData.courseId || '',
        updateDate: new Date().toLocaleDateString(),
        updateTime: new Date().toLocaleTimeString(),
        courseUrl: frontendUrl('academics', courseData),
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        instructorEmail,
        `Course Updated: ${courseData.name}`,
        'course-update-email',
        variables
    );
};

/**
 * Send course deletion email
 */
const sendCourseDeletionEmail = async (courseData) => {
    const instructorEmail = courseData.instructor?.email || courseData.instructorEmail || schoolContext.getStore()?.contactEmail || process.env.ADMIN_EMAIL || process.env.EMAIL_USER;
    const variables = {
        instructorName: courseData.instructor?.name || courseData.instructorName || '',
        courseName: courseData.name || '',
        courseId: courseData.courseId || '',
        deletionDate: new Date().toLocaleDateString(),
        deletionTime: new Date().toLocaleTimeString(),
        coursesUrl: frontendUrl('academics', courseData),
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        instructorEmail,
        `Course Deleted: ${courseData.name}`,
        'course-deletion-email',
        variables
    );
};

/**
 * Send settings update email
 */
const sendSettingsUpdateEmail = async (settings, adminEmail) => {
    const variables = {
        adminEmail: adminEmail || '',
        updateTime: new Date().toLocaleString(),
        settingsUrl: frontendUrl('settings', settings),
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        adminEmail,
        'Settings Updated',
        'settings-update-email',
        variables
    );
};

/**
 * Send contact form confirmation email to the user
 */
const sendContactConfirmationEmail = async (contactData) => {
    const variables = {
        name: contactData.name || '',
        email: contactData.email || '',
        subject: contactData.subject || '',
        message: contactData.message || '',
        submissionDate: new Date().toLocaleDateString(),
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        contactData.email,
        'We Received Your Message - Student Management System',
        'contact-confirmation-email',
        variables
    );
};

/**
 * Send contact form notification email to admin
 */
const sendAdminContactNotificationEmail = async (adminEmail, contactData) => {
    const variables = {
        name: contactData.name || '',
        email: contactData.email || '',
        subject: contactData.subject || '',
        message: contactData.message || '',
        submissionDate: new Date().toLocaleDateString(),
        submissionTime: new Date().toLocaleTimeString(),
        messageId: contactData._id || 'N/A',
        adminDashboardUrl: frontendUrl('requests', contactData),
        supportEmail: schoolContext.getStore()?.contactEmail || process.env.SUPPORT_EMAIL || process.env.EMAIL_USER,
        supportPhone: schoolContext.getStore()?.contactPhone || process.env.SUPPORT_PHONE || ''
    };

    return await sendTemplateEmail(
        adminEmail,
        `New Contact Message from ${contactData.name} - ${contactData.subject}`,
        'admin-contact-notification',
        variables
    );
};

/**
 * Get email service instance - returns an object with all email methods
 */
const getEmailService = () => {
    return {
        sendEmail,
        sendWelcomeEmail,
        sendLoginAlert,
        sendOtpEmail,
        sendPasswordResetEmail,
        sendAdminPromotionEmail,
        sendAdminNotificationEmail,
        sendCourseRegistrationEmail,
        sendApplicationNotificationEmail,
        sendAdminApplicationNotificationEmail,
        sendVisitConfirmationEmail,
        sendVisitStatusUpdateEmail,
        sendVisitDeletionEmail,
        sendProfileUpdateEmail,
        sendCourseUnregistrationEmail,
        sendSupportRequest,
        sendAccountDeletionEmail,
        sendStaffWelcomeEmail,
        sendCourseCreationEmail,
        sendCourseUpdateEmail,
        sendCourseDeletionEmail,
        sendSettingsUpdateEmail,
        sendContactConfirmationEmail,
        sendAdminContactNotificationEmail,
        // staff-specific notifications
        sendStudentRecordUpdateNotification: async (adminEmail, payload) => {
            const variables = {
                studentId: payload.studentId || 'N/A',
                studentName: payload.studentName || 'N/A',
                updatedFields: payload.updatedFields || 'N/A',
                staffName: payload.staffName || 'Staff',
                staffEmail: payload.staffEmail || '',
                updateTime: payload.updateTime || new Date().toLocaleString(),
                supportEmail: process.env.SUPPORT_EMAIL || 'support@example.com'
            };
            return await sendTemplateEmail(adminEmail, `Student Record Updated: ${variables.studentId}`, 'student-record-updated-by-staff', variables);
        },
        sendStaffPasswordChangeConfirmation: async (staffEmail, payload) => {
            const variables = {
                firstname: payload.firstname || '',
                email: staffEmail,
                changedAt: payload.changedAt || new Date().toLocaleString(),
                changedBy: payload.changedBy || payload.firstname || 'Staff Member',
                supportEmail: process.env.SUPPORT_EMAIL || 'support@example.com'
            };
            return await sendTemplateEmail(staffEmail, 'Password Changed — Confirmation', 'staff-password-change-confirmation', variables);
        },
        sendStudentUpdateNotificationToStudent: async (studentEmail, payload) => {
            const variables = {
                firstname: payload.firstname || payload.studentName?.split(' ')[0] || '',
                studentId: payload.studentId || 'N/A',
                updatedFields: payload.updatedFields || 'N/A',
                staffName: payload.staffName || 'Staff',
                staffEmail: payload.staffEmail || '',
                updateTime: payload.updateTime || new Date().toLocaleString(),
                supportEmail: process.env.SUPPORT_EMAIL || 'support@example.com'
            };
            return await sendTemplateEmail(studentEmail, 'Your Student Profile Was Updated', 'student-record-updated-for-student', variables);
        }
    };
};

module.exports = {
    getEmailService,
    sendEmail,
    sendWelcomeEmail,
    sendLoginAlert,
    sendOtpEmail,
    sendPasswordResetEmail,
    sendPasswordResetConfirmationEmail,
    sendAdminPromotionEmail,
    sendAdminNotificationEmail,
    sendCourseRegistrationEmail,
    sendApplicationNotificationEmail,
    sendAdminApplicationNotificationEmail,
    sendVisitConfirmationEmail,
    sendVisitStatusUpdateEmail,
    sendVisitDeletionEmail,
    sendProfileUpdateEmail,
    sendCourseUnregistrationEmail,
    sendSupportRequest,
    sendAccountDeletionEmail,
    sendStaffWelcomeEmail,
    sendCourseCreationEmail,
    sendCourseUpdateEmail,
    sendCourseDeletionEmail,
    sendSettingsUpdateEmail
};
