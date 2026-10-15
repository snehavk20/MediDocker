import { pageTitles, palette } from "../data/constants.js";
import Icon from "./Icon.jsx";

export default function TopHeader({
  activePage,
  darkMode,
  userProfile = {},
  notifications = [],
  showNotifications = false,
  toggleNotifications = () => {},
  onOpenNotification = () => {},
}) {
  const cardBg = darkMode ? "#152235" : "#ffffff";
  const textColor = darkMode ? "#e6ebf2" : palette.text;
  const border = darkMode ? "#253650" : palette.border;
  const muted = darkMode ? "#9aa8bb" : palette.textMuted;
  const soft = darkMode ? "#1c2c43" : "#f4f6f9";

  const count = notifications.filter((n) => !n.overdue).length;
  const overdueCount = notifications.length - count;
  const hasToday = notifications.some((n) => n.daysLeft === 0);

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
            <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 10, color: textColor, display: "flex", justifyContent: "space-between" }}>
              <span>Notifications</span>
              {count > 0 && <span style={{ fontSize: 12, color: palette.red }}>{count} upcoming</span>}
              {count === 0 && overdueCount > 0 && <span style={{ fontSize: 12, color: palette.amber }}>{overdueCount} to update</span>}
            </div>

            {notifications.length === 0 ? (
              <div style={{ fontSize: 13, color: muted }}>No appointments in the next 7 days</div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  role="button"
                  tabIndex={0}
                  onClick={onOpenNotification}
                  onKeyDown={(e) => e.key === "Enter" && onOpenNotification()}
                  title="Open Visits & Appointments"
                  style={{
                    cursor: "pointer",
                    display: "flex",
                    gap: 10,
                    padding: 10,
                    borderRadius: 8,
                    background: n.daysLeft === 0 ? (darkMode ? "#3a1714" : palette.redSoft) : soft,
                    borderLeft: `3px solid ${n.daysLeft === 0 ? palette.red : n.daysLeft <= 2 ? palette.amber : palette.primary}`,
                    marginBottom: 8,
                  }}
                >
                  <Icon name={n.overdue ? "CalendarX" : n.icon || "CalendarClock"} size={18} style={{ color: n.daysLeft === 0 ? palette.red : n.overdue ? palette.amber : n.color || palette.primary, marginTop: 1 }} />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13, color: textColor }}>{n.label}</div>
                    <div style={{ fontSize: 12, color: muted, marginTop: 2 }}>
                      <b style={{ color: n.daysLeft === 0 ? palette.red : n.daysLeft === 1 || n.overdue ? palette.amber : muted }}>
                        {n.overdue ? "Did you go? Mark done" : n.daysLeft === 0 ? "Today" : n.daysLeft === 1 ? "Tomorrow" : `In ${n.daysLeft} days`}
                      </b>{" "}
                      · {n.date} {n.month}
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
          title={count ? `${count} upcoming reminder${count > 1 ? "s" : ""}` : "Notifications"}
          style={{
            cursor: "pointer",
            position: "relative",
            width: 42,
            height: 42,
            borderRadius: 10,
            border: `1px solid ${count ? palette.red + "66" : border}`,
            background: count ? (darkMode ? "#3a1714" : palette.redSoft) : cardBg,
            color: count ? palette.red : muted,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <span style={{ display: "flex", animation: count ? "bellRing 1.2s ease-in-out 0.4s 2" : "none" }}>
            <Icon name={count ? "BellRing" : "Bell"} size={20} />
          </span>
          {count > 0 && (
            <>
              {/* pulsing halo so it gets noticed */}
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  top: -9,
                  right: -11,
                  width: 20,
                  height: 20,
                  borderRadius: "50%",
                  background: palette.red,
                  animation: "badgePulse 1.8s ease-out infinite",
                }}
              />
              <span
                style={{
                  position: "absolute",
                  top: -9,
                  right: -11,
                  minWidth: 20,
                  height: 20,
                  padding: "0 5px",
                  borderRadius: 999,
                  background: palette.red,
                  color: "#fff",
                  fontSize: 11,
                  fontWeight: 800,
                  lineHeight: "20px",
                  textAlign: "center",
                  border: `2px solid ${cardBg}`,
                  boxSizing: "content-box",
                }}
              >
                {count > 9 ? "9+" : count}
              </span>
            </>
          )}
        </button>

        <style>{`
          @keyframes badgePulse { 0% { transform: scale(1); opacity: .55 } 100% { transform: scale(2.2); opacity: 0 } }
          @keyframes bellRing { 0%,100% { transform: rotate(0) } 15% { transform: rotate(16deg) } 30% { transform: rotate(-14deg) } 45% { transform: rotate(10deg) } 60% { transform: rotate(-6deg) } 75% { transform: rotate(3deg) } }
        `}</style>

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
