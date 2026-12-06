# LMS server — progress and remaining work

Snapshot of `server/` as of 6 Dec 2026 (Original target deadline: 5 Dec 2026). The client (`client/client`) is still the Vite starter and does not call this API. This document is only about the server.

Stack: Express 5, Mongoose 9, JWT (`jsonwebtoken`), `bcryptjs`, `cors`, `morgan`, `dotenv`. `cookie-parser` is installed and unused. Entry is `server.js` (not `package.json` `"main": "index.js"`). Local dev runs via `npm run dev` / `node server.js` on PowerShell (`RemoteSigned` execution policy enabled).

Required environment variables used in code: `MONGO_URI`, `JWT_SECRET`, optional `PORT` (default 5000; currently configured to `500` locally), optional `NODE_ENV` (error messages in the global handler). Ensure `.env` is listed in `.gitignore` (previously only `node_modules/` was ignored; run `git rm --cached .env` if previously tracked) and `.env.example` is kept in sync with placeholder keys.

---

## Layout

```text
server.js            boot + Mongo connect
app.js               middleware, route mounts, global 404 + 500 handlers
config/db.js         mongoose.connect
models/              User, Course, Section, Lesson, Enrollment
controllers/         auth, course, section, lesson, enrollment
routes/              matching routers
middlewares/         authMiddleware, authorization, asyncHandler (unused)
utils/utility.js     JWT sign helper
```

Base path: `/api/v1`. Health check: `GET /` → `{ message: "LMS API is running" }`.

---

## What is in place & implemented

### Auth & Role Management

* `POST /api/v1/auth/register` — name, email, password (`Content-Type: application/json`). Role always defaults to `student` (body `role` is read and ignored). Returns `201` with JWT and sanitized user object (no `password`).
* `POST /api/v1/auth/login` — email + password, returns `200` with JWT and sanitized user object.
* `GET /api/v1/auth/me` — protected route (`protect`) returning the authenticated user's profile (`_id`, `name`, `email`, `role`, timestamps; no `password`) (`200`).
* `PATCH /api/v1/auth/users/:id/role` (or `/api/v1/users/:id/role` depending on mount) — `protect` + `authorize("admin")`; validates `ObjectId`, enforces allowed roles (`student | instructor | admin`), blocks admin self-demotion, updates `user.role`, and returns sanitized user data (`200`).
  * *JWT note:* Because the JWT payload holds `{ userId, role }` (1-hour expiry), updated users must log in again to receive a fresh token with the new role.
* User schema: `student | instructor | admin`, password hashed in an `async` pre-save hook (`bcrypt`, 10 rounds, no `next` callback parameter), `select: false` on password, `comparePassword` method.
* Token payload: `{ userId, role }`, expiry **1 hour** (`utils/utility.js`).
* `protect` (`exports.protect` in `authMiddleware.js`) reads `Authorization: Bearer <token>`, loads the user (`-password`), sets `req.user`. Imported via destructuring: `const { protect } = require("../middlewares/authMiddleware")`.
* `authorize(...roles)` checks `req.user.role`.

### Courses

Schema: title, description, instructor, price (default 0), thumbnail (default `""`), category, level (`beginner | intermediate | advanced`), status (`draft | published | archived`, default `draft`). Indexes on instructor and status.

