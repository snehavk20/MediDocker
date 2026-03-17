import { useState, useEffect, useRef } from "react";

// Layout
import Sidebar        from "./components/Sidebar.jsx";
import TopHeader      from "./components/TopHeader.jsx";
import ChatbotWidget  from "./components/ChatbotWidget.jsx";

// Pages
import DashboardPage      from "./components/DashboardPage.jsx";
import ExpensesPage       from "./components/ExpensesPage.jsx";
import PrescriptionsPage  from "./components/PrescriptionsPage.jsx";
import ReportsPage        from "./components/ReportsPage.jsx";
import DoctorVisitsPage   from "./components/DoctorVisitsPage.jsx";
import CalendarPage       from "./components/CalendarPage.jsx";
import SettingsPage       from "./components/SettingsPage.jsx";

// Onboarding
import OnboardingPage from "./OnBoardingPage.jsx";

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
  settings:      (props) => <SettingsPage       {...props} />,
};

// ── Helper: get token-scoped localStorage keys ──────────────────────────────
const getToken = () => localStorage.getItem("token");
const profileKey  = () => `userProfile_${getToken()}`;
const completeKey = () => `profileComplete_${getToken()}`;

export default function App() {
  const [activePage, setActivePage] = useState("dashboard");
  const [collapsed,  setCollapsed]  = useState(false);
  const [darkMode,   setDarkMode]   = useState(false);

  // ── Read profile state scoped to THIS user's token ──────────────────────
  const [profileComplete, setProfileComplete] = useState(
    localStorage.getItem(completeKey()) === "true"
  );
  const [userProfile, setUserProfile] = useState(() => {
    try { return JSON.parse(localStorage.getItem(profileKey())) || {}; }
    catch { return {}; }
  });

  // ── Logout handler ───────────────────────────────────────────────────────
  const handleLogout = () => {
    localStorage.removeItem("loggedIn");
    localStorage.removeItem("token");
    window.location.replace("http://127.0.0.1:5500/login/index.html");
  };

  // ── Auth guard ───────────────────────────────────────────────────────────
  const redirected = useRef(false);
  useEffect(() => {
    if (redirected.current) return;
    const loggedIn = localStorage.getItem("loggedIn") === "true";
    const token    = getToken();
    if (!loggedIn || !token) {
      redirected.current = true;
      window.location.replace("/login/login.html");
    }
  }, []);

  const loggedIn = localStorage.getItem("loggedIn") === "true";
  const token    = getToken();
  if (!loggedIn || !token) return null;
  // ─────────────────────────────────────────────────────────────────────────

  // ── Onboarding gate ──────────────────────────────────────────────────────
  // New user (no profile for their token) → show form
  // Existing user (profile exists for their token) → go straight to dashboard
  if (!profileComplete) {
    return (
      <OnboardingPage
        onComplete={(profile) => {
          // Save scoped to this user's token
          localStorage.setItem(profileKey(),  JSON.stringify(profile));
          localStorage.setItem(completeKey(), "true");
          setUserProfile(profile);
          setProfileComplete(true);
        }}
      />
    );
  }
  // ─────────────────────────────────────────────────────────────────────────

  const bg        = darkMode ? "#0f172a" : palette.bg;
  const textColor = darkMode ? "#e2e8f0" : palette.text;

  const pageProps     = { darkMode, setDarkMode, userProfile };
  const PageComponent = PAGES[activePage];

  return (
    <div style={{
      display: "flex",
      minHeight: "100vh",
      background: bg,
      fontFamily: "'Nunito', 'Segoe UI', system-ui, sans-serif",
      color: textColor,
    }}>
      {/* ── Sidebar ───────────────────────────────────────────────── */}
      <Sidebar
        activePage={activePage}
        setActivePage={setActivePage}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        userProfile={userProfile}
        onLogout={handleLogout}
      />

      {/* ── Main ──────────────────────────────────────────────────── */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <TopHeader
          activePage={activePage}
          darkMode={darkMode}
          userProfile={userProfile}
        />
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