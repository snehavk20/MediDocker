import { useEffect, useState } from "react";
import axios from "axios";

import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
} from "recharts";

import { palette } from "../data/constants.js";
import { Card } from "./SharedUI.jsx";

export default function ReportsPage({ darkMode }) {
  const token = localStorage.getItem("token");

  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border = darkMode ? "#334155" : palette.border;

  const [file, setFile] = useState(null);
  const [name, setName] = useState("");

  const [reports, setReports] = useState([]);
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);

  // ─── FETCH ─────────────────────────────
  const fetchReports = async () => {
    const res = await axios.get("http://localhost:5000/api/report", {
      headers: { Authorization: `Bearer ${token}` },
    });
    setReports(res.data);
  };

  useEffect(() => {
    fetchReports();
  }, []);

  // ─── UPLOAD ─────────────────────────────
  const handleUpload = async () => {
    if (!file || !name) return alert("Enter name + file");

    setLoading(true);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("name", name);

    await axios.post("http://localhost:5000/api/report/upload", formData, {
      headers: { Authorization: `Bearer ${token}` },
    });

    setFile(null);
    setName("");
    setLoading(false);
    fetchReports();
  };

  // ─── ANALYZE (ON CLICK ONLY) ─────────────
  const handleAnalyze = async (r) => {
    setSelected(r);

    const res = await axios.post(
      "http://localhost:5000/api/report/analyze",
      {
        filePath: r.filePath,
        mimeType: r.mimeType,
      },
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    setSelected((prev) => ({
      ...prev,
      analysis: res.data.analysis,
    }));
  };

  const analysis = selected?.analysis;

  const pieData = analysis
    ? [
        { name: "Normal", value: 60 },
        { name: "Abnormal", value: 40 },
      ]
    : [];

  const COLORS = ["#10b981", "#ef4444"];

  return (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "320px 1fr",
        gap: 20,
        height: "100%",
      }}
    >
      {/* ───────── LEFT PANEL (LIST) ───────── */}
      <div style={{ display: "flex", flexDirection: "column", gap: 15 }}>
        <h2 style={{ color: textColor }}>📄 Reports</h2>

        {/* UPLOAD CARD */}
        <Card darkMode={darkMode}>
          <input
            placeholder="Report Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            style={inputStyle(darkMode)}
          />

          <input
            type="file"
            onChange={(e) => setFile(e.target.files[0])}
            style={{ marginTop: 10 }}
          />

          <button style={btnStyle()} onClick={handleUpload}>
            {loading ? "Uploading..." : "Upload"}
          </button>
        </Card>

        {/* LIST */}
        <Card darkMode={darkMode}>
          <h3 style={{ marginBottom: 10 }}>My Reports</h3>

          {reports.map((r) => (
            <div
              key={r._id}
              onClick={() => handleAnalyze(r)}
              style={{
                padding: 12,
                marginBottom: 10,
                border: `1px solid ${border}`,
                borderRadius: 10,
                cursor: "pointer",
                background:
                  selected?._id === r._id
                    ? darkMode
                      ? "#1e293b"
                      : "#f1f5f9"
                    : "transparent",
              }}
            >
              <div style={{ fontWeight: 600, color: textColor }}>
                {r.fileName}
              </div>

              <div style={{ fontSize: 12, color: mutedColor }}>
                Click to analyze
              </div>
            </div>
          ))}
        </Card>
      </div>

      {/* ───────── RIGHT PANEL (VIEWER) ───────── */}
      <div style={{ display: "flex", flexDirection: "column", gap: 15 }}>
        {!selected ? (
          <Card darkMode={darkMode}>
            <h3 style={{ color: textColor }}>Select a report</h3>
            <p style={{ color: mutedColor }}>
              Click on a report to view AI analysis
            </p>
          </Card>
        ) : (
          <>
            {/* HEADER */}
            <Card darkMode={darkMode}>
              <h2 style={{ color: textColor }}>{selected.fileName}</h2>
              <p style={{ color: mutedColor }}>
                AI analysis appears here after processing
              </p>
            </Card>

            {/* SUMMARY */}
            {analysis && (
              <Card darkMode={darkMode}>
                <h3>🧠 Summary</h3>
                <p style={{ color: textColor }}>{analysis.summary}</p>
              </Card>
            )}

            {/* CHART */}
            {analysis && (
              <Card darkMode={darkMode}>
                <h3>📊 Overview</h3>

                <ResponsiveContainer width="100%" height={250}>
                  <PieChart>
                    <Pie data={pieData} dataKey="value" outerRadius={90}>
                      {pieData.map((_, i) => (
                        <Cell key={i} fill={COLORS[i]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </Card>
            )}

            {/* RAW INSIGHTS */}
            {analysis && (
              <Card darkMode={darkMode}>
                <h3>⚡ Risk Level</h3>
                <p>{analysis.riskLevel}</p>
              </Card>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ───────── STYLES ─────────
const inputStyle = (dark) => ({
  width: "100%",
  padding: 10,
  borderRadius: 8,
  border: "1px solid #ccc",
  marginBottom: 10,
  background: dark ? "#0f172a" : "#fff",
  color: dark ? "#fff" : "#000",
});

const btnStyle = () => ({
  width: "100%",
  padding: 10,
  borderRadius: 8,
  border: "none",
  background: "#2563eb",
  color: "white",
  cursor: "pointer",
  marginTop: 10,
});