Implemented & active routes:

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/v1/courses` | instructor, admin — creates draft course and returns created doc (`201`) |
| GET | `/api/v1/courses/mine` | instructor, admin — mounted above `/:courseId`; returns authenticated instructor's own courses across all statuses (`draft`, `published`, `archived`), supports optional `?status=` filter, sorted newest-first (`200`) |
| PUT | `/api/v1/courses/:courseId` | instructor, admin; owner only (admin is not treated as owner) — supports `status` updates (`draft \| published \| archived`) |
| GET | `/api/v1/courses` | public; published courses only, instructor name populated (`200`) |
| GET | `/api/v1/courses/:courseId` | optional auth (`optionalProtect`); drafts return `404` for public/non-owners and `200` for owner/admin |
| DELETE | `/api/v1/courses/:courseId` | instructor, admin; owner (`course.instructor.equals(req.user._id)`) or admin — cascade-deletes child lessons, sections, and enrollments before deleting the course (`200`) |

### Sections

Schema: title, course, order. Compound index `{ course, order }`.

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/v1/courses/:courseId/sections` | instructor, admin; course owner or admin (`201`) |
| GET | `/api/v1/courses/:courseId/sections` | optional auth (`optionalProtect`); hides sections of `draft`/`archived` courses (`404`) from non-owners/non-admins; sorted by `order` (`200`) |
| GET | `/api/v1/sections/:sectionId` | optional auth (`optionalProtect`); populates course title, instructor, status; hides sections of `draft`/`archived` courses (`404`) from non-owners/non-admins (`200`) |
| PUT | `/api/v1/sections/:sectionId` | owner or admin |
| DELETE | `/api/v1/sections/:sectionId` | owner or admin — cascade-deletes all lessons in the section before deleting the section (`200`) |

The section router is mounted both under courses (`/:courseId/sections`) and at `/api/v1/sections`.

### Lessons & Access Control

Schema: title, section, type (`video | text`, default `video`), content (URL or text), duration, order, `isPreview` (default false). Index `{ section, order }`.

* **Hierarchical Access Helper (`canAccessLesson` in `lessonController.js`):**
  * Resolves `lesson` → `section` → `course` (and validates nested `sectionId` / `courseId` params when present).
  * Admins and course owners (`isAdmin || isOwner`) bypass draft status and enrollment checks.
  * Non-owners/non-admins receive `404` on unpublished/draft/archived courses.
  * On published courses, `isPreview: true` lessons are open to everyone; non-preview lessons require an enrollment with `status: { $in: ["active", "completed"] }` (`403` otherwise) so students who finish a course retain lesson access.
* **Section Lesson Listing (`getLessonsBySection`):**
  * Hides unpublished courses from non-owners/non-admins (`404`), checks `status: { $in: ["active", "completed"] }` enrollment once per request, and masks locked lessons (`content: null`, `isLocked: true`) while returning full lesson data (`isLocked: false`) for unlocked lessons.
* **Lesson Completion (`markLessonCompleted`):**
  * Idempotently appends `lesson._id` to `enrollment.completedLessons`, filters out stale/deleted lesson IDs against current course sections/lessons, recomputes `completionPercentage`, and automatically sets `enrollment.status = "completed"` + `completedAt` at `100%`.

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/v1/courses/:courseId/sections/:sectionId/lessons` | owner or admin (`201`) |
| GET | nested `.../lessons` | optional auth; hides draft courses (`404`), masks locked lesson `content` (`isLocked: true`) |
| GET | `/api/v1/lessons/:lessonId` | optional auth; enforces `canAccessLesson` (`404` on draft/missing, `403` if unenrolled & non-preview) |
| POST | `/api/v1/lessons/:lessonId/complete` | logged-in enrolled student (`active`/`completed`, blocks `dropped` with `403`); updates progress & auto-completes at `100%` (`200`) |
| PUT | `/api/v1/lessons/:lessonId` | owner or admin |
| DELETE | `/api/v1/lessons/:lessonId` | owner or admin |

### Enrollments & Progress Tracking

Schema: student, course, status (`active | completed | dropped`, default `active`), `completedLessons` (`[ObjectId]`), `completionPercentage` (`0–100`), `completedAt`, `enrolledAt`. Unique index `{ student, course }`.

* **Enrollment Guardrails (`enrollCourse`):**
  * Validates `courseId` format (`400`), checks course exists (`404`) and `course.status === "published"` (`400` if draft/archived).
  * Blocks instructors from enrolling in their own courses (`400`).
  * Blocks duplicate enrollments in controller and via MongoDB `11000` unique index (`400`).
* **Student Dashboard (`getStudentEnrollments`):**
  * Supports optional `?status=active|completed|dropped` query filtering and populates `course` (`title`, `description`, `thumbnail`, `status`, `instructor`).
  * Live-computes `completedLessons` (filtering deleted lessons), `completedLessonsCount`, `totalLessons`, and `completionPercentage` per enrollment (`200`).

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/v1/courses/:courseId/enroll` | logged-in non-owner user on published course (`201`) |
| GET | `/api/v1/enrollments/my-courses` | logged-in user; returns enrollments with live progress metrics (`200`) |

