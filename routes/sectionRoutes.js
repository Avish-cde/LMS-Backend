const express = require('express');
const {
  getSectionById,
  getSectionsByCourse,
  updateSection,
  createSection,
  deleteSection,
} = require('../controllers/sectionController');
const { protect } = require('../middlewares/authMiddleware');
const { authorize } = require('../middlewares/authorization');
const lessonRoutes = require('./lessonRoutes');

const router = express.Router({ mergeParams: true });

// Forward nested lesson requests
router.use('/:sectionId/lessons', lessonRoutes);

// Ensure POST / only runs when nested under a course route (:courseId or :id)
const requireCourseContext = (req, res, next) => {
  const courseId = req.params.courseId ?? req.params.id;
  if (!courseId) {
    return res.status(400).json({
      message: 'Course ID is required to create a section. Use POST /api/v1/courses/:courseId/sections',
    });
  }
  return next();
};

// Nested Course Routes: /api/v1/courses/:courseId/sections
router
  .route('/')
  .post(protect, authorize('instructor', 'admin'), requireCourseContext, createSection)
  .get(getSectionsByCourse);

// Direct Section Routes: /api/v1/sections/:sectionId
router
  .route('/:sectionId')
  .get(getSectionById)
  .put(protect, authorize('instructor', 'admin'), updateSection)
  .delete(protect, authorize('instructor', 'admin'), deleteSection);

module.exports = router;