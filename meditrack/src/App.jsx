import Icon from "./components/Icon.jsx";
import { useState, useEffect, useRef } from "react";
import { getProfile, getCalendarEvents } from "./data/api.js";

// Layout
import Sidebar from "./components/Sidebar.jsx";
import TopHeader from "./components/TopHeader.jsx";
import ChatbotWidget from "./components/ChatbotWidget.jsx";

// Pages
import DashboardPage from "./components/DashboardPage.jsx";
import ExpensesPage from "./components/ExpensesPage.jsx";
import PrescriptionsPage from "./components/PrescriptionsPage.jsx";
import ReportsPage from "./components/ReportsPage.jsx";
import DoctorVisitsPage from "./components/DoctorVisitsPage.jsx";
import CalendarPage from "./components/CalendarPage.jsx";
import SettingsPage from "./components/SettingsPage.jsx";

// Onboarding
import OnboardingPage from "./OnboardingPage.jsx";

// Shared
import { Card } from "./components/SharedUI.jsx";
import { palette } from "./data/constants.js";

// Page registry
const PAGES = {
  dashboard: (props) => <DashboardPage {...props} />,
  expenses: (props) => <ExpensesPage {...props} />,
  prescriptions: (props) => <PrescriptionsPage {...props} />,
  reports: (props) => <ReportsPage {...props} />,
  doctors: (props) => <DoctorVisitsPage {...props} />,
  calendar: (props) => <CalendarPage {...props} />,
  settings: (props) => <SettingsPage {...props} />,
};

const getToken = () => localStorage.getItem("token");

export default function App() {
  // ---------------- GLOBAL NOTIFICATIONS ----------------
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);

  // ---------------- UI STATE ----------------
  const [activePage, setActivePage] = useState("dashboard");
  const [collapsed, setCollapsed] = useState(false);
  const [darkMode, setDarkMode] = useState(false);

  // ---------------- USER ----------------
  const [userProfile, setUserProfile] = useState({});
  const [loadingProfile, setLoadingProfile] = useState(true);

  const redirected = useRef(false);

  // ---------------- AUTH ----------------
  useEffect(() => {
    if (redirected.current) return;

    const loggedIn = localStorage.getItem("loggedIn") === "true";
    const token = getToken();

    if (!loggedIn || !token) {
      redirected.current = true;
      window.location.replace("/login/login.html");
    }
  }, []);

  // ---------------- PROFILE ----------------
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const data = await getProfile();
        setUserProfile(data || {});
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingProfile(false);
      }
    };

    fetchProfile();
  }, []);

  // ---------------- NOTIFICATION ENGINE ----------------
  const refreshNotifications = async () => {
    try {
      const today = new Date();

      // This month + next month, so reminders near month-end are not missed
      const next = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      const [thisMonth, nextMonth] = await Promise.all([
        getCalendarEvents(today.getMonth(), today.getFullYear()),
        getCalendarEvents(next.getMonth(), next.getFullYear()).catch(() => []),
      ]);
      const events = Array.isArray(thisMonth)
        ? [...thisMonth, ...(Array.isArray(nextMonth) ? nextMonth : [])]
        : thisMonth;

      if (!Array.isArray(events)) {
        setNotifications([]);
        return;
      }

      const now = new Date();
      now.setHours(0, 0, 0, 0);
      const generated = [];

      events.forEach((event) => {
        if (event.type !== "appointment") return;

        const eventDate = new Date(
          event.year,
          event.month,
          event.date
        );

        const diffDays = Math.round(
          (eventDate.getTime() - now.getTime()) /
            (1000 * 60 * 60 * 24)
        );

        if (diffDays >= 0 && diffDays <= 7) {
          generated.push({
            id: event._id,
            label: event.label,
            date: event.date,
            month: new Date(event.year, event.month).toLocaleString(
              "default",
              { month: "short" }
            ),
            time: event.time,
            daysLeft: diffDays,
          });
        }
      });

      setNotifications(generated);
    } catch (err) {
      console.log(err);
    }
  };

  // run once + on page change
  useEffect(() => {
    refreshNotifications();
  }, [activePage]);

  // ---------------- GUARDS ----------------
  const loggedIn = localStorage.getItem("loggedIn") === "true";
  const token = getToken();

  if (!loggedIn || !token) return null;
  if (loadingProfile) return null;

  const profileExists = userProfile?.bloodGroup;

  if (!profileExists) {
    return (
      <OnboardingPage
        onComplete={(profile) => setUserProfile(profile)}
      />
    );
  }

  const bg = darkMode ? "#0b1522" : palette.bg;
  const textColor = darkMode ? "#e2e8f0" : palette.text;

  const pageProps = {
    darkMode,
    setDarkMode,
    setActivePage,
    userProfile,
    setUserProfile,

    // IMPORTANT: global notifications only
    notifications,
    setNotifications,

    showNotifications,
    setShowNotifications,
  };

  const PageComponent = PAGES[activePage];

  return (
    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        background: bg,
        fontFamily:
          "'Inter', 'Segoe UI', system-ui, sans-serif",
        color: textColor,
      }}
    >
      <Sidebar
        activePage={activePage}
        setActivePage={setActivePage}
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        userProfile={userProfile}
        onLogout={() => {
          localStorage.removeItem("loggedIn");
          localStorage.removeItem("token");
          window.location.replace("/login/login.html");
        }}
      />

      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <TopHeader
          activePage={activePage}
          darkMode={darkMode}
          userProfile={userProfile}
          notifications={notifications}
          showNotifications={showNotifications}
          toggleNotifications={() =>
            setShowNotifications((prev) => !prev)
          }
        />

        <div
          style={{
            flex: 1,
            padding: "24px 28px",
            overflowY: "auto",
          }}
        >
          {PageComponent ? (
            PageComponent(pageProps)
          ) : (
            <Card
              darkMode={darkMode}
              style={{
                textAlign: "center",
                padding: 60,
              }}
            >
              <Icon name="Construction" size={40} style={{ color: palette.textMuted }} />
              <div
                style={{
                  fontSize: 18,
                  fontWeight: 600,
                  marginTop: 12,
                }}
              >
                Coming Soon
              </div>
            </Card>
          )}
        </div>
      </div>

      <ChatbotWidget darkMode={darkMode} />
    </div>
  );
}