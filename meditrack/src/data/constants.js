// ─── THEME / PALETTE ────────────────────────────────────────────────────────
export const palette = {
  bg: "#f0f4f8",
  sidebar: "#0f172a",
  sidebarAccent: "#1e293b",
  card: "#ffffff",
  primary: "#0ea5e9",
  primaryDark: "#0284c7",
  teal: "#14b8a6",
  green: "#10b981",
  amber: "#f59e0b",
  red: "#ef4444",
  purple: "#8b5cf6",
  text: "#1e293b",
  textMuted: "#64748b",
  border: "#e2e8f0",
};

// ─── NAVIGATION ──────────────────────────────────────────────────────────────
export const navItems = [
  { id: "dashboard",     icon: "🏠", label: "Dashboard" },
  { id: "expenses",      icon: "💰", label: "Expenses" },
  { id: "prescriptions", icon: "💊", label: "Prescriptions" },
  { id: "reports",       icon: "📊", label: "Reports" },
  { id: "doctors",       icon: "🩺", label: "Doctor Visits" },
  { id: "calendar",      icon: "📅", label: "Calendar" },
  { id: "emergency",     icon: "🚨", label: "Emergency" },
  { id: "insights",      icon: "⭐", label: "Health Insights" },
  { id: "settings",      icon: "⚙️", label: "Settings" },
];

export const pageTitles = {
  dashboard:     "Dashboard",
  expenses:      "Expense Tracking",
  prescriptions: "Prescription Manager",
  reports:       "Medical Reports",
  doctors:       "Doctor Visits",
  calendar:      "Calendar & Reminders",
  emergency:     "Emergency Profile",
  insights:      "Health Insights",
  settings:      "Settings",
};

// ─── PATIENT ─────────────────────────────────────────────────────────────────
export const patient = {
  name: "Arjun Mehta",
  age: 28,
  gender: "Male",
  bloodGroup: "B+",
  height: "5'10\"",
  weight: "70 kg",
  bmi: "22.4",
  allergies: ["Pollen", "Dust", "Penicillin"],
  emergencyContact: "Ritu Mehta: +91-9876500000",
  chronicConditions: ["Allergic Rhinitis"],
};

// ─── EXPENSES ────────────────────────────────────────────────────────────────
export const expenseData = [
  { month: "Sep", amount: 1200 },
  { month: "Oct", amount: 980 },
  { month: "Nov", amount: 1450 },
  { month: "Dec", amount: 870 },
  { month: "Jan", amount: 2100 },
  { month: "Feb", amount: 1340 },
];

export const expenseCategories = [
  { name: "Doctor Visits", value: 35, color: palette.primary },
  { name: "Medicines",     value: 28, color: palette.teal },
  { name: "Diagnostics",   value: 22, color: palette.purple },
  { name: "Emergency",     value: 15, color: palette.red },
];

export const initialExpenses = [
  { date: "2024-02-05", amount: 450,  category: "Medicines",     reason: "Monthly prescriptions" },
  { date: "2024-01-28", amount: 1200, category: "Doctor Visit",  reason: "Allergy consultation" },
  { date: "2024-01-10", amount: 850,  category: "Diagnostics",   reason: "Blood test & vitamin panel" },
  { date: "2023-12-20", amount: 600,  category: "Doctor Visit",  reason: "Migraine follow-up" },
];

// ─── PRESCRIPTIONS ───────────────────────────────────────────────────────────
export const prescriptions = [
  { name: "Cetirizine",   dosage: "10mg",  frequency: "Once daily",   time: "Night",                   duration: "7 days",  important: true,  future: true,  category: "Antihistamine" },
  { name: "Amoxicillin",  dosage: "500mg", frequency: "Thrice daily", time: "After meals",             duration: "5 days",  important: false, future: false, category: "Antibiotic" },
  { name: "Pantoprazole", dosage: "40mg",  frequency: "Once daily",   time: "Morning (empty stomach)", duration: "14 days", important: false, future: false, category: "Antacid" },
];

