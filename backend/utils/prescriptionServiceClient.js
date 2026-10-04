const fs = require("fs");
const path = require("path");

const { prepareImage, postImage } = require("./aiServiceHttp");

const PRESCRIPTION_SERVICE_URL =
  process.env.PRESCRIPTION_SERVICE_URL || "http://127.0.0.1:8000";

// Handwriting needs a bit more detail than a printed CBC report.
const MAX_IMAGE_SIDE =
  Number(process.env.PRESCRIPTION_MAX_IMAGE_SIDE) || 1280;

/**
 * Send prescription image to the Python FastAPI extraction service.
 * `image` is the decrypted image Buffer (or, for old callers, a file path).
 */
const extractPrescription = async (image) => {
  const isBuffer = Buffer.isBuffer(image);

  if (!isBuffer && !fs.existsSync(image)) {
    throw new Error(`Prescription image not found: ${image}`);
  }

  const imageBuffer = await prepareImage(image, MAX_IMAGE_SIDE);

  const fileName = isBuffer
    ? "prescription.jpg"
    : path.basename(image, path.extname(image)) + ".jpg";

  console.log(
    `Prescription: sent to AI service (${Math.round(imageBuffer.length / 1024)} KB), this can take a few minutes on a CPU...`
  );

  return postImage(
    `${PRESCRIPTION_SERVICE_URL}/extract`,
    imageBuffer,
    fileName,
    "Prescription"
  );
};

module.exports = { extractPrescription };
