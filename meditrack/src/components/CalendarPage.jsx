
import { palette} from "../data/constants.js";
import { Card, Tag } from "./SharedUI.jsx";
import { useState, useEffect } from "react";
import { getCalendarEvents, addCalendarEvent } from "../data/api.js";
/**
 * CalendarPage
 * Props: darkMode
 */
export default function CalendarPage({ darkMode }) {
  const textColor  = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border     = darkMode ? "#334155" : palette.border;
  const bgLight    = darkMode ? "#0f172a" : palette.bg;
  const cardProps  = { darkMode };

  const [events, setEvents] = useState([]);
  const now = new Date();

  useEffect(() => {
    getCalendarEvents(now.getMonth(), now.getFullYear())
      .then(setEvents)
      .catch(console.error);
  }, []);


  const [showModal, setShowModal] = useState(false);
  const [newEvent, setNewEvent] = useState({
    date: "", type: "appointment", label: "",
  });

  const typeColors = {
    appointment: palette.amber,
  };

  const handleAddEvent = async () => {
  if (!newEvent.date || !newEvent.label) return;
  const payload = {
    date:  parseInt(newEvent.date),
    type:  newEvent.type,
    label: newEvent.label,
    color: typeColors[newEvent.type],
    month: now.getMonth(),
    year:  now.getFullYear(),
  };
  const saved = await addCalendarEvent(payload);
  setEvents((prev) => [...prev, saved]);
  setShowModal(false);
  setNewEvent({ date: "", type: "appointment", label: "" });
};

  // March 2026 starts on Sunday (offset = 0)
  const days = Array.from({ length: 31 }, (_, i) => i + 1);
  const offset = 0; // Sunday

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* ── Calendar Grid ─────────────────────────────────────────────── */}
      <Card {...cardProps}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: 20,
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 16, color: textColor }}>
            📅 March 2026
          </div>
          <button
            onClick={() => setShowModal(true)}
            style={{
              padding: "8px 18px",
              background: palette.primary, color: "#fff",
              border: "none", borderRadius: 8, fontWeight: 600,
              cursor: "pointer", fontSize: 13,
            }}
          >
            + Add Event
          </button>
        </div>

        {/* Day headers */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(7, 1fr)",
            gap: 6,
            marginBottom: 6,
          }}
        >
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
            <div
              key={d}
              style={{
                textAlign: "center", fontSize: 11,
                color: mutedColor, fontWeight: 700,
                paddingBottom: 4,
              }}
            >
              {d}
            </div>
          ))}
        </div>

        {/* Day cells */}
        <div
          style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 6 }}
        >
          {Array.from({ length: offset }).map((_, i) => (
            <div key={`e${i}`} />
          ))}
          {days.map((d) => {
            const evts = events.filter((e) => e.date === d);
            const hasEvent = evts.length > 0;
            return (
              <div
                key={d}
                style={{
                  textAlign: "center",
                  padding: "8px 4px",
                  borderRadius: 8,
                  fontSize: 13,
                  fontWeight: hasEvent ? 700 : 400,
                  background: hasEvent ? evts[0].color + "20" : "transparent",
                  border: hasEvent
                    ? `2px solid ${evts[0].color}`
                    : `1px solid transparent`,
                  color: hasEvent ? evts[0].color : textColor,
                  cursor: hasEvent ? "pointer" : "default",
                  position: "relative",
                  minHeight: 40,
                }}
              >
                {d}
                {hasEvent && (
                  <div
                    style={{
                      fontSize: 7, marginTop: 2,
                      color: evts[0].color, lineHeight: 1,
                    }}
                  >
                    {"●".repeat(Math.min(evts.length, 3))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* ── Upcoming Events ───────────────────────────────────────────── */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: textColor }}>
          📌 Upcoming Appointments
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {events
            .slice()
            .sort((a, b) => a.date - b.date)
            .map((e, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  padding: 14,
                  background: e.color + "10",
                  borderRadius: 10,
                  borderLeft: `3px solid ${e.color}`,
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 22, color: e.color, minWidth: 52 }}>
                  March {e.date}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13, color: textColor }}>
                    {e.label}
                  </div>
                  <Tag color={e.color}>{e.type}</Tag>
                </div>
              </div>
            ))}
        </div>
      </Card>

      {/* ── Add Event Modal ───────────────────────────────────────────── */}
      {showModal && (
        <div
          style={{
            position: "fixed", inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex", alignItems: "center", justifyContent: "center",
            zIndex: 200,
          }}
        >
          <div
            style={{
              background: darkMode ? "#1e293b" : "#fff",
              borderRadius: 16, padding: 28, width: 360,
              boxShadow: "0 8px 32px rgba(0,0,0,0.2)",
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 17, color: textColor, marginBottom: 20 }}>
              ➕ Add Calendar Event
            </div>

            {[
              { label: "Day (1-29)",  key: "date", placeholder: "" },
              { label: "Event Label", key: "label", placeholder: "" },
            ].map((f) => (
              <div key={f.key} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 12, color: mutedColor, marginBottom: 4 }}>{f.label}</div>
                <input
                  placeholder={f.placeholder}
                  value={newEvent[f.key]}
                  onChange={(e) => setNewEvent((p) => ({ ...p, [f.key]: e.target.value }))}
                  style={{
                    width: "100%", padding: "8px 12px", borderRadius: 8,
                    border: `1px solid ${border}`, background: bgLight,
                    color: textColor, fontSize: 13, boxSizing: "border-box",
                  }}
                />
              </div>
            ))}

            {/* <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 12, color: mutedColor, marginBottom: 4 }}>Type</div>
              <select
                value={newEvent.type}
                onChange={(e) => setNewEvent((p) => ({ ...p, type: e.target.value }))}
                style={{
                  width: "100%", padding: "8px 12px", borderRadius: 8,
                  border: `1px solid ${border}`, background: bgLight,
                  color: textColor, fontSize: 13,
                }}
              >
                {["appointment"].map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div> */}

            <div style={{ display: "flex", gap: 10 }}>
              <button
                onClick={handleAddEvent}
                style={{
                  flex: 1, padding: "10px 0",
                  background: palette.primary, color: "#fff",
                  border: "none", borderRadius: 8, fontWeight: 600,
                  cursor: "pointer", fontSize: 14,
                }}
              >
                Add Event
              </button>
              <button
                onClick={() => setShowModal(false)}
                style={{
                  flex: 1, padding: "10px 0",
                  background: border, color: textColor,
                  border: "none", borderRadius: 8, fontWeight: 600,
                  cursor: "pointer", fontSize: 14,
                }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
