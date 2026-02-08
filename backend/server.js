const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const User = require("./models/User");

const app = express();
app.use(cors());
app.use(express.json());

// ---- CONNECT TO MONGODB ATLAS ----
mongoose.connect("mongodb+srv://teamuser:team202122@medidockerdb.w9qracm.mongodb.net/MediDockerDB?retryWrites=true&w=majority")
  .then(() => console.log("MongoDB Connected"))
  .catch(err => {
    console.error("MongoDB Connection Error:", err);
    process.exit(1); // Exit if DB fails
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
app.post("/login", async (req, res) => {
    const { email, password } = req.body;
    
    console.log(" Login attempt:", { email });

    try {
        const user = await User.findOne({ email });
        if (!user) {
            console.log("⚠️ User not found");
            return res.json({ status: "error", message: "User not found" });
        }

        if (user.password !== password) {
            console.log("⚠️ Wrong password");
            return res.json({ status: "error", message: "Wrong password" });
        }

        console.log(" Login successful");
        res.json({ status: "success", message: "Login successful" });
    } catch (err) {
        console.error("Login error:", err);
        res.json({ status: "error", message: err.message });
    }
});

// Start server
app.listen(5000, () => {
    console.log("Server running on http://localhost:5000");
});