// ─── Detailed health analysis (opened from the dashboard) ───────────────────
// Level 2/3 information that used to sit on the dashboard itself:
// latest-report values, key blood-value trends, trend notes and possible
// patterns, body systems, every report, conditions and medicines.
// Data: GET /api/report/overview, GET /api/report/history, prescriptions, profile.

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
} from "lucide-react";

import {
  autoGrid,
  StatusPill,
  LinkButton,
  PrimaryButton,
  IconBadge,
  Drawer,
  DrawerSection,
  toneColors,
} from "./DashboardUI.jsx";
import { STATUS_META, formatDate, prettyUnit, lastChange, friendlyName } from "../data/dashboardInsights.js";

const fmtNum = (v) =>
  typeof v === "number" ? String(Number(v.toFixed(2))) : "—";

// ─── One parameter trend ─────────────────────────────────────────────────────

export function ParameterTrend({ param, t }) {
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

export function Observations({ history, historyError, analyzedCount, t }) {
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

const SYSTEM_TONE = { good: "good", watch: "watch", bad: "alert" };

export default function HealthDetailsDrawer({
  open,
  onClose,
  t,
  summary,
  overview,
  history,
  historyError,
  prescriptions = [],
  profile = {},
  onOpenReport,
  onNavigate,
}) {
  const latest = overview?.latestAnalyzed || null;
  const keyParams = overview?.keyParameters || [];
  const reports = overview?.recentReports || [];
  const analyzedCount = overview?.analyzedCount || 0;
  const systems = history?.insight?.available ? history.insight.simple?.systems || [] : [];
  const conditions = (profile.conditions || []).filter(Boolean);
  const medications = (profile.medications || []).filter(Boolean);
  const latestRx = (Array.isArray(prescriptions) ? prescriptions : [])
    .filter((p) => p?.extractedData?.success && p.extractedData.medicines?.length)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];

  const chip = (text, bg, key) => (
    <span key={key || text} style={{ fontSize: 13, padding: "3px 10px", borderRadius: 999, background: bg, color: t.text }}>
      {text}
    </span>
  );

  return (
    <Drawer
      open={open}
      onClose={onClose}
      t={t}
      icon={HeartPulse}
      title="Detailed health analysis"
      subtitle={summary?.basedOn || (analyzedCount ? `Based on ${analyzedCount} analysed report${analyzedCount === 1 ? "" : "s"}` : null)}
      footer={
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, color: t.faint, flex: "1 1 260px" }}>
            For information only — not a diagnosis. Please discuss your results with a qualified healthcare professional.
          </span>
          <PrimaryButton t={t} icon={ChevronRight} onClick={() => { onClose(); onNavigate?.("reports"); }}>
            Open Reports
          </PrimaryButton>
        </div>
      }
    >
      {/* Latest report */}
      {latest && (
        <DrawerSection t={t} title="Latest analysed report" right={formatDate(latest.reportDate)}>
          <div style={{ padding: 16, borderRadius: 12, background: t.subtle, border: `1px solid ${t.border}` }}>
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
                    {STATUS_META[a.status]?.arrow} {friendlyName(a)} · {STATUS_META[a.status]?.label}
                  </StatusPill>
                ))}
              </div>
            )}
            {latest.needsVerification > 0 && (
              <div style={{ fontSize: 12, color: t.warn, marginTop: 8 }}>
                {latest.needsVerification} value{latest.needsVerification > 1 ? "s" : ""} may have been misread and
                {latest.needsVerification > 1 ? " are" : " is"} not used until verified on the Reports page.
              </div>
            )}
            <div style={{ marginTop: 12 }}>
              <LinkButton t={t} icon={ChevronRight} onClick={() => onOpenReport?.(latest.id, true)}>
                See all values in this report
              </LinkButton>
            </div>
          </div>
        </DrawerSection>
      )}

      {/* Body systems from the analysis service */}
      {systems.length > 0 && (
        <DrawerSection t={t} title="At a glance">
          <div style={autoGrid(150, 10)}>
            {systems.map((s) => {
              const [color, bg] = toneColors(t, SYSTEM_TONE[s.state] || "neutral");
              return (
                <div key={s.id} style={{ padding: 12, borderRadius: 10, border: `1px solid ${t.border}` }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: t.text }}>{s.title}</div>
                  <div style={{ fontSize: 12, color: t.muted }}>{s.sub}</div>
                  <span style={{ display: "inline-block", marginTop: 8, fontSize: 12, fontWeight: 700, color, background: bg, padding: "2px 8px", borderRadius: 999 }}>
                    {s.arrow ? `${s.arrow} ` : ""}{s.word}
                  </span>
                </div>
              );
            })}
          </div>
        </DrawerSection>
      )}

      {/* Key blood values over time */}
      {keyParams.length > 0 && (
        <DrawerSection t={t} title="Key blood values" right="shaded = reference range">
          <div style={autoGrid(210, 12)}>
            {keyParams.map((p) => <ParameterTrend key={p.key} param={p} t={t} />)}
          </div>
        </DrawerSection>
      )}

      {/* Trend notes + possible patterns */}
      {analyzedCount > 0 && (
        <DrawerSection t={t} title="Trends & observations">
          <Observations history={history} historyError={historyError} analyzedCount={analyzedCount} t={t} />
        </DrawerSection>
      )}

      {/* Every report */}
      <DrawerSection t={t} title="Report by report" right={`${overview?.reportCount || 0} uploaded`}>
        {reports.length ? (
          <div>
            {reports.map((r, i) => (
              <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 0", borderTop: i ? `1px solid ${t.border}` : "none" }}>
                <IconBadge icon={FileText} color={t.muted} bg={t.chip} size={32} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, color: t.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={r.fileName}>
                    {r.fileName}
                  </div>
                  <div style={{ fontSize: 12, color: t.muted }}>
                    {formatDate(r.reportDate)} ·{" "}
                    {!r.analyzed ? "Not analysed yet" : r.attention.length ? r.attention.map((a) => `${friendlyName(a)} ${STATUS_META[a.status]?.label.toLowerCase()}`).join(", ") : "All in range"}
                  </div>
                </div>
                <LinkButton t={t} onClick={() => onOpenReport?.(r.id, r.analyzed)}>Open</LinkButton>
              </div>
            ))}
            {(overview?.reportCount || 0) > reports.length && (
              <div style={{ fontSize: 12, color: t.muted, paddingTop: 8 }}>
                Showing the {reports.length} most recent — see all on the Reports page.
              </div>
            )}
          </div>
        ) : (
          <div style={{ fontSize: 13, color: t.muted }}>No reports uploaded yet.</div>
        )}
      </DrawerSection>

      {/* Conditions & medicines */}
      <DrawerSection t={t} title="Conditions & medicines">
        <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, color: t.muted, marginBottom: 6 }}>
          <ClipboardList size={15} aria-hidden="true" /> Conditions (from your profile)
        </div>
        {conditions.length ? (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>{conditions.map((c) => chip(c, t.chip))}</div>
        ) : (
          <div style={{ fontSize: 13, color: t.faint, marginBottom: 14 }}>None recorded</div>
        )}
        <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 13, color: t.muted, marginBottom: 6 }}>
          <Pill size={15} aria-hidden="true" />
          {latestRx ? `From your latest prescription (${formatDate(latestRx.createdAt)})` : "Medicines"}
        </div>
        {latestRx ? (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {latestRx.extractedData.medicines.slice(0, 8).map((m, i) => chip(`${m.name}${m.dosage ? ` · ${m.dosage}` : ""}`, t.accentBg, i))}
          </div>
        ) : medications.length ? (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{medications.map((m) => chip(m, t.chip))}</div>
        ) : (
          <div style={{ fontSize: 13, color: t.faint }}>
            {prescriptions.length ? "Simplify a prescription to list its medicines here." : "No prescriptions uploaded yet"}
          </div>
        )}
      </DrawerSection>
    </Drawer>
  );
}
