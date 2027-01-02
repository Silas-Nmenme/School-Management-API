# School-Management-API

A Node.js RESTful API for managing student records, built with Express and MongoDB.

---

## Setup & Run Instructions

1. **Clone the repository**
   ```bash
   git clone https://github.com/Silas-Nmenme/School-Management-API.git cd student-crud-api
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**

   Create a `.env` file in the root directory with the following content:
   ```
   PORT=3000
   mongo_URI=mongodb://localhost:27017/student-crud-api
   JWT_SECRET=your_jwt_secret
   JWT_EXPIRATION=1h
   STORAGE_PROVIDER=cloudinary
   CLOUDINARY_CLOUD_NAME=your_cloud_name
   CLOUDINARY_API_KEY=your_api_key
   CLOUDINARY_API_SECRET=your_api_secret
   ```

   Cloudinary is selected automatically when all three Cloudinary credentials are configured. Set `STORAGE_PROVIDER=s3` to keep using S3-compatible storage; it requires `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY`. Uploads and downloads use signed URLs, and Cloudinary assets are stored as private resources.

4. **Start MongoDB**

   Make sure MongoDB is running locally or update `mongo_URI` in `.env` to your MongoDB connection string.

5. **Run the server**
   ```bash
   npm start
   ```
   The server will run on `http://localhost:3000` by default.

---

## Import & Execute the Postman Collection

1. **Import the Postman collection**
   - Open Postman.
   - Click "Import" and select the provided Postman collection file (`Student-API.postman_collection.json` if available).

2. **Set up environment variables in Postman**
   - Set `base_url` to `http://localhost:3000` (or your deployed URL).
   - For protected routes, log in or register to obtain a JWT token, then set it as a variable or in the `Authorization` header.

3. **Execute requests**
   - Use the collection to test endpoints such as registration, login, CRUD operations, search, pagination, and admin actions.

---

## 📚 API Endpoints Overview

### Tenant plans, deletion, and school-type setup

Tenant plans enforce these server-side privileges: Basic includes core management; Standard adds learning materials, assignments, and attendance; Premium adds examinations/results and reports; Enterprise adds bulk import/export and bulk invoicing. Existing subscriptions are synchronized to their tier when the API starts, and plan changes apply to existing subscribers immediately.

School administrators can start a deletion request from **Settings**. The registered school email must be verified by a time-limited, attempt-limited OTP; the requester must also provide the registered school name, registration number, and a reason. A super administrator reviews the request, re-verifies their email with an OTP, and confirms the registration details before approving the purge. The super-admin dashboard also supports direct deletion after OTP verification and exact school-name confirmation. Purges remove tenant records and uploaded objects; only redacted billing evidence and minimal deletion audit evidence are retained. A failed object-storage purge leaves the tenant deactivated and the request available for another attempt.

Subject seeding is restricted to the registered school type: primary schools can seed primary subjects; secondary schools can seed JSS/SS subjects; combined schools can seed both. Faculty, department, imported course, and generated university-template seeding are restricted to higher-education tenants.

post '/register', - registerStudent
post '/login', - loginStudent
patch '/make-admin/:studentId', makeAdmin
post '/forget-password', - forgetPassword
post '/verify-otp', - verifyOtp
put '/reset-password/:studentId', - resetPassword
post '/logout',- logoutStudent
get '/student-count', - getStudentCount


**Admin Endpoints (require admin JWT):**
put '/edit-student/:id', - editStudent
delete '/delete-student/:id', - deleteStudent
get'/get-all-students', - getAllStudents

---

## Curriculum courses

Course curriculum records are separate from scheduled legacy courses and are scoped to the authenticated school. First create the school's faculty, department, and programme; programme duration is recorded in semesters. Curriculum levels are limited to the duration configured for that programme (including 5- and 6-year programmes).

