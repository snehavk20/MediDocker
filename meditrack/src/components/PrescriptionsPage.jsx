import { palette } from "../data/constants.js";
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
          💊 Current Prescription — 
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
            </tbody>
          </table>
        </div>
      </Card>

      {/* ── Future-Use + Stock ───────────────────────────────────────── */}

    </div>
  );
}
