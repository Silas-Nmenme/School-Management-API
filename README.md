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
   ```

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