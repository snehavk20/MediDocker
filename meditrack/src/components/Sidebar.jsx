import { palette, navItems } from "../data/constants.js";

/**
 * Sidebar
 * Props:
 *  activePage       – string  (current page id)
 *  setActivePage    – fn
 *  collapsed        – bool
 *  setCollapsed     – fn
 *  darkMode         – bool
 *  setDarkMode      – fn
 *  onLogout         – fn
 */
export default function Sidebar({
  activePage,
  setActivePage,
  collapsed,
  setCollapsed,
  darkMode,
  setDarkMode,
  onLogout,
}) {
  return (
    <div
      style={{
        width: collapsed ? 64 : 220,
        minHeight: "100vh",
        background: palette.sidebar,
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        transition: "width 0.3s",
        position: "sticky",
        top: 0,
        height: "100vh",
        overflowY: "auto",
        overflowX: "hidden",
      }}
    >
      {/* Logo */}
      <div
        style={{
          padding: "20px 16px",
          display: "flex",
          alignItems: "center",
          gap: 10,
          borderBottom: "1px solid #1e293b",
        }}
      >
        <span style={{ fontSize: 24, flexShrink: 0 }}>🏥</span>
        {!collapsed && (
          <span
            style={{
              color: "#fff",
              fontWeight: 800,
              fontSize: 20,
              whiteSpace: "nowrap",
            }}
          >
            MediDocker
          </span>
        )}
        <button
          onClick={() => setCollapsed((p) => !p)}
          style={{
            marginLeft: "auto",
            background: "none",
            border: "none",
            color: "#94a3b8",
            cursor: "pointer",
            fontSize: 16,
            flexShrink: 0,
          }}
        >
          {collapsed ? "→" : "←"}
        </button>
      </div>

      {/* Nav Items */}
      <nav style={{ flex: 1, paddingTop: 8 }}>
        {navItems.map((item) => {
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActivePage(item.id)}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                width: "100%",
                padding: "11px 16px",
                background: isActive ? palette.primary + "25" : "none",
                border: "none",
                borderLeft: isActive
                  ? `3px solid ${palette.primary}`
                  : "3px solid transparent",
                color: isActive ? palette.primary : "#94a3b8",
                cursor: "pointer",
                fontSize: 14,
                fontWeight: isActive ? 700 : 500,
                transition: "all 0.2s",
                textAlign: "left",
                whiteSpace: "nowrap",
              }}
            >
              <span style={{ fontSize: 18, flexShrink: 0 }}>{item.icon}</span>
              {!collapsed && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Dark Mode Toggle */}
      <div style={{ padding: 16, borderTop: "1px solid #1e293b" }}>
        <button
          onClick={() => setDarkMode((p) => !p)}
          style={{
            width: "100%",
            padding: "8px 12px",
            background: "#1e293b",
            border: "none",
            borderRadius: 8,
            color: "#94a3b8",
            cursor: "pointer",
            fontSize: 13,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
        >
          <span>{darkMode ? "☀️" : "🌙"}</span>
          {!collapsed && <span>{darkMode ? "Light Mode" : "Dark Mode"}</span>}
        </button>

        {/* Logout Button */}
        <button
          onClick={onLogout}
          title="Log Out"
          style={{
            width: "100%",
            marginTop: 8,
            padding: "8px 12px",
            background: "#1e293b",
            border: "none",
            borderRadius: 8,
            color: "#ef4444",
            cursor: "pointer",
            fontSize: 13,
            display: "flex",
            alignItems: "center",
            gap: 8,
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "#450a0a")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "#1e293b")}
        >
          <span>🚪</span>
          {!collapsed && <span>Log Out</span>}
        </button>
      </div>
    </div>
  );
}