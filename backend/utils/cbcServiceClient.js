const fs = require("fs");
const path = require("path");

const { prepareImage, postImage } = require("./aiServiceHttp");

const CBC_SERVICE_URL = "http://127.0.0.1:8000";

const SERVICE_API_KEY =
  process.env.PRESCRIPTION_SERVICE_API_KEY || "";

// OCR needs detail; Python shrinks further (1024 px) before the vision model.
const MAX_IMAGE_SIDE = Number(process.env.CBC_MAX_IMAGE_SIDE) || 2000;

const extractCBC = async (imagePath) => {

  if (!fs.existsSync(imagePath)) {
    throw new Error(
      `CBC image not found: ${imagePath}`
    );
  }

  const imageBuffer = await prepareImage(imagePath, MAX_IMAGE_SIDE);

  const fileName =
    path.basename(imagePath, path.extname(imagePath)) + ".jpg";

  return postImage(
    `${CBC_SERVICE_URL}/cbc/extract`,
    imageBuffer,
    fileName,
    "CBC"
  );
};

/* ─────────────────────────────────────────────
   BLOOD DISEASE PREDICTION (rules + ML)
──────────────────────────────────────────── */
const predictBloodDiseases = async (
  parameters,
  { age, gender } = {}
) => {
  const headers = { "Content-Type": "application/json" };

  if (SERVICE_API_KEY) {
    headers["X-API-Key"] = SERVICE_API_KEY;
  }

  const response = await fetch(
    `${CBC_SERVICE_URL}/blood/predict`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        parameters,
        age: Number.isFinite(Number(age)) && age !== null && age !== "" ? Number(age) : null,
        gender: gender || null,
      }),
    }
  );

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(
      `Blood prediction error (${response.status}): ${detail}`
    );
  }

  return response.json();
};

/* ─────────────────────────────────────────────
   SECTION B: trends & patterns across all reports
──────────────────────────────────────────── */
const analyzeHistory = async (reports, currentReportId, patient) => {
  const headers = { "Content-Type": "application/json" };

  if (SERVICE_API_KEY) {
    headers["X-API-Key"] = SERVICE_API_KEY;
  }

  const response = await fetch(`${CBC_SERVICE_URL}/blood/history`, {
    method: "POST",
    headers,
    body: JSON.stringify({ reports, currentReportId, patient }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`History analysis error (${response.status}): ${detail}`);
  }

  return response.json();
};

module.exports = {
  extractCBC,
  predictBloodDiseases,
  analyzeHistory,
};