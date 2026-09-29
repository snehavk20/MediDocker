// ─── Medical Expenses & Insurance Insights ──────────────────────────────────
// Everything here is calculated from the expenses the user recorded
// (GET /api/expenses). The insurance section gives expense-based
// observations only — it never states eligibility, coverage or reimbursement.

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

import {
  ShieldCheck,
  Wallet,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Repeat,
  Info,
  TriangleAlert,
  Receipt,
} from "lucide-react";

import { Card } from "./SharedUI.jsx";
import {
  autoGrid,
  SectionHeader,
  SubHeading,
  Metric,
  EmptyState,
  Skeleton,
  ErrorNote,
  LinkButton,
  IconBadge,
} from "./DashboardUI.jsx";
import { formatINR, formatDate } from "../data/dashboardInsights.js";

const INSIGHT_ICON = {
  info: Info,
  up: TrendingUp,
  down: TrendingDown,
  recurring: Repeat,
  plan: ShieldCheck,
  alert: TriangleAlert,
};

const compactINR = (v) =>
  v >= 100000
    ? `₹${+(v / 100000).toFixed(1)}L`
    : v >= 1000
    ? `₹${+(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`
    : `₹${v}`;

function changeLabel(pct, suffix) {
  if (pct === null || pct === undefined) return null;
  if (pct === 0) return `No change ${suffix}`;
  return `${pct > 0 ? "↑" : "↓"} ${Math.abs(pct)}% ${suffix}`;
}

