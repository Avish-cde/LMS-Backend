const express = require("express");
const {
  createCourse,
  updateCourse,
  getAllCourses,
  getCourseById,
  deleteCourse,
  getMyCourses,
} = require("../controllers/courseController");
const sectionRoutes = require("./sectionRoutes");
const enrollmentRoutes = require("./enrollmentRoutes");
const { protect } = require("../middlewares/authMiddleware");
const { authorize } = require("../middlewares/authorization");

const router = express.Router();

// Optional auth: populates req.user if a Bearer token is present, but allows unauthenticated requests through
const optionalProtect = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next();
  }
  return protect(req, res, next);
};

router.use("/:courseId/sections", sectionRoutes);
router.use("/:courseId/enroll", enrollmentRoutes);

router.post("/", protect, authorize("instructor", "admin"), createCourse);
router.get("/mine", protect,authorize("instructor", "admin"),getMyCourses);
router.put("/:courseId", protect, authorize("instructor", "admin"), updateCourse);
router.get("/", getAllCourses);
router.get("/:courseId", optionalProtect, getCourseById);
router.delete("/:courseId", protect, authorize("instructor", "admin"), deleteCourse);

module.exports = router;