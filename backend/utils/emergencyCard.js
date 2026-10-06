// ─── EMERGENCY CARD (signed QR data) ─────────────────────────────────────────
// Packs the user's emergency info into a short token and signs it with an
// Ed25519 private key (built into Node's crypto, nothing to install).
//
// The QR on the wallpaper holds:  <EMERGENCY_PAGE_URL>#<token>
//   token = base64url( [version byte] + [64-byte signature] + [payload] )
//   payload = fields joined by "|" (lists joined by ","), in FIELDS order.
//   A plain joined string keeps the QR much smaller than JSON.
//
// The scan page (emergency-page/emergency.html) has the matching PUBLIC key,
// so it can check the signature on the phone, even offline. If anyone edits
// the data, the check fails and the page shows "Fake card".
// The data sits after "#", so it is never sent to GitHub's server.

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const VERSION = 1;
const KEY_FILE = path.join(__dirname, "../keys/emergency-signing-key.pem");

const PAGE_URL =
  process.env.EMERGENCY_PAGE_URL ||
  "https://vedika-9299.github.io/html/emergency.html";

let privateKey = null;

function getPrivateKey() {
  if (privateKey) return privateKey;

  let pem = null;
  if (process.env.EMERGENCY_SIGNING_KEY) {
    pem = process.env.EMERGENCY_SIGNING_KEY.replace(/\\n/g, "\n");
  } else if (fs.existsSync(KEY_FILE)) {
    pem = fs.readFileSync(KEY_FILE, "utf8");
  }

  if (!pem) {
    throw new Error(
      "Emergency card key missing: put emergency-signing-key.pem in backend/keys/"
    );
  }

  privateKey = crypto.createPrivateKey(pem);
  return privateKey;
}

// Public key as base64 (32 raw bytes) - must match PUBLIC_KEY in the scan page.
function publicKeyBase64() {
  return crypto
    .createPublicKey(getPrivateKey())
    .export({ type: "spki", format: "der" })
    .subarray(-32)
    .toString("base64");
}

// Field order of the payload. The scan page reads them in the same order.
const FIELDS = ["n", "a", "g", "b", "h", "w", "m", "al", "c", "ec", "t"];

// "|" and "," are separators, so they are removed from the values.
const text = (v, max = 60) =>
  String(v ?? "").replace(/[|,]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

const list = (v) =>
  (Array.isArray(v) ? v : String(v || "").split(","))
    .map((s) => text(s, 40))
    .filter(Boolean)
    .slice(0, 10);

// Only the info the user gives at signup / in Settings.
function buildCard(profile = {}) {
  return {
    n: text(profile.name),
    a: text(profile.age, 3),
    g: text(profile.gender, 12),
    b: text(profile.bloodGroup, 5),
    h: text(profile.height, 5),
    w: text(profile.weight, 5),
    m: text(profile.bmi, 5),
    al: list(profile.allergies),
    c: list(profile.conditions),
    ec: text(profile.emergencyContact, 20),
    t: Math.floor(Date.now() / 1000).toString(36), // when the card was made
  };
}

const toPayload = (card) =>
  FIELDS.map((k) => (Array.isArray(card[k]) ? card[k].join(",") : card[k] ?? "")).join("|");

function fromPayload(str) {
  const parts = str.split("|");
  const card = {};
  FIELDS.forEach((k, i) => {
    const v = parts[i] || "";
    card[k] = k === "al" || k === "c" ? v.split(",").filter(Boolean) : v;
  });
  return card;
}

function signCard(card) {
  const payload = Buffer.from(toPayload(card), "utf8");
  const signature = crypto.sign(null, payload, getPrivateKey());
  return Buffer.concat([Buffer.from([VERSION]), signature, payload]).toString("base64url");
}

// Used by the test script - same check the scan page does.
function verifyToken(token) {
  try {
    const bytes = Buffer.from(token, "base64url");
    if (bytes[0] !== VERSION || bytes.length < 66) return { valid: false };
    const signature = bytes.subarray(1, 65);
    const payload = bytes.subarray(65);
    const valid = crypto.verify(
      null,
      payload,
      crypto.createPublicKey(getPrivateKey()),
      signature
    );
    return { valid, card: fromPayload(payload.toString("utf8")) };
  } catch {
    return { valid: false };
  }
}

function buildEmergencyLink(profile, baseUrl = PAGE_URL) {
  return `${baseUrl}#${signCard(buildCard(profile))}`;
}

module.exports = {
  PAGE_URL,
  buildCard,
  signCard,
  verifyToken,
  buildEmergencyLink,
  publicKeyBase64,
};
