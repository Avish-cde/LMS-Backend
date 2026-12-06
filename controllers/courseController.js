const Course = require("../models/Course");
const Section = require("../models/Section");
const Lesson = require("../models/Lesson");
const Enrollment = require("../models/Enrollment");
const mongoose = require("mongoose");

const ALLOWED_STATUSES = ["draft", "published", "archived"];
const ALLOWED_LEVELS = ["beginner", "intermediate", "advanced"];

const createCourse = async (req, res) => {
  try {
    const { title, description, price, category, level, thumbnail } = req.body;

    if (!title || !description) {
      return res.status(400).json({
        message: "Title and Description are required",
      });
    }

    if (level !== undefined && !ALLOWED_LEVELS.includes(level)) {
      return res.status(400).json({
        message: "Invalid course level",
      });
    }

    const course = await Course.create({
      title,
      description,
      price,
      category,
      level,
      thumbnail,
      instructor: req.user._id,
    });

    return res.status(201).json({
      success: true,
      message: "Course saved successfully",
      course,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Internal Server Error",
    });
  }
};

const updateCourse = async (req, res) => {
  try {
    const id = req.params.courseId ?? req.params.id;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid course ID",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        message: "Course not found",
      });
    }

    const isOwner = course.instructor.equals(req.user._id);
    const isAdmin = req.user.role === "admin";
    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        message: "Not authorized to modify the course",
      });
    }

    const { title, description, price, category, level, status, thumbnail } = req.body;

    if (level !== undefined && !ALLOWED_LEVELS.includes(level)) {
      return res.status(400).json({
        message: "Invalid course level",
      });
    }

    if (status !== undefined && !ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        message: "Invalid course status",
      });
    }

    if (title !== undefined) course.title = title;
    if (description !== undefined) course.description = description;
    if (price !== undefined) course.price = price;
    if (category !== undefined) course.category = category;
    if (level !== undefined) course.level = level;
    if (status !== undefined) course.status = status;
    if (thumbnail !== undefined) course.thumbnail = thumbnail;

    await course.save();

    return res.status(200).json({
      success: true,
      course,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Internal Server Error",
    });
  }
};

const getAllCourses = async (req, res) => {
  try {
    const courses = await Course.find({ status: "published" }).populate(
      "instructor",
      "name"
    );

    return res.status(200).json({
      success: true,
      message: "Courses fetched successfully",
      courses,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Internal Server Error",
    });
  }
};

const getCourseById = async (req, res) => {
  try {
    const id = req.params.courseId ?? req.params.id;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid course ID",
      });
    }

    const course = await Course.findById(id).populate("instructor", "name");

    if (!course) {
      return res.status(404).json({
        message: "Course Not found",
      });
    }

    if (course.status !== "published") {
      if (!req.user) {
        return res.status(404).json({
          message: "Course Not found",
        });
      }

      const ownerId = course.instructor._id ?? course.instructor;
      const isOwner = ownerId.equals(req.user._id);
      const isAdmin = req.user.role === "admin";

      if (!isOwner && !isAdmin) {
        return res.status(404).json({
          message: "Course Not found",
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: "Course Found",
      course,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Internal Server Error",
    });
  }
};

const deleteCourse = async (req, res) => {
  try {
    const id = req.params.courseId ?? req.params.id;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid course ID",
      });
    }

    const course = await Course.findById(id);
    if (!course) {
      return res.status(404).json({
        message: "Course Not found",
      });
    }

    const isOwner = course.instructor.equals(req.user._id);
    const isAdmin = req.user.role === "admin";
    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        message: "Forbidden",
      });
    }

    const sections = await Section.find({ course: course._id }, "_id");
    const sectionIds = sections.map((section) => section._id);

    if (sectionIds.length > 0) {
      await Lesson.deleteMany({ section: { $in: sectionIds } });
    }
    await Section.deleteMany({ course: course._id });
    await Enrollment.deleteMany({ course: course._id });
    await course.deleteOne();

    return res.status(200).json({
      success: true,
      message: "Course Deleted Successfully",
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Internal Server Error",
    });
  }
};


const getMyCourses = async (req, res) => {
  try {
    console.log(req)
    const userId = req.user?._id;
    if(!userId){
      return res.status(401).json({
        message: "User not found"
      })
    }


    const filter = { instructor: userId };

    if (req.query.status !== undefined) {
      const status = String(req.query.status).trim().toLowerCase();
      if (!ALLOWED_STATUSES.includes(status)) {
        return res.status(400).json({
          message: `Invalid status filter. Allowed values: ${ALLOWED_STATUSES.join(", ")}`,
        });
      }
      filter.status = status;
    }

    const courses = await Course.find(filter).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: courses.length,
      courses
    })
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Internal Server Error",
    });
  }
}

module.exports = {
  createCourse,
  updateCourse,
  getAllCourses,
  getCourseById,
  deleteCourse,
  getMyCourses
};