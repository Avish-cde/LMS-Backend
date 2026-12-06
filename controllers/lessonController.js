const mongoose = require("mongoose");
const Lesson = require("../models/Lesson");
const Section = require("../models/Section");
const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment")

const ALLOWED_TYPES = ["video", "text"];

// helper function .
const canAccessLesson = async ({ lesson, section, course, user }) => {
  if (!lesson || !section || !course) {
    return { allowed: false, reason: "NOT_FOUND" }
  }

  const userId = user?._id;
  const isAdmin = user?.role === "admin";
  const isOwner = Boolean(userId && course.instructor && course.instructor.equals(userId));

  if (isAdmin || isOwner) {
    return { allowed: true, reason: isAdmin ? "ADMIN" : "OWNER" };
  }

  // Non-owners/non-admins cannot access lessons in unpublished/draft/archived courses
  if (course.status !== 'published') {
    return { allowed: false, reason: "COURSE_UNPUBLISHED" };
  }

  // Preview lessons on published courses are open to everyone
  if (lesson.isPreview) {
    return { allowed: true, reason: "PREVIEW" };
  }

  // Non-preview lessons require an active enrollment
  if (!userId) {
    return { allowed: false, reason: "AUTH_REQUIRED" };
  }

  const enrollment = await Enrollment.findOne({
    student: userId,
    course: course._id,
    status: { $in: ["active", "completed"] },
  })

  if (enrollment) {
    return { allowed: true, reason: "ENROLLED" };
  }

  return { allowed: false, reason: "NOT_ENROLLED" };
}

const createLesson = async (req, res) => {
  try {
    const sectionId = req.params.sectionId ?? req.params.id;
    const { title, type, content, duration, order, isPreview } = req.body;

    // 1. Basic field checks
    if (!title || order === undefined) {
      return res.status(400).json({
        message: "Title and order are required",
      });
    }

    if (type !== undefined && !ALLOWED_TYPES.includes(type)) {
      return res.status(400).json({
        message: "Invalid lesson type",
      });
    }

    // 2. Validate ObjectId
    if (!sectionId || !mongoose.Types.ObjectId.isValid(sectionId)) {
      return res.status(400).json({
        message: "Invalid section ID",
      });
    }

    // 3. Find Section
    const section = await Section.findById(sectionId);
    if (!section) {
      return res.status(404).json({
        message: "Section not found",
      });
    }

    // 4. Find parent Course to check authorization
    const course = await Course.findById(section.course);
    if (!course) {
      return res.status(404).json({
        message: "Associated course not found",
      });
    }

    // 5. Authorization Check
    const isOwner = course.instructor.equals(req.user._id);
    const isAdmin = req.user.role === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        message: "Unauthorized",
      });
    }

    // 6. Create Lesson
    const lesson = await Lesson.create({
      title,
      type,
      content,
      duration,
      order,
      isPreview,
      section: sectionId,
    });

    return res.status(201).json({
      message: "Lesson created successfully",
      lesson,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Failed to process",
    });
  }
};

const getLessonsBySection = async (req, res) => {
  try {
    const { courseId, sectionId } = req.params;
    // const sectionId = req.params.sectionId ?? req.params.id;

    // 1. Validate ID format
    if (!sectionId || !mongoose.Types.ObjectId.isValid(sectionId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid section ID",
      });
    }

    if (courseId && !mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid course ID",
      });
    }

    // 2. Find Section
    const section = await Section.findById(sectionId);
    if (!section) {
      return res.status(404).json({
        message: "Section not found",
      });
    }


    if (courseId && section.course.toString() !== courseId) {
      return res.status(404).json({
        success: false,
        message: "Section does not belong to this course",
      });

    }

    const course = await Course.findById(section.course);
    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    const userId = req.user?._id;
    const isAdmin = req.user?.role === "admin";
    const isOwner = Boolean(
      userId && course.instructor && course.instructor.equals(userId)
    );

    if (!isAdmin && !isOwner && course.status !== "published") {
      return res.status(404).json({
        success: false,
        message: "Section not found",
      });
    }

    let hasActiveEnrollment = false;
    if (!isAdmin && !isOwner && userId) {
      const enrollment = await Enrollment.findOne({
        student: userId,
        course: course._id,
        status: { $in: ["active", "completed"] },
      })

      hasActiveEnrollment = Boolean(enrollment);
    }

    // 3. Query lessons using filter object and sort by order ascending
    const lessons = await Lesson.find({ section: sectionId }).sort({ order: 1 });

    const formattedLessons = lessons.map((lesson) => {
      const unlocked = isAdmin || isOwner || lesson.isPreview || hasActiveEnrollment;
      const lessonObj = lesson.toObject();

      if (unlocked) {
        return {
          ...lessonObj,
          isLocked: false,
        }
      }

      return {
        _id: lessonObj._id,
        title: lessonObj.title,
        section: lessonObj.section,
        type: lessonObj.type,
        duration: lessonObj.duration,
        order: lessonObj.order,
        isPreview: lessonObj.isPreview,
        content: null,
        isLocked: true,
      };

    })

    // 4. Return status and lesson data
    return res.status(200).json({
      message: "Lessons fetched successfully",
      count: formattedLessons.length,
      formattedLessons,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Failed to process",
    });
  }
};

