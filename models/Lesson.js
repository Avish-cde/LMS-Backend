const mongoose = require("mongoose");

const lessonSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Lesson title is required"],
      trim: true,
    },

    section: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Section",
      required: true,
    },

    type: {
      type: String,
      enum: ["video", "text"],
      default: "video",
    },

    content: {
      type: String, // Video URL or article body text
    },

    duration: {
      type: Number, // Duration in seconds or minutes
    },

    order: {
      type: Number,
      required: true,
    },

    isPreview: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for querying lessons in a section sorted by order
lessonSchema.index({ section: 1, order: 1 });

module.exports = mongoose.model("Lesson", lessonSchema);