import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

import { useEffect, useState } from "react";

import { palette } from "../data/constants.js";
import { Card, Tag } from "./SharedUI.jsx";

import {
  getExpenses,
  getDoctorVisits,
  getCalendarEvents,
} from "../data/api.js";

export default function DashboardPage({ darkMode, userProfile = {} }) {
  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border = darkMode ? "#334155" : palette.border;

  const cardProps = { darkMode };

  const [expenses, setExpenses] = useState([]);
  const [doctorVisits, setDoctorVisits] = useState([]);
  const [calendarEvents, setCalendarEvents] = useState([]);

  useEffect(() => {
    loadDashboardData();
    const interval = setInterval(loadDashboardData, 5000);
    return () => clearInterval(interval);
  }, []);

  const loadDashboardData = async () => {
    try {
      const expenseRes = await getExpenses();
      const doctorRes = await getDoctorVisits();

      const today = new Date();
      const calendarRes = await getCalendarEvents(
        today.getMonth(),
        today.getFullYear()
      );

      setExpenses(expenseRes || []);
      setDoctorVisits(doctorRes || []);
      setCalendarEvents(calendarRes || []);
    } catch (err) {
      console.log(err);
    }
  };

  const name = userProfile.name || "User";
  const age = userProfile.age || "—";
  const gender = userProfile.gender || "—";
  const bloodGroup = userProfile.bloodGroup || "—";

  const weight = userProfile.weight
    ? `${userProfile.weight} kg`
    : "—";

  const height = userProfile.height
    ? `${userProfile.height} cm`
    : "—";

  const emergencyContact =
    userProfile.emergencyContact || "Not set";

  const allergies = userProfile.allergies?.length
    ? userProfile.allergies
    : ["None listed"];

  const conditions = userProfile.chronicConditions?.length
    ? userProfile.chronicConditions
    : [];

  const bmi =
    userProfile.weight && userProfile.height
      ? (
          userProfile.weight /
          ((userProfile.height / 100) ** 2)
        ).toFixed(1)
      : "—";

  const nextAppointment =
    calendarEvents
      .filter(
        (event) =>
          event.type === "appointment" &&
          new Date(event.year, event.month, event.date) >= new Date()
      )
      .sort((a, b) => {
        return (
          new Date(a.year, a.month, a.date) -
          new Date(b.year, b.month, b.date)
        );
      })[0] || null;

  const totalExpense = expenses.reduce(
    (sum, e) => sum + Number(e.amount || 0),
    0
  );

  const expenseData = expenses.slice(-6).map((e, i) => ({
    month: `#${i + 1}`,
    amount: Number(e.amount || 0),
  }));

  const summaryWidgets = [
    {
      icon: "📅",
      label: "Next Appointment",
      value: nextAppointment ? nextAppointment.label : "None",
      sub: nextAppointment
        ? `${nextAppointment.date}/${nextAppointment.month + 1}/${nextAppointment.year}`
        : "No appointments",
      color: palette.primary,
    },
    {
      icon: "💰",
      label: "Monthly Spend",
      value: `₹${totalExpense}`,
      sub: `${expenses.length} expenses`,
      color: palette.amber,
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* HERO */}
      <Card
        {...cardProps}
        style={{
          background: `linear-gradient(135deg, ${palette.primary}, ${palette.teal})`,
          color: "#fff",
          border: "none",
          padding: 20,
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: 18,
          }}
        >
          {/* LEFT */}
          <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
            <div
              style={{
                width: 70,
                height: 70,
                borderRadius: "50%",
                background: "rgba(255,255,255,0.2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 30,
              }}
            >
              👤
            </div>

            <div>
              <div style={{ fontSize: 24, fontWeight: 700 }}>
                {name}
              </div>

              <div style={{ fontSize: 15, marginTop: 4, opacity: 0.9 }}>
                {age} yrs • {gender}
              </div>

              <div
                style={{
                  marginTop: 10,
                  fontSize: 15,
                  fontWeight: 600,
                }}
              >
                🩸 Blood Group: {bloodGroup}
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 8,
                  marginTop: 10,
                  flexWrap: "wrap",
                }}
              >
                <Tag color="#fff">Height: {height}</Tag>
                <Tag color="#fff">Weight: {weight}</Tag>
                <Tag color="#fff">BMI: {bmi}</Tag>
              </div>

              {conditions.length > 0 && (
                <div style={{ marginTop: 10, fontSize: 14, opacity: 0.9 }}>
                  🏥 {conditions.join(", ")}
                </div>
              )}
            </div>
          </div>

          {/* RIGHT */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 240 }}>
            <div
              style={{
                background: "rgba(255,255,255,0.15)",
                borderRadius: 12,
                padding: "10px 14px",
              }}
            >
              <div style={{ fontSize: 13, opacity: 0.8 }}>⚠️ Allergies</div>
              <div style={{ fontSize: 15 }}>{allergies.join(", ")}</div>
            </div>

            <div
              style={{
                background: "rgba(255,255,255,0.15)",
                borderRadius: 12,
                padding: "10px 14px",
              }}
            >
              <div style={{ fontSize: 13, opacity: 0.8 }}>
                🆘 Emergency Contact
              </div>
              <div style={{ fontSize: 15 }}>{emergencyContact}</div>
            </div>
          </div>
        </div>
      </Card>

      {/* SUMMARY */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 14,
        }}
      >
        {summaryWidgets.map((w, i) => (
          <Card
            key={i}
            {...cardProps}
            style={{
              borderTop: `4px solid ${w.color}`,
              padding: 18,
            }}
          >
            <div style={{ fontSize: 28 }}>{w.icon}</div>

            <div
              style={{
                fontSize: 22,
                fontWeight: 700,
                color: w.color,
                marginTop: 8,
              }}
            >
              {w.value}
            </div>

            <div style={{ fontSize: 15, fontWeight: 600, marginTop: 4 }}>
              {w.label}
            </div>

            <div style={{ fontSize: 13, color: mutedColor, marginTop: 2 }}>
              {w.sub}
            </div>
          </Card>
        ))}
      </div>

      {/* CHART */}
      <Card {...cardProps}>
        <div
          style={{
            fontWeight: 700,
            fontSize: 18,
            marginBottom: 18,
            color: textColor,
          }}
        >
          💰 Expense Trend (₹)
        </div>

        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={expenseData}>
            <CartesianGrid strokeDasharray="3 3" stroke={border} />

            <XAxis
              dataKey="month"
              tick={{ fontSize: 12, fill: mutedColor }}
            />

            <YAxis tick={{ fontSize: 12, fill: mutedColor }} />

            <Tooltip formatter={(v) => `₹${v}`} />

            <Bar
              dataKey="amount"
              fill={palette.primary}
              radius={[6, 6, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
}