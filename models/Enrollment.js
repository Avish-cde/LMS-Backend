const mongoose = require('mongoose');

const enrollmentSchema = new mongoose.Schema({
    student: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    course: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Course",
        required: true
    },
    status: {
        type: String,
        enum: ["active", "completed", "dropped"],
        default: "active"
    },
    enrolledAt: {
        type: Date,
        default: Date.now
    },
    completedLessons: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: "Lesson",

    }
    ],
    completionPercentage: {
        type: Number,
        default: 0,
        min: 0,
        max: 100,
    },
    completedAt : {
        type: Date,
        default : null
    }

}, {
    timestamps: true
});

// Compound unique index to prevent duplicate enrollments
enrollmentSchema.index({ student: 1, course: 1 }, { unique: true });

module.exports = mongoose.model("Enrollment", enrollmentSchema);