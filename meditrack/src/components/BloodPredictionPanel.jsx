// ─── SECTION B: HEALTH TREND & POSSIBLE PATTERN ANALYSIS ─────────────────────
// "What do my CURRENT + PREVIOUS reports and my information suggest?"
// Data: analysis.history  (backend GET /api/report/history -> prescription-service
// /blood/history: app/blood/trends.py + app/blood/rules.py).
// Everything shown is produced by deterministic rules from stored, validated values.

import { useEffect, useState } from "react";
import axios from "axios";
import { palette } from "../data/constants.js";
import { Card } from "./SharedUI.jsx";

const API = "http://localhost:5000/api/report";
const STRENGTH = {
  Strong: { color: "#912018", bg: "#fcedeb", bgDark: "#450a0a" },
  Moderate: { color: "#8a4a06", bg: "#fbf1e3", bgDark: "#422006" },
  Weak: { color: "#174a87", bg: "#eaf1fa", bgDark: "#0c4a6e" },
};
const STATUS_DOT = { LOW: "#b42318", HIGH: "#b25e09", NORMAL: "#64748b", UNCERTAIN: "#475c8a" };

const fmtDate = (d) =>
  d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";

/* Small single-series trend line with the reference range as a band.
   Status points are colored AND named in the tooltip (never color alone). */
function Sparkline({ values, dates, statuses, refLow, refHigh, darkMode, width = 180, height = 44 }) {
  if (!values || values.length < 2) return null;
  const all = [...values, ...(refLow != null ? [refLow] : []), ...(refHigh != null ? [refHigh] : [])];
  let min = Math.min(...all), max = Math.max(...all);
  const pad = (max - min) * 0.15 || 1;
  min -= pad; max += pad;
  const x = (i) => 8 + (i * (width - 16)) / (values.length - 1);
  const y = (v) => height - 6 - ((v - min) / (max - min)) * (height - 12);
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const band = refLow != null && refHigh != null;
  return (
    <svg width={width} height={height} role="img"
         aria-label={`Trend: ${values.join(", ")}`} style={{ flexShrink: 0 }}>
      {band && (
        <rect x={0} y={y(refHigh)} width={width} height={Math.max(1, y(refLow) - y(refHigh))}
              fill={darkMode ? "#14532d" : "#e8f4ee"} opacity={0.7} rx={4}>
          <title>Reference range {refLow} – {refHigh}</title>
        </rect>
      )}
      <path d={line} fill="none" stroke={darkMode ? "#cbd5e1" : "#253650"} strokeWidth={2}
            strokeLinejoin="round" strokeLinecap="round" />
      {values.map((v, i) => (
        <circle key={i} cx={x(i)} cy={y(v)} r={4.5} fill={STATUS_DOT[statuses?.[i]] || "#64748b"}
                stroke={darkMode ? "#0b1522" : "#fff"} strokeWidth={2}>
          <title>{`${fmtDate(dates?.[i])}: ${v} (${(statuses?.[i] || "").toLowerCase() || "n/a"})`}</title>
        </circle>
      ))}
    </svg>
  );
}

function SourceLabel({ children, color }) {
  return (
    <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.7, color, margin: "14px 0 6px" }}>
      {children}
    </div>
  );
}

