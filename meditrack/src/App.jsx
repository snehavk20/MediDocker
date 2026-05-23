import { useState, useEffect, useRef } from "react";
import { getProfile } from "./data/api.js";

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
import OnboardingPage from "./OnBoardingPage.jsx";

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

// Helper
const getToken = () => localStorage.getItem("token");

export default function App() {

  // NOTIFICATIONS
  const [notifications, setNotifications] =
    useState([]);

  const [showNotifications, setShowNotifications] =
    useState(false);

  // APP STATES
  const [activePage, setActivePage] =
    useState("dashboard");

  const [collapsed, setCollapsed] =
    useState(false);

  const [darkMode, setDarkMode] =
    useState(false);

  // GLOBAL PROFILE
  const [userProfile, setUserProfile] =
    useState({});

  // PROFILE LOADING
  const [loadingProfile, setLoadingProfile] =
    useState(true);

  // LOGOUT
  const handleLogout = () => {

    localStorage.removeItem("loggedIn");
    localStorage.removeItem("token");

    window.location.replace(
      "http://127.0.0.1:5500/login/index.html"
    );

  };

  // AUTH GUARD
  const redirected = useRef(false);

  useEffect(() => {

    if (redirected.current) return;

    const loggedIn =
      localStorage.getItem("loggedIn") === "true";

    const token = getToken();

    if (!loggedIn || !token) {

      redirected.current = true;

      window.location.replace(
        "/login/login.html"
      );

    }

  }, []);

  // FETCH PROFILE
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

  const loggedIn =
    localStorage.getItem("loggedIn") === "true";

  const token = getToken();

  if (!loggedIn || !token) return null;

  // WAIT FOR PROFILE
  if (loadingProfile) {
    return null;
  }

  // FIRST-TIME USER CHECK
  const profileExists =
    userProfile &&
    (
      userProfile.name ||
      userProfile.age ||
      userProfile.gender
    );

  // SHOW ONBOARDING ONLY FIRST TIME
  if (!profileExists) {

    return (

      <OnboardingPage
        onComplete={(profile) => {

          setUserProfile(profile);

        }}
      />

    );

  }

  const bg =
    darkMode ? "#0f172a" : palette.bg;

  const textColor =
    darkMode ? "#e2e8f0" : palette.text;

  // GLOBAL PAGE PROPS
  const pageProps = {

    darkMode,
    setDarkMode,

    userProfile,
    setUserProfile,

    notifications,
    setNotifications,

    showNotifications,
    setShowNotifications,

  };

  const PageComponent =
    PAGES[activePage];

  return (

    <div
      style={{
        display: "flex",
        minHeight: "100vh",
        background: bg,
        fontFamily:
          "'Nunito', 'Segoe UI', system-ui, sans-serif",
        color: textColor,
      }}
    >

      {/* SIDEBAR */}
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

      {/* MAIN */}
      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          minWidth: 0,
        }}
      >

        {/* HEADER */}
        <TopHeader
          activePage={activePage}
          darkMode={darkMode}
          userProfile={userProfile}
          notifications={notifications}
          toggleNotifications={() =>
            setShowNotifications(
              !showNotifications
            )
          }
        />

        {/* PAGE */}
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

              <div style={{ fontSize: 48 }}>
                🚧
              </div>

              <div
                style={{
                  color: textColor,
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

      {/* CHATBOT */}
      <ChatbotWidget darkMode={darkMode} />

    </div>

  );

}