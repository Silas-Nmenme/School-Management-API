const Student = require("../models/student.schema.js");
const Course = require("../models/course.schema.js");
const CourseMaterial = require("../models/course-material.schema");
const FileAsset = require("../models/file-asset.schema");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const saltRounds = 10;
const uuid = require("uuid").v4;
const token = uuid(); // Generate a unique token for the student
const { parseUserAgent } = require("../utils/userAgentParser");
const { getEmailService } = require("../emails/service.js");
const { tenantFilter } = require("../middlewares/tenant");
const { studentCourseMaterialFilter } = require("../services/course-material-access");
const { findAcceptedAdmission } = require("../services/student-admission");

const { generateStudentId } = require('../services/student-id');

const registerStudent = async (req, res) => {
       const { studentId, Firstname, Lastname, email, age, phone, password, confirmpassword } = req.body;
    // Validate required fields
    if (!studentId || !Firstname || !Lastname || !email || !age || !phone || !password || !confirmpassword) {
        return res.status(400).json({ message: "All fields are required including studentId" });
    }
    
    // Verify that studentId is valid and exists (check format and in system)
    if (!studentId.toString().trim()) {
        return res.status(400).json({ message: "studentId cannot be empty" });
    }
       const parsedAge = Number(age);
    if (isNaN(parsedAge) || parsedAge <= 0) {
        return res.status(400).json({ message: 'Age must be a positive number' });
    }
        if (password.length < 8) {
            return res.status(400).json({ message: "Password must be at least 8 characters long" });
        }
        // Check if the student already exists
        const existingStudent = await Student.findOne(tenantFilter(req, { email }));
        if (existingStudent) {
            return res.status(400).json({ message: "Student already exists" });
        }

        // Validate password match
        if (password !== confirmpassword) {
            return res.status(400).json({ message: "Passwords do not match" });
        }

        // Hash the password
        const hashedPassword = await bcrypt.hash(password, saltRounds);

        // Create a new student using the provided studentId
         const newStudent = new Student({
        tenant: req.tenantId,
        studentId,
        Firstname,
        Lastname,
        email,
        age: parsedAge,
        phone,
        password: hashedPassword,
        token: token
    });


        // Save the student to the database
        await newStudent.save();

        //Prepare registration details to return (excluding password)
        const registrationDetails = {
            studentId: newStudent.studentId,
            Firstname: newStudent.Firstname,
            Lastname: newStudent.Lastname,
            email: newStudent.email,
            age: newStudent.age,
            phone: newStudent.phone,
            registrationDate: newStudent.createdAt
        };

        res.status(201).json({ message: "Student registered successfully", registrationDetails });
        console.log("New student registered:", registrationDetails);

        // Send welcome email using template with student ID (non-blocking)
        const studentData = {
            Firstname: newStudent.Firstname,
            Lastname: newStudent.Lastname,
            studentId: newStudent.studentId,
            email: newStudent.email,
            age: newStudent.age,
            phone: newStudent.phone,
            registrationDate: new Date(newStudent.createdAt).toLocaleDateString(),
            tenantSlug: req.tenant?.slug
        };
        
        try {
            const emailService = getEmailService();
            emailService.sendWelcomeEmail(studentData, password).then(result => {
                if (result.success) {
                    console.log(`✓ Welcome email sent to ${newStudent.email} with Student ID: ${newStudent.studentId}`);
                } else {
                    console.error(`✗ Failed to send welcome email:`, result.error);
                }
            }).catch(emailError => {
                console.error("✗ Failed to send welcome email:", emailError.message);
                // Don't fail the registration if email fails
            });

            // Send admin notification email about new student registration (non-blocking)
            emailService.sendAdminNotificationEmail(
                process.env.ADMIN_EMAIL || 'silasonyekachi15@gmail.com',
                'New Student Registration',
                `A new student has registered in the system.`,
                {
                    STUDENT_NAME: `${newStudent.Firstname} ${newStudent.Lastname}`,
                    STUDENT_ID: newStudent.studentId,
                    STUDENT_EMAIL: newStudent.email,
                    STUDENT_PHONE: newStudent.phone,
                    STUDENT_AGE: newStudent.age,
                    REGISTRATION_DATE: new Date(newStudent.createdAt).toLocaleDateString()
                }
            ).then(result => {
                if (result.success) {
                    console.log(`✓ Admin notification sent for new student: ${newStudent.studentId}`);
                } else {
                    console.error(`✗ Failed to send admin notification:`, result.error);
                }
            }).catch(emailError => {
                console.error("✗ Failed to send admin notification email:", emailError.message);
                // Don't fail the registration if email fails
            });
        } catch (emailInitError) {
            console.error("✗ Email service not available:", emailInitError.message);
        }

        return newStudent;
};

