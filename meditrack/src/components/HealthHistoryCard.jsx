// ─── My Health History ───────────────────────────────────────────────────────
// Overview of the user's own medical records:
//   • GET /api/report/overview   stored reports + analysed CBC values
//   • GET /api/report/history    deterministic trend / pattern analysis (optional)
//   • GET /api/prescription      uploaded prescriptions
//   • profile                    conditions / medications the user entered
// Nothing is shown that isn't in those sources.

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceArea,
  ResponsiveContainer,
} from "recharts";

import {
  HeartPulse,
  FileText,
  ChevronRight,
  Activity,
  TriangleAlert,
  Info,
  Pill,
  ClipboardList,
  FlaskConical,
} from "lucide-react";

import { Card } from "./SharedUI.jsx";
import {
  autoGrid,
  SectionHeader,
  SubHeading,
  Metric,
  StatusPill,
  EmptyState,
  Skeleton,
  ErrorNote,
  LinkButton,
  IconBadge,
} from "./DashboardUI.jsx";
import {
  STATUS_META,
  formatDate,
  prettyUnit,
  lastChange,
} from "../data/dashboardInsights.js";

const fmtNum = (v) =>
  typeof v === "number" ? String(Number(v.toFixed(2))) : "—";

// ─── One parameter trend ─────────────────────────────────────────────────────

function ParameterTrend({ param, t }) {
  const pts = param.points;
  const latest = pts[pts.length - 1];
  const meta = STATUS_META[latest.status] || STATUS_META.UNKNOWN;
  const change = lastChange(pts);
  const unit = prettyUnit(param.unit);
  const hasRange = param.referenceLow != null && param.referenceHigh != null;

  const values = pts.map((p) => p.value);
  const lo = Math.min(...values, hasRange ? param.referenceLow : Infinity);
  const hi = Math.max(...values, hasRange ? param.referenceHigh : -Infinity);
  const pad = (hi - lo) * 0.12 || Math.abs(hi) * 0.1 || 1;

  const data = pts.map((p) => ({ ...p, label: formatDate(p.date, { day: "numeric", month: "short" }) }));

  return (
    <div
      style={{
        border: `1px solid ${t.border}`,
        borderRadius: 12,
        padding: 14,
        background: t.surface,
        minWidth: 0,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "flex-start" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: t.muted }}>{param.name}</div>
          <div style={{ marginTop: 4, display: "flex", alignItems: "baseline", gap: 4 }}>
            <span style={{ fontSize: 22, fontWeight: 800, color: t.text }}>{fmtNum(latest.value)}</span>
            <span style={{ fontSize: 12, color: t.muted }}>{unit}</span>
          </div>
        </div>
        <StatusPill status={latest.status} t={t}>
          {meta.arrow && <span aria-hidden="true">{meta.arrow}</span>}
          {meta.label}
        </StatusPill>
      </div>

      {pts.length >= 2 ? (
        <div style={{ height: 72, marginTop: 8 }} aria-label={`${param.name} over ${pts.length} reports`}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 6, right: 6, bottom: 0, left: 6 }}>
              <XAxis dataKey="label" hide />
              <YAxis hide domain={[lo - pad, hi + pad]} />
              {hasRange && (
                <ReferenceArea
                  y1={param.referenceLow}
                  y2={param.referenceHigh}
                  fill={t.band}
                  stroke="none"
                  ifOverflow="extendDomain"
                />
              )}
              <Tooltip
                cursor={{ stroke: t.border }}
                contentStyle={{
                  background: t.surface,
                  border: `1px solid ${t.border}`,
                  borderRadius: 8,
                  fontSize: 12,
                  color: t.text,
                }}
                labelStyle={{ color: t.muted }}
                formatter={(v, _n, item) => [
                  `${fmtNum(v)} ${unit} · ${(STATUS_META[item?.payload?.status] || STATUS_META.UNKNOWN).label}`,
                  param.name,
                ]}
              />
              <Line
                type="monotone"
                dataKey="value"
                stroke={t.accent}
                strokeWidth={2}
                isAnimationActive={false}
                dot={(props) => {
                  const { cx, cy, payload, index } = props;
                  const off = payload.status === "LOW" || payload.status === "HIGH";
                  return (
                    <circle
                      key={index}
                      cx={cx}
                      cy={cy}
                      r={4}
                      fill={off ? t.warn : t.accent}
                      stroke={t.surface}
                      strokeWidth={2}
                    />
                  );
                }}
                activeDot={{ r: 5, stroke: t.surface, strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div style={{ fontSize: 12, color: t.faint, marginTop: 10 }}>
          Trend appears after 2 or more reports.
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: 12, color: t.muted, marginTop: 6, flexWrap: "wrap" }}>
        <span>{hasRange ? `Range ${fmtNum(param.referenceLow)}–${fmtNum(param.referenceHigh)}` : "Range not available"}</span>
        {change && (
          <span>
            {change.delta > 0 ? "↑" : change.delta < 0 ? "↓" : ""} {Math.abs(change.pct)}% vs previous
          </span>
        )}
      </div>
    </div>
  );
}

