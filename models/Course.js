const mongoose = require("mongoose");

const courseSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Title is required"],
      trim: true,
    },
    description: {
      type: String,
      required: true,
    },
    instructor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    price: {
      type: Number,
      default: 0,
      min: 0
    },

    thumbnail: {
        type : String,
        default: ""
    },
    category: {
        type: String,
        trim : true
    },
    level: {
      type: String,
      enum: ["beginner", "intermediate", "advanced"],
      default: "beginner",
    },
    status: {
    type: String,
    enum: ["draft", "published", "archived"],
    default: "draft",
}
  },
  {
    timestamps: true,
  },
);

courseSchema.index({
    instructor: 1,
});

courseSchema.index({
    status: 1,
});

module.exports = mongoose.model("Course", courseSchema);
