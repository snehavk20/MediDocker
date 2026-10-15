// ─── VISITS & APPOINTMENTS ───────────────────────────────────────────────────
// One place for doctor visits AND appointments (this replaces the old
// "Doctor Visits" and "Calendar" pages).
//   - book an appointment, test, medicine or therapy reminder (date, time, reminder)
//   - doctor + hospital details and phone numbers on the same record
//   - month calendar with every item on it
//   - after the day: mark as done (add notes), missed, or reschedule
//   - book a follow-up with the same doctor in one click
//   - reminders: bell + popup (App.jsx), add to phone/Google calendar
// Data: /api/visits (see backend/routes/visitRoutes.js)

import { useEffect, useMemo, useState } from "react";
import Icon from "./Icon.jsx";
import { Card } from "./SharedUI.jsx";
import { palette } from "../data/constants.js";
import { getVisits, addVisit, updateVisit, deleteVisit } from "../data/api.js";
import {
  VISIT_TYPES,
  VISIT_STATUSES,
  REMINDER_OPTIONS,
  toISODate,
  parseISODate,
  daysUntil,
  typeOf,
  typeMeta,
  statusOf,
  isUpcoming,
  isOverdue,
  titleOf,
  formatTime,
  formatDay,
  whenText,
  byDateAsc,
  byDateDesc,
  downloadICS,
  googleCalendarUrl,
  nextVisit,
} from "../data/visits.js";

const EMPTY = {
  type: "appointment",
  status: "upcoming",
  date: "",
  time: "",
  doctor: "",
  specialty: "",
  doctorPhone: "",
  hospital: "",
  hospitalPhone: "",
  reason: "",
  notes: "",
  remindDaysBefore: 1,
};

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const theme = (dark) => ({
  dark,
  text: dark ? "#e2e8f0" : palette.text,
  muted: dark ? "#94a3b8" : palette.textMuted,
  border: dark ? "#253650" : palette.border,
  soft: dark ? "#0b1522" : palette.bg,
  card: dark ? "#152235" : "#ffffff",
});


