import { useEffect, useState } from "react";
import axios from "axios";

import { palette } from "../data/constants.js";
import { Card } from "./SharedUI.jsx";
import BloodPredictionPanel from "./BloodPredictionPanel.jsx"; // SECTION B
import CurrentReportSummary from "./CurrentReportSummary.jsx"; // SECTION A
import HealthInsightCard from "./HealthInsightCard.jsx"; // simple summary (last 3 reports)
import { Eye, Sparkles, Pencil, Trash2, Save, X } from "lucide-react";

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
    // x10^9/L == 10^3/µL == K/µL == thou/mm3 -> 4-11; plain /µL, /cumm -> 4000-11000
    return /thou|10\s*[\^°]?\s*[39]|k\/|x\s*10/i.test(unit)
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
  if (score >= 8.5) return "#18794e";
  if (score >= 6.5) return "#65a30d";
  if (score >= 4.5) return "#b25e09";
  return "#b42318";
};

const riskLevelConfig = (darkMode) => ({
  high: {
    label: "HIGH RISK",
    color: "#b42318",
    background: darkMode ? "#3f1d1d" : "#fcedeb",
  },
  caution: {
    label: "CAUTION",
    color: "#b25e09",
    background: darkMode ? "#422006" : "#fbf1e3",
  },
  info: {
    label: "FYI",
    color: "#1f5fad",
    background: darkMode ? "#152235" : "#eaf1fa",
  },
});

/* =========================================================
   COMPONENT
========================================================= */

