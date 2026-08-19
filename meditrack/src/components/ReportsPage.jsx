import { useEffect, useState } from "react";
import axios from "axios";

import { palette } from "../data/constants.js";
import { Card } from "./SharedUI.jsx";

/* =========================================================
   CBC REFERENCE RANGES (fallback only — used when the backend
   didn't already attach a referenceRange to a parameter)
========================================================= */

const CBC_REFERENCE_RANGES = {
  hemoglobin: { min: 12, max: 16, unit: "g/dL" },
  rbc: { min: 4.5, max: 5.5, unit: "million/µL" },
  hematocrit: { min: 36, max: 46, unit: "%" },
  mcv: { min: 80, max: 100, unit: "fL" },
  mch: { min: 27, max: 33, unit: "pg" },
  mchc: { min: 32, max: 36, unit: "g/dL" },
  rdw: { min: 11.5, max: 14.5, unit: "%" },
  plateletcount: { min: 150, max: 450, unit: "thou/mm³" },
  mpv: { min: 7.5, max: 11.5, unit: "fL" },

  // WBC has two common unit forms in reports — keep both
  wbc_abs_thou: { min: 4.0, max: 11.0, unit: "thou/mm³" },
  wbc_abs_ul: { min: 4000, max: 11000, unit: "/µL" },

  // Differential counts: % form and absolute-count form differ
  neutrophils_pct: { min: 40, max: 80, unit: "%" },
  neutrophils_abs: { min: 2.0, max: 7.0, unit: "thou/mm³" },
  lymphocytes_pct: { min: 20, max: 40, unit: "%" },
  lymphocytes_abs: { min: 1.0, max: 3.0, unit: "thou/mm³" },
  monocytes_pct: { min: 2, max: 10, unit: "%" },
  monocytes_abs: { min: 0.2, max: 1.0, unit: "thou/mm³" },
  eosinophils_pct: { min: 1, max: 6, unit: "%" },
  eosinophils_abs: { min: 0.02, max: 0.5, unit: "thou/mm³" },
  basophils_pct: { min: 0, max: 2, unit: "%" },
  basophils_abs: { min: 0.02, max: 0.1, unit: "thou/mm³" },
};

/* =========================================================
   NORMALIZE + MATCH PARAMETER NAME (fallback path only)
========================================================= */

const normalizeParameterName = (name = "") =>
  String(name).toLowerCase().replace(/[^a-z0-9]/g, "");

const BASE_PARAM_MATCHERS = [
  { key: "mchc", match: ["mchc"] },
  { key: "mch", match: ["mch"] },
  { key: "mcv", match: ["mcv"] },
  { key: "hemoglobin", match: ["hemoglobin", "haemoglobin", "hgb"] },
  { key: "hematocrit", match: ["hematocrit", "haematocrit", "packedcellvolume", "pcv"] },
  { key: "rbc", match: ["redbloodcell", "rbccount", "rbc"] },
  { key: "rdw", match: ["distributionwidth", "rdw"] },
  { key: "mpv", match: ["meanplateletvolume", "mpv"] },
  { key: "plateletcount", match: ["plateletcount", "platelets", "platelet"] },
  { key: "wbc", match: ["totalleukocyte", "leukocytecount", "whitebloodcell", "tlc", "wbc"] },
  { key: "neutrophils", match: ["neutrophil"] },
  { key: "lymphocytes", match: ["lymphocyte"] },
  { key: "monocytes", match: ["monocyte"] },
  { key: "eosinophils", match: ["eosinophil"] },
  { key: "basophils", match: ["basophil"] },
];

const getBaseParamKey = (normalizedName) => {
  for (const { key, match } of BASE_PARAM_MATCHERS) {
    if (match.some((candidate) => normalizedName.includes(candidate))) {
      return key;
    }
  }
  return null;
};

const isPercentUnit = (unit = "") => unit.trim() === "%";

