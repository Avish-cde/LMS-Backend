# LMS Backend API

A RESTful Learning Management System (LMS) backend built with Node.js, Express 5, MongoDB, and Mongoose 9. Supports role-based access control (`student`, `instructor`, `admin`), hierarchical course content management (`Course` → `Section` → `Lesson`), preview/enrollment-based content gating, and automated student progress tracking.

## Tech Stack

* **Runtime & Framework:** Node.js, Express 5

* **Database & ODM:** MongoDB, Mongoose 9

* **Authentication & Security:** JSON Web Tokens (`jsonwebtoken`), `bcryptjs`, `cors`, `dotenv`

* **Logging:** `morgan`

## Project Structure

```
server/
├── config/
│   └── db.js                 # MongoDB connection setup
├── controllers/              # Route handlers (auth, course, section, lesson, enrollment)
├── middlewares/              # JWT auth (protect, optionalProtect) & RBAC (authorize)
├── models/                   # Mongoose schemas (User, Course, Section, Lesson, Enrollment)
├── routes/                   # Express routers mounted under /api/v1
├── utils/
│   └── utility.js            # JWT token signing helper
├── app.js                    # Express middleware, route mounts, 404/500 error handlers
├── server.js                 # Entry point (loads env, connects DB, starts server)
├── .env.example              # Environment variable template
└── package.json

```

## Getting Started

### Prerequisites

* Node.js (v18+ recommended)

* MongoDB (local instance or MongoDB Atlas connection URI)

### Installation & Setup

1. **Clone the repository and navigate to the server folder:**

   ```
   git clone <your-repo-url>
   cd server
   
   ```

2. **Install dependencies:**

   ```
   npm install
   
   ```

3. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your values:

   ```
   cp .env.example .env
   
   ```

   | Variable | Required | Default | Description | 
   | ----- | ----- | ----- | ----- | 
   | `MONGO_URI` | Yes | — | MongoDB connection string | 
   | `JWT_SECRET` | Yes | — | Secret key used to sign JWTs | 
   | `PORT` | No | `5000` | Port on which the API server listens | 
   | `NODE_ENV` | No | `development` | Controls error message verbosity (`production` hides stack traces) | 

4. **Start the server:**

   ```
   # Development mode (with auto-reload if configured)
   npm run dev
   
   # Production / standard start
   node server.js
   
   ```

   Verify the server is running via `GET /`:

   ```
   { "message": "LMS API is running" }
   
   ```

## Authentication & Authorization

* **JWT Bearer Auth:** Protected endpoints expect `Authorization: Bearer <token>`. Tokens carry `{ userId, role }` and expire after **1 hour**.

* **Roles:**

  * `student` (default on registration): Browse published courses, view preview lessons, enroll in published courses, access enrolled lessons, and mark lessons complete.

  * `instructor`: All student capabilities (except enrolling in their own courses) plus creating and managing their own courses, sections, and lessons.

  * `admin`: Platform-wide administrative privileges, including promoting/demoting user roles and managing or deleting any course/section/lesson.

* **Draft & Archived Visibility:** Unpublished courses (`draft` or `archived`) and their child sections/lessons return `404` to unauthenticated users and non-owners, while remaining accessible (`200`) to the owning instructor and admins.

## API Reference

Base URL: `/api/v1`

### Auth & Users

| Method | Endpoint | Access | Description | 
| ----- | ----- | ----- | ----- | 
| `POST` | `/auth/register` | Public | Register a new `student` account (`name`, `email`, `password`) | 
| `POST` | `/auth/login` | Public | Authenticate user and receive a JWT | 
| `GET` | `/auth/me` | Authenticated | Get the currently logged-in user's profile | 
| `PATCH` | `/auth/users/:id/role` | Admin | Update a user's role (`student`, `instructor`, `admin`) | 

### Courses

| Method | Endpoint | Access | Description | 
| ----- | ----- | ----- | ----- | 
| `GET` | `/courses` | Public | List all `published` courses | 
| `GET` | `/courses/mine` | Instructor, Admin | List authenticated instructor's own courses (supports `?status=draft|published|archived`) | 
| `POST` | `/courses` | Instructor, Admin | Create a new course (defaults to `draft`) | 
| `GET` | `/courses/:courseId` | Public / Optional Auth | Get course details (`draft`/`archived` visible only to owner/admin) | 
| `PUT` | `/courses/:courseId` | Course Owner | Update course metadata or `status` | 
| `DELETE` | `/courses/:courseId` | Course Owner, Admin | Delete course and cascade-delete its sections, lessons, and enrollments | 

### Sections

| Method | Endpoint | Access | Description | 
| ----- | ----- | ----- | ----- | 
| `GET` | `/courses/:courseId/sections` | Public / Optional Auth | List ordered sections for a course (`404` if unpublished for non-owners) | 
| `POST` | `/courses/:courseId/sections` | Course Owner, Admin | Create a new section in a course | 
| `GET` | `/sections/:sectionId` | Public / Optional Auth | Get a single section (`404` if parent course is unpublished for non-owners) | 
| `PUT` | `/sections/:sectionId` | Course Owner, Admin | Update section title or order | 
| `DELETE` | `/sections/:sectionId` | Course Owner, Admin | Delete section and cascade-delete its lessons | 

### Lessons

| Method | Endpoint | Access | Description | 
| ----- | ----- | ----- | ----- | 
| `GET` | `/courses/:courseId/sections/:sectionId/lessons` | Public / Optional Auth | List section lessons; masks `content` (`isLocked: true`) for unenrolled users on non-preview lessons | 
| `POST` | `/courses/:courseId/sections/:sectionId/lessons` | Course Owner, Admin | Add a `video` or `text` lesson to a section | 
| `GET` | `/lessons/:lessonId` | Public / Optional Auth | Fetch lesson content (open for `isPreview: true`, enrolled `active`/`completed` students, owner, or admin) | 
| `POST` | `/lessons/:lessonId/complete` | Enrolled Student | Mark lesson complete, recalculate `completionPercentage`, and auto-complete course at `100%` | 
| `PUT` | `/lessons/:lessonId` | Course Owner, Admin | Update lesson details | 
| `DELETE` | `/lessons/:lessonId` | Course Owner, Admin | Delete a lesson | 

### Enrollments & Progress

| Method | Endpoint | Access | Description | 
| ----- | ----- | ----- | ----- | 
| `POST` | `/courses/:courseId/enroll` | Authenticated (Non-Owner) | Enroll in a `published` course | 
| `GET` | `/enrollments/my-courses` | Authenticated | View enrolled courses with live progress metrics (supports `?status=active|completed|dropped`) | 
