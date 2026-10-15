const bcrypt = require("bcrypt");
require("dotenv").config();


const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const User = require("./models/User");
const jwt = require('jsonwebtoken');

const emergencyWallpaperRoutes =
require("./routes/emergencyWallpaperRoutes");


const prescriptionRoutes = require("./routes/prescriptionRoutes");
const reportAnalysisRoutes = require("./routes/reportAnalysisRoutes");
const chatbotRoutes = require("./routes/chatbotRoutes");
const authRoutes = require("./routes/authRoutes");
const visitRoutes = require("./routes/visitRoutes");

const path = require("path");
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
// Emergency scan page (same files as on GitHub Pages) for testing on this laptop:
// http://localhost:5000/html/emergency.html
app.use("/html", express.static(path.join(__dirname, "../emergency-page")));

app.use("/api/prescription", prescriptionRoutes);
app.use("/api/report", reportAnalysisRoutes);
app.use("/api/chatbot", chatbotRoutes);
app.use("/api/emergency-wallpaper",emergencyWallpaperRoutes);
app.use("/api/auth", authRoutes);
// Prescription images are encrypted and served only to their owner via
// GET /api/prescription/view/:id - the uploads folder is not public.
app.use("/uploads1", express.static("uploads1"));

// ---- CONNECT TO MONGODB ATLAS ----
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch(err => {
    console.error("MongoDB Connection Error:", err);
    process.exit(1);
  });
// ---- SIGNUP API ----
app.post("/signup", async (req, res) => {
    const { username, name, email, password } = req.body;
    const fullName = name || username;

    console.log("Signup attempt:", { fullName, email }); // Debug log

    if (!fullName || !email || !password) {
        return res.status(400).json({ status: "error", message: "Name, email, and password are required." });
    }

    try {
        const exists = await User.findOne({ email });
        if (exists) {
            console.log("Email already exists");
            return res.status(400).json({ status: "error", message: "Email already exists" });
        }
const hashedPassword =
  await bcrypt.hash(password, 10);

const newUser = await User.create({
  name: fullName,
  email,
  password: hashedPassword,
});
        console.log("User created:", newUser._id);
        
        res.status(201).json({ status: "success", message: "Account created successfully!" });

    } catch (err) {
        console.error("Signup error:", err);
        res.status(500).json({ status: "error", message: err.message });
    }
});

// ---- LOGIN API ----
// UPDATED:
app.post("/login", async (req, res) => {
    const { email, password } = req.body;

    try {
        const user = await User.findOne({ email });
        if (!user) {
            return res.json({ status: "error", message: "User not found" });
        }

        const isMatch =
          await bcrypt.compare(
    password,
    user.password
  );

if (!isMatch) {
  return res.json({
    status: "error",
    message: "Wrong password"
  });
}

        // ── NEW: generate token ──────────────────────────────────
       const token = jwt.sign(
    { userId: user._id },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
);

res.json({ status: "success", token });
        // ────────────────────────────────────────────────────────

    } catch (err) {
        res.json({ status: "error", message: err.message });
    }
});

// ─── AUTH MIDDLEWARE ──────────────────────────────────────────────────────────
const auth = (req, res, next) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer "))
    return res.status(401).json({ error: "No token provided" });
  try {
    const payload = jwt.verify(header.split(" ")[1],  process.env.JWT_SECRET);
    req.userId = payload.userId;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
};

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((err) => res.status(500).json({ error: err.message }));

// ─── MODELS ───────────────────────────────────────────────────────────────────
const withUser = (fields) =>
  new mongoose.Schema(
    { userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true }, ...fields },
    { timestamps: true }
  );

const Expense       = mongoose.model("Expense",       withUser({ amount: Number, category: String, reason: String, date: String }));
// DoctorVisit + CalendarEvent now live in models/Visit.js and models/CalendarEvent.js
// (Visits & Appointments - see routes/visitRoutes.js)
const UserProfile = mongoose.model(
  "UserProfile",
  withUser({
    name: String,
    age: Number,
    gender: String,
    bloodGroup: String,
    height: String,
    weight: String,
    bmi: String,
    allergies: [String],
    emergencyContact: String,
    conditions: [String],
  })
);

// ─── EXPENSES ────────────────────────────────────────────────────────────────

app.get(
  "/api/expenses",
  auth,
  wrap(async (req, res) => {

    const data = await Expense.find({
      userId: req.userId,
    }).sort({ date: -1 });

    res.json(data);

  })
);

app.post(
  "/api/expenses",
  auth,
  wrap(async (req, res) => {

    const saved = await Expense.create({
      ...req.body,
      userId: req.userId,
    });

    res.status(201).json(saved);

  })
);

app.put(
  "/api/expenses/:id",
  auth,
  wrap(async (req, res) => {

    const updated = await Expense.findOneAndUpdate(

      {
        _id: req.params.id,
        userId: req.userId,
      },

      req.body,

      {
        new: true,
      }
    );

    res.json(updated);

  })
);

app.delete(
  "/api/expenses/:id",
  auth,
  wrap(async (req, res) => {

    await Expense.findOneAndDelete({

      _id: req.params.id,
      userId: req.userId,
    });

    res.json({
      success: true,
    });

  })
);
// ─── VISITS & APPOINTMENTS ───────────────────────────────────────────────────
// One API for doctor visits + appointments + reminders (replaces /api/calendar).
// /api/doctors stays as an alias so older code keeps working.
app.use("/api/visits", visitRoutes);
app.use("/api/doctors", visitRoutes);

// ─── REPORTS ─────────────────────────────────────────────────────────────────
app.use("/api/report", reportAnalysisRoutes);
// ─── USER PROFILE ─────────────────────────────────────────────────────────────

app.get(
  "/api/profile",
  auth,
  wrap(async (req, res) => {

    res.json(
      await User.findById(req.userId).select("-password")
    );

  })
);

app.post("/api/profile", auth, wrap(async (req, res) => {
  const updated = await User.findByIdAndUpdate(
    req.userId,  // this IS the userId — no need to set it as a field
    {
      $set: {
        name: req.body.name,
        age: req.body.age,
        gender: req.body.gender,
        bloodGroup: req.body.bloodGroup,
        height: req.body.height,
        weight: req.body.weight,
        bmi: req.body.bmi,
        allergies: req.body.allergies,
        emergencyContact: req.body.emergencyContact,
        conditions: req.body.conditions,
      }
    },
    { new: true }
  );
  res.json(updated);
}));

// Emergency wallpaper: see routes/emergencyWallpaperRoutes.js

// Start server
app.listen(5000, () => {
    console.log("Server running on http://localhost:5000");
});

