# LMS server — progress and remaining work

Snapshot of `server/` as of 29 Nov 2026. The client (`client/client`) is still the Vite starter and does not call this API. This document is only about the server.

Stack: Express 5, Mongoose 9, JWT (`jsonwebtoken`), `bcryptjs`, `cors`, `morgan`, `dotenv`. `cookie-parser` is installed and unused. Entry is `server.js` (not `package.json` `"main": "index.js"`). There is no `start` or `dev` script; `nodemon` is a devDependency only.

Required environment variables used in code: `MONGO_URI`, `JWT_SECRET`, optional `PORT` (default 5000), optional `NODE_ENV` (error messages in the global handler). `.env` exists locally and is **not** listed in `.gitignore` (gitignore only ignores `node_modules/`).

---

## Layout

```
server.js            boot + Mongo connect
app.js               middleware, route mounts, 500 handler
config/db.js         mongoose.connect
models/              User, Course, Section, Lesson, Enrollment
controllers/         auth, course, section, lesson, enrollment
routes/              matching routers
middlewares/         authMiddleware, authorization, asyncHandler (unused)
utils/utility.js     JWT sign helper
```

Base path: `/api/v1`. Health check: `GET /` → `{ message: "LMS API is running" }`.

---

## What is in place

### Auth

- `POST /api/v1/auth/register` — name, email, password. Role always defaults to `student` (body `role` is read and ignored).
- `POST /api/v1/auth/login` — email + password, returns a JWT.
- User schema: `student | instructor | admin`, password hashed in a pre-save hook (`bcrypt`, 10 rounds), `select: false` on password, `comparePassword` method.
- Token payload: `{ userId, role }`, expiry **1 hour** (`utils/utility.js`).
- `protect` reads `Authorization: Bearer <token>`, loads the user, sets `req.user`.
- `authorize(...roles)` checks `req.user.role`.

### Courses

Schema: title, description, instructor, price (default 0), thumbnail (default `""`), category, level (`beginner | intermediate | advanced`), status (`draft | published | archived`, default `draft`). Indexes on instructor and status.

Intended routes:

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/v1/courses` | instructor, admin |
| PUT | `/api/v1/courses/:id` | instructor, admin; owner only (admin is not treated as owner) |
| GET | `/api/v1/courses` | public; published courses only, instructor name populated |
| GET | `/api/v1/courses/:id` | public; drafts meant to be visible to owner and admin |
| DELETE | `/api/v1/courses/:id` | instructor, admin; owner only |

Update accepts title, description, price, category, level. It does not accept `status` or `thumbnail`.

### Sections

Schema: title, course, order. Compound index `{ course, order }`.

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/v1/courses/:id/sections` | instructor, admin; course owner or admin |
| GET | `/api/v1/courses/:id/sections` | public; sorted by `order` |
| GET | `/api/v1/sections/:id` | public; populates course title, instructor, status |
| PUT | `/api/v1/sections/:id` | owner or admin |
| DELETE | `/api/v1/sections/:id` | owner or admin |

The section router is mounted both under courses (`/:id/sections`) and at `/api/v1/sections`.

### Lessons

Schema: title, section, type (`video | text`, default `video`), content (URL or text), duration, order, `isPreview` (default false). Index `{ section, order }`.

| Method | Path | Access |
| --- | --- | --- |
| POST | nested `.../sections/:id/lessons` | owner or admin |
| GET | nested `.../lessons` | public; sorted by `order` |
| GET | `/api/v1/lessons/:id` | public |
| PUT | `/api/v1/lessons/:id` | owner or admin |
| DELETE | `/api/v1/lessons/:id` | owner or admin |

`getLessonById` is written but **not exported** (see blockers).

### Enrollments

Schema: student, course, status (`active | completed | dropped`, default `active`), `enrolledAt`. Unique index `{ student, course }`.

| Method | Path | Access |
| --- | --- | --- |
| POST | `/api/v1/courses/:id/enroll` | any logged-in user |
| GET | `/api/v1/enrollments/my-courses` | logged-in user; populates course |

No payment check. Price is stored and never charged. Duplicate enrollments are rejected in the controller and by the unique index.

---

## Blockers — server does not boot cleanly

