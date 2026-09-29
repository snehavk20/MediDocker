// ─── Dashboard building blocks ───────────────────────────────────────────────
// Small presentational pieces shared by the dashboard cards. They follow the
// same palette / Card surface as the rest of MediDocker (SharedUI.jsx).

import { palette } from "../data/constants.js";

export function dashTheme(darkMode) {
  return darkMode
    ? {
        text: "#e2e8f0",
        muted: "#94a3b8",
        faint: "#64748b",
        border: "#253650",
        subtle: "#0b1522",
        surface: "#152235",
        chip: "#273449",
        accent: "#6ea0d8",
        accentBg: "rgba(56,189,248,0.12)",
        bar: "#6ea0d8",
        good: "#6cc69a",
        goodBg: "rgba(74,222,128,0.12)",
        warn: "#e0a44a",
        warnBg: "rgba(251,191,36,0.14)",
        bad: "#e0736a",
        badBg: "rgba(248,113,113,0.14)",
        band: "rgba(74,222,128,0.10)",
        grid: "#253650",
      }
    : {
        text: palette.text,
        muted: palette.textMuted,
        faint: "#94a3b8",
        border: palette.border,
        subtle: "#f8fafc",
        surface: "#ffffff",
        chip: "#f1f5f9",
        accent: palette.primaryDark,
        accentBg: "#eaf1fa",
        bar: palette.primaryDark,
        good: "#146c43",
        goodBg: "#e8f4ee",
        warn: "#8a4a06",
        warnBg: "#fbf1e3",
        bad: "#912018",
        badBg: "#fcedeb",
        band: "rgba(16,185,129,0.10)",
        grid: "#eef2f6",
      };
}

// Responsive grid: columns never narrower than `min`, never overflow on phones.
export const autoGrid = (min, gap = 16) => ({
  display: "grid",
  gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${min}px), 1fr))`,
  gap,
});

export function IconBadge({ icon: Icon, color, bg, size = 36 }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: 10,
        background: bg,
        color,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={2} aria-hidden="true" />
    </div>
  );
}

export function SectionHeader({ icon, title, subtitle, action, t }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "flex-start",
        justifyContent: "space-between",
        gap: 12,
        flexWrap: "wrap",
        marginBottom: 20,
      }}
    >
      <div style={{ display: "flex", gap: 12, alignItems: "center", minWidth: 0 }}>
        <IconBadge icon={icon} color={t.accent} bg={t.accentBg} size={40} />
        <div style={{ minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: t.text }}>{title}</h2>
          {subtitle && (
            <div style={{ fontSize: 13, color: t.muted, marginTop: 2 }}>{subtitle}</div>
          )}
        </div>
      </div>
      {action}
    </div>
  );
}

export function LinkButton({ children, onClick, t, icon: Icon }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "8px 12px",
        borderRadius: 8,
        border: `1px solid ${t.border}`,
        background: t.surface,
        color: t.accent,
        fontSize: 13,
        fontWeight: 600,
        cursor: "pointer",
        fontFamily: "inherit",
      }}
    >
      {children}
      {Icon && <Icon size={15} aria-hidden="true" />}
    </button>
  );
}

// Uppercase eyebrow label for sub-sections inside a card
export function SubHeading({ children, t, right }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "baseline",
        flexWrap: "wrap",
        columnGap: 12,
        rowGap: 2,
        marginBottom: 12,
      }}
    >
      <div
        style={{
          fontSize: 12,
          fontWeight: 700,
          letterSpacing: 0.4,
          textTransform: "uppercase",
          color: t.muted,
        }}
      >
        {children}
      </div>
      {right && <div style={{ fontSize: 12, color: t.faint }}>{right}</div>}
    </div>
  );
}

export function Metric({ label, value, sub, t, subTone }) {
  const subColor = subTone === "up" ? t.warn : subTone === "down" ? t.good : t.muted;
  return (
    <div
      style={{
        background: t.subtle,
        border: `1px solid ${t.border}`,
        borderRadius: 12,
        padding: "12px 14px",
        minWidth: 0,
      }}
    >
      <div style={{ fontSize: 12, color: t.muted, fontWeight: 600 }}>{label}</div>
      <div
        style={{
          fontSize: 20,
          fontWeight: 800,
          color: t.text,
          marginTop: 4,
          lineHeight: 1.25,
          overflowWrap: "anywhere",
        }}
      >
        {value}
      </div>
      {sub && <div style={{ fontSize: 12, color: subColor, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

export function StatusPill({ status, t, children }) {
  const tone =
    status === "NORMAL" ? ["good", "goodBg"] : status === "LOW" || status === "HIGH" ? ["warn", "warnBg"] : ["muted", "chip"];
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        padding: "2px 8px",
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 700,
        color: t[tone[0]],
        background: t[tone[1]],
        whiteSpace: "nowrap",
      }}
    >
      {children}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, text, action, t, compact }) {
  return (
    <div
      style={{
        textAlign: "center",
        padding: compact ? "20px 16px" : "36px 20px",
        border: `1px dashed ${t.border}`,
        borderRadius: 12,
        background: t.subtle,
      }}
    >
      {Icon && (
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 10 }}>
          <IconBadge icon={Icon} color={t.muted} bg={t.chip} size={40} />
        </div>
      )}
      <div style={{ fontWeight: 700, color: t.text, fontSize: 14 }}>{title}</div>
      {text && (
        <div style={{ color: t.muted, fontSize: 13, marginTop: 4, maxWidth: 420, marginInline: "auto" }}>
          {text}
        </div>
      )}
      {action && <div style={{ marginTop: 14 }}>{action}</div>}
    </div>
  );
}

export function Skeleton({ height = 16, width = "100%", t, radius = 8 }) {
  return (
    <div
      aria-hidden="true"
      style={{ height, width, borderRadius: radius, background: t.chip }}
    />
  );
}

export function ErrorNote({ message, onRetry, t }) {
  return (
    <div
      role="alert"
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        gap: 12,
        flexWrap: "wrap",
        padding: "10px 14px",
        borderRadius: 10,
        background: t.badBg,
        color: t.bad,
        fontSize: 13,
      }}
    >
      <span>{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          style={{
            border: "none",
            background: "transparent",
            color: t.bad,
            fontWeight: 700,
            cursor: "pointer",
            fontSize: 13,
            fontFamily: "inherit",
          }}
        >
          Try again
        </button>
      )}
    </div>
  );
}
