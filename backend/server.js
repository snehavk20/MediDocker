
require("dotenv").config();


const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const User = require("./models/User");
const jwt = require('jsonwebtoken');

const prescriptionRoutes = require("./routes/prescriptionRoutes");
const reportAnalysisRoutes = require("./routes/reportAnalysisRoutes");
const chatbotRoutes = require("./routes/chatbotRoutes");
const authRoutes = require("./routes/authRoutes");

const app = express();
app.use(cors());
app.use(express.json());


app.use("/api/prescription", prescriptionRoutes);
app.use("/api/report", reportAnalysisRoutes);
app.use("/api/chatbot", chatbotRoutes);
app.use("/api/auth", authRoutes);

// ---- CONNECT TO MONGODB ATLAS ----
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB Connected"))
  .catch(err => {
    console.error("MongoDB Connection Error:", err);
    process.exit(1);
  });
// ---- SIGNUP API ----
app.post("/signup", async (req, res) => {
    const { username, email, password } = req.body;
    
    console.log("Signup attempt:", { username, email }); // Debug log

    try {
        const exists = await User.findOne({ email });
        if (exists) {
            console.log("Email already exists");
            return res.json({ status: "error", message: "Email already exists" });
        }

        const newUser = await User.create({ username, email, password });
        console.log("User created:", newUser._id);
        
        res.json({ status: "success", message: "Account created successfully!" });

    } catch (err) {
        console.error("Signup error:", err);
        res.json({ status: "error", message: err.message });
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

        if (user.password !== password) {
            return res.json({ status: "error", message: "Wrong password" });
        }

        // ── NEW: generate token ──────────────────────────────────
        const token = jwt.sign(
            { userId: user._id },
            "supersecretkey",       // same value as JWT_SECRET in .env
            { expiresIn: "7d" }
        );

        res.json({ status: "success", token });   // ← now sends token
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
    const payload = jwt.verify(header.split(" ")[1], "supersecretkey");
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
const Prescription  = mongoose.model("Prescription",  withUser({ name: String, dosage: String, frequency: String, time: String, duration: String, category: String, important: Boolean }));
const DoctorVisit   = mongoose.model("DoctorVisit",   withUser({ date: String, doctor: String, hospital: String, reason: String, contact: String, notes: String }));
const CalendarEvent = mongoose.model("CalendarEvent", withUser({ date: Number, month: Number, year: Number, type: String, label: String, color: String }));
const Report        = mongoose.model("Report",        withUser({ name: String, patient: Number, min: Number, max: Number, unit: String, date: String }));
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
    chronicConditions: [String],
  })
);

// ─── EXPENSES ────────────────────────────────────────────────────────────────
app.get   ("/api/expenses",     auth, wrap(async (req, res) => { res.json(await Expense.find({ userId: req.userId }).sort({ date: -1 })); }));
app.post  ("/api/expenses",     auth, wrap(async (req, res) => { res.status(201).json(await Expense.create({ ...req.body, userId: req.userId })); }));
app.delete("/api/expenses/:id", auth, wrap(async (req, res) => { await Expense.findOneAndDelete({ _id: req.params.id, userId: req.userId }); res.json({ success: true }); }));

// ─── PRESCRIPTIONS ───────────────────────────────────────────────────────────
app.get   ("/api/prescriptions",     auth, wrap(async (req, res) => { res.json(await Prescription.find({ userId: req.userId }).sort({ createdAt: -1 })); }));
app.post  ("/api/prescriptions",     auth, wrap(async (req, res) => { res.status(201).json(await Prescription.create({ ...req.body, userId: req.userId })); }));
app.delete("/api/prescriptions/:id", auth, wrap(async (req, res) => { await Prescription.findOneAndDelete({ _id: req.params.id, userId: req.userId }); res.json({ success: true }); }));

// ─── DOCTOR VISITS ───────────────────────────────────────────────────────────
app.get   ("/api/doctors",     auth, wrap(async (req, res) => { res.json(await DoctorVisit.find({ userId: req.userId }).sort({ date: -1 })); }));
app.post  ("/api/doctors",     auth, wrap(async (req, res) => { res.status(201).json(await DoctorVisit.create({ ...req.body, userId: req.userId })); }));
app.delete("/api/doctors/:id", auth, wrap(async (req, res) => { await DoctorVisit.findOneAndDelete({ _id: req.params.id, userId: req.userId }); res.json({ success: true }); }));

// ─── CALENDAR ────────────────────────────────────────────────────────────────
app.get   ("/api/calendar",     auth, wrap(async (req, res) => {
  const { month, year } = req.query;
  const filter = { userId: req.userId };
  if (month !== undefined) filter.month = Number(month);
  if (year  !== undefined) filter.year  = Number(year);
  res.json(await CalendarEvent.find(filter).sort({ date: 1 }));
}));
app.post  ("/api/calendar",     auth, wrap(async (req, res) => { res.status(201).json(await CalendarEvent.create({ ...req.body, userId: req.userId })); }));
app.delete("/api/calendar/:id", auth, wrap(async (req, res) => { await CalendarEvent.findOneAndDelete({ _id: req.params.id, userId: req.userId }); res.json({ success: true }); }));

// ─── REPORTS ─────────────────────────────────────────────────────────────────
app.get   ("/api/reports",     auth, wrap(async (req, res) => { res.json(await Report.find({ userId: req.userId }).sort({ createdAt: -1 })); }));
app.post  ("/api/reports",     auth, wrap(async (req, res) => { res.status(201).json(await Report.create({ ...req.body, userId: req.userId })); }));
app.delete("/api/reports/:id", auth, wrap(async (req, res) => { await Report.findOneAndDelete({ _id: req.params.id, userId: req.userId }); res.json({ success: true }); }));

// ─── USER PROFILE ─────────────────────────────────────────────────────────────
// ─── USER PROFILE ─────────────────────────────────────────────

app.get(
  "/api/profile",
  auth,
  wrap(async (req, res) => {

    res.json(
      await UserProfile.findOne({
        userId: req.userId,
      }) || {}
    );

  })
);

app.post(
  "/api/profile",
  auth,
  wrap(async (req, res) => {

    const profile = await UserProfile.findOneAndUpdate(

      { userId: req.userId },

      {
        ...req.body,
        userId: req.userId,
      },

      {
        upsert: true,
        new: true,
      }
    );

    res.json(profile);

  })
);

// Start server
app.listen(5000, () => {
    console.log("Server running on http://localhost:5000");
});

