const express = require("express");
const router = express.Router();

const multer = require("multer");
const fs = require("fs");
const jwt = require("jsonwebtoken");

const Report = require("../models/Report");

const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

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

      const saved = await Report.create({
        userId: req.userId,

        filePath: req.file.path.replace(/\\/g, "/"),

        fileName:
          req.body.name || req.file.originalname,

        mimeType: req.file.mimetype,
      });

      res.json(saved);
    } catch (err) {
      res.status(500).json({
        error: err.message,
      });
    }
  }
);

/* ─────────────────────────────────────────────
   ANALYZE REPORT
──────────────────────────────────────────── */
router.post("/analyze", auth, async (req, res) => {
  try {
    const { filePath, mimeType } = req.body;

    const imageData = fs.readFileSync(filePath);

    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash",
    });

    const prompt = `
Return ONLY JSON:

{
  "summary": "",
  "riskLevel": "Low",
  "possibleConditions": [],
  "alerts": [],
  "parameters": []
}
`;

    const result = await model.generateContent([
      prompt,

      {
        inlineData: {
          mimeType,

          data: imageData.toString("base64"),
        },
      },
    ]);

    let text = result.response.text();

    text = text
      .replace(/```json/g, "")
      .replace(/```/g, "")
      .trim();

    const parsed = JSON.parse(text);

    res.json({
      analysis: parsed,
    });
  } catch (err) {
    console.log(err);

    res.status(500).json({
      error: err.message,
    });
  }
});

module.exports = router;