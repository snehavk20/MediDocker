import Icon from "./components/Icon.jsx";
import { useState, useEffect, useRef } from "react";
import { getProfile, getVisits } from "./data/api.js";
import { buildReminders, toISODate } from "./data/visits.js";

// Layout
import Sidebar from "./components/Sidebar.jsx";
import TopHeader from "./components/TopHeader.jsx";
import ChatbotWidget from "./components/ChatbotWidget.jsx";
import ReminderPopup from "./components/ReminderPopup.jsx";

// Pages
import DashboardPage from "./components/DashboardPage.jsx";
import ExpensesPage from "./components/ExpensesPage.jsx";
import PrescriptionsPage from "./components/PrescriptionsPage.jsx";
import ReportsPage from "./components/ReportsPage.jsx";
import VisitsAppointmentsPage from "./components/VisitsAppointmentsPage.jsx";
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
  visits: (props) => <VisitsAppointmentsPage {...props} />,
  settings: (props) => <SettingsPage {...props} />,
};

const getToken = () => localStorage.getItem("token");

// Old page ids (Doctor Visits, Calendar) now open Visits & Appointments
const PAGE_ALIASES = { doctors: "visits", calendar: "visits" };

// "already alerted today" marks, so a reminder pops up once per day
const alertKey = (n) => `medidocker:alert:${n.id}:${n.iso}:${toISODate()}`;
const seen = (n) => {
  try { return localStorage.getItem(alertKey(n)) === "1"; } catch { return false; }
};
const markSeen = (n) => {
  try { localStorage.setItem(alertKey(n), "1"); } catch { /* storage blocked */ }
};

export default function App() {
  // ---------------- GLOBAL NOTIFICATIONS ----------------
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);

  // ---------------- UI STATE ----------------
  const [activePage, setActivePageRaw] = useState("dashboard");
  const setActivePage = (id) => setActivePageRaw(PAGE_ALIASES[id] || id);
  const [popupAlerts, setPopupAlerts] = useState([]);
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
  // Reads Visits & Appointments and builds:
  //   bell   -> upcoming in the next 7 days + overdue ones to update
  //   alerts -> reminder due today: popup on any page + browser notification
  const refreshNotifications = async () => {
    try {
      const visits = await getVisits();
      if (!Array.isArray(visits)) {
        setNotifications([]);
        return;
      }

      const { bell, alerts } = buildReminders(visits);
      setNotifications(bell);

      const fresh = alerts.filter((n) => !seen(n));
      if (!fresh.length) return;

      setPopupAlerts((prev) => {
        const ids = new Set(prev.map((n) => n.id));
        return [...prev, ...fresh.filter((n) => !ids.has(n.id))];
      });

      if ("Notification" in window && Notification.permission === "granted") {
        fresh.forEach((n) => {
          try {
            const when = n.daysLeft === 0 ? "Today" : n.daysLeft === 1 ? "Tomorrow" : `In ${n.daysLeft} days`;
            const note = new Notification(`${when}: ${n.label}`, {
              body: [`${n.date} ${n.month}`, n.time, n.place].filter(Boolean).join(" · "),
              tag: `medidocker-${n.id}`,
            });
            note.onclick = () => {
              window.focus();
              setActivePage("visits");
            };
          } catch {
            /* some browsers only allow notifications from a service worker */
          }
        });
      }
      fresh.forEach(markSeen);
    } catch (err) {
      console.log(err);
    }
  };

  // run once + on page change
  useEffect(() => {
    refreshNotifications();
  }, [activePage]);

  // keep checking while the app is open (a reminder can become due at midnight)
  useEffect(() => {
    const id = setInterval(refreshNotifications, 10 * 60 * 1000);
    const onFocus = () => refreshNotifications();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, []);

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
    refreshNotifications,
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
          onOpenNotification={() => {
            setShowNotifications(false);
            setActivePage("visits");
          }}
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

      <ReminderPopup
        items={popupAlerts}
        darkMode={darkMode}
        onDismiss={() => setPopupAlerts([])}
        onOpen={() => {
          setPopupAlerts([]);
          setActivePage("visits");
        }}
      />

      <ChatbotWidget darkMode={darkMode} onVisitsChanged={refreshNotifications} />
    </div>
  );
}