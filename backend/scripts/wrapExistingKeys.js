// One-time migration: protect the file keys already stored in MongoDB.
//
//   cd backend
//   node scripts/wrapExistingKeys.js --dry-run   # preview only
//   node scripts/wrapExistingKeys.js             # wrap the keys
//
// Older reports/prescriptions store each file's AES key directly in the
// database. This wraps every such key with MASTER_KEY (backend/.env).
// The encrypted files themselves are not touched. For each record it first
// checks that the file decrypts with the old key AND with the new wrapped
// key before saving, so nothing becomes unreadable. Safe to run again.
//
// Keep MASTER_KEY safe: without it no file can be decrypted any more.

const path = require("path");

process.chdir(path.join(__dirname, ".."));
require("dotenv").config();

const fs = require("fs");
const mongoose = require("mongoose");

const Report = require("../models/Report");
const Prescription = require("../models/PrescriptionModel");
const {
  wrapKey,
  unwrapKey,
  isWrappedKey,
  decryptFromStorage,
} = require("../utils/encryption");

const DRY_RUN = process.argv.includes("--dry-run");

async function migrate(Model, label) {
  const docs = await Model.find({
    encryptedPath: { $nin: [null, ""] },
    encryptedKey: { $nin: [null, ""] },
  });

  const pending = docs.filter((d) => !isWrappedKey(d.encryptedKey));
  console.log(`${label}: ${pending.length} of ${docs.length} encrypted record(s) still have an unprotected key`);

  let done = 0;
  let failed = 0;

  for (const doc of pending) {
    const name = `${label} ${doc._id} (${doc.fileName || doc.name || ""})`;

    try {
      if (!fs.existsSync(doc.encryptedPath)) throw new Error("encrypted file not found");

      const encrypted = fs.readFileSync(doc.encryptedPath);
      const plain = decryptFromStorage(encrypted, doc); // old (unwrapped) key

      const wrapped = wrapKey(unwrapKey(doc.encryptedKey));
      const check = decryptFromStorage(encrypted, { ...doc.toObject(), encryptedKey: wrapped });
      if (!check.equals(plain)) throw new Error("verification failed");

      if (DRY_RUN) {
        console.log(`  would protect key: ${name}`);
        continue;
      }

      await Model.updateOne({ _id: doc._id }, { $set: { encryptedKey: wrapped } });
      console.log(`  protected: ${name}`);
      done++;
    } catch (err) {
      console.log(`  ! skipped ${name}: ${err.message}`);
      failed++;
    }
  }

  return { done, failed };
}

async function main() {
  await mongoose.connect(process.env.MONGO_URI);

  const r = await migrate(Report, "Report");
  const p = await migrate(Prescription, "Prescription");

  console.log(
    `Done${DRY_RUN ? " (dry run - nothing changed)" : ""}. Protected: ${r.done + p.done}, skipped: ${r.failed + p.failed}`
  );
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err.message || err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