const getReferenceRange = (name, unit = "") => {
  const baseKey = getBaseParamKey(normalizeParameterName(name));

  if (!baseKey) return null;

  if (baseKey === "wbc") {
    return /thou/i.test(unit)
      ? CBC_REFERENCE_RANGES.wbc_abs_thou
      : CBC_REFERENCE_RANGES.wbc_abs_ul;
  }

  if (
    ["neutrophils", "lymphocytes", "monocytes", "eosinophils", "basophils"].includes(
      baseKey
    )
  ) {
    return isPercentUnit(unit)
      ? CBC_REFERENCE_RANGES[`${baseKey}_pct`]
      : CBC_REFERENCE_RANGES[`${baseKey}_abs`];
  }

  return CBC_REFERENCE_RANGES[baseKey] || null;
};

/* =========================================================
   STATUS CALCULATION (fallback only)
========================================================= */

const getStatus = (value, range) => {
  const numericValue = Number(value);

  if (Number.isNaN(numericValue) || !range) {
    return "unknown";
  }

  if (numericValue < range.min) return "low";
  if (numericValue > range.max) return "high";
  return "normal";
};

/* =========================================================
   SMALL DISPLAY HELPERS
========================================================= */

const healthScoreColor = (score) => {
  if (score === null || score === undefined) return "#94a3b8";
  if (score >= 8.5) return "#16a34a";
  if (score >= 6.5) return "#65a30d";
  if (score >= 4.5) return "#d97706";
  return "#dc2626";
};

const riskLevelConfig = (darkMode) => ({
  high: {
    label: "HIGH RISK",
    color: "#dc2626",
    background: darkMode ? "#3f1d1d" : "#fef2f2",
  },
  caution: {
    label: "CAUTION",
    color: "#d97706",
    background: darkMode ? "#422006" : "#fff7ed",
  },
  info: {
    label: "FYI",
    color: "#2563eb",
    background: darkMode ? "#1e293b" : "#eff6ff",
  },
});

/* =========================================================
   COMPONENT
========================================================= */

