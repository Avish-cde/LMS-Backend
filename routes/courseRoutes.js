const express = require("express");
const {
  createCourse,
  updateCourse,
  getAllCourses,
  getCourseById,
  deleteCourse,
} = require("../controllers/courseController");
const sectionRoutes = require("./sectionRoutes");
const router = express.Router();

const protect = require("../middlewares/authMiddleware");
const authorize = require("../middlewares/authorization");
const enrollmentRoutes = require('./enrollmentRoutes');

router.use("/:id/sections", sectionRoutes);

// Forward enrollment requests to enrollment router
router.use('/:id/enroll',enrollmentRoutes);


router.post("/", protect,
  authorize("instructor", "admin"), createCourse);
router.put(
  "/:id",
  protect,
  authorize("instructor", "admin"),
  updateCourse,
);
router.get("/", getAllCourses);
router.get("/:id", getCourseById);
router.delete(
  "/:id",
  protect,
  authorize("instructor", "admin"),
  deleteCourse,
);

module.exports = router;
