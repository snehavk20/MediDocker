import { pageTitles, palette } from "../data/constants.js";
import Icon from "./Icon.jsx";

export default function TopHeader({
  activePage,
  darkMode,
  userProfile = {},
  notifications = [],
  showNotifications = false,
  toggleNotifications = () => {},
}) {
  const cardBg = darkMode ? "#152235" : "#ffffff";
  const textColor = darkMode ? "#e6ebf2" : palette.text;
  const border = darkMode ? "#253650" : palette.border;
  const muted = darkMode ? "#9aa8bb" : palette.textMuted;
  const soft = darkMode ? "#1c2c43" : "#f4f6f9";

  const initials = userProfile.name
    ? userProfile.name
        .trim()
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join("")
    : "?";

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const today = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  return (
    <div
      style={{
        padding: "14px 28px",
        background: cardBg,
        borderBottom: `1px solid ${border}`,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        position: "sticky",
        top: 0,
        zIndex: 1000,
        minHeight: 68,
      }}
    >
      {/* LEFT */}
      <div>
        <div style={{ fontWeight: 700, fontSize: 19, color: textColor, letterSpacing: -0.2 }}>
          {pageTitles[activePage] ?? "MediDocker"}
        </div>
        <div style={{ fontSize: 13, color: muted, marginTop: 2 }}>
          {userProfile.name ? `${greeting}, ${userProfile.name.split(" ")[0]} · ` : ""}
          {today}
        </div>
      </div>

      {/* RIGHT */}
      <div style={{ display: "flex", gap: 12, alignItems: "center", position: "relative" }}>
        {/* NOTIFICATION DROPDOWN */}
        {showNotifications && (
          <div
            style={{
              position: "absolute",
              top: 50,
              right: 0,
              width: 320,
              background: cardBg,
              border: `1px solid ${border}`,
              borderRadius: 12,
              padding: 14,
              boxShadow: "0 12px 32px rgba(16,24,40,0.14)",
              zIndex: 9999,
            }}
          >
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 10, color: textColor }}>Notifications</div>

            {notifications.length === 0 ? (
              <div style={{ fontSize: 13, color: muted }}>No upcoming reminders</div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  style={{
                    display: "flex",
                    gap: 10,
                    padding: 10,
                    borderRadius: 8,
                    background: soft,
                    marginBottom: 8,
                  }}
                >
                  <Icon name="CalendarClock" size={18} style={{ color: palette.primary, marginTop: 1 }} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13, color: textColor }}>{n.label}</div>
                    <div style={{ fontSize: 12, color: muted, marginTop: 2 }}>
                      {n.daysLeft === 0 ? "Today" : `In ${n.daysLeft} day(s)`} · {n.date} {n.month}
                      {n.time && ` · ${n.time}`}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* BELL */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleNotifications();
          }}
          title="Notifications"
          style={{
            cursor: "pointer",
            position: "relative",
            width: 40,
            height: 40,
            borderRadius: 10,
            border: `1px solid ${border}`,
            background: cardBg,
            color: muted,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="Bell" size={18} />
          {notifications.length > 0 && (
            <span
              style={{
                position: "absolute",
                top: 8,
                right: 9,
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: palette.red,
                border: `2px solid ${cardBg}`,
              }}
            />
          )}
        </button>

        {/* AVATAR */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            title={userProfile.name || "Profile"}
            style={{
              width: 38,
              height: 38,
              borderRadius: "50%",
              background: palette.primarySoft || "#eaf1fa",
              color: palette.primary,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: 0.5,
              border: `1px solid ${border}`,
            }}
          >
            {initials}
          </div>
          {userProfile.name && (
            <div style={{ lineHeight: 1.2 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: textColor }}>{userProfile.name}</div>
              <div style={{ fontSize: 11, color: muted }}>Patient</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