No payment check. Price is stored and never charged.

---

## Resolved Issues (Completed since 29 Nov)

* **Boot & Startup Blockers Fixed:**
  * Fixed `models/Course.js` export (`mongoose.model(...)`).
  * Exported `authController` handlers (`registerUser`, `loginUser`, `getMe`, `updateUserRole`) and `getLessonById` in `lessonController`.
  * Standardized destructured middleware imports (`const { protect } = require(...)`, `const { authorize } = require(...)`) across all route files including `enrollmentRoutes.js`.
  * Converted `User` `pre('save')` password-hashing hook to an `async` function without `next` callback (`TypeError: next is not a function` resolved).
  * Configured `npm run dev` / `start` scripts and resolved Windows PowerShell execution policy (`RemoteSigned`).
* **Core Smoke Test Fixes Applied & Verified:**
  * Standardized nested route params (`:courseId`, `:sectionId`, `:lessonId`) so `mergeParams` no longer overwrites parent IDs and `enrollCourse` reads `req.params.courseId` cleanly.
  * Fixed login null-user check and stripped `password` from register, login, `getMe`, and role-update responses.
  * Enabled `status` updates on `PUT /api/v1/courses/:courseId` and optional auth (`optionalProtect`) on `GET /api/v1/courses/:courseId` (drafts hidden with `404` from public, `200` for owner).
  * Added global JSON 404 handler and standardized error responses in `app.js`.
* **Access Control, Enrollment Guardrails & Progress Tracking Verified (3 Dec – 6 Dec):**
  * Implemented `canAccessLesson` (renamed from `canAccesLesson`), locked-lesson masking in `getLessonsBySection`, admin/owner bypass (`isAdmin || isOwner`), and unified enrollment access checks (`status: { $in: ["active", "completed"] }`) so completed students retain lesson access.
  * Implemented `enrollCourse` guardrails (published-only check, instructor self-enrollment block, duplicate enrollment block) and `getStudentEnrollments` live progress calculation (fixed `req.user._id` lookup, imported `Lesson` model, returned mapped `data` array with `completionPercentage` / `completedLessonsCount` / `totalLessons`).
  * Implemented `POST /api/v1/lessons/:lessonId/complete` (`markLessonCompleted`) with stale-lesson filtering, percentage calculation, and automatic `status: "completed"` + `completedAt` transition at 100%.
  * Smoke-tested end-to-end via PowerShell: draft enroll block (`400`) → instructor self-enroll block (`400`) → student enroll (`201`) → duplicate enroll block (`400`) → complete lesson 1 (`50%`, `active`, `1/2`) → `GET /enrollments/my-courses` (`200`) → complete lesson 2 (`100%`, `completed`, `completedAt` populated).
* **Admin, Instructor Management & Data Integrity Implemented (6 Dec):**
  * Implemented `GET /api/v1/auth/me`, `GET /api/v1/courses/mine` (mounted above `/:courseId` with `?status=` filter), and `PATCH /api/v1/auth/users/:id/role` (admin-only with self-demotion guard).
  * Fixed `deleteCourse` owner/admin authorization (`course.instructor.equals(req.user._id) || req.user.role === "admin"`) and implemented cascade deletions for courses (`lessons` → `sections` → `enrollments` → `course`) and sections (`lessons` → `section`).
  * Added draft/archived visibility guards (`404` for non-owners/non-admins) to `getSectionsByCourse` and `getSectionById`.

---

## Remaining Logic Bugs & Edge Cases to Clean Up

### Auth

* No logout, token refresh, profile update (name), or password change endpoint.
* JWT lifetime is 1 hour with no refresh path.
* Remove unused `const { token } = require('morgan')` in `authController.js` if still present.

### Courses

* `updateCourse` currently enforces owner-only access (admin is not treated as owner), whereas `deleteCourse` allows owner or admin—confirm whether `updateCourse` should also allow admins.
* Ensure any trailing space in `router.delete("/:courseId ", ...)` is removed so `DELETE /api/v1/courses/:courseId` matches cleanly.
* No query filters (`category`, `level`, `price`, search) and no pagination on `GET /api/v1/courses`.

