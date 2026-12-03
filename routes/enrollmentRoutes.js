const express = require('express');
const {
  enrollCourse,
  getStudentEnrollments,
} = require('../controllers/enrollmentController');
const { protect } = require("../middlewares/authMiddleware");

const router = express.Router({ mergeParams: true });

router.route('/my-courses').get(protect, getStudentEnrollments);

// Mounted under courses (e.g. router.use('/:courseId/enroll', enrollmentRouter))
router.route('/').post(protect, enrollCourse);

module.exports = router;