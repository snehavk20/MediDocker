const mongoose = require("mongoose");

const parameterSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },

  value: {
    type: Number,
    required: true,
  },

  unit: {
    type: String,
    default: "",
  },
});

const reportAnalysisSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    reportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Report",
      required: true,
    },

    parameters: [parameterSchema],
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model(
  "ReportAnalysis",
  reportAnalysisSchema
);