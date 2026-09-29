// ─── src/data/dashboardInsights.js ───────────────────────────────────────────
// Pure calculations for the dashboard. Everything here is derived only from
// data the user has recorded in MediDocker — nothing is estimated from
// outside sources and nothing is invented when data is missing.

// Expense categories used by ExpensesPage
export const EXPENSE_CATEGORIES = [
  "Medicines",
  "Doctor Visit",
  "Diagnostics",
  "Emergency",
  "Other",
];

// Day-to-day (outpatient-type) categories vs unplanned ones
const OUTPATIENT = new Set(["Medicines", "Doctor Visit", "Diagnostics"]);

// ─── FORMATTING ──────────────────────────────────────────────────────────────

const inr = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

export const formatINR = (n) =>
  n === null || n === undefined || Number.isNaN(n) ? "—" : `₹${inr.format(Math.round(n))}`;

// "2026-09-18" -> "18 Sep 2026" (no timezone shift)
export const formatDate = (iso, opts = { day: "numeric", month: "short", year: "numeric" }) => {
  const d = parseLocalDate(iso);
  return d ? d.toLocaleDateString("en-IN", opts) : "—";
};

// ─── DATES ───────────────────────────────────────────────────────────────────

// Parse "YYYY-MM-DD" (or a full ISO string) as a local calendar date.
export function parseLocalDate(value) {
  if (!value) return null;
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

// Last `n` calendar months ending with the month of `today`, oldest first.
export function lastMonths(n, today = new Date()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(today.getFullYear(), today.getMonth() - i, 1);
    out.push({
      key: monthKey(d),
      label: d.toLocaleString("en-US", { month: "short" }),
      year: d.getFullYear(),
    });
  }
  return out;
}

// ─── EXPENSES ────────────────────────────────────────────────────────────────

