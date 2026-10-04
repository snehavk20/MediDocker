// ─── HEALTH SUMMARY (Reports page) ──────────────────────────────────────────
// Short, scannable summary of ALL the user's CBC reports. Reads in ~5 seconds:
//   hero        - am I okay? (ring = values in normal range)
//   body tiles  - Oxygen / Immunity / Clotting, tap to see the values
//   since last  - better / worse / same
//   worth knowing - max 3 short cards, tap for more
//   next step   - ONE main action + recheck date
//   good news   - green chips
// Data: analysis.history.insight.simple  (prescription-service app/blood/insight.py)

import { useState } from "react";
import { palette } from "../data/constants.js";
import { Card } from "./SharedUI.jsx";

const LEVEL = {
  good: { color: "#18794e", soft: "#e8f4ee", softDark: "#0b2e1d", emoji: "😊" },
  watch: { color: "#c26a0a", soft: "#fdf3e4", softDark: "#3a2208", emoji: "👀" },
  see_doctor: { color: "#c0322a", soft: "#fdeeec", softDark: "#3d0f0c", emoji: "⚠️" },
};
const STATE = {
  good: { color: "#18794e", colorDark: "#4ade80", bg: "#e8f4ee", bgDark: "#0b2e1d" },
  watch: { color: "#c26a0a", colorDark: "#fbbf24", bg: "#fdf3e4", bgDark: "#3a2208" },
  bad: { color: "#c0322a", colorDark: "#f87171", bg: "#fdeeec", bgDark: "#3d0f0c" },
};
const tint = (st, dark) => (dark ? st.colorDark : st.color);
const STATUS_COLOR = { LOW: "#c0322a", HIGH: "#c26a0a", NORMAL: "#18794e" };

const fmt = (v) => (v == null ? "–" : Number(v).toFixed(2).replace(/\.?0+$/, ""));
const monthYear = (d) => (d ? new Date(d).toLocaleDateString(undefined, { month: "short", year: "numeric" }) : "");
const addDays = (iso, days) => {
  const d = new Date(iso);
  d.setDate(d.getDate() + days);
  return d.toISOString();
};

const CSS = `
@keyframes mdUp { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes mdRing { from { stroke-dashoffset: var(--md-full); } }
.md-up { animation: mdUp .45s ease both; }
.md-tap { transition: transform .15s ease, box-shadow .15s ease; }
.md-tap:hover { transform: translateY(-2px); box-shadow: 0 6px 18px rgba(15,23,42,.08); }
@media (prefers-reduced-motion: reduce) { .md-up, .md-ring { animation: none !important; } .md-tap:hover { transform: none; } }
`;

function Ring({ normal, total, color, track }) {
  const r = 34, C = 2 * Math.PI * r;
  const frac = total ? normal / total : 0;
  return (
    <svg width="88" height="88" viewBox="0 0 88 88" role="img" aria-label={`${normal} of ${total} values normal`}>
      <circle cx="44" cy="44" r={r} fill="none" stroke={track} strokeWidth="8" />
      <circle className="md-ring" cx="44" cy="44" r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round"
              strokeDasharray={C} strokeDashoffset={C * (1 - frac)} transform="rotate(-90 44 44)"
              style={{ "--md-full": C, animation: "mdRing 1s ease-out both" }} />
      <text x="44" y="42" textAnchor="middle" fontSize="20" fontWeight="800" fill={color}>{normal}/{total}</text>
      <text x="44" y="58" textAnchor="middle" fontSize="10" fill={color} opacity=".85">normal</text>
    </svg>
  );
}

