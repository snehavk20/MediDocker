const mongoose = require("mongoose");

const MedicineItemSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    genericName: { type: String, default: "" },
    dosage: { type: String, default: "" },
    purpose: { type: String, default: "" },
    warning: { type: String, default: "" },
    status: { type: String, default: "unverified" }, // rxnorm | known | unverified
    verified: { type: Boolean, default: false },
    rxcui: { type: String, default: "" },
    dosageVerified: { type: Boolean, default: false },
    source: { type: String, default: "" },
    confidence: { type: Number, default: 0 },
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
    // Bump when the pipeline output changes so old saved results are re-read.
    version: { type: Number, default: 1 },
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

    // Legacy plain-file path (prescriptions uploaded before encryption).
    // New uploads are stored encrypted and leave this empty.
    imageUrl: {
      type: String,
      default: "",
    },

    // AES-256-GCM encrypted image (same scheme as medical reports)
    encryptedPath: { type: String, default: "" },
    mimeType: { type: String, default: "" },
    encryptedKey: { type: String, default: "" },
    iv: { type: String, default: "" },
    authTag: { type: String, default: "" },

    extractedData: {
      type: ExtractedDataSchema,
      default: null,
    },
  },
  {
    timestamps: true,
    // Never send file locations or decryption material to the browser
    toJSON: {
      transform: (_doc, ret) => {
        ret.encrypted = Boolean(ret.encryptedPath);
        delete ret.encryptedPath;
        delete ret.encryptedKey;
        delete ret.iv;
        delete ret.authTag;
        delete ret.imageUrl;
        return ret;
      },
    },
  }
);

module.exports = mongoose.model("Prescription", PrescriptionSchema);
