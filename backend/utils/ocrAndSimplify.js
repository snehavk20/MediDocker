const { extractPrescription } = require("./prescriptionServiceClient");

/**
 * Extract structured medicine data from a prescription image
 * using the Qwen vision extraction service.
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
    // Keep the legacy wrapper only for API consumers that still use it.
    simplified: JSON.stringify(
      (result.medicines || []).map((m) => ({
        Name: m.name,
        Dosage: m.dosage,
        Purpose: m.purpose,
      }))
    ),
  };
};

module.exports = simplifyPrescription;
