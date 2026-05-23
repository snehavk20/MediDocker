const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const sendEmail = require("../utils/sendEmail");
const authMiddleware = require("../middleware/authMiddleware");
const router = express.Router();


// router.get("/profile", authMiddleware, async (req, res) => {

//   try {

//     const user = await User.findById(req.user.userId)
//       .select("-password");

//     res.json(user);

//   } catch (err) {

//     res.status(500).json({
//       message: "Server error",
//     });

//   }
// });


// router.put("/profile", authMiddleware, async (req, res) => {

//   try {

//     const updatedUser = await User.findByIdAndUpdate(
//       req.user.userId,
//       req.body,
//       { new: true }
//     ).select("-password");

//     res.json(updatedUser);

//   } catch (err) {

//     res.status(500).json({
//       message: "Server error",
//     });

//   }
// });







router.post("/signup", async (req, res) => {
  const { name, email, password, confirmPassword } = req.body;

  if (!name || !email || !password || !confirmPassword)
    return res.status(400).json({ message: "All fields required" });

  if (password !== confirmPassword)
    return res.status(400).json({ message: "Passwords do not match" });

  const userExists = await User.findOne({ email });
  if (userExists)
    return res.status(400).json({ message: "User already exists" });

  const hashedPassword = await bcrypt.hash(password, 10);

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000);

  const user = new User({
    name,
    email,
    password: hashedPassword,
    otp,
    otpExpires
  });

  await user.save();
  await sendEmail(email, otp);

  res.json({ message: "OTP sent to email" });
});






router.post("/verify-otp", async (req, res) => {
  const { email, otp } = req.body;

  const user = await User.findOne({ email });

  if (!user || user.otp !== otp || user.otpExpires < Date.now())
    return res.status(400).json({ message: "Invalid or expired OTP" });

  user.isVerified = true;
  user.otp = undefined;
  user.otpExpires = undefined;

  await user.save();

  res.json({ message: "Account verified successfully" });
});






router.post("/login", async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email });
  if (!user)
    return res.status(400).json({ message: "Invalid credentials" });

  if (!user.isVerified)
    return res.status(400).json({ message: "Verify email first" });

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch)
    return res.status(400).json({ message: "Invalid credentials" });

  const token = jwt.sign(
    { userId: user._id },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );

  res.json({ status: 'success', token });
});

module.exports = router;
