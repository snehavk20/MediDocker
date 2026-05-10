const express = require("express");
const router = express.Router();

const multer = require("multer");
const fs = require("fs");

const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);


// ─── STORAGE ─────────────────────────────────────────────
const storage = multer.diskStorage({

    destination: function (req, file, cb) {
        cb(null, "uploads/");
    },

    filename: function (req, file, cb) {
        cb(null, Date.now() + "-" + file.originalname);
    },

});

const upload = multer({ storage });


// ─── ROUTE ───────────────────────────────────────────────
router.post(
    "/analyze",
    upload.single("file"),

    async (req, res) => {

        try {

            if (!req.file) {
                return res.status(400).json({
                    message: "No file uploaded",
                });
            }

            const imagePath = req.file.path;

            // READ IMAGE
            const imageData = fs.readFileSync(imagePath);

            // GEMINI MODEL
            const model = genAI.getGenerativeModel({
                model: "gemini-2.5-flash",
            });

            // PROMPT
            const prompt = `
You are an expert medical blood report analyzer.

Analyze the uploaded CBC blood report carefully.

IMPORTANT RULES:
- Return ONLY raw JSON
- Do NOT use markdown
- Do NOT use \`\`\`json
- Do NOT explain anything
- Do NOT add extra text

Return format:

{
  "summary": "",

  "parameters": [
    {
      "name": "Hemoglobin",
      "patient": 11.2,
      "min": 13,
      "max": 17,
      "unit": "g/dL",
      "status": "low"
    }
  ],

  "alerts": [
    {
      "label": "Low Hemoglobin",
      "tips": [
        "Increase iron rich foods",
        "Drink more water",
        "Consult doctor if symptoms continue"
      ],
      "severity": "high"
    }
  ]
}

GENERAL CBC NORMAL RANGES:

Hemoglobin: 13-17 g/dL
RBC: 4.5-5.9 million/uL
WBC: 4000-11000 /uL
Platelets: 150000-450000 /uL
Hematocrit: 40-50%
MCV: 80-100 fL
MCH: 27-33 pg
MCHC: 32-36 g/dL
Neutrophils: 40-70%
Lymphocytes: 20-40%
Monocytes: 2-8%
Eosinophils: 1-4%
Basophils: 0-1%

If any parameter is missing in report, skip it.

Detect:
- low
- high
- normal

based on normal ranges.
`;

            // GEMINI REQUEST
            const result = await model.generateContent([
                prompt,

                {
                    inlineData: {
                        mimeType: req.file.mimetype,
                        data: imageData.toString("base64"),
                    },
                },
            ]);

            // RESPONSE
            const text = result.response.text();

            console.log("RAW GEMINI RESPONSE:");
            console.log(text);

            // CLEAN RESPONSE
            const cleanText = text
                .replace(/```json/g, "")
                .replace(/```/g, "")
                .trim();

            // PARSE JSON
            const parsedData = JSON.parse(cleanText);

            // DELETE IMAGE AFTER PROCESS
            fs.unlinkSync(imagePath);

            // SEND RESPONSE
            res.json(parsedData);

        } catch (error) {

            console.log(error);

            res.status(500).json({
                message: "Error analyzing report",
                error: error.message,
            });
        }
    }
);

module.exports = router;