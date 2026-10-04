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

  // All-time breakdown ("where does my money go")
  const allTotal = total || 1;
  const allCategories = EXPENSE_CATEGORIES.map((c) => {
    const items = list.filter((e) => e.category === c);
    const amount = sum(items);
    return { category: c, amount, count: items.length, share: Math.round((amount / allTotal) * 100) };
  })
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount);

  const emergency12 = last12.filter((e) => e.category === "Emergency");
  const outpatient12 = last12.filter((e) => OUTPATIENT.has(e.category));

  return {
    hasData: true,
    allCategories,
    largestCategory: allCategories[0] || null,
    largestExpense: list.reduce((m, e) => (!m || e.amount > m.amount ? e : m), null),
    emergency12: { count: emergency12.length, amount: sum(emergency12) },
    outpatient12: {
      count: outpatient12.length,
      amount: sum(outpatient12),
      share: total12 ? Math.round((sum(outpatient12) / total12) * 100) : 0,
    },
    last12Count: last12.length,
    all: list,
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

// ─── PLAIN-LANGUAGE HELPERS ──────────────────────────────────────────────────

const plural = (n, one, many = `${one}s`) => (n === 1 ? one : many);

// ["a", "b", "c"] -> "a, b and c"; longer lists end with "and N more"
export function listText(items, max = 3) {
  const list = items.filter(Boolean);
  if (list.length <= 1) return list[0] || "";
  if (list.length > max) return `${list.slice(0, max).join(", ")} and ${list.length - max} more`;
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

const lowerFirst = (s) => (s && !/^[A-Z]{2}/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

// "White blood cells" / "Platelets" take plural verbs; "Hemoglobin", "Red cell size (MCV)" don't
const isPlural = (name = "") => /[^s]s$/i.test(name.trim());
const be = (name) => (isPlural(name) ? "are" : "is");
const have = (name) => (isPlural(name) ? "have" : "has");

// Names inside a sentence: first as-is, the rest lower-cased ("Hemoglobin and platelet count")
const nameList = (names, max = 3) => listText(names.map((n, i) => (i ? lowerFirst(n) : n)), max);

// Everyday names for CBC values (same wording as the analysis service).
// Falls back to the name printed on the report when the key is unknown.
const FRIENDLY_NAME = {
  HGB: "Hemoglobin",
  HCT: "Hematocrit (PCV)",
  RBC: "Red blood cell count",
  MCV: "Red cell size (MCV)",
  MCH: "Hemoglobin per red cell (MCH)",
  MCHC: "Hemoglobin concentration (MCHC)",
  RDW: "Red cell size variation (RDW)",
  WBC: "White blood cells",
  PLT: "Platelets",
  MPV: "Platelet size (MPV)",
  NEUTp: "Neutrophils %",
  LYMp: "Lymphocytes %",
  MONOp: "Monocytes %",
  EOSp: "Eosinophils %",
  BASOp: "Basophils %",
  NEUT_abs: "Neutrophil count",
  LYM_abs: "Lymphocyte count",
  MONO_abs: "Monocyte count",
  EOS_abs: "Eosinophil count",
  BASO_abs: "Basophil count",
};
export const friendlyName = (item) => FRIENDLY_NAME[item?.key] || item?.name || "";

// ─── HEALTH SUMMARY (dashboard "My Health") ──────────────────────────────────
//
// Inputs are existing API responses only:
//   overview  GET /api/report/overview   (stored reports + analysed values)
//   history   GET /api/report/history    (trend engine; .insight = plain summary)
// The history call needs the analysis service; without it the summary is
// built from the stored values in `overview` alone.

export function buildHealthSummary(overview, history) {
  const reportCount = overview?.reportCount || 0;
  const analyzedCount = overview?.analyzedCount || 0;
  const latest = overview?.latestAnalyzed || null;
  const latestReportDate = overview?.latestReportDate || null;
  const timeline = buildTimeline(overview);

  if (!reportCount) return { state: "empty", reportCount, analyzedCount, timeline };

  if (!latest) {
    return {
      state: "unanalyzed",
      tone: "neutral",
      reportCount,
      analyzedCount,
      latestReportDate,
      timeline,
      overview: `You have uploaded ${reportCount} ${plural(reportCount, "report")}, but none has been analysed yet. Analyse a report to see your health summary here.`,
      figures: figuresFor({ reportCount, analyzedCount, latestReportDate, attention: null }),
      highlights: [],
    };
  }

  const insight = history?.insight?.available ? history.insight : null;
  const attention = latest.attention || [];
  const low = attention.filter((a) => a.status === "LOW").map(friendlyName);
  const high = attention.filter((a) => a.status === "HIGH").map(friendlyName);
  const alerts = insight?.alerts || [];
  const trends = healthTrends(overview, insight);
  const worrying = trends.filter((t) => t.tone !== "good");

  const tone = alerts.length ? "alert" : attention.length || worrying.length ? "watch" : "good";

  // ── 1–2 sentence overview ──
  const sentences = [];
  if (alerts.length) {
    sentences.push("Some results in your latest report may need prompt medical attention — please discuss them with a doctor soon.");
  } else if (attention.length) {
    sentences.push(
      `Your latest report (${formatDate(latest.reportDate)}) has ${attention.length} ${plural(attention.length, "value")} outside the reference range that may need attention.`
    );
  } else {
    sentences.push(
      analyzedCount > 1 && !worrying.length
        ? "Your recent reports look stable — the values we track are within their reference ranges."
        : `All values in your latest report (${formatDate(latest.reportDate)}) are within the reference range.`
    );
  }
  if (worrying.length === 1) {
    sentences.push(`${worrying[0].name} ${be(worrying[0].name)} showing ${worrying[0].direction === "up" ? "an upward" : "a downward"} trend — worth discussing with your doctor.`);
  } else if (worrying.length > 1) {
    sentences.push(`${nameList(worrying.map((t) => t.name))} are changing across your reports — worth discussing with your doctor.`);
  } else if (attention.length && !alerts.length) {
    sentences.push("Worth discussing with your doctor at your next visit.");
  }

  // ── highlights (max 4, most important first) ──
  const highlights = [];
  if (alerts.length) {
    highlights.push({ kind: "alert", label: "Needs prompt attention", text: alerts[0] });
  }
  if (attention.length) {
    const parts = [];
    if (low.length) parts.push(`${nameList(low)} ${low.length > 1 ? "are" : be(low[0])} below the reference range`);
    if (high.length) parts.push(`${nameList(high)} ${high.length > 1 ? "are" : be(high[0])} above the reference range`);
    highlights.push({ kind: "watch", label: "Needs attention", text: `${parts.join("; ")} in your latest report.` });
  }
  const trendItems = trends.map((t) => ({
    kind: t.tone === "good" ? "good" : t.direction === "up" ? "up" : "down",
    label: t.tone === "good" ? "Improving" : t.direction === "up" ? "Trending upward" : "Trending downward",
    text: t.text,
  }));
  if (trendItems[0]) highlights.push(trendItems[0]);
  const stable = stableText(overview, insight, trends, attention);
  if (stable) highlights.push({ kind: "good", label: "Stable", text: stable });
  if (trendItems[1]) highlights.push(trendItems[1]);
  const newerUnanalysed = (overview?.recentReports || []).filter(
    (r) => !r.analyzed && String(r.reportDate || "") > String(latest.reportDate || "")
  ).length;
  if (newerUnanalysed) {
    highlights.push({
      kind: "info",
      label: "Waiting for analysis",
      text: `${newerUnanalysed === 1 ? "A newer report hasn't" : `${newerUnanalysed} newer reports haven't`} been analysed yet, so this summary is based on your report from ${formatDate(latest.reportDate)}.`,
    });
  }
  if (latest.needsVerification > 0) {
    highlights.push({
      kind: "info",
      label: "Check a value",
      text: `${latest.needsVerification} ${plural(latest.needsVerification, "value")} in your latest report may have been misread and ${latest.needsVerification > 1 ? "are" : "is"} not used until you verify ${latest.needsVerification > 1 ? "them" : "it"}.`,
    });
  }

  return {
    state: "ready",
    tone,
    reportCount,
    analyzedCount,
    latestReportDate,
    latest,
    overview: sentences.slice(0, 2).join(" "),
    figures: figuresFor({
      reportCount,
      analyzedCount,
      latestReportDate: latest.reportDate,
      latestLabel: "Latest analysed",
      latestSub: newerUnanalysed ? `${newerUnanalysed} newer not analysed` : null,
      attention: attention.length,
    }),
    highlights: highlights.slice(0, 4),
    trends,
    basedOn: insight?.status?.basedOn || null,
    timeline,
  };
}

function figuresFor({ reportCount, analyzedCount, latestReportDate, latestLabel = "Latest report", latestSub = null, attention }) {
  return [
    { label: "Reports analysed", value: analyzedCount, sub: `${reportCount} uploaded` },
    { label: latestLabel, value: latestReportDate ? formatDate(latestReportDate) : "—", sub: latestSub },
    {
      label: "Needs review",
      value: attention === null ? "—" : attention,
      sub: attention === null ? "Analyse a report" : attention ? `${plural(attention, "value")} in latest report` : "All in range",
      tone: attention ? "watch" : attention === 0 ? "good" : null,
    },
  ];
}

// Trends across reports. Prefers the analysis service's decision of what is a
// real change; otherwise uses a simple >=10% change between the last two reports.
function healthTrends(overview, insight) {
  if (insight && Array.isArray(insight.changing)) {
    return insight.changing.map((c) => {
      const direction = c.arrow === "↑" ? "up" : c.arrow === "↓" ? "down" : null;
      const n = (c.values || []).length;
      return {
        key: c.key,
        name: c.name,
        direction,
        tone: c.tone,
        text:
          c.tone === "good"
            ? `${c.name} ${be(c.name)} moving back toward the reference range (${c.changeText}).`
            : `${c.name} ${have(c.name)} ${direction === "up" ? "increased" : "decreased"} across your last ${n} reports (${c.changeText}).`,
      };
    });
  }

  return (overview?.keyParameters || [])
    .filter((p) => p.points.length >= 2)
    .map((p) => {
      const change = lastChange(p.points);
      if (!change || Math.abs(change.pct) < 10) return null;
      const last = p.points[p.points.length - 1];
      const prev = p.points[p.points.length - 2];
      const direction = change.delta > 0 ? "up" : "down";
      const improving = prev.status !== "NORMAL" && last.status === "NORMAL";
      return {
        key: p.key,
        name: p.name,
        direction,
        tone: improving ? "good" : last.status === "NORMAL" ? "watch" : "bad",
        text: improving
          ? `${p.name} ${be(p.name)} back within the reference range in your latest report.`
          : `${p.name} ${direction === "up" ? "increased" : "decreased"} by ${Math.abs(change.pct)}% compared with your previous report.`,
      };
    })
    .filter(Boolean);
}

function stableText(overview, insight, trends, attention) {
  if (insight?.steady) {
    // fix verb agreement for a single plural name ("Platelets is steady" -> "are")
    return insight.steady.replace(/^([^,]+?) is (steady|in range)/, (m, name, rest) =>
      isPlural(name) ? `${name} are ${rest}` : m
    );
  }
  const moving = new Set(trends.map((t) => t.key));
  const flagged = new Set(attention.map((a) => a.key || a.name));
  const steady = (overview?.keyParameters || [])
    .filter((p) => {
      const last = p.points[p.points.length - 1];
      return last?.status === "NORMAL" && !moving.has(p.key) && !flagged.has(p.key) && !flagged.has(p.name);
    })
    .map((p) => p.name);
  if (!steady.length) return null;
  return `${nameList(steady)} ${steady.length > 1 ? "are" : be(steady[0])} within the reference range.`;
}

// Compact report timeline (newest first)
export function buildTimeline(overview, max = 4) {
  const reports = overview?.recentReports || [];
  const items = reports.slice(0, max).map((r, i) => {
    const n = r.attention?.length || 0;
    let summary;
    let tone;
    if (!r.analyzed) {
      summary = "Not analysed yet";
      tone = "neutral";
    } else if (n) {
      summary = `${n} ${plural(n, "value")} ${n === 1 ? "needs" : "need"} attention`;
      tone = "watch";
    } else {
      summary = "Results within reference range";
      tone = "good";
    }
    return {
      id: r.id,
      date: r.reportDate,
      title: i === 0 ? "Latest medical report" : "Medical report",
      fileName: r.fileName,
      summary,
      tone,
      analyzed: r.analyzed,
    };
  });
  return { items, more: Math.max(0, (overview?.reportCount || 0) - items.length) };
}

// ─── SPENDING SUMMARY ("where is my money going?") ──────────────────────────

const CATEGORY_PHRASE = {
  Medicines: "medicines",
  "Doctor Visit": "doctor visits",
  Diagnostics: "diagnostics",
  Emergency: "emergency care",
  Other: "other healthcare costs",
};

export function spendingInsight(stats) {
  if (!stats?.hasData || !stats.allCategories?.length) return null;
  const [top, second] = stats.allCategories;
  let text;
  if (stats.allCategories.length === 1) {
    text = `All of your recorded healthcare spending so far has gone to ${CATEGORY_PHRASE[top.category]}.`;
  } else if (second && top.share + second.share >= 70 && top.share < 60) {
    text = `Most of your healthcare spending goes to ${CATEGORY_PHRASE[top.category]} and ${CATEGORY_PHRASE[second.category]} — ${top.share + second.share}% of the ${formatINR(stats.total)} you've recorded.`;
  } else {
    text = `Your largest healthcare expense is ${CATEGORY_PHRASE[top.category]}, at ${top.share}% of the ${formatINR(stats.total)} you've recorded.`;
  }
  if (stats.halfYearChange !== null && Math.abs(stats.halfYearChange) >= 10) {
    text += ` Spending in the last 6 months is ${Math.abs(stats.halfYearChange)}% ${stats.halfYearChange > 0 ? "higher" : "lower"} than in the 6 months before.`;
  }
  return text;
}

// ─── INSURANCE COVERAGE GUIDANCE ─────────────────────────────────────────────
//
// Category-level planning guidance only. Every reason is built from the
// user's own recorded expenses / profile. It never states eligibility,
// approval, premiums or that any cost will be covered.

export const INSURANCE_DISCLAIMER =
  "These are general planning insights based on your recorded healthcare expenses and profile, not an insurance eligibility or approval decision. Coverage, waiting periods and exclusions vary by policy — always read the policy terms or speak to a licensed insurance advisor.";

const COVERAGE_INFO = {
  comprehensive: {
    title: "Comprehensive health insurance",
    short: "Hospitalisation cover",
    compare: [
      "Sum insured — enough for a hospital stay in your city",
      "Room-rent limits and co-payment clauses",
      "Network hospitals near you and cashless claims",
      "Pre- and post-hospitalisation days covered",
    ],
  },
  opd: {
    title: "OPD (outpatient) cover",
    short: "Doctor visits, tests and medicines",
    compare: [
      "Yearly OPD limit versus what you spend now",
      "Whether medicines and diagnostic tests are included or only consultations",
      "Per-visit caps and co-payment",
      "Extra premium for the OPD add-on versus your yearly outpatient spend",
    ],
  },
  preExisting: {
    title: "Cover for pre-existing conditions",
    short: "Shorter waiting periods",
    compare: [
      "Waiting period before pre-existing conditions are covered (often 1–4 years)",
      "Whether your conditions must be declared and how they are treated",
      "Plans or add-ons that reduce the waiting period",
      "Coverage for regular check-ups linked to the condition",
    ],
  },
  topUp: {
    title: "Top-up / super top-up cover",
    short: "Extra cover above a base plan",
    compare: [
      "Deductible — the amount your base plan must pay first",
      "Super top-up (counts all bills in a year) vs top-up (per bill)",
      "Total cover you reach with base + top-up",
    ],
  },
};

// Priority = how strongly the user's own data points to this coverage type
// (number of supporting signals), not how good the insurance product is.
const LEVEL_FOR = (score) =>
  score >= 3 ? "High priority" : score === 2 ? "Medium priority" : "Low priority";

/**
 * stats    analyzeExpenses(...) result
 * profile  user profile (age, conditions)
 * visits   doctor visits [{date}]
 * Returns { hasData, headline, recommendations: [top 3], all, dataUsed }.
 */
export function recommendCoverage({ stats, profile = {}, visits = [], today = new Date() }) {
  const conditions = (profile.conditions || []).filter(Boolean);
  const age = Number(profile.age) || null;
  const has = Boolean(stats?.hasData);

  if (!has && !conditions.length) return { hasData: false, recommendations: [], all: [] };

  const yearAgo = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate());
  const visits12 = (Array.isArray(visits) ? visits : []).filter((v) => {
    const d = parseLocalDate(v?.date);
    return d && d >= yearAgo && d <= today;
  }).length;

  const total12 = has ? stats.total12 : 0;
  const annualEstimate = has && stats.monthlyAverage && stats.activeSpan >= 3 ? stats.monthlyAverage * 12 : total12;
  const emergency = has ? stats.emergency12 : { count: 0, amount: 0 };
  const outpatient = has ? stats.outpatient12 : { count: 0, amount: 0, share: 0 };
  const medicineRecurring = has ? stats.recurring.filter((r) => r.category === "Medicines") : [];
  const largest = has ? stats.largestExpense : null;

  const recs = [];

  // 1. Comprehensive / hospitalisation cover
  {
    const why = [];
    let score = 0;
    if (emergency.count) {
      score += 2;
      why.push(`${formatINR(emergency.amount)} in emergency expenses (${emergency.count} ${plural(emergency.count, "entry", "entries")}) in the last 12 months.`);
    }
    if (conditions.length) {
      score += 1;
      why.push(`Your profile lists ${listText(conditions.map(lowerFirst))}.`);
    }
    if (annualEstimate >= 30000) {
      score += 1;
      why.push(`Your healthcare spending is about ${formatINR(annualEstimate)} a year.`);
    }
    if (age && age >= 45) {
      score += 1;
      why.push(`Age ${age} (from your profile).`);
    }
    if (total12 > 0 && !score) {
      score = 1;
      why.push(`You recorded ${formatINR(total12)} in healthcare expenses in the last 12 months.`);
    }
    if (score) {
      const reason = emergency.count
        ? `You recorded ${formatINR(emergency.amount)} in emergency expenses in the last 12 months. Unplanned costs like these are what hospitalisation cover is designed for.`
        : conditions.length
        ? `Your profile lists ${listText(conditions.map(lowerFirst))}. With ongoing conditions, a base plan that covers hospital care is worth having in place.`
        : "Your recorded expenses are mostly day-to-day costs; a base plan protects against large hospital bills that these records don't show.";
      recs.push({ id: "comprehensive", score, reason, why });
    }
  }

  // 2. OPD cover
  if (has && outpatient.amount >= 3000 && outpatient.share >= 50) {
    const why = [
      `${formatINR(outpatient.amount)} (${outpatient.share}%) of your last 12 months' spending went to medicines, diagnostics and doctor visits.`,
    ];
    let score = 1;
    if (outpatient.share >= 70) score += 1;
    if (visits12 >= 4) {
      score += 1;
      why.push(`${visits12} doctor visits recorded in the last 12 months.`);
    }
    if (medicineRecurring.length) {
      score += 1;
      why.push(`Recurring medicine cost: ${medicineRecurring[0].label} — about ${formatINR(medicineRecurring[0].perMonth)}/month.`);
    }
    recs.push({
      id: "opd",
      score,
      reason: `${outpatient.share}% of your recent spending (${formatINR(outpatient.amount)}) is on medicines, diagnostics and doctor visits — costs many standard plans don't cover unless they include OPD benefits.`,
      why,
    });
  }

  // 3. Pre-existing condition cover
  if (conditions.length || medicineRecurring.length) {
    const why = [];
    let score = 0;
    if (conditions.length) {
      score += 1;
      why.push(`Conditions in your profile: ${listText(conditions)}.`);
    }
    if (medicineRecurring.length) {
      score += 1;
      why.push(`Ongoing medicine cost: ${medicineRecurring[0].label} — about ${formatINR(medicineRecurring[0].perMonth)}/month for ${medicineRecurring[0].months} of the last 6 months.`);
    }
    const reason = conditions.length
      ? `Your profile lists ${listText(conditions.map(lowerFirst))}. Plans differ a lot in how long you must wait before pre-existing conditions are covered, so this is worth comparing.`
      : `You have a recurring medicine expense (${medicineRecurring[0].label}, about ${formatINR(medicineRecurring[0].perMonth)}/month). If it relates to an ongoing condition, check each plan's waiting period for pre-existing conditions.`;
    recs.push({ id: "preExisting", score, reason, why });
  }

  // 4. Top-up / super top-up
  if (has && (annualEstimate >= 50000 || (largest && largest.amount >= 25000))) {
    const why = [];
    if (largest && largest.amount >= 25000) why.push(`Largest single expense: ${formatINR(largest.amount)} (${largest.reason || largest.category}).`);
    if (annualEstimate >= 50000) why.push(`Estimated yearly healthcare spending: ${formatINR(annualEstimate)}.`);
    recs.push({
      id: "topUp",
      score: annualEstimate >= 100000 || (largest && largest.amount >= 50000) ? 2 : 1,
      reason: "Your expenses include large amounts. A top-up plan adds extra cover above a base plan's limit, which matters when single bills or yearly totals are high.",
      why,
    });
  }

  const order = { comprehensive: 0, opd: 1, preExisting: 2, topUp: 3 };
  const all = recs
    .map((r) => ({ ...r, ...COVERAGE_INFO[r.id], level: LEVEL_FOR(r.score) }))
    .sort((a, b) => b.score - a.score || order[a.id] - order[b.id]);

  // Personal one-line summary
  let headline;
  if (has) {
    const cats = stats.allCategories;
    const lead =
      cats.length >= 2 && cats[0].share + cats[1].share >= 60 && cats[0].share < 70
        ? `${CATEGORY_PHRASE[cats[0].category][0].toUpperCase()}${CATEGORY_PHRASE[cats[0].category].slice(1)} and ${CATEGORY_PHRASE[cats[1].category]} account for ${cats[0].share + cats[1].share}% of it`
        : `${CATEGORY_PHRASE[cats[0].category][0].toUpperCase()}${CATEGORY_PHRASE[cats[0].category].slice(1)} account${cats[0].category === "Emergency" ? "s" : ""} for ${cats[0].share}% of it`;
    headline = all.length
      ? `${formatINR(stats.total)} recorded in healthcare expenses. ${lead}, so ${lowerFirst(all[0].title)} may be worth considering.`
      : `${formatINR(stats.total)} recorded in healthcare expenses. ${lead}.`;
  } else {
    headline = `Based on your profile (${listText(conditions.map(lowerFirst))}). Add your medical expenses for more personal guidance.`;
  }

  const dataUsed = [
    has && `Recorded expenses: ${formatINR(stats.total)} in total, ${formatINR(total12)} in the last 12 months (${stats.last12Count} ${plural(stats.last12Count, "entry", "entries")}).`,
    has && stats.allCategories.length && `By category: ${stats.allCategories.map((c) => `${c.category} ${c.share}%`).join(", ")}.`,
    has && `Emergency expenses in the last 12 months: ${emergency.count ? `${formatINR(emergency.amount)} (${emergency.count})` : "none"}.`,
    has && stats.recurring.length && `Recurring expenses: ${stats.recurring.map((r) => `${r.label} (~${formatINR(r.perMonth)}/month)`).join(", ")}.`,
    `Doctor visits in the last 12 months: ${visits12}.`,
    `Conditions in your profile: ${conditions.length ? listText(conditions) : "none recorded"}.`,
    `Age: ${age || "not set in your profile"}.`,
  ].filter(Boolean);

  return { hasData: true, headline, recommendations: all.slice(0, 3), all, dataUsed, visits12 };
}
