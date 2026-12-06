const express = require('express');
const router = express.Router({ mergeParams: true });
const { protect, optionalProtect } = require('../middlewares/authMiddleware');
const { authorize } = require('../middlewares/authorization');
const {
  createLesson,
  deleteLesson,
  updateLesson,
  getLessonsBySection,
  getLessonById,
  markLessonCompleted
} = require('../controllers/lessonController');

// Nested routes: /api/v1/courses/:courseId/sections/:sectionId/lessons
router
  .route('/')
  .post(protect, authorize('instructor', 'admin'), createLesson)
  .get(optionalProtect,getLessonsBySection);

// Direct routes: /api/v1/lessons/:lessonId
router
  .route('/:lessonId')
  .get(optionalProtect,getLessonById)
  .put(protect, authorize('instructor', 'admin'), updateLesson)
  .delete(protect, authorize('instructor', 'admin'), deleteLesson)
  // .post("/complete",protect,markLessonCompleted);

router.post('/:lessonId/complete', protect, markLessonCompleted); 

module.exports = router;