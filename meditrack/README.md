# 🏥 MediTrack — Personal Health Management Dashboard

A clean, modular React dashboard for personal health management.

---

## 📁 Project Structure

```
meditrack/
├── index.html                        # App entry HTML
├── vite.config.js                    # Vite bundler config
├── package.json                      # Dependencies
└── src/
    ├── main.jsx                      # React root mount
    ├── App.jsx                       # Main layout & page routing
    ├── data/
    │   └── constants.js              # All mock data, palette, nav items
    └── components/
        ├── SharedUI.jsx              # Reusable: Card, Tag, StatusDot
        ├── Sidebar.jsx               # Left navigation sidebar
        ├── TopHeader.jsx             # Top bar with title & avatar
        ├── ChatbotWidget.jsx         # Floating AI chatbot (bottom-right)
        ├── DashboardPage.jsx         # Home: patient card, widgets, trends
        ├── ExpensesPage.jsx          # Expense charts, form, history table
        ├── PrescriptionsPage.jsx     # Upload, simplified table, stock tracker
        ├── ReportsPage.jsx           # Blood report analysis, alerts, trends
        ├── DoctorVisitsPage.jsx      # Visit history, pie chart analytics
        ├── CalendarPage.jsx          # Calendar grid + add event modal
        ├── EmergencyPage.jsx         # Emergency profile + QR share
        ├── HealthInsightsPage.jsx    # AI insights, radar chart, risk factors
        └── SettingsPage.jsx          # Profile editor, toggles, privacy
```

---

## 🚀 Getting Started

### Prerequisites
- Node.js 18+
- npm or yarn

### Install & Run

```bash
cd meditrack
npm install
npm run dev
```

Then open **http://localhost:5173** in your browser.

---

## 🛠️ Tech Stack

| Library     | Purpose                        |
|-------------|-------------------------------|
| React 18    | UI framework                  |
| Recharts    | Charts (bar, line, pie, radar)|
| Vite        | Fast dev bundler              |
| CSS-in-JS   | Inline styles (no extra deps) |

---

## ✨ Features

- 🏠 **Dashboard** — Patient overview, health score, quick stats
- 💰 **Expense Tracker** — Charts + add expense form + history
- 💊 **Prescriptions** — Upload, simplify, stock tracker, reminders
- 📊 **Reports** — Blood report visual analysis, alerts, trends
- 🩺 **Doctor Visits** — History timeline + visit pattern analytics
- 📅 **Calendar** — Monthly view + add appointment modal
- 🚨 **Emergency** — Shareable emergency profile with QR
- ⭐ **Health Insights** — AI-style insights, radar chart, risk scores
- ⚙️ **Settings** — Profile editor, notification toggles, dark mode
- 🤖 **Chatbot** — Floating symptom → specialist suggestion bot
- 🌙 **Dark Mode** — Toggle from sidebar or settings

---

## 🔌 Connecting a Real Backend

Replace mock data in `src/data/constants.js` with API calls.
Each page component accepts `darkMode` as a prop — extend with
`userId`, `authToken`, etc. as needed.

---

## 💡 Additional Feature Ideas

- 📸 OCR for prescription scanning (Tesseract.js)
- 🔔 Push notifications (Service Workers / Firebase)
- 🔒 Auth (Firebase / Supabase)
- ☁️ Cloud sync for reports & prescriptions
- 📱 PWA support for mobile install
- 🌐 Multi-language (i18n)
