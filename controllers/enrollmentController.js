const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const mongoose = require("mongoose");

const enrollCourse = async (req, res) => {
    try {
        const { courseId } = req.params;
        const studentId = req.user._id;

        // 1. Validate ID format (use 400 for bad request)
        if (!mongoose.Types.ObjectId.isValid(courseId)) {
            return res.status(400).json({
                message: "Invalid course ID",
            });
        }

        // 2. Check if course exists
        const course = await Course.findById(courseId);
        if (!course) {
            return res.status(404).json({
                message: "Course not found",
            });
        }

        // 3. Check for existing enrollment
        let enrollment = await Enrollment.findOne({ student: studentId, course: courseId });
        if (enrollment) {
            return res.status(400).json({
                message: "Bad Request, Enrollment already exists",
            });
        }

        // 4. Create enrollment
        enrollment = await Enrollment.create({
            student: studentId,
            course: courseId
        });

        // 5. Send success response
        return res.status(201).json({
            message: "Successfully enrolled in course",
            enrollment,
        });
    } catch (error) {
        return res.status(500).json({
            message: "Failed to process",
            error: error.message,
        });
    }
};

const getStudentEnrollments = async (req, res) => {
    try {
        const studentId = req.user._id;

        const enrollments = await Enrollment.find({ student: studentId }).populate("course");

        return res.status(200).json({
            message: "Enrollments fetched successfully",
            count: enrollments.length,
            enrollments,
        });
    } catch (error) {
        return res.status(500).json({
            message: "Failed to process",
            error: error.message,
        });
    }
};

module.exports = {enrollCourse,getStudentEnrollments}