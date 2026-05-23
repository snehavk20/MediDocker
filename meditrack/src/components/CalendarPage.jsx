import { palette } from "../data/constants.js";
import { Card, Tag } from "./SharedUI.jsx";
import { useState, useEffect } from "react";

import {
  getCalendarEvents,
  addCalendarEvent,
  deleteCalendarEvent,
} from "../data/api.js";

export default function CalendarPage({
  darkMode,
  notifications,
  showNotifications,
  setShowNotifications,
  setNotifications,
}) {

  const textColor =
    darkMode ? "#e2e8f0" : palette.text;

  const mutedColor =
    darkMode ? "#94a3b8" : palette.textMuted;

  const border =
    darkMode ? "#334155" : palette.border;

  const bgLight =
    darkMode ? "#0f172a" : palette.bg;

  const cardProps = { darkMode };

  const today = new Date();

  const [events, setEvents] = useState([]);

  const [popupReminder, setPopupReminder] =
    useState(null);

  const [currentMonth, setCurrentMonth] =
    useState(today.getMonth());

  const [currentYear, setCurrentYear] =
    useState(today.getFullYear());

  const [showModal, setShowModal] =
    useState(false);

  const [newEvent, setNewEvent] = useState({
    date: "",
    type: "appointment",
    label: "",
    time: "",
  });

  // EVENT COLORS
  const typeColors = {
    appointment: "#f59e0b",
    medicine: "#22c55e",
    test: "#ec4899",
    exercise: "#8b5cf6",
  };

  // MONTH NAME
  const monthName = new Date(
    currentYear,
    currentMonth
  ).toLocaleString("default", {
    month: "long",
  });

  // FETCH EVENTS
  useEffect(() => {

    getCalendarEvents(currentMonth, currentYear)
      .then(setEvents)
      .catch(console.error);

  }, [currentMonth, currentYear]);

  // REMINDER SYSTEM
  useEffect(() => {

    const now = new Date();

    const generated = [];

    events.forEach((event) => {

      if (event.type !== "appointment") return;

      const eventDate = new Date(
        event.year,
        event.month,
        event.date
      );

      const diffTime =
        eventDate.getTime() - now.getTime();

      const diffDays = Math.ceil(
        diffTime / (1000 * 60 * 60 * 24)
      );

      // SHOW IN BELL FROM 7 DAYS BEFORE
      if (diffDays >= 0 && diffDays <= 7) {

        generated.push({

          id: event._id,

          label: event.label,

          date: event.date,

          month: new Date(
            event.year,
            event.month
          ).toLocaleString("default", {
            month: "short",
          }),

          time: event.time,

          daysLeft: diffDays,

        });

      }

      // POPUP ONLY 1 DAY BEFORE
      if (diffDays === 1) {

        const popupKey =
          `popup-${event._id}`;

        if (!localStorage.getItem(popupKey)) {

          setPopupReminder({

            label: event.label,

            date: event.date,

            month: new Date(
              event.year,
              event.month
            ).toLocaleString("default", {
              month: "short",
            }),

            time: event.time,

          });

          localStorage.setItem(
            popupKey,
            "true"
          );

        }

      }

    });

    // UPDATE GLOBAL NOTIFICATIONS
    setNotifications(generated);

  }, [events]);

  // SAVE EVENT
  const handleSaveEvent = async () => {

    if (!newEvent.date || !newEvent.label)
      return;

    const payload = {

      date: parseInt(newEvent.date),

      type: newEvent.type,

      label: newEvent.label,

      time: newEvent.time,

      color:
        typeColors[newEvent.type],

      month: currentMonth,

      year: currentYear,

    };

    const saved =
      await addCalendarEvent(payload);

    setEvents((prev) => [
      ...prev,
      saved,
    ]);

    setShowModal(false);

    setNewEvent({
      date: "",
      type: "appointment",
      label: "",
      time: "",
    });

  };

  // MONTH DATA
  const daysInMonth = new Date(
    currentYear,
    currentMonth + 1,
    0
  ).getDate();

  const days = Array.from(
    { length: daysInMonth },
    (_, i) => i + 1
  );

  const offset = new Date(
    currentYear,
    currentMonth,
    1
  ).getDay();

  return (

    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 20,
        position: "relative",
      }}
    >

      {/* NOTIFICATION DROPDOWN */}
      {showNotifications && (

        <div
          style={{
            position: "absolute",
            top: -10,
            right: 20,

            width: 320,

            background: darkMode
              ? "#1e293b"
              : "#fff",

            borderRadius: 16,

            padding: 16,

            boxShadow:
              "0 8px 32px rgba(0,0,0,0.2)",

            zIndex: 999,
          }}
        >

          <div
            style={{
              fontWeight: 700,
              marginBottom: 12,
              color: textColor,
            }}
          >
            Notifications
          </div>

          {notifications.length === 0 ? (

            <div
              style={{
                fontSize: 13,
                color: mutedColor,
              }}
            >
              No reminders
            </div>

          ) : (

            notifications.map((n) => (

              <div
                key={n.id}
                style={{
                  padding: 12,
                  borderRadius: 12,

                  background: darkMode
                    ? "#334155"
                    : "#f8fafc",

                  marginBottom: 10,
                }}
              >

                <div
                  style={{
                    fontWeight: 600,
                    marginBottom: 4,
                    color: textColor,
                  }}
                >
                  📅 {n.label}
                </div>

                <div
                  style={{
                    fontSize: 13,
                    color: mutedColor,
                  }}
                >
                  {n.daysLeft === 0
                    ? "Today"
                    : `In ${n.daysLeft} day(s)`}
                </div>

                <div
                  style={{
                    fontSize: 12,
                    marginTop: 4,
                    color: mutedColor,
                  }}
                >
                  {n.date} {n.month}

                  {n.time &&
                    ` • ${n.time}`}
                </div>

              </div>

            ))

          )}

        </div>

      )}

      {/* POPUP REMINDER */}
      {popupReminder && (

        <div
          style={{
            position: "fixed",
            bottom: 20,
            right: 20,

            width: 320,

            background: darkMode
              ? "#1e293b"
              : "#fff",

            borderRadius: 16,

            padding: 20,

            boxShadow:
              "0 8px 32px rgba(0,0,0,0.2)",

            zIndex: 999,

            borderLeft:
              "5px solid #f59e0b",
          }}
        >

          <div
            style={{
              fontWeight: 700,
              marginBottom: 10,
              color: textColor,
            }}
          >
            📅 Appointment Tomorrow
          </div>

          <div
            style={{
              fontWeight: 600,
              marginBottom: 6,
              color: textColor,
            }}
          >
            {popupReminder.label}
          </div>

          <div
            style={{
              fontSize: 13,
              color: mutedColor,
            }}
          >
            {popupReminder.date}
            {" "}
            {popupReminder.month}

            {popupReminder.time &&
              ` • ${popupReminder.time}`}
          </div>

          <button
            onClick={() =>
              setPopupReminder(null)
            }
            style={{
              marginTop: 14,

              border: "none",

              background:
                palette.primary,

              color: "#fff",

              padding: "8px 14px",

              borderRadius: 8,

              cursor: "pointer",
            }}
          >
            Dismiss
          </button>

        </div>

      )}

      {/* CALENDAR */}
      <Card {...cardProps}>

        <div
          style={{
            display: "flex",
            justifyContent:
              "space-between",
            alignItems: "center",
            marginBottom: 20,
          }}
        >

          {/* MONTH NAVIGATION */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,

              fontWeight: 700,
              fontSize: 16,

              color: textColor,
            }}
          >

            <button
              onClick={() => {

                if (currentMonth === 0) {

                  setCurrentMonth(11);

                  setCurrentYear(
                    (y) => y - 1
                  );

                } else {

                  setCurrentMonth(
                    (m) => m - 1
                  );

                }

              }}
              style={{
                border: "none",
                background: "transparent",
                cursor: "pointer",
                fontSize: 18,
                color: textColor,
              }}
            >
              ◀
            </button>

            <div>
              📅 {monthName}
              {" "}
              {currentYear}
            </div>

            <button
              onClick={() => {

                if (currentMonth === 11) {

                  setCurrentMonth(0);

                  setCurrentYear(
                    (y) => y + 1
                  );

                } else {

                  setCurrentMonth(
                    (m) => m + 1
                  );

                }

              }}
              style={{
                border: "none",
                background: "transparent",
                cursor: "pointer",
                fontSize: 18,
                color: textColor,
              }}
            >
              ▶
            </button>

          </div>

          {/* ADD EVENT */}
          <button
            onClick={() => {

              setNewEvent({
                date: "",
                type: "appointment",
                label: "",
                time: "",
              });

              setShowModal(true);

            }}
            style={{
              padding: "8px 18px",

              background:
                palette.primary,

              color: "#fff",

              border: "none",

              borderRadius: 8,

              fontWeight: 600,

              cursor: "pointer",

              fontSize: 13,
            }}
          >
            + Add Event
          </button>

        </div>

        {/* DAY HEADERS */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(7, 1fr)",

            gap: 6,

            marginBottom: 6,
          }}
        >

          {[
            "Sun",
            "Mon",
            "Tue",
            "Wed",
            "Thu",
            "Fri",
            "Sat",
          ].map((d) => (

            <div
              key={d}
              style={{
                textAlign: "center",
                fontSize: 11,
                color: mutedColor,
                fontWeight: 700,
                paddingBottom: 4,
              }}
            >
              {d}
            </div>

          ))}

        </div>

        {/* DAYS */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(7, 1fr)",

            gap: 6,
          }}
        >

          {Array.from({
            length: offset,
          }).map((_, i) => (
            <div key={`e${i}`} />
          ))}

          {days.map((d) => {

            const evts = events.filter(
              (e) => e.date === d
            );

            const hasEvent =
              evts.length > 0;

            const isToday =
              d === today.getDate() &&
              currentMonth ===
                today.getMonth() &&
              currentYear ===
                today.getFullYear();

            return (

              <div
                key={d}

                onClick={() => {

                  setNewEvent(
                    (prev) => ({
                      ...prev,
                      date: d,
                    })
                  );

                  setShowModal(true);

                }}

                style={{
                  textAlign: "center",

                  padding: "8px 4px",

                  borderRadius: 8,

                  fontSize: 13,

                  fontWeight:
                    hasEvent || isToday
                      ? 700
                      : 400,

                  background: hasEvent
                    ? evts[0].color + "20"
                    : isToday
                      ? palette.primary +
                        "15"
                      : "transparent",

                  border: hasEvent
                    ? `2px solid ${evts[0].color}`
                    : isToday
                      ? `2px solid ${palette.primary}`
                      : `1px solid transparent`,

                  color: hasEvent
                    ? evts[0].color
                    : isToday
                      ? palette.primary
                      : textColor,

                  cursor: "pointer",

                  minHeight: 40,
                }}
              >

                {d}

                {hasEvent && (

                  <div
                    style={{
                      fontSize: 7,
                      marginTop: 2,
                    }}
                  >

                    {evts.map(
                      (evt, idx) => (

                        <span
                          key={idx}
                          style={{
                            color:
                              evt.color,

                            marginRight: 2,
                          }}
                        >
                          ●
                        </span>

                      )
                    )}

                  </div>

                )}

              </div>

            );

          })}

        </div>

      </Card>

      {/* UPCOMING EVENTS */}
      <Card {...cardProps}>

        <div
          style={{
            fontWeight: 700,
            fontSize: 16,
            marginBottom: 16,
            color: textColor,
          }}
        >
          📌 Upcoming Appointments
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >

          {events
            .slice()
            .sort(
              (a, b) =>
                a.date - b.date
            )
            .map((e, i) => (

              <div
                key={i}
                style={{
                  display: "flex",

                  justifyContent:
                    "space-between",

                  alignItems: "center",

                  gap: 14,

                  padding: 14,

                  background:
                    e.color + "10",

                  borderRadius: 10,

                  borderLeft:
                    `3px solid ${e.color}`,
                }}
              >

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 14,
                  }}
                >

                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: 22,
                      color: e.color,
                      minWidth: 90,
                    }}
                  >
                    {monthName}
                    {" "}
                    {e.date}
                  </div>

                  <div>

                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: 13,
                        color: textColor,
                      }}
                    >
                      {e.label}
                    </div>

                    {e.time && (

                      <div
                        style={{
                          fontSize: 11,
                          color: mutedColor,
                          marginTop: 4,
                        }}
                      >
                        ⏰ {e.time}
                      </div>

                    )}

                    <Tag color={e.color}>
                      {e.type}
                    </Tag>

                  </div>

                </div>