const loginStudent = async (req, res) => {
    try {
        const { email, password } = req.body;

        // Validate required fields
        if (!email || !password) {
            return res.status(400).json({ message: "Email and password are required" });
        }

        // Find if student exists
        const student = await Student.findOne(tenantFilter(req, { email }));
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }
        if (student.isActive === false) {
            return res.status(403).json({ message: "Student account is inactive" });
        }

        // Compare the provided password with the stored hashed password
        const isMatch = await bcrypt.compare(password, student.password);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid credentials" });
        }
        const payload = {
            email: student.email,
            id: student._id,
            role: 'student',
            tenantId: student.tenant ? String(student.tenant) : undefined,
            mustChangePassword: student.mustChangePassword === true
        }

        // Generate a new token
        const token = jwt.sign(
            payload,
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRATION } // Token expiration time
        );

        // Capture login details
        const forwardedIps = req.headers['x-forwarded-for'] ? req.headers['x-forwarded-for'].split(',').map(ip => ip.trim()) : [];
        const clientIp = forwardedIps.length > 0 ? forwardedIps[0] : req.ip || req.connection.remoteAddress || 'Unknown';

        const parsedUA = parseUserAgent(req.headers['user-agent']);

        const loginData = {
            email: student.email,
            loginTime: new Date().toLocaleString(),
            ip: clientIp,
            location: req.headers['x-forwarded-for'] || req.ip || 'Unknown', // Full forwarded IPs for location
            deviceInfo: `${parsedUA.os} ${parsedUA.deviceModel} (${parsedUA.deviceType})`,
            browserInfo: `${parsedUA.browser} ${parsedUA.browserVersion}`,
            os: parsedUA.os,
            deviceModel: parsedUA.deviceModel,
            browser: parsedUA.browser,
            browserVersion: parsedUA.browserVersion,
            deviceType: parsedUA.deviceType,
            sessionId: req.sessionID || 'N/A',
            authMethod: 'Password',
            isSuspicious: false, // Set based on your logic
            securityStatus: 'Verified', // Add security status
            riskLevel: 'Low' // Add risk level based on logic
        };

        // Send login alert email using template (non-blocking)
        try {
            const emailService = getEmailService();
            emailService.sendLoginAlert(loginData).then(result => {
                if (result.success) {
                    console.log(`✓ Login alert email sent to: ${loginData.email}`);
                } else {
                    console.error(`✗ Failed to send login alert email to ${loginData.email}:`, result.message);
                }
            }).catch(emailError => {
                console.error("✗ Error sending login alert email:", emailError.message || emailError);
            });
        } catch (emailInitError) {
            console.error("✗ Email service not available:", emailInitError.message);
        }

        const studentPayload = {
            studentId: student.studentId,
            Firstname: student.Firstname,
            Lastname: student.Lastname,
            email: student.email,
            age: student.age,
            phone: student.phone
        };

        return res.status(200).json({
            message: "Login successful",
            token,
            mustChangePassword: student.mustChangePassword === true,
            student: studentPayload
        });
    } catch (error) {
        console.error("Error logging in student:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

const changeStudentPassword = async (req, res) => {
    try {
        const { currentPassword, newPassword, confirmPassword } = req.body || {};
        if (!currentPassword || !newPassword || !confirmPassword) {
            return res.status(400).json({ message: "Current password, new password, and confirmation are required" });
        }
        if (newPassword.length < 8) {
            return res.status(400).json({ message: "New password must be at least 8 characters long" });
        }
        if (newPassword !== confirmPassword) {
            return res.status(400).json({ message: "New passwords do not match" });
        }

        const student = await Student.findOne(tenantFilter(req, { _id: req.auth.id }));
        if (!student || student.isActive === false) {
            return res.status(404).json({ message: "Student account not found or inactive" });
        }
        if (!await bcrypt.compare(currentPassword, student.password)) {
            return res.status(401).json({ message: "Current password is incorrect" });
        }
        if (await bcrypt.compare(newPassword, student.password)) {
            return res.status(400).json({ message: "Choose a password different from your temporary password" });
        }

        student.password = await bcrypt.hash(newPassword, saltRounds);
        student.mustChangePassword = false;
        await student.save();

        const token = jwt.sign({
            email: student.email,
            id: student._id,
            role: 'student',
            tenantId: student.tenant ? String(student.tenant) : undefined
        }, process.env.JWT_SECRET, {
            expiresIn: process.env.JWT_EXPIRATION
        });

        return res.status(200).json({
            message: "Password changed successfully",
            token,
            mustChangePassword: false
        });
    } catch (error) {
        console.error("Error changing student password:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

const forgetPassword = async (req, res) => {
    const { email } = req.body;
    try {
        // Validate required fields
        if (!email) {
            return res.status(400).json({ message: "Email is required" });
        }

        // Find the student by email
        const student = await Student.findOne(tenantFilter(req, { email }));
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        // Generate a 6 digit otp with math.random()
        const otp = Math.floor(100000 + Math.random() * 900000).toString();

        student.otpHash = crypto.createHash('sha256').update(otp).digest('hex');
        student.otpExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
        student.resetTokenHash = undefined;
        student.resetTokenExpiresAt = undefined;
        student.otpverified = false;
        await student.save();

        // Log email configuration status
        console.log("Email configuration check:");
        console.log("- EMAIL_USER:", process.env.EMAIL_USER ? "set" : "NOT SET");
        console.log("- EMAIL_PASS:", process.env.EMAIL_PASS ? "set" : "NOT SET");
        console.log("- Sending OTP to:", student.email);

        // Send OTP email with proper await and error handling
        try {
            const emailService = getEmailService();
            
            // Add reset URL to the OTP email data
            const otpData = {
                Firstname: student.Firstname,
                email: student.email,
                otp: otp,
                tenantSlug: req.tenant?.slug
            };
            
            // Await the email sending to ensure it completes
            const emailResult = await emailService.sendOtpEmail(otpData, otp);
            
            if (emailResult.success) {
                console.log(`✓ OTP email sent successfully to: ${student.email}`);
            } else {
                console.error(`✗ Failed to send OTP email to ${student.email}:`, emailResult.error);
                // Still return success to the user but log the error
                return res.status(200).json({ message: "OTP sent to your email" });
            }
        } catch (emailInitError) {
            console.error("✗ Email service error:", emailInitError.message);
            // Log more details for debugging
            if (emailInitError.code === 'EAUTH') {
                console.error("✗ Authentication failed. Please check EMAIL_USER and EMAIL_PASS in .env file");
            } else if (emailInitError.code === 'ENOTFOUND') {
                console.error("✗ SMTP server not found. Please check your email configuration");
            }
            return res.status(500).json({ message: "Failed to send OTP email. Please try again later." });
        }

        // Return success without OTP (security best practice)
        return res.status(200).json({ message: "OTP sent to your email" });
    }
    catch (error) {
        console.error("Error in forget password:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
}
const verifyOtp = async (req, res) => {
    const { otp, email } = req.body;
    try {
        if (!otp || !email) {
            return res.status(400).json({ message: "Email and OTP are required" });
        }
        const student = await Student.findOne(tenantFilter(req, { email: email.toLowerCase().trim() }));
        if (!student) {
            return res.status(404).json({ message: "Invalid OTP" });
        }
        if (!student.otpHash || !student.otpExpiresAt || student.otpExpiresAt.getTime() < Date.now()) {
            return res.status(400).json({ message: "OTP has expired" });
        }
        const suppliedHash = crypto.createHash('sha256').update(String(otp)).digest('hex');
        if (typeof student.otpHash !== 'string' ||
            suppliedHash.length !== student.otpHash.length ||
            !crypto.timingSafeEqual(Buffer.from(suppliedHash), Buffer.from(student.otpHash))) {
            return res.status(400).json({ message: "Invalid OTP" });
        }

        const resetToken = crypto.randomBytes(32).toString('hex');
        student.resetTokenHash = crypto.createHash('sha256').update(resetToken).digest('hex');
        student.resetTokenExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
        student.otpHash = undefined;
        student.otpExpiresAt = undefined;
        student.otpverified = true;
        await student.save();

        return res.status(200).json({ message: "OTP verified successfully", studentId: student._id, resetToken });
    } catch (error) {
        console.error("Error verifying OTP:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
}

const resetPassword = async (req, res) => {
    const { confirmedPassword, newPassword, resetToken } = req.body;
    const { studentId } = req.params;
    console.log(studentId)
    // Validate required fields
    if (!studentId || !newPassword || !resetToken) {
        return res.status(400).json({ message: "Student ID and new password are required" });
    }
    if (newPassword !== confirmedPassword) {
        return res.status(400).json({ message: "Passwords do not match" });
    }
    if (newPassword.length < 8) {
        return res.status(400).json({ message: "New password must be at least 8 characters long" });
    }

    try {
        // Find the student by ID
        const student = await Student.findOne(tenantFilter(req, { _id: studentId }));
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }
        if (!student.resetTokenHash || !student.resetTokenExpiresAt || student.resetTokenExpiresAt.getTime() < Date.now()) {
            return res.status(400).json({ message: "Reset session has expired" });
        }
        const suppliedResetHash = crypto.createHash('sha256').update(resetToken).digest('hex');
        if (typeof student.resetTokenHash !== 'string' ||
            suppliedResetHash.length !== student.resetTokenHash.length ||
            !crypto.timingSafeEqual(Buffer.from(suppliedResetHash), Buffer.from(student.resetTokenHash))) {
            return res.status(400).json({ message: "Invalid reset session" });
        }
        // Hash the new password
        const hashedPassword = await bcrypt.hash(newPassword, saltRounds);
        student.password = hashedPassword;
        student.otpverified = false;
        student.resetTokenHash = undefined;
        student.resetTokenExpiresAt = undefined;
        await student.save();

        // Send password reset confirmation email (non-blocking)
        try {
            const emailService = getEmailService();
            emailService.sendPasswordResetEmail({
                ...student.toObject(),
                tenantSlug: req.tenant?.slug
            }).then(result => {
                if (result.success) {
                    console.log(`✓ Password reset email sent to: ${student.email}`);
                } else {
                    console.error(`✗ Failed to send password reset email to ${student.email}:`, result.error);
                }
            }).catch(emailError => {
                console.error("✗ Error sending password reset email:", emailError.message || emailError);
            });
        } catch (emailInitError) {
            console.error("Email service not available:", emailInitError.message);
        }

        return res.status(200).json({ message: "Password reset successfully" });
    }
    catch (error) {
        console.error("Error resetting password:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};
// Sign-out must always succeed: the browser discards the token either way
const logoutStudent = async (req, res) => {
    try {
        const token = String(req.headers.authorization || '').replace(/^Bearer /, '');
        const decoded = token && jwt.verify(token, process.env.JWT_SECRET);
        if (decoded?.role === 'student') {
            await Student.updateOne(tenantFilter(req, { _id: decoded.id }), { token: null });
        }
    } catch (error) {
        console.error("Logout cleanup skipped:", error.message);
    }
    return res.status(200).json({ message: "Logout successful" });
};

const getStudentCount = async (req, res) => {
    try {
        const count = await Student.countDocuments(tenantFilter(req));
        return res.status(200).json({ totalStudents: count });
    } catch (error) {
        console.error("Error getting student count:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

// New methods for student dashboard
const getProfile = async (req, res) => {
    try {
        const studentId = req.student.id; // Assuming JWT middleware sets req.student
        const student = await Student.findOne(tenantFilter(req, { _id: studentId })).select('Firstname Lastname email age phone studentId currentLevel');
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }
        const admission = await findAcceptedAdmission(req, student.email);
        return res.status(200).json({ profile: student, admission });
    } catch (error) {
        console.error("Error getting profile:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

const updateProfile = async (req, res) => {
    try {
        const studentId = req.student.id;
        const { Firstname, Lastname, age, phone } = req.body;
        const student = await Student.findOne(tenantFilter(req, { _id: studentId }));
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }
        if (Firstname) student.Firstname = Firstname;
        if (Lastname) student.Lastname = Lastname;
        if (age) student.age = age;
        if (phone) student.phone = phone;
        await student.save();

        // Send profile update confirmation email (non-blocking)
        try {
            const emailService = getEmailService();
            emailService.sendProfileUpdateEmail(student).catch(emailError => {
                console.error("Failed to send profile update email:", emailError.message);
                // Don't fail the profile update if email fails
            });
        } catch (emailInitError) {
            console.error("Email service not available:", emailInitError.message);
        }

        return res.status(200).json({ message: "Profile updated successfully", profile: student });
    } catch (error) {
        console.error("Error updating profile:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

const getCourses = async (req, res) => {
    try {
        const studentId = req.student.id;
        const student = await Student.findOne(tenantFilter(req, { _id: studentId })).select('courses');
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }
        return res.status(200).json({ courses: student.courses });
    } catch (error) {
        console.error("Error getting courses:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

const getGrades = async (req, res) => {
    try {
        const studentId = req.student.id;
        const student = await Student.findOne(tenantFilter(req, { _id: studentId })).select('grades');
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }
        return res.status(200).json({ grades: student.grades });
    } catch (error) {
        console.error("Error getting grades:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

const getExams = async (req, res) => {
    try {
        const studentId = req.student.id;
        const student = await Student.findOne(tenantFilter(req, { _id: studentId })).select('exams');
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }
        return res.status(200).json({ exams: student.exams });
    } catch (error) {
        console.error("Error getting exams:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

const getRecentActivity = async (req, res) => {
    try {
        const studentId = req.student.id;
        const student = await Student.findOne(tenantFilter(req, { _id: studentId })).select('recentActivity');
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }
        return res.status(200).json({ recentActivity: student.recentActivity });
    } catch (error) {
        console.error("Error getting recent activity:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

const registerForCourse = async (req, res) => {
    try {
        const studentId = req.student.id;
        const { courseId } = req.body;

        if (!courseId) {
            return res.status(400).json({ message: "Course ID is required" });
        }

        // Find the student
        const student = await Student.findOne(tenantFilter(req, { _id: studentId }));
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        // Find the course
        let course;
        if (/^[0-9a-fA-F]{24}$/.test(courseId)) {
            course = await Course.findOne(tenantFilter(req, { _id: courseId })).populate('instructor');
        } else {
            course = await Course.findOne(tenantFilter(req, { courseId })).populate('instructor');
        }
        if (!course) {
            return res.status(404).json({ message: "Course not found" });
        }

        if (course.department || course.programme) {
            return res.status(409).json({
                message: "Curriculum courses must be registered through the academic offering for the active semester"
            });
        }

        if (!course.isActive) {
            return res.status(400).json({ message: "Course is not active" });
        }

        // Check if student is already enrolled
        if (course.students.includes(studentId)) {
            return res.status(400).json({ message: "Student is already enrolled in this course" });
        }

        // Check if course is full
        if (course.students.length >= course.maxStudents) {
            return res.status(400).json({ message: "Course is full" });
        }

        // Check if student already has this course in their courses array
        const alreadyEnrolled = student.courses.some(c => c.courseId === course.courseId);
        if (alreadyEnrolled) {
            return res.status(400).json({ message: "Student is already enrolled in this course" });
        }

        // Enroll student
        course.students.push(studentId);
        student.courses.push({
            _id: course._id,
            courseId: course.courseId,
            name: course.name,
            description: course.description,
            materials: []
        });

        // Add to recent activity
        student.recentActivity.push({
            action: `Registered for course: ${course.name}`,
            timestamp: new Date(),
            details: `Course ID: ${course.courseId}`
        });

        // Save both
        await course.save();
        await student.save();

        // Send course registration confirmation email (non-blocking)
        try {
            const emailService = getEmailService();
            emailService.sendCourseRegistrationEmail(student, course).then(result => {
                if (result.success) {
                    console.log(`✓ Course registration email sent to: ${student.email}`);
                } else {
                    console.error(`✗ Failed to send course registration email to ${student.email}:`, result.error);
                }
            }).catch(emailError => {
                console.error("✗ Error sending course registration email:", emailError.message || emailError);
            });
        } catch (emailInitError) {
            console.error("✗ Email service not available:", emailInitError.message);
        }

        return res.status(200).json({ message: "Successfully registered for the course" });
    } catch (error) {
        console.error("Error registering for course:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

const unregisterForCourse = async (req, res) => {
    try {
        const studentId = req.student.id;
        const { courseId } = req.body;

        if (!courseId) {
            return res.status(400).json({ message: "Course ID is required" });
        }

        // Find the student
        const student = await Student.findOne(tenantFilter(req, { _id: studentId }));
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        // Find the course
        let course;
        if (/^[0-9a-fA-F]{24}$/.test(courseId)) {
            course = await Course.findOne(tenantFilter(req, { _id: courseId })).populate('instructor');
        } else {
            course = await Course.findOne(tenantFilter(req, { courseId })).populate('instructor');
        }
        if (!course) {
            return res.status(404).json({ message: "Course not found" });
        }

        // Check if student is enrolled
        if (!course.students.includes(studentId)) {
            return res.status(400).json({ message: "Student is not enrolled in this course" });
        }

        // Check if student has this course in their courses array
        const courseIndex = student.courses.findIndex(c => c.courseId === course.courseId);
        if (courseIndex === -1) {
            return res.status(400).json({ message: "Student is not enrolled in this course" });
        }

        // Unenroll student
        course.students.pull(studentId);
        student.courses.splice(courseIndex, 1);

        // Add to recent activity
        student.recentActivity.push({
            action: `Unregistered from course: ${course.name}`,
            timestamp: new Date(),
            details: `Course ID: ${course.courseId}`
        });

        // Save both
        await course.save();
        await student.save();

        // Send course unregistration confirmation email (non-blocking)
        try {
            const emailService = getEmailService();
            emailService.sendCourseUnregistrationEmail(student, course).catch(emailError => {
                console.error("Failed to send course unregistration email:", emailError.message);
                // Don't fail the unregistration if email fails
            });
        } catch (emailInitError) {
            console.error("Email service not available:", emailInitError.message);
        }

        return res.status(200).json({ message: "Successfully unregistered from the course" });
    } catch (error) {
        console.error("Error unregistering for course:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

const registerForExams = async (req, res) => {
    try {
        const studentId = req.student.id;
        const { courseIds } = req.body;

        // Validate input
        if (!courseIds || !Array.isArray(courseIds) || courseIds.length === 0) {
            return res.status(400).json({ message: "Course IDs are required and must be a non-empty array" });
        }

        // Find the student
        const student = await Student.findOne(tenantFilter(req, { _id: studentId }));
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        const registeredExams = [];
        const errors = [];
        
        // Get course IDs that the student is already registered for
        const enrolledCourseIds = student.courses.map(c => c.courseId);
        const registeredExamCourseIds = student.exams.map(e => e.courseId);

        for (const courseId of courseIds) {
            // Find the course (handle both MongoDB _id and courseId string formats)
            let course;
            try {
                if (/^[0-9a-fA-F]{24}$/.test(courseId)) {
                    course = await Course.findOne(tenantFilter(req, { _id: courseId }));
                } else {
                    course = await Course.findOne(tenantFilter(req, { courseId }));
                }
            } catch (courseError) {
                errors.push(`Invalid course ID format: ${courseId}`);
                continue;
            }

            if (!course) {
                errors.push(`Course with ID ${courseId} not found`);
                continue;
            }

            // Check if student is enrolled in this course (using courseId which is reliably stored)
            if (!enrolledCourseIds.includes(course.courseId)) {
                errors.push(`Student is not enrolled in course: ${course.name}`);
                continue;
            }

            // Check if already registered for exam
            if (registeredExamCourseIds.includes(course.courseId)) {
                errors.push(`Already registered for exam in course: ${course.name}`);
                continue;
            }

            // Register for exam
            student.exams.push({
                courseId: course.courseId,
                name: course.name,
                description: course.description || "",
                materials: []
            });

            registeredExams.push(course.name);
        }

        if (registeredExams.length === 0) {
            return res.status(400).json({ 
                message: "No valid courses to register for exams", 
                errors 
            });
        }

        // Add to recent activity
        student.recentActivity.push({
            action: `Registered for exams: ${registeredExams.join(', ')}`,
            timestamp: new Date(),
            details: `Registered for ${registeredExams.length} exam(s)`
        });

        // Save student
        await student.save();

        return res.status(200).json({
            message: `Successfully registered for exams in ${registeredExams.length} course(s)`,
            registeredCourses: registeredExams,
            errors: errors.length > 0 ? errors : undefined
        });
    } catch (error) {
        console.error("Error registering for exams:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

const clearExamRegistrations = async (req, res) => {
    try {
        const studentId = req.student.id;
        const { courseIds } = req.body;

        if (!courseIds || !Array.isArray(courseIds) || courseIds.length === 0) {
            return res.status(400).json({ message: "Course IDs are required and must be an array" });
        }

        // Find the student
        const student = await Student.findOne(tenantFilter(req, { _id: studentId }));
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }

        const clearedExams = [];
        const errors = [];

        for (const courseId of courseIds) {
            // Find the exam registration
            const examIndex = student.exams.findIndex(e => e.courseId === courseId);
            
            if (examIndex === -1) {
                errors.push(`Student is not registered for exam in course ID: ${courseId}`);
                continue;
            }

            // Get exam details before removing
            const exam = student.exams[examIndex];
            
            // Remove from exams
            student.exams.splice(examIndex, 1);

            // Add to recent activity
            student.recentActivity.push({
                action: `Cleared exam registration: ${exam.name}`,
                timestamp: new Date(),
                details: `Course ID: ${courseId}`
            });

            clearedExams.push(exam.name);
        }

        if (clearedExams.length === 0) {
            return res.status(400).json({ message: "No valid exams to clear", errors });
        }

        // Save student
        await student.save();

        return res.status(200).json({
            message: `Successfully cleared exam registrations for ${clearedExams.length} course(s)`,
            clearedExams: clearedExams,
            errors: errors.length > 0 ? errors : undefined
        });
    } catch (error) {
        console.error("Error clearing exam registrations:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

const getLibraryResources = async (req, res) => {
    try {
        const query = tenantFilter(req, await studentCourseMaterialFilter(req));
        const materials = await CourseMaterial.find(query)
            .populate({
                path: 'offering',
                populate: { path: 'course', select: 'name courseId' }
            })
            .populate('uploadedBy', 'firstName lastName')
            .sort({ createdAt: -1 });
        const keys = materials.map(material => material.fileKey);
        const assets = keys.length
            ? await FileAsset.find(tenantFilter(req, {
                purpose: 'course-material',
                status: 'uploaded',
                key: { $in: keys }
            })).select('_id key originalName mimeType sizeBytes').lean()
            : [];
        const assetByKey = new Map(assets.map(asset => [asset.key, asset]));
        const resources = materials.map(material => {
            const asset = assetByKey.get(material.fileKey);
            return {
                id: material._id,
                title: material.title,
                description: material.description,
                type: material.mimeType,
                author: material.uploadedBy
                    ? `${material.uploadedBy.firstName} ${material.uploadedBy.lastName}`.trim()
                    : 'School staff',
                courseName: material.offering?.course?.name || '',
                available: Boolean(asset),
                assetId: asset?._id || null,
                fileName: asset?.originalName || null,
                sizeBytes: asset?.sizeBytes || null,
                visibility: material.visibility,
                createdAt: material.createdAt
            };
        });
        return res.status(200).json({ resources });
    } catch (error) {
        console.error("Error getting library resources:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

const Support = require("../models/support.schema.js");

const submitSupportRequest = async (req, res) => {
    try {
        const studentId = req.student.id;
        const subject = String(req.body?.subject || '').trim();
        const message = String(req.body?.message || '').trim();
        const category = req.body?.category || 'General';

        if (!subject || !message) {
            return res.status(400).json({ message: "Subject and message are required" });
        }
        if (!['General', 'Technical', 'Billing', 'Academic'].includes(category)) {
            return res.status(400).json({ message: "Choose a valid category" });
        }

        // Name and email come from the signed-in account, not the form
        const student = await Student.findOne(tenantFilter(req, { _id: studentId })).select('Firstname Lastname email');
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }
        const studentName = `${student.Firstname} ${student.Lastname}`.trim();
        const studentEmail = student.email;

        // Create new support request
        const newSupport = new Support({
            tenant: req.tenantId,
            studentId,
            studentName,
            studentEmail,
            subject,
            category,
            message
        });

        await newSupport.save();

        // Send email
        const supportData = {
            studentName,
            studentEmail,
            subject,
            message,
            category
        };
        
        try {
            const emailService = getEmailService();
            emailService.sendSupportRequest(supportData).catch(emailError => {
                console.error("Failed to send support email:", emailError);
            });
        } catch (emailInitError) {
            console.error("Email service not available:", emailInitError.message);
        }

        return res.status(201).json({ message: "Support request submitted successfully" });
    } catch (error) {
        console.error("Error submitting support request:", error);
        return res.status(500).json({ message: "Internal server error" });
    }
};

module.exports = {
    registerStudent,
    loginStudent,
    changeStudentPassword,
    forgetPassword,
    verifyOtp,
    resetPassword,
    logoutStudent,
    getStudentCount,
    getProfile,
    updateProfile,
    getCourses,
    getGrades,
    getExams,
    getRecentActivity,
    registerForCourse,
    unregisterForCourse,
    registerForExams,
    clearExamRegistrations,
    getLibraryResources,
    submitSupportRequest
};
