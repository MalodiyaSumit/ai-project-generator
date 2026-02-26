const mongoose = require("mongoose");

const generationSchema = new mongoose.Schema({
  prompt: {
    type: String,
    required: true,
  },
  projectName: {
    type: String,
    required: true,
  },
  date: {
    type: Date,
    default: Date.now,
  },
});

module.exports = mongoose.model("Generation", generationSchema);
