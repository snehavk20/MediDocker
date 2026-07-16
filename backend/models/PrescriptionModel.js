const mongoose = require("mongoose");

const MedicineItemSchema = new mongoose.Schema(
  {
    medicine: { type: String, required: true },
    genericName: { type: String, default: "" },
    dosage: { type: String, default: "" },
    frequency: { type: String, default: "" },
    purpose: { type: String, default: "" },
    confidence: { type: Number, default: 0 },
    rxnormVerified: { type: Boolean, default: false },
  },
  { _id: false }
);

const ExtractedDataSchema = new mongoose.Schema(
  {
    success: { type: Boolean, default: false },
    confidence: { type: Number, default: 0 },
    medicines: [MedicineItemSchema],
    ocrText: { type: String, default: "" },
    ocrConfidence: { type: Number, default: 0 },
    error: { type: String, default: null },
    extractedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const PrescriptionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    name: {
      type: String,
      required: true,
    },

    imageUrl: {
      type: String,
      required: true,
    },

    extractedData: {
      type: ExtractedDataSchema,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Prescription", PrescriptionSchema);