function PatternCard({ p, darkMode, textColor, mutedColor, border }) {
  const [showScore, setShowScore] = useState(false);
  const st = STRENGTH[p.strength] || STRENGTH.Weak;
  const q = (label) => <SourceLabel color={palette.primaryDark}>{label}</SourceLabel>;
  const list = (items) => (
    <ul style={{ margin: 0, paddingLeft: 18, color: textColor, fontSize: 14, lineHeight: 1.55 }}>
      {items.map((x, i) => <li key={i}>{x}</li>)}
    </ul>
  );
  return (
    <div style={{ border: `1px solid ${border}`, borderLeft: `5px solid ${st.color}`, borderRadius: 10,
                  padding: 18, background: darkMode ? "#0b1522" : "#fff" }}>
      <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.7, color: mutedColor }}>
        WHAT WE FOUND · {p.basedOn}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginTop: 4 }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 800, color: textColor }}>{p.title}</div>
          {p.medicalTitle && p.medicalTitle !== p.title && (
            <div style={{ fontSize: 12, color: mutedColor, marginTop: 2 }}>Medical term: {p.medicalTitle}</div>
          )}
        </div>
        <div style={{ textAlign: "right" }}>
          <span style={{ background: darkMode ? st.bgDark : st.bg, color: st.color, borderRadius: 999,
                         padding: "4px 12px", fontWeight: 800, fontSize: 13 }}>
            Match strength: {p.strength}
          </span>
          <div>
            <button onClick={() => setShowScore((v) => !v)}
                    style={{ border: "none", background: "none", color: mutedColor, fontSize: 12,
                             cursor: "pointer", marginTop: 4, padding: 0 }}>
              Pattern match score {p.score}/100 ⓘ
            </button>
          </div>
        </div>
      </div>
      {showScore && (
        <div style={{ marginTop: 8, padding: 10, borderRadius: 10, fontSize: 12, color: mutedColor,
                      background: darkMode ? "#152235" : "#f8fafc" }}>
          {p.scoreNote}
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {p.scoreBreakdown.map((b, i) => (
              <li key={i}>{b.factor}: {b.points > 0 ? "+" : ""}{b.points}</li>
            ))}
          </ul>
        </div>
      )}

      {q("WHAT MIGHT BE HAPPENING?")}
      <div style={{ color: textColor, fontSize: 14, lineHeight: 1.55 }}>{p.whatMightBeHappening}</div>

      {q("WHY DID MEDIDOCKER FLAG THIS?")}
      {p.trends?.length > 0 && (
        <>
          <div style={{ fontSize: 12, color: mutedColor, marginBottom: 6 }}>Based on your previous reports:</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {p.trends.map((t) => (
              <div key={t.key} style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                <Sparkline {...t} darkMode={darkMode} />
                <div style={{ flex: 1, minWidth: 200 }}>
                  <div style={{ fontWeight: 700, color: textColor, fontSize: 14 }}>
                    {t.name} <span style={{ fontWeight: 500 }}>{t.series} {t.arrow}</span>
                  </div>
                  <div style={{ fontSize: 13, color: mutedColor }}>{t.sentence}</div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
      {p.currentReport?.length > 0 && (
        <>
          <div style={{ fontSize: 12, color: mutedColor, margin: "10px 0 4px" }}>Current report:</div>
          {list(p.currentReport)}
        </>
      )}
      {p.why?.length > 0 && !p.trends?.length && list(p.why)}

      {p.patientContext?.length > 0 && (
        <>
          {q("PATIENT INFORMATION")}
          {list(p.patientContext)}
        </>
      )}

      {q("WHAT DOES THIS MEAN?")}
      <div style={{ color: textColor, fontSize: 14, lineHeight: 1.55 }}>{p.whatThisMeans}</div>

      {p.associations?.length > 0 && (
        <>
          {q("WHAT COULD BE ASSOCIATED WITH THIS?")}
          {list(p.associations)}
        </>
      )}

      {p.contradicting?.length > 0 && (
        <>
          {q("WHAT DOESN'T FIT THIS PATTERN")}
          {list(p.contradicting)}
        </>
      )}

      {(p.helpfulInformation?.length > 0 || p.missingInformation?.length > 0) && (
        <>
          {q("WHAT INFORMATION WOULD HELP?")}
          {p.helpfulInformation?.length > 0 && (
            <div style={{ fontSize: 13, color: mutedColor, marginBottom: 4 }}>
              Tests a healthcare professional may consider:
            </div>
          )}
          {list([...(p.helpfulInformation || []), ...(p.missingInformation || [])])}
        </>
      )}

      {q("WHAT SHOULD YOU DO?")}
      <div style={{ color: textColor, fontSize: 14, lineHeight: 1.55 }}>{p.whatToDo}</div>

      <div style={{ marginTop: 14, padding: 10, borderRadius: 10, fontSize: 13, fontWeight: 600,
                    background: darkMode ? "#152235" : "#f1f5f9", color: textColor }}>
        Important: {p.caution}
      </div>
    </div>
  );
}

function ContextEditor({ darkMode, textColor, mutedColor, border, onSaved }) {
  const token = localStorage.getItem("token");
  const [ctx, setCtx] = useState(null);
  const [draft, setDraft] = useState({ symptoms: "", medications: "", pregnant: "" });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    axios.get(`${API}/context`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => {
        setCtx(r.data);
        setDraft({
          symptoms: (r.data.symptoms || []).join(", "),
          medications: (r.data.medications || []).join(", "),
          pregnant: r.data.pregnant === true ? "yes" : r.data.pregnant === false ? "no" : "",
        });
      })
      .catch(() => setCtx({}));
  }, []);

  const save = async () => {
    try {
      setSaving(true);
      await axios.put(`${API}/context`, {
        symptoms: draft.symptoms, medications: draft.medications,
        pregnant: draft.pregnant === "" ? null : draft.pregnant === "yes",
      }, { headers: { Authorization: `Bearer ${token}` } });
      onSaved && (await onSaved());
    } catch (err) {
      alert(err?.response?.data?.error || "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const input = { width: "100%", padding: 10, borderRadius: 10, border: `1px solid ${border}`,
                  background: darkMode ? "#0b1522" : "#fff", color: textColor, boxSizing: "border-box" };
  if (!ctx) return null;
  const female = String(ctx.gender || "").toLowerCase().startsWith("f");
  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div style={{ fontSize: 13, color: mutedColor }}>
        From your profile (Settings): sex <b>{ctx.gender || "not set"}</b>, age <b>{ctx.age || "not set"}</b>,
        conditions <b>{(ctx.conditions || []).join(", ") || "none listed"}</b>, allergies{" "}
        <b>{(ctx.allergies || []).join(", ") || "none listed"}</b>.
      </div>
      <label style={{ fontSize: 13, color: textColor }}>
        Symptoms you have now (optional, comma separated)
        <input style={input} value={draft.symptoms} placeholder="e.g. tiredness, dizziness"
               onChange={(e) => setDraft({ ...draft, symptoms: e.target.value })} />
      </label>
      <label style={{ fontSize: 13, color: textColor }}>
        Medicines you take regularly (optional)
        <input style={input} value={draft.medications} placeholder="e.g. metformin, pantoprazole"
               onChange={(e) => setDraft({ ...draft, medications: e.target.value })} />
      </label>
      {female && (
        <label style={{ fontSize: 13, color: textColor }}>
          Pregnant? (optional)
          <select style={input} value={draft.pregnant}
                  onChange={(e) => setDraft({ ...draft, pregnant: e.target.value })}>
            <option value="">Prefer not to say</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
          </select>
        </label>
      )}
      <button onClick={save} disabled={saving}
              style={{ justifySelf: "start", padding: "9px 16px", borderRadius: 10, border: "none", color: "#fff",
                       background: "#1f5fad", fontWeight: 700, cursor: "pointer" }}>
        {saving ? "Saving..." : "Save & update analysis"}
      </button>
    </div>
  );
}

export default function BloodPredictionPanel({ history, reportId, darkMode, onHistory }) {
  const [showTimeline, setShowTimeline] = useState(false);
  const [showContext, setShowContext] = useState(false);
  const token = localStorage.getItem("token");
  if (!history) return null;

  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border = darkMode ? "#253650" : palette.border;
  const soft = darkMode ? "#152235" : "#f8fafc";
  const patterns = history.patterns || [];
  const trends = history.trends || [];
  const tl = history.timeline;

  const refresh = async () => {
    const r = await axios.get(`${API}/history`, {
      params: { reportId }, headers: { Authorization: `Bearer ${token}` },
    });
    onHistory && onHistory(r.data);
  };

  return (
    <Card darkMode={darkMode} style={{ padding: 0 }}>
      <div style={{ padding: 20 }}>
        <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.6, color: "#475c8a" }}>
          HEALTH TREND & POSSIBLE PATTERNS
        </div>
        <h2 style={{ color: textColor, margin: "4px 0 6px" }}>What has been changing across your reports</h2>
        <p style={{ color: mutedColor, margin: 0, fontSize: 14 }}>
          Based on {history.reportCount || 0} CBC report{history.reportCount === 1 ? "" : "s"}
          {history.currentReportDate ? ` up to ${fmtDate(history.currentReportDate)}` : ""} and the information
          you provided. This is an interpretation of your results, separate from the report itself.
        </p>
        {(history.notes || []).map((n, i) => (
          <div key={i} style={{ marginTop: 10, padding: 10, borderRadius: 10, background: soft,
                                color: textColor, fontSize: 13 }}>ℹ️ {n}</div>
        ))}

        {/* 1. POSSIBLE PATTERNS (lead) */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 16 }}>
          {patterns.length === 0 ? (
            <div style={{ padding: 16, borderRadius: 12, background: darkMode ? "#052e16" : "#e8f4ee",
                          color: darkMode ? "#bbf7d0" : "#146c43", fontWeight: 600 }}>
              No blood-related pattern was detected
              {history.reportCount > 1 ? " across your reports" : " in your current report"}.
            </div>
          ) : (
            patterns.map((p) => (
              <PatternCard key={p.id} p={p} darkMode={darkMode} textColor={textColor}
                           mutedColor={mutedColor} border={border} />
            ))
          )}
        </div>

        {/* 2. WHAT CHANGED */}
        {trends.length > 0 && (
          <>
            <SourceLabel color="#475c8a">BASED ON YOUR PREVIOUS REPORTS - CHANGES OVER TIME</SourceLabel>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {trends.map((t) => (
                <div key={t.key} style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap",
                                          padding: 10, borderRadius: 12, border: `1px solid ${border}` }}>
                  <Sparkline values={t.values} dates={t.dates} statuses={t.statuses} refLow={t.refLow}
                             refHigh={t.refHigh} darkMode={darkMode} />
                  <div style={{ flex: 1, minWidth: 200, fontSize: 14, color: textColor }}>{t.sentence}</div>
                </div>
              ))}
            </div>
            {history.stableTrends?.length > 0 && (
              <p style={{ fontSize: 13, color: mutedColor, marginTop: 8 }}>
                Stayed about the same: {history.stableTrends.join(", ")}.
              </p>
            )}
          </>
        )}

        {/* 3. TIMELINE (table view) */}
        {tl?.dates?.length > 1 && (
          <>
            <button onClick={() => setShowTimeline((v) => !v)}
                    style={{ marginTop: 16, border: "none", background: "none", color: palette.primaryDark,
                             fontWeight: 700, cursor: "pointer", padding: 0 }}>
              {showTimeline ? "Hide CBC timeline ▲" : `Show CBC timeline (${tl.dates.length} reports) ▼`}
            </button>
            {showTimeline && (
              <div style={{ overflowX: "auto", marginTop: 8 }}>
                <table style={{ borderCollapse: "collapse", fontSize: 13, color: textColor, minWidth: 420 }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: "left", padding: 6 }}>Test</th>
                      {tl.dates.map((d, i) => (
                        <th key={i} style={{ padding: 6, textAlign: "right", whiteSpace: "nowrap" }}>
                          {fmtDate(d)}
                          <div style={{ fontWeight: 400, fontSize: 11, color: mutedColor }}>
                            {history.reportNames?.[tl.reportIds[i]] || ""}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tl.rows.map((row) => (
                      <tr key={row.key} style={{ borderTop: `1px solid ${border}` }}>
                        <td style={{ padding: 6, whiteSpace: "nowrap" }}>
                          {row.name} <span style={{ color: mutedColor, fontSize: 11 }}>{row.unit}</span>
                        </td>
                        {row.cells.map((c, i) => (
                          <td key={i} style={{ padding: 6, textAlign: "right",
                                               color: c.status === "LOW" ? "#b42318" : c.status === "HIGH" ? "#8a4a06" : textColor,
                                               fontWeight: c.status === "LOW" || c.status === "HIGH" ? 700 : 400 }}>
                            {c.value == null ? "—" : c.value}
                            {c.status === "LOW" ? " ↓" : c.status === "HIGH" ? " ↑" : ""}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div style={{ fontSize: 11, color: mutedColor, marginTop: 4 }}>
                  ↓ below range · ↑ above range · values in standard units
                </div>
              </div>
            )}
          </>
        )}

        {/* 4. PATIENT INFORMATION */}
        <SourceLabel color="#0f766e">PATIENT INFORMATION USED</SourceLabel>
        {history.patientFactorsUsed?.length ? (
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: textColor }}>
            {history.patientFactorsUsed.map((f, i) => (
              <li key={i}><b>{f.label}:</b> {f.value} <span style={{ color: mutedColor }}>({f.source} - {f.why})</span></li>
            ))}
          </ul>
        ) : (
          <div style={{ fontSize: 14, color: mutedColor }}>No patient information was used.</div>
        )}
        {history.additionalInformationWouldHelp?.length > 0 && (
          <div style={{ marginTop: 8, fontSize: 13, color: mutedColor }}>
            Additional information would help interpret your results: {history.additionalInformationWouldHelp.join("; ")}.
          </div>
        )}
        <button onClick={() => setShowContext((v) => !v)}
                style={{ marginTop: 8, border: "none", background: "none", color: palette.primaryDark,
                         fontWeight: 700, cursor: "pointer", padding: 0 }}>
          {showContext ? "Close ▲" : "Add or update information ▼"}
        </button>
        {showContext && (
          <div style={{ marginTop: 8 }}>
            <ContextEditor darkMode={darkMode} textColor={textColor} mutedColor={mutedColor}
                           border={border} onSaved={refresh} />
          </div>
        )}

        {/* 5. EXCLUDED VALUES */}
        {history.excluded?.length > 0 && (
          <>
            <SourceLabel color="#8a4a06">VALUES NOT USED (NEED VERIFICATION)</SourceLabel>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: textColor }}>
              {history.excluded.map((e, i) => (
                <li key={i}>{fmtDate(e.reportDate)} - {e.parameter} {e.value} {e.unit}: {e.reason}</li>
              ))}
            </ul>
          </>
        )}

        <div style={{ marginTop: 16, padding: 12, borderRadius: 12, fontSize: 12,
                      background: soft, color: mutedColor }}>
          {history.disclaimer}
        </div>
      </div>
    </Card>
  );
}