### Sections and lessons

* `POST /api/v1/sections` (standalone mount) has no course id in the path; `createSection` expects `:courseId` and will 400. Creating a section only makes sense on `POST /api/v1/courses/:courseId/sections`.
* Ensure `optionalProtect` middleware is attached to `GET /api/v1/courses/:courseId/sections` and `GET /api/v1/sections/:sectionId` so `req.user` is populated when course owners/admins request sections of draft/archived courses.
* Verify `createSection` catch block forwards errors properly instead of hanging requests.

### Enrollments

* No unenroll/drop endpoint (`status: "dropped"`), no uncomplete/toggle lesson endpoint, and no instructor student roster view.

---

## Not Built — Remaining Roadmap

### 1. Remaining Lifecycle & Profile Endpoints

* Update profile (name) and change password (current + new, rehashed via existing `pre('save')` hook).
* `PATCH` or `DELETE` to drop an enrollment (`status: "dropped"`).
* Instructor view: list students enrolled in a course they own.
* Optional initial admin seed script.

### 2. Hardening, Verification & Repo Hygiene

* Smoke-test the newly added endpoints (`GET /auth/me`, `GET /courses/mine`, `PATCH .../users/:id/role`, cascade deletes on `DELETE /courses/:courseId` & `DELETE /sections/:sectionId`, and draft/archived `404` on section `GET` routes).
* Confirm `.env` is ignored in `.gitignore` (`git rm --cached .env` if previously tracked) and commit `.env.example`.
* Consistent JSON response envelope across all controllers (`{ success, data / message }`).
* Stop leaking raw `error.message` to clients in production (`NODE_ENV === 'production'`).
* Input validation (ObjectId format checks, enums, required fields, order uniqueness per course/section).
* CORS origin configuration, rate limiting on `/auth/login` and `/auth/register`, and pagination/filtering on `GET /api/v1/courses` and enrollment lists.
* Basic smoke/integration test script so `npm test` runs real checks.

---

## Route Map

```text
GET    /
POST   /api/v1/auth/register
POST   /api/v1/auth/login
GET    /api/v1/auth/me
PATCH  /api/v1/auth/users/:id/role

GET    /api/v1/courses
GET    /api/v1/courses/mine
POST   /api/v1/courses
GET    /api/v1/courses/:courseId
PUT    /api/v1/courses/:courseId
DELETE /api/v1/courses/:courseId

GET    /api/v1/courses/:courseId/sections
POST   /api/v1/courses/:courseId/sections
GET    /api/v1/sections/:sectionId
PUT    /api/v1/sections/:sectionId
DELETE /api/v1/sections/:sectionId

GET    /api/v1/courses/:courseId/sections/:sectionId/lessons
POST   /api/v1/courses/:courseId/sections/:sectionId/lessons
GET    /api/v1/lessons/:lessonId
POST   /api/v1/lessons/:lessonId/complete
PUT    /api/v1/lessons/:lessonId
DELETE /api/v1/lessons/:lessonId

POST   /api/v1/courses/:courseId/enroll
GET    /api/v1/enrollments/my-courses
```

*Note:* `GET /api/v1/enrollments/my-courses` is also reachable as `GET /api/v1/courses/:courseId/enroll/my-courses` because the same router is mounted under courses. Prefer `/api/v1/enrollments/my-courses` and do not rely on the nested alias.

---

## Suggested Next Session

1. Verify `optionalProtect` is mounted on `GET /api/v1/courses/:courseId/sections` and `GET /api/v1/sections/:sectionId`, and remove any trailing space in `router.delete("/:courseId ", ...)` if not yet fixed.
2. Run a PowerShell smoke test covering `GET /auth/me`, `GET /courses/mine`, `PATCH .../users/:id/role` (plus re-login token check), cascade deletion of a course/section, and `404` on draft course sections for non-owners.
3. Verify `.gitignore` excludes `.env`, commit `.env.example`, and begin the final hardening pass (response envelope consistency, rate limiting, and pagination).