const Section = require("../models/Section");
const Course = require("../models/Course");
const Lesson = require("../models/Lesson");
const mongoose = require("mongoose");

const createSection = async (req, res) => {
  try {
    const { title, order } = req.body;
    if (!title || order === undefined) {
      return res.status(400).json({
        message: "Title and order are required",
      });
    }

    const id = req.params.courseId ?? req.params.id;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid course id",
      });
    }

    const course = await Course.findById(id);

    if (!course) {
      return res.status(404).json({
        message: "Course not found",
      });
    }

    if (!course.instructor.equals(req.user._id) && req.user.role !== "admin") {
      return res
        .status(403)
        .json({ message: "Not authorized to modify this course" });
    }

    const section = await Section.create({
      title,
      order,
      course: id,
    });

    return res.status(201).json(section);
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: "Server error",
    });
  }
};

const getSectionsByCourse = async (req, res) => {
  try {
    const id = req.params.courseId ?? req.params.id;

    // 1. Validate ID format
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid course id",
      });
    }

    // 2. Confirm course exists
    const course = await Course.findById(id);
    if (!course) {
      return res.status(404).json({
        message: "Course not found",
      });
    }

    // 3. Fetch sections sorted by order
    const sections = await Section.find({ course: id }).sort({ order: 1 });


    const isAdmin = req.user?.role === "admin";
    const isOwner = Boolean(
      req.user?._id && course.instructor?.equals(req.user._id)
    );

    if (course.status !== "published" && !isAdmin && !isOwner) {
      return res.status(404).json({
        message: "Course not found",
      });
    }
    // 4. Return result
    return res.status(200).json(sections);
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: "Server error",
    });
  }
};

const getSectionById = async (req, res) => {
  try {
    const id = req.params.sectionId ?? req.params.id;

    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Section id not valid",
      });
    }

    const section = await Section.findById(id).populate(
      "course",
      "title instructor status"
    );

    if (!section) {
      return res.status(404).json({
        message: "Section Not found",
      });
    }


    const course = section.course;
    if (!course) {
      return res.status(404).json({
        message: "Associated course not found",
      });
    }

    const isAdmin = req.user?.role === "admin";
    const isOwner = Boolean(
      req.user?._id && course.instructor?.equals(req.user._id)
    );

    if (course.status !== "published" && !isAdmin && !isOwner) {
      return res.status(404).json({
        message: "Section Not found",
      });
    }

    return res.status(200).json({
      message: "Section fetched successfully",
      section,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({
      message: "Error fetching section data",
    });
  }
};

const updateSection = async (req, res) => {
  try {
    const id = req.params.sectionId ?? req.params.id;
    const { title, order } = req.body;

    // 1. Validate ID format
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Section ID not valid",
      });
    }

    // 2. Find Section
    const section = await Section.findById(id);
    if (!section) {
      return res.status(404).json({
        message: "Section not found",
      });
    }

    // 3. Find parent Course to verify ownership
    const course = await Course.findById(section.course);
    if (!course) {
      return res.status(404).json({
        message: "Associated course not found",
      });
    }

    // 4. Authorization check
    const isOwner = course.instructor.equals(req.user._id);
    const isAdmin = req.user.role === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        message: "Unauthorized to modify this section",
      });
    }

    // 5. Update only provided fields
    if (title !== undefined) section.title = title;
    if (order !== undefined) section.order = order;

    await section.save();

    return res.status(200).json({
      message: "Section updated successfully",
      section,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Server error",
    });
  }
};

const deleteSection = async (req, res) => {
  try {
    const id = req.params.sectionId ?? req.params.id;

    // 1. Validate ObjectId
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid Section ID",
      });
    }

    // 2. Find Section
    const section = await Section.findById(id);
    if (!section) {
      return res.status(404).json({
        message: "Section not found",
      });
    }

    // 3. Find Parent Course
    const course = await Course.findById(section.course);
    if (!course) {
      return res.status(404).json({
        message: "Associated course not found",
      });
    }

    // 4. Check Authorization
    const isOwner = course.instructor.equals(req.user._id);
    const isAdmin = req.user.role === "admin";

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        message: "Unauthorized access",
      });
    }

    // 5. Delete child lessons and section
    await Lesson.deleteMany({ section: section._id });
    await section.deleteOne();

    return res.status(200).json({
      message: "Section deleted successfully",
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      message: "Server error",
    });
  }
};

module.exports = {
  createSection,
  getSectionById,
  getSectionsByCourse,
  updateSection,
  deleteSection,
};