export default function VisitsAppointmentsPage({ darkMode, refreshNotifications }) {
  const t = theme(darkMode);
  const todayISO = toISODate();

  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [tab, setTab] = useState("upcoming"); // upcoming | history | all
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  const now = new Date();
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [selectedDay, setSelectedDay] = useState(todayISO);

  const [form, setForm] = useState(null); // { data, editingId, title }
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [flash, setFlash] = useState("");


  // ─── load ──────────────────────────────────────────────────────────────────
  const load = async () => {
    setLoading(true);
    setLoadError("");
    try {
      const data = await getVisits();
      setVisits(Array.isArray(data) ? data : []);
    } catch (err) {
      setLoadError(err.message || "Could not load your visits");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(""), 3500);
    return () => clearTimeout(id);
  }, [flash]);

  const changed = (msg) => {
    if (msg) setFlash(msg);
    refreshNotifications?.();
  };

  // ─── derived lists ─────────────────────────────────────────────────────────
  const upcoming = useMemo(() => visits.filter((v) => isUpcoming(v) && !isOverdue(v)), [visits]);
  const overdue = useMemo(() => visits.filter(isOverdue).sort(byDateAsc), [visits]);
  // next doctor appointment / test (medicine + therapy reminders stay in the list)
  const next = useMemo(() => nextVisit(visits), [visits]);

  const thisYear = String(now.getFullYear());
  const stats = {
    upcoming: upcoming.length,
    overdue: overdue.length,
    visitsThisYear: visits.filter((v) => statusOf(v) === "completed" && (v.date || "").startsWith(thisYear)).length,
    doctors: new Set(visits.map((v) => (v.doctor || "").trim().toLowerCase()).filter(Boolean)).size,
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = visits;
    if (tab === "upcoming") list = list.filter((v) => isUpcoming(v) && !isOverdue(v));
    if (tab === "history") list = list.filter((v) => !isUpcoming(v) || isOverdue(v));
    if (typeFilter !== "all") list = list.filter((v) => typeOf(v) === typeFilter);
    if (q) {
      list = list.filter((v) =>
        [v.doctor, v.specialty, v.hospital, v.reason, v.notes].some((f) => (f || "").toLowerCase().includes(q))
      );
    }
    return [...list].sort(tab === "upcoming" ? byDateAsc : byDateDesc);
  }, [visits, tab, query, typeFilter]);

  // ─── actions ───────────────────────────────────────────────────────────────
  const openNew = (preset = {}) => {
    setFormError("");
    setForm({ data: { ...EMPTY, ...preset }, editingId: null, title: preset.status === "completed" ? "Log a past visit" : "Book an appointment" });
  };

  const openEdit = (v, overrides = {}, title = "Edit") => {
    setFormError("");
    setForm({
      data: { ...EMPTY, ...v, type: typeOf(v), status: statusOf(v), remindDaysBefore: v.remindDaysBefore ?? 1, ...overrides },
      editingId: v._id,
      title,
    });
  };

  const openFollowUp = (v) =>
    openNew({
      type: typeOf(v) === "test" ? "appointment" : typeOf(v),
      doctor: v.doctor || "",
      specialty: v.specialty || "",
      doctorPhone: v.doctorPhone || "",
      hospital: v.hospital || "",
      hospitalPhone: v.hospitalPhone || "",
      reason: v.reason ? `Follow-up: ${v.reason.replace(/^Follow-up:\s*/i, "")}` : "Follow-up",
    });

  const save = async () => {
    const d = form.data;
    const meta = VISIT_TYPES[d.type] || VISIT_TYPES.appointment;
    if (meta.hasDoctor && !d.doctor.trim() && !d.hospital.trim() && !d.reason.trim()) {
      return setFormError("Add the doctor, the hospital or the reason.");
    }
    if (!meta.hasDoctor && !d.reason.trim()) return setFormError("Add a title (for example the medicine name).");
    if (d.status !== "upcoming" && !d.date) return setFormError("Pick the date of the visit.");
    if (d.status === "completed" && d.date > todayISO) return setFormError("A completed visit can't be in the future.");

    const payload = {
      type: d.type,
      status: d.status,
      date: d.date,
      time: d.time,
      reason: d.reason,
      notes: d.notes,
      remindDaysBefore: Number(d.remindDaysBefore),
      doctor: meta.hasDoctor ? d.doctor : "",
      specialty: meta.hasDoctor ? d.specialty : "",
      doctorPhone: meta.hasDoctor ? d.doctorPhone : "",
      hospital: meta.hasDoctor ? d.hospital : "",
      hospitalPhone: meta.hasDoctor ? d.hospitalPhone : "",
    };

    setSaving(true);
    setFormError("");
    try {
      if (form.editingId) {
        const updated = await updateVisit(form.editingId, payload);
        setVisits((prev) => prev.map((v) => (v._id === form.editingId ? updated : v)));
        changed("Saved");
      } else {
        const saved = await addVisit(payload);
        setVisits((prev) => [saved, ...prev]);
        changed(payload.status === "upcoming" ? "Appointment added" : "Visit saved");
      }
      if (payload.date) {
        const dd = parseISODate(payload.date);
        setCalMonth(dd.getMonth());
        setCalYear(dd.getFullYear());
        setSelectedDay(payload.date);
      }
      setForm(null);
    } catch (err) {
      setFormError(err.message || "Could not save. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (v, status) => {
    try {
      const updated = await updateVisit(v._id, { status });
      setVisits((prev) => prev.map((x) => (x._id === v._id ? updated : x)));
      changed(`Marked as ${VISIT_STATUSES[status].label.toLowerCase()}`);
    } catch (err) {
      setFlash(err.message || "Could not update");
    }
  };

  const remove = async (v) => {
    try {
      await deleteVisit(v._id);
      setVisits((prev) => prev.filter((x) => x._id !== v._id));
      setConfirmDelete(null);
      changed("Deleted");
    } catch (err) {
      setFlash(err.message || "Could not delete");
    }
  };


  // ─── calendar data ─────────────────────────────────────────────────────────
  const monthLabel = new Date(calYear, calMonth).toLocaleString("en-IN", { month: "long", year: "numeric" });
  const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
  const offset = new Date(calYear, calMonth, 1).getDay();
  const monthPrefix = `${calYear}-${String(calMonth + 1).padStart(2, "0")}-`;

  const byDay = useMemo(() => {
    const map = {};
    visits.forEach((v) => {
      if (!v.date || statusOf(v) === "cancelled") return;
      (map[v.date] = map[v.date] || []).push(v);
    });
    return map;
  }, [visits]);

  const moveMonth = (delta) => {
    const d = new Date(calYear, calMonth + delta, 1);
    setCalMonth(d.getMonth());
    setCalYear(d.getFullYear());
  };

  const selectedItems = (byDay[selectedDay] || []).slice().sort(byDateAsc);

  // ─── render ────────────────────────────────────────────────────────────────
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* TOP BAR */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <div style={{ color: t.muted, fontSize: 14, maxWidth: 560 }}>
          Book appointments, keep every doctor visit's details in one place, and get reminded before each one.
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Btn t={t} icon="ClipboardPlus" onClick={() => openNew({ status: "completed", date: todayISO, remindDaysBefore: -1 })}>
            Log past visit
          </Btn>
          <Btn t={t} primary icon="CalendarPlus" onClick={() => openNew({ date: selectedDay >= todayISO ? selectedDay : "" })}>
            Book appointment
          </Btn>
        </div>
      </div>

      {/* STATS */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
        <Stat t={t} icon="CalendarClock" color={palette.primary} label="Upcoming" value={stats.upcoming}
          sub={next ? `Next: ${whenText(daysUntil(next)).toLowerCase()}` : "Nothing booked"} />
        <Stat t={t} icon="CalendarX" color={stats.overdue ? palette.red : t.muted} label="Need an update" value={stats.overdue}
          sub={stats.overdue ? "Past date, not marked done" : "All up to date"} />
        <Stat t={t} icon="History" color={palette.green} label={`Visits in ${thisYear}`} value={stats.visitsThisYear} sub="Completed" />
        <Stat t={t} icon="Stethoscope" color={palette.amber} label="Doctors" value={stats.doctors} sub="Seen or booked" />
      </div>

      {flash && (
        <div style={{ padding: "10px 14px", borderRadius: 10, background: darkMode ? "#12331f" : palette.greenSoft, color: palette.green, fontSize: 13, fontWeight: 600 }}>
          {flash}
        </div>
      )}

      {loadError && (
        <Card darkMode={darkMode}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <div style={{ color: palette.red, fontSize: 14 }}>{loadError}</div>
            <Btn t={t} icon="RefreshCw" onClick={load}>Try again</Btn>
          </div>
        </Card>
      )}

      {/* NEXT APPOINTMENT */}
      <div>
        <Card darkMode={darkMode}>
          <SectionHead t={t} icon="BellRing">Next appointment</SectionHead>
          {loading ? (
            <Muted t={t}>Loading…</Muted>
          ) : next ? (
            <NextCard t={t} v={next} onEdit={() => openEdit(next)} />
          ) : (
            <Muted t={t}>
              No appointment booked.{" "}
              <LinkBtn onClick={() => openNew()}>Book one</LinkBtn>
            </Muted>
          )}
        </Card>

      </div>

      {/* NEEDS UPDATE */}
      {overdue.length > 0 && (
        <Card darkMode={darkMode} style={{ borderLeft: `4px solid ${palette.red}` }}>
          <SectionHead t={t} icon="CalendarX">Did these happen?</SectionHead>
          <div style={{ display: "grid", gap: 10 }}>
            {overdue.map((v) => (
              <div key={v._id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap", padding: 12, borderRadius: 10, background: t.soft }}>
                <div>
                  <div style={{ fontWeight: 600, color: t.text, fontSize: 14 }}>{titleOf(v)}</div>
                  <div style={{ fontSize: 12, color: t.muted, marginTop: 2 }}>
                    {formatDay(v.date)} · {whenText(daysUntil(v))}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <Btn t={t} small icon="CircleCheck" onClick={() => openEdit(v, { status: "completed", remindDaysBefore: -1 }, "Log what happened")}>Yes, done</Btn>
                  <Btn t={t} small icon="CircleX" onClick={() => setStatus(v, "missed")}>Missed</Btn>
                  <Btn t={t} small icon="Repeat" onClick={() => openEdit(v, { date: "", status: "upcoming" }, "Reschedule")}>Reschedule</Btn>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* CALENDAR + SELECTED DAY */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 20, alignItems: "start" }}>
        <Card darkMode={darkMode}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
            <IconBtn t={t} icon="ChevronLeft" title="Previous month" onClick={() => moveMonth(-1)} />
            <div style={{ fontWeight: 700, fontSize: 16, color: t.text }}>{monthLabel}</div>
            <IconBtn t={t} icon="ChevronRight" title="Next month" onClick={() => moveMonth(1)} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginBottom: 4 }}>
            {WEEKDAYS.map((d) => (
              <div key={d} style={{ textAlign: "center", fontSize: 11, color: t.muted, fontWeight: 700 }}>{d}</div>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
            {Array.from({ length: offset }).map((_, i) => <div key={`e${i}`} />)}
            {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
              const iso = `${monthPrefix}${String(day).padStart(2, "0")}`;
              const items = byDay[iso] || [];
              const isToday = iso === todayISO;
              const isSel = iso === selectedDay;
              return (
                <button
                  key={day}
                  onClick={() => setSelectedDay(iso)}
                  title={items.map(titleOf).join("\n") || undefined}
                  style={{
                    minHeight: 46,
                    padding: "6px 2px",
                    borderRadius: 8,
                    border: isSel ? `2px solid ${palette.primary}` : isToday ? `1px solid ${palette.primary}` : "1px solid transparent",
                    background: isSel ? palette.primary + "18" : items.length ? t.soft : "transparent",
                    color: isToday ? palette.primary : t.text,
                    fontWeight: isToday || items.length ? 700 : 400,
                    fontSize: 13,
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 3,
                    fontFamily: "inherit",
                  }}
                >
                  {day}
                  <span style={{ display: "flex", gap: 2, flexWrap: "wrap", justifyContent: "center" }}>
                    {items.slice(0, 4).map((v) => (
                      <span key={v._id} style={{ width: 6, height: 6, borderRadius: "50%", background: typeMeta(v).color, opacity: statusOf(v) === "upcoming" ? 1 : 0.45 }} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", marginTop: 14, fontSize: 11, color: t.muted }}>
            {Object.entries(VISIT_TYPES).map(([k, m]) => (
              <span key={k} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: m.color }} />
                {m.short}
              </span>
            ))}
            <span>· faded = done</span>
          </div>
        </Card>

        <Card darkMode={darkMode}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 14 }}>
            <div style={{ fontWeight: 700, fontSize: 15, color: t.text }}>{formatDay(selectedDay, { weekday: "long", day: "numeric", month: "long" })}</div>
            <Btn
              t={t}
              small
              icon="Plus"
              onClick={() =>
                selectedDay >= todayISO
                  ? openNew({ date: selectedDay })
                  : openNew({ date: selectedDay, status: "completed", remindDaysBefore: -1 })
              }
            >
              {selectedDay >= todayISO ? "Add" : "Log visit"}
            </Btn>
          </div>
          {selectedItems.length === 0 ? (
            <Muted t={t}>Nothing on this day.</Muted>
          ) : (
            <div style={{ display: "grid", gap: 10 }}>
              {selectedItems.map((v) => (
                <VisitRow key={v._id} t={t} v={v} compact
                  onEdit={() => openEdit(v)}
                  onDone={() => openEdit(v, { status: "completed", remindDaysBefore: -1 }, "Log what happened")}
                  onFollowUp={() => openFollowUp(v)}
                  confirming={confirmDelete === v._id}
                  onAskDelete={() => setConfirmDelete(v._id)}
                  onCancelDelete={() => setConfirmDelete(null)}
                  onDelete={() => remove(v)}
                />
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* LIST */}
      <Card darkMode={darkMode}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 6, padding: 4, borderRadius: 10, background: t.soft }}>
            {[
              ["upcoming", `Upcoming (${upcoming.length})`],
              ["history", "History"],
              ["all", "All"],
            ].map(([id, label]) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                style={{
                  padding: "7px 14px",
                  borderRadius: 8,
                  border: "none",
                  cursor: "pointer",
                  fontSize: 13,
                  fontWeight: 600,
                  fontFamily: "inherit",
                  background: tab === id ? t.card : "transparent",
                  color: tab === id ? palette.primary : t.muted,
                  boxShadow: tab === id ? "0 1px 2px rgba(16,24,40,0.1)" : "none",
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", flex: "1 1 260px", justifyContent: "flex-end" }}>
            <div style={{ position: "relative", flex: "1 1 180px", maxWidth: 280 }}>
              <Icon name="Search" size={15} style={{ position: "absolute", left: 10, top: 11, color: t.muted }} />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search doctor, hospital, reason…" style={{ ...inputStyle(t), paddingLeft: 32 }} />
            </div>
            <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ ...inputStyle(t), width: "auto" }}>
              <option value="all">All types</option>
              {Object.entries(VISIT_TYPES).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
            </select>
          </div>
        </div>

        {loading ? (
          <Muted t={t}>Loading…</Muted>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: "30px 10px", color: t.muted, fontSize: 14 }}>
            <Icon name="CalendarHeart" size={32} style={{ color: t.muted }} />
            <div style={{ marginTop: 8 }}>
              {visits.length === 0
                ? "No visits or appointments yet."
                : query || typeFilter !== "all"
                  ? "Nothing matches your search."
                  : tab === "upcoming"
                    ? "No upcoming appointments."
                    : "No past visits yet."}
            </div>
            {visits.length === 0 && (
              <div style={{ marginTop: 12, display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                <Btn t={t} primary icon="CalendarPlus" onClick={() => openNew()}>Book appointment</Btn>
                <Btn t={t} icon="ClipboardPlus" onClick={() => openNew({ status: "completed", date: todayISO, remindDaysBefore: -1 })}>Log past visit</Btn>
              </div>
            )}
          </div>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {filtered.map((v) => (
              <VisitRow key={v._id} t={t} v={v}
                onEdit={() => openEdit(v)}
                onDone={() => openEdit(v, { status: "completed", remindDaysBefore: -1 }, "Log what happened")}
                onFollowUp={() => openFollowUp(v)}
                onShowDay={v.date ? () => {
                  const d = parseISODate(v.date);
                  setCalMonth(d.getMonth());
                  setCalYear(d.getFullYear());
                  setSelectedDay(v.date);
                  window.scrollTo?.({ top: 0, behavior: "smooth" });
                } : null}
                confirming={confirmDelete === v._id}
                onAskDelete={() => setConfirmDelete(v._id)}
                onCancelDelete={() => setConfirmDelete(null)}
                onDelete={() => remove(v)}
              />
            ))}
          </div>
        )}
      </Card>

      {form && (
        <VisitForm
          t={t}
          form={form}
          setData={(patch) => setForm((f) => ({ ...f, data: { ...f.data, ...patch } }))}
          error={formError}
          saving={saving}
          todayISO={todayISO}
          onSave={save}
          onClose={() => setForm(null)}
        />
      )}
    </div>
  );
}

// ─── NEXT APPOINTMENT CARD ───────────────────────────────────────────────────
function NextCard({ t, v, onEdit }) {
  const meta = typeMeta(v);
  const days = daysUntil(v);
  const gcal = googleCalendarUrl(v);
  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
        <DateBlock t={t} v={v} color={meta.color} />
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 16, color: t.text }}>{titleOf(v)}</div>
          <div style={{ fontSize: 13, color: t.muted, marginTop: 3 }}>
            <b style={{ color: days <= 1 ? palette.amber : palette.primary }}>{whenText(days)}</b>
            {v.time && ` · ${formatTime(v.time)}`}
            {v.hospital && ` · ${v.hospital}`}
          </div>
          {v.specialty && <div style={{ fontSize: 12, color: t.muted, marginTop: 2 }}>{v.specialty}</div>}
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {v.doctorPhone && <PhoneLink t={t} phone={v.doctorPhone} label="Call doctor" />}
        {v.hospitalPhone && <PhoneLink t={t} phone={v.hospitalPhone} label="Call hospital" />}
        <Btn t={t} small icon="Download" onClick={() => downloadICS(v)}>Add to phone calendar</Btn>
        {gcal && <Btn t={t} small icon="CalendarPlus" onClick={() => window.open(gcal, "_blank", "noopener")}>Google Calendar</Btn>}
        <Btn t={t} small icon="Pencil" onClick={onEdit}>Edit</Btn>
      </div>
    </div>
  );
}

// ─── ONE ROW ─────────────────────────────────────────────────────────────────
function VisitRow({ t, v, compact, onEdit, onDone, onFollowUp, onShowDay, confirming, onAskDelete, onCancelDelete, onDelete }) {
  const [open, setOpen] = useState(false);
  const meta = typeMeta(v);
  const status = statusOf(v);
  const st = VISIT_STATUSES[status];
  const days = daysUntil(v);
  const overdue = isOverdue(v);
  const upcoming = status === "upcoming";

  const details = [
    v.hospital && { icon: "Building2", text: v.hospital },
    v.time && { icon: "Clock", text: formatTime(v.time) },
    v.specialty && { icon: "Stethoscope", text: v.specialty },
  ].filter(Boolean);

  return (
    <div style={{ padding: 14, borderRadius: 12, background: t.soft, borderLeft: `4px solid ${meta.color}`, opacity: status === "cancelled" ? 0.7 : 1 }}>
      <div style={{ display: "flex", gap: 14, alignItems: "flex-start", justifyContent: "space-between", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 14, alignItems: "flex-start", minWidth: 0, flex: "1 1 260px" }}>
          {!compact && <DateBlock t={t} v={v} color={meta.color} onClick={onShowDay} />}
          <div style={{ minWidth: 0, display: "grid", gap: 5 }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: t.text, textDecoration: status === "cancelled" ? "line-through" : "none" }}>
              {titleOf(v)}
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
              <Pill color={meta.color} icon={meta.icon}>{meta.short}</Pill>
              <Pill color={overdue ? palette.red : st.color}>{overdue ? "Needs update" : st.label}</Pill>
              {upcoming && days !== null && days >= 0 && <span style={{ fontSize: 12, color: days <= 1 ? palette.amber : t.muted, fontWeight: 600 }}>{whenText(days)}</span>}
              {upcoming && !v.date && <span style={{ fontSize: 12, color: t.muted }}>Date not fixed yet</span>}
            </div>
            {details.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", fontSize: 12.5, color: t.muted }}>
                {details.map((d) => (
                  <span key={d.icon} style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                    <Icon name={d.icon} size={13} /> {d.text}
                  </span>
                ))}
              </div>
            )}
            {(v.doctorPhone || v.hospitalPhone) && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {v.doctorPhone && <PhoneLink t={t} phone={v.doctorPhone} label="Doctor" />}
                {v.hospitalPhone && <PhoneLink t={t} phone={v.hospitalPhone} label="Hospital" />}
              </div>
            )}
            {v.notes && (
              <div style={{ fontSize: 12.5, color: t.muted, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
                {open || v.notes.length <= 140 ? v.notes : `${v.notes.slice(0, 140)}…`}
                {v.notes.length > 140 && <LinkBtn onClick={() => setOpen((o) => !o)}>{open ? " less" : " more"}</LinkBtn>}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
          {confirming ? (
            <>
              <span style={{ fontSize: 12, color: t.muted }}>Delete?</span>
              <Btn t={t} small danger onClick={onDelete}>Delete</Btn>
              <Btn t={t} small onClick={onCancelDelete}>Keep</Btn>
            </>
          ) : (
            <>
              {upcoming && (days ?? 1) <= 0 && <Btn t={t} small icon="CircleCheck" onClick={onDone}>Mark done</Btn>}
              {status === "completed" && meta.hasDoctor && <Btn t={t} small icon="Repeat" onClick={onFollowUp}>Follow-up</Btn>}
              {upcoming && v.date && <IconBtn t={t} icon="Download" title="Add to phone / Google calendar (.ics)" onClick={() => downloadICS(v)} />}
              <IconBtn t={t} icon="Pencil" title="Edit" onClick={onEdit} />
              <IconBtn t={t} icon="Trash2" title="Delete" onClick={onAskDelete} danger />
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── ADD / EDIT FORM ─────────────────────────────────────────────────────────
function VisitForm({ t, form, setData, error, saving, todayISO, onSave, onClose }) {
  const d = form.data;
  const meta = VISIT_TYPES[d.type] || VISIT_TYPES.appointment;
  const isPast = d.status !== "upcoming";

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const field = (label, el, full) => (
    <label style={{ display: "grid", gap: 5, gridColumn: full ? "1 / -1" : undefined }}>
      <span style={{ fontSize: 12, fontWeight: 600, color: t.muted }}>{label}</span>
      {el}
    </label>
  );
  const input = (key, props = {}) => (
    <input value={d[key] ?? ""} onChange={(e) => setData({ [key]: e.target.value })} style={inputStyle(t)} {...props} />
  );

  return (
    <div
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      style={{ position: "fixed", inset: 0, background: "rgba(8,15,28,0.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1200, padding: 16 }}
    >
      <div style={{ background: t.card, borderRadius: 14, width: "min(640px, 100%)", maxHeight: "92vh", overflowY: "auto", boxShadow: "0 18px 48px rgba(0,0,0,0.25)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "18px 22px", borderBottom: `1px solid ${t.border}` }}>
          <div style={{ fontWeight: 700, fontSize: 17, color: t.text }}>{form.title}</div>
          <IconBtn t={t} icon="X" title="Close" onClick={onClose} />
        </div>

        <div style={{ padding: 22, display: "grid", gap: 18 }}>
          {/* type */}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {Object.entries(VISIT_TYPES).map(([k, m]) => (
              <button
                key={k}
                type="button"
                onClick={() => setData({ type: k })}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 999, cursor: "pointer",
                  fontSize: 13, fontWeight: 600, fontFamily: "inherit",
                  border: `1px solid ${d.type === k ? m.color : t.border}`,
                  background: d.type === k ? m.color + "1f" : "transparent",
                  color: d.type === k ? m.color : t.muted,
                }}
              >
                <Icon name={m.icon} size={14} /> {m.label}
              </button>
            ))}
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
            {field(
              "Status",
              <select value={d.status} onChange={(e) => setData({ status: e.target.value, remindDaysBefore: e.target.value === "upcoming" ? (d.remindDaysBefore < 0 ? 1 : d.remindDaysBefore) : -1 })} style={inputStyle(t)}>
                {Object.entries(VISIT_STATUSES).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}
              </select>
            )}
            {field(isPast ? "Date of visit" : "Date (leave empty if not fixed yet)", input("date", { type: "date", min: isPast ? undefined : todayISO, max: d.status === "completed" ? todayISO : undefined }))}
            {field("Time", input("time", { type: "time" }))}
            {!isPast &&
              field(
                "Remind me",
                <select value={d.remindDaysBefore} onChange={(e) => setData({ remindDaysBefore: Number(e.target.value) })} style={inputStyle(t)}>
                  {REMINDER_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              )}
          </div>

          {meta.hasDoctor ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14 }}>
              {field(d.type === "test" ? "Test / reason" : "Reason for visit", input("reason", { placeholder: d.type === "test" ? "e.g. CBC blood test" : "e.g. Fever, follow-up" }), true)}
              {field(d.type === "test" ? "Referred by (doctor)" : "Doctor", input("doctor", { placeholder: "e.g. Dr. Mehta" }))}
              {field("Speciality", input("specialty", { placeholder: "e.g. Cardiologist" }))}
              {field("Doctor phone", input("doctorPhone", { type: "tel", placeholder: "+91…" }))}
              {field(d.type === "test" ? "Lab / hospital" : "Hospital / clinic", input("hospital", { placeholder: "e.g. City Hospital" }))}
              {field("Hospital phone", input("hospitalPhone", { type: "tel", placeholder: "+91…" }))}
            </div>
          ) : (
            field(d.type === "medicine" ? "Medicine" : "Title", input("reason", { placeholder: d.type === "medicine" ? "e.g. Vitamin D 60K" : "e.g. Physiotherapy session" }), true)
          )}

          {field(
            isPast ? "Notes (diagnosis, advice, medicines prescribed…)" : "Notes",
            <textarea value={d.notes ?? ""} onChange={(e) => setData({ notes: e.target.value })} rows={isPast ? 4 : 3} style={{ ...inputStyle(t), resize: "vertical", fontFamily: "inherit" }} />,
            true
          )}

          {error && <div style={{ color: palette.red, fontSize: 13 }}>{error}</div>}
        </div>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, padding: "14px 22px", borderTop: `1px solid ${t.border}` }}>
          <Btn t={t} onClick={onClose}>Cancel</Btn>
          <Btn t={t} primary onClick={onSave} disabled={saving}>{saving ? "Saving…" : form.editingId ? "Save changes" : isPast ? "Save visit" : "Book"}</Btn>
        </div>
      </div>
    </div>
  );
}

// ─── SMALL PIECES ────────────────────────────────────────────────────────────
function DateBlock({ t, v, color, onClick }) {
  const d = parseISODate(v.date);
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick || undefined}
      title={onClick ? "Show on calendar" : undefined}
      style={{
        width: 54, minWidth: 54, padding: "6px 0", borderRadius: 10, textAlign: "center", border: "none",
        background: color + "1a", color, cursor: onClick ? "pointer" : "default", fontFamily: "inherit",
      }}
    >
      {d ? (
        <>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase" }}>{d.toLocaleString("en-IN", { month: "short" })}</div>
          <div style={{ fontSize: 20, fontWeight: 800, lineHeight: 1.1 }}>{d.getDate()}</div>
          <div style={{ fontSize: 10, opacity: 0.8 }}>{d.getFullYear()}</div>
        </>
      ) : (
        <div style={{ fontSize: 11, fontWeight: 700, padding: "8px 0" }}>TBD</div>
      )}
    </Tag>
  );
}

function Stat({ t, icon, color, label, value, sub }) {
  return (
    <div style={{ background: t.card, border: `1px solid ${t.border}`, borderRadius: 12, padding: 16, display: "flex", gap: 12, alignItems: "center" }}>
      <div style={{ width: 40, height: 40, borderRadius: 10, background: color + "1a", color, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={20} />
      </div>
      <div>
        <div style={{ fontSize: 12, color: t.muted, fontWeight: 600 }}>{label}</div>
        <div style={{ fontSize: 22, fontWeight: 800, color: t.text, lineHeight: 1.15 }}>{value}</div>
        <div style={{ fontSize: 12, color: t.muted }}>{sub}</div>
      </div>
    </div>
  );
}

function SectionHead({ t, icon, children }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: 15, color: t.text, marginBottom: 14 }}>
      <Icon name={icon} size={17} style={{ color: palette.primary }} />
      {children}
    </div>
  );
}

function Pill({ color, icon, children }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 999, fontSize: 11, fontWeight: 700, color, background: color + "1a" }}>
      {icon && <Icon name={icon} size={11} />}
      {children}
    </span>
  );
}

function PhoneLink({ t, phone, label }) {
  return (
    <a
      href={`tel:${phone.replace(/[^\d+]/g, "")}`}
      style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "4px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600, color: palette.primary, background: palette.primary + "14", textDecoration: "none" }}
    >
      <Icon name="Phone" size={12} /> {label}: {phone}
    </a>
  );
}

function Btn({ t, primary, danger, small, icon, onClick, disabled, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={{
        display: "inline-flex", alignItems: "center", gap: 6,
        padding: small ? "6px 11px" : "10px 16px",
        borderRadius: small ? 8 : 10,
        fontSize: small ? 12 : 14, fontWeight: 600, fontFamily: "inherit",
        cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.6 : 1,
        border: primary || danger ? "none" : `1px solid ${t.border}`,
        background: primary ? palette.primary : danger ? palette.red : t.card,
        color: primary || danger ? "#fff" : t.text,
        boxShadow: "0 1px 2px rgba(16,24,40,0.06)",
        whiteSpace: "nowrap",
      }}
    >
      {icon && <Icon name={icon} size={small ? 13 : 15} />}
      {children}
    </button>
  );
}

function IconBtn({ t, icon, title, onClick, danger }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      style={{ width: 32, height: 32, borderRadius: 8, border: `1px solid ${t.border}`, background: t.card, color: danger ? palette.red : t.muted, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
    >
      <Icon name={icon} size={15} />
    </button>
  );
}

function LinkBtn({ onClick, children }) {
  return (
    <button type="button" onClick={onClick} style={{ border: "none", background: "none", padding: 0, color: palette.primary, fontWeight: 600, cursor: "pointer", fontSize: "inherit", fontFamily: "inherit" }}>
      {children}
    </button>
  );
}

function Muted({ t, children }) {
  return <div style={{ fontSize: 13, color: t.muted }}>{children}</div>;
}

const inputStyle = (t) => ({
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 12px",
  borderRadius: 10,
  fontSize: 14,
  border: `1px solid ${t.dark ? "#253650" : "#d1d5db"}`,
  background: t.dark ? "#0b1522" : "#fff",
  color: t.text,
  outline: "none",
  fontFamily: "inherit",
  colorScheme: t.dark ? "dark" : "light",
});
