const express = require("express");
const router = express.Router();
const multer = require("multer");
const path = require("path");

const simplifyPrescription = require("../utils/ocrAndSimplify");


// FILE STORAGE
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, "uploads/");
    },

    filename: function (req, file, cb) {
        cb(null, Date.now() + path.extname(file.originalname));
    },
});

const upload = multer({ storage });


// ROUTE
router.post(
    "/simplify",
    upload.single("file"),

    async (req, res) => {

        try {

            const result = await simplifyPrescription(req.file.path);

            res.json(result);

        } catch (error) {

            console.log(error);

            res.status(500).json({
                message: "Error simplifying prescription",
            });
        }
    }
);

module.exports = router;