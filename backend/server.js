const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const User = require("./models/User");

const app = express();
app.use(cors());
app.use(express.json());

// ---- CONNECT TO MONGODB ATLAS ----
mongoose.connect("mongodb+srv://teamuser:team202122@medidockerdb.w9qracm.mongodb.net/?retryWrites=true&w=majority&appName=MediDockerDB")
  .then(() => console.log("MongoDB Connected"))
  .catch(err => console.log(err));

// ---- SIGNUP API ----
app.post("/signup", async (req, res) => {
    const { username, email, password } = req.body;

    try {
        const exists = await User.findOne({ email });
        if (exists) return res.json({ status: "error", message: "Email already exists" });

        await User.create({ username, email, password });
        res.json({ status: "success" });

    } catch (err) {
        res.json({ status: "error", message: err.message });
    }
});

// ---- LOGIN API ----
app.post("/login", async (req, res) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) return res.json({ status: "error", message: "User not found" });

    if (user.password !== password)
        return res.json({ status: "error", message: "Wrong password" });

    res.json({ status: "success", message: "Login successful" });
});

// Start server
app.listen(5000, () => console.log("Server running on port 5000"));
