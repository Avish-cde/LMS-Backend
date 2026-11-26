const mongoose = require("mongoose");
const sectionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Section Title is required"],
      trim: true,
    },

    course: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      required: true,
    },
    order: {
      type: Number,
      required: true,
    },
  },
  {
    timestamps: true,
},
);

sectionSchema.index({
  course: 1,
  order: 1,
});

module.exports = mongoose.model("Section", sectionSchema);