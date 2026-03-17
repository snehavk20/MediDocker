import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from "recharts";
import { palette } from "../data/constants.js";
import { Card, Tag } from "./SharedUI.jsx";
const visitReasons = [];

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
            {/* {doctorVisits.map((v, i) => (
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
            ))} */}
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
                // dataKey="value"
                // label={({ name }) => name}
                labelLine
                fontSize={11}
              >
                {/* {visitReasons.map((e, i) => (
                  <Cell key={i} fill={e.color} />
                ))} */}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>

          {/* Legend
          <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 8 }}>
            {visitReasons.map((r, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: r.color, display: "inline-block" }} />
                <span style={{ color: textColor }}>{r.name}</span>
                <span style={{ marginLeft: "auto", fontWeight: 700, color: r.color }}>{r.value}x</span>
              </div>
            ))}
          </div> */}
        </Card>
      </div>

    </div>
  );
}
