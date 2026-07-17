const express = require("express");
const router = express.Router();

const multer = require("multer");
const fs = require("fs");
const crypto = require("crypto");
const { extractCBC } = require("../utils/cbcServiceClient");

const {
  encrypt,
  decrypt,
} = require("../utils/encryption");
const jwt = require("jsonwebtoken");

const Report = require("../models/Report");

// ─── AUTH ─────────────────────────────────────────────
const auth = (req, res, next) => {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "No token",
    });
  }

  try {
    const payload = jwt.verify(
      header.split(" ")[1],
      process.env.JWT_SECRET
    );

    req.userId = payload.userId;

    next();
  } catch {
    return res.status(401).json({
      error: "Invalid token",
    });
  }
};

// ─── MULTER ─────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads1/");
  },

  filename: (req, file, cb) => {
    cb(
      null,
      Date.now() + "-" + file.originalname
    );
  },
});

const upload = multer({ storage });

/* ─────────────────────────────────────────────
   GET ALL REPORTS
──────────────────────────────────────────── */
router.get("/", auth, async (req, res) => {
  try {
    const reports = await Report.find({
      userId: req.userId,
    }).sort({
      createdAt: -1,
    });

    res.json(reports);
  } catch (err) {
    res.status(500).json({
      error: err.message,
    });
  }
});

/* ─────────────────────────────────────────────
   UPLOAD REPORT
──────────────────────────────────────────── */
router.post(
  "/upload",
  auth,
  upload.single("file"),
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          message: "No file selected",
        });
      }

      const fileBuffer = fs.readFileSync(
        req.file.path
      );

      const result = encrypt(fileBuffer);

      const encryptedPath =
        req.file.path + ".enc";

      fs.writeFileSync(
        encryptedPath,
        result.encrypted
      );

      // delete original image
      fs.unlinkSync(req.file.path);

      const saved = await Report.create({
        userId: req.userId,

        encryptedPath:
          encryptedPath.replace(/\\/g, "/"),

        fileName:
          req.body.name ||
          req.file.originalname,

        mimeType:
          req.file.mimetype,

        encryptedKey:
          result.key.toString("hex"),

        iv:
          result.iv.toString("hex"),

        authTag:
          result.authTag.toString("hex"),
      });

      res.json(saved);
    } catch (err) {
      console.log(err);

      res.status(500).json({
        error: err.message,
      });
    }
  }
);
/*_____________________________________________
   ANALYZE REPORT
──────────────────────────────────────────── */
router.post("/analyze", auth, async (req, res) => {
  try {

    const { reportId } = req.body;

    const report = await Report.findById(reportId);

    if (!report) {
      return res.status(404).json({
        error: "Report not found",
      });
    }

    const encryptedData = fs.readFileSync(
      report.encryptedPath
    );

    const imageData = decrypt(
      encryptedData,
      Buffer.from(report.encryptedKey, "hex"),
      Buffer.from(report.iv, "hex"),
      Buffer.from(report.authTag, "hex")
    );

    // Create temporary image
    const tempPath =
      `uploads1/temp-${Date.now()}.png`;

    fs.writeFileSync(
      tempPath,
      imageData
    );

    const result =
      await extractCBC(tempPath);

    fs.unlinkSync(tempPath);

    res.json(result);

  } catch (err) {

    console.log(err);

    res.status(500).json({
      error: err.message,
    });

  }
});

/* ─────────────────────────────────────────────
   ANALYZE REPORT
──────────────────────────────────────────── */

router.get(
  "/view/:id",
  auth,
  async (req, res) => {

    try {

      const report =
        await Report.findById(
          req.params.id
        );

      if (!report) {

        return res.status(404).json({
          error: "Report not found",
        });

      }

      const encryptedData =
        fs.readFileSync(
          report.encryptedPath
        );

      const imageData =
        decrypt(
          encryptedData,

          Buffer.from(
            report.encryptedKey,
            "hex"
          ),

          Buffer.from(
            report.iv,
            "hex"
          ),

          Buffer.from(
            report.authTag,
            "hex"
          )
        );

      res.set(
        "Content-Type",
        report.mimeType
      );

      res.send(imageData);

    } catch (err) {

      console.log(err);

      res.status(500).json({
        error: err.message,
      });

    }

  }
);
module.exports = router;