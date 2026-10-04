// Encrypted storage for prescription images.
// Same scheme as medical reports: AES-256-GCM with a random key per file,
// and that key is wrapped with MASTER_KEY (utils/encryption.js).
// The plain image is only ever held in memory.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const { encryptForStorage, decryptFromStorage } = require("./encryption");

const UPLOAD_DIR = "uploads";

/**
 * Encrypt an image buffer and write it to uploads/<random>.enc.
 * Returns the fields to store on the Prescription document.
 */
function saveEncryptedImage(buffer, mimeType = "") {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  const result = encryptForStorage(buffer);
  const encryptedPath = path
    .join(UPLOAD_DIR, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.enc`)
    .replace(/\\/g, "/");

  fs.writeFileSync(encryptedPath, result.encrypted);

  return {
    encryptedPath,
    mimeType: mimeType || "image/jpeg",
    encryptedKey: result.encryptedKey,
    iv: result.iv,
    authTag: result.authTag,
  };
}

/**
 * Return the decrypted image of a prescription as a Buffer.
 * Older, not-yet-migrated prescriptions are read from their plain file.
 */
function readPrescriptionImage(prescription) {
  if (prescription.encryptedPath) {
    const encrypted = fs.readFileSync(prescription.encryptedPath);
    return decryptFromStorage(encrypted, prescription);
  }

  if (prescription.imageUrl && fs.existsSync(prescription.imageUrl)) {
    return fs.readFileSync(prescription.imageUrl);
  }

  throw new Error("Prescription image file not found");
}

/** Remove the stored file(s) of a prescription. */
function deletePrescriptionFiles(prescription) {
  for (const file of [prescription.encryptedPath, prescription.imageUrl]) {
    if (file && fs.existsSync(file)) fs.unlinkSync(file);
  }
}

const MIME_BY_EXT = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".jfif": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
};

const mimeFromPath = (file = "") =>
  MIME_BY_EXT[path.extname(file).toLowerCase()] || "image/jpeg";

module.exports = {
  saveEncryptedImage,
  readPrescriptionImage,
  deletePrescriptionFiles,
  mimeFromPath,
};
