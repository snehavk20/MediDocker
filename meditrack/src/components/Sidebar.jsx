import { palette, navItems } from "../data/constants.js";
import Icon from "./Icon.jsx";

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
  const muted = "#9aa8bb";
  const line = "rgba(255,255,255,0.08)";

  const footerBtn = {
    width: "100%",
    padding: "9px 12px",
    background: "transparent",
    border: `1px solid ${line}`,
    borderRadius: 8,
    color: muted,
    cursor: "pointer",
    fontSize: 13,
    fontWeight: 500,
    display: "flex",
    alignItems: "center",
    justifyContent: collapsed ? "center" : "flex-start",
    gap: 10,
  };

  return (
    <div
      style={{
        width: collapsed ? 68 : 232,
        minHeight: "100vh",
        background: palette.sidebar,
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        transition: "width 0.25s ease",
        position: "sticky",
        top: 0,
        height: "100vh",
        overflowY: "auto",
        overflowX: "hidden",
        borderRight: `1px solid ${line}`,
      }}
    >
      {/* Brand */}
      <div
        style={{
          padding: "18px 16px",
          display: "flex",
          alignItems: "center",
          gap: 10,
          borderBottom: `1px solid ${line}`,
          minHeight: 68,
        }}
      >
        <div
          style={{
            width: 34,
            height: 34,
            borderRadius: 8,
            background: palette.primary,
            color: "#fff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <Icon name="HeartPulse" size={19} strokeWidth={2.2} />
        </div>
        {!collapsed && (
          <div style={{ lineHeight: 1.15, whiteSpace: "nowrap" }}>
            <div style={{ color: "#fff", fontWeight: 700, fontSize: 16, letterSpacing: 0.2 }}>MediDocker</div>
            <div style={{ color: muted, fontSize: 11 }}>Personal health records</div>
          </div>
        )}
        {!collapsed && (
          <button
            onClick={() => setCollapsed(true)}
            title="Collapse menu"
            style={{ marginLeft: "auto", background: "none", border: "none", color: muted, cursor: "pointer", padding: 4, display: "flex" }}
          >
            <Icon name="PanelLeftClose" size={18} />
          </button>
        )}
      </div>
      {collapsed && (
        <button
          onClick={() => setCollapsed(false)}
          title="Expand menu"
          style={{ background: "none", border: "none", color: muted, cursor: "pointer", padding: "10px 0", display: "flex", justifyContent: "center" }}
        >
          <Icon name="PanelLeftOpen" size={18} />
        </button>
      )}

      {/* Navigation */}
      <nav style={{ flex: 1, padding: "12px 10px", display: "grid", gap: 2, alignContent: "start" }}>
        {!collapsed && (
          <div style={{ color: "#6b7a8f", fontSize: 11, fontWeight: 600, letterSpacing: 0.8, padding: "4px 10px 8px" }}>
            MENU
          </div>
        )}
        {navItems.map((item) => {
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActivePage(item.id)}
              title={collapsed ? item.label : undefined}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: collapsed ? "center" : "flex-start",
                gap: 12,
                width: "100%",
                padding: "10px 12px",
                borderRadius: 8,
                background: isActive ? "rgba(255,255,255,0.09)" : "transparent",
                border: "none",
                boxShadow: isActive ? `inset 3px 0 0 ${palette.primary}` : "none",
                color: isActive ? "#fff" : muted,
                cursor: "pointer",
                fontSize: 14,
                fontWeight: isActive ? 600 : 500,
                transition: "background 0.15s, color 0.15s",
                textAlign: "left",
                whiteSpace: "nowrap",
              }}
              onMouseEnter={(e) => { if (!isActive) e.currentTarget.style.background = "rgba(255,255,255,0.05)"; }}
              onMouseLeave={(e) => { if (!isActive) e.currentTarget.style.background = "transparent"; }}
            >
              <Icon name={item.icon} size={18} />
              {!collapsed && <span>{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Footer: theme + logout */}
      <div style={{ padding: 12, borderTop: `1px solid ${line}`, display: "grid", gap: 8 }}>
        <button onClick={() => setDarkMode((p) => !p)} style={footerBtn} title="Toggle theme">
          <Icon name={darkMode ? "Sun" : "Moon"} size={16} />
          {!collapsed && <span>{darkMode ? "Light mode" : "Dark mode"}</span>}
        </button>

        <button
          onClick={onLogout}
          title="Log out"
          style={{ ...footerBtn, color: "#f3a59d" }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(180,35,24,0.18)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
        >
          <Icon name="LogOut" size={16} />
          {!collapsed && <span>Log out</span>}
        </button>
      </div>
    </div>
  );
}