function MiniGraph({ values, statuses, refLow, refHigh, personal, dark }) {
  if (!values || values.length < 2) return null;
  const W = 240, H = 54, P = 6;
  const all = [...values, refLow, refHigh, personal?.low, personal?.high].filter((v) => v != null);
  let min = Math.min(...all), max = Math.max(...all);
  const pad = (max - min) * 0.12 || 1;
  min -= pad; max += pad;
  const x = (i) => P + (i * (W - 2 * P)) / (values.length - 1);
  const y = (v) => H - P - ((v - min) / (max - min)) * (H - 2 * P);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" role="img"
         aria-label={`Values: ${values.map(fmt).join(", ")}`}>
      {refLow != null && refHigh != null && (
        <rect x={0} y={y(refHigh)} width={W} height={Math.max(1, y(refLow) - y(refHigh))}
              fill={dark ? "#14532d" : "#e8f4ee"} opacity={dark ? 0.5 : 1} rx={4} />
      )}
      {personal && (
        <rect x={0} y={y(personal.high)} width={W} height={Math.max(1, y(personal.low) - y(personal.high))}
              fill="none" stroke={dark ? "#93c5fd" : "#1f5fad"} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
      )}
      <path d={values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join(" ")} fill="none"
            stroke={dark ? "#cbd5e1" : "#334155"} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      {values.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r={i === values.length - 1 ? 4.5 : 3}
                fill={STATUS_COLOR[statuses?.[i]] || STATUS_COLOR.NORMAL} stroke={dark ? "#0b1522" : "#fff"} strokeWidth="1.5" />
      ))}
    </svg>
  );
}

function SystemTile({ s, open, onToggle, dark, c, delay }) {
  const st = STATE[s.state] || STATE.good;
  return (
    <button onClick={onToggle} className="md-up md-tap" aria-expanded={open}
            style={{ animationDelay: `${delay}ms`, textAlign: "left", cursor: "pointer", border: `1px solid ${open ? tint(st, dark) : c.border}`, alignContent: "start",
                     borderRadius: 16, padding: "12px 10px 10px", minWidth: 0, background: dark ? st.bgDark : st.bg, color: c.text,
                     display: "grid", gap: 4, font: "inherit" }}>
      <div style={{ fontSize: 26, lineHeight: 1 }} aria-hidden="true">{s.icon}</div>
      <div style={{ fontSize: 14, fontWeight: 800 }}>{s.title}</div>
      <div style={{ fontSize: 11, color: c.muted }}>{s.sub}</div>
      <div style={{ fontSize: 14, fontWeight: 800, color: tint(st, dark), marginTop: 2, whiteSpace: "nowrap" }}>
        {s.state === "good" ? "✓ " : ""}{s.word} {s.arrow}
      </div>
    </button>
  );
}

