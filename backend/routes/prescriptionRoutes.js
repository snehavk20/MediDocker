
const express = require("express");
const router = express.Router();

const multer = require("multer");

const path = require("path");

const fs = require("fs");

const simplifyPrescription = require("../utils/ocrAndSimplify");

const { friendlyAiError } = require("../utils/aiServiceHttp");

const Prescription = require("../models/PrescriptionModel");

const {
  saveEncryptedImage,
  readPrescriptionImage,
  deletePrescriptionFiles,
  mimeFromPath,
} = require("../utils/prescriptionFile");

// Bump when the Python pipeline output changes; older saved results are re-read.
const PIPELINE_VERSION = 2;

const buildExtractedData = (result) => ({
  version: PIPELINE_VERSION,
  success: result.success,
  confidence: result.confidence,
  medicines: result.medicines || [],
  ocrText: result.ocrText || "",
  ocrConfidence: result.ocrConfidence || 0,
  error: result.error || null,
  extractedAt: new Date(),
});

const saveExtractedData = async (id, userId, extractedData) =>
  Prescription.findOneAndUpdate(
    {
      _id: id,
      userId,
    },
    {
      $set: {
        extractedData,
      },
    },
    {
      new: true,
    }
  );

// ─────────────────────────────────────────────
// AUTH
// ─────────────────────────────────────────────

const jwt = require("jsonwebtoken");

const auth = (req, res, next) => {

  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer "))
    return res.status(401).json({
      error: "No token",
    });

  try {

    const payload = jwt.verify(
      header.split(" ")[1],
      process.env.JWT_SECRET
    );

    req.userId = payload.userId;

    next();

  } catch {

    res.status(401).json({
      error: "Invalid token",
    });

  }

};

// ─────────────────────────────────────────────
// MULTER STORAGE
// ─────────────────────────────────────────────

// Kept in memory so the unencrypted image is never written to disk;
// it is encrypted (AES-256-GCM) before being saved.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

// ─────────────────────────────────────────────
// 1. UPLOAD PRESCRIPTION
// ─────────────────────────────────────────────

router.post(
  "/upload",
  auth,
  upload.single("file"),
  async (req, res) => {

    try {

      if (!req.file) {

        return res.status(400).json({
          error: "No file uploaded",
        });

      }

      const { name } = req.body;

      if (!name) {

        return res.status(400).json({
          error: "Name required",
        });

      }

      const newPrescription =
        await Prescription.create({

          userId: req.userId,

          name,

          ...saveEncryptedImage(
            req.file.buffer,
            req.file.mimetype
          ),

        });

      res.json(newPrescription);

    }catch (err) {

  console.error(
    "SIMPLIFY ERROR:",
    err
  );

  res.status(500).json({
    error: err.message,
  });

}

  }
);

// ─────────────────────────────────────────────
// 2. GET USER PRESCRIPTIONS
// ─────────────────────────────────────────────

router.get("/", auth, async (req, res) => {

  try {

    const data =
      await Prescription.find({
        userId: req.userId,
      }).sort({
        createdAt: -1,
      });

    res.json(data);

  } catch (err) {

    res.status(500).json({
      error: err.message,
    });

  }

});

// ─────────────────────────────────────────────
// 3. SIMPLIFY / PARSE PRESCRIPTION
// Qwen reads the image, RxNorm verifies each medicine, and the result
// (name, generic, dosage, purpose, warning, confidence) is saved.
// ─────────────────────────────────────────────

