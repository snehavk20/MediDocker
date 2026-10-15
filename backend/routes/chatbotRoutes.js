const express = require("express");

const authMiddleware = require("../middleware/authMiddleware");
const User = require("../models/User");
const ReportAnalysis = require("../models/ReportAnalysis");
const Prescription = require("../models/PrescriptionModel");
const { handleChat } = require("../utils/chatAssistant");

const router = express.Router();

// The user's own records, read fresh for every message.
const loadRecords = (userId) => async () => {
  const [profile, analyses, prescriptions] = await Promise.all([
    User.findById(userId)
      .select("age gender allergies conditions pregnant emergencyContact")
      .lean(),
    ReportAnalysis.find({ userId })
      .select("reportDate createdAt parameters prediction.currentReport.headline")
      .sort({ reportDate: -1, createdAt: -1 })
      .limit(3)
      .lean(),
    Prescription.find({ userId })
      .select("createdAt extractedData.medicines.name")
      .sort({ createdAt: -1 })
      .limit(3)
      .lean(),
  ]);
  return { profile: profile || {}, analyses, prescriptions };
};

// POST /api/chatbot/ask   { message, history: [{ role, text, kind }] }
// Returns one of:
//   { type: "emergency" | "selfharm", title, steps, contact }
//   { type: "question", question, options }
//   { type: "answer", specialist, urgency, why, recordNote, tellDoctor, homeCare }
//   { type: "info", reply }
router.post("/ask", authMiddleware, async (req, res) => {
  const { message, history } = req.body || {};

  if (!message || !String(message).trim()) {
    return res.status(400).json({ type: "info", reply: "Please type your symptoms." });
  }

  try {
    const result = await handleChat(
      { message, history },
      { loadRecords: loadRecords(req.user.userId) }
    );
    res.json(result);
  } catch (error) {
    console.log("CHATBOT ERROR:", error?.message || error);
    res.json({
      type: "info",
      reply:
        "The assistant is not available right now. If this is urgent, call 108 or visit the nearest hospital.",
    });
  }
});

module.exports = router;