function KnowCard({ it, dark, c, delay }) {
  const [open, setOpen] = useState(false);
  const st = STATE[it.tone] || (it.kind === "pattern" ? STATE.watch : STATE.watch);
  return (
    <div className="md-up" style={{ animationDelay: `${delay}ms`, border: `1px solid ${c.border}`, borderLeft: `5px solid ${tint(st, dark)}`,
                                    borderRadius: 14, padding: "12px 14px", background: c.panel, display: "grid", gap: 6 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start" }}>
        <span style={{ fontSize: 20 }} aria-hidden="true">{it.icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
            <span style={{ fontSize: 15, fontWeight: 800, color: c.text }}>{it.title}</span>
            {it.tag && (
              <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 8px", borderRadius: 99,
                             background: dark ? st.bgDark : st.bg, color: tint(st, dark) }}>{it.tag}</span>
            )}
          </div>
          {it.numbers && <div style={{ fontSize: 13, fontWeight: 700, color: c.muted, marginTop: 2 }}>{it.numbers}</div>}
          <div style={{ fontSize: 14, color: c.text, marginTop: 2 }}>{it.line}</div>
        </div>
      </div>
      <MiniGraph values={it.values} statuses={it.statuses} refLow={it.refLow} refHigh={it.refHigh}
                 personal={it.personalNormal} dark={dark} />
      {it.more?.length > 0 && (
        <button onClick={() => setOpen((v) => !v)} style={{ ...linkStyle, color: dark ? "#93c5fd" : linkStyle.color, justifySelf: "start" }} aria-expanded={open}>
          {open ? "Less ▲" : "Why? ▼"}
        </button>
      )}
      {open && (
        <div style={{ fontSize: 13, color: c.text, display: "grid", gap: 4, padding: "8px 10px", borderRadius: 10, background: c.soft }}>
          {it.more.map((m, i) => <div key={i}>• {m}</div>)}
        </div>
      )}
    </div>
  );
}


function Spotlight({ p, dark, c }) {
  const st = p.urgent ? STATE.bad : STATE.watch;
  const col = tint(st, dark);
  return (
    <div className="md-up" style={{ animationDelay: "60ms", borderRadius: 18, border: `2px solid ${col}`,
                                    background: c.panel, overflow: "hidden" }}>
      <div style={{ padding: "14px 16px 12px", background: dark ? st.bgDark : st.bg }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 12, fontWeight: 900, letterSpacing: 0.7, color: col }}>🔎 WHAT WE FOUND</span>
          <span style={{ fontSize: 11, fontWeight: 800, padding: "2px 9px", borderRadius: 99, background: c.panel, color: col }}>
            {p.certainty}
          </span>
        </div>
        <div style={{ fontSize: 20, fontWeight: 900, color: c.text, marginTop: 6, lineHeight: 1.25 }}>{p.title}</div>
        <div style={{ fontSize: 12, color: c.muted, marginTop: 2 }}>{p.certaintyText} · {p.basedOn}</div>
      </div>
      <div style={{ padding: "12px 16px 14px", display: "grid", gap: 10 }}>
        <div style={{ fontSize: 14, color: c.text, lineHeight: 1.5 }}>{p.meaning}</div>
        {p.evidence?.length > 0 && (
          <div style={{ display: "grid", gap: 5 }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: c.muted }}>WHY WE THINK SO</div>
            {p.evidence.map((e, i) => (
              <div key={i} style={{ fontSize: 14, color: c.text, display: "flex", gap: 8 }}>
                <span style={{ color: dark ? "#4ade80" : "#18794e", fontWeight: 900 }}>✓</span><span>{e}</span>
              </div>
            ))}
          </div>
        )}
        <div style={{ borderRadius: 12, padding: "10px 12px", background: dark ? "#10243f" : "#eaf1fa",
                      fontSize: 15, fontWeight: 800, color: dark ? "#bfdbfe" : palette.primaryDark }}>
          🧪 Confirm with: {p.test}
          {p.when && <span style={{ fontSize: 13, fontWeight: 600, color: c.muted }}> · {p.when}</span>}
        </div>
        <div style={{ fontSize: 12, color: c.muted }}>ℹ️ {p.note}</div>
      </div>
    </div>
  );
}

const linkStyle = {
  background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 13,
  fontWeight: 700, color: palette.primaryDark, font: "inherit",
};

