// Quick check for the Emergency QR (run from the backend folder):
//
//   node scripts/emergencyCardTest.js                 -> uses a sample profile
//   node scripts/emergencyCardTest.js you@email.com   -> uses your real profile from MongoDB
//
// It checks the signing key, makes a card, verifies it, and prints links you
// can open in the browser (genuine card + an edited "fake" card).

require("dotenv").config();
const fs = require("fs");
const path = require("path");
const {
  buildCard,
  signCard,
  verifyToken,
  publicKeyBase64,
  PAGE_URL,
} = require("../utils/emergencyCard");

const LOCAL_URL = "http://localhost:5000/html/emergency.html";

const SAMPLE = {
  name: "Sample Patient",
  age: 21,
  gender: "Female",
  bloodGroup: "B+",
  height: 165,
  weight: 62,
  bmi: 22.8,
  allergies: ["Penicillin", "Peanuts"],
  conditions: ["Asthma"],
  emergencyContact: "+91 98765 43210",
};

async function loadProfile(email) {
  if (!email) return SAMPLE;
  const mongoose = require("mongoose");
  const User = require("../models/User");
  await mongoose.connect(process.env.MONGO_URI);
  const user = await User.findOne({ email }).lean();
  await mongoose.disconnect();
  if (!user) throw new Error(`No user with email ${email}`);
  return user;
}

(async () => {
  // 1. key + page match
  const pub = publicKeyBase64();
  const page = fs.readFileSync(path.join(__dirname, "../../emergency-page/emergency.html"), "utf8");
  const pageKey = (page.match(/PUBLIC_KEY = "([^"]+)"/) || [])[1];
  console.log(pageKey === pub ? "✔ Signing key matches the scan page" : "✘ KEY MISMATCH: scan page has a different PUBLIC_KEY");

  // 2. sign + verify
  const profile = await loadProfile(process.argv[2]);
  const token = signCard(buildCard(profile));
  const check = verifyToken(token);
  console.log(check.valid ? "✔ Card signed and verified" : "✘ Card failed verification");
  console.log("  Card data:", check.card);

  // 3. tampered copy must fail
  const payloadStart = Math.ceil((65 * 4) / 3) + 2;
  const i = Math.min(token.length - 2, payloadStart + 5);
  const fake = token.slice(0, i) + (token[i] === "A" ? "B" : "A") + token.slice(i + 1);
  console.log(!verifyToken(fake).valid ? "✔ Edited card is rejected" : "✘ Edited card was accepted");

  console.log("\nOpen on this laptop (backend must be running):");
  console.log("  Genuine :", `${LOCAL_URL}#${token}`);
  console.log("  Fake    :", `${LOCAL_URL}#${fake}`);
  console.log("\nLink inside the wallpaper QR:");
  console.log("  ", `${PAGE_URL}#${token}`);
})().catch((err) => {
  console.error("✘", err.message);
  process.exit(1);
});
