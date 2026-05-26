const express = require("express");

const router = express.Router();

const {
  GoogleGenerativeAI,
} = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(
  process.env.GEMINI_API_KEY
);

router.post("/ask", async (req, res) => {
  try {
    const { message } = req.body;

    if (!message) {
      return res.status(400).json({
        reply: "No message provided",
      });
    }

    const model =
      genAI.getGenerativeModel({
        model: "gemini-1.5-flash",
      });

    const prompt = `
You are a professional AI medical assistant.

The user describes symptoms.

Your task:
1. Suggest the BEST doctor specialist.
2. Explain briefly why.
3. Mention if urgent.
4. Keep response short.
5. Never prescribe medicine.
6. Never confirm diseases.

Examples:
Chest pain → Cardiologist
Skin rash → Dermatologist
Eye blur → Ophthalmologist
Stress/anxiety → Psychiatrist
Stomach pain → Gastroenterologist

User symptoms:
${message}
`;

    const result =
      await model.generateContent(
        prompt
      );

    const response =
      await result.response;

    const text = response.text();

    res.json({
      reply:
        text ||
        "Unable to analyze symptoms.",
    });
  } catch (error) {
    console.log(
      "CHATBOT ERROR:",
      error
    );

    res.status(500).json({
      reply:
        "Unable to analyze symptoms currently.",
    });
  }
});

module.exports = router;