- `GET /api/academics/courses`: admins and students can view curriculum records; student results are limited to their accepted programme and current level.
- `POST /api/academics/courses`: create one course.
- `PUT /api/academics/courses/:courseId`: edit a curriculum course.
- `PATCH /api/academics/courses/:courseId/deactivate`: deactivate a curriculum course.
- `POST /api/seed/courses`: import `{ "courses": [...] }` as an admin. The import validates the whole batch before creating records and skips existing course codes without overwriting them.

Requests must include the admin/student JWT and the school's `X-Tenant-Slug` header. Course objects require `courseId`, `name`, `department`, `programme`, `creditUnits`, `level`, `semester` (`1` or `2`), and `classification` (`core` or `elective`). Prerequisites are course-code arrays. Courses default to `curriculumStatus: "sample"`; setting `"verified"` requires a `sourceReference`.

No official NUC curriculum dataset is bundled. Schools must review and supply their curriculum; unverified/sample courses are visibly marked for review. The added MongoDB fields are optional for existing legacy records, so no database migration or new environment variables are required. Curriculum courses must be offered and registered through the academic offering workflow, not the legacy direct course-registration endpoint.

## Student data tools

School admins and registrars can download the CSV template, preview student imports, and export student records from the People or Admissions workspace. Imports accept up to 50 rows with `firstName`, `lastName`, `email`, `phone`, `age`, `level`, and `department` columns; `course` is optional. Preview reports row errors and checks existing records and the school's student limit without creating accounts. Importing valid rows creates student accounts and sends temporary credentials by email.

- `POST /api/tools/students/import` with `{ "csv": "...", "preview": true }` validates without writing. Omit `preview` or set it to `false` to import valid rows.
- `GET /api/tools/students/export` downloads the active school's student list. Export fields exclude passwords and other authentication data; access is limited to admins and registrars.

The school-admin dashboard includes a results-awaiting-approval count, teacher dashboards show assigned courses, and students see recent notifications alongside their academic and fee summaries.

---

## Superadmin platform dashboard

Sign in as a superadmin and open `/#/platform`. The legacy `/Superadmin/dashboard.html` URL redirects to this dashboard. Platform API routes require a superadmin JWT:

- `GET /api/tenants/platform?page=1&limit=25&search=...&status=all`: paginated school directory; status may be `pending`, `active`, `suspended`, or `deactivated`.
- `GET /api/tenants/platform/stats`: platform-wide school, subscription, user, approval, trial, and recent school-payment summaries.
- `GET /api/tenants/platform/:tenantId`: school profile, subscription, and user counts.
- `PATCH /api/tenants/platform/:tenantId/status`: approve, suspend, reactivate, or deactivate a school.
- `POST /api/tenants/platform/:tenantId/admin`: provision a school administrator.
- `GET` and `PATCH /api/tenants/platform/:tenantId/subscription`: view or update a school's plan, status, limits, features, and dates.
- `GET /api/tenants/platform/:tenantId/memberships`: view the school's membership records.

The dashboard uses the list, stats, detail, subscription, and membership endpoints. A missing subscription can be created by saving its settings in the dashboard.

---

## 📝 Assumptions & Design Decisions

- **Authentication:** JWT-based authentication is used for all protected routes. Admin routes require a user with `isAdmin: true`.
- **Password Security:** Passwords are hashed using bcrypt before storage.
- **Role Management:** The `isAdmin` field on the student model determines admin privileges.
- **Pagination:** Supported via query parameters (`page`, `limit`) on student list endpoints.
- **Search:** Students can be searched by first or last name using a case-insensitive partial match.
- **Error Handling:** All endpoints return JSON error messages with appropriate HTTP status codes.
- **Sensitive Data:** Passwords and confirmation fields are never returned in API responses.
- **OTP Flow:** Password reset uses an OTP verification step for security.
- **Extensibility:** The API is modular, making it easy to add features like email notifications, file uploads, or additional roles.

---

## Notes

- Ensure MongoDB is running before starting the API.
- Use the correct JWT token for protected/admin routes.
- For any issues, check the server logs for detailed error messages.