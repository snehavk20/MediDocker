const fs = require("fs");
const path = require("path");

const PRESCRIPTION_SERVICE_URL =
  process.env.PRESCRIPTION_SERVICE_URL || "http://localhost:8000";

const SERVICE_API_KEY = process.env.PRESCRIPTION_SERVICE_API_KEY || "";

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const guessMimeType = (filePath) => {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".jfif": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
  };
  return map[ext] || "image/jpeg";
};

/**
 * Send prescription image to the Python FastAPI extraction service.
 */
const extractPrescription = async (imagePath) => {
  if (!fs.existsSync(imagePath)) {
    throw new Error(`Prescription image not found: ${imagePath}`);
  }

  const fileBuffer = fs.readFileSync(imagePath);
  const mimeType = guessMimeType(imagePath);
  const fileName = path.basename(imagePath);

  let lastError;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const blob = new Blob([fileBuffer], { type: mimeType });
      const formData = new FormData();
      formData.append("file", blob, fileName);

      const headers = {};
      if (SERVICE_API_KEY) {
        headers["X-API-Key"] = SERVICE_API_KEY;
      }

      const response = await fetch(`${PRESCRIPTION_SERVICE_URL}/extract`, {
        method: "POST",
        headers,
        body: formData,
      });

      if (!response.ok) {
        const detail = await response.text();
        throw new Error(
          `Prescription service error (${response.status}): ${detail}`
        );
      }

      return await response.json();
    } catch (err) {
      lastError = err;
      console.error(
        `Prescription service attempt ${attempt}/${MAX_RETRIES} failed:`,
        err.message
      );

      if (attempt < MAX_RETRIES) {
        await sleep(RETRY_DELAY_MS);
      }
    }
  }

  throw lastError;
};

module.exports = { extractPrescription };