const getLessonById = async (req, res) => {
  try {
    const lessonId = req.params.lessonId ?? req.params.id;

    // 1. Validate ID format
    if (!lessonId || !mongoose.Types.ObjectId.isValid(lessonId)) {
      return res.status(400).json({
        message: "Invalid lesson ID",
      });
    }

    // 2. Find lesson
    const lesson = await Lesson.findById(lessonId).populate("section");
    if (!lesson) {
      return res.status(404).json({
        message: "Lesson not found",
      });
    }

    //3. Find Section of the lesson

    const section = await Section.findById(lesson.section);
    if (!section) {
      return res.status(404).json({
        success: false,
        message: "Section Not Found"
      })
    }

    // 4. Find Course of the Section

    const course = await Course.findById(section.course);
    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course Not Found"
      })
    }

    // If nested route params are present, ensure they match the resolved hierarchy
    if (req.params.sectionId && section._id.toString() !== req.params.sectionId) {
      return res.status(404).json({
        success: false,
        message: "Lesson does not belong to this section",
      });
    }


    if (req.params.courseId && course._id.toString() !== req.params.courseId) {
      return res.status(404).json({
        success: false,
        message: "Lesson does not belong to this section",
      });
    }


    const access = await canAccessLesson({
      lesson,
      section,
      course,
      user: req.user,
    });



    if (!access.allowed) {
      if (access.reason === "NOT_FOUND" || access.reason === "COURSE_UNPUBLISHED") {
        return res.status(404).json({
          success: false,
          message: "Lesson not found",
        });
      }

      return res.status(403).json({
        success: false,
        message: "Enrollment required to access this lesson",
      });
    }

    return res.status(200).json({
      message: "Lesson Fetched Successfully",
      lesson,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Failed to process",
    });
  }
};

const updateLesson = async (req, res) => {
  try {
    const lessonId = req.params.lessonId ?? req.params.id;

    // 1. Validate ID format
    if (!lessonId || !mongoose.Types.ObjectId.isValid(lessonId)) {
      return res.status(400).json({
        message: "Invalid lesson ID",
      });
    }

    // 2. Find lesson (unpopulated)
    const lesson = await Lesson.findById(lessonId);
    if (!lesson) {
      return res.status(404).json({
        message: "Lesson not found",
      });
    }

    // 3. Find parent Section
    const section = await Section.findById(lesson.section);
    if (!section) {
      return res.status(404).json({
        message: "Associated section not found",
      });
    }

    // 4. Find parent Course
    const course = await Course.findById(section.course);
    if (!course) {
      return res.status(404).json({
        message: "Associated course not found",
      });
    }

    // 5. Authorization Check
    const isOwner = course.instructor.equals(req.user._id);
    const isAdmin = req.user.role === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        message: "Unauthorized to update this lesson",
      });
    }

    // 6. Update fields cleanly
    const { title, type, content, duration, order, isPreview } = req.body;

    if (type !== undefined && !ALLOWED_TYPES.includes(type)) {
      return res.status(400).json({
        message: "Invalid lesson type",
      });
    }

    if (title !== undefined) lesson.title = title;
    if (type !== undefined) lesson.type = type;
    if (content !== undefined) lesson.content = content;
    if (duration !== undefined) lesson.duration = duration;
    if (order !== undefined) lesson.order = order;
    if (isPreview !== undefined) lesson.isPreview = isPreview;

    await lesson.save();

    return res.status(200).json({
      message: "Lesson updated successfully",
      lesson,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Failed to process",
    });
  }
};

