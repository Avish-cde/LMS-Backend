const mongoose = require("mongoose");
const Lesson = require("../models/Lesson");
const Section = require("../models/Section");
const Course = require("../models/Course");

const createLesson = async (req, res) => {
  try {
    const { id } = req.params; // section ID
    const { title, type, content, duration, order, isPreview } = req.body;

    // 1. Basic field checks
    if (!title || order === undefined) {
      return res.status(400).json({
        message: "Title and order are required",
      });
    }

    // 2. Validate ObjectId
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid section ID",
      });
    }

    // 3. Find Section
    const section = await Section.findById(id);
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
      section: id,
    });

    return res.status(201).json({
      message: "Lesson created successfully",
      lesson,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to process",
      error: error.message,
    });
  }
};

const getLessonsBySection = async (req, res) => {
  try {
    const { id } = req.params; // section ID

    // 1. Validate ID format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid section ID",
      });
    }

    // 2. Find Section
    const section = await Section.findById(id);
    if (!section) {
      return res.status(404).json({
        message: "Section not found",
      });
    }

    // 3. Query lessons using filter object and sort by order ascending
    const lessons = await Lesson.find({ section: id }).sort({ order: 1 });

    // 4. Return status and lesson data
    return res.status(200).json({
      message: "Lessons fetched successfully",
      count: lessons.length,
      lessons,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to process",
      error: error.message,
    });
  }
};

const getLessonById = async (req, res) => {
  try {
    const { id } = req.params; // section ID

    // 1. Validate ID format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid lesson ID",
      });
    }

    // 2. Find lesson
    const lesson = await Lesson.findById(id).populate("section");
    if (!lesson) {
      return res.status(404).json({
        message: "Lesson not found",
      });
    }

    return res.status(200).json({
      message: "Lesson Fetched Successfully",
      lesson,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to process",
      error: error.message,
    });
  }
};

const updateLesson = async (req, res) => {
  try {
    const { id } = req.params; // Lesson ID

    // 1. Validate ID format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid lesson ID",
      });
    }

    // 2. Find lesson (unpopulated)
    const lesson = await Lesson.findById(id);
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
    return res.status(500).json({
      message: "Failed to process",
      error: error.message,
    });
  }
};

const deleteLesson = async (req, res) => {
  try {
    const { id } = req.params; // Lesson ID

    // 1. Validate ID format
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid lesson ID",
      });
    }

    // 2. Find lesson (unpopulated)
    const lesson = await Lesson.findById(id);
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

    await lesson.deleteOne();
    return res.status(200).json({
      message: "Lesson deleted successfully",
    });
  } catch (error) {
    return res.status(500).json({
      message: "Failed to process",
      error: error.message,
    });
  }
};

module.exports = {
  createLesson,
  deleteLesson,
  updateLesson,
  getLessonsBySection,
}


