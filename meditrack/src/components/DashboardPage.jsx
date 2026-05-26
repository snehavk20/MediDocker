import {
  LineChart,
  Line,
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

/**
 * DashboardPage
 * Props: darkMode, userProfile
 */
export default function DashboardPage({
  darkMode,
  userProfile = {},
}) {

  const textColor  = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border     = darkMode ? "#334155" : palette.border;

  const cardProps  = { darkMode };

  // ─────────────────────────────────────────────
  // STATES
  // ─────────────────────────────────────────────

  const [expenses, setExpenses] = useState([]);

  const [doctorVisits, setDoctorVisits] = useState([]);
  const [calendarEvents, setCalendarEvents] =
  useState([]);

  // ─────────────────────────────────────────────
  // FETCH DATA
  // ─────────────────────────────────────────────

  useEffect(() => {

    loadDashboardData();

    // auto refresh every 5 sec
    const interval = setInterval(() => {

      loadDashboardData();

    }, 5000);

    return () => clearInterval(interval);

  }, []);

const loadDashboardData = async () => {

  try {

    const expenseRes =
      await getExpenses();

    const doctorRes =
      await getDoctorVisits();

    const today = new Date();

    const calendarRes =
      await getCalendarEvents(
        today.getMonth(),
        today.getFullYear()
      );

    setExpenses(expenseRes || []);

    setDoctorVisits(doctorRes || []);

    setCalendarEvents(
      calendarRes || []
    );

  } catch (err) {

    console.log(err);

  }

};

  // ─────────────────────────────────────────────
  // PROFILE VALUES
  // ─────────────────────────────────────────────

  const name             = userProfile.name || "User";

  const age              = userProfile.age || "—";

  const gender           = userProfile.gender || "—";

  const bloodGroup       = userProfile.bloodGroup || "—";

  const weight           = userProfile.weight
    ? `${userProfile.weight} kg`
    : "—";

  const height           = userProfile.height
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

  // ─────────────────────────────────────────────
  // BMI
  // ─────────────────────────────────────────────

  const bmi =
    userProfile.weight && userProfile.height
      ? (
          userProfile.weight /
          ((userProfile.height / 100) ** 2)
        ).toFixed(1)
      : "—";

  // ─────────────────────────────────────────────
  // NEXT APPOINTMENT
  // ─────────────────────────────────────────────

const nextAppointment =
  calendarEvents

    .filter(
      (event) =>
        event.type ===
          "appointment" &&

        new Date(
          event.year,
          event.month,
          event.date
        ) >= new Date()
    )

    .sort((a, b) => {

      const dateA = new Date(
        a.year,
        a.month,
        a.date
      );

      const dateB = new Date(
        b.year,
        b.month,
        b.date
      );

      return dateA - dateB;

    })[0] || null;
  // ─────────────────────────────────────────────
  // TOTAL MONTHLY SPEND
  // ─────────────────────────────────────────────

  const totalExpense = expenses.reduce(

    (sum, e) => sum + Number(e.amount || 0),

    0
  );

  // ─────────────────────────────────────────────
  // EXPENSE TREND
  // ─────────────────────────────────────────────

  const expenseData = expenses
    .slice(-6)
    .map((e, i) => ({

      month: `#${i + 1}`,

      amount: Number(e.amount || 0),

    }));

  // ─────────────────────────────────────────────
  // WEIGHT TREND
  // ─────────────────────────────────────────────

  const weightTrend = userProfile.weight
    ? [
        {
          month: "Current",
          weight: Number(userProfile.weight),
        },
      ]
    : [];

  // ─────────────────────────────────────────────
  // SUMMARY WIDGETS
  // ─────────────────────────────────────────────

  const summaryWidgets = [

    {
      icon: "📅",

      label: "Next Appointment",

value: nextAppointment
  ? nextAppointment.label
  : "None",

sub: nextAppointment
  ? `${nextAppointment.date}/${
      nextAppointment.month + 1
    }/${nextAppointment.year}`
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

    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >

      {/* HERO CARD */}
      <Card
        {...cardProps}
        style={{
          background: `linear-gradient(135deg, ${palette.primary}, ${palette.teal})`,
          color: "#fff",
          border: "none",
        }}
      >

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            flexWrap: "wrap",
            gap: 16,
          }}
        >

          {/* LEFT */}
          <div
            style={{
              display: "flex",
              gap: 20,
              alignItems: "center",
            }}
          >

            <div
              style={{
                width: 72,
                height: 72,
                borderRadius: "50%",
                background: "rgba(255,255,255,0.2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 32,
              }}
            >
              👤
            </div>

            <div>

              <div
                style={{
                  fontSize: 22,
                  fontWeight: 700,
                }}
              >
                {name}
              </div>

              <div
                style={{
                  opacity: 0.85,
                  fontSize: 14,
                }}
              >
                {age} yrs • {gender} • Blood Group: {bloodGroup}
              </div>

              <div
                style={{
                  display: "flex",
                  gap: 8,
                  marginTop: 8,
                  flexWrap: "wrap",
                }}
              >

                <Tag color="#fff">
                  Height: {height}
                </Tag>

                <Tag color="#fff">
                  Weight: {weight}
                </Tag>

                <Tag color="#fff">
                  BMI: {bmi}
                </Tag>

              </div>

              {conditions.length > 0 && (

                <div
                  style={{
                    marginTop: 8,
                    fontSize: 13,
                    opacity: 0.9,
                  }}
                >
                  🏥 {conditions.join(", ")}
                </div>

              )}

            </div>

          </div>

          {/* RIGHT */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >

            <div
              style={{
                background: "rgba(255,255,255,0.15)",
                borderRadius: 12,
                padding: "10px 16px",
              }}
            >

              <div
                style={{
                  fontSize: 12,
                  opacity: 0.8,
                  marginBottom: 4,
                }}
              >
                ⚠️ Allergies
              </div>

              <div style={{ fontWeight: 600 }}>
                {allergies.join(", ")}
              </div>

            </div>

            <div
              style={{
                background: "rgba(255,255,255,0.15)",
                borderRadius: 12,
                padding: "10px 16px",
              }}
            >

              <div
                style={{
                  fontSize: 12,
                  opacity: 0.8,
                }}
              >
                🆘 Emergency Contact
              </div>

              <div
                style={{
                  fontWeight: 600,
                  fontSize: 14,
                }}
              >
                {emergencyContact}
              </div>

            </div>

          </div>

        </div>

      </Card>

      {/* SUMMARY */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 16,
        }}
      >

        {summaryWidgets.map((w, i) => (

          <Card
            key={i}
            {...cardProps}
            style={{
              borderTop: `3px solid ${w.color}`,
            }}
          >

            <div style={{ fontSize: 28 }}>
              {w.icon}
            </div>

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

            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: textColor,
              }}
            >
              {w.label}
            </div>

            <div
              style={{
                fontSize: 12,
                color: mutedColor,
                marginTop: 2,
              }}
            >
              {w.sub}
            </div>

          </Card>

        ))}

      </div>

      {/* CHARTS */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 16,
        }}
      >

        {/* WEIGHT */}
        <Card {...cardProps}>

          <div
            style={{
              fontWeight: 700,
              fontSize: 15,
              marginBottom: 16,
              color: textColor,
            }}
          >
            ⚖️ Weight Trend (kg)
          </div>

          <ResponsiveContainer width="100%" height={160}>

            <LineChart data={weightTrend}>

              <CartesianGrid
                strokeDasharray="3 3"
                stroke={border}
              />

              <XAxis
                dataKey="month"
                tick={{
                  fontSize: 11,
                  fill: mutedColor,
                }}
              />

              <YAxis
                tick={{
                  fontSize: 11,
                  fill: mutedColor,
                }}
              />

              <Tooltip />

              <Line
                type="monotone"
                dataKey="weight"
                stroke={palette.teal}
                strokeWidth={3}
              />

            </LineChart>

          </ResponsiveContainer>

        </Card>

        {/* EXPENSE */}
        <Card {...cardProps}>

          <div
            style={{
              fontWeight: 700,
              fontSize: 15,
              marginBottom: 16,
              color: textColor,
            }}
          >
            💰 Expense Trend (₹)
          </div>

          <ResponsiveContainer width="100%" height={160}>

            <BarChart data={expenseData}>

              <CartesianGrid
                strokeDasharray="3 3"
                stroke={border}
              />

              <XAxis
                dataKey="month"
                tick={{
                  fontSize: 11,
                  fill: mutedColor,
                }}
              />

              <YAxis
                tick={{
                  fontSize: 11,
                  fill: mutedColor,
                }}
              />

              <Tooltip
                formatter={(v) => `₹${v}`}
              />

              <Bar
                dataKey="amount"
                fill={palette.primary}
                radius={[4, 4, 0, 0]}
              />

            </BarChart>

          </ResponsiveContainer>

        </Card>

      </div>

    </div>

  );

}