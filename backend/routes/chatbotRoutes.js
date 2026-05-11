const express = require("express");
const router = express.Router();

const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

router.post("/ask", async (req, res) => {

    try {

        const { message } = req.body;

        const model = genAI.getGenerativeModel({
            model: "gemini-2.5-flash",
        });

        const prompt = `
You are an intelligent medical assistant.

The user will describe symptoms.

Your job:
1. Suggest the MOST RELEVANT medical specialist.
2. Explain WHY briefly.
3. Mention if situation may be urgent.
4. Keep response conversational.
5. DO NOT diagnose diseases confidently.
6. DO NOT prescribe medicines.
7. Keep answer under 50 words.

Examples:

Shoulder pain → Orthopedic specialist
Skin rash → Dermatologist
Eye blur → Ophthalmologist
Chest pain → Cardiologist
Anxiety/stress → Psychiatrist
Stomach pain → Gastroenterologist

User symptoms:
${message}
`;

        const result = await model.generateContent(prompt);

        const reply = result.response.text();

        res.json({
            reply,
        });

    } catch (error) {

        console.log(error);

        res.status(500).json({
            message: "Chatbot error",
        });
    }
});

module.exports = router;