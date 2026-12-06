const Course = require("../models/Course");
const Section = require("../models/Section");
const Lesson = require("../models/Lesson");
const Enrollment = require("../models/Enrollment");
const mongoose = require("mongoose");

const enrollCourse = async (req, res) => {
  try {
    const courseId = req.params.courseId ?? req.params.id;
    const studentId = req.user._id;

    // 1. Validate ID format
    if (!mongoose.Types.ObjectId.isValid(courseId)) {
      return res.status(400).json({
        message: "Invalid course ID",
      });
    }

    // 2. Check if course exists and is published
    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({
        message: "Course not found",
      });
    }

    if (course.status !== "published") {
      return res.status(400).json({
        message: "Course is not available for enrollment",
      });
    }

    // 3. Prevent instructor from enrolling in their own course
    if (course.instructor && course.instructor.equals(studentId)) {
      return res.status(400).json({
        message: "Instructors cannot enroll in their own course",
      });
    }

    // 4. Check for existing enrollment
    let enrollment = await Enrollment.findOne({
      student: studentId,
      course: courseId,
    });
    if (enrollment) {
      return res.status(400).json({
        message: "Bad Request, Enrollment already exists",
      });
    }

    // 5. Create enrollment
    enrollment = await Enrollment.create({
      student: studentId,
      course: courseId,
    });

    // 6. Send success response
    return res.status(201).json({
      message: "Successfully enrolled in course",
      enrollment,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        message: "Bad Request, Enrollment already exists",
      });
    }

    console.error(error);
    return res.status(500).json({
      message: "Failed to process",
    });
  }
};

const getStudentEnrollments = async (req, res) => {
  try {
    const filter = { student: req.user._id };

    if (
      req.query.status &&
      ["active", "completed", "dropped"].includes(req.query.status)
    ) {
      filter.status = req.query.status;
    }

    const enrollments = await Enrollment.find(filter)
      .populate("course", "title description thumbnail status instructor")
      .sort({ enrolledAt: -1 });

    const data = await Promise.all(
      enrollments.map(async (enrollment) => {
        const courseId = enrollment.course?._id || enrollment.course;
        const sections = await Section.find({ course: courseId }).select("_id");
        const sectionIds = sections.map((sec) => sec._id);

        const validLessons = await Lesson.find({
          section: { $in: sectionIds },
        }).select("_id");
        const validLessonIdSet = new Set(
          validLessons.map((lesson) => lesson._id.toString())
        );

        const completedLessons = (enrollment.completedLessons || []).filter(
          (lessonId) => validLessonIdSet.has(lessonId.toString())
        );

        const totalLessons = validLessons.length;
        const completedLessonsCount = completedLessons.length;
        const completionPercentage =
          totalLessons > 0
            ? Math.min(
                100,
                Math.round((completedLessonsCount / totalLessons) * 100)
              )
            : 0;

        return {
          _id: enrollment._id,
          course: enrollment.course,
          status: enrollment.status,
          completedLessons,
          completedLessonsCount,
          totalLessons,
          completionPercentage,
          completedAt: enrollment.completedAt,
          enrolledAt: enrollment.enrolledAt,
        };
      })
    );

    return res.status(200).json({
      message: "Enrollments fetched successfully",
      count: data.length,
      enrollments: data,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Failed to process",
    });
  }
};

module.exports = { enrollCourse, getStudentEnrollments };       