
const express = require("express");
const router = express.Router();

const multer = require("multer");

const path = require("path");

const fs = require("fs");

const simplifyPrescription = require("../utils/ocrAndSimplify");

const { friendlyAiError } = require("../utils/aiServiceHttp");

const Prescription = require("../models/PrescriptionModel");

const buildExtractedData = (result) => ({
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

const storage = multer.diskStorage({

  destination: (req, file, cb) => {

    cb(null, "uploads/");

  },

  filename: (req, file, cb) => {

    cb(
      null,
      Date.now() +
        path.extname(file.originalname)
    );

  },

});

const upload = multer({
  storage,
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

          imageUrl:
            req.file.path.replace(/\\/g, "/"),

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
// 3. SIMPLIFY PRESCRIPTION
// ─────────────────────────────────────────────

router.post(
  "/simplify/:id",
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

      // Already read successfully? Return the saved result instantly.
      // Send { force: true } in the body to re-read the image.
      const saved = prescription.extractedData;

      if (
        !req.body?.force &&
        saved?.success &&
        saved.medicines?.length > 0
      ) {
        const data = saved.toObject ? saved.toObject() : saved;

        return res.json({
          ...data,
          simplified: JSON.stringify(
            data.medicines.map((m) => ({
              Name: m.name,
              Dosage: m.dosage,
              Purpose: m.purpose,
            }))
          ),
          cached: true,
        });
      }

      const result =
        await simplifyPrescription(
          prescription.imageUrl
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

  }
);

// ─────────────────────────────────────────────
// 4. PARSE / EXTRACT PRESCRIPTION (alias for simplify)
// ─────────────────────────────────────────────

router.post(
  "/parse/:id",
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

      // Already read successfully? Return the saved result instantly.
      // Send { force: true } in the body to re-read the image.
      const saved = prescription.extractedData;

      if (
        !req.body?.force &&
        saved?.success &&
        saved.medicines?.length > 0
      ) {
        const data = saved.toObject ? saved.toObject() : saved;

        return res.json({
          ...data,
          simplified: JSON.stringify(
            data.medicines.map((m) => ({
              Name: m.name,
              Dosage: m.dosage,
              Purpose: m.purpose,
            }))
          ),
          cached: true,
        });
      }

      const result =
        await simplifyPrescription(
          prescription.imageUrl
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

      res.json(result);

    } catch (err) {

      console.error("PARSE ERROR:", err);

      res.status(500).json({
        error: friendlyAiError(err),
      });

    }

  }
);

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

    // DELETE IMAGE FROM UPLOADS FOLDER
    if (
      prescription.imageUrl &&
      fs.existsSync(prescription.imageUrl)
    ) {

      fs.unlinkSync(prescription.imageUrl);

    }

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
