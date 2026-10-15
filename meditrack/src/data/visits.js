// ─── VISITS & APPOINTMENTS: shared logic ─────────────────────────────────────
// Used by the Visits & Appointments page, the reminder engine in App.jsx,
// the bell in TopHeader and the dashboard. No React in here.

import { palette } from "./constants.js";

export const VISIT_TYPES = {
  appointment: { label: "Doctor appointment", short: "Doctor", icon: "Stethoscope", color: "#b25e09", hasDoctor: true },
  test:        { label: "Lab test / scan",    short: "Test",   icon: "FlaskConical", color: "#be185d", hasDoctor: true },
  medicine:    { label: "Medicine reminder",  short: "Medicine", icon: "Pill",     color: palette.green, hasDoctor: false },
  exercise:    { label: "Therapy / exercise", short: "Therapy", icon: "Activity",  color: palette.purple, hasDoctor: false },
  other:       { label: "Other",              short: "Other",  icon: "CalendarDays", color: palette.primary, hasDoctor: false },
};

export const VISIT_STATUSES = {
  upcoming:  { label: "Upcoming",  color: palette.primary },
  completed: { label: "Completed", color: palette.green },
  missed:    { label: "Missed",    color: palette.red },
  cancelled: { label: "Cancelled", color: palette.textMuted },
};

export const REMINDER_OPTIONS = [
  { value: -1, label: "No reminder" },
  { value: 0, label: "On the day" },
  { value: 1, label: "1 day before" },
  { value: 2, label: "2 days before" },
  { value: 3, label: "3 days before" },
  { value: 7, label: "1 week before" },
];

// How far ahead the bell shows upcoming items
export const BELL_WINDOW_DAYS = 7;

const pad = (n) => String(n).padStart(2, "0");

// Local "YYYY-MM-DD" (not toISOString, which is UTC and can give yesterday in India)
export const toISODate = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const parseISODate = (s) => {
  const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
};

// Whole days from today to the visit date (negative = in the past, null = no date)
export const daysUntil = (v, today = startOfToday()) => {
  const d = parseISODate(v?.date);
  return d ? Math.round((d - today) / 86400000) : null;
};

export const typeOf = (v) => (VISIT_TYPES[v?.type] ? v.type : "appointment");
export const typeMeta = (v) => VISIT_TYPES[typeOf(v)];

// Old records have no status: past dates count as completed, the rest as upcoming
export const statusOf = (v) => {
  if (VISIT_STATUSES[v?.status]) return v.status;
  const days = daysUntil(v);
  return days !== null && days < 0 ? "completed" : "upcoming";
};

export const isUpcoming = (v) => statusOf(v) === "upcoming";
// Still "upcoming" but the day has passed: ask the user what happened
export const isOverdue = (v) => isUpcoming(v) && (daysUntil(v) ?? 0) < 0;

export const remindDays = (v) => {
  const n = Number(v?.remindDaysBefore);
  return Number.isInteger(n) ? n : 1;
};

// Main line for a record: "Dr Mehta · Fever" / "Blood test" / "Metformin"
export const titleOf = (v) => {
  const meta = typeMeta(v);
  if (meta.hasDoctor && v.doctor) return v.reason ? `${v.doctor} · ${v.reason}` : v.doctor;
  return v.reason || v.hospital || meta.label;
};

