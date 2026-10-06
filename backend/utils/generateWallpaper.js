const QRCode = require("qrcode");
const sharp = require("sharp");
const path = require("path");
const { buildEmergencyLink } = require("./emergencyCard");

// Wallpaper with only the emergency QR in the bottom-right corner (same
// size and place as before). The QR now holds a signed link - see
// utils/emergencyCard.js.
async function generateWallpaper(profile) {
  const qrData = buildEmergencyLink(profile);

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