const deleteLesson = async (req, res) => {
  try {
    const lessonId = req.params.lessonId ?? req.params.id;

    // 1. Validate ID format
    if (!lessonId || !mongoose.Types.ObjectId.isValid(lessonId)) {
      return res.status(400).json({
        message: "Invalid lesson ID",
      });
    }

    // 2. Find lesson (unpopulated)
    const lesson = await Lesson.findById(lessonId);
    if (!lesson) {
      return res.status(404).json({
        message: "Lesson not found",
      });
    }

    // 3. Find parent Section
    const section = await Section.findById(lesson.section);
    if (!section) {
      return res.status(404).json({
        message: "Associated section not found",
      });
    }

    // 4. Find parent Course
    const course = await Course.findById(section.course);
    if (!course) {
      return res.status(404).json({
        message: "Associated course not found",
      });
    }

    // 5. Authorization Check
    const isOwner = course.instructor.equals(req.user._id);
    const isAdmin = req.user.role === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        message: "Unauthorized to delete this lesson",
      });
    }

    await lesson.deleteOne();
    return res.status(200).json({
      message: "Lesson deleted successfully",
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Failed to process",
    });
  }
};


const markLessonCompleted = async (req, res) => {
  try {
    const lessonId = req.params.lessonId;

    if (!lessonId || !mongoose.Types.ObjectId.isValid(lessonId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid lesson ID",
      });
    }

    const lesson = await Lesson.findById(lessonId);
    if (!lesson) {
      return res.status(404).json({
        success: false,
        message: "Lesson not found",
      });
    }

    const section = await Section.findById(lesson.section);
    if (!section) {
      return res.status(404).json({
        success: false,
        message: "Section not found",
      });
    }

    const course = await Course.findById(section.course);
    if (!course) {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    if (course.status !== "published") {
      return res.status(404).json({
        success: false,
        message: "Course not found",
      });
    }

    const enrollment = await Enrollment.findOne({
      student: req.user._id,
      course: course._id,
    });

    if (!enrollment || enrollment.status === "dropped") {
      return res.status(403).json({
        success: false,
        message: "Forbidden Access",
      });
    }

    const alreadyCompleted = enrollment.completedLessons.some((id) =>
      id.equals(lesson._id)
    );
    if (!alreadyCompleted) {
      enrollment.completedLessons.push(lesson._id);
    }

    // --- HERE: Compute progress & auto-complete course ---
    const sections = await Section.find({ course: course._id }).select("_id");
    const sectionIds = sections.map((sec) => sec._id);

    const validLessons = await Lesson.find({
      section: { $in: sectionIds },
    }).select("_id");
    const validLessonIdSet = new Set(
      validLessons.map((l) => l._id.toString())
    );

    // Keep only lessons that still belong to this course
    enrollment.completedLessons = enrollment.completedLessons.filter((id) =>
      validLessonIdSet.has(id.toString())
    );

    const totalLessons = validLessons.length;
    const completedCount = enrollment.completedLessons.length;

    enrollment.completionPercentage =
      totalLessons > 0
        ? Math.min(100, Math.round((completedCount / totalLessons) * 100))
        : 0;

    if (totalLessons > 0 && completedCount >= totalLessons) {
      enrollment.status = "completed";
      enrollment.completedAt = enrollment.completedAt || new Date();
    }

    await enrollment.save();
    // ---------------------------------------------------

    return res.status(200).json({
      success: true,
      message: "Lesson marked as completed",
      progress: {
        courseId: course._id,
        lessonId: lesson._id,
        completedLessonsCount: completedCount,
        totalLessons,
        completionPercentage: enrollment.completionPercentage,
        status: enrollment.status,
        completedAt: enrollment.completedAt,
      },
      enrollment,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};

module.exports = {
  createLesson,
  deleteLesson,
  updateLesson,
  getLessonsBySection,
  getLessonById,
  canAccessLesson,
  markLessonCompleted
};