import { palette, prescriptions } from "../data/constants.js";
import { Card, Tag } from "./SharedUI.jsx";

/**
 * PrescriptionsPage
 * Props: darkMode
 */
export default function PrescriptionsPage({ darkMode }) {
  const textColor  = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border     = darkMode ? "#334155" : palette.border;
  const bgLight    = darkMode ? "#0f172a"  : palette.bg;
  const cardProps  = { darkMode };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* ── Upload ───────────────────────────────────────────────────── */}
      <Card
        {...cardProps}
        style={{ border: `2px dashed ${border}`, textAlign: "center", padding: 40 }}
      >
        <div style={{ fontSize: 48 }}>📄</div>
        <div style={{ fontWeight: 700, fontSize: 18, color: textColor, marginTop: 12 }}>
          Upload Prescription
        </div>
        <div style={{ color: mutedColor, fontSize: 13, marginTop: 4 }}>
          Drag &amp; drop or click to upload (JPG, PNG, PDF)
        </div>
        <div style={{ marginTop: 16, display: "flex", justifyContent: "center", gap: 12 }}>
          <button
            style={{
              padding: "10px 24px", background: palette.primary, color: "#fff",
              border: "none", borderRadius: 8, fontWeight: 600, cursor: "pointer", fontSize: 14,
            }}
          >
            📁 Choose File
          </button>
          <button
            style={{
              padding: "10px 24px", background: palette.teal, color: "#fff",
              border: "none", borderRadius: 8, fontWeight: 600, cursor: "pointer", fontSize: 14,
            }}
          >
            ✨ Simplify &amp; Analyze
          </button>
        </div>
      </Card>

      {/* ── Simplified Table ──────────────────────────────────────────── */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: textColor }}>
          💊 Current Prescription — Dr. Priya Sharma (Feb 2024)
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr
                style={{
                  background: palette.primary + "10",
                  borderBottom: `2px solid ${border}`,
                }}
              >
                {["Medicine", "Dosage", "Frequency", "Timing", "Duration", "Category", "Flags"].map(
                  (h) => (
                    <th
                      key={h}
                      style={{
                        padding: "10px 14px", textAlign: "left",
                        color: palette.primary, fontWeight: 700,
                      }}
                    >
                      {h}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody>
              {prescriptions.map((p, i) => (
                <tr key={i} style={{ borderBottom: `1px solid ${border}` }}>
                  <td style={{ padding: "12px 14px", fontWeight: 600, color: textColor }}>
                    {p.name}
                  </td>
                  <td style={{ padding: "12px 14px", color: textColor }}>{p.dosage}</td>
                  <td style={{ padding: "12px 14px", color: textColor }}>{p.frequency}</td>
                  <td style={{ padding: "12px 14px", color: textColor }}>{p.time}</td>
                  <td style={{ padding: "12px 14px", color: textColor }}>{p.duration}</td>
                  <td style={{ padding: "12px 14px" }}>
                    <Tag color={palette.purple}>{p.category}</Tag>
                  </td>
                  <td style={{ padding: "12px 14px" }}>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {p.important && <Tag color={palette.amber}>⭐ Important</Tag>}
                      {p.future    && <Tag color={palette.teal}>🕒 Future Use</Tag>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* ── Future-Use + Stock ───────────────────────────────────────── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>

        {/* Future-use medicines */}
        <Card {...cardProps} style={{ borderLeft: `4px solid ${palette.amber}` }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: textColor, marginBottom: 12 }}>
            ⭐ Future-Use Medicines
          </div>
          {prescriptions
            .filter((p) => p.future)
            .map((p, i) => (
              <div
                key={i}
                style={{
                  padding: 12, background: palette.amber + "10",
                  borderRadius: 8, fontSize: 13, color: textColor, marginBottom: 8,
                }}
              >
                <strong>{p.name} {p.dosage}</strong>
                {" — Use anytime for allergy / relevant symptoms. "}{p.time}.
              </div>
            ))}
        </Card>

        {/* Stock tracker */}
        <Card {...cardProps} style={{ borderLeft: `4px solid ${palette.teal}` }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: textColor, marginBottom: 12 }}>
            📦 Medicine Stock Tracker
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {prescriptions.map((p, i) => {
              const isLow = i === 0;
              return (
                <div
                  key={i}
                  style={{
                    display: "flex", justifyContent: "space-between",
                    alignItems: "center", fontSize: 13,
                    padding: "8px 0", borderBottom: `1px solid ${border}`,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 600, color: textColor }}>{p.name}</div>
                    <div style={{ fontSize: 11, color: mutedColor }}>{p.dosage} • {p.frequency}</div>
                  </div>
                  <Tag color={isLow ? palette.red : palette.green}>
                    {isLow ? "⚠️ Low Stock" : "✅ Sufficient"}
                  </Tag>
                </div>
              );
            })}
          </div>

          <div
            style={{
              marginTop: 12, padding: 10,
              background: palette.red + "10",
              borderRadius: 8,
              borderLeft: `3px solid ${palette.red}`,
              fontSize: 12, color: textColor,
            }}
          >
            🔔 <strong>Refill Alert:</strong> Cetirizine running low — refill by Feb 23.
          </div>
        </Card>
      </div>

      {/* ── Reminder Banner ───────────────────────────────────────────── */}
      <Card
        {...cardProps}
        style={{
          background: `linear-gradient(135deg, ${palette.primary}15, ${palette.teal}15)`,
          borderLeft: `4px solid ${palette.primary}`,
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 15, color: textColor, marginBottom: 8 }}>
          🔔 Today's Medicine Reminders
        </div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {[
            { time: "8:00 AM",  med: "Pantoprazole 40mg", note: "Empty stomach" },
            { time: "2:00 PM",  med: "Amoxicillin 500mg",  note: "After lunch" },
            { time: "9:00 PM",  med: "Cetirizine 10mg",    note: "After dinner" },
            { time: "10:00 PM", med: "Amoxicillin 500mg",  note: "After dinner" },
          ].map((r, i) => (
            <div
              key={i}
              style={{
                padding: "10px 14px", background: bgLight,
                borderRadius: 10, fontSize: 13,
              }}
            >
              <div style={{ fontWeight: 700, color: palette.primary }}>{r.time}</div>
              <div style={{ color: textColor }}>{r.med}</div>
              <div style={{ fontSize: 11, color: mutedColor }}>{r.note}</div>
            </div>
          ))}
        </div>
      </Card>

    </div>
  );
}
