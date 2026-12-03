# LMS server — progress and remaining work

Snapshot of `server/` as of 3 Dec 2026 (Target production-ready deadline: 5 Dec 2026). The client (`client/client`) is still the Vite starter and does not call this API. This document is only about the server.

Stack: Express 5, Mongoose 9, JWT (`jsonwebtoken`), `bcryptjs`, `cors`, `morgan`, `dotenv`. `cookie-parser` is installed and unused. Entry is `server.js` (not `package.json` `"main": "index.js"`). Local dev runs via `npm run dev` / `node server.js` on PowerShell (`RemoteSigned` execution policy enabled).

Required environment variables used in code: `MONGO_URI`, `JWT_SECRET`, optional `PORT` (default 5000; currently configured to `500` locally), optional `NODE_ENV` (error messages in the global handler). `.env` exists locally and is **not** listed in `.gitignore` (gitignore only ignores `node_modules/`).

---

## Layout

```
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

## What is in place & verified (Smoke Test Passing)

### Auth

- `POST /api/v1/auth/register` — name, email, password (`Content-Type: application/json`). Role always defaults to `student` (body `role` is read and ignored). Returns `201` with JWT and sanitized user object (no `password`).
- `POST /api/v1/auth/login` — email + password, returns `200` with JWT and sanitized user object.
- User schema: `student | instructor | admin`, password hashed in an `async` pre-save hook (`bcrypt`, 10 rounds, no `next` callback parameter), `select: false` on password, `comparePassword` method.
- Token payload: `{ userId, role }`, expiry **1 hour** (`utils/utility.js`).
- `protect` (`exports.protect` in `authMiddleware.js`) reads `Authorization: Bearer <token>`, loads the user (`-password`), sets `req.user`. Imported via destructuring: `const { protect } = require("../middlewares/authMiddleware")`.
- `authorize(...roles)` checks `req.user.role`.
- *Role assignment:* No API route yet to promote users; instructor/admin roles are currently updated directly in MongoDB (`db.users.updateOne(...)`) followed by re-login for a fresh JWT.

### Courses

Schema: title, description, instructor, price (default 0), thumbnail (default `""`), category, level (`beginner | intermediate | advanced`), status (`draft | published | archived`, default `draft`). Indexes on instructor and status.

Verified & active routes:

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/v1/courses` | instructor, admin — creates draft course and returns created doc (`201`) |
| PUT | `/api/v1/courses/:courseId` | instructor, admin; owner only (admin is not treated as owner) — supports `status` updates (`draft \| published \| archived`) |
| GET | `/api/v1/courses` | public; published courses only, instructor name populated (`200`) |
| GET | `/api/v1/courses/:courseId` | optional auth; drafts return `404` for public/non-owners and `200` for owner/admin |
| DELETE | `/api/v1/courses/:courseId` | instructor, admin; owner only |

### Sections

Schema: title, course, order. Compound index `{ course, order }`.

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/v1/courses/:courseId/sections` | instructor, admin; course owner or admin (`201`) |
| GET | `/api/v1/courses/:courseId/sections` | public; sorted by `order` |
| GET | `/api/v1/sections/:sectionId` | public; populates course title, instructor, status |
| PUT | `/api/v1/sections/:sectionId` | owner or admin |
| DELETE | `/api/v1/sections/:sectionId` | owner or admin |

The section router is mounted both under courses (`/:courseId/sections`) and at `/api/v1/sections`.

### Lessons

Schema: title, section, type (`video | text`, default `video`), content (URL or text), duration, order, `isPreview` (default false). Index `{ section, order }`.

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/v1/courses/:courseId/sections/:sectionId/lessons` | owner or admin (`201`) |
| GET | nested `.../lessons` | public; sorted by `order` |
| GET | `/api/v1/lessons/:lessonId` | public |
| PUT | `/api/v1/lessons/:lessonId` | owner or admin |
| DELETE | `/api/v1/lessons/:lessonId` | owner or admin |

### Enrollments

