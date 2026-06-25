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

module.exports = {
  encrypt,
  decrypt,
};