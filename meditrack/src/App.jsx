import { useState, useEffect, useRef } from "react";
 
// Layout
import Sidebar       from "./components/Sidebar.jsx";
import TopHeader     from "./components/TopHeader.jsx";
import ChatbotWidget from "./components/ChatbotWidget.jsx";
 
// Pages
import DashboardPage      from "./components/DashboardPage.jsx";
import ExpensesPage       from "./components/ExpensesPage.jsx";
import PrescriptionsPage  from "./components/PrescriptionsPage.jsx";
import ReportsPage        from "./components/ReportsPage.jsx";
import DoctorVisitsPage   from "./components/DoctorVisitsPage.jsx";
import CalendarPage       from "./components/CalendarPage.jsx";
import EmergencyPage      from "./components/EmergencyPage.jsx";
import HealthInsightsPage from "./components/HealthInsightsPage.jsx";
import SettingsPage       from "./components/SettingsPage.jsx";
 
// Shared
import { Card } from "./components/SharedUI.jsx";
import { palette } from "./data/constants.js";
 
// Page registry
const PAGES = {
  dashboard:     (props) => <DashboardPage      {...props} />,
  expenses:      (props) => <ExpensesPage       {...props} />,
  prescriptions: (props) => <PrescriptionsPage  {...props} />,
  reports:       (props) => <ReportsPage        {...props} />,
  doctors:       (props) => <DoctorVisitsPage   {...props} />,
  calendar:      (props) => <CalendarPage       {...props} />,
  emergency:     (props) => <EmergencyPage      {...props} />,
  insights:      (props) => <HealthInsightsPage {...props} />,
  settings:      (props) => <SettingsPage       {...props} />,
};
 
export default function App() {
  const [activePage, setActivePage] = useState("dashboard");
  const [collapsed,  setCollapsed]  = useState(false);
  const [darkMode,   setDarkMode]   = useState(false);
 
  // ── Auth guard ────────────────────────────────────────────────────────────
  // useRef so the redirect only fires once — not on every re-render.
  // Reading localStorage inside useEffect (not at module level) means it runs
  // safely inside React's lifecycle, after hydration, with no HMR race condition.
  const redirected = useRef(false);
 
  useEffect(() => {
    if (redirected.current) return;           // already handled
    const loggedIn = localStorage.getItem("loggedIn") === "true";
    if (!loggedIn) {
      redirected.current = true;
      // Files are in public/login/ so Vite serves them at this path reliably
      window.location.replace("/login/login.html");
    }
  }, []);
  // ─────────────────────────────────────────────────────────────────────────
 
  // While we haven't confirmed login, render nothing (prevents flash)
  const loggedIn = localStorage.getItem("loggedIn") === "true";
  if (!loggedIn) return null;
 
  const bg        = darkMode ? "#0f172a" : palette.bg;
  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const pageProps = { darkMode, setDarkMode };
  const PageComponent = PAGES[activePage];
 
  return (
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        background: bg,
        fontFamily: "'Nunito', 'Segoe UI', system-ui, sans-serif",
        color: textColor,
      }}
    >
      {/* ── Sidebar ───────────────────────────────────────────────── */}
      <Sidebar
        activePage={activePage}
        setActivePage={setActivePage}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
      />
 
      {/* ── Main ──────────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <TopHeader activePage={activePage} darkMode={darkMode} />
 
        <div style={{ flex: 1, padding: "24px 28px", overflowY: "auto" }}>
          {PageComponent ? (
            PageComponent(pageProps)
          ) : (
            <Card darkMode={darkMode} style={{ textAlign: "center", padding: 60 }}>
              <div style={{ fontSize: 48 }}>🚧</div>
              <div style={{ color: textColor, fontSize: 18, fontWeight: 600, marginTop: 12 }}>
                Coming Soon
              </div>
            </Card>
          )}
        </div>
      </div>
 
      {/* ── Chatbot ───────────────────────────────────────────────── */}
      <ChatbotWidget darkMode={darkMode} />
    </div>
  );
}