export default function ExpenseInsightsCard({ t, darkMode, loading, error, onRetry, stats, onNavigate }) {
  const header = (
    <SectionHeader
      icon={ShieldCheck}
      title="Medical Expenses & Insurance Insights"
      subtitle="Based on the expenses you've recorded in MediDocker"
      t={t}
      action={
        <LinkButton t={t} icon={ChevronRight} onClick={() => onNavigate?.("expenses")}>
          Manage expenses
        </LinkButton>
      }
    />
  );

  if (loading) {
    return (
      <Card darkMode={darkMode}>
        {header}
        <div style={autoGrid(130, 12)}>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} t={t} height={74} radius={12} />)}
        </div>
        <div style={{ marginTop: 16 }}>
          <Skeleton t={t} height={220} radius={12} />
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card darkMode={darkMode}>
        {header}
        <ErrorNote t={t} message="Couldn't load your expenses." onRetry={onRetry} />
      </Card>
    );
  }

  if (!stats?.hasData) {
    return (
      <Card darkMode={darkMode}>
        {header}
        <EmptyState
          t={t}
          icon={Wallet}
          title="No medical expenses recorded yet"
          text="Add your medicine, consultation and test expenses to see spending trends and insurance-planning insights here."
          action={<LinkButton t={t} onClick={() => onNavigate?.("expenses")}>Add an expense</LinkButton>}
        />
      </Card>
    );
  }

  const s = stats;
  const hasChart = s.monthly.some((m) => m.amount > 0);
  const maxCat = Math.max(...s.categories.map((c) => c.amount), 1);

  return (
    <Card darkMode={darkMode}>
      {header}

      {/* ── Key figures ── */}
      <div style={autoGrid(130, 12)}>
        <Metric t={t} label="Total recorded" value={formatINR(s.total)} sub={`${s.count} expense${s.count === 1 ? "" : "s"} since ${formatDate(s.firstDate, { month: "short", year: "numeric" })}`} />
        <Metric t={t} label={`Spent in ${s.thisYear}`} value={formatINR(s.yearToDate)} sub="Year to date" />
        <Metric
          t={t}
          label="This month"
          value={formatINR(s.thisMonthSpend)}
          sub={changeLabel(s.monthChange, "vs last month") || (s.prevMonthSpend === 0 ? "No expenses last month" : null)}
          subTone={s.monthChange > 0 ? "up" : s.monthChange < 0 ? "down" : null}
        />
        <Metric
          t={t}
          label="Monthly average"
          value={s.monthlyAverage ? formatINR(s.monthlyAverage) : "—"}
          sub={s.monthlyAverage ? `Over the last ${s.activeSpan} month${s.activeSpan === 1 ? "" : "s"}` : "No expenses in the last 12 months"}
        />
      </div>

      {/* ── Trend + categories ── */}
      <div style={{ ...autoGrid(300, 20), marginTop: 22 }}>
        <div style={{ minWidth: 0 }}>
          <SubHeading t={t} right={changeLabel(s.halfYearChange, "vs previous 6 months")}>
            Monthly spending · last 12 months
          </SubHeading>
          {hasChart ? (
            <div style={{ height: 220 }} role="img" aria-label="Bar chart of medical spending per month for the last 12 months">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={s.monthly} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="24%">
                  <CartesianGrid vertical={false} stroke={t.grid} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: t.muted }}
                    tickLine={false}
                    axisLine={{ stroke: t.border }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: t.muted }}
                    tickLine={false}
                    axisLine={false}
                    width={48}
                    tickFormatter={compactINR}
                    allowDecimals={false}
                  />
                  <Tooltip
                    cursor={{ fill: t.chip }}
                    contentStyle={{
                      background: t.surface,
                      border: `1px solid ${t.border}`,
                      borderRadius: 8,
                      fontSize: 12,
                      color: t.text,
                    }}
                    labelFormatter={(label, items) => {
                      const y = items?.[0]?.payload?.year;
                      return y ? `${label} ${y}` : label;
                    }}
                    formatter={(v) => [formatINR(v), "Spent"]}
                  />
                  <Bar dataKey="amount" fill={t.bar} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <EmptyState t={t} compact title="No expenses in the last 12 months" text="Older expenses are included in the totals above." />
          )}
        </div>

        <div style={{ minWidth: 0 }}>
          <SubHeading t={t} right={s.categoryWindow}>Where the money went</SubHeading>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {s.categories.map((c) => (
              <div key={c.category}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 5, gap: 8 }}>
                  <span style={{ color: t.text, fontWeight: 600 }}>{c.category}</span>
                  <span style={{ color: t.muted }}>
                    {formatINR(c.amount)} · {c.share}%
                  </span>
                </div>
                <div style={{ height: 8, borderRadius: 4, background: t.chip, overflow: "hidden" }}>
                  <div
                    style={{
                      height: "100%",
                      width: `${Math.max(2, (c.amount / maxCat) * 100)}%`,
                      borderRadius: 4,
                      background: t.bar,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Insights + recent ── */}
      <div style={{ ...autoGrid(300, 20), marginTop: 22 }}>
        <div style={{ minWidth: 0 }}>
          <SubHeading t={t}>Insurance planning insights</SubHeading>
          {s.insights.length ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {s.insights.map((it, i) => {
                const Icon = INSIGHT_ICON[it.kind] || Info;
                const color = it.kind === "alert" || it.kind === "up" ? t.warn : it.kind === "down" ? t.good : t.accent;
                return (
                  <div
                    key={i}
                    style={{
                      display: "flex",
                      gap: 10,
                      padding: "10px 12px",
                      borderRadius: 10,
                      background: t.subtle,
                      border: `1px solid ${t.border}`,
                      fontSize: 13,
                      lineHeight: 1.5,
                      color: t.text,
                    }}
                  >
                    <Icon size={16} aria-hidden="true" style={{ color, flexShrink: 0, marginTop: 2 }} />
                    <span>{it.text}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ fontSize: 13, color: t.muted }}>
              Insights appear once you have expenses recorded in the last 12 months.
            </div>
          )}
        </div>

        <div style={{ minWidth: 0 }}>
          <SubHeading t={t}>Recent expenses</SubHeading>
          <div style={{ display: "flex", flexDirection: "column" }}>
            {s.recent.map((e, i) => (
              <div
                key={e.id || i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "10px 0",
                  borderTop: i ? `1px solid ${t.border}` : "none",
                }}
              >
                <IconBadge icon={Receipt} color={t.muted} bg={t.chip} size={32} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{ fontSize: 14, fontWeight: 600, color: t.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                    title={e.reason}
                  >
                    {e.reason || e.category}
                  </div>
                  <div style={{ fontSize: 12, color: t.muted }}>
                    {e.category} · {formatDate(e.date)}
                  </div>
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: t.text, whiteSpace: "nowrap" }}>{formatINR(e.amount)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ fontSize: 12, color: t.faint, marginTop: 20, borderTop: `1px solid ${t.border}`, paddingTop: 12 }}>
        These insights are calculated only from expenses you've recorded. They are not insurance advice and do not
        indicate eligibility, coverage or reimbursement under any policy.
      </div>
    </Card>
  );
}
