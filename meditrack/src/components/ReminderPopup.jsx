// ─── REMINDER POPUP ──────────────────────────────────────────────────────────
// Shown on every page (bottom-right, next to the chatbot button) (App.jsx) when an appointment's reminder is due.
// Each item pops up once per day; "Dismiss" hides it until tomorrow.
import Icon from "./Icon.jsx";
import { palette } from "../data/constants.js";
import { whenText } from "../data/visits.js";

export default function ReminderPopup({ items = [], darkMode, onDismiss, onOpen }) {
  if (!items.length) return null;
  const text = darkMode ? "#e2e8f0" : palette.text;
  const muted = darkMode ? "#94a3b8" : palette.textMuted;
  const first = items[0];
  const accent = first.daysLeft === 0 ? palette.red : palette.amber;

  return (
    <div
      role="alert"
      style={{
        position: "fixed",
        bottom: 24,
        right: 100, // just left of the chatbot button
        width: "min(340px, calc(100vw - 124px))",
        background: darkMode ? "#152235" : "#fff",
        borderRadius: 12,
        padding: 18,
        boxShadow: "0 12px 36px rgba(0,0,0,0.22)",
        zIndex: 1500,
        borderLeft: `5px solid ${accent}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, color: text, marginBottom: 10 }}>
        <Icon name="BellRing" size={18} style={{ color: accent }} />
        {items.length === 1 ? "Appointment reminder" : `${items.length} reminders`}
      </div>

      <div style={{ display: "grid", gap: 10, maxHeight: 220, overflowY: "auto" }}>
        {items.map((n) => (
          <div key={n.id} style={{ display: "flex", gap: 10 }}>
            <Icon name={n.icon || "CalendarClock"} size={16} style={{ color: n.color || palette.primary, marginTop: 2 }} />
            <div>
              <div style={{ fontWeight: 600, fontSize: 14, color: text }}>{n.label}</div>
              <div style={{ fontSize: 12.5, color: muted, marginTop: 2 }}>
                <b style={{ color: n.daysLeft === 0 ? palette.red : palette.amber }}>{whenText(n.daysLeft)}</b>
                {` · ${n.date} ${n.month}`}
                {n.time && ` · ${n.time}`}
                {n.place && ` · ${n.place}`}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <button
          onClick={onOpen}
          style={{ flex: 1, border: "none", background: palette.primary, color: "#fff", padding: "8px 12px", borderRadius: 8, cursor: "pointer", fontWeight: 600, fontFamily: "inherit" }}
        >
          View
        </button>
        <button
          onClick={onDismiss}
          style={{ flex: 1, border: `1px solid ${darkMode ? "#253650" : palette.border}`, background: "transparent", color: text, padding: "8px 12px", borderRadius: 8, cursor: "pointer", fontWeight: 600, fontFamily: "inherit" }}
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
