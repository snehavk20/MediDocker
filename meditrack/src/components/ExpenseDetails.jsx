// ─── Expense & insurance details (opened from the dashboard) ────────────────
// SpendingDetailsDrawer  – monthly chart, full category table, recurring and
//                          recent expenses (data: GET /api/expenses)
// InsuranceDetailsDrawer – why each coverage type was suggested, the exact
//                          data used, what to compare, and limitations.

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

import { Wallet, ShieldCheck, ChevronRight, Receipt, Repeat, Database, ListChecks, Info } from "lucide-react";

import {
  autoGrid,
  Metric,
  EmptyState,
  PrimaryButton,
  IconBadge,
  Drawer,
  DrawerSection,
} from "./DashboardUI.jsx";
import { formatINR, formatDate, INSURANCE_DISCLAIMER } from "../data/dashboardInsights.js";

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

// ─── Spending details ───────────────────────────────────────────────────────

export function SpendingDetailsDrawer({ open, onClose, t, stats, onNavigate }) {
  const s = stats || {};
  const hasChart = s.monthly?.some((m) => m.amount > 0);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      t={t}
      icon={Wallet}
      title="Spending breakdown"
      subtitle={s.hasData ? `${s.count} expense${s.count === 1 ? "" : "s"} recorded since ${formatDate(s.firstDate, { month: "short", year: "numeric" })}` : null}
      footer={
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <PrimaryButton t={t} icon={ChevronRight} onClick={() => { onClose(); onNavigate?.("expenses"); }}>
            Manage expenses
          </PrimaryButton>
        </div>
      }
    >
      {!s.hasData ? (
        <EmptyState t={t} icon={Wallet} title="No expenses recorded yet" />
      ) : (
        <>
          <DrawerSection t={t} title="Summary">
            <div style={autoGrid(140, 10)}>
              <Metric t={t} label="Total recorded" value={formatINR(s.total)} />
              <Metric t={t} label="Last 12 months" value={formatINR(s.total12)} sub={`${s.last12Count} entr${s.last12Count === 1 ? "y" : "ies"}`} />
              <Metric
                t={t}
                label="This month"
                value={formatINR(s.thisMonthSpend)}
                sub={changeLabel(s.monthChange, "vs last month") || (s.prevMonthSpend === 0 ? "Nothing last month" : null)}
                subTone={s.monthChange > 0 ? "up" : s.monthChange < 0 ? "down" : null}
              />
              <Metric
                t={t}
                label="Monthly average"
                value={s.monthlyAverage ? formatINR(s.monthlyAverage) : "—"}
                sub={s.monthlyAverage ? `Over ${s.activeSpan} month${s.activeSpan === 1 ? "" : "s"}` : "No recent expenses"}
              />
            </div>
          </DrawerSection>

          <DrawerSection t={t} title="Monthly spending · last 12 months" right={changeLabel(s.halfYearChange, "vs previous 6 months")}>
            {hasChart ? (
              <div style={{ height: 220 }} role="img" aria-label="Bar chart of healthcare spending per month for the last 12 months">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={s.monthly} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="24%">
                    <CartesianGrid vertical={false} stroke={t.grid} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: t.muted }} tickLine={false} axisLine={{ stroke: t.border }} interval="preserveStartEnd" />
                    <YAxis tick={{ fontSize: 11, fill: t.muted }} tickLine={false} axisLine={false} width={48} tickFormatter={compactINR} allowDecimals={false} />
                    <Tooltip
                      cursor={{ fill: t.chip }}
                      contentStyle={{ background: t.surface, border: `1px solid ${t.border}`, borderRadius: 8, fontSize: 12, color: t.text }}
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
              <div style={{ fontSize: 13, color: t.muted }}>No expenses in the last 12 months.</div>
            )}
          </DrawerSection>

          <DrawerSection t={t} title="By category" right="all recorded expenses">
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ color: t.muted, textAlign: "left" }}>
                  <th style={{ fontWeight: 600, padding: "6px 0" }}>Category</th>
                  <th style={{ fontWeight: 600, padding: "6px 0", textAlign: "right" }}>Entries</th>
                  <th style={{ fontWeight: 600, padding: "6px 0", textAlign: "right" }}>Amount</th>
                  <th style={{ fontWeight: 600, padding: "6px 0", textAlign: "right" }}>Share</th>
                </tr>
              </thead>
              <tbody>
                {s.allCategories.map((c) => (
                  <tr key={c.category} style={{ borderTop: `1px solid ${t.border}`, color: t.text }}>
                    <td style={{ padding: "8px 0", fontWeight: 600 }}>{c.category}</td>
                    <td style={{ padding: "8px 0", textAlign: "right" }}>{c.count}</td>
                    <td style={{ padding: "8px 0", textAlign: "right" }}>{formatINR(c.amount)}</td>
                    <td style={{ padding: "8px 0", textAlign: "right" }}>{c.share}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DrawerSection>

          {s.recurring?.length > 0 && (
            <DrawerSection t={t} title="Recurring expenses" right="3+ of the last 6 months">
              {s.recurring.map((r) => (
                <div key={r.label} style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 0" }}>
                  <IconBadge icon={Repeat} color={t.accent} bg={t.accentBg} size={30} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{r.label}</div>
                    <div style={{ fontSize: 12, color: t.muted }}>{r.category} · seen in {r.months} of the last 6 months</div>
                  </div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: t.text, whiteSpace: "nowrap" }}>~{formatINR(r.perMonth)}/mo</div>
                </div>
              ))}
            </DrawerSection>
          )}

          <DrawerSection t={t} title="Recent expenses">
            {s.all.slice(0, 10).map((e, i) => (
              <div key={e.id || i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "9px 0", borderTop: i ? `1px solid ${t.border}` : "none" }}>
                <IconBadge icon={Receipt} color={t.muted} bg={t.chip} size={30} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: t.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={e.reason}>
                    {e.reason || e.category}
                  </div>
                  <div style={{ fontSize: 12, color: t.muted }}>{e.category} · {formatDate(e.date)}</div>
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: t.text, whiteSpace: "nowrap" }}>{formatINR(e.amount)}</div>
              </div>
            ))}
          </DrawerSection>
        </>
      )}
    </Drawer>
  );
}

