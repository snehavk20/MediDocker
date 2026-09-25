// ─── SECTION A: CURRENT CBC REPORT ───────────────────────────────────────────
// "What does THIS report show?"  Only the current report - no disease/pattern
// logic. Data: analysis.prediction.currentReport (prescription-service
// app/blood/current_report.py).

import { useState } from "react";
import { palette } from "../data/constants.js";

const STATUS_STYLE = {
  LOW: { label: "Low", color: "#dc2626", bg: "#fef2f2", bgDark: "#3f1d1d" },
  HIGH: { label: "High", color: "#d97706", bg: "#fff7ed", bgDark: "#422006" },
  UNCERTAIN: { label: "Depends on sex", color: "#7c3aed", bg: "#f5f3ff", bgDark: "#2e1065" },
};
const DEVIATION = { mild: "Slight", moderate: "Moderate", marked: "Marked" };

function AttentionItem({ item, darkMode, textColor, mutedColor, border }) {
  const [open, setOpen] = useState(false);
  const st = STATUS_STYLE[item.status] || STATUS_STYLE.HIGH;
  return (
    <div
      style={{
        border: `1px solid ${border}`,
        borderLeft: `4px solid ${st.color}`,
        borderRadius: 12,
        padding: 14,
        background: darkMode ? "#0f172a" : "#fff",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontWeight: 700, color: textColor, fontSize: 15 }}>{item.name}</div>
          <div style={{ fontSize: 22, fontWeight: 800, color: textColor, marginTop: 2 }}>
            {item.value} <span style={{ fontSize: 13, fontWeight: 500, color: mutedColor }}>{item.unit}</span>{" "}
            <span style={{ color: st.color }}>{item.arrow}</span>
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <span
            style={{
              background: darkMode ? st.bgDark : st.bg,
              color: st.color,
              borderRadius: 999,
              padding: "4px 10px",
              fontSize: 12,
              fontWeight: 700,
            }}
          >
            {st.label}
            {item.deviation ? ` · ${DEVIATION[item.deviation]}` : ""}
          </span>
          <div style={{ fontSize: 12, color: mutedColor, marginTop: 6 }}>
            {item.referenceFromReport ? "Lab range" : "General range"}: {item.referenceText}
          </div>
        </div>
      </div>
      <button
        onClick={() => setOpen((v) => !v)}
        style={{ marginTop: 8, background: "none", border: "none", padding: 0, cursor: "pointer",
                 color: palette.primaryDark, fontWeight: 600, fontSize: 13 }}
      >
        {open ? "Hide ▲" : "What this means ▼"}
      </button>
      {open && (
        <div style={{ marginTop: 6, fontSize: 14, color: textColor, lineHeight: 1.55 }}>
          {item.meaning}
          {item.referenceNote && (
            <div style={{ fontSize: 12, color: mutedColor, marginTop: 6 }}>ℹ️ {item.referenceNote}</div>
          )}
        </div>
      )}
    </div>
  );
}

export default function CurrentReportSummary({ currentReport, reportDate, darkMode, onEditValues }) {
  if (!currentReport) return null;
  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border = darkMode ? "#334155" : palette.border;
  const soft = darkMode ? "#1e293b" : "#f8fafc";
  const { attention = [], importantNormal = [], needsVerification = [], alerts = [] } = currentReport;

  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 0.6, color: palette.primaryDark }}>
        CURRENT REPORT{reportDate ? ` · ${new Date(reportDate).toLocaleDateString()}` : ""}
      </div>
      <h3 style={{ color: textColor, margin: "4px 0 6px" }}>{currentReport.title}</h3>
      <p style={{ color: textColor, margin: 0, fontSize: 15 }}>{currentReport.headline}</p>
      {currentReport.details?.map((d, i) => (
        <p key={i} style={{ color: mutedColor, margin: "2px 0 0", fontSize: 14 }}>{d}</p>
      ))}

      {alerts.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
          {alerts.map((a, i) => (
            <div key={i} style={{
              padding: 12, borderRadius: 10, fontWeight: 600, fontSize: 14,
              background: a.level === "critical" ? (darkMode ? "#450a0a" : "#fee2e2") : (darkMode ? "#422006" : "#fff7ed"),
              color: a.level === "critical" ? (darkMode ? "#fecaca" : "#b91c1c") : (darkMode ? "#fed7aa" : "#c2410c"),
            }}>
              {a.level === "critical" ? "🚨" : "⚠️"} {a.message}
            </div>
          ))}
        </div>
      )}

      {attention.length > 0 && (
        <>
          <div style={{ fontSize: 13, fontWeight: 700, color: mutedColor, margin: "18px 0 8px", letterSpacing: 0.5 }}>
            RESULTS NEEDING ATTENTION
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: 12 }}>
            {attention.map((a) => (
              <AttentionItem key={a.key} item={a} darkMode={darkMode} textColor={textColor}
                             mutedColor={mutedColor} border={border} />
            ))}
          </div>
        </>
      )}

      {needsVerification.length > 0 && (
        <div style={{ marginTop: 14, padding: 12, borderRadius: 12, fontSize: 13,
                      background: darkMode ? "#422006" : "#fffbeb", color: darkMode ? "#fde68a" : "#92400e" }}>
          <b>⚠️ Needs verification:</b>{" "}
          {needsVerification.map((v) => `${v.name} (read as ${v.rawValue}${v.suggestedValue != null ? `, maybe ${v.suggestedValue}` : ""})`).join(", ")}.
          These values may have been read wrongly from the image and are not used until you check them.{" "}
          {onEditValues && (
            <button onClick={onEditValues} style={{ border: "none", background: "none", color: "#2563eb",
                                                     cursor: "pointer", fontWeight: 700, padding: 0 }}>
              Edit values
            </button>
          )}
        </div>
      )}

      {importantNormal.length > 0 && (
        <>
          <div style={{ fontSize: 13, fontWeight: 700, color: mutedColor, margin: "18px 0 8px", letterSpacing: 0.5 }}>
            IMPORTANT RESULTS WITHIN RANGE
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {importantNormal.map((n) => (
              <span key={n.key} style={{ background: soft, border: `1px solid ${border}`, borderRadius: 999,
                                         padding: "6px 12px", fontSize: 13, color: textColor }}>
                {n.name} — <b>{n.value}</b> {n.unit} <span style={{ color: "#16a34a" }}>✓</span>
              </span>
            ))}
          </div>
        </>
      )}

      {currentReport.usesFallbackRanges && (
        <p style={{ fontSize: 12, color: mutedColor, marginTop: 12 }}>
          ℹ️ Some results use a general reference range because a laboratory-specific range was not
          available on the report.
        </p>
      )}
      <p style={{ fontSize: 12, color: mutedColor, marginTop: 6 }}>{currentReport.note}</p>
    </div>
  );
}
