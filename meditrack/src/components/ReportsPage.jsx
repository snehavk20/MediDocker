import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { palette } from "../data/constants.js";
import { Card, Tag, StatusDot } from "./SharedUI.jsx";

const bloodReportData = [];
const status = "normal";

function getStatus(item) {
  if (item.patient < item.min) return "low";
  if (item.patient > item.max) return "high";
  return "normal";
}

/**
 * ReportsPage
 * Props: darkMode
 */
export default function ReportsPage({ darkMode }) {
  const textColor  = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border     = darkMode ? "#334155" : palette.border;
  const cardProps  = { darkMode };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* ── Upload ───────────────────────────────────────────────────── */}
      <Card
        {...cardProps}
        style={{ border: `2px dashed ${border}`, textAlign: "center", padding: 32 }}
      >
        <div style={{ fontSize: 40 }}>📊</div>
        <div style={{ fontWeight: 700, fontSize: 17, color: textColor, marginTop: 8 }}>
          Upload Medical Report
        </div>
        <div style={{ color: mutedColor, fontSize: 13, marginTop: 4 }}>
          Blood Report, MRI, X-Ray, Urine Test, etc. (PDF / Image)
        </div>
        <button
          style={{
            marginTop: 14, padding: "10px 28px",
            background: palette.purple, color: "#fff",
            border: "none", borderRadius: 8, fontWeight: 600,
            cursor: "pointer", fontSize: 14,
          }}
        >
          📁 Upload &amp; Analyze Report
        </button>
      </Card>

      {/* ── Blood Report Bars ─────────────────────────────────────────── */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4, color: textColor }}>
          🔬 Blood Report Analysis —
        </div>
        <div style={{ color: mutedColor, fontSize: 13, marginBottom: 20 }}>
          Comparison with standard reference ranges
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {bloodReportData.map((item, i) => {
            // const status = getStatus(item);
            const barPct = Math.max(5, Math.min(95, (item.patient / item.max) * 80));
            const statusColors = {
              low: palette.red, high: palette.amber, normal: palette.green,
            };

            return (
              <div key={i}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: 4,
                    fontSize: 13,
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <span
                    style={{
                      fontWeight: 600,
                      color: textColor,
                      display: "flex",
                      alignItems: "center",
                    }}
                  >
                    <StatusDot status={status} />
                    {item.name}
                  </span>

                  <div
                    style={{
                      display: "flex",
                      gap: 12,
                      alignItems: "center",
                      flexWrap: "wrap",
                    }}
                  >
                    <span style={{ color: mutedColor, fontSize: 12 }}>
                      Normal: {item.min}–{item.max} {item.unit}
                    </span>
                    <span
                      style={{
                        fontWeight: 700,
                        color: statusColors[status],
                      }}
                    >
                      {/* {item.patient} {item.unit} */}
                    </span>
                    <Tag color={statusColors[status]}>{status.toUpperCase()}</Tag>
                  </div>
                </div>

                {/* Progress bar */}
                <div
                  style={{
                    height: 8,
                    background: border,
                    borderRadius: 4,
                    overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%",
                      borderRadius: 4,
                      width: `${barPct}%`,
                      background: statusColors[status],
                      transition: "width 0.8s ease",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* ── Alerts + Trend ────────────────────────────────────────────── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>

        {/* Alert Panel */}
        <Card {...cardProps} style={{ borderLeft: `4px solid ${palette.red}` }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: textColor, marginBottom: 12 }}>
            🚨 Alerts &amp; Precautions
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {[
              // {
              //   label: "🔴 Low Hemoglobin (11.2 g/dL)",
              //   tips: [
              //     "Increase iron-rich foods (spinach, lentils, red meat)",
              //     "Avoid tea/coffee immediately after meals",
              //     "Consult physician if fatigue or breathlessness persists",
              //   ],
              //   color: palette.red,
              // },
              // {
              //   label: "🟡 Low Vitamin D (18 ng/mL)",
              //   tips: [
              //     "15 min of morning sunlight daily",
              //     "Vit D3 1000 IU supplement recommended",
              //     "Repeat test in 3 months",
              //   ],
              //   color: palette.amber,
              // },
              // {
              //   label: "🟡 Borderline Glucose (102 mg/dL)",
              //   tips: [
              //     "Reduce refined carbs & added sugar",
              //     "30 min moderate exercise daily",
              //     "Monitor every 3 months",
              //   ],
              //   color: palette.amber,
              // },
            ].map((alert, i) => (
              <div
                key={i}
                style={{
                  padding: 12,
                  background: alert.color + "10",
                  borderRadius: 8,
                  fontSize: 13,
                  color: textColor,
                }}
              >
                <strong>{alert.label}</strong>
                <ul style={{ margin: "6px 0 0 16px", padding: 0 }}>
                  {alert.tips.map((t, j) => (
                    <li key={j} style={{ marginBottom: 2 }}>{t}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