// Keep only entries with a valid date and a positive amount.
export function cleanExpenses(expenses = []) {
  return (Array.isArray(expenses) ? expenses : [])
    .map((e) => {
      const date = parseLocalDate(e?.date);
      const amount = Number(e?.amount);
      if (!date || !Number.isFinite(amount) || amount <= 0) return null;
      return {
        id: e._id,
        date,
        month: monthKey(date),
        amount,
        category: EXPENSE_CATEGORIES.includes(e.category) ? e.category : "Other",
        reason: String(e.reason || "").trim(),
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.date - a.date);
}

const sum = (list) => list.reduce((s, e) => s + e.amount, 0);

const pctChange = (current, previous) =>
  previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;

/**
 * Everything the expense card shows. All figures come from `expenses`.
 * Returns { hasData, ... } — when hasData is false the card shows an empty state.
 */
export function analyzeExpenses(expenses, today = new Date()) {
  const list = cleanExpenses(expenses);
  if (list.length === 0) return { hasData: false, count: 0 };

  const months12 = lastMonths(12, today);
  const inWindow = (e, months) => months.some((m) => m.key === e.month);

  const byMonth = Object.fromEntries(months12.map((m) => [m.key, 0]));
  list.forEach((e) => {
    if (e.month in byMonth) byMonth[e.month] += e.amount;
  });

  const monthly = months12.map((m) => ({
    key: m.key,
    label: m.label,
    year: m.year,
    amount: byMonth[m.key],
  }));

  const last12 = list.filter((e) => inWindow(e, months12));
  const total = sum(list);
  const total12 = sum(last12);

  const thisMonth = months12[11].key;
  const prevMonth = months12[10].key;
  const thisMonthSpend = byMonth[thisMonth];
  const prevMonthSpend = byMonth[prevMonth];

  const thisYear = today.getFullYear();
  const yearToDate = sum(list.filter((e) => e.date.getFullYear() === thisYear));

  // Last 6 months vs the 6 months before — only when both halves have data.
  const recent6 = monthly.slice(6).reduce((s, m) => s + m.amount, 0);
  const prior6 = monthly.slice(0, 6).reduce((s, m) => s + m.amount, 0);
  const halfYearChange = recent6 > 0 && prior6 > 0 ? pctChange(recent6, prior6) : null;

  // Average over the months that fall inside the 12-month window since the
  // first recorded expense (so a user who started 3 months ago isn't divided by 12).
  const first = list[list.length - 1].date;
  const firstIdx = monthly.findIndex((m) => m.key >= monthKey(first));
  const activeSpan = firstIdx === -1 ? 0 : 12 - firstIdx;
  const monthlyAverage = activeSpan > 0 && total12 > 0 ? total12 / activeSpan : null;

  // Categories (last 12 months; falls back to all-time if the window is empty)
  const catSource = last12.length ? last12 : list;
  const catTotal = sum(catSource) || 1;
  const categories = EXPENSE_CATEGORIES.map((c) => {
    const amount = sum(catSource.filter((e) => e.category === c));
    return { category: c, amount, share: Math.round((amount / catTotal) * 100) };
  })
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const recurring = findRecurring(list, today);

  return {
    hasData: true,
    count: list.length,
    total,
    total12,
    yearToDate,
    thisYear,
    thisMonthSpend,
    prevMonthSpend,
    monthChange: pctChange(thisMonthSpend, prevMonthSpend),
    halfYearChange,
    recent6,
    prior6,
    monthlyAverage,
    activeSpan,
    monthly,
    categories,
    categoryWindow: last12.length ? "last 12 months" : "all time",
    recurring,
    recent: list.slice(0, 5),
    firstDate: first,
    insights: buildInsights({
      total12,
      last12Count: last12.length,
      categories: last12.length ? categories : [],
      halfYearChange,
      monthlyAverage,
      activeSpan,
      recurring,
      last12,
    }),
  };
}

/**
 * Recurring expenses: the same reason (or, failing that, category) in at
 * least 3 different months within the last 6 months.
 */
export function findRecurring(list, today = new Date()) {
  const months6 = new Set(lastMonths(6, today).map((m) => m.key));
  const recent = list.filter((e) => months6.has(e.month));

  const group = (keyFn, labelFn) => {
    const map = new Map();
    recent.forEach((e) => {
      const k = keyFn(e);
      if (!k) return;
      if (!map.has(k)) map.set(k, { label: labelFn(e), category: e.category, months: new Set(), amount: 0 });
      const g = map.get(k);
      g.months.add(e.month);
      g.amount += e.amount;
    });
    return [...map.values()]
      .filter((g) => g.months.size >= 3)
      .map((g) => ({
        label: g.label,
        category: g.category,
        months: g.months.size,
        perMonth: g.amount / g.months.size,
      }))
      .sort((a, b) => b.perMonth - a.perMonth);
  };

  const byReason = group(
    (e) => (e.reason ? e.reason.toLowerCase().replace(/\s+/g, " ") : null),
    (e) => e.reason
  );
  if (byReason.length) return byReason.slice(0, 3);
  return group((e) => e.category, (e) => e.category).slice(0, 3);
}

// Plain-language, expense-based observations. No eligibility or coverage claims.
function buildInsights({ total12, last12Count, categories, halfYearChange, monthlyAverage, activeSpan, recurring, last12 }) {
  const out = [];

  if (total12 > 0) {
    out.push({
      kind: "info",
      text: `You recorded ${formatINR(total12)} in medical expenses over the last 12 months (${last12Count} ${last12Count === 1 ? "entry" : "entries"}).`,
    });
  }

  if (halfYearChange !== null && Math.abs(halfYearChange) >= 5) {
    out.push({
      kind: halfYearChange > 0 ? "up" : "down",
      text: `Spending in the last 6 months is ${Math.abs(halfYearChange)}% ${halfYearChange > 0 ? "higher" : "lower"} than in the 6 months before.`,
    });
  }

  recurring.slice(0, 2).forEach((r) => {
    out.push({
      kind: "recurring",
      text: `Recurring expense detected: ${r.label} — about ${formatINR(r.perMonth)}/month (seen in ${r.months} of the last 6 months).`,
    });
  });

  const outpatient = categories.filter((c) => OUTPATIENT.has(c.category));
  const outpatientShare = outpatient.reduce((s, c) => s + c.share, 0);
  if (outpatient.length && outpatientShare >= 50) {
    out.push({
      kind: "plan",
      text: `${outpatientShare}% of your spending was on medicines, doctor visits and diagnostics. When comparing health plans, check whether they include outpatient (OPD) cover, as some plans mainly cover hospitalisation.`,
    });
  }

  const emergency = last12.filter((e) => e.category === "Emergency");
  if (emergency.length) {
    const amt = emergency.reduce((s, e) => s + e.amount, 0);
    out.push({
      kind: "alert",
      text: `Emergency expenses: ${formatINR(amt)} across ${emergency.length} ${emergency.length === 1 ? "entry" : "entries"} in the last 12 months. Unplanned costs like these are a common reason to review insurance cover or keep an emergency fund.`,
    });
  }

  if (monthlyAverage && activeSpan >= 3 && activeSpan < 12) {
    out.push({
      kind: "plan",
      text: `At your recent average of ${formatINR(monthlyAverage)}/month, a year of similar expenses would be about ${formatINR(monthlyAverage * 12)}. This can help when deciding how much cover or savings to plan for.`,
    });
  }

  return out;
}

// ─── HEALTH ──────────────────────────────────────────────────────────────────

export const STATUS_META = {
  LOW: { label: "Low", arrow: "↓", tone: "warn" },
  HIGH: { label: "High", arrow: "↑", tone: "warn" },
  NORMAL: { label: "Normal", arrow: "", tone: "good" },
  UNCERTAIN: { label: "Check", arrow: "", tone: "neutral" },
  UNKNOWN: { label: "—", arrow: "", tone: "neutral" },
};

// "10^9/L" -> "×10⁹/L"
export function prettyUnit(unit) {
  const sup = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
  return String(unit || "")
    .replace(/^[xX×*]?\s*10\s*\^\s*(\d+)/, (_, d) => "×10" + d.split("").map((c) => sup[c]).join(""))
    .replace(/(^|[^A-Za-z])uL\b/, "$1µL");
}

// Change between the last two points of a parameter series.
export function lastChange(points = []) {
  if (points.length < 2) return null;
  const a = points[points.length - 2].value;
  const b = points[points.length - 1].value;
  if (!a) return null;
  return { delta: b - a, pct: Math.round(((b - a) / Math.abs(a)) * 100) };
}

// Next upcoming appointment from calendar events (month is 0-indexed).
export function nextAppointment(events = [], today = new Date()) {
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return (
    (Array.isArray(events) ? events : [])
      .filter((e) => e?.type === "appointment")
      .map((e) => ({ ...e, when: new Date(e.year, e.month, e.date) }))
      .filter((e) => !Number.isNaN(e.when.getTime()) && e.when >= start)
      .sort((a, b) => a.when - b.when)[0] || null
  );
}