// ─── Observations from the trend / pattern engine ────────────────────────────

function Observations({ history, historyError, analyzedCount, t }) {
  if (historyError) {
    return (
      <div style={{ fontSize: 13, color: t.muted, display: "flex", gap: 8, alignItems: "flex-start" }}>
        <Info size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
        Trend analysis is unavailable right now (the analysis service may not be running). Your
        stored results are shown above.
      </div>
    );
  }
  if (!history) return null;

  const items = [];
  (history.persistentAbnormalities || []).forEach((p) =>
    items.push({ icon: TriangleAlert, tone: "warn", text: p.sentence })
  );
  const persistentKeys = new Set((history.persistentAbnormalities || []).map((p) => p.key));
  (history.trends || [])
    .filter((tr) => !persistentKeys.has(tr.key) && tr.sentence)
    .slice(0, 3)
    .forEach((tr) => items.push({ icon: Activity, tone: "accent", text: tr.sentence }));

  const patterns = (history.patterns || []).slice(0, 3);

  if (!items.length && !patterns.length) {
    const note =
      analyzedCount < 2
        ? "More CBC reports over time will allow MediDocker to identify trends and persistent patterns."
        : "No notable changes were found between your analysed reports.";
    return (
      <div style={{ fontSize: 13, color: t.muted, display: "flex", gap: 8 }}>
        <Info size={16} aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
        {note}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {items.map((it, i) => (
        <div key={i} style={{ display: "flex", gap: 10, fontSize: 13, color: t.text, lineHeight: 1.5 }}>
          <it.icon size={16} aria-hidden="true" style={{ color: t[it.tone], flexShrink: 0, marginTop: 2 }} />
          <span>{it.text}</span>
        </div>
      ))}
      {patterns.map((p) => (
        <div
          key={p.id}
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
            alignItems: "center",
            padding: "10px 12px",
            borderRadius: 10,
            background: t.subtle,
            border: `1px solid ${t.border}`,
            fontSize: 13,
          }}
        >
          <span style={{ color: t.text, fontWeight: 600 }}>{p.title}</span>
          <span style={{ color: t.muted }}>
            Pattern match: <strong style={{ color: t.text }}>{p.strength}</strong>
          </span>
        </div>
      ))}
      {patterns.length > 0 && (
        <div style={{ fontSize: 12, color: t.faint }}>
          A pattern match describes how closely results fit a known pattern. It is not a diagnosis.
        </div>
      )}
    </div>
  );
}

// ─── Card ────────────────────────────────────────────────────────────────────

