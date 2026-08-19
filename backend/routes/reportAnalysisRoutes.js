const express = require("express");
const router = express.Router();

const multer = require("multer");
const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");

const { extractCBC } = require("../utils/cbcServiceClient");

const {
  encrypt,
  decrypt,
} = require("../utils/encryption");

const Report = require("../models/Report");
const ReportAnalysis = require("../models/ReportAnalysis");


/* =========================================================
   AUTH
   Keep the existing project authentication structure
========================================================= */

const auth = (req, res, next) => {
  const header = req.headers.authorization;

  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({
      error: "No token",
    });
  }

  try {
    const payload = jwt.verify(
      header.split(" ")[1],
      process.env.JWT_SECRET
    );

    req.userId = payload.userId;

    next();
  } catch {
    return res.status(401).json({
      error: "Invalid token",
    });
  }
};


/* =========================================================
   MULTER
========================================================= */

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, "uploads1/");
  },

  filename: (req, file, cb) => {
    cb(
      null,
      Date.now() + "-" + file.originalname
    );
  },
});

const upload = multer({ storage });


/* =========================================================
   GET ALL REPORTS
========================================================= */

router.get("/", auth, async (req, res) => {
  try {
    const reports = await Report.find({
      userId: req.userId,
    }).sort({
      createdAt: -1,
    });

    res.json(reports);

  } catch (err) {
    console.error("GET REPORTS ERROR:", err);

    res.status(500).json({
      error: err.message,
    });
  }
});


/* =========================================================
   UPLOAD REPORT
========================================================= */

router.post(
  "/upload",
  auth,
  upload.single("file"),
  async (req, res) => {
    try {

      if (!req.file) {
        return res.status(400).json({
          message: "No file selected",
        });
      }

      const fileBuffer = fs.readFileSync(
        req.file.path
      );

      const result = encrypt(fileBuffer);

      const encryptedPath =
        req.file.path + ".enc";

      fs.writeFileSync(
        encryptedPath,
        result.encrypted
      );

      // Delete original unencrypted file
      fs.unlinkSync(req.file.path);

      const saved = await Report.create({
        userId: req.userId,

        encryptedPath:
          encryptedPath.replace(/\\/g, "/"),

        fileName:
          req.body.name ||
          req.file.originalname,

        mimeType:
          req.file.mimetype,

        encryptedKey:
          result.key.toString("hex"),

        iv:
          result.iv.toString("hex"),

        authTag:
          result.authTag.toString("hex"),
      });

      res.json(saved);

    } catch (err) {

      console.error("UPLOAD REPORT ERROR:", err);

      res.status(500).json({
        error: err.message,
      });
    }
  }
);


/* =========================================================
   ANALYZE REPORT
========================================================= */

