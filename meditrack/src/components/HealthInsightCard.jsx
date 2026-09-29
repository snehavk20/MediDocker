// ─── HEALTH SUMMARY (Reports page) ──────────────────────────────────────────
// Short, visual summary of the last 3 CBC reports:
//   header        - status + one-line headline
//   value tiles   - 6 key values, each with a small line graph across reports
//   pattern       - closest pattern group + where it is heading
//   next steps    - doctor, diet, exercise (2-3 short points each)
// Details (reasons, full tips, warning signs) stay behind small toggles.
// Data: analysis.history.insight  (prescription-service app/blood/insight.py)

import { useState } from "react";
import { palette } from "../data/constants.js";
import { Card } from "./SharedUI.jsx";

const TONE = {
  good: { label: "Healthy", color: "#18794e", soft: "#e8f4ee", softDark: "#052e16" },
  watch: { label: "Needs attention", color: "#b25e09", soft: "#fbf1e3", softDark: "#422006" },
  see_doctor: { label: "See a doctor", color: "#b42318", soft: "#fcedeb", softDark: "#450a0a" },
};
const STATUS = {
  LOW: { text: "Low", color: "#b42318" },
  HIGH: { text: "High", color: "#b25e09" },
  NORMAL: { text: "Normal", color: "#18794e" },
};
const TOWARDS_COLOR = { improving: "#18794e", worsening: "#b42318", drifting: "#b25e09" };

const fmt = (v) => (v == null ? "–" : Number(v).toFixed(2).replace(/\.?0+$/, ""));
const monthYear = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: "short", year: "numeric" }) : "");
const month = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: "short" }) : "");

/* Small line graph with the normal range shaded. */
function Sparkline({ values, statuses, refLow, refHigh, dark }) {
  const W = 160, H = 46, P = 6;
  const all = [...values, ...(refLow != null ? [refLow] : []), ...(refHigh != null ? [refHigh] : [])];
  let min = Math.min(...all), max = Math.max(...all);
  const pad = (max - min) * 0.18 || Math.abs(max) * 0.1 || 1;
  min -= pad; max += pad;
  const x = (i) => (values.length === 1 ? W / 2 : P + (i * (W - 2 * P)) / (values.length - 1));
  const y = (v) => H - P - ((v - min) / (max - min)) * (H - 2 * P);
  const path = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" role="img"
         aria-label={`Values: ${values.map(fmt).join(", ")}`}>
      {refLow != null && refHigh != null && (
        <rect x={0} y={y(refHigh)} width={W} height={Math.max(1, y(refLow) - y(refHigh))}
              fill={dark ? "#14532d" : "#e8f4ee"} opacity={dark ? 0.55 : 0.9} rx={3} />
      )}
      {values.length > 1 && (
        <path d={path} fill="none" stroke={dark ? "#93c5fd" : "#1f5fad"} strokeWidth={2}
              strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      )}
      {values.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r={i === values.length - 1 ? 4 : 2.6}
                fill={(STATUS[statuses?.[i]] || STATUS.NORMAL).color}
                stroke={dark ? "#152235" : "#fff"} strokeWidth={1.5} />
      ))}
    </svg>
  );
}

function Tile({ t, dark, c }) {
  const st = STATUS[t.status] || STATUS.NORMAL;
  const changeColor = TOWARDS_COLOR[t.towards] || c.muted;
  return (
    <div style={{ border: `1px solid ${c.border}`, borderRadius: 12, padding: "12px 12px 10px", background: c.panel }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: c.muted }}>{t.name}</span>
        <span style={{ fontSize: 11, fontWeight: 700, color: st.color }}>● {st.text}</span>
      </div>
      <div style={{ fontSize: 22, fontWeight: 800, color: c.text, margin: "2px 0 4px" }}>
        {fmt(t.value)} <span style={{ fontSize: 12, fontWeight: 500, color: c.muted }}>{t.unit}</span>
      </div>
      <Sparkline values={t.series} statuses={t.statuses} refLow={t.refLow} refHigh={t.refHigh} dark={dark} />
      <div style={{ fontSize: 11, marginTop: 4, color: t.change != null ? changeColor : c.muted, fontWeight: 600 }}>
        {t.change != null
          ? `${t.change > 0 ? "▲" : t.change < 0 ? "▼" : "■"} ${fmt(Math.abs(t.change))} since ${month(t.dates[0])}`
          : t.refLow != null ? `Normal ${fmt(t.refLow)}–${fmt(t.refHigh)}` : " "}
      </div>
    </div>
  );
}

