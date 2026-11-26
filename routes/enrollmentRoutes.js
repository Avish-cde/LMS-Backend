const express = require('express');
const {enrollCourse,getStudentEnrollments} = require('../controllers/enrollmentController')
const router = express.Router({ mergeParams: true });
const protect = require("../middlewares/authMiddleware");
const authorize = require("../middlewares/authorization");


router.route('/my-courses')
    .get(protect,getStudentEnrollments);


// Route to enroll in a specific course: POST /api/v1/courses/:courseId/enroll
router.route('/')
    .post(protect,enrollCourse);

module.exports = router;