export default function HealthInsightCard({ insight, darkMode, onShowDetails }) {
  const [openSys, setOpenSys] = useState(null);
  const [showWarn, setShowWarn] = useState(false);
  if (!insight) return null;
  const dark = darkMode;
  const c = {
    text: dark ? "#e2e8f0" : "#0b1522",
    muted: dark ? "#94a3b8" : "#5b6b80",
    border: dark ? "#253650" : "#e5e9f0",
    panel: dark ? "#0b1522" : "#ffffff",
    soft: dark ? "#152235" : "#f3f6fa",
  };

  if (!insight.available || !insight.simple) {
    return (
      <Card darkMode={dark}>
        <div style={{ fontSize: 13, color: c.muted }}>Health summary unavailable{insight.reason ? `: ${insight.reason}` : "."}</div>
      </Card>
    );
  }

  const s = insight.simple;
  const lv = LEVEL[s.hero.level] || LEVEL.watch;
  const sys = s.systems.find((x) => x.id === openSys);
  const since = s.sinceLast;
  // the spotlight already shows the confirm test, so "Do this next" leads with the doctor visit instead
  const main = s.pattern && s.nextStep?.main?.kind === "test"
    ? (s.nextStep.doctor ? { kind: "doctor", text: s.nextStep.doctor } : null)
    : s.nextStep?.main;
  const recheckIso = s.nextStep?.recheckInDays && insight.lastReportDate
    ? addDays(insight.lastReportDate, s.nextStep.recheckInDays) : null;
  const recheck = recheckIso ? monthYear(recheckIso) : null;
  const recheckDue = recheckIso && new Date(recheckIso) <= new Date();

  return (
    <Card darkMode={dark} style={{ padding: 0, overflow: "hidden" }}>
      <style>{CSS}</style>

      {/* HERO */}
      <div className="md-up" style={{ padding: "20px 20px 18px", background: dark ? lv.softDark : lv.soft,
                                      display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
        {s.hero.total > 0 && <Ring normal={s.hero.normal} total={s.hero.total} color={dark ? ({ good: "#4ade80", watch: "#fbbf24", see_doctor: "#f87171" }[s.hero.level] || lv.color) : lv.color} track={dark ? "#1e293b" : "#ffffff"} />}
        <div style={{ flex: "1 1 200px", minWidth: 0 }}>
          <div style={{ fontSize: 22, fontWeight: 900, color: c.text, lineHeight: 1.2 }}>
            {s.hero.title} <span aria-hidden="true">{lv.emoji}</span>
          </div>
          <div style={{ fontSize: 13, color: c.muted, marginTop: 4 }}>{s.hero.basedOn}</div>
        </div>
      </div>

      <div style={{ padding: 18, display: "grid", gap: 18 }}>
        {/* URGENT */}
        {insight.alerts?.length > 0 && (
          <div role="alert" className="md-up" style={{ padding: "12px 14px", borderRadius: 14, background: dark ? "#3d0f0c" : "#fdeeec",
                                                      color: dark ? "#fecaca" : "#9b1c14", fontWeight: 800, fontSize: 14, display: "grid", gap: 4 }}>
            {insight.alerts.map((a, i) => <div key={i}>⚠️ {a}</div>)}
          </div>
        )}

        {/* PATTERN SPOTLIGHT - the most important finding comes first */}
        {s.pattern && <Spotlight p={s.pattern} dark={dark} c={c} />}

        {/* BODY TILES */}
        {s.systems.length > 0 && (
          <div>
            <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
              {s.systems.map((x, i) => (
                <SystemTile key={x.id} s={x} dark={dark} c={c} delay={80 + i * 70} open={openSys === x.id}
                            onToggle={() => setOpenSys((v) => (v === x.id ? null : x.id))} />
              ))}
            </div>
            {sys && (
              <div className="md-up" style={{ marginTop: 10, border: `1px solid ${c.border}`, borderRadius: 14, overflow: "hidden" }}>
                {sys.values.map((v, i) => (
                  <div key={v.key} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "9px 12px",
                                            background: i % 2 ? c.soft : c.panel, fontSize: 14, color: c.text }}>
                    <span>{v.name}</span>
                    <span style={{ fontWeight: 800, color: STATUS_COLOR[v.status] || c.text, whiteSpace: "nowrap" }}>
                      {fmt(v.value)} <span style={{ fontWeight: 500, color: c.muted, fontSize: 12 }}>{v.unit}</span>
                      {v.status !== "NORMAL" && ` · ${v.status === "LOW" ? "low" : "high"}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SINCE LAST REPORT */}
        {since && (
          <div className="md-up" style={{ animationDelay: "280ms", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center",
                                          fontSize: 14, color: c.text }}>
            <span style={{ color: c.muted }}>Since {since.date}:</span>
            {since.better > 0 && <Chip text={`⬆ ${since.better} better`} color={dark ? "#4ade80" : "#18794e"} bg={dark ? "#0b2e1d" : "#e8f4ee"} />}
            {since.worse > 0 && <Chip text={`⬇ ${since.worse} worse`} color={dark ? "#f87171" : "#c0322a"} bg={dark ? "#3d0f0c" : "#fdeeec"} />}
            <Chip text={`= ${since.same} same`} color={c.muted} bg={c.soft} />
          </div>
        )}

        {/* WORTH KNOWING */}
        {s.worthKnowing.length > 0 && (
          <div style={{ display: "grid", gap: 10 }}>
            <SectionTitle c={c}>Worth knowing</SectionTitle>
            {s.worthKnowing.map((it, i) => <KnowCard key={i} it={it} dark={dark} c={c} delay={320 + i * 80} />)}
          </div>
        )}

        {/* NEXT STEP */}
        {(main || recheck) && (
          <div className="md-up" style={{ animationDelay: "480ms", borderRadius: 16, padding: 16, display: "grid", gap: 8,
                                          background: dark ? "#10243f" : "#eaf1fa", border: `1px solid ${dark ? "#1e3a5f" : "#cfe0f5"}` }}>
            <SectionTitle c={c}>Do this next</SectionTitle>
            {main && (
              <div style={{ fontSize: 17, fontWeight: 900, color: dark ? "#bfdbfe" : palette.primaryDark }}>
                {main.kind === "test" ? "🧪" : "🩺"} {main.text}
                {main.when && <span style={{ fontSize: 13, fontWeight: 600, color: c.muted }}> · {main.when}</span>}
              </div>
            )}
            {s.nextStep.tips?.length > 0 && (
              <div style={{ fontSize: 13, color: c.text }}>🥗 {s.nextStep.tips.join(" · ")}</div>
            )}
            {recheck && (
              <div style={{ fontSize: 13, color: c.text }}>
                📅 {recheckDue ? <b>Your next CBC is due now</b> : <>Next CBC around <b>{recheck}</b></>}
              </div>
            )}
          </div>
        )}

        {/* GOOD NEWS */}
        {s.goodNews.length > 0 && (
          <div className="md-up" style={{ animationDelay: "560ms", display: "flex", gap: 8, flexWrap: "wrap" }}>
            {s.goodNews.map((g) => <Chip key={g} text={`✓ ${g}`} color={dark ? "#4ade80" : "#18794e"} bg={dark ? "#0b2e1d" : "#e8f4ee"} />)}
          </div>
        )}

        {/* FOOTER */}
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center", borderTop: `1px solid ${c.border}`, paddingTop: 12 }}>
          {insight.warningSigns?.length > 0 && (
            <button style={{ ...linkStyle, color: dark ? "#93c5fd" : linkStyle.color }} onClick={() => setShowWarn((v) => !v)} aria-expanded={showWarn}>
              ⚠️ When to get help {showWarn ? "▲" : "▼"}
            </button>
          )}
          {onShowDetails && <button style={{ ...linkStyle, color: dark ? "#93c5fd" : linkStyle.color }} onClick={onShowDetails}>Full report →</button>}
          {insight.footer?.moreReports && <span style={{ fontSize: 12, color: c.muted }}>{insight.footer.moreReports}</span>}
        </div>
        {showWarn && (
          <div style={{ marginTop: -8, padding: 12, borderRadius: 12, background: dark ? "#3d0f0c" : "#fdeeec", display: "grid", gap: 4 }}>
            {insight.warningSigns.map((w, i) => (
              <div key={i} style={{ fontSize: 13, color: dark ? "#fecaca" : "#9b1c14" }}>• {w}</div>
            ))}
          </div>
        )}
        {insight.needsCheck > 0 && (
          <div style={{ marginTop: -8, fontSize: 12, color: "#8a4a06" }}>
            {insight.needsCheck} value{insight.needsCheck === 1 ? "" : "s"} couldn't be read clearly and {insight.needsCheck === 1 ? "wasn't" : "weren't"} used.
          </div>
        )}
        <div style={{ marginTop: -8, fontSize: 11, color: c.muted }}>Patterns in your results, not a diagnosis.</div>
      </div>
    </Card>
  );
}

function Chip({ text, color, bg }) {
  return (
    <span style={{ fontSize: 13, fontWeight: 700, padding: "5px 11px", borderRadius: 99, background: bg, color, whiteSpace: "nowrap" }}>
      {text}
    </span>
  );
}

function SectionTitle({ children, c }) {
  return <div style={{ fontSize: 12, fontWeight: 900, letterSpacing: 0.7, color: c.muted, textTransform: "uppercase" }}>{children}</div>;
}
