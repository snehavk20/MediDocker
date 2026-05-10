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
} from "recharts";

import { useState } from "react";
import axios from "axios";

import { palette } from "../data/constants.js";
import { Card, Tag, StatusDot } from "./SharedUI.jsx";

export default function ReportsPage({ darkMode }) {

  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border = darkMode ? "#334155" : palette.border;

  const [file, setFile] = useState(null);

  const [reportData, setReportData] = useState([]);

  const [alerts, setAlerts] = useState([]);

  const [summary, setSummary] = useState("");

  const [loading, setLoading] = useState(false);


  const handleAnalyze = async () => {

    if (!file) {
      alert("Please choose report");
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

      setReportData(response.data.parameters || []);

      setAlerts(response.data.alerts || []);

      setSummary(response.data.summary || "");

      setLoading(false);

    } catch (error) {

      console.log(error);

      alert("Error analyzing report");

      setLoading(false);
    }
  };


  const normalCount = reportData.filter(
    (i) => i.status === "normal"
  ).length;

  const abnormalCount = reportData.length - normalCount;

  const pieData = [
    { name: "Normal", value: normalCount },
    { name: "Abnormal", value: abnormalCount },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* Upload */}
      <Card
        darkMode={darkMode}
        style={{
          border: `2px dashed ${border}`,
          textAlign: "center",
        }}
      >

        <div style={{ fontSize: 40 }}>📊</div>

        <div
          style={{
            fontWeight: 700,
            fontSize: 18,
            marginTop: 10,
            color: textColor,
          }}
        >
          Upload CBC Report
        </div>

        <div
          style={{
            color: mutedColor,
            fontSize: 13,
            marginTop: 5,
          }}
        >
          Upload Blood Report Image or PDF
        </div>

        <input
          type="file"
          onChange={(e) => setFile(e.target.files[0])}
          style={{ marginTop: 20 }}
        />

        <button
          onClick={handleAnalyze}
          style={{
            marginTop: 20,
            padding: "10px 24px",
            background: palette.purple,
            color: "#fff",
            border: "none",
            borderRadius: 8,
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          {loading ? "Analyzing..." : "Analyze Report"}
        </button>

      </Card>


      {/* Summary */}
      {summary && (

        <Card darkMode={darkMode}>

          <div
            style={{
              fontWeight: 700,
              fontSize: 16,
              color: textColor,
              marginBottom: 10,
            }}
          >
            AI Summary
          </div>

          <div style={{ color: mutedColor }}>
            {summary}
          </div>

        </Card>
      )}


      {/* Bar Chart */}
      {reportData.length > 0 && (

        <Card darkMode={darkMode}>

          <div
            style={{
              fontWeight: 700,
              fontSize: 16,
              marginBottom: 20,
              color: textColor,
            }}
          >
            CBC Parameter Comparison
          </div>

          <div style={{ width: "100%", height: 350 }}>

            <ResponsiveContainer>

              <BarChart data={reportData}>

                <CartesianGrid strokeDasharray="3 3" />

                <XAxis dataKey="name" />

                <YAxis />

                <Tooltip />

                <Bar dataKey="patient" fill="#8b5cf6" />

              </BarChart>

            </ResponsiveContainer>

          </div>

        </Card>
      )}


      {/* Pie Chart */}
      {reportData.length > 0 && (

        <Card darkMode={darkMode}>

          <div
            style={{
              fontWeight: 700,
              fontSize: 16,
              marginBottom: 20,
              color: textColor,
            }}
          >
            Health Distribution
          </div>

          <div style={{ width: "100%", height: 300 }}>

            <ResponsiveContainer>

              <PieChart>

                <Pie
                  data={pieData}
                  dataKey="value"
                  outerRadius={100}
                  label
                >

                  <Cell fill="#10b981" />

                  <Cell fill="#ef4444" />

                </Pie>

                <Tooltip />

              </PieChart>

            </ResponsiveContainer>

          </div>

        </Card>
      )}


      {/* Parameter Cards */}
      {reportData.length > 0 && (

        <Card darkMode={darkMode}>

          <div
            style={{
              fontWeight: 700,
              fontSize: 16,
              marginBottom: 16,
              color: textColor,
            }}
          >
            Detailed Analysis
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
              gap: 16,
            }}
          >

            {reportData.map((item, index) => {

              const colors = {
                normal: "#10b981",
                low: "#ef4444",
                high: "#f59e0b",
              };

              return (

                <div
                  key={index}
                  style={{
                    border: `1px solid ${border}`,
                    borderRadius: 12,
                    padding: 16,
                  }}
                >

                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      marginBottom: 8,
                    }}
                  >

                    <StatusDot status={item.status} />

                    <strong style={{ color: textColor }}>
                      {item.name}
                    </strong>

                  </div>

                  <div style={{ color: mutedColor }}>
                    Value: {item.patient} {item.unit}
                  </div>

                  <div style={{ color: mutedColor }}>
                    Normal: {item.min} - {item.max}
                  </div>

                  <div style={{ marginTop: 10 }}>

                    <Tag color={colors[item.status]}>
                      {item.status.toUpperCase()}
                    </Tag>

                  </div>

                </div>
              );
            })}
          </div>
        </Card>
      )}


      {/* Alerts */}
      {alerts.length > 0 && (

        <Card darkMode={darkMode}>

          <div
            style={{
              fontWeight: 700,
              fontSize: 16,
              marginBottom: 16,
              color: textColor,
            }}
          >
            Alerts & Precautions
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >

            {alerts.map((alert, index) => (

              <div
                key={index}
                style={{
                  padding: 16,
                  borderRadius: 12,
                  background: "#ef444410",
                }}
              >

                <div
                  style={{
                    fontWeight: 700,
                    color: textColor,
                    marginBottom: 10,
                  }}
                >
                  {alert.label}
                </div>

                <ul style={{ color: mutedColor }}>

                  {alert.tips.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}

                </ul>

              </div>
            ))}

          </div>

        </Card>
      )}

    </div>
  );
}