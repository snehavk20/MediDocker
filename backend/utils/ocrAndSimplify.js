const fs = require("fs");
const { GoogleGenerativeAI } = require("@google/generative-ai");

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

const simplifyPrescription = async (imagePath) => {

    const imageBase64 = fs.readFileSync(imagePath, {
        encoding: "base64",
    });

    const model = genAI.getGenerativeModel({
        model: "gemini-2.5-flash",
    });

    const imagePart = {
        inlineData: {
            data: imageBase64,
            mimeType: "image/jpeg",
        },
    };

    const prompt = `
You are a medical prescription reader.

TASK:
Extract prescription details from the image.

RULES:
- Ignore headers, hospital info, emails, websites
- Extract ONLY real medicine data
- If unclear, write "Unknown"
- DO NOT hallucinate data
- Output ONLY valid JSON array

FORMAT:
[
  {
    "Medicine": "",
    "Dosage": "",
    "Category": ""
  }
]

Fields:
- Medicine: name of drug
- Dosage: quantity or strength
- Category: medical purpose (e.g. Allergy, Fever, etc.)
`;

    try {

    const result =
        await model.generateContent([
            prompt,
            imagePart,
        ]);

    const text =
        result.response.text();

    return {
        simplified: text,
    };

} catch (err) {

    console.error(
        "GEMINI OCR ERROR:",
        err
    );

    throw err;
}

    const text = result.response.text();

    return {
        simplified: text,
    };
};

module.exports = simplifyPrescription;