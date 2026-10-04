// ─── Medical expenses & insurance (dashboard) ───────────────────────────────
// Two questions, answered at a glance:
//   1. "Where is my healthcare money going?"   – total, category bars, one
//      plain-language interpretation, three key figures
//   2. "What coverage should I look into?"     – top 2–3 coverage types, each
//      with a reason built from the user's own data
// Details (monthly chart, full table, recurring, reasoning, data used) open
// in drawers. Data: GET /api/expenses, doctor visits, profile.
// Insurance text is planning guidance only — never eligibility or approval.

import { useState } from "react";

import { Wallet, ShieldCheck, ArrowRight, ChevronRight, Star, Plus } from "lucide-react";

import { Card } from "./SharedUI.jsx";
import {
  SectionHeader,
  EmptyState,
  Skeleton,
  ErrorNote,
  LinkButton,
  PrimaryButton,
  FigureRow,
} from "./DashboardUI.jsx";
import { SpendingDetailsDrawer, InsuranceDetailsDrawer, LevelPill } from "./ExpenseDetails.jsx";
import { formatINR, formatDate, spendingInsight, recommendCoverage } from "../data/dashboardInsights.js";

const CATEGORY_LABEL = {
  Medicines: "Medicines",
  "Doctor Visit": "Doctor visits",
  Diagnostics: "Diagnostics",
  Emergency: "Emergency",
  Other: "Other",
};

// ─── Where your money goes ──────────────────────────────────────────────────

function SpendingCard({ t, darkMode, stats, loading, error, onRetry, onOpenDetails, onNavigate }) {
  const header = (
    <SectionHeader
      icon={Wallet}
      title="Where your money goes"
      subtitle="Your recorded healthcare spending"
      t={t}
    />
  );

  if (loading) {
    return (
      <Card darkMode={darkMode} style={{ height: "100%", boxSizing: "border-box" }}>
        {header}
        <Skeleton t={t} height={40} width="45%" />
        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 20 }}>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} t={t} height={26} />)}
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card darkMode={darkMode} style={{ height: "100%", boxSizing: "border-box" }}>
        {header}
        <ErrorNote t={t} message="Couldn't load your expenses." onRetry={onRetry} />
      </Card>
    );
  }

  if (!stats?.hasData) {
    return (
      <Card darkMode={darkMode} style={{ height: "100%", boxSizing: "border-box" }}>
        {header}
        <EmptyState
          t={t}
          icon={Wallet}
          title="No medical expenses recorded yet"
          text="Add what you spend on medicines, consultations and tests to see where your healthcare money goes."
          action={<PrimaryButton t={t} icon={Plus} onClick={() => onNavigate?.("expenses")}>Add an expense</PrimaryButton>}
        />
      </Card>
    );
  }

  const max = Math.max(...stats.allCategories.map((c) => c.amount), 1);
  const largest = stats.largestCategory;

  return (
    <Card darkMode={darkMode} style={{ height: "100%", boxSizing: "border-box" }}>
      {header}

      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 30, fontWeight: 800, color: t.text, lineHeight: 1.1 }}>{formatINR(stats.total)}</span>
        <span style={{ fontSize: 13, color: t.muted }}>
          total · {stats.count} expense{stats.count === 1 ? "" : "s"} since {formatDate(stats.firstDate, { month: "short", year: "numeric" })}
        </span>
      </div>

      <p style={{ margin: "12px 0 0", fontSize: 15, lineHeight: 1.55, color: t.text }}>{spendingInsight(stats)}</p>

      {/* Category bars — the main visual */}
      <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 20 }} role="list" aria-label="Spending by category">
        {stats.allCategories.map((c, i) => (
          <div key={c.category} role="listitem">
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14, marginBottom: 6 }}>
              <span style={{ color: t.text, fontWeight: 600 }}>{CATEGORY_LABEL[c.category] || c.category}</span>
              <span style={{ color: t.text, whiteSpace: "nowrap" }}>
                <strong>{formatINR(c.amount)}</strong>
                <span style={{ color: t.muted }}> · {c.share}%</span>
              </span>
            </div>
            <div style={{ height: 10, borderRadius: 5, background: t.chip, overflow: "hidden" }}>
              <div
                style={{
                  height: "100%",
                  width: `${Math.max(2, (c.amount / max) * 100)}%`,
                  borderRadius: 5,
                  background: t.bar,
                  opacity: i === 0 ? 1 : 0.55,
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop: 22, paddingTop: 18, borderTop: `1px solid ${t.border}` }}>
        <FigureRow
          t={t}
          figures={[
            { label: `This year (${stats.thisYear})`, value: formatINR(stats.yearToDate) },
            {
              label: "Monthly average",
              value: stats.monthlyAverage ? formatINR(stats.monthlyAverage) : "—",
              sub: stats.monthlyAverage ? `last ${stats.activeSpan} month${stats.activeSpan === 1 ? "" : "s"}` : "no recent expenses",
            },
            {
              label: "Largest category",
              value: largest ? CATEGORY_LABEL[largest.category] : "—",
              sub: largest ? `${largest.share}% of spending` : null,
            },
          ]}
        />
      </div>

      <div style={{ marginTop: 20 }}>
        <LinkButton t={t} icon={ChevronRight} onClick={onOpenDetails}>
          See spending breakdown
        </LinkButton>
      </div>
    </Card>
  );
}

