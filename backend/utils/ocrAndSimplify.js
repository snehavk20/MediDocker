const { extractPrescription } = require("./prescriptionServiceClient");

/**
 * Extract structured medicine data from a prescription image
 * using the Python AI microservice (PaddleOCR + NER pipeline).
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
    // Legacy field for backward compatibility
    simplified: JSON.stringify(
      (result.medicines || []).map((m) => ({
        Medicine: m.medicine,
        Dosage: m.dosage,
        Category: m.purpose,
        GenericName: m.genericName,
        Frequency: m.frequency,
      }))
    ),
  };
};

module.exports = simplifyPrescription;
