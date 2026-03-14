import { pageTitles, palette } from "../data/constants.js";
 
/**
 * TopHeader
 * Props: activePage, darkMode, userProfile
 */
export default function TopHeader({ activePage, darkMode, userProfile = {} }) {
  const cardBg    = darkMode ? "#1e293b" : "#ffffff";
  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const border    = darkMode ? "#334155" : palette.border;
  const muted     = darkMode ? "#94a3b8" : palette.textMuted;
 
  // Generate initials from name e.g. "Sneha Kanhurkar" → "SK"
  const initials = userProfile.name
    ? userProfile.name
        .trim()
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join("")
    : "?";
 
  // Greeting based on time of day
  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? "Good morning" :
    hour < 17 ? "Good afternoon" :
                "Good evening";
 
  return (
    <div style={{
      padding: "16px 28px",
      background: cardBg,
      borderBottom: `1px solid ${border}`,
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      position: "sticky",
      top: 0,
      zIndex: 10,
    }}>
 
      {/* Left — page title + greeting */}
      <div>
        <div style={{ fontWeight: 800, fontSize: 20, color: textColor }}>
          {pageTitles[activePage] ?? "MediDocker"}
        </div>
        {userProfile.name && (
          <div style={{ fontSize: 13, color: muted, marginTop: 2 }}>
            {greeting}, {userProfile.name.split(" ")[0]} 👋
          </div>
        )}
      </div>
 
      {/* Right — bell + avatar */}
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
 
        {/* Bell */}
        <div style={{
          width: 36, height: 36, borderRadius: "50%",
          background: palette.primary + "20",
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 18, cursor: "pointer",
        }}>
          🔔
        </div>
 
        {/* Avatar with initials */}
        <div
          title={userProfile.name || "Profile"}
          style={{
            width: 36, height: 36, borderRadius: "50%",
            background: `linear-gradient(135deg, ${palette.primary}, ${palette.teal})`,
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 13, color: "#fff", fontWeight: 800,
            cursor: "pointer", letterSpacing: "0.5px",
          }}
        >
          {initials}
        </div>
 
      </div>
    </div>
  );
}
