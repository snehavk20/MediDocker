import {
  RadarChart, Radar, PolarGrid, PolarAngleAxis,
  ResponsiveContainer, Tooltip,
} from "recharts";
import { palette, healthInsights } from "../data/constants.js";
import { Card, Tag } from "./SharedUI.jsx";

const radarData = [
  { subject: "Nutrition",   score: 65 },
  { subject: "Fitness",     score: 78 },
  { subject: "Mental",      score: 80 },
  { subject: "Immunity",    score: 60 },
  { subject: "Hydration",   score: 72 },
  { subject: "Sleep",       score: 68 },
];

const riskFactors = [
  { factor: "Anemia Risk",       level: 75, color: palette.red    },
  { factor: "Diabetes Risk",     level: 30, color: palette.amber  },
  { factor: "Respiratory Risk",  level: 55, color: palette.purple },
  { factor: "Cardiovascular",    level: 20, color: palette.green  },
];

/**
 * HealthInsightsPage
 * Props: darkMode
 */
export default function HealthInsightsPage({ darkMode }) {
  const textColor  = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border     = darkMode ? "#334155" : palette.border;
  const cardProps  = { darkMode };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <Card
        {...cardProps}
        style={{ background: "linear-gradient(135deg, #1e293b, #0f172a)", border: "none" }}
      >
        <div style={{ color: "#94a3b8", fontSize: 13, fontWeight: 600 }}>
          AI-POWERED HEALTH INSIGHTS
        </div>
        <div style={{ color: "#fff", fontSize: 24, fontWeight: 800, marginTop: 4 }}>
          Your Personal Health Intelligence 🧠
        </div>
        <div style={{ color: "#64748b", fontSize: 13, marginTop: 6 }}>
          Based on your reports, prescriptions, visit history, and trends.
          Updated: Feb 2024.
        </div>
      </Card>

      {/* ── Insight Cards ─────────────────────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 16,
        }}
      >
        {healthInsights.map((ins, i) => (
          <Card key={i} {...cardProps} style={{ borderTop: `3px solid ${ins.color}` }}>
            <div style={{ fontSize: 28 }}>{ins.icon}</div>
            <div style={{ fontWeight: 700, fontSize: 14, color: textColor, marginTop: 8 }}>
              {ins.title}
            </div>
            <div style={{ fontSize: 12, color: mutedColor, marginTop: 6, lineHeight: 1.6 }}>
              {ins.desc}
            </div>
            <div style={{ marginTop: 12 }}>
              <Tag color={ins.color}>{ins.urgency} Priority</Tag>
            </div>
          </Card>
        ))}
      </div>

      {/* ── Radar + Risk ─────────────────────────────────────────────── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>

        {/* Radar chart */}
        <Card {...cardProps}>
          <div style={{ fontWeight: 700, fontSize: 15, color: textColor, marginBottom: 16 }}>
            🕸️ Health Dimension Radar
          </div>
          <ResponsiveContainer width="100%" height={240}>
            <RadarChart data={radarData}>
              <PolarGrid stroke={border} />
              <PolarAngleAxis
                dataKey="subject"
                tick={{ fontSize: 11, fill: mutedColor }}
              />
              <Radar
                name="Score"
                dataKey="score"
                stroke={palette.primary}
                fill={palette.primary}
                fillOpacity={0.3}
              />
              <Tooltip />
            </RadarChart>
          </ResponsiveContainer>
        </Card>

        {/* Risk factors */}
        <Card {...cardProps}>
          <div style={{ fontWeight: 700, fontSize: 15, color: textColor, marginBottom: 16 }}>
            ⚠️ Risk Factor Assessment
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {riskFactors.map((r, i) => (
              <div key={i}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 13,
                    marginBottom: 4,
                  }}
                >
                  <span style={{ fontWeight: 600, color: textColor }}>{r.factor}</span>
                  <span style={{ color: r.color, fontWeight: 700 }}>{r.level}%</span>
                </div>
                <div
                  style={{
                    height: 8, background: border,
                    borderRadius: 4, overflow: "hidden",
                  }}
                >
                  <div
                    style={{
                      height: "100%", borderRadius: 4,
                      width: `${r.level}%`,
                      background: r.color,
                      transition: "width 0.8s ease",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div
            style={{
              marginTop: 16, padding: 12,
              background: palette.primary + "10",
              borderRadius: 8, fontSize: 12,
              color: textColor, lineHeight: 1.6,
            }}
          >
            💡 Risk scores are estimated from lab values, visit patterns, and BMI. Consult a physician for clinical assessment.
          </div>
        </Card>
      </div>

      {/* ── Action Plan ───────────────────────────────────────────────── */}
      <Card
        {...cardProps}
        style={{ borderLeft: `4px solid ${palette.teal}` }}
      >
        <div style={{ fontWeight: 700, fontSize: 15, color: textColor, marginBottom: 14 }}>
          📋 Recommended Action Plan
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 12,
          }}
        >
          {[
            { priority: "This Week",   actions: ["Start iron-rich diet", "15 min morning sun for Vit D"], color: palette.red    },
            { priority: "This Month",  actions: ["Book allergy test", "Track glucose fasting weekly"],    color: palette.amber  },
            { priority: "This Quarter",actions: ["Repeat blood panel (May)", "Consider immunotherapy"],  color: palette.primary},
          ].map((block, i) => (
            <div
              key={i}
              style={{
                padding: 14,
                background: block.color + "10",
                borderRadius: 10,
                borderTop: `2px solid ${block.color}`,
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 13, color: block.color, marginBottom: 8 }}>
                {block.priority}
              </div>
              {block.actions.map((a, j) => (
                <div key={j} style={{ fontSize: 12, color: textColor, marginBottom: 4 }}>
                  • {a}
                </div>
              ))}
            </div>
          ))}
        </div>
      </Card>

    </div>
  );
}