Schema: student, course, status (`active | completed | dropped`, default `active`), `enrolledAt`. Unique index `{ student, course }`.

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/v1/courses/:courseId/enroll` | any logged-in user (`201`) |
| GET | `/api/v1/enrollments/my-courses` | logged-in user; populates course (`200`) |

No payment check. Price is stored and never charged. Duplicate enrollments are rejected in the controller and by the unique index.

---

## Resolved Issues (Completed since 29 Nov)

- **Boot & Startup Blockers Fixed:**
  - Fixed `models/Course.js` export (`mongoose.model(...)`).
  - Exported `authController` handlers (`registerUser`, `loginUser`) and `getLessonById` in `lessonController`.
  - Standardized destructured middleware imports (`const { protect } = require(...)`, `const { authorize } = require(...)`) across all route files including `enrollmentRoutes.js`.
  - Converted `User` `pre('save')` password-hashing hook to an `async` function without `next` callback (`TypeError: next is not a function` resolved).
  - Configured `npm run dev` / `start` scripts and resolved Windows PowerShell execution policy (`RemoteSigned`).
- **Core Smoke Test Fixes Applied & Verified:**
  - Standardized nested route params (`:courseId`, `:sectionId`, `:lessonId`) so `mergeParams` no longer overwrites parent IDs and `enrollCourse` reads `req.params.courseId` cleanly.
  - Fixed login null-user check and stripped `password` from both register and login responses.
  - Enabled `status` updates on `PUT /api/v1/courses/:courseId` and optional auth on `GET /api/v1/courses/:courseId` (drafts hidden with `404` from public, `200` for owner).
  - Added global JSON 404 handler and standardized error responses in `app.js`.
  - End-to-end smoke test verified: `GET /` → `POST /auth/register` → `POST /auth/login` → Mongo role promotion to `instructor` → `POST /courses` → draft `404`/`200` check → `PUT /courses/:courseId` (`published`) → `GET /courses` → `POST .../sections` → `POST .../lessons` → student `POST .../enroll` → `GET /enrollments/my-courses`.

---

## Remaining Logic Bugs & Edge Cases to Clean Up

### Auth

- No `GET /api/v1/auth/me`, logout, refresh, password change, or role assignment API. Every new account is a student; promoting a user to `instructor` or `admin` still requires manual MongoDB edits.
- JWT lifetime is 1 hour with no refresh path.
- Unused import: `const { token } = require('morgan')` in `authController.js` (remove if still present).

### Courses

- `deleteCourse` compares `course.instructor._id` while create/update compare `course.instructor` (an ObjectId, not a populated doc) — verify/fix to `course.instructor.equals(req.user._id)`.
- Delete does not cascade-remove sections, lessons, or enrollments.
- Admin can pass `authorize` on update/delete and may still be rejected by the owner check depending on handler parity.
- No instructor “my courses” list (drafts/archived included). No filters (category, level, price, search) and no pagination on `GET /api/v1/courses`.

### Sections and lessons

- `POST /api/v1/sections` (standalone mount) has no course id in the path; `createSection` expects `:courseId` and will 400. Creating a section only makes sense on `POST /api/v1/courses/:courseId/sections`.
- Section delete does not cascade-delete its lessons.
- `GET` lesson by id and by section currently returns full `content` with no enrollment or `isPreview` check. Draft/unpublished course material is readable if IDs are known.
- Verify `createSection` catch block forwards errors properly instead of hanging requests.

### Enrollments

- Verify check that target course is `published` before enrolling and block instructors from enrolling in their own course.
- Status field exists (`completed`, `dropped`) and is never updated. No unenroll/drop, no “mark lesson complete”, no instructor roster, no progress tracking.

---

## Not Built — Remaining Roadmap (Dec 3 – Dec 5)

### 1. Auth & Instructor Course Management (Immediate Next)

- `GET /api/v1/auth/me` using `protect` to return the logged-in user's profile.
- `GET /api/v1/courses/mine` (or `/instructor/courses`) — instructor’s own courses across all statuses (`draft`, `published`, `archived`).
- Admin-only role change endpoint (`PATCH /api/v1/users/:id/role` for `student | instructor | admin`) + optional initial admin seed script.
- Update profile (name) and change password (current + new, rehashed via existing `pre('save')` hook).

### 2. Access Control on Content

- `GET` lesson by id and `GET` lessons-by-section: if `isPreview` is `false` (or parent course is not `published`), require an active enrollment, instructor ownership, or admin role.
- Apply the same non-published visibility rule to `GET` sections of a draft/archived course.

### 3. Learning Progress & Cascade Deletes

- Lesson completion tracking (`completedLessons` array on `Enrollment` or dedicated progress model) + endpoint to mark a lesson complete (`PATCH /api/v1/enrollments/:courseId/progress`).
- Derived course progress (`completed / total lessons`) and automatic `status: "completed"` transition when all lessons are finished.
- `PATCH` or `DELETE` to drop an enrollment (`status: "dropped"`).
- Instructor view: list students enrolled in a course they own.
- Cascade deletes: course → sections, lessons, enrollments; section → lessons.
- Fix `deleteCourse` owner check (`course.instructor.equals(req.user._id)`).

### 4. Hardening & Repo Hygiene (Before Dec 5)

- Add `.env.example` and add `.env` to `.gitignore`.
- Consistent JSON response envelope across all controllers (`{ success, data / message }`).
- Stop leaking raw `error.message` to clients in production (`NODE_ENV === 'production'`).
- Input validation (ObjectId format checks, enums, required fields, order uniqueness per course/section).
- CORS origin configuration, rate limiting on `/auth/login` and `/auth/register`, and pagination/filtering on `GET /api/v1/courses` and enrollment lists.
- Basic smoke/integration test script so `npm test` runs real checks.

---

## Route Map

```
GET    /
POST   /api/v1/auth/register
POST   /api/v1/auth/login
GET    /api/v1/auth/me                     (planned next)

GET    /api/v1/courses
GET    /api/v1/courses/mine                (planned next — mount before /:courseId)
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
PUT    /api/v1/lessons/:lessonId
DELETE /api/v1/lessons/:lessonId

POST   /api/v1/courses/:courseId/enroll
GET    /api/v1/enrollments/my-courses
```

*Note:* `GET /api/v1/enrollments/my-courses` is also reachable as `GET /api/v1/courses/:courseId/enroll/my-courses` because the same router is mounted under courses. Prefer `/api/v1/enrollments/my-courses` and do not rely on the nested alias.

---

## Suggested Next Session

1. Implement `GET /api/v1/auth/me` and `GET /api/v1/courses/mine` (mounted above `/:courseId` so `"mine"` is not captured as an ObjectId).
2. Add admin role-update endpoint (`PATCH /api/v1/users/:id/role`) so roles can be managed via API.
3. Add lesson `isPreview` / enrollment access control and student lesson completion progress tracking.
4. Implement cascade deletes, fix `deleteCourse` owner check, add `.env` to `.gitignore`, and run full regression tests before Dec 5.