// ─── Insurance details ──────────────────────────────────────────────────────

const LEVEL_TONE = {
  "High priority": "warn",
  "Medium priority": "accent",
  "Low priority": "muted",
};

export function LevelPill({ level, t }) {
  const key = LEVEL_TONE[level] || "muted";
  const bg = key === "warn" ? t.warnBg : key === "accent" ? t.accentBg : t.chip;
  return (
    <span
      style={{
        fontSize: 11,
        fontWeight: 700,
        padding: "2px 8px",
        borderRadius: 999,
        color: t[key],
        background: bg,
        whiteSpace: "nowrap",
      }}
    >
      {level}
    </span>
  );
}

function Bullets({ items, t }) {
  return (
    <ul style={{ margin: "6px 0 0", paddingLeft: 18, color: t.text, fontSize: 13, lineHeight: 1.6 }}>
      {items.map((x, i) => <li key={i}>{x}</li>)}
    </ul>
  );
}

export function InsuranceDetailsDrawer({ open, onClose, t, coverage, onNavigate }) {
  const c = coverage || {};
  const shown = c.recommendations || [];
  const others = (c.all || []).slice(shown.length);

  return (
    <Drawer
      open={open}
      onClose={onClose}
      t={t}
      icon={ShieldCheck}
      title="Why these coverage types may suit you"
      subtitle="Based on your recorded expenses and profile"
      footer={
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 12, color: t.faint, flex: "1 1 260px" }}>Not an eligibility or approval decision.</span>
          <PrimaryButton t={t} icon={ChevronRight} onClick={() => { onClose(); onNavigate?.("expenses"); }}>
            Review my expenses
          </PrimaryButton>
        </div>
      }
    >
      {c.headline && (
        <p style={{ margin: "0 0 22px", fontSize: 15, lineHeight: 1.6, color: t.text }}>{c.headline}</p>
      )}

      {shown.map((r, i) => (
        <section key={r.id} style={{ border: `1px solid ${t.border}`, borderRadius: 12, padding: 16, marginBottom: 14 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: t.text }}>
              {i + 1}. {r.title}
              <span style={{ fontWeight: 500, color: t.muted, fontSize: 13 }}> · {r.short}</span>
            </div>
            <LevelPill level={r.level} t={t} />
          </div>
          <p style={{ margin: "10px 0 0", fontSize: 14, lineHeight: 1.55, color: t.text }}>{r.reason}</p>

          <div style={{ marginTop: 12, fontSize: 12, fontWeight: 700, color: t.muted, textTransform: "uppercase", letterSpacing: 0.4 }}>
            Based on
          </div>
          <Bullets items={r.why} t={t} />

          <div style={{ marginTop: 12, fontSize: 12, fontWeight: 700, color: t.muted, textTransform: "uppercase", letterSpacing: 0.4 }}>
            What to compare when choosing a plan
          </div>
          <Bullets items={r.compare} t={t} />
        </section>
      ))}

      {others.length > 0 && (
        <DrawerSection t={t} title="Also worth a look">
          {others.map((r) => (
            <div key={r.id} style={{ padding: "8px 0" }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: t.text }}>{r.title}</span>
                <LevelPill level={r.level} t={t} />
              </div>
              <div style={{ fontSize: 13, color: t.muted, marginTop: 2 }}>{r.reason}</div>
            </div>
          ))}
        </DrawerSection>
      )}

      <DrawerSection t={t} title="Data used">
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
          <Database size={16} style={{ color: t.muted, marginTop: 3, flexShrink: 0 }} aria-hidden="true" />
          <Bullets items={c.dataUsed || []} t={t} />
        </div>
      </DrawerSection>

      <DrawerSection t={t} title="How this works">
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 13, color: t.text, lineHeight: 1.6 }}>
          <ListChecks size={16} style={{ color: t.muted, marginTop: 3, flexShrink: 0 }} aria-hidden="true" />
          <span>
            MediDocker looks at how much you spend, on what (emergency care, medicines, tests, doctor visits), how
            often, and the conditions and age in your profile. Each coverage type is suggested only when your own data
            points to it — the more signals, the stronger the suggestion.
          </span>
        </div>
      </DrawerSection>

      <div
        style={{
          display: "flex",
          gap: 10,
          padding: 14,
          borderRadius: 10,
          background: t.subtle,
          border: `1px solid ${t.border}`,
          fontSize: 13,
          color: t.muted,
          lineHeight: 1.55,
        }}
      >
        <Info size={16} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        <span>
          {INSURANCE_DISCLAIMER} MediDocker can't see your existing policies or how insurers assess applications.
        </span>
      </div>
    </Drawer>
  );
}