These fail while the modules load, before a request is useful.

1. **`models/Course.js` exports `mongoose.Model(...)` instead of `mongoose.model(...)`.** Requiring the Course model throws. Anything that loads courses (routes, controllers) takes the process down with it.
2. **`controllers/authController.js` never calls `module.exports`.** `routes/authRoutes.js` destructures `registerUser` and `loginUser`, both `undefined`. Express rejects the route at registration.
3. **Middleware export shape does not match the require.** `authMiddleware.js` and `authorization.js` use `exports.protect` / `exports.authorize`. Routes do `const protect = require(...)` and `const authorize = require(...)`, so they receive the module object, not the function. Protected routes fail at registration. Fix is either `module.exports = protect` plus `module.exports = authorize`, or `const { protect } = require(...)` and `const { authorize } = require(...)`.
4. **`getLessonById` is imported in `routes/lessonRoutes.js` and is not in `lessonController` `module.exports`.** `GET /api/v1/lessons/:id` is registered with `undefined`.
5. **`package.json` has no run script.** Intended command is `node server.js` or `nodemon server.js` from `server/`, after `MONGO_URI` and `JWT_SECRET` are set.

`middlewares/asyncHandler.js` defines a wrapper and does not export it. Nothing uses it. Controllers that omit `try/catch` (`createCourse`, `updateCourse`, `getCourseById`, `deleteCourse`) will hit the global 500 handler only if the async rejection is forwarded. In Express 5, rejected async route handlers are forwarded; confirm after the boot bugs above are fixed. `createSection` has an empty `catch`, so a thrown error there **hangs the request** instead of returning 500.

---

## Logic bugs once it starts

### Auth

- Login calls `user.comparePassword` before the null check. Unknown email throws and returns 500 instead of 400.
- Register and login both send the user document back. Register includes the hashed password ( `select: false` does not apply to `create`’s returned doc). Login uses `.select("+password")` and then sends that same document.
- No `GET /auth/me`, logout, refresh, password change, or role assignment. Every new account is a student. There is no API to promote a user to instructor or admin.
- JWT lifetime is 1 hour with no refresh path.
- Unused import: `const { token } = require('morgan')` in `authController.js`.

### Courses

- `GET /courses/:id` branches on `req.user`, but the route does not run `protect` or optional auth. Draft and archived courses 404 for the owner as well, because `req.user` is always missing.
- `updateCourse` cannot set `status` or `thumbnail`. A course can be created as `draft` and can never be published through the API. Catalog `GET /courses` only returns `published`, so new courses never appear.
- `createCourse` responds with a message and does not return the created document (no id for follow-up calls).
- `deleteCourse` compares `course.instructor._id` while create/update compare `course.instructor` (an ObjectId, not a populated doc). The delete check is wrong for an unpopulated instructor.
- Delete does not remove sections, lessons, or enrollments.
- Admin can pass `authorize` on update/delete and is then rejected by the owner check. Section and lesson handlers treat admin as allowed; course update/delete do not.
- No instructor “my courses” list (drafts included). No filters (category, level, price, search) and no pagination.

### Sections and lessons

- Nested lesson mount uses the same param name as the parent: course router mounts sections at `/:id/sections`, section router mounts lessons at `/:id/lessons`. With `mergeParams`, the inner `:id` overwrites the course id. Lesson create currently only needs the section id, so it happens to work. Any handler that needs both ids will see only the section id. Rename params (`:courseId`, `:sectionId`, `:lessonId`).
- `POST /api/v1/sections` (standalone mount) has no course id in the path. `createSection` reads `req.params.id` and will 400. Creating a section only makes sense on `POST /api/v1/courses/:courseId/sections`.
- Section delete does not delete its lessons.
- `GET` lesson by id and by section returns full `content` with no enrollment or `isPreview` check. Unpublished course material is public.
- `createSection` empty `catch` (noted above).

### Enrollments

- Handler reads `req.params.courseId`. The mount is `router.use('/:id/enroll', ...)`, so the param name is `id`. `courseId` is always `undefined`, ObjectId validation fails, and enroll always 400s.
- No check that the course is `published`.
- No block on the instructor enrolling in their own course.
- Status field exists (`completed`, `dropped`) and is never updated. No unenroll, no “mark complete”, no instructor roster, no progress.

