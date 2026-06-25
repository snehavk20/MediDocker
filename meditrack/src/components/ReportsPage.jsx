import { useEffect, useState } from "react";

import axios from "axios";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from "recharts";

import { palette } from "../data/constants.js";

import { Card } from "./SharedUI.jsx";

export default function ReportsPage({ darkMode }) {
  const token = localStorage.getItem("token");

  const textColor = darkMode ? "#e2e8f0" : palette.text;

  const mutedColor = darkMode
    ? "#94a3b8"
    : palette.textMuted;

  const border = darkMode
    ? "#334155"
    : palette.border;

  const cardBg = darkMode
    ? "#111827"
    : "#ffffff";

  const [file, setFile] = useState(null);

  const [name, setName] = useState("");

  const [reports, setReports] = useState([]);

  const [selected, setSelected] = useState(null);
  const [imageUrl, setImageUrl] = useState(null);

  const [loading, setLoading] = useState(false);

  const [analyzingId, setAnalyzingId] =
    useState(null);

  // ───────────────── FETCH REPORTS ─────────────────
  const fetchReports = async () => {
    try {
      const res = await axios.get(
        "http://localhost:5000/api/report",
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setReports(res.data);
    } catch (err) {
      console.log(err);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  // ───────────────── UPLOAD ─────────────────
  const handleUpload = async () => {
    if (!file || !name) {
      return alert(
        "Enter report name and choose file"
      );
    }

    try {
      setLoading(true);

      const formData = new FormData();

      formData.append("file", file);

      formData.append("name", name);

      await axios.post(
        "http://localhost:5000/api/report/upload",
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setFile(null);

      setName("");

      fetchReports();
    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  };

  // ───────────────── ANALYZE ─────────────────
  const fetchImage = async (reportId) => {

  try {

    const res = await axios.get(
      `http://localhost:5000/api/report/view/${reportId}`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
        responseType: "blob",
      }
    );

    const url = URL.createObjectURL(
      res.data
    );

    setImageUrl(url);

  } catch (err) {

    console.log(err);

    alert("Unable to load report");

  }

};
  const handleAnalyze = async (report) => {
    try {
      setAnalyzingId(report._id);

      setSelected({
        ...report,
        analysis: null,
      });

      const res = await axios.post(
        "http://localhost:5000/api/report/analyze",
        {
          reportId: report._id,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const safeAnalysis = {
        summary:
          res.data.analysis?.summary ||
          "No summary available",

        riskLevel:
          res.data.analysis?.riskLevel ||
          "Unknown",

        possibleConditions: Array.isArray(
          res.data.analysis
            ?.possibleConditions
        )
          ? res.data.analysis
              .possibleConditions
          : [],

        alerts: Array.isArray(
          res.data.analysis?.alerts
        )
          ? res.data.analysis.alerts
          : [],
      };

      setSelected({
        ...report,

        analysis: safeAnalysis,
      });
    } catch (err) {
      console.log(err);

      alert("Analysis failed");
    } finally {
      setAnalyzingId(null);
    }
  };

  const analysis = selected?.analysis;

  // SAMPLE GRAPH DATA
  const parameterData = [
    {
      name: "Hemoglobin",
      expected: 14,
      user: 11,
    },
    {
      name: "WBC",
      expected: 8000,
      user: 12000,
    },
    {
      name: "Sugar",
      expected: 100,
      user: 160,
    },
    {
      name: "Platelets",
      expected: 250000,
      user: 180000,
    },
  ];

  return (
    <>
      {/* SPINNER */}
      <style>
        {`
          @keyframes spin {
            0% {
              transform: rotate(0deg);
            }

            100% {
              transform: rotate(360deg);
            }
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
        {/* ───────── TOP SECTION ───────── */}
        <div
          style={{
            display: "grid",

            gridTemplateColumns:
              "350px 1fr",

            gap: 20,
          }}
        >
          {/* UPLOAD CARD */}
          <Card darkMode={darkMode}>
            <div
              style={{
                padding: 10,
              }}
            >
              <h2
                style={{
                  color: textColor,
                  marginBottom: 20,
                }}
              >
                📄 Upload Report
              </h2>

              <input
                placeholder="Report Name"
                value={name}
                onChange={(e) =>
                  setName(e.target.value)
                }
                style={inputStyle(darkMode)}
              />

              <input
                type="file"
                onChange={(e) =>
                  setFile(e.target.files[0])
                }
                style={{
                  marginTop: 10,
                  color: textColor,
                }}
              />

              <button
                style={btnPrimary()}
                onClick={handleUpload}
              >
                {loading
                  ? "Uploading..."
                  : "Upload Report"}
              </button>
            </div>
          </Card>

          {/* REPORT LIST */}
          <Card darkMode={darkMode}>
            <div
              style={{
                padding: 10,
              }}
            >
              <h2
                style={{
                  color: textColor,
                  marginBottom: 20,
                }}
              >
                🗂 My Reports
              </h2>

              {reports.length === 0 && (
                <p
                  style={{
                    color: mutedColor,
                  }}
                >
                  No reports uploaded
                </p>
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
                      {r.fileName}
                    </div>

                    <div
                      style={{
                        display: "flex",

                        gap: 10,
                      }}
                    >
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

                          opacity:
                            analyzingId ===
                            r._id
                              ? 0.7
                              : 1,
                        }}
                        disabled={
                          analyzingId ===
                          r._id
                        }
                        onClick={() =>
                          handleAnalyze(r)
                        }
                      >
                        {analyzingId ===
                        r._id ? (
                          <div
                            style={{
                              display:
                                "flex",

                              alignItems:
                                "center",

                              gap: 8,
                            }}
                          >
                            <div
                              style={{
                                width: 14,

                                height: 14,

                                border:
                                  "2px solid white",

                                borderTop:
                                  "2px solid transparent",

                                borderRadius:
                                  "50%",

                                animation:
                                  "spin 1s linear infinite",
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

        {/* ───────── BOTTOM SECTION ───────── */}
        {!selected ? (
          <Card darkMode={darkMode}>
            <div
              style={{
                padding: 30,
                textAlign: "center",
              }}
            >
              <h2
                style={{
                  color: textColor,
                }}
              >
                Select a Report
              </h2>

              <p
                style={{
                  color: mutedColor,
                }}
              >
                View uploaded reports and
                AI analysis here
              </p>
            </div>
          </Card>
        ) : (
          <>
            {/* REPORT IMAGE */}
            <Card darkMode={darkMode}>
              <div
                style={{
                  padding: 20,
                }}
              >
                <h2
                  style={{
                    color: textColor,
                    marginBottom: 20,
                  }}
                >
                  📷 {selected.fileName}
                </h2>
  

                <img
                  src={imageUrl}
  alt="report"
  style={{
    width: "100%",
    maxHeight: 650,
    objectFit: "contain",
    borderRadius: 18,
    background: darkMode
      ? "#0f172a"
      : "#f8fafc",
    padding: 10,
  }}
/>
                
              </div>
            </Card>

            {/* SUMMARY */}
            {analysis && (
              <Card darkMode={darkMode}>
                <div
                  style={{
                    padding: 20,
                  }}
                >
                  <h2
                    style={{
                      color: textColor,
                      marginBottom: 16,
                    }}
                  >
                    🧠 AI Medical Summary
                  </h2>

                  <div
                    style={{
                      lineHeight: 1.8,

                      color: textColor,

                      fontSize: 15,
                    }}
                  >
                    {analysis.summary}
                  </div>
                </div>
              </Card>
            )}

            {/* RISK */}
            {analysis && (
              <Card darkMode={darkMode}>
                <div
                  style={{
                    padding: 20,
                  }}
                >
                  <h2
                    style={{
                      color: textColor,
                      marginBottom: 20,
                    }}
                  >
                    ⚠️ Risk Level
                  </h2>

                  <div
                    style={{
                      display: "inline-flex",

                      padding: "10px 18px",

                      borderRadius: 999,

                      background:
                        analysis.riskLevel ===
                        "High"
                          ? "#fee2e2"
                          : "#dcfce7",

                      color:
                        analysis.riskLevel ===
                        "High"
                          ? "#dc2626"
                          : "#16a34a",

                      fontWeight: 700,
                    }}
                  >
                    {analysis.riskLevel}
                  </div>
                </div>
              </Card>
            )}

            {/* BAR GRAPH */}
            {analysis && (
              <Card darkMode={darkMode}>
                <div
                  style={{
                    padding: 20,
                  }}
                >
                  <h2
                    style={{
                      color: textColor,
                      marginBottom: 20,
                    }}
                  >
                    📊 Health Parameters
                  </h2>

                  <ResponsiveContainer
                    width="100%"
                    height={350}
                  >
                    <BarChart
                      data={parameterData}
                    >
                      <CartesianGrid strokeDasharray="3 3" />

                      <XAxis dataKey="name" />

                      <YAxis />

                      <Tooltip />

                      <Legend />

                      <Bar
                        dataKey="expected"
                        fill="#22c55e"
                        radius={[6, 6, 0, 0]}
                      />

                      <Bar
                        dataKey="user"
                        fill="#ef4444"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            )}

            {/* CONDITIONS */}
            {analysis
              ?.possibleConditions
              ?.length > 0 && (
              <Card darkMode={darkMode}>
                <div
                  style={{
                    padding: 20,
                  }}
                >
                  <h2
                    style={{
                      color: textColor,
                      marginBottom: 16,
                    }}
                  >
                    🩺 Possible Conditions
                  </h2>

                  <div
                    style={{
                      display: "flex",

                      flexWrap: "wrap",

                      gap: 10,
                    }}
                  >
                    {analysis.possibleConditions.map(
                      (c, i) => (
                        <div
                          key={i}
                          style={{
                            padding:
                              "8px 14px",

                            borderRadius: 999,

                            background:
                              darkMode
                                ? "#1e293b"
                                : "#eff6ff",

                            color:
                              textColor,
                          }}
                        >
                          {c}
                        </div>
                      )
                    )}
                  </div>
                </div>
              </Card>
            )}

            {/* ALERTS */}
            {analysis?.alerts?.length >
              0 && (
              <Card darkMode={darkMode}>
                <div
                  style={{
                    padding: 20,
                  }}
                >
                  <h2
                    style={{
                      color: textColor,
                      marginBottom: 16,
                    }}
                  >
                    🚨 Alerts
                  </h2>

                  <div
                    style={{
                      display: "flex",

                      flexDirection:
                        "column",

                      gap: 12,
                    }}
                  >
                    {analysis.alerts.map(
                      (a, i) => (
                        <div
                          key={i}
                          style={{
                            padding: 14,

                            borderRadius: 14,

                            background:
                              darkMode
                                ? "#3f1d1d"
                                : "#fef2f2",

                            color: darkMode
                              ? "#fecaca"
                              : "#dc2626",
                          }}
                        >
                          ⚠️ {a}
                        </div>
                      )
                    )}
                  </div>
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </>
  );
}

// ───────────────── STYLES ─────────────────

const inputStyle = (dark) => ({
  width: "100%",

  padding: 12,

  borderRadius: 12,

  border: "1px solid #cbd5e1",

  marginBottom: 12,

  background: dark ? "#0f172a" : "#fff",

  color: dark ? "#fff" : "#000",

  outline: "none",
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