{/* ACTIONS */}
<div
  style={{
    display: "flex",
    alignItems: "center",
    gap: 10,
  }}
>

  {/* EDIT */}
  <button
    onClick={() => {

      setNewEvent({
        date: e.date,
        type: e.type,
        label: e.label,
        time: e.time || "",
      });

      setShowModal(true);

    }}
    style={{
      border: "none",
      background: "transparent",
      cursor: "pointer",
      fontSize: 18,
    }}
  >
    ✏️
  </button>

  {/* DELETE */}
  <button
    onClick={async () => {

      await deleteCalendarEvent(
        e._id
      );

      setEvents((prev) =>
        prev.filter(
          (x) => x._id !== e._id
        )
      );

    }}
    style={{
      border: "none",
      background: "transparent",
      cursor: "pointer",
      fontSize: 18,
    }}
  >
    🗑
  </button>

</div>

              </div>

            ))}

        </div>

      </Card>

      {/* ADD EVENT MODAL */}
      {showModal && (

        <div
          style={{
            position: "fixed",
            inset: 0,

            background:
              "rgba(0,0,0,0.5)",

            display: "flex",

            alignItems: "center",

            justifyContent:
              "center",

            zIndex: 200,
          }}
        >

          <div
            style={{
              background: darkMode
                ? "#1e293b"
                : "#fff",

              borderRadius: 16,

              padding: 28,

              width: 360,

              boxShadow:
                "0 8px 32px rgba(0,0,0,0.2)",
            }}
          >

            <div
              style={{
                fontWeight: 700,
                fontSize: 17,
                color: textColor,
                marginBottom: 20,
              }}
            >
              ➕ Add Event
            </div>

            {/* DAY */}
            <div
              style={{
                marginBottom: 14,
              }}
            >

              <div
                style={{
                  fontSize: 12,
                  color: mutedColor,
                  marginBottom: 4,
                }}
              >
                Day
              </div>

              <input
                value={newEvent.date}
                onChange={(e) =>
                  setNewEvent(
                    (p) => ({
                      ...p,
                      date:
                        e.target.value,
                    })
                  )
                }
                style={{
                  width: "100%",

                  padding:
                    "8px 12px",

                  borderRadius: 8,

                  border:
                    `1px solid ${border}`,

                  background:
                    bgLight,

                  color: textColor,

                  fontSize: 13,

                  boxSizing:
                    "border-box",
                }}
              />

            </div>

            {/* LABEL */}
            <div
              style={{
                marginBottom: 14,
              }}
            >

              <div
                style={{
                  fontSize: 12,
                  color: mutedColor,
                  marginBottom: 4,
                }}
              >
                Event Label
              </div>

              <input
                value={newEvent.label}
                onChange={(e) =>
                  setNewEvent(
                    (p) => ({
                      ...p,
                      label:
                        e.target.value,
                    })
                  )
                }
                style={{
                  width: "100%",

                  padding:
                    "8px 12px",

                  borderRadius: 8,

                  border:
                    `1px solid ${border}`,

                  background:
                    bgLight,

                  color: textColor,

                  fontSize: 13,

                  boxSizing:
                    "border-box",
                }}
              />

            </div>

            {/* TIME */}
            <div
              style={{
                marginBottom: 14,
              }}
            >

              <div
                style={{
                  fontSize: 12,
                  color: mutedColor,
                  marginBottom: 4,
                }}
              >
                Time
              </div>

              <input
                type="time"
                value={newEvent.time}
                onChange={(e) =>
                  setNewEvent(
                    (p) => ({
                      ...p,
                      time:
                        e.target.value,
                    })
                  )
                }
                style={{
                  width: "100%",

                  padding:
                    "8px 12px",

                  borderRadius: 8,

                  border:
                    `1px solid ${border}`,

                  background:
                    bgLight,

                  color: textColor,

                  fontSize: 13,

                  boxSizing:
                    "border-box",
                }}
              />

            </div>

            {/* TYPE */}
            <div
              style={{
                marginBottom: 20,
              }}
            >

              <div
                style={{
                  fontSize: 12,
                  color: mutedColor,
                  marginBottom: 4,
                }}
              >
                Type
              </div>

              <select
                value={newEvent.type}
                onChange={(e) =>
                  setNewEvent(
                    (p) => ({
                      ...p,
                      type:
                        e.target.value,
                    })
                  )
                }
                style={{
                  width: "100%",

                  padding:
                    "8px 12px",

                  borderRadius: 8,

                  border:
                    `1px solid ${border}`,

                  background:
                    bgLight,

                  color: textColor,

                  fontSize: 13,
                }}
              >

                {Object.keys(
                  typeColors
                ).map((t) => (

                  <option
                    key={t}
                    value={t}
                  >
                    {t}
                  </option>

                ))}

              </select>

            </div>

            {/* BUTTONS */}
            <div
              style={{
                display: "flex",
                gap: 10,
              }}
            >

              <button
                onClick={
                  handleSaveEvent
                }
                style={{
                  flex: 1,

                  padding:
                    "10px 0",

                  background:
                    palette.primary,

                  color: "#fff",

                  border: "none",

                  borderRadius: 8,

                  fontWeight: 600,

                  cursor: "pointer",

                  fontSize: 14,
                }}
              >
                Add Event
              </button>

              <button
                onClick={() =>
                  setShowModal(false)
                }
                style={{
                  flex: 1,

                  padding:
                    "10px 0",

                  background:
                    border,

                  color: textColor,

                  border: "none",

                  borderRadius: 8,

                  fontWeight: 600,

                  cursor: "pointer",

                  fontSize: 14,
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