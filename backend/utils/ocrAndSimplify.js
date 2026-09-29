const { extractPrescription } = require("./prescriptionServiceClient");

/**
 * Read a prescription image with the Python service:
 * Qwen reads it, RxNorm verifies every medicine, and each medicine comes back
 * with name, genericName, dosage, purpose, warning and confidence.
 */
const simplifyPrescription = async (imagePath) => {
  const result = await extractPrescription(imagePath);

  return {
    success: result.success,
    confidence: result.confidence,
    medicines: result.medicines || [],
    ocrText: result.ocrText || "",
    ocrConfidence: result.ocrConfidence || 0,
    error: result.error || null,
  };
};

module.exports = simplifyPrescription;
