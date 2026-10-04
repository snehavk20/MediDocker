import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  CalendarDays,
  Stethoscope,
  FileText,
  Wallet,
  Droplet,
  Phone,
  TriangleAlert,
  RefreshCw,
} from "lucide-react";

import { palette } from "../data/constants.js";
import { Card } from "./SharedUI.jsx";
import { dashTheme, IconBadge } from "./DashboardUI.jsx";
import HealthHistoryCard from "./HealthHistoryCard.jsx";
import ExpenseInsightsCard from "./ExpenseInsightsCard.jsx";

import {
  getExpenses,
  getDoctorVisits,
  getCalendarEvents,
  getPrescriptions,
  getReportOverview,
  getReportHistory,
} from "../data/api.js";

import {
  analyzeExpenses,
  formatDate,
  formatINR,
  nextAppointment,
  parseLocalDate,
} from "../data/dashboardInsights.js";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

const initials = (name = "") =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "U";

// settled promise -> { data, error }
const settle = (r) =>
  r.status === "fulfilled" ? { data: r.value, error: null } : { data: null, error: r.reason };

export default function DashboardPage({ darkMode, userProfile = {}, setActivePage }) {
  const t = dashTheme(darkMode);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({});
  const [historyState, setHistoryState] = useState({ data: null, error: null, loading: false });
  const [updatedAt, setUpdatedAt] = useState(null);

  // Quick-stat columns follow the available width: 4 / 2 / 1 (no orphan tile)
  const rootRef = useRef(null);
  const [statCols, setStatCols] = useState(4);
  const [wide, setWide] = useState(true); // two cards side by side
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      const w = entry.contentRect.width;
      setStatCols(w >= 900 ? 4 : w >= 480 ? 2 : 1);
      setWide(w >= 960);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    const today = new Date();
    const next = new Date(today.getFullYear(), today.getMonth() + 1, 1);

    const [overview, prescriptions, expenses, visits, calThis, calNext] = (
      await Promise.allSettled([
        getReportOverview(),
        getPrescriptions(),
        getExpenses(),
        getDoctorVisits(),
        getCalendarEvents(today.getMonth(), today.getFullYear()),
        getCalendarEvents(next.getMonth(), next.getFullYear()),
      ])
    ).map(settle);

    setData({
      overview,
      prescriptions,
      expenses,
      visits,
      calendar: {
        data: [...(calThis.data || []), ...(calNext.data || [])],
        error: calThis.error && calNext.error,
      },
    });
    setUpdatedAt(new Date());
    setLoading(false);

    // Trend / pattern analysis (needs the analysis service) — optional
    if (overview.data?.analyzedCount > 0) {
      setHistoryState((h) => ({ ...h, loading: true }));
      try {
        setHistoryState({ data: await getReportHistory(), error: null, loading: false });
      } catch (err) {
        setHistoryState({ data: null, error: err, loading: false });
      }
    } else {
      setHistoryState({ data: null, error: null, loading: false });
    }
  }, []);

  // Open one report on the Reports page (ReportsPage picks this up on load).
  // Analysed reports open with their saved analysis; others just show the file.
  const openReport = useCallback(
    (reportId, analyzed) => {
      try {
        sessionStorage.setItem("medidocker:openReport", JSON.stringify({ id: reportId, analyze: !!analyzed }));
      } catch {
        /* storage unavailable - just open the Reports page */
      }
      setActivePage?.("reports");
    },
    [setActivePage]
  );

  useEffect(() => {
    load();
  }, [load]);

  const expenseStats = useMemo(
    () => (data.expenses?.data ? analyzeExpenses(data.expenses.data) : null),
    [data.expenses]
  );

  // ─── Profile ───────────────────────────────────────────────────────────────
  const name = userProfile.name || "there";
  const h = parseFloat(userProfile.height);
  const w = parseFloat(userProfile.weight);
  const bmi = h > 0 && w > 0 ? (w / (h / 100) ** 2).toFixed(1) : userProfile.bmi || null;
  const allergies = (userProfile.allergies || []).filter(Boolean);

  const profileFacts = [
    userProfile.age && `${userProfile.age} yrs`,
    userProfile.gender,
    userProfile.height && `${userProfile.height} cm`,
    userProfile.weight && `${userProfile.weight} kg`,
    bmi && `BMI ${bmi}`,
  ].filter(Boolean);

  // ─── Quick stats ───────────────────────────────────────────────────────────
  const appt = nextAppointment(data.calendar?.data);
  const visits = Array.isArray(data.visits?.data) ? data.visits.data : [];
  const pastVisits = visits
    .map((v) => ({ ...v, when: parseLocalDate(v.date) }))
    .filter((v) => v.when && v.when <= new Date())
    .sort((a, b) => b.when - a.when);
  const overview = data.overview?.data;
  const rxCount = Array.isArray(data.prescriptions?.data) ? data.prescriptions.data.length : null;

  const daysUntil = appt
    ? Math.round((appt.when - new Date(new Date().setHours(0, 0, 0, 0))) / 86400000)
    : null;

  const quickStats = [
    {
      icon: CalendarDays,
      label: "Next appointment",
      value: appt ? appt.label || "Appointment" : "None scheduled",
      sub: appt
        ? `${formatDate(appt.when, { weekday: "short", day: "numeric", month: "short" })} · ${
            daysUntil === 0 ? "today" : daysUntil === 1 ? "tomorrow" : `in ${daysUntil} days`
          }`
        : "Add one in Calendar",
      error: data.calendar?.error,
      page: "calendar",
    },
    {
      icon: Stethoscope,
      label: "Doctor visits",
      value: visits.length,
      sub: pastVisits[0]
        ? `Last: ${pastVisits[0].doctor || pastVisits[0].hospital || "visit"} · ${formatDate(pastVisits[0].when)}`
        : "No visits recorded",
      error: data.visits?.error,
      page: "doctors",
    },
    {
      icon: FileText,
      label: "Medical records",
      value: overview || rxCount !== null ? (overview?.reportCount || 0) + (rxCount || 0) : "—",
      sub: `${overview?.reportCount ?? "—"} reports · ${rxCount ?? "—"} prescriptions`,
      error: data.overview?.error && data.prescriptions?.error,
      page: "reports",
    },
    {
      icon: Wallet,
      label: "Spent this month",
      value: expenseStats?.hasData ? formatINR(expenseStats.thisMonthSpend) : formatINR(0),
      sub: expenseStats?.hasData ? `${formatINR(expenseStats.yearToDate)} so far in ${expenseStats.thisYear}` : "No expenses recorded",
      error: data.expenses?.error,
      page: "expenses",
    },
  ];

  return (
    <div ref={rootRef} style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 1280, width: "100%", margin: "0 auto" }}>
      {/* ── Welcome / patient summary ── */}
      <Card darkMode={darkMode} style={{ padding: 22 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 20, flexWrap: "wrap", alignItems: "center" }}>
          <div style={{ display: "flex", gap: 16, alignItems: "center", minWidth: 0 }}>
            <div
              aria-hidden="true"
              style={{
                width: 56,
                height: 56,
                borderRadius: "50%",
                background: `${palette.primary}`,
                color: "#fff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontWeight: 800,
                fontSize: 20,
                flexShrink: 0,
              }}
            >
              {initials(userProfile.name)}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, color: t.muted }}>{greeting()},</div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: t.text }}>{name}</h1>
              {profileFacts.length > 0 && (
                <div style={{ fontSize: 13, color: t.muted, marginTop: 4 }}>{profileFacts.join(" · ")}</div>
              )}
            </div>
          </div>

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "stretch" }}>
            <ProfileChip t={t} icon={Droplet} label="Blood group" value={userProfile.bloodGroup || "—"} color={t.bad} bg={t.badBg} />
            <ProfileChip
              t={t}
              icon={TriangleAlert}
              label="Allergies"
              value={allergies.length ? allergies.join(", ") : "None listed"}
              color={t.warn}
              bg={t.warnBg}
            />
            <ProfileChip t={t} icon={Phone} label="Emergency contact" value={userProfile.emergencyContact || "Not set"} color={t.accent} bg={t.accentBg} />
          </div>
        </div>
      </Card>

      {/* ── Quick stats ── */}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${statCols}, minmax(0, 1fr))`, gap: 16 }}>
        {quickStats.map((s) => (
          <button
            key={s.label}
            type="button"
            onClick={() => setActivePage?.(s.page)}
            style={{
              textAlign: "left",
              background: t.surface,
              border: `1px solid ${t.border}`,
              borderRadius: 10,
              padding: 18,
              cursor: setActivePage ? "pointer" : "default",
              boxShadow: "0 1px 3px rgba(0,0,0,0.07), 0 4px 16px rgba(0,0,0,0.05)",
              fontFamily: "inherit",
              minWidth: 0,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <IconBadge icon={s.icon} color={t.accent} bg={t.accentBg} size={34} />
              <span style={{ fontSize: 13, fontWeight: 600, color: t.muted }}>{s.label}</span>
            </div>
            {loading ? (
              <div style={{ height: 44, marginTop: 12, borderRadius: 8, background: t.chip }} />
            ) : s.error ? (
              <div style={{ marginTop: 12, fontSize: 13, color: t.bad }}>Couldn't load</div>
            ) : (
              <>
                <div
                  style={{
                    fontSize: 20,
                    fontWeight: 800,
                    color: t.text,
                    marginTop: 12,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {s.value}
                </div>
                <div style={{ fontSize: 12, color: t.muted, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {s.sub}
                </div>
              </>
            )}
          </button>
        ))}
      </div>

      {/* ── Main sections ── */}
      {/* Level 1: my health */}
      <HealthHistoryCard
        t={t}
        darkMode={darkMode}
        wide={wide}
        loading={loading}
        error={data.overview?.error}
        onRetry={load}
        overview={overview}
        history={historyState.data}
        historyError={historyState.error}
        historyLoading={historyState.loading}
        prescriptions={data.prescriptions?.data}
        profile={userProfile}
        onNavigate={setActivePage}
        onOpenReport={openReport}
      />

      {/* Level 1: my spending + insurance */}
      <ExpenseInsightsCard
        t={t}
        darkMode={darkMode}
        wide={wide}
        loading={loading}
        error={data.expenses?.error}
        onRetry={load}
        stats={expenseStats}
        profile={userProfile}
        visits={data.visits?.data}
        onNavigate={setActivePage}
      />

      <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 10, fontSize: 12, color: t.faint }}>
        {updatedAt && <span>Updated {updatedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>}
        <button
          type="button"
          onClick={load}
          disabled={loading}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            border: `1px solid ${t.border}`,
            background: t.surface,
            color: t.muted,
            borderRadius: 8,
            padding: "6px 10px",
            fontSize: 12,
            cursor: loading ? "default" : "pointer",
            fontFamily: "inherit",
          }}
        >
          <RefreshCw size={13} aria-hidden="true" /> Refresh
        </button>
      </div>
    </div>
  );
}

function ProfileChip({ t, icon, label, value, color, bg }) {
  return (
    <div
      style={{
        display: "flex",
        gap: 10,
        alignItems: "center",
        padding: "8px 12px",
        borderRadius: 12,
        border: `1px solid ${t.border}`,
        background: t.subtle,
        minWidth: 0,
        maxWidth: 260,
      }}
    >
      <IconBadge icon={icon} color={color} bg={bg} size={30} />
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11, color: t.muted, fontWeight: 600 }}>{label}</div>
        <div
          style={{ fontSize: 13, fontWeight: 700, color: t.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
          title={value}
        >
          {value}
        </div>
      </div>
    </div>
  );
}