// ─── BLOOD REPORT ─────────────────────────────────────────────────────────────
export const bloodReportData = [
  { name: "Hemoglobin", patient: 11.2, min: 12,  max: 17,  unit: "g/dL" },
  { name: "WBC",        patient: 7.2,  min: 4,   max: 11,  unit: "K/µL" },
  { name: "Platelets",  patient: 180,  min: 150, max: 400, unit: "K/µL" },
  { name: "Glucose",    patient: 102,  min: 70,  max: 100, unit: "mg/dL" },
  { name: "Vitamin D",  patient: 18,   min: 30,  max: 100, unit: "ng/mL" },
  { name: "Cholesterol",patient: 195,  min: 0,   max: 200, unit: "mg/dL" },
];

export const hemoglobinTrend = [
  { m: "Sep", v: 12.5 }, { m: "Oct", v: 12.1 },
  { m: "Nov", v: 11.8 }, { m: "Dec", v: 11.5 },
  { m: "Jan", v: 11.3 }, { m: "Feb", v: 11.2 },
];

// ─── DOCTORS ─────────────────────────────────────────────────────────────────
export const doctorVisits = [
  { date: "2024-02-10", doctor: "Dr. Priya Sharma", hospital: "Apollo Hospital", reason: "Allergy",    contact: "+91-9876543210" },
  { date: "2024-01-15", doctor: "Dr. Rahul Mehta",  hospital: "Max Healthcare",  reason: "Fever & Cold",contact: "+91-9123456780" },
  { date: "2023-12-05", doctor: "Dr. Anita Verma",  hospital: "Fortis",          reason: "Allergy",    contact: "+91-9988776655" },
  { date: "2023-11-20", doctor: "Dr. Sanjay Gupta", hospital: "AIIMS",           reason: "Migraine",   contact: "+91-9871234560" },
  { date: "2023-10-02", doctor: "Dr. Priya Sharma", hospital: "Apollo Hospital", reason: "Allergy",    contact: "+91-9876543210" },
];

export const visitReasons = [
  { name: "Allergy",    value: 3, color: palette.amber },
  { name: "Fever/Cold", value: 1, color: palette.primary },
  { name: "Migraine",   value: 1, color: palette.purple },
];

// ─── CALENDAR ────────────────────────────────────────────────────────────────
export const calendarEvents = [
  { date: 20, type: "appointment", label: "Dr. Sharma – Allergy Follow-up", color: palette.primary },
  { date: 23, type: "medicine",    label: "Refill Cetirizine",              color: palette.teal },
  { date: 27, type: "test",        label: "Blood Test",                     color: palette.purple },
];

// ─── WEIGHT TREND ────────────────────────────────────────────────────────────
export const weightTrend = [
  { month: "Sep", weight: 72   },
  { month: "Oct", weight: 71.5 },
  { month: "Nov", weight: 71   },
  { month: "Dec", weight: 70.8 },
  { month: "Jan", weight: 70.2 },
  { month: "Feb", weight: 69.8 },
];

// ─── HEALTH INSIGHTS ─────────────────────────────────────────────────────────
export const healthInsights = [
  { icon: "📉", title: "Hemoglobin Declining",   desc: "Dropped from 12.5 to 11.2 in 6 months. Risk of anemia. Consult physician.",          urgency: "High",   color: palette.red },
  { icon: "☀️", title: "Vitamin D Deficiency",   desc: "18 ng/mL — significantly below 30 ng/mL threshold. Supplements recommended.",        urgency: "High",   color: palette.amber },
  { icon: "🌿", title: "Allergy Pattern Detected",desc: "3 allergy visits in 6 months. Consider allergy testing & immunotherapy.",            urgency: "Medium", color: palette.amber },
  { icon: "⚖️", title: "Healthy Weight Loss",    desc: "Lost 2.2 kg in 6 months — steady and healthy. Keep it up!",                          urgency: "Good",   color: palette.green },
  { icon: "💰", title: "Spending Spike",          desc: "Medical spend up 22% this month. Review discretionary health costs.",                urgency: "Low",    color: palette.primary },
  { icon: "🍬", title: "Pre-Diabetic Trend",      desc: "Glucose at 102 — borderline. Lifestyle changes recommended now.",                    urgency: "Medium", color: palette.purple },
];
