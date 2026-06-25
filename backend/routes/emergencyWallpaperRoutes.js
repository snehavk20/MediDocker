const express = require("express");
const router = express.Router();

const generateWallpaper = require("../utils/generateWallpaper");
const authMiddleware = require("../middleware/authMiddleware");
const User = require("../models/User");

router.get(
  "/",
  authMiddleware,
  async (req, res) => {
    try {

      const user = await User.findById(
        req.user.userId
      );

      if (!user) {
        return res.status(404).json({
          error: "User not found"
        });
      }

      const image =
        await generateWallpaper(user);

      res.set(
        "Content-Type",
        "image/png"
      );

      res.send(image);

    } catch (err) {

      console.error(err);

      res.status(500).json({
        error: err.message
      });

    }
  }
);

module.exports = router;