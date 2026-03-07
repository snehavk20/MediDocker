import { palette, patient, prescriptions } from "../data/constants.js";
import { Card } from "./SharedUI.jsx";

/**
 * EmergencyPage
 * Props: darkMode
 */
export default function EmergencyPage({ darkMode }) {
  const textColor  = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const cardProps  = { darkMode };

  const infoItems = [
    { label: "🩸 Blood Group",         value: patient.bloodGroup,                          color: palette.red    },
    { label: "📛 Patient",             value: `${patient.name}, ${patient.age}${patient.gender[0]}`, color: palette.primary },
    { label: "⚠️ Allergies",           value: patient.allergies.join(", "),                color: palette.amber  },
    { label: "💊 Current Medications", value: prescriptions.map((p) => p.name).join(", "), color: palette.teal   },
    { label: "🩺 Chronic Conditions",  value: patient.chronicConditions.join(", "),        color: palette.purple },
    { label: "🆘 Emergency Contact",   value: patient.emergencyContact,                    color: palette.green  },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <Card
        {...cardProps}
        style={{
          background: "linear-gradient(135deg, #ef4444, #dc2626)",
          border: "none",
          color: "#fff",
        }}
      >
        <div style={{ fontSize: 32, fontWeight: 800 }}>🚨 Emergency Profile</div>
        <div style={{ opacity: 0.85, marginTop: 6, fontSize: 14, maxWidth: 480 }}>
          Show this screen to any medical professional in an emergency.
          This profile contains all critical health information at a glance.
        </div>
        <div style={{ marginTop: 16, display: "flex", gap: 12, flexWrap: "wrap" }}>
          <button
            style={{
              padding: "10px 24px",
              background: "rgba(255,255,255,0.2)",
              color: "#fff",
              border: "2px solid rgba(255,255,255,0.5)",
              borderRadius: 8, fontWeight: 700, cursor: "pointer", fontSize: 14,
            }}
          >
            📤 Share QR Code
          </button>
          <button
            style={{
              padding: "10px 24px",
              background: "rgba(255,255,255,0.15)",
              color: "#fff",
              border: "2px solid rgba(255,255,255,0.4)",
              borderRadius: 8, fontWeight: 700, cursor: "pointer", fontSize: 14,
            }}
          >
            🖨️ Print Profile
          </button>
        </div>
      </Card>

      {/* ── Info Grid ────────────────────────────────────────────────── */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: 16,
        }}
      >
        {infoItems.map((item, i) => (
          <Card key={i} {...cardProps} style={{ borderLeft: `4px solid ${item.color}` }}>
            <div style={{ fontSize: 12, color: mutedColor, fontWeight: 600 }}>
              {item.label}
            </div>
            <div style={{ fontSize: 16, fontWeight: 700, color: textColor, marginTop: 6 }}>
              {item.value}
            </div>
          </Card>
        ))}
      </div>

      {/* ── Do / Do Not ──────────────────────────────────────────────── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>

        <Card
          {...cardProps}
          style={{ borderLeft: `4px solid ${palette.green}` }}
        >
          <div style={{ fontWeight: 700, fontSize: 15, color: textColor, marginBottom: 12 }}>
            ✅ Safe to Administer
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
            {[
              "Cetirizine (antihistamine) — safe for allergic reactions",
              "Paracetamol / Acetaminophen for fever/pain",
              "Normal saline IV fluids",
              "Standard anaesthesia protocols (avoid Penicillin)",
            ].map((item, i) => (
              <div
                key={i}
                style={{
                  padding: "8px 12px",
                  background: palette.green + "10",
                  borderRadius: 8, color: textColor,
                }}
              >
                ✔ {item}
              </div>
            ))}
          </div>
        </Card>

        <Card
          {...cardProps}
          style={{ borderLeft: `4px solid ${palette.red}` }}
        >
          <div style={{ fontWeight: 700, fontSize: 15, color: textColor, marginBottom: 12 }}>
            🚫 Contraindicated / Avoid
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, fontSize: 13 }}>
            {[
              "⛔ Penicillin & Penicillin-based antibiotics — ALLERGY",
              "⛔ Aspirin (check with physician for cardiac events)",
              "⛔ High-pollen environments post-treatment",
              "⛔ Dust-heavy environments without mask",
            ].map((item, i) => (
              <div
                key={i}
                style={{
                  padding: "8px 12px",
                  background: palette.red + "10",
                  borderRadius: 8, color: textColor,
                }}
              >
                {item}
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* ── Emergency Contacts ────────────────────────────────────────── */}
      <Card
        {...cardProps}
        style={{ borderTop: `3px solid ${palette.red}` }}
      >
        <div style={{ fontWeight: 700, fontSize: 15, color: textColor, marginBottom: 12 }}>
          📞 Emergency Contacts
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 12,
          }}
        >
          {[
            { name: "Ritu Mehta (Mother)",    phone: "+91-9876500000", relation: "Primary" },
            { name: "Vikram Mehta (Father)",  phone: "+91-9876500001", relation: "Secondary" },
            { name: "Dr. Priya Sharma",       phone: "+91-9876543210", relation: "Primary Doctor" },
          ].map((c, i) => (
            <div
              key={i}
              style={{
                padding: 12,
                background: darkMode ? "#0f172a" : palette.bg,
                borderRadius: 10, fontSize: 13,
              }}
            >
              <div style={{ fontWeight: 700, color: textColor }}>{c.name}</div>
              <div style={{ color: palette.primary, marginTop: 2 }}>{c.phone}</div>
              <div style={{ fontSize: 11, color: mutedColor }}>{c.relation}</div>
            </div>
          ))}
        </div>
      </Card>

    </div>
  );
}