export default function ReportsPage({ darkMode }) {
  const token = localStorage.getItem("token");

  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border = darkMode ? "#253650" : palette.border;
  const cardBg = darkMode ? "#111827" : "#ffffff";

  const [file, setFile] = useState(null);
  const [name, setName] = useState("");
  const [reports, setReports] = useState([]);
  const [selected, setSelected] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);
  const [previewType, setPreviewType] = useState(""); // "application/pdf" for PDF reports
  const [showPreview, setShowPreview] = useState(true); // report file (collapsed after Analyze)
  const [loading, setLoading] = useState(false);
  const [analyzingId, setAnalyzingId] = useState(null);

  // rename report
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState("");
  const [editDate, setEditDate] = useState("");
  const [showAllResults, setShowAllResults] = useState(false);
  const [showFullReport, setShowFullReport] = useState(false); // full values + detailed analysis

  // correct values that OCR read wrongly
  const [editingValues, setEditingValues] = useState(false);
  const [draftValues, setDraftValues] = useState([]);
  const [savingValues, setSavingValues] = useState(false);

  /* =========================================================
     FETCH REPORTS
  ========================================================= */

  const fetchReports = async () => {
    try {
      const res = await axios.get("http://localhost:5000/api/report", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const list = Array.isArray(res.data) ? res.data : [];
      setReports(list);
      return list;
    } catch (err) {
      console.log("FETCH REPORTS ERROR:", err);
      return [];
    }
  };

  useEffect(() => {
    (async () => {
      const list = await fetchReports();

      // Opened from the dashboard ("View report"): show that report straight away.
      // Analysed reports load their saved analysis (no new OCR run).
      let request = null;
      try {
        request = JSON.parse(sessionStorage.getItem("medidocker:openReport") || "null");
        sessionStorage.removeItem("medidocker:openReport");
      } catch {
        request = null;
      }
      const report = request && list.find((r) => String(r._id) === String(request.id));
      if (!report) return;

      if (request.analyze) {
        handleAnalyze(report);
      } else {
        setSelected(report);
        setEditingValues(false);
        setShowPreview(true);
        fetchImage(report._id);
      }
    })();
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
      setPreviewType(res.data?.type || "");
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

      setEditingValues(false);

      setSelected({ ...report, analysis: null });
      setShowPreview(false); // keep the summary on top; file stays one click away
      setShowFullReport(false);
      fetchImage(report._id); // show this report's file next to its analysis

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
      alert(err?.response?.data?.error || "Analysis failed");
    } finally {
      setAnalyzingId(null);
    }
  };

  /* =========================================================
     RENAME / DELETE REPORT
  ========================================================= */

  const handleEditSave = async (id) => {
    if (!editName.trim()) {
      return alert("Report name required");
    }

    try {
      await axios.put(
        `http://localhost:5000/api/report/${id}`,
        { name: editName.trim(), reportDate: editDate || undefined },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      if (selected?._id === id) {
        let next = { ...selected, fileName: editName.trim(), reportDate: editDate || selected.reportDate };
        // the report date changes the order of the history -> refresh Section B
        if (selected.analysis) {
          try {
            const h = await axios.get("http://localhost:5000/api/report/history", {
              params: { reportId: id },
              headers: { Authorization: `Bearer ${token}` },
            });
            next = { ...next, analysis: { ...selected.analysis, history: h.data, reportDate: editDate } };
          } catch (e) {
            console.log("HISTORY REFRESH ERROR:", e);
          }
        }
        setSelected(next);
      }

      setEditingId(null);
      setEditName("");
      fetchReports();
    } catch (err) {
      console.log(err);
      alert(err?.response?.data?.error || "Update failed");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this report and its analysis?")) return;

    try {
      await axios.delete(`http://localhost:5000/api/report/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (selected?._id === id) {
        setSelected(null);
        setImageUrl(null);
        setEditingValues(false);
      }

      fetchReports();
    } catch (err) {
      console.log(err);
      alert(err?.response?.data?.error || "Delete failed");
    }
  };

  /* =========================================================
     CORRECT EXTRACTED VALUES
  ========================================================= */

  const startEditValues = () => {
    setDraftValues(
      (selected?.analysis?.parameters || []).map((p) => ({
        ...p, // keep reference range, raw text etc.
        name: p.name || "",
        value: p.value ?? "",
        unit: p.unit || "",
        suspect: !!p.suspect,
      }))
    );
    setEditingValues(true);
  };

  const updateDraft = (index, field, val) => {
    setDraftValues((rows) =>
      rows.map((r, i) => (i === index ? { ...r, [field]: val } : r))
    );
  };

  const handleSaveValues = async () => {
    const parameters = draftValues
      .filter((p) => p.name.trim() !== "" && p.value !== "")
      .map((p) => ({ ...p, value: Number(p.value), unit: p.unit }));

    if (parameters.some((p) => Number.isNaN(p.value))) {
      return alert("Please enter numbers only in the value boxes");
    }

    try {
      setSavingValues(true);

      const res = await axios.put(
        `http://localhost:5000/api/report/analysis/${selected._id}`,
        { parameters },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      setSelected({ ...selected, analysis: res.data });
      setEditingValues(false);
    } catch (err) {
      console.log(err);
      alert(err?.response?.data?.error || "Could not save values");
    } finally {
      setSavingValues(false);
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

      // New analyses carry normalized reference/status data. Prefer the
      // report-provided range when available, then normalized range, then
      // the legacy frontend fallback for older saved analyses.
      const structured = parameter.referenceSource !== undefined;

      const reference = structured
        ? (parameter.normalizedReferenceLow != null ||
           parameter.normalizedReferenceHigh != null)
          ? {
              min: parameter.normalizedReferenceLow ?? 0,
              max: parameter.normalizedReferenceHigh ?? null,
              display: parameter.referenceDisplay,
              unit:
                (parameter.referenceSource || "").startsWith("report")
                  ? parameter.referenceUnit || unit
                  : parameter.normalizedUnit,
              fromReport: (parameter.referenceSource || "").startsWith("report"),
            }
          : null
        : getReferenceRange(parameterName, unit);

      const status = structured
        ? String(parameter.status || "unknown").toLowerCase()
        : parameter.status &&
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
        structured,
        // Value on the same scale as the reference (for the range bar).
        barValue: structured ? parameter.normalizedValue : value,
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
                Upload Report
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
                My Reports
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
                      borderRadius: 12,
                      border: `1px solid ${border}`,
                      background: cardBg,
                    }}
                  >
                    {editingId === r._id ? (
                      <input
                        value={editName}
                        autoFocus
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleEditSave(r._id);
                          if (e.key === "Escape") setEditingId(null);
                        }}
                        style={{ ...inputStyle(darkMode), marginBottom: 8 }}
                      />
                    ) : (
                      <div
                        style={{
                          fontSize: 16,
                          fontWeight: 700,
                          color: textColor,
                          marginBottom: 12,
                          wordBreak: "break-word",
                        }}
                      >
                        {r.fileName || r.name || "Medical Report"}
                      </div>
                    )}

                    {editingId === r._id ? (
                      <label style={{ display: "block", fontSize: 12, color: mutedColor, marginBottom: 12 }}>
                        Report date (sample collection date)
                        <input
                          type="date"
                          value={editDate}
                          max={new Date().toISOString().slice(0, 10)}
                          onChange={(e) => setEditDate(e.target.value)}
                          style={{ ...inputStyle(darkMode), marginBottom: 0 }}
                        />
                      </label>
                    ) : (
                      <div style={{ fontSize: 12, color: mutedColor, marginTop: -8, marginBottom: 12 }}>
                        {r.reportDate
                          ? new Date(r.reportDate).toLocaleDateString()
                          : `Uploaded ${new Date(r.createdAt).toLocaleDateString()}`}
                      </div>
                    )}

                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        style={btnAction("#1f5fad")}
                        onClick={async () => {
                          setSelected(r);
                          setEditingValues(false);
                          setShowPreview(true);
                          await fetchImage(r._id);
                        }}
                      >
                        <Eye size={15} />
                        View
                      </button>

                      <button
                        style={{
                          ...btnAction("#1f5fad"),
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
                            Reading report… (can take 1-3 min)
                          </div>
                        ) : (
                          <>
                            <Sparkles size={15} />
                            Analyze
                          </>
                        )}
                      </button>

                      {editingId === r._id ? (
                        <>
                          <button
                            style={btnAction("#18794e")}
                            onClick={() => handleEditSave(r._id)}
                          >
                            <Save size={15} />
                            Save
                          </button>
                          <button
                            style={btnAction("#475467")}
                            onClick={() => {
                              setEditingId(null);
                              setEditName("");
                            }}
                          >
                            <X size={15} />
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          style={btnAction("#475467")}
                          onClick={() => {
                            setEditingId(r._id);
                            setEditName(r.fileName || r.name || "");
                            setEditDate(
                              (r.reportDate || r.createdAt || "").slice(0, 10)
                            );
                          }}
                        >
                          <Pencil size={15} />
                          Edit
                        </button>
                      )}

                      <button
                        style={btnAction("#b42318")}
                        onClick={() => handleDelete(r._id)}
                      >
                        <Trash2 size={15} />
                        Delete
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
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    marginBottom: showPreview || !analysis ? 20 : 0,
                  }}
                >
                  <h2 style={{ color: textColor, margin: 0 }}>
                    {previewType === "application/pdf" ? "" : ""}{" "}
                    {selected.fileName || selected.name || "Medical Report"}
                  </h2>
                  {analysis && (
                    <button
                      onClick={() => setShowPreview((v) => !v)}
                      style={{
                        border: `1px solid ${border}`,
                        background: "none",
                        color: textColor,
                        borderRadius: 10,
                        padding: "8px 14px",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {showPreview ? "Hide file ▲" : "Show file ▼"}
                    </button>
                  )}
                </div>

                {!(showPreview || !analysis) ? null : imageUrl && previewType === "application/pdf" ? (
                  <iframe
                    src={imageUrl}
                    title="medical report (PDF)"
                    style={{
                      width: "100%",
                      height: 650,
                      border: "none",
                      borderRadius: 12,
                      background: darkMode ? "#0b1522" : "#f8fafc",
                    }}
                  />
                ) : imageUrl ? (
                  <img
                    src={imageUrl}
                    alt="medical report"
                    style={{
                      width: "100%",
                      maxHeight: 650,
                      objectFit: "contain",
                      borderRadius: 12,
                      background: darkMode ? "#0b1522" : "#f8fafc",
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
                {/* SUMMARY + HEALTH SCORE (older view - hidden when the new health summary is shown) */}
                {!analysis?.history?.insight?.available && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: healthScore !== null ? "1fr 320px" : "1fr",
                    gap: 20,
                  }}
                >
                  {/* PLAIN-ENGLISH SUMMARY */}
                  <Card darkMode={darkMode}>
                    <div style={{ padding: 20 }}>
                      <h2 style={{ color: textColor, marginBottom: 12 }}>
                        What this report means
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

                      {extractedParameters.length === 0 && analysis.extractionError && (
                        <p style={{ color: darkMode ? "#fde68a" : "#8a4a06", fontSize: 13, marginBottom: 14 }}>
                          Reason: {analysis.extractionError}
                        </p>
                      )}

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

                  {/* HEALTH SCORE (only when one was calculated) */}
                  {healthScore !== null && (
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
                  )}
                </div>
                )}

                {/* SIMPLE HEALTH SUMMARY - last 3 reports: trend, pattern, diet & exercise */}
                {analysis?.history?.insight && (
                  <HealthInsightCard
                    insight={analysis.history.insight}
                    darkMode={darkMode}
                    onShowDetails={() => setShowFullReport(true)}
                  />
                )}

                {analysis?.history?.insight?.available && (
                  <button
                    onClick={() => setShowFullReport((v) => !v)}
                    style={{
                      width: "100%",
                      border: `1px solid ${border}`,
                      background: darkMode ? "#152235" : "#fff",
                      color: darkMode ? "#e2e8f0" : "#253650",
                      fontWeight: 700,
                      fontSize: 14,
                      borderRadius: 12,
                      padding: "12px 16px",
                      cursor: "pointer",
                    }}
                  >
                    {showFullReport
                      ? "Hide full report ▲"
                      : "View full report — all values & detailed analysis ▼"}
                  </button>
                )}

                {(showFullReport || !analysis?.history?.insight?.available) && (
                <>
                {/* CBC PARAMETERS */}
                <Card darkMode={darkMode}>
                  <div style={{ padding: 20 }}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 12,
                        flexWrap: "wrap",
                        marginBottom: 8,
                      }}
                    >
                      <h2 style={{ color: textColor, margin: 0 }}>
                        CBC Report Analysis
                      </h2>

                      {extractedParameters.length > 0 && !editingValues && (
                        <button
                          style={btnAction("#475467")}
                          onClick={startEditValues}
                        >
                          <Pencil size={15} />
                          Edit values
                        </button>
                      )}
                    </div>

                    {extractedParameters.some((p) => p.suspect) && !editingValues && (
                      <div
                        style={{
                          padding: 12,
                          borderRadius: 12,
                          margin: "8px 0 12px",
                          fontSize: 13,
                          background: darkMode ? "#422006" : "#fbf1e3",
                          color: darkMode ? "#fde68a" : "#8a4a06",
                        }}
                      >
                        Some values are marked <b>CHECK</b> because they may have
                        been read wrongly from the image. They are not used in the
                        analysis until you verify them - compare them with your report
                        and tap <b>Edit values</b>.
                      </div>
                    )}

                    {editingValues && (
                      <div
                        style={{
                          border: `1px solid ${border}`,
                          borderRadius: 10,
                          padding: 16,
                          margin: "12px 0 20px",
                        }}
                      >
                        <p style={{ color: mutedColor, fontSize: 13, marginTop: 0 }}>
                          Fix any value that doesn't match your report, then press
                          <b> Save &amp; re-check</b>. Clear a value to remove it.
                        </p>

                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
                            gap: 10,
                          }}
                        >
                          {draftValues.map((p, i) => (
                            <div
                              key={i}
                              style={{
                                display: "grid",
                                gridTemplateColumns: "1fr 90px 80px",
                                gap: 6,
                                alignItems: "center",
                                padding: 8,
                                borderRadius: 10,
                                background: p.suspect
                                  ? darkMode ? "#422006" : "#fbf1e3"
                                  : "transparent",
                              }}
                            >
                              <span style={{ color: textColor, fontSize: 13, fontWeight: 600 }}>
                                {p.name}
                                {p.suspect && (
                                  <span style={{ color: "#b25e09", fontSize: 11 }}> (check)</span>
                                )}
                                {p.suspect && p.suggestedValue != null && (
                                  <button
                                    type="button"
                                    onClick={() => updateDraft(i, "value", String(p.suggestedValue))}
                                    style={{
                                      display: "block",
                                      marginTop: 4,
                                      fontSize: 11,
                                      border: "none",
                                      background: "none",
                                      color: "#1f5fad",
                                      cursor: "pointer",
                                      padding: 0,
                                    }}
                                  >
                                    Use {p.suggestedValue}?
                                  </button>
                                )}
                              </span>
                              <input
                                type="number"
                                step="any"
                                value={p.value}
                                onChange={(e) => updateDraft(i, "value", e.target.value)}
                                style={{ ...inputStyle(darkMode), marginBottom: 0, padding: 8 }}
                              />
                              <input
                                value={p.unit}
                                onChange={(e) => updateDraft(i, "unit", e.target.value)}
                                style={{ ...inputStyle(darkMode), marginBottom: 0, padding: 8 }}
                              />
                            </div>
                          ))}
                        </div>

                        <div style={{ display: "flex", gap: 10, marginTop: 14 }}>
                          <button
                            style={btnAction("#18794e")}
                            onClick={handleSaveValues}
                            disabled={savingValues}
                          >
                            <Save size={15} />
                            {savingValues ? "Saving..." : "Save & re-check"}
                          </button>
                          <button
                            style={btnAction("#475467")}
                            onClick={() => setEditingValues(false)}
                          >
                            <X size={15} />
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}

                    {/* SECTION A - what does THIS report show */}
                    <CurrentReportSummary
                      currentReport={analysis?.prediction?.currentReport}
                      reportDate={analysis?.reportDate || selected?.reportDate}
                      darkMode={darkMode}
                      onEditValues={startEditValues}
                    />

                    {parameterCards.length > 0 && analysis?.prediction?.currentReport && (
                      <button
                        onClick={() => setShowAllResults((v) => !v)}
                        style={{
                          border: "none",
                          background: "none",
                          color: "#1f5fad",
                          fontWeight: 700,
                          cursor: "pointer",
                          padding: 0,
                          marginBottom: 12,
                        }}
                      >
                        {showAllResults
                          ? "Hide full results ▲"
                          : `View all results (${parameterCards.length}) ▼`}
                      </button>
                    )}

                    {(showAllResults || !analysis?.prediction?.currentReport) && (
                    <>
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
                          borderRadius: 10,
                          background: darkMode ? "#152235" : "#f8fafc",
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
                            barValue,
                          } = parameter;
                          const readConfidence =
                            typeof parameter.extractionConfidence === "number"
                              ? Math.round(parameter.extractionConfidence * 100)
                              : null;

                          const statusConfig = {
                            low: {
                              label: "LOW",
                              color: "#b42318",
                              background: darkMode ? "#3f1d1d" : "#fcedeb",
                            },
                            high: {
                              label: "HIGH",
                              color: "#b25e09",
                              background: darkMode ? "#422006" : "#fbf1e3",
                            },
                            normal: {
                              label: "NORMAL",
                              color: "#18794e",
                              background: darkMode ? "#14351f" : "#e8f4ee",
                            },
                            uncertain: {
                              label: "DEPENDS ON SEX",
                              color: "#475c8a",
                              background: darkMode ? "#2e1065" : "#eef0f6",
                            },
                            unknown: {
                              label: "UNKNOWN",
                              color: mutedColor,
                              background: darkMode ? "#152235" : "#f8fafc",
                            },
                          };

                          const config = parameter.suspect
                            ? {
                                label: "CHECK",
                                color: "#b25e09",
                                background: darkMode ? "#422006" : "#fbf1e3",
                              }
                            : statusConfig[status] || statusConfig.unknown;

                          return (
                            <div
                              key={`${name}-${index}`}
                              style={{
                                border: `1px solid ${border}`,
                                borderRadius: 12,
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
                                Reference range
                                {reference && parameter.structured && (
                                  <span style={{ fontSize: 11, marginLeft: 6 }}>
                                    {reference.fromReport
                                      ? "· from your report"
                                      : "· typical range (not printed on your report)"}
                                  </span>
                                )}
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
                                  reference.display ? (
                                    <>
                                      {/* "13 - 17 (men)" -> "13 - 17 g/dL (men)" */}
                                      {reference.display.includes(" (")
                                        ? reference.display.replace(" (", ` ${reference.unit || ""} (`)
                                        : `${reference.display} ${reference.unit || ""}`}
                                    </>
                                  ) : (
                                    <>
                                      {reference.min} – {reference.max}{" "}
                                      {reference.unit}
                                    </>
                                  )
                                ) : (
                                  "Reference range unavailable"
                                )}
                                {parameter.structured &&
                                  parameter.normalizedUnit &&
                                  parameter.unit &&
                                  !reference?.fromReport &&
                                  parameter.normalizedUnit !== parameter.unit && (
                                    <div style={{ fontSize: 12, fontWeight: 500, color: mutedColor }}>
                                      Your value = {parameter.normalizedValue}{" "}
                                      {parameter.normalizedUnit}
                                    </div>
                                  )}
                              </div>

                              {/* RANGE BAR */}
                              {reference && reference.max != null && reference.max > reference.min && (
                                <div
                                  style={{
                                    position: "relative",
                                    height: 10,
                                    borderRadius: 999,
                                    background: darkMode
                                      ? "#253650"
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
                                      background: "#18794e",
                                    }}
                                  />

                                  {barValue !== null &&
                                    barValue !== undefined &&
                                    !Number.isNaN(Number(barValue)) && (
                                      <div
                                        style={{
                                          position: "absolute",
                                          top: -3,
                                          left: `${Math.max(
                                            2,
                                            Math.min(
                                              98,
                                              50 +
                                                ((Number(barValue) -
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
                                    : status === "uncertain"
                                    ? `${name} may depend on the patient's sex. Add sex in Settings for a more specific reference range.`
                                    : "Reference range is not available for this parameter.")}
                              </div>

                              {/* EXTRACTION CONFIDENCE / VERIFY */}
                              {parameter.suspect ? (
                                <div
                                  style={{
                                    marginTop: 12,
                                    padding: 10,
                                    borderRadius: 12,
                                    fontSize: 13,
                                    background: darkMode ? "#422006" : "#fbf1e3",
                                    color: darkMode ? "#fde68a" : "#8a4a06",
                                  }}
                                >
                                  <div style={{ fontWeight: 700 }}>
                                    Please verify this value
                                  </div>
                                  {(parameter.notes || []).map((n, i) => (
                                    <div key={i} style={{ marginTop: 4 }}>
                                      {n}
                                    </div>
                                  ))}
                                  {parameter.suggestedValue != null && (
                                    <div style={{ marginTop: 4 }}>
                                      Possible correct value:{" "}
                                      <b>{parameter.suggestedValue}</b>
                                    </div>
                                  )}
                                  {readConfidence != null && (
                                    <div style={{ marginTop: 4, fontSize: 12 }}>
                                      Read confidence: {readConfidence}% (how sure we are
                                      the number was read correctly)
                                    </div>
                                  )}
                                  <button
                                    style={{
                                      ...btnAction("#475467"),
                                      marginTop: 8,
                                      padding: "6px 12px",
                                      fontSize: 13,
                                    }}
                                    onClick={startEditValues}
                                  >
                                    <Pencil size={13} />
                                    Edit value
                                  </button>
                                </div>
                              ) : (
                                <>
                                  {readConfidence != null && readConfidence < 90 && (
                                    <div style={{ marginTop: 8, fontSize: 12, color: mutedColor }}>
                                      Read confidence: {readConfidence}%
                                    </div>
                                  )}
                                  {parameter.userVerified && (
                                    <div style={{ marginTop: 8, fontSize: 12, color: mutedColor }}>
                                      {parameter.readFrom === "pdf_text"
                                        ? "✔ Read exactly from the PDF"
                                        : "✔ Checked by you"}
                                    </div>
                                  )}
                                  {(parameter.notes || []).length > 0 && (
                                    <div style={{ marginTop: 8, fontSize: 12, color: mutedColor }}>
                                      {parameter.notes.join(" ")}
                                    </div>
                                  )}
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                    </>
                    )}
                  </div>
                </Card>

                {/* RISK FLAGS */}
                {riskFlags.length > 0 && (
                  <Card darkMode={darkMode}>
                    <div style={{ padding: 20 }}>
                      <h2 style={{ color: textColor, marginBottom: 8 }}>
                        Risk Flags
                      </h2>
                      <p
                        style={{
                          color: mutedColor,
                          marginBottom: 20,
                          fontSize: 14,
                        }}
                      >
                        Raised automatically from the parameters above that fall outside the normal range.
                      </p>
                      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                        {riskFlags.map((flag, index) => {
                          const config =
                            riskLevelConfig(darkMode)[flag.level] ||
                            riskLevelConfig(darkMode).info;
                          return (
                            <div
                              key={index}
                              style={{
                                padding: 16,
                                borderRadius: 10,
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
                                <div style={{ fontWeight: 700, fontSize: 15, color: textColor }}>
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
                              <div style={{ fontSize: 13, lineHeight: 1.5, color: mutedColor }}>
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

                {/* SECTION B - trends across reports + possible patterns */}
                {analysis?.history ? (
                  <>
                    {(showFullReport || !analysis.history.insight?.available) && (
                      <BloodPredictionPanel
                        history={analysis.history}
                        reportId={selected?._id}
                        darkMode={darkMode}
                        onHistory={(h) =>
                          setSelected((cur) =>
                            cur ? { ...cur, analysis: { ...cur.analysis, history: h } } : cur
                          )
                        }
                      />
                    )}
                  </>
                ) : (
                  extractedParameters.length > 0 && (
                    <Card darkMode={darkMode}>
                      <div style={{ padding: 20, color: mutedColor }}>
                        {analysis?.prediction
                          ? "Trend analysis is unavailable right now. Please try Analyze again."
                          : "Report analysis is unavailable right now. Make sure the Python service is running on port 8000."}
                      </div>
                    </Card>
                  )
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
  background: dark ? "#0b1522" : "#fff",
  color: dark ? "#fff" : "#000",
  outline: "none",
  boxSizing: "border-box",
});

const btnPrimary = () => ({
  width: "100%",
  padding: 12,
  borderRadius: 12,
  border: "none",
  background: "#1f5fad",
  color: "white",
  cursor: "pointer",
  marginTop: 16,
  fontWeight: 700,
});

const btnAction = (background) => ({
  padding: "9px 14px",
  borderRadius: 10,
  border: "none",
  background,
  color: "white",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: 14,
  display: "flex",
  alignItems: "center",
  gap: 6,
});

const btnView = () => ({
  padding: "10px 16px",
  borderRadius: 12,
  border: "none",
  background: "#1f5fad",
  color: "white",
  cursor: "pointer",
  fontWeight: 600,
});

const btnAnalyze = () => ({
  padding: "10px 16px",
  borderRadius: 12,
  border: "none",
  background: "#18794e",
  color: "white",
  cursor: "pointer",
  fontWeight: 600,
});
