// One-time migration: encrypt prescription images uploaded before encryption.
//
//   cd backend
//   node scripts/encryptExistingPrescriptions.js --dry-run   # preview only
//   node scripts/encryptExistingPrescriptions.js             # encrypt
//
// For each prescription that still points to a plain image file it:
//   1. encrypts the file with AES-256-GCM (same scheme as reports),
//   2. decrypts it again and checks it matches the original byte-for-byte,
//   3. saves the key/iv/authTag on the prescription,
//   4. only then deletes the plain file.
// Safe to run more than once: already-encrypted prescriptions are skipped.

const path = require("path");

// Paths stored in the database are relative to the backend folder
process.chdir(path.join(__dirname, ".."));
require("dotenv").config();

const fs = require("fs");
const mongoose = require("mongoose");

const Prescription = require("../models/PrescriptionModel");
const {
  saveEncryptedImage,
  readPrescriptionImage,
  mimeFromPath,
} = require("../utils/prescriptionFile");

const DRY_RUN = process.argv.includes("--dry-run");

async function main() {
  await mongoose.connect(process.env.MONGO_URI);

  const pending = await Prescription.find({
    imageUrl: { $nin: [null, ""] },
    $or: [{ encryptedPath: { $exists: false } }, { encryptedPath: "" }],
  });

  console.log(`${pending.length} prescription(s) still stored as plain images${DRY_RUN ? " (dry run)" : ""}`);

  let done = 0;
  let missing = 0;
  let failed = 0;

  for (const p of pending) {
    const label = `${p._id} "${p.name}" (${p.imageUrl})`;

    if (!fs.existsSync(p.imageUrl)) {
      console.log(`  ! file not found, skipped: ${label}`);
      missing++;
      continue;
    }

    if (DRY_RUN) {
      console.log(`  would encrypt: ${label}`);
      continue;
    }

    let saved = null;
    try {
      const original = fs.readFileSync(p.imageUrl);
      saved = saveEncryptedImage(original, mimeFromPath(p.imageUrl));

      // Verify before touching the original
      const check = readPrescriptionImage(saved);
      if (!check.equals(original)) throw new Error("decrypted copy does not match");

      await Prescription.updateOne(
        { _id: p._id },
        { $set: { ...saved, imageUrl: "" } }
      );

      fs.unlinkSync(p.imageUrl);
      console.log(`  encrypted: ${label} -> ${saved.encryptedPath}`);
      done++;
    } catch (err) {
      // Leave the original untouched; remove the half-written encrypted copy
      if (saved?.encryptedPath && fs.existsSync(saved.encryptedPath)) fs.unlinkSync(saved.encryptedPath);
      console.log(`  ! failed, original kept: ${label}: ${err.message}`);
      failed++;
    }
  }

  console.log(`Done. Encrypted: ${done}, file missing: ${missing}, failed: ${failed}`);
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