router.post(
  "/analyze",
  auth,
  async (req, res) => {

    let tempPath = null;

    try {

      const { reportId } = req.body;

      if (!reportId) {
        return res.status(400).json({
          error: "reportId is required",
        });
      }


      /* -----------------------------------------------------
         FIND REPORT
      ----------------------------------------------------- */

      const report =
        await Report.findOne({
          _id: reportId,
          userId: req.userId,
        });

      if (!report) {
        return res.status(404).json({
          error: "Report not found",
        });
      }


      /* -----------------------------------------------------
         READ ENCRYPTED REPORT
      ----------------------------------------------------- */

      const encryptedData =
        fs.readFileSync(
          report.encryptedPath
        );


      /* -----------------------------------------------------
         DECRYPT REPORT
      ----------------------------------------------------- */

      const imageData =
        decrypt(
          encryptedData,
          Buffer.from(
            report.encryptedKey,
            "hex"
          ),
          Buffer.from(
            report.iv,
            "hex"
          ),
          Buffer.from(
            report.authTag,
            "hex"
          )
        );


      /* -----------------------------------------------------
         PRESERVE ORIGINAL IMAGE FORMAT
      ----------------------------------------------------- */

      const originalName =
        report.fileName ||
        "medical-report";

      const originalExtension =
        path.extname(
          originalName
        ).toLowerCase();


      const allowedExtensions = [
        ".png",
        ".jpg",
        ".jpeg",
        ".webp",
        ".bmp",
        ".tif",
        ".tiff",
      ];


      let extension =
        allowedExtensions.includes(
          originalExtension
        )
          ? originalExtension
          : ".png";


      /* -----------------------------------------------------
         CREATE TEMPORARY IMAGE
      ----------------------------------------------------- */

      const uploadDirectory =
        path.resolve("uploads1");

      if (!fs.existsSync(uploadDirectory)) {
        fs.mkdirSync(
          uploadDirectory,
          {
            recursive: true,
          }
        );
      }


      tempPath = path.join(
        uploadDirectory,
        `temp-cbc-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2)}${extension}`
      );


      fs.writeFileSync(
        tempPath,
        imageData
      );


      console.log(
        "CBC ANALYSIS STARTED:",
        reportId
      );

      console.log(
        "Temporary report:",
        tempPath
      );


      /* -----------------------------------------------------
         RUN CBC EXTRACTION
      ----------------------------------------------------- */

      const result =
        await extractCBC(
          tempPath
        );


      console.log(
        "CBC EXTRACTION RESULT:",
        result
      );


      /* -----------------------------------------------------
         SAVE SUCCESSFUL ANALYSIS
      ----------------------------------------------------- */

      if (
        result &&
        result.success &&
        Array.isArray(
          result.parameters
        ) &&
        result.parameters.length > 0
      ) {

        const savedAnalysis =
          await ReportAnalysis.findOneAndUpdate(

            {
              reportId:
                report._id,

              userId:
                req.userId,
            },

            {
              userId:
                req.userId,

              reportId:
                report._id,

              parameters:
                result.parameters || [],

              healthScore:
                result.healthScore ??
                null,

              scoreBreakdown:
                result.scoreBreakdown ||
                [],

              summary:
                result.summary ||
                "",

              riskFlags:
                result.riskFlags ||
                [],

              disclaimer:
                result.disclaimer ||
                "",
            },

            {
              upsert: true,
              new: true,
              setDefaultsOnInsert:
                true,
            }
          );


        return res.json(
          savedAnalysis
        );
      }


      /* -----------------------------------------------------
         EXTRACTION FAILED
         IMPORTANT:
         DO NOT INVENT A SCORE
      ----------------------------------------------------- */

      const failureAnalysis = {

        parameters: [],

        healthScore: null,

        scoreBreakdown: [],

        riskFlags: [],

        summary:
          "The report could not be safely interpreted because no reliable CBC values were extracted. No values were invented and no health score was generated.",

        extractionError:
          result?.error ||
          "No reliable CBC parameters were detected in the uploaded report.",

        disclaimer:
          "This report simplification is generated automatically from extracted report values and reference ranges. It is not a medical diagnosis. Please consult a qualified healthcare professional for interpretation and treatment.",
      };


      /* -----------------------------------------------------
         SAVE FAILURE STATE TOO
         This prevents the frontend from showing a vague
         empty analysis.
      ----------------------------------------------------- */

      await ReportAnalysis.findOneAndUpdate(

        {
          reportId:
            report._id,

          userId:
            req.userId,
        },

        {
          userId:
            req.userId,

          reportId:
            report._id,

          parameters: [],

          healthScore: null,

          scoreBreakdown: [],

          summary:
            failureAnalysis.summary,

          riskFlags: [],

          disclaimer:
            failureAnalysis.disclaimer,
        },

        {
          upsert: true,
          new: true,
          setDefaultsOnInsert:
            true,
        }
      );


      return res.json(
        failureAnalysis
      );

    } catch (err) {

      console.error(
        "CBC ANALYSIS ERROR:",
        err
      );

      return res.status(500).json({
        error:
          "CBC report analysis failed",

        message:
          err.message,
      });

    } finally {

      /* -----------------------------------------------------
         ALWAYS REMOVE TEMP FILE
      ----------------------------------------------------- */

      if (
        tempPath &&
        fs.existsSync(tempPath)
      ) {
        try {

          fs.unlinkSync(
            tempPath
          );

        } catch (cleanupError) {

          console.error(
            "TEMP FILE CLEANUP ERROR:",
            cleanupError
          );
        }
      }
    }
  }
);


/* =========================================================
   GET SAVED ANALYSIS
========================================================= */

router.get(
  "/analysis/:reportId",
  auth,
  async (req, res) => {

    try {

      const analysis =
        await ReportAnalysis.findOne({
          reportId:
            req.params.reportId,

          userId:
            req.userId,
        });


      if (!analysis) {
        return res.status(404).json({
          error:
            "No analysis found for this report",
        });
      }


      res.json(
        analysis
      );

    } catch (err) {

      console.error(
        "GET ANALYSIS ERROR:",
        err
      );

      res.status(500).json({
        error:
          err.message,
      });
    }
  }
);


/* =========================================================
   VIEW REPORT IMAGE
========================================================= */

router.get(
  "/view/:id",
  auth,
  async (req, res) => {

    try {

      const report =
        await Report.findOne({
          _id:
            req.params.id,

          userId:
            req.userId,
        });


      if (!report) {

        return res.status(404).json({
          error:
            "Report not found",
        });
      }


      const encryptedData =
        fs.readFileSync(
          report.encryptedPath
        );


      const imageData =
        decrypt(
          encryptedData,
          Buffer.from(
            report.encryptedKey,
            "hex"
          ),
          Buffer.from(
            report.iv,
            "hex"
          ),
          Buffer.from(
            report.authTag,
            "hex"
          )
        );


      res.set(
        "Content-Type",
        report.mimeType ||
          "image/png"
      );


      res.send(
        imageData
      );

    } catch (err) {

      console.error(
        "VIEW REPORT ERROR:",
        err
      );

      res.status(500).json({
        error:
          err.message,
      });
    }
  }
);


/* =========================================================
   EXPORT
========================================================= */

module.exports = router;