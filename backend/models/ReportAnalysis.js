const mongoose = require("mongoose");

const referenceRangeSchema = new mongoose.Schema(
  {
    min: Number,
    max: Number,
    unit: String,
  },
  { _id: false }
);

const parameterSchema = new mongoose.Schema(
  {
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

    referenceRange: referenceRangeSchema,

    status: {
      type: String, // "low" | "normal" | "high" | "unknown"
      default: "unknown",
    },

    severity: {
      type: String, // "normal" | "borderline" | "mild" | "moderate" | "severe" | "unknown"
      default: "unknown",
    },

    paramScore: {
      type: Number,
      default: null,
    },

    weight: {
      type: Number,
      default: null,
    },

    plainMeaning: {
      type: String,
      default: "",
    },

    explanation: {
      type: String,
      default: "",
    },
  },
  { _id: false }
);

const riskFlagSchema = new mongoose.Schema(
  {
    condition: String,
    level: String, // "info" | "caution" | "high"
    reason: String,
    relatedParameters: [String],
  },
  { _id: false }
);

const scoreBreakdownSchema = new mongoose.Schema(
  {
    name: String,
    status: String,
    severity: String,
    paramScore: Number,
    weight: Number,
    reason: String,
  },
  { _id: false }
);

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

    healthScore: {
      type: Number,
      default: null,
    },

    scoreBreakdown: [scoreBreakdownSchema],

    summary: {
      type: String,
      default: "",
    },

    riskFlags: [riskFlagSchema],

    disclaimer: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model(
  "ReportAnalysis",
  reportAnalysisSchema
);