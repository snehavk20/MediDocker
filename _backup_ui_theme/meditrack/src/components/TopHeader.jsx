import { pageTitles, palette } from "../data/constants.js";

export default function TopHeader({
  activePage,
  darkMode,
  userProfile = {},
  notifications = [],
  showNotifications = false,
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
        zIndex: 1000,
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
          {pageTitles[activePage] ?? "MediDocker"}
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
            {userProfile.name.split(" ")[0]} 👋
          </div>

        )}

      </div>

      {/* RIGHT */}
      <div
        style={{
          display: "flex",
          gap: 10,
          alignItems: "center",
          position: "relative",
        }}
      >

        {/* NOTIFICATION DROPDOWN */}
        {showNotifications && (

          <div
            style={{
              position: "absolute",
              top: 55,
              right: 0,

              width: 320,

              background:
                darkMode ? "#1e293b" : "#fff",

              borderRadius: 16,

              padding: 16,

              boxShadow:
                "0 8px 32px rgba(0,0,0,0.2)",

              zIndex: 9999,
            }}
          >

            <div
              style={{
                fontWeight: 700,
                marginBottom: 12,
                color: textColor,
              }}
            >
              Notifications
            </div>

            {notifications.length === 0 ? (

              <div
                style={{
                  fontSize: 13,
                  color: muted,
                }}
              >
                No reminders
              </div>

            ) : (

              notifications.map((n) => (

                <div
                  key={n.id}
                  style={{
                    padding: 12,
                    borderRadius: 12,

                    background:
                      darkMode
                        ? "#334155"
                        : "#f8fafc",

                    marginBottom: 10,
                  }}
                >

                  <div
                    style={{
                      fontWeight: 600,
                      marginBottom: 4,
                      color: textColor,
                    }}
                  >
                    📅 {n.label}
                  </div>

                  <div
                    style={{
                      fontSize: 13,
                      color: muted,
                    }}
                  >
                    {n.daysLeft === 0
                      ? "Today"
                      : `In ${n.daysLeft} day(s)`}
                  </div>

                  <div
                    style={{
                      fontSize: 12,
                      marginTop: 4,
                      color: muted,
                    }}
                  >
                    {n.date} {n.month}

                    {n.time &&
                      ` • ${n.time}`}
                  </div>

                </div>

              ))

            )}

          </div>

        )}

        {/* BELL */}
        <div
          onClick={(e) => {
            e.stopPropagation();
            toggleNotifications();
          }}
          style={{
            cursor: "pointer",
            position: "relative",

            width: 48,
            height: 48,

            borderRadius: "50%",

            background:
              darkMode
                ? "#334155"
                : "#f1f5f9",

            display: "flex",
            alignItems: "center",
            justifyContent: "center",

            fontSize: 18,
            userSelect: "none",
          }}
        >

          🔔

          {notifications.length > 0 && (

            <div
              style={{
                position: "absolute",
                top: 6,
                right: 6,

                width: 14,
                height: 14,

                borderRadius: "50%",

                background: "#ef4444",
              }}
            />

          )}

        </div>

        {/* AVATAR */}
        <div
          title={userProfile.name || "Profile"}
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