// ─── Insurance planning ─────────────────────────────────────────────────────

function InsuranceCard({ t, darkMode, coverage, loading, error, onRetry, onOpenDetails, onNavigate }) {
  const header = (
    <SectionHeader
      icon={ShieldCheck}
      title="Insurance planning"
      subtitle="Coverage types that may be relevant to you"
      t={t}
    />
  );

  if (loading) {
    return (
      <Card darkMode={darkMode} style={{ height: "100%", boxSizing: "border-box" }}>
        {header}
        <Skeleton t={t} height={48} />
        <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 18 }}>
          {[0, 1].map((i) => <Skeleton key={i} t={t} height={64} radius={10} />)}
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card darkMode={darkMode} style={{ height: "100%", boxSizing: "border-box" }}>
        {header}
        <ErrorNote t={t} message="Insurance insights need your expense data, which couldn't be loaded." onRetry={onRetry} />
      </Card>
    );
  }

  if (!coverage?.hasData) {
    return (
      <Card darkMode={darkMode} style={{ height: "100%", boxSizing: "border-box" }}>
        {header}
        <EmptyState
          t={t}
          icon={ShieldCheck}
          title="Not enough information yet"
          text="Once you record medical expenses (or add health conditions to your profile), MediDocker will suggest which types of health cover may be worth looking into — and why."
          action={<LinkButton t={t} icon={ChevronRight} onClick={() => onNavigate?.("expenses")}>Add expenses</LinkButton>}
        />
      </Card>
    );
  }

  return (
    <Card darkMode={darkMode} style={{ height: "100%", boxSizing: "border-box", display: "flex", flexDirection: "column" }}>
      {header}

      <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: t.text }}>{coverage.headline}</p>

      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 18 }}>
        {coverage.recommendations.map((r) => (
          <div
            key={r.id}
            style={{
              display: "flex",
              gap: 12,
              padding: 14,
              borderRadius: 10,
              border: `1px solid ${t.border}`,
              background: t.subtle,
            }}
          >
            <Star size={18} strokeWidth={2} aria-hidden="true" style={{ color: t.accent, flexShrink: 0, marginTop: 2 }} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span style={{ fontSize: 14, fontWeight: 700, color: t.text }}>{r.title}</span>
                <LevelPill level={r.level} t={t} />
              </div>
              <div style={{ fontSize: 13, color: t.muted, marginTop: 4, lineHeight: 1.5 }}>{r.reason}</div>
            </div>
          </div>
        ))}
        {!coverage.recommendations.length && (
          <div style={{ fontSize: 14, color: t.muted }}>
            Your recorded expenses don't point to a specific type of cover yet.
          </div>
        )}
      </div>

      {coverage.recommendations.length > 0 && (
        <div style={{ fontSize: 12, color: t.muted, marginTop: 10 }}>
          Priority is based on your recorded expenses and profile.
        </div>
      )}

      <div style={{ marginTop: 18 }}>
        <PrimaryButton t={t} icon={ArrowRight} onClick={onOpenDetails}>
          See why these may suit you
        </PrimaryButton>
      </div>

      <div style={{ fontSize: 12, color: t.faint, marginTop: "auto", paddingTop: 16 }}>
        General planning insights from your own data — not an insurance eligibility or approval decision.
      </div>
    </Card>
  );
}

// ─── Section ────────────────────────────────────────────────────────────────

export default function ExpenseInsightsCard({
  t,
  darkMode,
  wide,
  loading,
  error,
  onRetry,
  stats,
  profile,
  visits,
  onNavigate,
}) {
  const [open, setOpen] = useState(null); // "spending" | "insurance" | null
  const coverage = !loading && !error ? recommendCoverage({ stats, profile, visits }) : null;

  return (
    <>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: wide ? "minmax(0, 1fr) minmax(0, 1fr)" : "minmax(0, 1fr)",
          gap: 20,
          alignItems: "stretch",
        }}
      >
        <SpendingCard
          t={t}
          darkMode={darkMode}
          stats={stats}
          loading={loading}
          error={error}
          onRetry={onRetry}
          onOpenDetails={() => setOpen("spending")}
          onNavigate={onNavigate}
        />
        <InsuranceCard
          t={t}
          darkMode={darkMode}
          coverage={coverage}
          loading={loading}
          error={error}
          onRetry={onRetry}
          onOpenDetails={() => setOpen("insurance")}
          onNavigate={onNavigate}
        />
      </div>

      <SpendingDetailsDrawer open={open === "spending"} onClose={() => setOpen(null)} t={t} stats={stats} onNavigate={onNavigate} />
      <InsuranceDetailsDrawer open={open === "insurance"} onClose={() => setOpen(null)} t={t} coverage={coverage} onNavigate={onNavigate} />
    </>
  );
}
