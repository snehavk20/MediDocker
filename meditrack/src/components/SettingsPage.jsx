import { useState } from "react";
import { palette, patient } from "../data/constants.js";
import { Card } from "./SharedUI.jsx";

/**
 * SettingsPage
 * Props: darkMode, setDarkMode
 */
export default function SettingsPage({ darkMode, setDarkMode }) {
  const textColor  = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border     = darkMode ? "#334155" : palette.border;
  const inputBg    = darkMode ? "#0f172a"  : palette.bg;
  const cardProps  = { darkMode };

  const [profile, setProfile] = useState({ ...patient });
  const [saved, setSaved]     = useState(false);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const Toggle = ({ label, value, onChange }) => (
    <div
      style={{
        display: "flex", justifyContent: "space-between",
        alignItems: "center", padding: "12px 0",
        borderBottom: `1px solid ${border}`,
      }}
    >
      <span style={{ fontSize: 14, color: textColor }}>{label}</span>
      <div
        onClick={onChange}
        style={{
          width: 44, height: 24, borderRadius: 12, cursor: "pointer",
          background: value ? palette.primary : border,
          position: "relative", transition: "background 0.2s",
        }}
      >
        <div
          style={{
            width: 18, height: 18, borderRadius: "50%", background: "#fff",
            position: "absolute", top: 3,
            left: value ? 23 : 3,
            transition: "left 0.2s",
          }}
        />
      </div>
    </div>
  );

  const [notifs, setNotifs] = useState({
    medicineReminders: true,
    appointmentAlerts: true,
    reportInsights:    true,
    emailSummary:      false,
    smsAlerts:         false,
  });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* ── Profile ───────────────────────────────────────────────────── */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 20, color: textColor }}>
          👤 Patient Profile
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 14,
          }}
        >
          {[
            { label: "Full Name",    key: "name"   },
            { label: "Age",          key: "age"    },
            { label: "Gender",       key: "gender" },
            { label: "Blood Group",  key: "bloodGroup" },
            { label: "Height",       key: "height" },
            { label: "Weight",       key: "weight" },
            { label: "BMI",          key: "bmi"    },
          ].map((f) => (
            <div key={f.key}>
              <div style={{ fontSize: 12, color: mutedColor, marginBottom: 4 }}>{f.label}</div>
              <input
                value={String(profile[f.key] ?? "")}
                onChange={(e) =>
                  setProfile((p) => ({ ...p, [f.key]: e.target.value }))
                }
                style={{
                  width: "100%", padding: "8px 12px", borderRadius: 8,
                  border: `1px solid ${border}`, background: inputBg,
                  color: textColor, fontSize: 13, boxSizing: "border-box",
                }}
              />
            </div>
          ))}
        </div>

        {/* Allergies */}
        <div style={{ marginTop: 14 }}>
          <div style={{ fontSize: 12, color: mutedColor, marginBottom: 4 }}>
            Allergies (comma-separated)
          </div>
          <input
            value={profile.allergies.join(", ")}
            onChange={(e) =>
              setProfile((p) => ({
                ...p,
                allergies: e.target.value.split(",").map((s) => s.trim()),
              }))
            }
            style={{
              width: "100%", padding: "8px 12px", borderRadius: 8,
              border: `1px solid ${border}`, background: inputBg,
              color: textColor, fontSize: 13, boxSizing: "border-box",
            }}
          />
        </div>

        <button
          onClick={handleSave}
          style={{
            marginTop: 16, padding: "10px 24px",
            background: saved ? palette.green : palette.primary,
            color: "#fff", border: "none", borderRadius: 8,
            fontWeight: 600, cursor: "pointer", fontSize: 14,
            transition: "background 0.3s",
          }}
        >
          {saved ? "✅ Saved!" : "💾 Save Profile"}
        </button>
      </Card>

      {/* ── Notifications ─────────────────────────────────────────────── */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: textColor }}>
          🔔 Notification Preferences
        </div>
        <Toggle
          label="Medicine Reminders"
          value={notifs.medicineReminders}
          onChange={() => setNotifs((p) => ({ ...p, medicineReminders: !p.medicineReminders }))}
        />
        <Toggle
          label="Appointment Alerts"
          value={notifs.appointmentAlerts}
          onChange={() => setNotifs((p) => ({ ...p, appointmentAlerts: !p.appointmentAlerts }))}
        />
        <Toggle
          label="Report Insights"
          value={notifs.reportInsights}
          onChange={() => setNotifs((p) => ({ ...p, reportInsights: !p.reportInsights }))}
        />
        <Toggle
          label="Weekly Email Summary"
          value={notifs.emailSummary}
          onChange={() => setNotifs((p) => ({ ...p, emailSummary: !p.emailSummary }))}
        />
        <Toggle
          label="SMS Alerts"
          value={notifs.smsAlerts}
          onChange={() => setNotifs((p) => ({ ...p, smsAlerts: !p.smsAlerts }))}
        />
      </Card>

      {/* ── Appearance ────────────────────────────────────────────────── */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: textColor }}>
          🎨 Appearance
        </div>
        <Toggle
          label="Dark Mode"
          value={darkMode}
          onChange={() => setDarkMode((p) => !p)}
        />
      </Card>

      {/* ── Data & Privacy ────────────────────────────────────────────── */}
      <Card {...cardProps} style={{ borderLeft: `4px solid ${palette.red}` }}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 14, color: textColor }}>
          🔒 Data &amp; Privacy
        </div>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {[
            { label: "📤 Export My Data",   color: palette.primary },
            { label: "🗑️ Delete Account",   color: palette.red     },
            { label: "🔐 Change Password",  color: palette.purple  },
          ].map((btn, i) => (
            <button
              key={i}
              style={{
                padding: "9px 18px",
                background: btn.color + "15",
                color: btn.color,
                border: `1px solid ${btn.color}`,
                borderRadius: 8,
                fontWeight: 600,
                cursor: "pointer",
                fontSize: 13,
              }}
            >
              {btn.label}
            </button>
          ))}
        </div>
      </Card>

    </div>
  );
}
