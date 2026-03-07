// ─── SHARED UI PRIMITIVES ────────────────────────────────────────────────────
// Import and use these in every page component for visual consistency.

/**
 * Card  — standard surface container
 * @param {{ children, style, darkMode }} props
 */
export function Card({ children, style = {}, darkMode = false }) {
  const cardBg    = darkMode ? "#1e293b" : "#ffffff";
  const border    = darkMode ? "#334155" : "#e2e8f0";

  return (
    <div
      style={{
        background: cardBg,
        borderRadius: 16,
        padding: 24,
        boxShadow: "0 1px 3px rgba(0,0,0,0.07), 0 4px 16px rgba(0,0,0,0.05)",
        border: `1px solid ${border}`,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

/**
 * Tag  — colored pill badge
 * @param {{ children, color }} props
 */
export function Tag({ children, color = "#0ea5e9" }) {
  return (
    <span
      style={{
        background: color + "20",
        color,
        borderRadius: 20,
        padding: "2px 10px",
        fontSize: 11,
        fontWeight: 600,
        display: "inline-block",
      }}
    >
      {children}
    </span>
  );
}

/**
 * StatusDot  — coloured dot for low / high / normal
 * @param {{ status: "low"|"high"|"normal" }} props
 */
export function StatusDot({ status }) {
  const colors = {
    low:    "#ef4444",
    high:   "#f59e0b",
    normal: "#10b981",
  };
  return (
    <span
      style={{
        width: 8,
        height: 8,
        borderRadius: "50%",
        background: colors[status] ?? "#94a3b8",
        display: "inline-block",
        marginRight: 6,
      }}
    />
  );
}

/**
 * SectionTitle  — bold page-section heading
 */
export function SectionTitle({ children, color = "#1e293b" }) {
  return (
    <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color }}>
      {children}
    </div>
  );
}