export default function ReportsPage({ darkMode }) {
  const token = localStorage.getItem("token");

  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border = darkMode ? "#334155" : palette.border;
  const cardBg = darkMode ? "#111827" : "#ffffff";

  const [file, setFile] = useState(null);
  const [name, setName] = useState("");
  const [reports, setReports] = useState([]);
  const [selected, setSelected] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [loading, setLoading] = useState(false);
  const [analyzingId, setAnalyzingId] = useState(null);

  /* =========================================================
     FETCH REPORTS
  ========================================================= */

  const fetchReports = async () => {
    try {
      const res = await axios.get("http://localhost:5000/api/report", {
        headers: { Authorization: `Bearer ${token}` },
      });

      setReports(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.log("FETCH REPORTS ERROR:", err);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  /* =========================================================
     UPLOAD REPORT
  ========================================================= */

  const handleUpload = async () => {
    if (!file || !name.trim()) {
      return alert("Enter report name and choose file");
    }

    try {
      setLoading(true);

      const formData = new FormData();
      formData.append("file", file);
      formData.append("name", name);

      await axios.post("http://localhost:5000/api/report/upload", formData, {
        headers: { Authorization: `Bearer ${token}` },
      });

      setFile(null);
      setName("");

      await fetchReports();
    } catch (err) {
      console.log("UPLOAD ERROR:", err);
      alert("Report upload failed");
    } finally {
      setLoading(false);
    }
  };

  /* =========================================================
     VIEW REPORT IMAGE
  ========================================================= */

  const fetchImage = async (reportId) => {
    try {
      const res = await axios.get(
        `http://localhost:5000/api/report/view/${reportId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          responseType: "blob",
        }
      );

      const url = URL.createObjectURL(res.data);
      setImageUrl(url);
    } catch (err) {
      console.log("IMAGE LOAD ERROR:", err);
      alert("Unable to load report");
    }
  };

  /* =========================================================
     ANALYZE REPORT
  ========================================================= */

  const handleAnalyze = async (report) => {
    try {
      setAnalyzingId(report._id);

      setSelected({ ...report, analysis: null });

      const res = await axios.post(
        "http://localhost:5000/api/report/analyze",
        { reportId: report._id },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      console.log("CBC ANALYSIS RESPONSE:", res.data);

      let analysisData = res.data;

      if (res.data && res.data.analysis && typeof res.data.analysis === "object") {
        analysisData = res.data.analysis;
      }

      if (!Array.isArray(analysisData?.parameters)) {
        analysisData = { ...analysisData, parameters: [] };
      }

      setSelected({ ...report, analysis: analysisData });
    } catch (err) {
      console.log("ANALYSIS ERROR:", err);
      console.log("SERVER RESPONSE:", err?.response?.data);
      alert("Analysis failed");
    } finally {
      setAnalyzingId(null);
    }
  };

  /* =========================================================
     CURRENT ANALYSIS
  ========================================================= */

  const analysis = selected?.analysis;

  const extractedParameters = Array.isArray(analysis?.parameters)
    ? analysis.parameters
    : [];

  const healthScore =
    typeof analysis?.healthScore === "number" ? analysis.healthScore : null;

  const scoreBreakdown = Array.isArray(analysis?.scoreBreakdown)
    ? analysis.scoreBreakdown
    : [];

  const riskFlags = Array.isArray(analysis?.riskFlags) ? analysis.riskFlags : [];

  /* =========================================================
     PREPARE PARAMETER CARDS
     (uses the backend's own reference/status/explanation when
     present, falls back to local lookup only if it's missing)
  ========================================================= */

  const parameterCards = extractedParameters
    .map((parameter) => {
      if (!parameter) return null;

      const parameterName =
        parameter.name ||
        parameter.parameter ||
        parameter.test ||
        parameter.label ||
        "";

      const value =
        parameter.value ??
        parameter.result ??
        parameter.actualValue ??
        parameter.patientValue ??
        null;

      const unit = parameter.unit || parameter.units || "";

      const reference =
        parameter.referenceRange || getReferenceRange(parameterName, unit);

      const status =
        parameter.status &&
        ["low", "high", "normal", "unknown"].includes(
          String(parameter.status).toLowerCase()
        )
          ? String(parameter.status).toLowerCase()
          : getStatus(value, reference);

      return {
        ...parameter,
        name: parameterName,
        value,
        unit: unit || reference?.unit || "",
        reference,
        status,
        explanation: parameter.explanation || "",
        plainMeaning: parameter.plainMeaning || "",
      };
    })
    .filter(Boolean);

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <>
      <style>
        {`
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `}
      </style>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 20,
          paddingBottom: 40,
        }}
      >
        {/* TOP SECTION */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "350px 1fr",
            gap: 20,
          }}
        >
          {/* UPLOAD CARD */}
          <Card darkMode={darkMode}>
            <div style={{ padding: 10 }}>
              <h2 style={{ color: textColor, marginBottom: 20 }}>
                📄 Upload Report
              </h2>

              <input
                placeholder="Report Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={inputStyle(darkMode)}
              />

              <input
                type="file"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
                style={{ marginTop: 10, color: textColor }}
              />

              <button
                style={btnPrimary()}
                onClick={handleUpload}
                disabled={loading}
              >
                {loading ? "Uploading..." : "Upload Report"}
              </button>
            </div>
          </Card>

          {/* REPORT LIST */}
          <Card darkMode={darkMode}>
            <div style={{ padding: 10 }}>
              <h2 style={{ color: textColor, marginBottom: 20 }}>
                🗂 My Reports
              </h2>

              {reports.length === 0 && (
                <p style={{ color: mutedColor }}>No reports uploaded</p>
              )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(auto-fill, minmax(260px, 1fr))",
                  gap: 16,
                }}
              >
                {reports.map((r) => (
                  <div
                    key={r._id}
                    style={{
                      padding: 18,
                      borderRadius: 18,
                      border: `1px solid ${border}`,
                      background: cardBg,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 16,
                        fontWeight: 700,
                        color: textColor,
                        marginBottom: 12,
                      }}
                    >
                      {r.fileName || r.name || "Medical Report"}
                    </div>

                    <div style={{ display: "flex", gap: 10 }}>
                      <button
                        style={btnView()}
                        onClick={async () => {
                          setSelected(r);
                          await fetchImage(r._id);
                        }}
                      >
                        View
                      </button>

                      <button
                        style={{
                          ...btnAnalyze(),
                          opacity: analyzingId === r._id ? 0.7 : 1,
                        }}
                        disabled={analyzingId === r._id}
                        onClick={() => handleAnalyze(r)}
                      >
                        {analyzingId === r._id ? (
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 8,
                            }}
                          >
                            <div
                              style={{
                                width: 14,
                                height: 14,
                                border: "2px solid white",
                                borderTop: "2px solid transparent",
                                borderRadius: "50%",
                                animation: "spin 1s linear infinite",
                              }}
                            />
                            Processing
                          </div>
                        ) : (
                          "Analyze"
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </div>

        {/* BOTTOM SECTION */}
        {!selected ? (
          <Card darkMode={darkMode}>
            <div style={{ padding: 30, textAlign: "center" }}>
              <h2 style={{ color: textColor }}>Select a Report</h2>
              <p style={{ color: mutedColor }}>
                View uploaded reports and AI analysis here
              </p>
            </div>
          </Card>
        ) : (
          <>
            {/* REPORT IMAGE */}
            <Card darkMode={darkMode}>
              <div style={{ padding: 20 }}>
                <h2 style={{ color: textColor, marginBottom: 20 }}>
                  📷 {selected.fileName || selected.name || "Medical Report"}
                </h2>

                {imageUrl ? (
                  <img
                    src={imageUrl}
                    alt="medical report"
                    style={{
                      width: "100%",
                      maxHeight: 650,
                      objectFit: "contain",
                      borderRadius: 18,
                      background: darkMode ? "#0f172a" : "#f8fafc",
                      padding: 10,
                    }}
                  />
                ) : (
                  <div
                    style={{
                      padding: 40,
                      textAlign: "center",
                      color: mutedColor,
                    }}
                  >
                    Report preview not loaded.
                  </div>
                )}
              </div>
            </Card>

            {/* AI ANALYSIS */}
            {analysis && (
              <>
                {/* SUMMARY + HEALTH SCORE */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 320px",
                    gap: 20,
                  }}
                >
                  {/* PLAIN-ENGLISH SUMMARY */}
                  <Card darkMode={darkMode}>
                    <div style={{ padding: 20 }}>
                      <h2 style={{ color: textColor, marginBottom: 12 }}>
                        📝 What this report means
                      </h2>

                      <p
                        style={{
                          color: textColor,
                          fontSize: 15,
                          lineHeight: 1.7,
                          marginBottom: analysis.disclaimer ? 14 : 0,
                        }}
                      >
                        {analysis.summary ||
                          "Not enough data was extracted from this report to generate a summary."}
                      </p>

                      {analysis.disclaimer && (
                        <p
                          style={{
                            color: mutedColor,
                            fontSize: 12,
                            lineHeight: 1.5,
                            fontStyle: "italic",
                          }}
                        >
                          {analysis.disclaimer}
                        </p>
                      )}
                    </div>
                  </Card>

                  {/* HEALTH SCORE */}
                  <Card darkMode={darkMode}>
                    <div
                      style={{
                        padding: 20,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        height: "100%",
                        boxSizing: "border-box",
                      }}
                    >
                      <div style={{ color: mutedColor, fontSize: 13, marginBottom: 6 }}>
                        Overall Health Score
                      </div>

                      <div
                        style={{
                          fontSize: 42,
                          fontWeight: 800,
                          color: healthScoreColor(healthScore),
                          lineHeight: 1,
                        }}
                      >
                        {healthScore !== null ? healthScore.toFixed(1) : "—"}
                        <span style={{ fontSize: 18, color: mutedColor }}>/10</span>
                      </div>

                      {scoreBreakdown.length > 0 && (
                        <div style={{ marginTop: 16, width: "100%" }}>
                          <div
                            style={{
                              color: mutedColor,
                              fontSize: 12,
                              fontWeight: 700,
                              marginBottom: 6,
                              textTransform: "uppercase",
                              letterSpacing: 0.5,
                            }}
                          >
                            Why the score is lower
                          </div>

                          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                            {scoreBreakdown.slice(0, 4).map((item, i) => (
                              <div
                                key={i}
                                style={{
                                  fontSize: 12,
                                  color: textColor,
                                  lineHeight: 1.4,
                                }}
                              >
                                • {item.reason}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>
                </div>

                {/* CBC PARAMETERS */}
                <Card darkMode={darkMode}>
                  <div style={{ padding: 20 }}>
                    <h2 style={{ color: textColor, marginBottom: 8 }}>
                      🩸 CBC Report Simplification
                    </h2>

                    <p
                      style={{
                        color: mutedColor,
                        marginBottom: 24,
                        fontSize: 14,
                      }}
                    >
                      Values below are extracted from the uploaded CBC report
                      and compared with standard reference ranges.
                    </p>

                    {parameterCards.length === 0 ? (
                      <div
                        style={{
                          padding: 25,
                          textAlign: "center",
                          borderRadius: 14,
                          background: darkMode ? "#1e293b" : "#f8fafc",
                          color: mutedColor,
                        }}
                      >
                        No CBC parameters were extracted from this report.
                      </div>
                    ) : (
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns:
                            "repeat(auto-fit, minmax(280px, 1fr))",
                          gap: 18,
                        }}
                      >
                        {parameterCards.map((parameter, index) => {
                          const {
                            name,
                            value,
                            unit,
                            reference,
                            status,
                            explanation,
                            plainMeaning,
                          } = parameter;

                          const statusConfig = {
                            low: {
                              label: "LOW",
                              color: "#dc2626",
                              background: darkMode ? "#3f1d1d" : "#fef2f2",
                            },
                            high: {
                              label: "HIGH",
                              color: "#d97706",
                              background: darkMode ? "#422006" : "#fff7ed",
                            },
                            normal: {
                              label: "NORMAL",
                              color: "#16a34a",
                              background: darkMode ? "#14351f" : "#f0fdf4",
                            },
                            unknown: {
                              label: "UNKNOWN",
                              color: mutedColor,
                              background: darkMode ? "#1e293b" : "#f8fafc",
                            },
                          };

                          const config =
                            statusConfig[status] || statusConfig.unknown;

                          return (
                            <div
                              key={`${name}-${index}`}
                              style={{
                                border: `1px solid ${border}`,
                                borderRadius: 18,
                                padding: 20,
                                background: cardBg,
                                boxShadow: "0 4px 14px rgba(0,0,0,0.04)",
                              }}
                            >
                              {/* HEADER */}
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  marginBottom: 8,
                                }}
                              >
                                <div
                                  style={{
                                    color: textColor,
                                    fontSize: 17,
                                    fontWeight: 700,
                                  }}
                                >
                                  {name || "Unknown Parameter"}
                                </div>

                                <div
                                  style={{
                                    padding: "6px 10px",
                                    borderRadius: 999,
                                    background: config.background,
                                    color: config.color,
                                    fontSize: 11,
                                    fontWeight: 800,
                                    letterSpacing: 0.5,
                                  }}
                                >
                                  {config.label}
                                </div>
                              </div>

                              {/* WHAT IS THIS */}
                              {plainMeaning && (
                                <div
                                  style={{
                                    color: mutedColor,
                                    fontSize: 12.5,
                                    lineHeight: 1.5,
                                    marginBottom: 14,
                                  }}
                                >
                                  {plainMeaning}
                                </div>
                              )}

                              {/* VALUE */}
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "baseline",
                                  gap: 6,
                                  marginBottom: 10,
                                }}
                              >
                                <span
                                  style={{
                                    fontSize: 32,
                                    fontWeight: 800,
                                    color: textColor,
                                  }}
                                >
                                  {value ?? "—"}
                                </span>

                                <span
                                  style={{ color: mutedColor, fontSize: 14 }}
                                >
                                  {unit}
                                </span>
                              </div>

                              {/* EXPECTED RANGE */}
                              <div
                                style={{
                                  color: mutedColor,
                                  fontSize: 13,
                                  marginBottom: 8,
                                }}
                              >
                                Expected range
                              </div>

                              <div
                                style={{
                                  fontSize: 15,
                                  fontWeight: 700,
                                  color: textColor,
                                  marginBottom: 14,
                                }}
                              >
                                {reference ? (
                                  <>
                                    {reference.min} – {reference.max}{" "}
                                    {reference.unit}
                                  </>
                                ) : (
                                  "Reference range unavailable"
                                )}
                              </div>

                              {/* RANGE BAR */}
                              {reference && (
                                <div
                                  style={{
                                    position: "relative",
                                    height: 10,
                                    borderRadius: 999,
                                    background: darkMode
                                      ? "#334155"
                                      : "#e2e8f0",
                                    overflow: "hidden",
                                  }}
                                >
                                  <div
                                    style={{
                                      position: "absolute",
                                      left: "15%",
                                      right: "15%",
                                      height: "100%",
                                      borderRadius: 999,
                                      background: "#22c55e",
                                    }}
                                  />

                                  {value !== null &&
                                    value !== undefined &&
                                    !Number.isNaN(Number(value)) && (
                                      <div
                                        style={{
                                          position: "absolute",
                                          top: -3,
                                          left: `${Math.max(
                                            2,
                                            Math.min(
                                              98,
                                              50 +
                                                ((Number(value) -
                                                  (reference.min +
                                                    reference.max) /
                                                    2) /
                                                  (reference.max -
                                                    reference.min)) *
                                                  50
                                            )
                                          )}%`,
                                          width: 16,
                                          height: 16,
                                          borderRadius: "50%",
                                          background: config.color,
                                          border:
                                            "3px solid " +
                                            (darkMode ? "#111827" : "#ffffff"),
                                          transform: "translateX(-50%)",
                                        }}
                                      />
                                    )}
                                </div>
                              )}

                              {/* WHAT THIS VALUE MEANS */}
                              <div
                                style={{
                                  marginTop: 16,
                                  fontSize: 13,
                                  lineHeight: 1.6,
                                  color: mutedColor,
                                }}
                              >
                                {explanation ||
                                  (status === "normal"
                                    ? `${name} is within the expected range.`
                                    : status === "low"
                                    ? `${name} is below the expected range.`
                                    : status === "high"
                                    ? `${name} is above the expected range.`
                                    : "Reference range is not available for this parameter.")}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </Card>

                {/* RISK FLAGS */}
                {riskFlags.length > 0 && (
                  <Card darkMode={darkMode}>
                    <div style={{ padding: 20 }}>
                      <h2 style={{ color: textColor, marginBottom: 8 }}>
                        🚩 Risk Flags
                      </h2>

                      <p
                        style={{
                          color: mutedColor,
                          marginBottom: 20,
                          fontSize: 14,
                        }}
                      >
                        Raised automatically from the parameters above that
                        fall outside the normal range.
                      </p>

                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 12,
                        }}
                      >
                        {riskFlags.map((flag, index) => {
                          const config =
                            riskLevelConfig(darkMode)[flag.level] ||
                            riskLevelConfig(darkMode).info;

                          return (
                            <div
                              key={index}
                              style={{
                                padding: 16,
                                borderRadius: 14,
                                background: config.background,
                              }}
                            >
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  marginBottom: 6,
                                }}
                              >
                                <div
                                  style={{
                                    fontWeight: 700,
                                    fontSize: 15,
                                    color: textColor,
                                  }}
                                >
                                  {flag.condition}
                                </div>

                                <div
                                  style={{
                                    fontSize: 11,
                                    fontWeight: 800,
                                    letterSpacing: 0.5,
                                    color: config.color,
                                  }}
                                >
                                  {config.label}
                                </div>
                              </div>

                              <div
                                style={{
                                  fontSize: 13,
                                  lineHeight: 1.5,
                                  color: mutedColor,
                                }}
                              >
                                {flag.reason}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </Card>
                )}
              </>
            )}
          </>
        )}
      </div>
    </>
  );
}

/* =========================================================
   STYLES
========================================================= */

const inputStyle = (dark) => ({
  width: "100%",
  padding: 12,
  borderRadius: 12,
  border: "1px solid #cbd5e1",
  marginBottom: 12,
  background: dark ? "#0f172a" : "#fff",
  color: dark ? "#fff" : "#000",
  outline: "none",
  boxSizing: "border-box",
});

const btnPrimary = () => ({
  width: "100%",
  padding: 12,
  borderRadius: 12,
  border: "none",
  background: "#2563eb",
  color: "white",
  cursor: "pointer",
  marginTop: 16,
  fontWeight: 700,
});

const btnView = () => ({
  padding: "10px 16px",
  borderRadius: 12,
  border: "none",
  background: "#2563eb",
  color: "white",
  cursor: "pointer",
  fontWeight: 600,
});

const btnAnalyze = () => ({
  padding: "10px 16px",
  borderRadius: 12,
  border: "none",
  background: "#16a34a",
  color: "white",
  cursor: "pointer",
  fontWeight: 600,
});
