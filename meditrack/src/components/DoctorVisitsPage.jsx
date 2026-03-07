import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { palette, doctorVisits, visitReasons } from "../data/constants.js";
import { Card, Tag } from "./SharedUI.jsx";

/**
 * DoctorVisitsPage
 * Props: darkMode
 */
export default function DoctorVisitsPage({ darkMode }) {
  const textColor  = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border     = darkMode ? "#334155" : palette.border;
  const bgLight    = darkMode ? "#0f172a" : palette.bg;
  const cardProps  = { darkMode };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 20 }}>

        {/* ── Visit History ──────────────────────────────────────────── */}
        <Card {...cardProps}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: textColor }}>
            🩺 Visit History
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {doctorVisits.map((v, i) => (
              <div
                key={i}
                style={{
                  padding: 14,
                  background: bgLight,
                  borderRadius: 10,
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, color: textColor, fontSize: 14 }}>
                    {v.doctor}
                  </div>
                  <div style={{ color: mutedColor, fontSize: 12 }}>
                    🏥 {v.hospital} &nbsp;•&nbsp; 📅 {v.date}
                  </div>
                  <div style={{ color: mutedColor, fontSize: 12, marginTop: 2 }}>
                    📞 {v.contact}
                  </div>
                </div>
                <Tag color={palette.primary}>{v.reason}</Tag>
              </div>
            ))}
          </div>

          {/* Add Visit Button */}
          <button
            style={{
              marginTop: 16, padding: "10px 24px",
              background: palette.primary, color: "#fff",
              border: "none", borderRadius: 8, fontWeight: 600,
              cursor: "pointer", fontSize: 14,
            }}
          >
            + Log New Visit
          </button>
        </Card>

        {/* ── Analytics ─────────────────────────────────────────────── */}
        <Card {...cardProps}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: textColor }}>
            📊 Visit Analytics
          </div>

          <ResponsiveContainer width="100%" height={200}>
            <PieChart>
              <Pie
                data={visitReasons}
                cx="50%" cy="50%"
                outerRadius={75}
                dataKey="value"
                label={({ name }) => name}
                labelLine
                fontSize={11}
              >
                {visitReasons.map((e, i) => (
                  <Cell key={i} fill={e.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>

          {/* Legend */}
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
            {visitReasons.map((r, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: r.color, display: "inline-block" }} />
                <span style={{ color: textColor }}>{r.name}</span>
                <span style={{ marginLeft: "auto", fontWeight: 700, color: r.color }}>{r.value}x</span>
              </div>
            ))}
          </div>

          {/* Insight */}
          <div
            style={{
              marginTop: 12, padding: 12,
              background: palette.amber + "15",
              borderRadius: 8,
              borderLeft: `3px solid ${palette.amber}`,
              fontSize: 13, color: textColor,
            }}
          >
            💡 <strong>Insight:</strong> Allergy is your most frequent health issue — 3 visits in 6 months. Consider allergy testing.
          </div>
        </Card>
      </div>

      {/* ── Summary Stats ─────────────────────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 16,
        }}
      >
        {[
          { label: "Total Visits",        value: doctorVisits.length, icon: "🩺", color: palette.primary },
          { label: "Unique Doctors",       value: 4,                  icon: "👨‍⚕️", color: palette.teal    },
          { label: "Hospitals Visited",    value: 4,                  icon: "🏥", color: palette.purple  },
          { label: "Most Visited Doctor",  value: "Dr. Priya Sharma", icon: "⭐", color: palette.amber   },
        ].map((s, i) => (
          <Card key={i} {...cardProps} style={{ borderTop: `3px solid ${s.color}`, textAlign: "center" }}>
            <div style={{ fontSize: 26 }}>{s.icon}</div>
            <div style={{ fontSize: 20, fontWeight: 800, color: s.color, marginTop: 6 }}>
              {s.value}
            </div>
            <div style={{ fontSize: 12, color: mutedColor, marginTop: 2 }}>{s.label}</div>
          </Card>
        ))}
      </div>

      {/* ── Frequent Issues ───────────────────────────────────────────── */}
      <Card {...cardProps} style={{ borderLeft: `4px solid ${palette.red}` }}>
        <div style={{ fontWeight: 700, fontSize: 15, color: textColor, marginBottom: 12 }}>
          🔁 Recurring Health Issues
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
          <div style={{ padding: 10, background: palette.red + "10", borderRadius: 8, color: textColor }}>
            🌿 <strong>Allergic Rhinitis</strong> — 3 visits this year. Pattern suggests seasonal triggers (Mar–May, Oct–Nov).
          </div>
          <div style={{ padding: 10, background: palette.purple + "10", borderRadius: 8, color: textColor }}>
            🧠 <strong>Migraine</strong> — 1 visit; monitor for frequency. Avoid known triggers (bright lights, dehydration).
          </div>
          <div style={{ padding: 10, background: palette.primary + "10", borderRadius: 8, color: textColor }}>
            🤧 <strong>Upper Respiratory Infections</strong> — Seasonal pattern. Flu vaccine recommended annually.
          </div>
        </div>
      </Card>

    </div>
  );
}
