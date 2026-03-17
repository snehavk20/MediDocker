import {
  LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from "recharts";
import { palette } from "../data/constants.js";
import { Card, Tag } from "./SharedUI.jsx";
// Add these after your imports in DashboardPage.jsx
const weightTrend     = [];
const expenseData     = [];
const hemoglobinTrend = [];
const doctorVisits    = [];
const prescriptions   = [];
const healthInsights  = [];
const patient         = {};
 
/**
 * DashboardPage
 * Props: darkMode, userProfile
 */
export default function DashboardPage({ darkMode, userProfile = {} }) {
  const textColor  = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border     = darkMode ? "#334155" : palette.border;
  const cardProps  = { darkMode };
 
  // ── Derive values from userProfile ──────────────────────────────────────
  const name             = userProfile.name             || "User";
  const age              = userProfile.age              || "—";
  const gender           = userProfile.gender           || "—";
  const bloodGroup       = userProfile.bloodGroup       || "—";
  const weight           = userProfile.weight           ? `${userProfile.weight} kg` : "—";
  const height           = userProfile.height           ? `${userProfile.height} cm` : "—";
  const emergencyContact = userProfile.emergencyContact || "Not set";
  const allergies        = userProfile.allergies?.length
    ? userProfile.allergies
    : ["None listed"];
  const conditions       = userProfile.conditions?.length
    ? userProfile.conditions
    : [];
 
  // BMI calculation
  const bmi = userProfile.weight && userProfile.height
    ? (userProfile.weight / ((userProfile.height / 100) ** 2)).toFixed(1)
    : "—";
 
  // ── Summary widgets ──────────────────────────────────────────────────────
  const summaryWidgets = [
    { icon: "📅", label: "Next Appointment",    value: "None", sub: "None",          color: palette.primary },
    { icon: "💰", label: "Monthly Spend",       value: "₹0", sub: "0",        color: palette.amber   },
  ];
 
  const healthScores = [
    ["Nutrition", 0, palette.amber],
    ["Fitness",   0, palette.green],
    ["Mental",    0, palette.teal ],
    ["Immunity",  0, palette.red  ],
  ];
 
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
 
      {/* ── Patient Hero Card ──────────────────────────────────────────── */}
      <Card
        {...cardProps}
        style={{
          background: `linear-gradient(135deg, ${palette.primary}, ${palette.teal})`,
          color: "#fff",
          border: "none",
        }}
      >
        <div style={{
          display: "flex", justifyContent: "space-between",
          alignItems: "flex-start", flexWrap: "wrap", gap: 16,
        }}>
 
          {/* Left – identity */}
          <div style={{ display: "flex", gap: 20, alignItems: "center" }}>
            <div style={{
              width: 72, height: 72, borderRadius: "50%",
              background: "rgba(255,255,255,0.2)",
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 32,
            }}>
              👤
            </div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{name}</div>
              <div style={{ opacity: 0.85, fontSize: 14 }}>
                {age} yrs • {gender} • Blood Group: {bloodGroup}
              </div>
              <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                <Tag color="#fff">Height: {height}</Tag>
                <Tag color="#fff">Weight: {weight}</Tag>
                <Tag color="#fff">BMI: {bmi}</Tag>
              </div>
              {/* Show existing conditions if any */}
              {conditions.length > 0 && (
                <div style={{ marginTop: 8, fontSize: 13, opacity: 0.9 }}>
                  🏥 {conditions.join(", ")}
                </div>
              )}
            </div>
          </div>
 
          {/* Right – alerts */}
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{
              background: "rgba(255,255,255,0.15)",
              borderRadius: 12, padding: "10px 16px",
            }}>
              <div style={{ fontSize: 12, opacity: 0.8, marginBottom: 4 }}>⚠️ Allergies</div>
              <div style={{ fontWeight: 600 }}>{allergies.join(", ")}</div>
            </div>
            <div style={{
              background: "rgba(255,255,255,0.15)",
              borderRadius: 12, padding: "10px 16px",
            }}>
              <div style={{ fontSize: 12, opacity: 0.8 }}>🆘 Emergency Contact</div>
              <div style={{ fontWeight: 600, fontSize: 14 }}>{emergencyContact}</div>
            </div>
          </div>
 
        </div>
      </Card>
 
      {/* ── Summary Widgets ────────────────────────────────────────────── */}
      <div style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
        gap: 16,
      }}>
        {summaryWidgets.map((w, i) => (
          <Card key={i} {...cardProps} style={{ borderTop: `3px solid ${w.color}` }}>
            <div style={{ fontSize: 28 }}>{w.icon}</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: w.color, marginTop: 8 }}>
              {w.value}
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, color: textColor }}>{w.label}</div>
            <div style={{ fontSize: 12, color: mutedColor, marginTop: 2 }}>{w.sub}</div>
          </Card>
        ))}
      </div>
 
      {/* ── Mini Trend Charts ──────────────────────────────────────────── */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <Card {...cardProps}>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 16, color: textColor }}>
            ⚖️ Weight Trend (kg)
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={weightTrend}>
              <CartesianGrid strokeDasharray="3 3" stroke={border} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: mutedColor }} />
              <YAxis domain={[0, 0]} tick={{ fontSize: 11, fill: mutedColor }} />
              <Tooltip />
              {/* <Line type="monotone" dataKey="weight" stroke={palette.teal} strokeWidth={2.5} dot={{ r: 4 }} /> */}
            </LineChart>
          </ResponsiveContainer>
        </Card>
 
        <Card {...cardProps}>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 16, color: textColor }}>
            💰 Expense Trend (₹)
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={expenseData.slice(-4)}>
              <CartesianGrid strokeDasharray="3 3" stroke={border} />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: mutedColor }} />
              <YAxis tick={{ fontSize: 11, fill: mutedColor }} />
              <Tooltip formatter={(v) => `₹${v}`} />
              {/* <Bar dataKey="amount" fill={palette.primary} radius={[4, 4, 0, 0]} /> */}
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>
    </div>
  );
}
 