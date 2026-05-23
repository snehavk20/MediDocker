const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const simplifyPrescription = require("../utils/ocrAndSimplify");
const Prescription = require("../models/PrescriptionModel");

// ── AUTH (reuse from server OR move to middleware file)
const jwt = require("jsonwebtoken");

const auth = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer "))
    return res.status(401).json({ error: "No token" });

  try {
    const payload = jwt.verify(header.split(" ")[1], "supersecretkey");
    req.userId = payload.userId;
    next();
  } catch {
    res.status(401).json({ error: "Invalid token" });
  }
};

// ── MULTER STORAGE
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, "uploads/"),
  filename: (req, file, cb) =>
    cb(null, Date.now() + path.extname(file.originalname)),
});

const upload = multer({ storage });

// ─────────────────────────────────────────────
// 1. UPLOAD + SAVE TO MONGO
// ─────────────────────────────────────────────
router.post("/upload", auth, upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    const { name } = req.body;

    if (!name) {
      return res.status(400).json({ error: "Name required" });
    }

    const newPrescription = await Prescription.create({
      userId: req.userId,
      name,
      imageUrl: req.file.path.replace(/\\/g, "/"),
    });

    res.json(newPrescription);
  } catch (err) {
    console.log("UPLOAD ERROR:", err);
    res.status(500).json({ error: err.message });
  }
});

// ─────────────────────────────────────────────
// 2. GET USER PRESCRIPTIONS
// ─────────────────────────────────────────────
router.get("/", auth, async (req, res) => {
  const data = await Prescription.find({ userId: req.userId }).sort({
    createdAt: -1,
  });

  res.json(data);
});

// ─────────────────────────────────────────────
// 3. SIMPLIFY SAVED PRESCRIPTION
// ─────────────────────────────────────────────
router.post("/simplify/:id", auth, async (req, res) => {
  try {
    const prescription = await Prescription.findOne({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!prescription) {
      return res.status(404).json({ error: "Not found" });
    }

    const result = await simplifyPrescription(prescription.imageUrl);

    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;