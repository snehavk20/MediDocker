// ─── SHARED UI PRIMITIVES ────────────────────────────────────────────────────
// Import and use these in every page component for visual consistency.

/**
 * Card  — standard surface container
 * @param {{ children, style, darkMode }} props
 */
export function Card({ children, style = {}, darkMode = false }) {
  const cardBg    = darkMode ? "#152235" : "#ffffff";
  const border    = darkMode ? "#253650" : "#e2e8f0";

  return (
    <div
      style={{
        background: cardBg,
        borderRadius: 12,
        padding: 24,
        boxShadow: "0 1px 2px rgba(16,24,40,0.05)",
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
export function Tag({ children, color = "#1f5fad" }) {
  return (
    <span
      style={{
        background: color + "20",
        color,
        borderRadius: 12,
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
    low:    "#b42318",
    high:   "#b25e09",
    normal: "#18794e",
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
export function SectionTitle({ children, color = "#152235" }) {
  return (
    <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color }}>
      {children}
    </div>
  );
}
