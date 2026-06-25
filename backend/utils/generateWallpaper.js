const QRCode = require("qrcode");
const sharp = require("sharp");
const path = require("path");

async function generateWallpaper(profile) {

  const qrData = JSON.stringify({
    name: profile.name || "",
    age: profile.age || "",
    bloodGroup: profile.bloodGroup || "",
    allergies: profile.allergies || [],
    emergencyContact: profile.emergencyContact || "",
    conditions: profile.conditions || []
  });

  const qrBuffer = await QRCode.toBuffer(qrData, {
    errorCorrectionLevel: "H",
    width: 700,
    margin: 2
  });

  const wallpaperPath = path.join(
    __dirname,
    "../assets/wallpaper.jpg"
  );

  const image = await sharp(wallpaperPath)
    .composite([
      {
        input: qrBuffer,
        top: 3300,
        left: 1950
      }
    ])
    .png()
    .toBuffer();

  return image;
}

module.exports = generateWallpaper;