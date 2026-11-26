const Course = require("../models/Course");
const mongoose = require("mongoose");

const createCourse = async (req, res) => {
  const { title, description, price } = req.body;

  if (!title || !description) {
    return res.status(400).json({
      message: "Title and Description are required",
    });
  }
  const course = await Course.create({
    title,
    description,
    price,
    instructor: req.user._id,
  });

  return res.status(201).json({
    message: "Course saved successfully",
  });
};

const updateCourse = async (req, res) => {
  const id = req.params.id;

  if (!id) {
    return res.status(400).json({
      message: "Bad Request",
    });
  }

  const course = await Course.findById(id);

  if (!course) {
    return res.status(404).json({
      message: "Course not found",
    });
  }

  if (!course.instructor.equals(req.user._id))
    return res.status(403).json({
      message: " Not authorized to modify the course",
    });

  const { title, description, price, category, level } = req.body;

  if (title !== undefined) course.title = title;
  if (description !== undefined) course.description = description;
  if (price !== undefined) course.price = price;
  if (category !== undefined) course.category = category;
  if (level !== undefined) course.level = level;

  await course.save();

  return res.status(200).json({
    success: true,
    course,
  });
};

const getAllCourses = async (req, res) => {
  try {
    const courses = await Course.find({ status: "published" }).populate(
      "instructor",
      "name",
    );

    return res.status(200).json({
      success: true,
      message: "Courses fetched successfully",
      courses,
    });
  } catch (error) {
    return res.status(500).json({
      message: "Internal Server Error",
    });
  }
};

const getCourseById = async (req, res) => {
  const id = req.params.id;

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

  if (course.status != "published") {
    if (!req.user) {
      return res.status(404).json({
        message: "Course Not found",
      });
    }

    if (
      !course.instructor._id.equals(req.user._id) &&
      req.user.role !== "admin"
    ) {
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
};

const deleteCourse = async (req, res) => {
  const id = req.params.id;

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

  if (!course.instructor._id.equals(req.user._id)) {
    return res.status(403).json({
      message: "Forbidden",
    });
  }

  await course.deleteOne();
  return res.status(200).json({
    success: true,
    message: "Course Deleted Successfully",
  });
};

module.exports = {
    createCourse,
    updateCourse,
    getAllCourses,
    getCourseById,
    deleteCourse 
};