---

## Not built

These are the product gaps for a usable LMS server. Order is a suggested sequence, not a spec of extra features beyond what the models already imply.

### 1. Make the current API actually run

- Fix the five boot blockers.
- Fix login null-user, password leakage (strip `password` before `res.json`; never `select("+password")` into the response object).
- Fix enroll param name (`req.params.id` or rename the route param to `:courseId`).
- Fix course delete owner check (`course.instructor.equals(req.user._id)`).
- Return the created course (and its `_id`) from `POST /courses`.
- Allow `status` and `thumbnail` on course update, with enum checks.
- Optional auth on `GET /courses/:id` so the owner and admin can read drafts. Hide non-published courses from everyone else (already the intent).
- Cascade deletes: course → sections, lessons, enrollments; section → lessons.
- Fill in `createSection`’s catch. Export and use `asyncHandler`, or keep explicit try/catch everywhere.
- Add `dev` / `start` scripts. Add `.env.example`. Add `.env` to `.gitignore`.
- Add a JSON 404 handler for unknown routes. Stop leaking `error.message` to clients outside development (section, lesson, and enrollment handlers currently always send it).

### 2. Close the course lifecycle the schema already describes

- `GET /api/v1/courses/mine` (or `/instructor/courses`) — instructor’s courses, all statuses.
- Publish / unpublish / archive, either via `status` on update or dedicated routes.
- Thumbnail: accept a URL for now. File upload (multer, local disk or object storage) is not started; no upload dependency is installed.
- Consistent JSON shape. Today some handlers return `{ success, course }`, some `{ message, lessons }`, some the raw document.

### 3. Access control on content

- `GET` lesson and `GET` lessons-by-section: if `isPreview` is false, require an active enrollment, or instructor ownership, or admin. Same rule for non-published courses.
- Sections of a draft course should follow the same visibility rule as the course.

### 4. Learning progress

Enrollment status is unused. Still needed:

- Lesson completion (student + lesson, or a `completedLessons` list on the enrollment).
- Derived course progress (completed / total lessons).
- Set enrollment `status` to `completed` when every lesson is done.
- `PATCH` or `DELETE` to drop an enrollment (`status: "dropped"`).
- Instructor view: students enrolled in a course they own.

No quiz, assignment, certificate, review, or payment models exist. Do not invent them until the items above work. Price can stay informational until a payment provider is chosen.

### 5. Accounts

- `GET /api/v1/auth/me` using `protect`.
- Update profile (name). Change password (current + new, rehash via the existing pre-save hook).
- Admin-only role change (`student | instructor | admin`). Without this, instructor routes cannot be exercised through the API.
- Decide cookie vs Bearer. `cookie-parser` is unused; the middleware only accepts Bearer. Keep Bearer unless the client plan needs httpOnly cookies.

### 6. Hardening (after the flows work)

- Validation library or shared validators (email, password length already `minLength: 8` on the schema only, ObjectId, enums, order uniqueness per course/section).
- Rate limit on login/register.
- CORS origin list instead of `cors()` default (reflects any origin). Credentials are not configured.
- Pagination on course list and enrollment list.
- Tests: none exist (`npm test` is the default failing stub). Minimum: auth register/login, course publish visibility, enroll param, lesson preview vs enrolled.
- Request logging is `morgan('dev')` only.

---

## Route map (intended, after param and export fixes)

```
GET    /
POST   /api/v1/auth/register
POST   /api/v1/auth/login

GET    /api/v1/courses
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

`GET /api/v1/enrollments/my-courses` is also reachable as `GET /api/v1/courses/:id/enroll/my-courses` because the same router is mounted under courses. Prefer the `/enrollments` path and do not rely on the nested alias.

---

## Suggested next session

1. Fix boot blockers (Course model, auth exports, middleware require, `getLessonById` export, npm scripts).
2. Fix enroll `courseId`, login null check, password in responses, course delete owner check, course `status` updates, optional auth on course-by-id.
3. Manually walk: register → (set role in Mongo until admin role API exists) → create course → publish → create section → create lesson → second user enrolls → list my courses.
4. Then lesson access control and progress.