const simplifyHandler = async (req, res) => {

  try {

    const prescription =
      await Prescription.findOne({
        _id: req.params.id,
        userId: req.userId,
      });

    if (!prescription) {
      return res.status(404).json({
        error: "Prescription not found",
      });
    }

    // Already read successfully with the current pipeline? Return it instantly.
    // Send { force: true } in the body to re-read the image.
    const saved = prescription.extractedData;

    if (
      !req.body?.force &&
      saved?.success &&
      saved.version === PIPELINE_VERSION &&
      saved.medicines?.length > 0
    ) {
      const data = saved.toObject ? saved.toObject() : saved;

      return res.json({
        ...data,
        cached: true,
      });
    }

    const result =
      await simplifyPrescription(
        readPrescriptionImage(prescription)
      );

    const updated = await saveExtractedData(
      prescription._id,
      req.userId,
      buildExtractedData(result)
    );

    if (!updated) {
      return res.status(404).json({
        error: "Prescription not found",
      });
    }

    if (!result.success) {
      console.log("Prescription not read:", result.error);
    }

    res.json(result);

  } catch (err) {

    console.error("SIMPLIFY ERROR:", err.message);

    res.status(500).json({
      error: friendlyAiError(err),
    });

  }

};

router.post("/simplify/:id", auth, simplifyHandler);

// alias kept for older clients
router.post("/parse/:id", auth, simplifyHandler);

// ─────────────────────────────────────────────
// 4. VIEW PRESCRIPTION IMAGE (decrypted for the owner only)
// ─────────────────────────────────────────────

router.get("/view/:id", auth, async (req, res) => {

  try {

    const prescription =
      await Prescription.findOne({
        _id: req.params.id,
        userId: req.userId,
      });

    if (!prescription) {
      return res.status(404).json({
        error: "Prescription not found",
      });
    }

    const image = readPrescriptionImage(prescription);

    res.set(
      "Content-Type",
      prescription.mimeType || mimeFromPath(prescription.imageUrl)
    );
    res.set("Cache-Control", "private, no-store");

    res.send(image);

  } catch (err) {

    console.error("VIEW PRESCRIPTION ERROR:", err.message);

    res.status(500).json({
      error: "Unable to open this prescription image",
    });

  }

});

// ─────────────────────────────────────────────
// 5. GET STORED EXTRACTION
// ─────────────────────────────────────────────

router.get(
  "/extraction/:id",
  auth,
  async (req, res) => {

    try {

      const prescription =
        await Prescription.findOne({

          _id: req.params.id,

          userId: req.userId,

        });

      if (!prescription) {

        return res.status(404).json({
          error: "Prescription not found",
        });

      }

      if (!prescription.extractedData) {

        return res.status(404).json({
          error: "No extraction data found. Run parse first.",
        });

      }

      res.json(prescription.extractedData);

    } catch (err) {

      res.status(500).json({
        error: err.message,
      });

    }

  }
);

// ─────────────────────────────────────────────
// 6. EDIT PRESCRIPTION
// ─────────────────────────────────────────────

router.put("/:id", auth, async (req, res) => {

  try {

    const { name } = req.body;

    if (!name) {

      return res.status(400).json({
        error: "Name required",
      });

    }

    const updated =
      await Prescription.findOneAndUpdate(

        {
          _id: req.params.id,

          userId: req.userId,
        },

        {
          name,
        },

        {
          new: true,
        }
      );

    if (!updated) {

      return res.status(404).json({
        error: "Prescription not found",
      });

    }

    res.json(updated);

  } catch (err) {

    res.status(500).json({
      error: err.message,
    });

  }

});

// ─────────────────────────────────────────────
// 7. DELETE PRESCRIPTION
// ─────────────────────────────────────────────

router.delete("/:id", auth, async (req, res) => {

  try {

    const prescription =
      await Prescription.findOne({

        _id: req.params.id,

        userId: req.userId,

      });

    if (!prescription) {

      return res.status(404).json({
        error: "Prescription not found",
      });

    }

    // DELETE THE STORED (ENCRYPTED) IMAGE
    deletePrescriptionFiles(prescription);

    await Prescription.findByIdAndDelete(
      req.params.id
    );

    res.json({
      success: true,
      message:
        "Prescription deleted successfully",
    });

  } catch (err) {

    res.status(500).json({
      error: err.message,
    });

  }

});

module.exports = router;
