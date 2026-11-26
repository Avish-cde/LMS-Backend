const express = require('express');

const {
  getSectionById,
  getSectionsByCourse,
  updateSection,
  createSection,
  deleteSection,
} = require("../controllers/sectionController");

const router = express.Router({mergeParams: true});
const protect = require("../middlewares/authMiddleware");
const authorize = require("../middlewares/authorization");
const lessonRoutes = require("./lessonRoutes")

// Forward nested lesson requests
router.use("/:id/lessons", lessonRoutes);

//Nested Course Routes
// Base path when mounted on course router: /api/courses/:courseId/sections

router
  .route("/")
  .post(protect,authorize("instructor","admin"),createSection)
  .get(getSectionsByCourse);


// --- Direct Section Routes ---
// Base path when mounted standalone: /api/sections/:id

router
  .route("/:id")
  .get(getSectionById)
  .put(protect, authorize("instructor", "admin"), updateSection)
  .delete(protect, authorize("instructor", "admin"), deleteSection);

module.exports = router;