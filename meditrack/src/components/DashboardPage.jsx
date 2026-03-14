import {
  LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from "recharts";
import { palette, expenseData, weightTrend } from "../data/constants.js";
import { Card, Tag } from "./SharedUI.jsx";
 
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
    { icon: "💊", label: "Active Medications",  value: "3",      sub: "2 expiring soon",          color: palette.teal    },
    { icon: "📅", label: "Next Appointment",    value: "Feb 20", sub: "Dr. Priya Sharma",          color: palette.primary },
    { icon: "⚠️", label: "Critical Alerts",     value: "2",      sub: "Low Hemoglobin, Vit D",     color: palette.red     },
    { icon: "💰", label: "Monthly Spend",       value: "₹1,340", sub: "+22% vs last month",        color: palette.amber   },
  ];
 
  const healthScores = [
    ["Nutrition", 65, palette.amber],
    ["Fitness",   78, palette.green],
    ["Mental",    80, palette.teal ],
    ["Immunity",  60, palette.red  ],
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
              <YAxis domain={[68, 74]} tick={{ fontSize: 11, fill: mutedColor }} />
              <Tooltip />
              <Line type="monotone" dataKey="weight" stroke={palette.teal} strokeWidth={2.5} dot={{ r: 4 }} />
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
              <Bar dataKey="amount" fill={palette.primary} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>
 
      {/* ── Health Score ───────────────────────────────────────────────── */}
      <Card {...cardProps} style={{
        background: "linear-gradient(135deg, #0f172a, #1e293b)",
        border: "none",
      }}>
        <div style={{
          display: "flex", justifyContent: "space-between",
          alignItems: "center", flexWrap: "wrap", gap: 16,
        }}>
          <div>
            <div style={{ color: "#94a3b8", fontSize: 13, fontWeight: 600 }}>
              OVERALL HEALTH SCORE
            </div>
            <div style={{ color: "#fff", fontSize: 48, fontWeight: 800, lineHeight: 1.1 }}>
              72<span style={{ fontSize: 20, color: "#94a3b8" }}>/100</span>
            </div>
            <div style={{ color: palette.amber, fontSize: 13, marginTop: 4 }}>
              ⚠️ Needs Attention — Low Hemoglobin &amp; Vitamin D
            </div>
          </div>
 
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            {healthScores.map(([label, score, color]) => (
              <div key={label} style={{ textAlign: "center" }}>
                <div style={{
                  width: 56, height: 56, borderRadius: "50%",
                  background: color + "25", border: `3px solid ${color}`,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color, fontWeight: 800, fontSize: 15,
                }}>
                  {score}
                </div>
                <div style={{ color: "#94a3b8", fontSize: 11, marginTop: 4 }}>{label}</div>
              </div>
            ))}
          </div>
        </div>
      </Card>
 
    </div>
  );
}
 