const { createDownloadUrl } = require('../services/object-storage.service');
const Student = require("../models/student.schema.js");
const Staff = require("../models/staff.schema.js");
const Admin = require("../models/admin.schema.js");
const Course = require("../models/course.schema.js");
const Settings = require("../models/settings.schema.js");
const Application = require("../models/application.schema.js");
const CourseRegistration = require("../models/course-registration.schema");
const Invoice = require("../models/invoice.schema");
const Exam = require("../models/exam.schema");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const saltRounds = 10;
const uuid = require("uuid").v4;
const token = uuid(); // Generate a unique token for the student
const { getEmailService } = require("../emails/service.js");
const { tenantFilter } = require("../middlewares/tenant");
const {
    AdmissionAccountError,
    acceptApplicationAndProvisionStudent,
    resendApplicationCredentials
} = require("../services/admission-student-account");

const { generateStudentId } = require('../services/student-id');

const addStudent = async (req, res) => {
    const { Firstname, Lastname, FirstName, LastName, email, age, phone, password, confirmpassword } = req.body;
    const resolvedFirstname = Firstname || FirstName;
    const resolvedLastname = Lastname || LastName;
    // Validate required fields
    if (!resolvedFirstname || !resolvedLastname || !email || !age || !phone || !password) {
        return res.status(400).json({ message: "All fields are required" });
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
        if (confirmpassword && password !== confirmpassword) {
            return res.status(400).json({ message: "Passwords do not match" });
        }

        // Hash the password
        const hashedPassword = await bcrypt.hash(password, saltRounds);

        const studentId = await generateStudentId(req); // Generate a unique student ID

        // Create a new student
         const newStudent = new Student({
        tenant: req.tenantId,
        studentId,
        Firstname: resolvedFirstname,
        Lastname: resolvedLastname,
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
            FirstName: newStudent.FirstName,
            LastName: newStudent.LastName,
            email: newStudent.email,
            age: newStudent.age,
            phone: newStudent.phone
        };

        res.status(201).json({ message: "Student registered successfully", registrationDetails });
        console.log("New student registered:", registrationDetails);

        // Send welcome email (non-blocking)
        try {
            const emailService = getEmailService();
            const tempPassword = password;
            emailService.sendWelcomeEmail({
                Firstname: newStudent.Firstname,
                Lastname: newStudent.Lastname,
                studentId: newStudent.studentId,
                email: newStudent.email,
                tenantSlug: req.tenant?.slug
            }, tempPassword).then(result => {
                if (result.success) {
                    console.log(`✓ Welcome email sent to: ${newStudent.email}`);
                } else {
                    console.error(`✗ Failed to send welcome email to ${newStudent.email}:`, result.error);
                }
            }).catch(emailError => {
                console.error("✗ Error sending welcome email:", emailError.message || emailError);
            });
        } catch (emailInitError) {
            console.error("✗ Email service not available:", emailInitError.message);
        }

        return newStudent;
};


//Edit a student
const editStudent = async (req, res) => {
    const { id } = req.params;
    const { Firstname, Lastname, email, age, phone } = req.body || {};
    const adminId = req.student.id;
    try {
        const admin = await Admin.findOne(tenantFilter(req, { _id: adminId }));
        if (!admin) {
            return res.status(403).json({ message: "Admin not found" });
        }
        if (admin.role !== 'admin' && admin.role !== 'superadmin') {
            return res.status(403).json({ message: "Only admins can edit student" });
        }
        const student = await Student.findOne(tenantFilter(req, { _id: id }));
        if (!student) {
            return res.status(404).json({ message: "Student not found" });
        }
        // Update student details
        student.Firstname = Firstname || student.Firstname;
        student.Lastname = Lastname || student.Lastname;
        student.email = email || student.email;
        student.age = age || student.age;
        student.phone = phone || student.phone;
        await student.save();

        // Send student update notification email
        try {
            const emailService = getEmailService();
            emailService.sendWelcomeEmail(student).catch(emailError => {
                console.error("Failed to send student update notification email:", emailError.message);
            });
        } catch (emailInitError) {
            console.error("Email service not available:", emailInitError.message);
        }

        return res.status(200).json({ message: "Student updated successfully" });
    }
    catch (error) {
        console.error("Error editing student:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

const deleteStudent = async (req, res) => {
    const { id } = req.params;
    const adminId = req.student.id;
    try {
        const admin = await Admin.findOne(tenantFilter(req, { _id: adminId }));
        if (!admin || (admin.role !== 'admin' && admin.role !== 'superadmin')) {
            return res.status(403).json({ message: "Only admin can delete student" });
        }
        const deletedStudent = await Student.findOneAndDelete(tenantFilter(req, { _id: id }));
        if (!deletedStudent) {
            return res.status(404).json({ message: "Student not found" });
        }

        // Send account deletion email (non-blocking)
        try {
            const emailService = getEmailService();
            emailService.sendAccountDeletionEmail(deletedStudent, {
                method: 'Admin Deletion',
                requestedBy: req.user?.email || 'Admin'
            }).catch(emailError => {
                console.error("Failed to send account deletion email:", emailError.message);
                // Don't fail the deletion if email fails
            });
        } catch (emailInitError) {
            console.error("Email service not available:", emailInitError.message);
        }

        return res.status(200).json({ message: "Student deleted successfully" });
    } catch (error) {
        console.error("Error deleting student:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// Get all students
const getAllStudents = async (req, res) => {
    try {
        const students = await Student.find(tenantFilter(req));
        return res.status(200).json({ students});
    } catch (error) {
        console.error("Error fetching students:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};


// Staff Management Functions
const addStaff = async (req, res) => {
    const { firstName, lastName, email, phone, password, role, department, salary } = req.body;
    if (!firstName || !lastName || !email || !phone || !password || !role || !department) {
        return res.status(400).json({ message: "All required fields must be provided" });
    }
    if (password.length < 8) {
        return res.status(400).json({ message: "Password must be at least 8 characters long" });
    }
    const existingStaff = await Staff.findOne(tenantFilter(req, { email }));
    if (existingStaff) {
        return res.status(400).json({ message: "Staff member already exists" });
    }
    const hashedPassword = await bcrypt.hash(password, saltRounds);
    const newStaff = new Staff({
        tenant: req.tenantId,
        firstName,
        lastName,
        email,
        phone,
        password: hashedPassword,
        mustChangePassword: true,
        role,
        department,
        salary
    });
    await newStaff.save();

    // Send staff welcome email (include plaintext temporary password and keys matching template)
    try {
        const emailService = getEmailService();
        const tempPassword = password; // preserve plaintext temporary password for the welcome email
        const registrationDate = new Date().toLocaleString();
        const tenantQuery = req.tenant?.slug ? `?school=${encodeURIComponent(req.tenant.slug)}` : '';
        const loginUrl = `https://myedvora.vercel.app/${tenantQuery}#/login`;
        const supportEmail = process.env.SUPPORT_EMAIL || 'support@example.com';
        const supportPhone = process.env.SUPPORT_PHONE || '';
        const emailData = {
            firstname: newStaff.firstName,
            lastname: newStaff.lastName,
            email: newStaff.email,
            phone: newStaff.phone,
            role: newStaff.role,
            department: newStaff.department,
            staffId: newStaff._id,
            registrationDate,
            loginUrl,
            supportEmail,
            supportPhone,
            tempPassword
        };
        if (typeof emailService.sendStaffWelcomeEmail === 'function') {
            emailService.sendStaffWelcomeEmail(emailData).catch(emailError => {
                console.error("Failed to send staff welcome email:", emailError.message);
            });
        }
    } catch (emailInitError) {
        console.error("Email service not available:", emailInitError.message);
    }

    res.status(201).json({ message: "Staff member added successfully", staffId: newStaff._id });
};

const editStaff = async (req, res) => {
    const { staffId } = req.params;
    const updates = req.body;
    try {
        const staff = await Staff.findOneAndUpdate(tenantFilter(req, { _id: staffId }), updates, { new: true });
        if (!staff) {
            return res.status(404).json({ message: "Staff member not found" });
        }

        // Send staff update notification email
        try {
            const emailService = getEmailService();
            emailService.sendStaffWelcomeEmail({
                FirstName: staff.firstName,
                LastName: staff.lastName,
                email: staff.email,
                phone: staff.phone,
                role: staff.role,
                department: staff.department,
            studentId: staff._id
        }, 'Updated credentials').catch(emailError => {
            console.error("Failed to send staff update notification email:", emailError.message);
        });
        } catch (emailInitError) {
            console.error("Email service not available:", emailInitError.message);
        }

        res.status(200).json({ message: "Staff member updated successfully", staff });
    } catch (error) {
        console.error("Error editing staff:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

const deleteStaff = async (req, res) => {
    const { staffId } = req.params;
    try {
        const deletedStaff = await Staff.findOneAndDelete(tenantFilter(req, { _id: staffId }));
        if (!deletedStaff) {
            return res.status(404).json({ message: "Staff member not found" });
        }

        // Send account deletion email (non-blocking)
        try {
            const emailService = getEmailService();
            emailService.sendAccountDeletionEmail({
                FirstName: deletedStaff.firstName,
                LastName: deletedStaff.lastName,
                email: deletedStaff.email,
                age: null, // Staff doesn't have age
                phone: deletedStaff.phone,
                studentId: deletedStaff._id
            }, {
                method: 'Admin Deletion',
                requestedBy: req.user?.email || 'Admin'
            }).catch(emailError => {
                console.error("Failed to send staff account deletion email:", emailError.message);
                // Don't fail the deletion if email fails
            });
        } catch (emailInitError) {
            console.error("Email service not available:", emailInitError.message);
        }

        res.status(200).json({ message: "Staff member deleted successfully" });
    } catch (error) {
        console.error("Error deleting staff:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

const getAllStaff = async (req, res) => {
    try {
        const staff = await Staff.find(tenantFilter(req));
        res.status(200).json({ staff });
    } catch (error) {
        console.error("Error fetching staff:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};



// Course Management Functions
const addCourse = async (req, res) => {
    const { courseId, name, description, instructor, instructorModel, maxStudents, duration, startTime, endTime, days } = req.body;
    if (
        !courseId || !name || !instructor || !instructorModel || !maxStudents || !duration ||
        !startTime || !endTime || !days || !Array.isArray(days) || days.length === 0
    ) {
        return res.status(400).json({
            message: "All required fields must be provided, including instructor, instructorModel, startTime, endTime, and days."
        });
    }
    const existingCourse = await Course.findOne(tenantFilter(req, { courseId }));
    if (existingCourse) {
        return res.status(400).json({ message: "Course already exists" });
    }
    const newCourse = new Course({
        tenant: req.tenantId,
        courseId,
        name,
        description,
        instructor,
        instructorModel,
        maxStudents,
        duration,
        startTime,
        endTime,
        days
    });
    await newCourse.save();

    // Send course creation notification email to instructor
    try {
        const emailService = getEmailService();
        // Populate instructor data
        await newCourse.populate('instructor');
        emailService.sendCourseCreationEmail({
            ...newCourse.toObject(),
            instructorName: newCourse.instructor?.Firstname || newCourse.instructor?.firstName || 'Instructor',
            instructorEmail: newCourse.instructor?.email || process.env.ADMIN_EMAIL || 'admin@example.com'
        }).catch(emailError => {
            console.error("Failed to send course creation notification email:", emailError.message);
            // Don't fail the course creation if email fails
        });
    } catch (emailInitError) {
        console.error("Email service not available:", emailInitError.message);
    }

    res.status(201).json({
        message: "Course added successfully",
        course: {
            courseId: newCourse.courseId,
            name: newCourse.name,
            description: newCourse.description,
            instructor: newCourse.instructor,
            instructorModel: newCourse.instructorModel,
            maxStudents: newCourse.maxStudents,
            duration: newCourse.duration,
            startTime: newCourse.startTime,
            endTime: newCourse.endTime,
            days: newCourse.days
        }
    });
};

const editCourse = async (req, res) => {
    const { courseId } = req.params;
    const updates = req.body;
    try {
        const course = await Course.findOne(tenantFilter(req, { _id: courseId }));
        if (!course) {
            return res.status(404).json({ message: "Course not found" });
        }
        if (course.department || course.programme) {
            return res.status(409).json({ message: "Use the academic curriculum editor to update this course" });
        }
        const editableFields = ['courseId', 'name', 'description', 'instructor', 'instructorModel', 'maxStudents', 'duration', 'startTime', 'endTime', 'days', 'isActive'];
        const safeUpdates = Object.fromEntries(
            Object.entries(updates || {}).filter(([field]) => editableFields.includes(field))
        );
        Object.assign(course, safeUpdates);
        await course.save();

        // Send course update notification email to instructor
        try {
            const emailService = getEmailService();
            // Populate instructor data if not already populated
            if (!course.instructor?.email) {
                await course.populate('instructor');
            }
            emailService.sendCourseUpdateEmail({
                ...course.toObject(),
                instructorName: course.instructor?.Firstname || course.instructor?.firstName || 'Instructor',
                instructorEmail: course.instructor?.email || process.env.ADMIN_EMAIL || 'admin@example.com'
            }).catch(emailError => {
                console.error("Failed to send course update notification email:", emailError.message);
            });
        } catch (emailInitError) {
            console.error("Email service not available:", emailInitError.message);
        }

        res.status(200).json({ message: "Course updated successfully", course });
    } catch (error) {
        console.error("Error editing course:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

const deleteCourse = async (req, res) => {
    const { courseId } = req.params;
    try {
        const course = await Course.findOne(tenantFilter(req, { _id: courseId }));
        if (!course) {
            return res.status(404).json({ message: "Course not found" });
        }
        if (course.department || course.programme) {
            return res.status(409).json({ message: "Curriculum courses cannot be deleted; deactivate them in the academic curriculum editor" });
        }
        const deletedCourse = await Course.findOneAndDelete(tenantFilter(req, { _id: courseId }));

        // Send course deletion notification email to instructor
        try {
            const emailService = getEmailService();
            // Populate instructor data
            const populatedCourse = await deletedCourse.populate('instructor');
            emailService.sendCourseDeletionEmail({
                ...populatedCourse.toObject(),
                instructorName: populatedCourse.instructor?.Firstname || populatedCourse.instructor?.firstName || 'Instructor',
                instructorEmail: populatedCourse.instructor?.email || process.env.ADMIN_EMAIL || 'admin@example.com'
            }).catch(emailError => {
                console.error("Failed to send course deletion notification email:", emailError.message);
            });
        } catch (emailInitError) {
            console.error("Email service not available:", emailInitError.message);
        }

        res.status(200).json({ message: "Course deleted successfully" });
    } catch (error) {
        console.error("Error deleting course:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

const getAllCourses = async (req, res) => {
    try {
        const courses = await Course.find(tenantFilter(req))
            .populate({ path: 'instructor', select: 'firstName lastName email' })
            .populate({ path: 'department', select: 'name departmentId' })
            .populate({ path: 'programme', select: 'name code durationSemesters' });
        const formattedCourses = courses.map(course => ({
            _id: course._id,
            courseId: course.courseId,
            name: course.name,
            description: course.description,
            department: course.department,
            programme: course.programme,
            creditUnits: course.creditUnits,
            level: course.level,
            semester: course.semester,
            classification: course.classification,
            prerequisites: course.prerequisites,
            curriculumStatus: course.curriculumStatus,
            sourceReference: course.sourceReference,
            isActive: course.isActive,
            instructor: course.instructor,
            instructorModel: course.instructorModel,
            maxStudents: course.maxStudents,
            duration: course.duration,
            startTime: course.startTime,
            endTime: course.endTime,
            days: course.days
        }));
        res.status(200).json({ courses: formattedCourses });
    } catch (error) {
        console.error("Error fetching courses:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

const getCourseById = async (req, res) => {
    try {
        const { courseId } = req.params;
        const course = await Course.findOne(tenantFilter(req, { _id: courseId })).populate({
            path: 'instructor',
            select: 'firstName lastName email'
        });
        if (!course) {
            return res.status(404).json({ message: "Course not found" });
        }
        res.status(200).json({ course });
    } catch (error) {
        console.error("Error fetching course:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// Reports Functions
const generateStudentReport = async (req, res) => {
    try {
        const studentFilter = tenantFilter(req);
        const totalStudents = await Student.countDocuments(studentFilter);
        const studentsByAge = await Student.aggregate([
            { $match: studentFilter },
            { $group: { _id: "$age", count: { $sum: 1 } } }
        ]);
        const recentRegistrations = await Student.find(studentFilter).sort({ createdAt: -1 }).limit(10);
        res.status(200).json({
            totalStudents,
            studentsByAge,
            recentRegistrations
        });
    } catch (error) {
        console.error("Error generating student report:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

const generateCourseAnalytics = async (req, res) => {
    try {
        const courseFilter = tenantFilter(req);
        const totalCourses = await Course.countDocuments(courseFilter);
        const activeCourses = await Course.countDocuments(tenantFilter(req, { isActive: true }));
        const coursesWithEnrollment = await Course.aggregate([
            { $match: courseFilter },
            { $project: { name: 1, studentCount: { $size: "$students" } } }
        ]);
        res.status(200).json({
            totalCourses,
            activeCourses,
            coursesWithEnrollment
        });
    } catch (error) {
        console.error("Error generating course analytics:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// Settings Functions
const getSettings = async (req, res) => {
    try {
        let settings = await Settings.findOne(tenantFilter(req));
        if (!settings) {
            settings = new Settings({ tenant: req.tenantId, schoolName: req.tenant?.name, schoolEmail: req.tenant?.contactEmail || req.auth?.email, schoolPhone: req.tenant?.contactPhone });
            await settings.save();
        }
        res.status(200).json({ settings });
    } catch (error) {
        console.error("Error fetching settings:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

const updateSettings = async (req, res) => {
    const updates = req.body;
    try {
        let settings = await Settings.findOne(tenantFilter(req));
        if (!settings) {
            settings = new Settings({ tenant: req.tenantId, schoolName: req.tenant?.name, schoolEmail: req.tenant?.contactEmail || req.auth?.email, schoolPhone: req.tenant?.contactPhone });
        }
        Object.assign(settings, updates);
        await settings.save();

        // Send settings update notification email
        try {
            const emailService = getEmailService();
            emailService.sendSettingsUpdateEmail(settings, req.user?.email || 'Admin').catch(emailError => {
                console.error("Failed to send settings update notification email:", emailError.message);
            });
        } catch (emailInitError) {
            console.error("Email service not available:", emailInitError.message);
        }

        res.status(200).json({ message: "Settings updated successfully", settings });
    } catch (error) {
        console.error("Error updating settings:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// Dashboard Overview
const getDashboardOverview = async (req, res) => {
    try {
        const now = new Date();
        const [
            totalStudents,
            activeCourses,
            staffMembers,
            pendingApplications,
            totalApplications,
            recentApplications,
            pendingCourseRegistrations,
            openInvoices,
            upcomingExams
        ] = await Promise.all([
            Student.countDocuments(tenantFilter(req)),
            Course.countDocuments(tenantFilter(req, { isActive: true })),
            Staff.countDocuments(tenantFilter(req)),
            Application.countDocuments(tenantFilter(req, { status: 'Pending' })),
            Application.countDocuments(tenantFilter(req)),
            Application.find(tenantFilter(req)).sort({ submissionDate: -1 }).limit(5),
            CourseRegistration.countDocuments(tenantFilter(req, { status: 'pending' })),
            Invoice.countDocuments(tenantFilter(req, { status: { $in: ['issued', 'partially_paid', 'overdue'] } })),
            Exam.countDocuments(tenantFilter(req, { status: 'published', startsAt: { $gte: now } }))
        ]);
        res.status(200).json({
            totalStudents,
            activeCourses,
            staffMembers,
            totalApplications,
            pendingApplications,
            recentApplications,
            pendingCourseRegistrations,
            openInvoices,
            upcomingExams
        });
    } catch (error) {
        console.error("Error fetching dashboard overview:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// Application Management Functions
const getAllApplications = async (req, res) => {
    try {
        const applications = await Application.find(tenantFilter(req)).sort({ submissionDate: -1 });
        res.status(200).json({
            message: "All applications fetched successfully",
            totalApplications: applications.length,
            applications
        });
    } catch (error) {
        console.error("Error fetching applications:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

const getRecentApplications = async (req, res) => {
    try {
        const limit = req.query.limit ? parseInt(req.query.limit) : 10;
        const applications = await Application.find(tenantFilter(req))
            .sort({ submissionDate: -1 })
            .limit(limit);
        res.status(200).json({
            message: "Recent applications fetched successfully",
            totalApplications: applications.length,
            applications
        });
    } catch (error) {
        console.error("Error fetching recent applications:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

const getApplicationById = async (req, res) => {
    try {
        const { applicationId } = req.params;
        const application = await Application.findOne(tenantFilter(req, { _id: applicationId }));
        if (!application) {
            return res.status(404).json({ message: "Application not found" });
        }
        res.status(200).json({
            message: "Application fetched successfully",
            application
        });
    } catch (error) {
        console.error("Error fetching application:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

const getApplicationDocument = async (req, res) => {
    try {
        const application = await Application.findOne(tenantFilter(req, { _id: req.params.applicationId }));
        const document = application?.documents?.find((item) => item.type === req.params.type);
        if (!document) return res.status(404).json({ message: "Document not found" });
        const { key, provider, resourceType, format } = document;
        res.status(200).json(await createDownloadUrl({ key, provider, resourceType, format }));
    } catch (error) {
        console.error("Error opening application document:", error);
        res.status(500).json({ message: "Could not open the document" });
    }
};

const updateApplicationStatus = async (req, res) => {
    try {
        const { applicationId } = req.params;
        const { status, remarks } = req.body;

        // Validate application ID
        if (!applicationId) {
            return res.status(400).json({ message: "Application ID is required" });
        }

        // Validate status
        const validStatuses = ['Pending', 'Under Review', 'Approved', 'Rejected', 'Accepted'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({
                message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
            });
        }

        // Validate remarks if provided
        if (remarks && typeof remarks !== 'string') {
            return res.status(400).json({ message: "Remarks must be a string" });
        }

        const application = await Application.findOne(tenantFilter(req, { _id: applicationId }));

        if (!application) {
            return res.status(404).json({ message: "Application not found" });
        }

        let accountResult = null;
        if (status === 'Accepted') {
            accountResult = await acceptApplicationAndProvisionStudent(req, application, {
                age: req.body.age,
                admissionLevel: req.body.admissionLevel,
                remarks
            });
        } else {
            application.status = status;
            application.remarks = remarks || '';
            application.reviewedAt = new Date();
            await application.save();
        }

        // Prepare email data with all necessary information
        const emailData = {
            id: application._id,
            studentId: application.studentId,
            applicantName: `${application.firstName} ${application.lastName}`,
            email: application.email,
            applicantEmail: application.email,
            status: application.status,
            submissionDate: application.submissionDate,
            reviewedAt: application.reviewedAt,
            faculty: application.facultyName,
            department: application.departmentName,
            course: application.course,
            remarks: remarks || ''
        };

        // Send status update email to applicant (non-blocking)
        try {
            const emailService = getEmailService();
            emailService.sendApplicationNotificationEmail(application.email, emailData)
                .then(result => {
                    if (result.success) {
                        console.log(`✓ Status update email sent to applicant: ${application.email}`);
                        console.log(`  - Student ID: ${application.studentId}`);
                        console.log(`  - Status: ${status}`);
                        console.log(`  - Message ID: ${result.messageId}`);
                    } else {
                        console.error(`✗ Failed to send status update email:`, result.error);
                    }
                })
                .catch(emailError => {
                    console.error("✗ Error sending status update email:", emailError.message || emailError);
                });
        } catch (emailInitError) {
            console.error("✗ Email service not available:", emailInitError.message);
        }

        // Return success response with updated application details
        res.status(200).json({
            message: accountResult && !accountResult.credentialsSent && !accountResult.alreadyProvisioned
                ? "Admission accepted and student account created, but credential email could not be delivered"
                : "Application status updated successfully",
            credentialsSent: accountResult?.credentialsSent,
            studentAccountCreated: accountResult ? !accountResult.alreadyProvisioned : undefined,
            application: {
                _id: application._id,
                studentId: application.studentId,
                firstName: application.firstName,
                lastName: application.lastName,
                email: application.email,
                status: application.status,
                remarks: application.remarks,
                submissionDate: application.submissionDate,
                reviewedAt: application.reviewedAt,
                age: application.age,
                admissionLevel: application.admissionLevel,
                credentialsSentAt: application.credentialsSentAt,
                faculty: application.facultyName,
                department: application.departmentName,
                course: application.course
            }
        });

        console.log(`Application status updated - ID: ${application._id}, Student: ${application.studentId}, Status: ${status}`);

    } catch (error) {
        console.error("Error updating application status:", error);
        if (error instanceof AdmissionAccountError || error.statusCode) {
            return res.status(error.statusCode || 400).json({ message: error.message });
        }
        res.status(500).json({ message: "Internal server error" });
    }
};

const resendAcceptedApplicationCredentials = async (req, res) => {
    try {
        const application = await Application.findOne(tenantFilter(req, { _id: req.params.applicationId }));
        if (!application) {
            return res.status(404).json({ message: "Application not found" });
        }

        const result = await resendApplicationCredentials(req, application);
        if (!result.credentialsSent) {
            return res.status(502).json({
                message: "The student account remains active, but the credential email could not be delivered. You can retry."
            });
        }

        return res.status(200).json({ message: "Temporary login credentials sent to the applicant's email" });
    } catch (error) {
        console.error("Error resending admission credentials:", error);
        if (error instanceof AdmissionAccountError || error.statusCode) {
            return res.status(error.statusCode || 400).json({ message: error.message });
        }
        return res.status(500).json({ message: "Internal server error" });
    }
};

const getApplicationsByStatus = async (req, res) => {
    try {
        const { status } = req.params;
        const validStatuses = ['Pending', 'Under Review', 'Approved', 'Rejected', 'Accepted'];
        
        if (!validStatuses.includes(status)) {
            return res.status(400).json({
                message: `Invalid status. Must be one of: ${validStatuses.join(', ')}`
            });
        }

        const applications = await Application.find(tenantFilter(req, { status })).sort({ submissionDate: -1 });
        res.status(200).json({
            message: `Applications with status '${status}' fetched successfully`,
            totalApplications: applications.length,
            applications
        });
    } catch (error) {
        console.error("Error fetching applications by status:", error);
        res.status(500).json({ message: "Internal server error" });
    }
};

// Admin Authentication Functions
const adminLogin = async (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
        return res.status(400).json({ message: "Email and password are required" });
    }
    const address = String(email).toLowerCase().trim();
    // The platform owner can sign in even if the browser still remembers a school
    const platformAdmin = await Admin.findOne({ email: address, role: 'superadmin', tenant: null });
    if (!platformAdmin && req.tenant && req.tenant.status !== 'active') {
        return res.status(403).json({ message: req.tenant.status === 'pending' ? 'Your school is still awaiting approval' : 'This school portal is not active' });
    }
    const admin = platformAdmin || await Admin.findOne(tenantFilter(req, { email: address }));
    if (!admin) {
        return res.status(404).json({ message: "No administrator with this email for this school" });
    }
    if (!admin.isActive) {
        return res.status(403).json({ message: "Admin account is inactive" });
    }
    const isPasswordValid = await bcrypt.compare(password, admin.password);
    if (!isPasswordValid) {
        return res.status(401).json({ message: "Invalid credentials" });
    }
    const token = jwt.sign({ id: admin._id, email: admin.email, role: admin.role, tenantId: admin.tenant ? String(admin.tenant) : undefined, isAdmin: true }, process.env.JWT_SECRET, { expiresIn: '1h' });

    // Send login alert email
    try {
        const emailService = getEmailService();
        emailService.sendLoginAlert({
            email: admin.email,
            ip: req.ip || 'Unknown',
            location: 'Unknown',
            deviceInfo: req.get('User-Agent') || 'Unknown Device',
            browserInfo: 'Unknown Browser',
            isSuspicious: false,
            authMethod: 'Password'
        }).catch(emailError => {
            console.error("Failed to send login alert email:", emailError.message);
        });
    } catch (emailInitError) {
        console.error("Email service not available:", emailInitError.message);
    }

    res.status(200).json({ message: "Login successful", token, admin: { id: admin._id, email: admin.email, name: admin.name } });
};

module.exports = {
    addStudent,
    editStudent,
    deleteStudent,
    getAllStudents,
    addStaff,
    editStaff,
    deleteStaff,
    getAllStaff,
    addCourse,
    editCourse,
    deleteCourse,
    getAllCourses,
    getCourseById,
    generateStudentReport,
    generateCourseAnalytics,
    getSettings,
    updateSettings,
    getDashboardOverview,
    getAllApplications,
    getRecentApplications,
    getApplicationById,
    getApplicationDocument,
    updateApplicationStatus,
    resendAcceptedApplicationCredentials,
    getApplicationsByStatus,
    adminLogin
};