function MiniList({ items, mark, color, c }) {
  return (
    <div style={{ display: "grid", gap: 6 }}>
      {items.map((t, i) => (
        <div key={i} style={{ display: "flex", gap: 8, fontSize: 13, color: c.text, lineHeight: 1.35 }}>
          <span style={{ color, fontWeight: 800, width: 12, flexShrink: 0 }}>{mark}</span>
          <span>{t}</span>
        </div>
      ))}
    </div>
  );
}

function Box({ title, children, c, tint }) {
  return (
    <div style={{ border: `1px solid ${c.border}`, borderRadius: 12, padding: 14, background: tint || c.panel }}>
      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.6, color: c.muted, marginBottom: 10 }}>{title}</div>
      {children}
    </div>
  );
}

function LinkButton({ children, onClick }) {
  return (
    <button onClick={onClick}
            style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 12,
                     fontWeight: 700, color: palette.primaryDark }}>
      {children}
    </button>
  );
}

export default function HealthInsightCard({ insight, darkMode, onShowDetails }) {
  const [open, setOpen] = useState(null); // "why" | "tips" | "warn"
  if (!insight) return null;

  const c = {
    text: darkMode ? "#e2e8f0" : "#0b1522",
    muted: darkMode ? "#94a3b8" : "#64748b",
    border: darkMode ? "#253650" : "#e2e8f0",
    panel: darkMode ? "#0b1522" : "#ffffff",
    soft: darkMode ? "#152235" : "#f8fafc",
  };

  if (!insight.available) {
    return (
      <Card darkMode={darkMode} style={{ padding: 16 }}>
        <div style={{ fontSize: 14, color: darkMode ? "#fde68a" : "#8a4a06" }}>
          Health summary unavailable: {insight.reason || "unknown error"}
        </div>
      </Card>
    );
  }

  const tone = TONE[insight.tone] || TONE.watch;
  const { trend, match, heading, advice, glance, tiles = [] } = insight;
  const q = advice?.quick || {};
  const used = trend?.reportsUsed || [];
  const span = used.length > 1 ? `${monthYear(used[0].date)} – ${monthYear(used[used.length - 1].date)}` : monthYear(used[0]?.date);
  const toggle = (k) => setOpen((v) => (v === k ? null : k));

  // Headline = the main finding, e.g. "Hemoglobin low and falling · 3 more values out of range"
  const out = tiles.filter((t) => t.status === "LOW" || t.status === "HIGH");
  const lead = tiles.find((t) => t.towards === "worsening") || out[0];
  const headline = lead
    ? `${lead.name} ${lead.status === "HIGH" ? "high" : lead.status === "LOW" ? "low" : "changing"}` +
      (lead.towards === "worsening" ? (lead.direction === "increasing" ? " and rising" : " and falling") : "") +
      (out.filter((t) => t !== lead).length > 0
        ? ` · ${out.filter((t) => t !== lead).length} more value${out.filter((t) => t !== lead).length === 1 ? "" : "s"} out of range`
        : "")
    : insight.headline;
  const when = { urgent: "As soon as possible", soon: "Within a week", routine: "In the next few weeks" }[insight.urgency];

  return (
    <Card darkMode={darkMode} style={{ padding: 0, overflow: "hidden" }}>
      {/* HEADER */}
      <div style={{ padding: "18px 20px", borderBottom: `1px solid ${c.border}`,
                    display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <div style={{ minWidth: 0 }}>
          <span style={{ display: "inline-block", fontSize: 11, fontWeight: 800, letterSpacing: 0.5, color: tone.color,
                         background: darkMode ? tone.softDark : tone.soft, borderRadius: 99, padding: "3px 10px" }}>
            {tone.label.toUpperCase()}
          </span>
          <h2 style={{ margin: "8px 0 2px", fontSize: 20, color: c.text }}>{headline}</h2>
          <div style={{ fontSize: 13, color: c.muted }}>
            {trend.mode === "single" ? "Upload more reports to see your trend." : trend.sentence}
            <span style={{ margin: "0 6px" }}>·</span>
            {used.length} report{used.length === 1 ? "" : "s"}, {span}
          </div>
        </div>
      </div>

      <div style={{ padding: 20, display: "grid", gap: 16 }}>
        {(insight.alerts || []).length > 0 && (
          <div style={{ padding: "10px 12px", borderRadius: 10, fontSize: 13, fontWeight: 600,
                        background: darkMode ? "#450a0a" : "#fcedeb", color: darkMode ? "#fecaca" : "#912018" }}>
            {insight.alerts.join(" ")} Please contact a doctor soon.
          </div>
        )}

        {/* VALUE TILES */}
        {tiles.length > 0 && (
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}>
            {tiles.map((t) => <Tile key={t.key} t={t} dark={darkMode} c={c} />)}
          </div>
        )}
        {glance?.needsCheck > 0 && (
          <div style={{ fontSize: 12, color: "#8a4a06" }}>
            {glance.needsCheck} value{glance.needsCheck === 1 ? "" : "s"} need{glance.needsCheck === 1 ? "s" : ""} checking.{" "}
            {onShowDetails && <LinkButton onClick={onShowDetails}>Review values</LinkButton>}
          </div>
        )}

        {/* PATTERN + NEXT STEP */}
        <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
          <Box title="LIKELY PATTERN" c={c}>
            {match ? (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                  <div style={{ fontSize: 16, fontWeight: 800, color: c.text }}>{match.title}</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: c.muted, whiteSpace: "nowrap" }}>{match.match}%</div>
                </div>
                <div style={{ height: 6, borderRadius: 99, background: c.border, margin: "8px 0 10px", overflow: "hidden" }}>
                  <div style={{ width: `${match.match}%`, height: "100%", borderRadius: 99,
                                background: match.id === "normal" ? "#18794e" : "#475c8a" }} />
                </div>
                {q.summary && <div style={{ fontSize: 13, color: c.text, marginBottom: 8 }}>{q.summary}</div>}
                {match.conditions.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: heading?.available ? 10 : 0 }}>
                    {match.conditions.map((x) => (
                      <span key={x.name} style={{ fontSize: 12, fontWeight: 600, padding: "3px 9px", borderRadius: 99,
                                                  background: darkMode ? "#2e1065" : "#eef0f6", color: darkMode ? "#c9d0e6" : "#3b4a75" }}>
                        {x.name}
                      </span>
                    ))}
                  </div>
                )}
                {heading?.available && (
                  <div style={{ fontSize: 12, color: c.muted, borderTop: `1px dashed ${c.border}`, paddingTop: 8 }}>
                    <b style={{ color: c.text }}>Outlook:</b> {heading.sentence}
                  </div>
                )}
              </>
            ) : (
              <div style={{ fontSize: 13, color: c.muted }}>{(insight.notes || [])[0] || "Not enough values for a pattern."}</div>
            )}
          </Box>

          <Box title="NEXT STEP" c={c}>
            <div style={{ fontSize: 15, fontWeight: 800, color: c.text }}>{q.doctor || advice?.doctor || "Routine check-up"}</div>
            {when && match?.id !== "normal" && (
              <div style={{ fontSize: 12, fontWeight: 600, marginTop: 2,
                            color: insight.urgency === "urgent" ? "#b42318" : insight.urgency === "soon" ? "#b25e09" : c.muted }}>
                {when}
              </div>
            )}
            {q.tests?.length > 0 && (
              <>
                <div style={{ fontSize: 12, color: c.muted, margin: "10px 0 6px" }}>Ask about</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {q.tests.map((x) => (
                    <span key={x} style={{ fontSize: 12, fontWeight: 600, padding: "3px 9px", borderRadius: 99,
                                           border: `1px solid ${c.border}`, color: c.text, background: c.soft }}>
                      {x}
                    </span>
                  ))}
                </div>
              </>
            )}
          </Box>
        </div>

        {/* DIET + EXERCISE */}
        {advice && (
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
            <Box title="DIET" c={c} tint={darkMode ? "#052e16" : "#e8f4ee"}>
              <MiniList items={q.eat || []} mark="✓" color="#18794e" c={c} />
              {q.avoid?.length > 0 && (
                <div style={{ marginTop: 8 }}>
                  <MiniList items={q.avoid} mark="✕" color="#b42318" c={c} />
                </div>
              )}
            </Box>
            <Box title="EXERCISE" c={c} tint={darkMode ? "#172554" : "#eaf1fa"}>
              {q.move?.length > 0 ? (
                <MiniList items={q.move} mark="•" color="#1f5fad" c={c} />
              ) : (
                <div style={{ fontSize: 13, fontWeight: 600, color: "#912018" }}>See a doctor before exercising.</div>
              )}
            </Box>
          </div>
        )}

        {/* TOGGLES */}
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" }}>
          {match?.why?.length > 0 && <LinkButton onClick={() => toggle("why")}>Why this result {open === "why" ? "▲" : "▼"}</LinkButton>}
          {advice && <LinkButton onClick={() => toggle("tips")}>More tips {open === "tips" ? "▲" : "▼"}</LinkButton>}
          {advice?.redFlags?.length > 0 && <LinkButton onClick={() => toggle("warn")}>Warning signs {open === "warn" ? "▲" : "▼"}</LinkButton>}
        </div>

        {open === "why" && (
          <div style={{ padding: 12, borderRadius: 10, background: c.soft, fontSize: 13, color: c.text, display: "grid", gap: 6 }}>
            {match.why.map((w, i) => <div key={i}>• {w}</div>)}
            <div style={{ fontSize: 12, color: c.muted, marginTop: 4 }}>
              Compared with {insight.model?.trainedOn || "a CBC dataset"} using a {insight.model?.name || "ML"} model
              {insight.model?.groupAccuracy != null ? ` (right group ${Math.round(insight.model.groupAccuracy * 100)}% of the time in testing)` : ""}.
            </div>
          </div>
        )}
        {open === "tips" && (
          <div style={{ padding: 12, borderRadius: 10, background: c.soft, display: "grid", gap: 10,
                        gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: c.muted, marginBottom: 6 }}>EAT</div>
              <MiniList items={advice.diet?.eat || []} mark="✓" color="#18794e" c={c} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: c.muted, marginBottom: 6 }}>LIMIT</div>
              <MiniList items={advice.diet?.limit || []} mark="✕" color="#b42318" c={c} />
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: c.muted, marginBottom: 6 }}>EXERCISE</div>
              <MiniList items={advice.exercise || []} mark="•" color="#1f5fad" c={c} />
            </div>
          </div>
        )}
        {open === "warn" && (
          <div style={{ padding: 12, borderRadius: 10, background: darkMode ? "#450a0a" : "#fcedeb" }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "#912018", marginBottom: 6 }}>SEE A DOCTOR QUICKLY IF</div>
            <MiniList items={advice.redFlags} mark="!" color="#b42318" c={c} />
          </div>
        )}

        <div style={{ fontSize: 11, color: c.muted }}>
          Pattern match, not a diagnosis. Talk to a doctor about your report.
        </div>
      </div>
    </Card>
  );
}
