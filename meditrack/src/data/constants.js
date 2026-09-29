// ─── THEME / PALETTE ────────────────────────────────────────────────────────
// Professional "clinical" theme. Every page reads its colours from here.
export const palette = {
  bg:            "#f4f6f9",   // app background
  sidebar:       "#0e1b2c",   // deep navy
  sidebarAccent: "#172a40",
  card:          "#ffffff",
  primary:       "#1f5fad",   // clinical blue
  primaryDark:   "#174a87",
  primarySoft:   "#eaf1fa",
  teal:          "#0e7c86",   // muted teal accent
  green:         "#18794e",   // success
  greenSoft:     "#e8f4ee",
  amber:         "#b25e09",   // warning
  amberSoft:     "#fbf1e3",
  red:           "#b42318",   // danger
  redSoft:       "#fcedeb",
  purple:        "#475c8a",   // muted indigo (replaces bright purple)
  text:          "#101828",
  textMuted:     "#5b6474",
  border:        "#e3e7ed",
};

// ─── NAVIGATION ──────────────────────────────────────────────────────────────
export const navItems = [
  { id: "dashboard",     icon: "LayoutDashboard", label: "Dashboard"          },
  { id: "expenses",      icon: "Wallet", label: "Expenses"            },
  { id: "prescriptions", icon: "Pill", label: "Prescriptions"       },
  { id: "reports",       icon: "FileText", label: "Reports"             },
  { id: "doctors",       icon: "Stethoscope", label: "Doctor Visits"       },
  { id: "calendar",      icon: "CalendarDays", label: "Calendar"            },
  { id: "settings",      icon: "Settings", label: "Settings"            },
];

export const pageTitles = {
  dashboard:     "Dashboard",
  expenses:      "Expense Tracking",
  prescriptions: "Prescription Manager",
  reports:       "Medical Reports",
  doctors:       "Doctor Visits",
  calendar:      "Calendar & Reminders",
  settings:      "Settings",
};

// ─── CURRENT DATE HELPERS ─────────────────────────────────────────────────────
const now = new Date();

export const currentYear       = now.getFullYear();
export const currentMonth      = now.getMonth();                                          // 0-indexed
export const currentMonthName  = now.toLocaleString("en-US", { month: "long"  });        // "March"
export const currentMonthShort = now.toLocaleString("en-US", { month: "short" });        // "Mar"
export const daysInCurrentMonth = new Date(currentYear, currentMonth + 1, 0).getDate();  // 28/29/30/31
export const firstDayOfMonth   = new Date(currentYear, currentMonth, 1).getDay();        // 0=Sun … 6=Sat
export const todayDate         = now.getDate();                                           // e.g. 16
export const todayISO          = now.toISOString().split("T")[0];                        // "2026-03-16"