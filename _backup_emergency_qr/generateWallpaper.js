const QRCode = require("qrcode");
const sharp = require("sharp");
const path = require("path");

async function generateWallpaper(profile) {
  const params = new URLSearchParams({
    name: profile.name || "",
    age: profile.age || "",
    gender: profile.gender || "",
    blood: profile.bloodGroup || "",
    height: profile.height || "",
    weight: profile.weight || "",
    bmi: profile.bmi || "",
    contact: profile.emergencyContact || "",
    allergies: (profile.allergies || []).join(","),
    conditions: (profile.conditions || []).join(","),
  });

  const qrData = `https://vedika-9299.github.io/html/emergency.html?${params.toString()}`;

  const qrBuffer = await QRCode.toBuffer(qrData, {
    errorCorrectionLevel: "L", // L gives more data capacity
    width: 700,
    margin: 2
  });

  const wallpaperPath = path.join(__dirname, "../assets/wallpaper.jpg");

  const image = await sharp(wallpaperPath)
    .composite([{ input: qrBuffer, top: 3300, left: 1950 }])
    .png()
    .toBuffer();

  return image;
}

module.exports = generateWallpaper;