export const formatTime = (t) => {
  const m = String(t || "").match(/^(\d{2}):(\d{2})/);
  if (!m) return "";
  const h = Number(m[1]);
  return `${((h + 11) % 12) + 1}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
};

export const formatDay = (iso, opts = { weekday: "short", day: "numeric", month: "short", year: "numeric" }) => {
  const d = parseISODate(iso);
  return d ? d.toLocaleDateString("en-IN", opts) : "Not scheduled";
};

export const whenText = (days) =>
  days === null ? "Not scheduled" : days === 0 ? "Today" : days === 1 ? "Tomorrow" : days < 0 ? `${-days} day${days === -1 ? "" : "s"} ago` : `In ${days} days`;

// Sort helpers
const key = (v) => `${v.date || "9999-99-99"} ${v.time || "99:99"}`;
export const byDateAsc = (a, b) => key(a).localeCompare(key(b));
export const byDateDesc = (a, b) => key(b).localeCompare(key(a));

// Next upcoming doctor appointment / test (for the dashboard)
export function nextVisit(visits = []) {
  return (
    (Array.isArray(visits) ? visits : [])
      .filter((v) => isUpcoming(v) && ["appointment", "test"].includes(typeOf(v)))
      .filter((v) => (daysUntil(v) ?? -1) >= 0)
      .sort(byDateAsc)[0] || null
  );
}

// Visits that actually happened (for history counts / insurance logic)
export const completedDoctorVisits = (visits = []) =>
  (Array.isArray(visits) ? visits : []).filter(
    (v) => statusOf(v) === "completed" && ["appointment", "test"].includes(typeOf(v)) && v.date
  );

// ─── REMINDERS ───────────────────────────────────────────────────────────────
// bell:   everything upcoming in the next 7 days (or further, if the reminder is set further out),
//         plus overdue items that still need "done / missed"
// alerts: items whose reminder is due today -> popup + browser notification
export function buildReminders(visits = []) {
  const bell = [];
  const alerts = [];

  (Array.isArray(visits) ? visits : []).forEach((v) => {
    if (!isUpcoming(v)) return;
    const days = daysUntil(v);
    if (days === null) return;
    const remind = remindDays(v);
    const meta = typeMeta(v);

    const item = {
      id: v._id,
      label: titleOf(v),
      type: typeOf(v),
      icon: meta.icon,
      color: meta.color,
      date: parseISODate(v.date).getDate(),
      month: parseISODate(v.date).toLocaleString("en-IN", { month: "short" }),
      iso: v.date,
      time: formatTime(v.time),
      place: v.hospital || "",
      daysLeft: days,
    };

    if (days < 0) {
      if (days >= -14) bell.push({ ...item, overdue: true });
      return;
    }
    if (days <= Math.max(BELL_WINDOW_DAYS, remind)) bell.push(item);
    if (remind >= 0 && days <= remind) alerts.push(item);
  });

  bell.sort((a, b) => a.daysLeft - b.daysLeft);
  alerts.sort((a, b) => a.daysLeft - b.daysLeft);
  return { bell, alerts };
}

// ─── ADD TO PHONE / GOOGLE CALENDAR (.ics) ───────────────────────────────────
const icsText = (s = "") => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

export function visitToICS(v) {
  const d = parseISODate(v.date);
  if (!d) return null;
  const ymd = v.date.replace(/-/g, "");
  const meta = typeMeta(v);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MediDocker//Visits and Appointments//EN",
    "BEGIN:VEVENT",
    `UID:${v._id || Date.now()}@medidocker`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "")}`,
  ];

  if (v.time) {
    const [h, m] = v.time.split(":").map(Number);
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h + 1, m);
    lines.push(`DTSTART:${ymd}T${pad(h)}${pad(m)}00`);
    lines.push(`DTEND:${toISODate(end).replace(/-/g, "")}T${pad(end.getHours())}${pad(end.getMinutes())}00`);
  } else {
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    lines.push(`DTSTART;VALUE=DATE:${ymd}`);
    lines.push(`DTEND;VALUE=DATE:${toISODate(next).replace(/-/g, "")}`);
  }

  lines.push(`SUMMARY:${icsText(titleOf(v))}`);
  if (v.hospital) lines.push(`LOCATION:${icsText(v.hospital)}`);
  const desc = [
    meta.label,
    v.doctor && `Doctor: ${v.doctor}${v.doctorPhone ? ` (${v.doctorPhone})` : ""}`,
    v.hospital && `Hospital: ${v.hospital}${v.hospitalPhone ? ` (${v.hospitalPhone})` : ""}`,
    v.notes,
  ]
    .filter(Boolean)
    .join("\n");
  lines.push(`DESCRIPTION:${icsText(desc)}`);

  const remind = remindDays(v);
  if (remind >= 0) {
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsText(titleOf(v))}`);
    // all-day: remind at 9 AM; timed: remind N days (or 1 hour) before
    lines.push(
      v.time
        ? `TRIGGER:${remind === 0 ? "-PT1H" : `-P${remind}D`}`
        : `TRIGGER:${remind === 0 ? "PT9H" : `-P${remind - 1}DT15H`}`
    );
    lines.push("END:VALARM");
  }

  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

export function downloadICS(v) {
  const text = visitToICS(v);
  if (!text) return false;
  const url = URL.createObjectURL(new Blob([text], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `${(titleOf(v) || "appointment").replace(/[^\w\- ]+/g, "").trim().slice(0, 40) || "appointment"}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

// Google Calendar "add event" link (opens in a new tab)
export function googleCalendarUrl(v) {
  if (!parseISODate(v.date)) return null;
  const ymd = v.date.replace(/-/g, "");
  let dates;
  if (v.time) {
    const [h, m] = v.time.split(":").map(Number);
    const d = parseISODate(v.date);
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h + 1, m);
    dates = `${ymd}T${pad(h)}${pad(m)}00/${toISODate(end).replace(/-/g, "")}T${pad(end.getHours())}${pad(end.getMinutes())}00`;
  } else {
    const d = parseISODate(v.date);
    dates = `${ymd}/${toISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)).replace(/-/g, "")}`;
  }
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: titleOf(v),
    dates,
    details: [v.doctor && `Doctor: ${v.doctor}`, v.doctorPhone && `Phone: ${v.doctorPhone}`, v.notes].filter(Boolean).join("\n"),
    location: v.hospital || "",
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}
