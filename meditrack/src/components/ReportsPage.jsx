import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
} from "recharts";

import { useState } from "react";

import axios from "axios";

import { palette } from "../data/constants.js";

import {
  Card,
  Tag,
  StatusDot,
} from "./SharedUI.jsx";

export default function ReportsPage({ darkMode }) {

  const textColor =
    darkMode ? "#e2e8f0" : palette.text;

  const mutedColor =
    darkMode ? "#94a3b8" : palette.textMuted;

  const border =
    darkMode ? "#334155" : palette.border;

  /* STATES */

  const [file, setFile] = useState(null);

  const [reportData, setReportData] =
    useState([]);

  const [alerts, setAlerts] =
    useState([]);

  const [summary, setSummary] =
    useState("");

  const [riskLevel, setRiskLevel] =
    useState("");

  const [possibleConditions,
    setPossibleConditions] = useState([]);

  const [loading, setLoading] =
    useState(false);

  /* ANALYZE REPORT */

  const handleAnalyze = async () => {

    if (!file) {

      alert("Please upload CBC report");

      return;
    }

    try {

      setLoading(true);

      const formData = new FormData();

      formData.append("file", file);

      const response = await axios.post(
        "http://localhost:5000/api/report/analyze",
        formData
      );

      setReportData(
        response.data.parameters || []
      );

      setAlerts(
        response.data.alerts || []
      );

      setSummary(
        response.data.summary || ""
      );

      setRiskLevel(
        response.data.riskLevel || ""
      );

      setPossibleConditions(
        response.data.possibleConditions || []
      );

      setLoading(false);

    } catch (error) {

      console.log(error);

      alert("Error analyzing CBC report");

      setLoading(false);
    }
  };

  /* COUNTS */

  const normalCount =
    reportData.filter(
      (i) => i.status === "normal"
    ).length;

  const abnormalCount =
    reportData.length - normalCount;

  /* PIE DATA */

  const pieData = [
    {
      name: "Normal",
      value: normalCount,
    },
    {
      name: "Abnormal",
      value: abnormalCount,
    },
  ];

  /* COMPARISON DATA */

  const comparisonData =
    reportData.map((item) => ({

      name: item.name,

      patient: item.patient,

      expectedAverage:
        (item.min + item.max) / 2,

      expectedMin: item.min,

      expectedMax: item.max,

    }));

  /* COLORS */

  const COLORS = [
    "#10b981",
    "#ef4444",
  ];

  const statusColors = {
    normal: "#10b981",
    low: "#ef4444",
    high: "#f59e0b",
  };

  return (

    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >

      {/* UPLOAD */}

      <Card
        darkMode={darkMode}
        style={{
          border:
            `2px dashed ${border}`,
          textAlign: "center",
          padding: 40,
        }}
      >

        <div style={{ fontSize: 50 }}>
          🩸
        </div>

        <div
          style={{
            fontWeight: 700,
            fontSize: 20,
            marginTop: 12,
            color: textColor,
          }}
        >
          Upload CBC Report
        </div>

        <div
          style={{
            color: mutedColor,
            fontSize: 14,
            marginTop: 5,
          }}
        >
          Upload PDF / Image
        </div>

        {/* FILE */}

        {
          file && (

            <div
              style={{
                marginTop: 12,
                color: palette.primary,
                fontWeight: 600,
              }}
            >
              {file.name}
            </div>

          )
        }

        {/* BUTTONS */}

        <div
          style={{
            marginTop: 20,
            display: "flex",
            justifyContent: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >

          <label
            style={{
              padding: "10px 22px",
              background:
                palette.primary,
              color: "#fff",
              borderRadius: 8,
              cursor: "pointer",
              fontWeight: 600,
            }}
          >
            📁 Choose File

            <input
              hidden
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              onChange={(e) =>
                setFile(
                  e.target.files[0]
                )
              }
            />
          </label>

          <button
            onClick={handleAnalyze}
            style={{
              padding: "10px 22px",
              background:
                palette.purple,
              color: "#fff",
              border: "none",
              borderRadius: 8,
              cursor: "pointer",
              fontWeight: 700,
            }}
          >
            {
              loading
                ? "Analyzing..."
                : "🤖 Analyze CBC"
            }
          </button>

        </div>

      </Card>

      {/* SUMMARY */}

      {
        summary && (

          <Card darkMode={darkMode}>

            <div
              style={{
                display: "flex",
                justifyContent:
                  "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
                marginBottom: 18,
              }}
            >

              <div
                style={{
                  fontWeight: 700,
                  fontSize: 20,
                  color: textColor,
                }}
              >
                🤖 AI CBC Summary
              </div>

              <Tag
                color={
                  riskLevel === "High"
                    ? "#ef4444"
                    : riskLevel === "Medium"
                    ? "#f59e0b"
                    : "#10b981"
                }
              >
                {riskLevel} Risk
              </Tag>

            </div>

            <div
              style={{
                color: mutedColor,
                lineHeight: 1.9,
                fontSize: 15,
              }}
            >
              {summary}
            </div>

            {/* CONDITIONS */}

            {
              possibleConditions.length > 0 && (

                <div
                  style={{
                    marginTop: 18,
                    display: "flex",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >

                  {
                    possibleConditions.map(
                      (condition, index) => (

                        <Tag
                          key={index}
                          color={palette.purple}
                        >
                          {condition}
                        </Tag>

                      )
                    )
                  }

                </div>
              )
            }

          </Card>
        )
      }

      {/* OVERVIEW */}

      {
        reportData.length > 0 && (

          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit,minmax(220px,1fr))",
              gap: 16,
            }}
          >

            <Card darkMode={darkMode}>

              <div
                style={{
                  color: mutedColor,
                }}
              >
                Total Parameters
              </div>

              <div
                style={{
                  fontSize: 32,
                  fontWeight: 700,
                  color: textColor,
                  marginTop: 10,
                }}
              >
                {reportData.length}
              </div>

            </Card>

            <Card darkMode={darkMode}>

              <div
                style={{
                  color: mutedColor,
                }}
              >
                Normal Parameters
              </div>

              <div
                style={{
                  fontSize: 32,
                  fontWeight: 700,
                  color: "#10b981",
                  marginTop: 10,
                }}
              >
                {normalCount}
              </div>

            </Card>

            <Card darkMode={darkMode}>

              <div
                style={{
                  color: mutedColor,
                }}
              >
                Abnormal Parameters
              </div>

              <div
                style={{
                  fontSize: 32,
                  fontWeight: 700,
                  color: "#ef4444",
                  marginTop: 10,
                }}
              >
                {abnormalCount}
              </div>

            </Card>

          </div>
        )
      }

      {/* CHARTS */}

      {
        reportData.length > 0 && (

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 20,
            }}
          >

            {/* BAR CHART */}

            <Card darkMode={darkMode}>

              <div
                style={{
                  fontWeight: 700,
                  fontSize: 18,
                  marginBottom: 20,
                  color: textColor,
                }}
              >
                📊 Patient vs Expected CBC
              </div>

              <div
                style={{
                  width: "100%",
                  height: 420,
                }}
              >

                <ResponsiveContainer>

                  <BarChart
                    data={comparisonData}
                  >

                    <CartesianGrid
                      strokeDasharray="3 3"
                    />

                    <XAxis
                      dataKey="name"
                    />

                    <YAxis />

                    <Tooltip />

                    <Legend />

                    <Bar
                      dataKey="patient"
                      fill="#8b5cf6"
                      name="Patient"
                    />

                    <Bar
                      dataKey="expectedAverage"
                      fill="#10b981"
                      name="Expected"
                    />

                  </BarChart>

                </ResponsiveContainer>

              </div>

            </Card>

            {/* TREND */}

            <Card darkMode={darkMode}>

              <div
                style={{
                  fontWeight: 700,
                  fontSize: 18,
                  marginBottom: 20,
                  color: textColor,
                }}
              >
                📈 CBC Trend Comparison
              </div>

              <div
                style={{
                  width: "100%",
                  height: 420,
                }}
              >

                <ResponsiveContainer>

                  <LineChart
                    data={comparisonData}
                  >

                    <CartesianGrid
                      strokeDasharray="3 3"
                    />

                    <XAxis
                      dataKey="name"
                    />

                    <YAxis />

                    <Tooltip />

                    <Legend />

                    <Line
                      type="monotone"
                      dataKey="patient"
                      stroke="#8b5cf6"
                      strokeWidth={4}
                      name="Patient"
                    />

                    <Line
                      type="monotone"
                      dataKey="expectedAverage"
                      stroke="#10b981"
                      strokeWidth={4}
                      name="Expected"
                    />

                  </LineChart>

                </ResponsiveContainer>

              </div>

            </Card>



            {/* PIE */}

            <Card darkMode={darkMode}>

              <div
                style={{
                  fontWeight: 700,
                  fontSize: 18,
                  marginBottom: 20,
                  color: textColor,
                }}
              >
                🧬 CBC Health Distribution
              </div>

              <div
                style={{
                  width: "100%",
                  height: 350,
                }}
              >

                <ResponsiveContainer>

                  <PieChart>

                    <Pie
                      data={pieData}
                      dataKey="value"
                      outerRadius={120}
                      label
                    >

                      {
                        pieData.map(
                          (entry, index) => (

                            <Cell
                              key={index}
                              fill={
                                COLORS[index]
                              }
                            />

                          )
                        )
                      }

                    </Pie>

                    <Tooltip />

                    <Legend />

                  </PieChart>

                </ResponsiveContainer>

              </div>

            </Card>

          </div>
        )
      }

      {/* DETAILED ANALYSIS */}

      {
        reportData.length > 0 && (

          <Card darkMode={darkMode}>

            <div
              style={{
                fontWeight: 700,
                fontSize: 18,
                marginBottom: 20,
                color: textColor,
              }}
            >
              🔬 Detailed Parameter Analysis
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fit,minmax(240px,1fr))",
                gap: 16,
              }}
            >

              {
                reportData.map(
                  (item, index) => (

                    <div
                      key={index}
                      style={{
                        border:
                          `1px solid ${border}`,
                        borderRadius: 14,
                        padding: 18,
                      }}
                    >

                      <div
                        style={{
                          display: "flex",
                          justifyContent:
                            "space-between",
                          alignItems: "center",
                          marginBottom: 12,
                        }}
                      >

                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >

                          <StatusDot
                            status={
                              item.status
                            }
                          />

                          <strong
                            style={{
                              color:
                                textColor,
                            }}
                          >
                            {item.name}
                          </strong>

                        </div>

                        <Tag
                          color={
                            statusColors[
                            item.status
                            ]
                          }
                        >
                          {
                            item.status
                              .toUpperCase()
                          }
                        </Tag>

                      </div>

                      <div
                        style={{
                          color:
                            mutedColor,
                          marginBottom: 8,
                        }}
                      >
                        Patient:
                        {" "}
                        <strong>
                          {item.patient}
                          {" "}
                          {item.unit}
                        </strong>
                      </div>

                      <div
                        style={{
                          color:
                            mutedColor,
                        }}
                      >
                        Expected:
                        {" "}
                        {item.min}
                        {" - "}
                        {item.max}
                        {" "}
                        {item.unit}
                      </div>

                    </div>

                  )
                )
              }

            </div>

          </Card>
        )
      }

      {/* ALERTS */}

      {
        alerts.length > 0 && (

          <Card darkMode={darkMode}>

            <div
              style={{
                fontWeight: 700,
                fontSize: 18,
                marginBottom: 20,
                color: textColor,
              }}
            >
              🚨 Alerts & Precautions
            </div>

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 16,
              }}
            >

              {
                alerts.map(
                  (alert, index) => (

                    <div
                      key={index}
                      style={{
                        padding: 18,
                        borderRadius: 14,
                        background:
                          "#ef444410",
                        border:
                          "1px solid #ef444430",
                      }}
                    >

                      <div
                        style={{
                          fontWeight: 700,
                          marginBottom: 12,
                          color:
                            textColor,
                        }}
                      >
                        {alert.label}
                      </div>

                      <ul
                        style={{
                          color:
                            mutedColor,
                          paddingLeft: 20,
                          lineHeight: 1.8,
                        }}
                      >

                        {
                          alert.tips.map(
                            (tip, i) => (

                              <li key={i}>
                                {tip}
                              </li>

                            )
                          )
                        }

                      </ul>

                    </div>

                  )
                )
              }

            </div>

          </Card>
        )
      }

    </div>
  );
}