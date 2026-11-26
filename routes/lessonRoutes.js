const express = require('express')
const router = express.Router({ mergeParams: true });
const protect = require("../middlewares/authMiddleware");
const authorize = require("../middlewares/authorization");


const { createLesson,
    deleteLesson,
    updateLesson,
    getLessonsBySection,
    getLessonById } = require('../controllers/lessonController');

// Nested routes: /api/sections/:id/lessons
router
    .route('/')
    .post(protect,authorize("instructor","admin"),createLesson)
    .get(getLessonsBySection)

//Direct routes: api/lessons/:id
router
  .route("/:id")
  .get(getLessonById)
  .put(protect, authorize("instructor", "admin"), updateLesson)
  .delete(protect, authorize("instructor", "admin"), deleteLesson);

module.exports = router;


