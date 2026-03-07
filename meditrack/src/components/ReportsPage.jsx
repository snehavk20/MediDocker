import {
  LineChart, Line, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine,
} from "recharts";
import { palette, bloodReportData, hemoglobinTrend } from "../data/constants.js";
import { Card, Tag, StatusDot } from "./SharedUI.jsx";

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
          🔬 Blood Report Analysis — Feb 2024
        </div>
        <div style={{ color: mutedColor, fontSize: 13, marginBottom: 20 }}>
          Comparison with standard reference ranges
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {bloodReportData.map((item, i) => {
            const status = getStatus(item);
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
                      {item.patient} {item.unit}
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
              {
                label: "🔴 Low Hemoglobin (11.2 g/dL)",
                tips: [
                  "Increase iron-rich foods (spinach, lentils, red meat)",
                  "Avoid tea/coffee immediately after meals",
                  "Consult physician if fatigue or breathlessness persists",
                ],
                color: palette.red,
              },
              {
                label: "🟡 Low Vitamin D (18 ng/mL)",
                tips: [
                  "15 min of morning sunlight daily",
                  "Vit D3 1000 IU supplement recommended",
                  "Repeat test in 3 months",
                ],
                color: palette.amber,
              },
              {
                label: "🟡 Borderline Glucose (102 mg/dL)",
                tips: [
                  "Reduce refined carbs & added sugar",
                  "30 min moderate exercise daily",
                  "Monitor every 3 months",
                ],
                color: palette.amber,
              },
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

        {/* Hemoglobin Trend */}
        <Card {...cardProps}>
          <div style={{ fontWeight: 700, fontSize: 15, color: textColor, marginBottom: 12 }}>
            📈 6-Month Hemoglobin Trend
          </div>
          <ResponsiveContainer width="100%" height={190}>
            <LineChart data={hemoglobinTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke={border} />
              <XAxis dataKey="m" tick={{ fontSize: 11, fill: mutedColor }} />
              <YAxis domain={[10, 14]} tick={{ fontSize: 11, fill: mutedColor }} />
              <Tooltip />
              <ReferenceLine
                y={12}
                stroke={palette.green}
                strokeDasharray="4 4"
                label={{ value: "Min Normal", fill: palette.green, fontSize: 10 }}
              />
              <Line
                type="monotone"
                dataKey="v"
                stroke={palette.red}
                strokeWidth={2.5}
                dot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
          <div
            style={{
              marginTop: 10, fontSize: 12,
              color: palette.red, fontWeight: 600,
            }}
          >
            ⚠️ Consistent downward trend — physician consultation advised
          </div>
        </Card>
      </div>

      {/* ── Doctor-ready Summary ──────────────────────────────────────── */}
      <Card
        {...cardProps}
        style={{ borderLeft: `4px solid ${palette.teal}` }}
      >
        <div style={{ fontWeight: 700, fontSize: 15, color: textColor, marginBottom: 8 }}>
          📋 Doctor-Ready Summary
        </div>
        <div
          style={{
            fontFamily: "monospace",
            fontSize: 12,
            color: textColor,
            lineHeight: 1.8,
            background: darkMode ? "#0f172a" : "#f8fafc",
            padding: 14,
            borderRadius: 8,
          }}
        >
          Patient: Arjun Mehta, 28M, B+<br />
          Report date: Feb 2024<br />
          ──────────────────────────────────<br />
          • Hemoglobin: 11.2 g/dL  [LOW — declining 6 months]<br />
          • Vitamin D: 18 ng/mL    [LOW]<br />
          • Glucose: 102 mg/dL     [BORDERLINE HIGH]<br />
          • WBC / Platelets / Cholesterol: within normal range<br />
          ──────────────────────────────────<br />
          Allergies: Pollen, Dust, Penicillin<br />
          Current Meds: Cetirizine, Amoxicillin, Pantoprazole
        </div>
        <button
          style={{
            marginTop: 12, padding: "8px 20px",
            background: palette.teal, color: "#fff",
            border: "none", borderRadius: 8,
            fontWeight: 600, cursor: "pointer", fontSize: 13,
          }}
        >
          📤 Export Summary (PDF)
        </button>
      </Card>

    </div>
  );
}
