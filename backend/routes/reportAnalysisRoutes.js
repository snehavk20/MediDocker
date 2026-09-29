const express = require("express");
const router = express.Router();

const multer = require("multer");
const fs = require("fs");
const path = require("path");
const jwt = require("jsonwebtoken");

const {
  extractCBC,
  predictBloodDiseases,
  analyzeHistory,
} = require("../utils/cbcServiceClient");

const User = require("../models/User");
const { friendlyAiError } = require("../utils/aiServiceHttp");

const {
  encrypt,
  decrypt,
} = require("../utils/encryption");

const Report = require("../models/Report");
const ReportAnalysis = require("../models/ReportAnalysis");


/* =========================================================
   AUTH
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
   - decrypts report
   - extracts CBC values
   - calculates health score
   - generates blood prediction
   - stores analysis
   - stores report date
========================================================= */

router.post(
  "/analyze",
  auth,
  async (req, res) => {

    let tempPath = null;

    try {
      const { reportId, force } = req.body;

      if (!reportId) {
        return res.status(400).json({
          error: "reportId is required",
        });
      }

      /* -----------------------------------------------------
         FIND REPORT
      ----------------------------------------------------- */

      const report = await Report.findOne({
        _id: reportId,
        userId: req.userId,
      });

      if (!report) {
        return res.status(404).json({
          error: "Report not found",
        });
      }


      /* -----------------------------------------------------
         REUSE EXISTING ANALYSIS UNLESS FORCE=true
      ----------------------------------------------------- */

      if (!force) {
        const saved = await ReportAnalysis.findOne({
          reportId: report._id,
          userId: req.userId,
        });

        if (saved?.parameters?.length > 0) {
          try {
            const cached = await buildBloodPrediction(
              req.userId,
              report._id,
              {
                success: true,
                parameters: saved.parameters.map((p) =>
                  p.toObject ? p.toObject() : p
                ),
                patientSex: saved.patientSex,
                patientAge: saved.patientAge,
                reportDate: saved.reportDate,
                healthScore: saved.healthScore,
                scoreBreakdown: saved.scoreBreakdown,
                summary: saved.summary,
                riskFlags: saved.riskFlags,
                disclaimer: saved.disclaimer,
              }
            );

            return res.json({
              ...cached,
              cached: true,
            });

          } catch (err) {
            console.log(
              "CACHED ANALYSIS FAILED, RE-READING REPORT:",
              err.message
            );
          }
        }
      }


      /* -----------------------------------------------------
         READ ENCRYPTED REPORT
      ----------------------------------------------------- */

      const encryptedData = fs.readFileSync(
        report.encryptedPath
      );


      /* -----------------------------------------------------
         DECRYPT REPORT
      ----------------------------------------------------- */

      const imageData = decrypt(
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

      const extension =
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

      const result = await extractCBC(
        tempPath
      );

      console.log(
        "CBC EXTRACTION RESULT:",
        result
      );


      /* -----------------------------------------------------
         EXTRACTION FAILED
         DO NOT INVENT A SCORE OR PREDICTION
      ----------------------------------------------------- */

      if (
        !result ||
        !result.success ||
        !Array.isArray(result.parameters) ||
        result.parameters.length === 0
      ) {

        const failureAnalysis = {
          parameters: [],
          healthScore: null,
          scoreBreakdown: [],
          riskFlags: [],
          summary:
            "The report could not be safely interpreted because no reliable CBC values were extracted. No values were invented and no health score or disease prediction was generated.",
          extractionError:
            result?.error ||
            "No reliable CBC parameters were detected in the uploaded report.",
          disclaimer:
            "This report analysis is generated automatically from extracted report values and reference ranges. It is not a medical diagnosis. Please consult a qualified healthcare professional for interpretation and treatment.",
        };

        await ReportAnalysis.findOneAndUpdate(
          {
            reportId: report._id,
            userId: req.userId,
          },
          {
            userId: req.userId,
            reportId: report._id,
            parameters: [],
            healthScore: null,
            scoreBreakdown: [],
            summary: failureAnalysis.summary,
            riskFlags: [],
            disclaimer: failureAnalysis.disclaimer,
            prediction: null,
          },
          {
            upsert: true,
            new: true,
            setDefaultsOnInsert: true,
          }
        );

        return res.json(
          failureAnalysis
        );
      }


      /* -----------------------------------------------------
         GENERATE ANALYSIS + DISEASE PREDICTION
      ----------------------------------------------------- */

      const response =
        await buildBloodPrediction(
          req.userId,
          report._id,
          result
        );


      return res.json(
        response
      );

    } catch (err) {

      console.error(
        "CBC ANALYSIS ERROR:",
        err
      );

      const error = friendlyAiError(err);

      return res.status(500).json({
        error:
          error ||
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
          fs.unlinkSync(tempPath);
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
   MANUAL CBC PREDICTION
   body:
   {
     parameters: [
       { name, value, unit }
     ]
   }
========================================================= */

router.post(
  "/predict",
  auth,
  async (req, res) => {

    try {
      const parameters =
        Array.isArray(req.body.parameters)
          ? req.body.parameters
          : [];

      if (parameters.length === 0) {
        return res.status(400).json({
          error:
            "parameters array is required",
        });
      }

      const response =
        await buildBloodPrediction(
          req.userId,
          null,
          {
            success: true,
            parameters,
          }
        );

      res.json(
        response
      );

    } catch (err) {

      console.log(err);

      res.status(500).json({
        error:
          err.message,
      });
    }
  }
);


/* =========================================================
   SAVE CORRECTED CBC VALUES
========================================================= */

router.put(
  "/analysis/:reportId",
  auth,
  async (req, res) => {

    try {

      const report =
        await Report.findOne({
          _id:
            req.params.reportId,
          userId:
            req.userId,
        });

      if (!report) {
        return res.status(404).json({
          error:
            "Report not found",
        });
      }

      const saved =
        await ReportAnalysis.findOne({
          reportId:
            report._id,
          userId:
            req.userId,
        });

      const parameters =
        (
          Array.isArray(
            req.body.parameters
          )
            ? req.body.parameters
            : []
        )
          .filter(
            (p) =>
              p &&
              String(
                p.name || ""
              ).trim() !== "" &&
              p.value !== "" &&
              p.value !== null
          )
          .map(
            (p) => ({
              ...p,

              name:
                String(
                  p.name
                ).trim(),

              value:
                Number(
                  p.value
                ),

              rawValue:
                String(
                  p.value
                ),

              unit:
                String(
                  p.unit || ""
                ).trim(),

              suspect:
                false,

              userVerified:
                true,
            })
          )
          .filter(
            (p) =>
              Number.isFinite(
                p.value
              )
          );

      if (parameters.length === 0) {
        return res.status(400).json({
          error:
            "Enter at least one valid value",
        });
      }

      const response =
        await buildBloodPrediction(
          req.userId,
          report._id,
          {
            success: true,
            parameters,
            patientSex:
              saved?.patientSex,
            patientAge:
              saved?.patientAge,
            reportDate:
              saved?.reportDate,
          }
        );

      res.json(
        response
      );

    } catch (err) {

      console.log(err);

      res.status(500).json({
        error:
          err.message,
      });
    }
  }
);


/* =========================================================
   CBC HISTORY / TRENDS
========================================================= */

router.get(
  "/history",
  auth,
  async (req, res) => {

    try {

      const history =
        await buildHistory(
          req.userId,
          req.query.reportId
        );

      res.json(
        history ||
        {
          mode: "none",
          patterns: [],
          notes: [
            "No analysed CBC reports yet.",
          ],
        }
      );

    } catch (err) {

      console.log(err);

      res.status(500).json({
        error:
          friendlyAiError(err),
      });
    }
  }
);


/* =========================================================
   DASHBOARD OVERVIEW
   Read-only summary of stored reports + analyses for the
   dashboard. Uses only saved data (no AI service call).
========================================================= */

// Parameters shown as small trend charts on the dashboard
const OVERVIEW_KEYS = ["HGB", "WBC", "PLT"];

const OVERVIEW_NAMES = {
  HGB: "Hemoglobin",
  WBC: "White blood cells",
  PLT: "Platelets",
};

const normStatus = (s) => {
  const v = String(s || "").toUpperCase();
  return ["LOW", "NORMAL", "HIGH", "UNCERTAIN"].includes(v)
    ? v
    : "UNKNOWN";
};

router.get("/overview", auth, async (req, res) => {
  try {
    const [reports, analyses] = await Promise.all([
      Report.find({ userId: req.userId })
        .select("fileName reportDate createdAt")
        .lean(),
      ReportAnalysis.find({ userId: req.userId })
        .select("reportId reportDate parameters prediction.currentReport")
        .lean(),
    ]);

    const byReport = new Map(
      analyses.map((a) => [String(a.reportId), a])
    );

    const items = reports
      .map((r) => {
        const a = byReport.get(String(r._id));
        const params = Array.isArray(a?.parameters) ? a.parameters : [];
        const usable = params.filter((p) => !p.suspect || p.userVerified);
        const cr = a?.prediction?.currentReport || null;

        const attention = usable
          .filter((p) => ["LOW", "HIGH"].includes(normStatus(p.status)))
          .map((p) => ({ name: p.name, status: normStatus(p.status) }));

        return {
          id: String(r._id),
          fileName: r.fileName || "Report",
          reportDate: toISODate(a?.reportDate || r.reportDate || r.createdAt),
          uploadedAt: toISODate(r.createdAt),
          analyzed: params.length > 0,
          parameterCount: params.length,
          headline: cr?.headline || null,
          attention,
          needsVerification: params.filter((p) => p.suspect && !p.userVerified).length,
          params: usable,
        };
      })
      .sort((x, y) => String(y.reportDate || "").localeCompare(String(x.reportDate || "")));

    // Per-parameter series across analysed reports (oldest -> newest),
    // in the normalized unit so different lab units stay comparable.
    const chronological = items.filter((i) => i.analyzed).slice().reverse();

    const keyParameters = OVERVIEW_KEYS.map((key) => {
      const points = [];
      let unit = "";
      let low = null;
      let high = null;

      chronological.forEach((item) => {
        const p = item.params.find((x) => x.key === key);
        const value = p?.normalizedValue ?? p?.value;
        if (p && typeof value === "number" && Number.isFinite(value)) {
          unit = p.normalizedUnit || p.unit || unit;
          if (p.normalizedReferenceLow != null) low = p.normalizedReferenceLow;
          if (p.normalizedReferenceHigh != null) high = p.normalizedReferenceHigh;
          points.push({
            date: item.reportDate,
            value,
            status: normStatus(p.status),
          });
        }
      });

      return {
        key,
        name: OVERVIEW_NAMES[key],
        unit,
        referenceLow: low,
        referenceHigh: high,
        points,
      };
    }).filter((k) => k.points.length > 0);

    const analyzed = items.filter((i) => i.analyzed);

    res.json({
      reportCount: items.length,
      analyzedCount: analyzed.length,
      latestReportDate: items[0]?.reportDate || null,
      latestAnalyzed: analyzed[0]
        ? {
            id: analyzed[0].id,
            fileName: analyzed[0].fileName,
            reportDate: analyzed[0].reportDate,
            headline: analyzed[0].headline,
            attention: analyzed[0].attention,
            needsVerification: analyzed[0].needsVerification,
            parameterCount: analyzed[0].parameterCount,
          }
        : null,
      recentReports: items.slice(0, 5).map(({ params, ...rest }) => rest),
      keyParameters,
    });
  } catch (err) {
    console.error("REPORT OVERVIEW ERROR:", err);
    res.status(500).json({ error: err.message });
  }
});


/* =========================================================
   PATIENT CONTEXT
========================================================= */

const CONTEXT_FIELDS =
  "age gender conditions allergies symptoms medications pregnant";


router.get(
  "/context",
  auth,
  async (req, res) => {

    try {

      const user =
        await User.findById(
          req.userId
        ).select(
          CONTEXT_FIELDS
        );

      res.json(
        user || {}
      );

    } catch (err) {

      res.status(500).json({
        error:
          err.message,
      });
    }
  }
);


router.put(
  "/context",
  auth,
  async (req, res) => {

    try {

      const list = (v) =>
        (
          Array.isArray(v)
            ? v
            : String(
                v || ""
              ).split(",")
        )
          .map(
            (x) =>
              String(x).trim()
          )
          .filter(Boolean)
          .slice(0, 30);

      const update = {};

      if (
        req.body.symptoms !==
        undefined
      ) {
        update.symptoms =
          list(
            req.body.symptoms
          );
      }

      if (
        req.body.medications !==
        undefined
      ) {
        update.medications =
          list(
            req.body.medications
          );
      }

      if (
        req.body.pregnant !==
        undefined
      ) {
        update.pregnant =
          req.body.pregnant === null
            ? null
            : Boolean(
                req.body.pregnant
              );
      }

      const user =
        await User.findByIdAndUpdate(
          req.userId,
          {
            $set: update,
          },
          {
            new: true,
          }
        ).select(
          CONTEXT_FIELDS
        );

      res.json(
        user
      );

    } catch (err) {

      res.status(500).json({
        error:
          err.message,
      });
    }
  }
);


/* =========================================================
   RENAME REPORT
========================================================= */

router.put(
  "/:id",
  auth,
  async (req, res) => {

    try {

      const name =
        String(
          req.body.name || ""
        ).trim();

      if (!name) {
        return res.status(400).json({
          error:
            "Report name required",
        });
      }

      const set = {
        fileName:
          name,
      };

      if (
        req.body.reportDate
      ) {

        const d =
          new Date(
            req.body.reportDate
          );

        if (
          Number.isNaN(
            d.getTime()
          ) ||
          d >
            new Date(
              Date.now() +
                86400000
            )
        ) {
          return res.status(400).json({
            error:
              "Invalid report date",
          });
        }

        set.reportDate =
          d;
      }

      const updated =
        await Report.findOneAndUpdate(
          {
            _id:
              req.params.id,
            userId:
              req.userId,
          },
          {
            $set:
              set,
          },
          {
            new: true,
          }
        );

      if (!updated) {
        return res.status(404).json({
          error:
            "Report not found",
        });
      }

      if (
        set.reportDate
      ) {

        await ReportAnalysis.updateOne(
          {
            reportId:
              updated._id,
            userId:
              req.userId,
          },
          {
            $set: {
              reportDate:
                set.reportDate,
            },
          }
        );
      }

      res.json(
        updated
      );

    } catch (err) {

      res.status(500).json({
        error:
          err.message,
      });
    }
  }
);


/* =========================================================
   DELETE REPORT
========================================================= */

router.delete(
  "/:id",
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

      if (
        report.encryptedPath &&
        fs.existsSync(
          report.encryptedPath
        )
      ) {
        try {
          fs.unlinkSync(
            report.encryptedPath
          );
        } catch (err) {
          console.log(
            "Could not delete report file:",
            err.message
          );
        }
      }

      await ReportAnalysis.deleteMany({
        reportId:
          report._id,
        userId:
          req.userId,
      });

      await Report.deleteOne({
        _id:
          report._id,
      });

      res.json({
        success:
          true,
      });

    } catch (err) {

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
   HELPERS
========================================================= */

const toISODate = (d) => {

  const x =
    d
      ? new Date(d)
      : null;

  return x &&
    !Number.isNaN(
      x.getTime()
    )
    ? x.toISOString().slice(
        0,
        10
      )
    : null;
};


/* =========================================================
   BUILD CBC HISTORY
========================================================= */

async function buildHistory(
  userId,
  currentReportId
) {

  const [
    analyses,
    reports,
    user,
  ] =
    await Promise.all([
      ReportAnalysis.find({
        userId,
      }).lean(),

      Report.find({
        userId,
      })
        .select(
          "fileName reportDate createdAt"
        )
        .lean(),

      User.findById(
        userId
      )
        .select(
          CONTEXT_FIELDS
        )
        .lean(),
    ]);

  const byId =
    new Map(
      reports.map(
        (r) => [
          String(r._id),
          r,
        ]
      )
    );

  const list =
    analyses
      .filter(
        (a) =>
          Array.isArray(
            a.parameters
          ) &&
          a.parameters.length >
            0 &&
          byId.has(
            String(
              a.reportId
            )
          )
      )
      .map(
        (a) => {

          const rep =
            byId.get(
              String(
                a.reportId
              )
            );

          return {
            reportId:
              String(
                a.reportId
              ),

            reportDate:
              toISODate(
                a.reportDate ||
                  rep.reportDate ||
                  rep.createdAt
              ),

            patientSex:
              a.patientSex ||
              null,

            patientAge:
              a.patientAge ||
              null,

            parameters:
              a.parameters,
          };
        }
      );

  if (
    list.length === 0
  ) {
    return null;
  }

  const patient = {
    age:
      user?.age ??
      null,

    sex:
      user?.gender ||
      null,

    conditions:
      user?.conditions ||
      [],

    allergies:
      user?.allergies ||
      [],

    medications:
      user?.medications ||
      [],

    symptoms:
      user?.symptoms ||
      [],

    pregnant:
      user?.pregnant ??
      null,
  };

  const history =
    await analyzeHistory(
      list,
      currentReportId
        ? String(
            currentReportId
          )
        : null,
      patient
    );

  history.reportNames =
    Object.fromEntries(
      list.map(
        (r) => [
          r.reportId,
          byId.get(
            r.reportId
          )?.fileName ||
            "Report",
        ]
      )
    );

  return history;
}


/* =========================================================
   BUILD BLOOD PREDICTION
========================================================= */

async function buildBloodPrediction(
  userId,
  reportId,
  cbcResult
) {

  const rawParameters =
    Array.isArray(
      cbcResult?.parameters
    )
      ? cbcResult.parameters
      : [];

  let prediction =
    null;

  let parameters =
    rawParameters;

  let sexUsed =
    null;


  /* -------------------------------------------------------
     RUN DISEASE PREDICTION
  ------------------------------------------------------- */

  if (
    rawParameters.length >
    0
  ) {

    try {

      const user =
        await User.findById(
          userId
        ).select(
          "age gender"
        );

      // Report information takes priority
      const gender =
        cbcResult?.patientSex ||
        user?.gender;

      const age =
        cbcResult?.patientAge ||
        user?.age;

      prediction =
        await predictBloodDiseases(
          rawParameters,
          {
            age,
            gender,
          }
        );

      if (
        Array.isArray(
          prediction?.results
        ) &&
        prediction.results.length >
          0
      ) {
        parameters =
          prediction.results;
      }

      sexUsed =
        prediction?.sexUsed ||
        null;

    } catch (err) {

      // CBC values should still be returned
      // even if prediction fails.
      console.log(
        "BLOOD PREDICTION FAILED:",
        err.message
      );
    }
  }


  /* -------------------------------------------------------
     REPORT DATE + SAVE ANALYSIS
  ------------------------------------------------------- */

  let reportDate =
    null;

  let history =
    null;

  if (
    reportId &&
    parameters.length >
      0
  ) {

    try {

      const report =
        await Report.findById(
          reportId
        ).select(
          "reportDate createdAt"
        );

      reportDate =
        toISODate(
          report?.reportDate
        ) ||
        toISODate(
          cbcResult?.reportDate
        ) ||
        toISODate(
          report?.createdAt
        );

      if (
        report &&
        !report.reportDate &&
        reportDate
      ) {

        await Report.updateOne(
          {
            _id:
              reportId,
          },
          {
            $set: {
              reportDate:
                new Date(
                  reportDate
                ),
            },
          }
        );
      }


      /* ---------------------------------------------------
         SAVE COMPLETE ANALYSIS
      --------------------------------------------------- */

      await ReportAnalysis.findOneAndUpdate(
        {
          reportId,
          userId,
        },
        {
          reportId,
          userId,

          parameters:
            parameters.map(
              (p) => ({
                ...p,
                reportDate,
              })
            ),

          prediction,

          reportDate:
            reportDate
              ? new Date(
                  reportDate
                )
              : null,

          patientSex:
            cbcResult?.patientSex ||
            null,

          patientAge:
            cbcResult?.patientAge ||
            null,

          // Preserve existing report-analysis information
          healthScore:
            cbcResult?.healthScore ??
            null,

          scoreBreakdown:
            cbcResult?.scoreBreakdown ||
            [],

          summary:
            cbcResult?.summary ||
            "",

          riskFlags:
            cbcResult?.riskFlags ||
            [],

          disclaimer:
            cbcResult?.disclaimer ||
            "",
        },
        {
          upsert:
            true,

          new:
            true,

          setDefaultsOnInsert:
            true,

          strict:
            false,
        }
      );

    } catch (err) {

      console.log(
        "SAVE ANALYSIS FAILED:",
        err.message
      );
    }


    /* -------------------------------------------------------
       BUILD LONGITUDINAL HISTORY
    ------------------------------------------------------- */

    try {

      history =
        await buildHistory(
          userId,
          reportId
        );

    } catch (err) {

      console.log(
        "HISTORY ANALYSIS FAILED:",
        err.message
      );
    }
  }


  /* -------------------------------------------------------
     RETURN RESULT
  ------------------------------------------------------- */

  return {
    ...cbcResult,

    parameters,

    sexUsed,

    reportDate,

    prediction,

    history,

    alerts:
      prediction?.alerts ||
      [],
  };
}


/* =========================================================
   EXPORT
========================================================= */

module.exports = router;