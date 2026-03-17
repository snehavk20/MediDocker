// ─── THEME / PALETTE ────────────────────────────────────────────────────────
export const palette = {
  bg:            "#f0f4f8",
  sidebar:       "#0f172a",
  sidebarAccent: "#1e293b",
  card:          "#ffffff",
  primary:       "#0ea5e9",
  primaryDark:   "#0284c7",
  teal:          "#14b8a6",
  green:         "#10b981",
  amber:         "#f59e0b",
  red:           "#ef4444",
  purple:        "#8b5cf6",
  text:          "#1e293b",
  textMuted:     "#64748b",
  border:        "#e2e8f0",
};

// ─── NAVIGATION ──────────────────────────────────────────────────────────────
export const navItems = [
  { id: "dashboard",     icon: "🏠", label: "Dashboard"          },
  { id: "expenses",      icon: "💰", label: "Expenses"            },
  { id: "prescriptions", icon: "💊", label: "Prescriptions"       },
  { id: "reports",       icon: "📊", label: "Reports"             },
  { id: "doctors",       icon: "🩺", label: "Doctor Visits"       },
  { id: "calendar",      icon: "📅", label: "Calendar"            },
  { id: "settings",      icon: "⚙️", label: "Settings"            },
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