export default function HealthHistoryCard({
  t,
  darkMode,
  loading,
  error,
  onRetry,
  overview,
  history,
  historyError,
  prescriptions,
  prescriptionsError,
  profile = {},
  onNavigate,
}) {
  const header = (
    <SectionHeader
      icon={HeartPulse}
      title="My Health History"
      subtitle="Built from the reports and prescriptions you've uploaded"
      t={t}
      action={
        <LinkButton t={t} icon={ChevronRight} onClick={() => onNavigate?.("reports")}>
          View all reports
        </LinkButton>
      }
    />
  );

  if (loading) {
    return (
      <Card darkMode={darkMode}>
        {header}
        <div style={autoGrid(160, 12)}>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} t={t} height={74} radius={12} />)}
        </div>
        <div style={{ ...autoGrid(220, 12), marginTop: 16 }}>
          {[0, 1, 2].map((i) => <Skeleton key={i} t={t} height={150} radius={12} />)}
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card darkMode={darkMode}>
        {header}
        <ErrorNote t={t} message="Couldn't load your health history." onRetry={onRetry} />
      </Card>
    );
  }

  const reportCount = overview?.reportCount || 0;
  const analyzedCount = overview?.analyzedCount || 0;
  const latest = overview?.latestAnalyzed || null;
  const keyParams = overview?.keyParameters || [];
  const recent = overview?.recentReports || [];
  const rxList = Array.isArray(prescriptions) ? prescriptions : [];
  const conditions = (profile.conditions || []).filter(Boolean);
  const medications = (profile.medications || []).filter(Boolean);

  // Medicines read from the most recent prescription that has been simplified
  const latestRx = rxList
    .filter((p) => p?.extractedData?.success && p.extractedData.medicines?.length)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];

  if (reportCount === 0 && rxList.length === 0) {
    return (
      <Card darkMode={darkMode}>
        {header}
        <EmptyState
          t={t}
          icon={FileText}
          title="No medical records yet"
          text="Upload a blood test (CBC) report or a prescription. MediDocker will build your health history from them over time."
          action={
            <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
              <LinkButton t={t} onClick={() => onNavigate?.("reports")}>Upload a report</LinkButton>
              <LinkButton t={t} onClick={() => onNavigate?.("prescriptions")}>Add a prescription</LinkButton>
            </div>
          }
        />
      </Card>
    );
  }

  return (
    <Card darkMode={darkMode}>
      {header}

      {/* ── Key figures ── */}
      <div style={autoGrid(130, 12)}>
        <Metric
          t={t}
          label="Medical reports"
          value={reportCount}
          sub={reportCount ? `${analyzedCount} analysed` : "None uploaded"}
        />
        <Metric
          t={t}
          label="Latest report"
          value={overview?.latestReportDate ? formatDate(overview.latestReportDate) : "—"}
          sub={recent[0]?.fileName}
        />
        <Metric
          t={t}
          label="Prescriptions"
          value={prescriptionsError ? "—" : rxList.length}
          sub={
            prescriptionsError
              ? "Couldn't load"
              : rxList.length
              ? `Last added ${formatDate(rxList.map((p) => p.createdAt).sort().pop())}`
              : "None uploaded"
          }
        />
        <Metric
          t={t}
          label="Known conditions"
          value={conditions.length || "None"}
          sub={conditions.length ? "From your profile" : "None recorded in profile"}
        />
      </div>

      {/* ── Latest report summary ── */}
      <div style={{ marginTop: 22 }}>
        <SubHeading t={t} right={latest ? `Report dated ${formatDate(latest.reportDate)}` : null}>
          Latest CBC summary
        </SubHeading>

        {latest ? (
          <div
            style={{
              padding: 16,
              borderRadius: 12,
              background: t.subtle,
              border: `1px solid ${t.border}`,
            }}
          >
            <div style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <IconBadge
                icon={latest.attention.length ? TriangleAlert : HeartPulse}
                color={latest.attention.length ? t.warn : t.good}
                bg={latest.attention.length ? t.warnBg : t.goodBg}
              />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 700, color: t.text, fontSize: 14 }}>
                  {latest.headline ||
                    (latest.attention.length
                      ? `${latest.attention.length} result${latest.attention.length > 1 ? "s" : ""} outside the reference range`
                      : "All readable results are within the reference ranges")}
                </div>
                <div style={{ fontSize: 13, color: t.muted, marginTop: 2 }}>
                  {latest.fileName} · {latest.parameterCount} values read
                </div>
                {latest.attention.length > 0 && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                    {latest.attention.map((a) => (
                      <StatusPill key={a.name} status={a.status} t={t}>
                        {STATUS_META[a.status]?.arrow} {a.name}
                      </StatusPill>
                    ))}
                  </div>
                )}
                {latest.needsVerification > 0 && (
                  <div style={{ fontSize: 12, color: t.warn, marginTop: 8 }}>
                    {latest.needsVerification} value{latest.needsVerification > 1 ? "s" : ""} may have been misread and
                    {latest.needsVerification > 1 ? " are" : " is"} not included until you verify
                    {latest.needsVerification > 1 ? " them" : " it"} on the Reports page.
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <EmptyState
            t={t}
            compact
            icon={FlaskConical}
            title={reportCount ? "No analysed report yet" : "No reports uploaded yet"}
            text={
              reportCount
                ? "Open a report on the Reports page and run the analysis to see your results here."
                : "Upload a CBC report to see a summary of your results here."
            }
          />
        )}
      </div>

      {/* ── Key parameter trends ── */}
      {keyParams.length > 0 && (
        <div style={{ marginTop: 22 }}>
          <SubHeading t={t} right={`${analyzedCount} analysed report${analyzedCount === 1 ? "" : "s"} · shaded = normal range`}>
            Key blood values
          </SubHeading>
          <div style={autoGrid(220, 12)}>
            {keyParams.map((p) => <ParameterTrend key={p.key} param={p} t={t} />)}
          </div>
        </div>
      )}

      {/* ── Observations ── */}
      {analyzedCount > 0 && (
        <div style={{ marginTop: 22 }}>
          <SubHeading t={t}>Trends & observations</SubHeading>
          <Observations history={history} historyError={historyError} analyzedCount={analyzedCount} t={t} />
        </div>
      )}

      {/* ── Recent reports + conditions / medicines ── */}
      <div style={{ ...autoGrid(280, 20), marginTop: 22 }}>
        <div style={{ minWidth: 0 }}>
          <SubHeading t={t}>Recent reports</SubHeading>
          {recent.length ? (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {recent.map((r, i) => (
                <div
                  key={r.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    padding: "10px 0",
                    borderTop: i ? `1px solid ${t.border}` : "none",
                  }}
                >
                  <IconBadge icon={FileText} color={t.muted} bg={t.chip} size={32} />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontSize: 14,
                        fontWeight: 600,
                        color: t.text,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                      title={r.fileName}
                    >
                      {r.fileName}
                    </div>
                    <div style={{ fontSize: 12, color: t.muted }}>{formatDate(r.reportDate)}</div>
                  </div>
                  {!r.analyzed ? (
                    <StatusPill status="UNKNOWN" t={t}>Not analysed</StatusPill>
                  ) : r.attention.length ? (
                    <StatusPill status="HIGH" t={t}>
                      {r.attention.length} to review
                    </StatusPill>
                  ) : (
                    <StatusPill status="NORMAL" t={t}>In range</StatusPill>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 13, color: t.muted }}>No reports uploaded yet.</div>
          )}
        </div>

        <div style={{ minWidth: 0 }}>
          <SubHeading t={t}>Conditions & medicines</SubHeading>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, color: t.muted, marginBottom: 6 }}>
                <ClipboardList size={15} aria-hidden="true" /> Conditions (your profile)
              </div>
              {conditions.length ? (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {conditions.map((c) => (
                    <span key={c} style={{ fontSize: 13, padding: "3px 10px", borderRadius: 999, background: t.chip, color: t.text }}>
                      {c}
                    </span>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 13, color: t.faint }}>None recorded</div>
              )}
            </div>

            <div>
              <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, color: t.muted, marginBottom: 6 }}>
                <Pill size={15} aria-hidden="true" />
                {latestRx ? `From your latest prescription (${formatDate(latestRx.createdAt)})` : "Medicines"}
              </div>
              {latestRx ? (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {latestRx.extractedData.medicines.slice(0, 6).map((m, i) => (
                    <span key={i} style={{ fontSize: 13, padding: "3px 10px", borderRadius: 999, background: t.accentBg, color: t.text }}>
                      {m.name}
                      {m.dosage ? ` · ${m.dosage}` : ""}
                    </span>
                  ))}
                </div>
              ) : medications.length ? (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {medications.map((m) => (
                    <span key={m} style={{ fontSize: 13, padding: "3px 10px", borderRadius: 999, background: t.chip, color: t.text }}>
                      {m}
                    </span>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: 13, color: t.faint }}>
                  {rxList.length ? "Simplify a prescription to list its medicines here." : "No prescriptions uploaded yet"}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div style={{ fontSize: 12, color: t.faint, marginTop: 20, borderTop: `1px solid ${t.border}`, paddingTop: 12 }}>
        For information only — not a diagnosis. Please discuss your results with a qualified healthcare professional.
      </div>
    </Card>
  );
}
