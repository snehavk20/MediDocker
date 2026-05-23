import { pageTitles, palette } from "../data/constants.js";

/**
 * TopHeader
 * Props:
 * activePage
 * darkMode
 * userProfile
 * notifications
 * toggleNotifications
 */

export default function TopHeader({
  activePage,
  darkMode,
  userProfile = {},
  notifications = [],
  toggleNotifications = () => {},
}) {

  const cardBg =
    darkMode ? "#1e293b" : "#ffffff";

  const textColor =
    darkMode ? "#e2e8f0" : palette.text;

  const border =
    darkMode ? "#334155" : palette.border;

  const muted =
    darkMode ? "#94a3b8" : palette.textMuted;

  // USER INITIALS
  const initials = userProfile.name
    ? userProfile.name
        .trim()
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join("")
    : "?";

  // GREETING
  const hour = new Date().getHours();

  const greeting =
    hour < 12
      ? "Good morning"
      : hour < 17
        ? "Good afternoon"
        : "Good evening";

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

      {/* LEFT */}
      <div>

        <div
          style={{
            fontWeight: 800,
            fontSize: 20,
            color: textColor,
          }}
        >
          {pageTitles[activePage] ??
            "MediDocker"}
        </div>

        {userProfile.name && (

          <div
            style={{
              fontSize: 13,
              color: muted,
              marginTop: 2,
            }}
          >
            {greeting},{" "}
            {userProfile.name.split(" ")[0]}
            {" "}👋
          </div>

        )}

      </div>

      {/* RIGHT */}
      <div
        style={{
          display: "flex",
          gap: 10,
          alignItems: "center",
        }}
      >

        {/* BELL */}
        <div
          onClick={toggleNotifications}
          style={{
            cursor: "pointer",
            position: "relative",

            width: 38,
            height: 38,

            borderRadius: "50%",

            background: darkMode
              ? "#334155"
              : "#f1f5f9",

            display: "flex",
            alignItems: "center",
            justifyContent: "center",

            fontSize: 18,
          }}
        >

          🔔

          {notifications.length > 0 && (

            <div
              style={{
                position: "absolute",
                top: 8,
                right: 8,

                width: 10,
                height: 10,

                borderRadius: "50%",

                background: "#ef4444",
              }}
            />

          )}

        </div>

        {/* AVATAR */}
        <div
          title={
            userProfile.name || "Profile"
          }
          style={{
            width: 36,
            height: 36,

            borderRadius: "50%",

            background:
              `linear-gradient(
                135deg,
                ${palette.primary},
                ${palette.teal}
              )`,

            display: "flex",
            alignItems: "center",
            justifyContent: "center",

            fontSize: 13,
            color: "#fff",
            fontWeight: 800,

            cursor: "pointer",

            letterSpacing: "0.5px",
          }}
        >
          {initials}
        </div>

      </div>

    </div>

  );
}