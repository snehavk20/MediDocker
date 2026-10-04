const crypto = require("crypto");

const algorithm = "aes-256-gcm";

function encrypt(buffer) {
  const key = crypto.randomBytes(32);

  const iv = crypto.randomBytes(16);

  const cipher = crypto.createCipheriv(
    algorithm,
    key,
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(buffer),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return {
    encrypted,
    key,
    iv,
    authTag,
  };
}

function decrypt(
  encrypted,
  key,
  iv,
  authTag
) {
  const decipher = crypto.createDecipheriv(
    algorithm,
    key,
    iv
  );

  decipher.setAuthTag(authTag);

  return Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]);
}

/* =========================================================
   ENVELOPE ENCRYPTION
   Every file has its own random AES-256 key (above). That file key is
   itself encrypted ("wrapped") with MASTER_KEY from .env before it is
   stored in MongoDB, so the database alone cannot decrypt any file.

   Stored format of encryptedKey:
     v1:<iv hex>:<auth tag hex>:<wrapped key hex>   (wrapped with MASTER_KEY)
     <64 hex chars>                                 (legacy, unwrapped)
========================================================= */

const WRAP_PREFIX = "v1:";
const WRAP_AAD = Buffer.from("medidocker:file-key:v1");

let cachedMasterKey = null;

function getMasterKey() {
  if (cachedMasterKey) return cachedMasterKey;

  const raw = String(process.env.MASTER_KEY || "").trim();

  if (!raw) {
    throw new Error(
      "MASTER_KEY is not set in backend/.env - it is required to encrypt and decrypt files"
    );
  }

  // 64 hex characters = a 256-bit key used as-is; anything else is
  // stretched to 256 bits with HKDF-SHA256.
  cachedMasterKey = /^[0-9a-fA-F]{64}$/.test(raw)
    ? Buffer.from(raw, "hex")
    : Buffer.from(
        crypto.hkdfSync("sha256", raw, "medidocker", "master-key", 32)
      );

  return cachedMasterKey;
}

const isWrappedKey = (stored) =>
  typeof stored === "string" && stored.startsWith(WRAP_PREFIX);

function wrapKey(fileKey) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(algorithm, getMasterKey(), iv);
  cipher.setAAD(WRAP_AAD);

  const wrapped = Buffer.concat([cipher.update(fileKey), cipher.final()]);

  return (
    WRAP_PREFIX +
    [iv, cipher.getAuthTag(), wrapped].map((b) => b.toString("hex")).join(":")
  );
}

function unwrapKey(stored) {
  if (!isWrappedKey(stored)) {
    // Legacy record: the file key was stored directly
    return Buffer.from(String(stored || ""), "hex");
  }

  const [ivHex, tagHex, wrappedHex] = stored.slice(WRAP_PREFIX.length).split(":");

  const decipher = crypto.createDecipheriv(
    algorithm,
    getMasterKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAAD(WRAP_AAD);
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));

  return Buffer.concat([
    decipher.update(Buffer.from(wrappedHex, "hex")),
    decipher.final(),
  ]);
}

/**
 * Encrypt a file for storage.
 * Returns the ciphertext plus the strings to save on the record.
 */
function encryptForStorage(buffer) {
  const result = encrypt(buffer);

  return {
    encrypted: result.encrypted,
    encryptedKey: wrapKey(result.key),
    iv: result.iv.toString("hex"),
    authTag: result.authTag.toString("hex"),
  };
}

/** Decrypt a stored file using the key fields saved on its record. */
function decryptFromStorage(encrypted, record) {
  return decrypt(
    encrypted,
    unwrapKey(record.encryptedKey),
    Buffer.from(record.iv, "hex"),
    Buffer.from(record.authTag, "hex")
  );
}

module.exports = {
  encrypt,
  decrypt,
  encryptForStorage,
  decryptFromStorage,
  wrapKey,
  unwrapKey,
  isWrappedKey,
};