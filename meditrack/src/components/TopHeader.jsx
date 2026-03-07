import { pageTitles, palette } from "../data/constants.js";

/**
 * TopHeader
 * Props: activePage, darkMode
 */
export default function TopHeader({ activePage, darkMode }) {
  const cardBg   = darkMode ? "#1e293b" : "#ffffff";
  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const border   = darkMode ? "#334155" : palette.border;

  return (
    <div
      style={{
        padding: "16px 28px",
        background: cardBg,
        borderBottom: `1px solid ${border}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        position: "sticky",
        top: 0,
        zIndex: 10,
      }}
    >
      <div style={{ fontWeight: 800, fontSize: 20, color: textColor }}>
        {pageTitles[activePage] ?? "MediTrack"}
      </div>

      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        {/* Bell */}
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: "50%",
            background: palette.primary + "20",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 18,
            cursor: "pointer",
          }}
        >
          🔔
        </div>

        {/* Avatar */}
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: "50%",
            background: palette.primary,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 14,
            color: "#fff",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          AM
        </div>
      </div>
    </div>
  );
}
