import { useState, useEffect, useMemo } from "react";

import {
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

import { palette } from "../data/constants.js";

import {
  getExpenses,
  addExpense,
  updateExpense,
  deleteExpense,
} from "../data/api.js";

import {
  Card,
  Tag,
} from "./SharedUI.jsx";


export default function ExpensesPage({ darkMode }) {

  const textColor =
    darkMode ? "#e2e8f0" : palette.text;

  const mutedColor =
    darkMode ? "#94a3b8" : palette.textMuted;

  const border =
    darkMode ? "#334155" : palette.border;

  const inputBg =
    darkMode ? "#0f172a" : palette.bg;

  const cardProps = { darkMode };

  const [expenses, setExpenses] =
    useState([]);

  const [editingId, setEditingId] =
    useState(null);

  const [form, setForm] =
    useState({

      amount: "",

      category: "Medicines",

      reason: "",

      date: "",
    });


  // ─── FETCH EXPENSES ─────────────────────────────────

  useEffect(() => {

    getExpenses()
      .then(setExpenses)
      .catch(console.error);

  }, []);


  // ─── ADD / UPDATE EXPENSE ──────────────────────────

  const handleAdd = async () => {

    if (!form.amount || !form.reason) {

      alert("Please fill all fields");

      return;
    }

    const payload = {

      ...form,

      amount: Number(form.amount),

      date:
        form.date ||
        new Date()
          .toISOString()
          .split("T")[0],
    };

    try {

      // UPDATE

      if (editingId) {

        const updated =
          await updateExpense(
            editingId,
            payload
          );

        setExpenses((prev) =>
          prev.map((e) =>
            e._id === editingId
              ? updated
              : e
          )
        );

        setEditingId(null);

      }

      // ADD

      else {

        const saved =
          await addExpense(payload);

        setExpenses((prev) => [
          saved,
          ...prev,
        ]);
      }

      // RESET FORM

      setForm({

        amount: "",

        category: "Medicines",

        reason: "",

        date: "",
      });

    } catch (err) {

      console.log(err);

      alert("Error saving expense");
    }
  };


  // ─── TOTAL SPEND ───────────────────────────────────

  const totalSpend = useMemo(

    () =>
      expenses.reduce(
        (s, e) => s + Number(e.amount),
        0
      ),

    [expenses]
  );


  // ─── MONTH STATS ───────────────────────────────────

  const currentMonth =
    new Date()
      .toISOString()
      .slice(0, 7);

  const prevMonth = (() => {

    const d = new Date();

    d.setMonth(d.getMonth() - 1);

    return d.toISOString().slice(0, 7);

  })();


  const thisMonthSpend = useMemo(

    () =>
      expenses

        .filter((e) =>
          e.date?.startsWith(currentMonth)
        )

        .reduce(
          (s, e) =>
            s + Number(e.amount),
          0
        ),

    [expenses]
  );


  const prevMonthSpend = useMemo(

    () =>
      expenses

        .filter((e) =>
          e.date?.startsWith(prevMonth)
        )

        .reduce(
          (s, e) =>
            s + Number(e.amount),
          0
        ),

    [expenses]
  );


  const trend =
    prevMonthSpend === 0
      ? null
      : Math.round(
          (
            (
              thisMonthSpend -
              prevMonthSpend
            ) /
            prevMonthSpend
          ) * 100
        );


  // ─── BAR CHART DATA ────────────────────────────────

  const barData = useMemo(() => {

    const monthMap = {};

    expenses.forEach((e) => {

      if (!e.date) return;

      const month =
        new Date(e.date).toLocaleString(
          "en-US",
          {
            month: "short",
            year: "2-digit",
          }
        );

      monthMap[month] =
        (monthMap[month] || 0) +
        Number(e.amount);
    });

    return Object.entries(monthMap).map(
      ([month, amount]) => ({
        month,
        amount,
      })
    );

  }, [expenses]);


  // ─── PIE CHART DATA ────────────────────────────────

  const pieData = useMemo(() => {

    const catTotals = {};

    expenses.forEach((e) => {

      catTotals[e.category] =
        (catTotals[e.category] || 0) +
        Number(e.amount);
    });

    const total =
      Object.values(catTotals).reduce(
        (a, b) => a + b,
        0
      ) || 1;

    const colorMap = {

      "Doctor Visit":
        palette.primary,

      Medicines:
        palette.teal,

      Diagnostics:
        palette.purple,

      Emergency:
        palette.red,

      Other:
        palette.amber,
    };

    return Object.entries(catTotals).map(
      ([name, value]) => ({

        name,

        value:
          Math.round(
            (value / total) * 100
          ),

        color:
          colorMap[name] ||
          palette.textMuted,
      })
    );

  }, [expenses]);


  // ─── CATEGORY COLORS ───────────────────────────────

  const catColor = {

    "Doctor Visit":
      palette.primary,

    Medicines:
      palette.teal,

    Diagnostics:
      palette.purple,

    Emergency:
      palette.red,

    Other:
      palette.amber,
  };


  return (

    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >

      {/* ─── CHARTS ───────────────────────────── */}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "2fr 1fr",
          gap: 20,
        }}
      >

        {/* BAR CHART */}

        <Card {...cardProps}>

          <div
            style={{
              fontWeight: 700,
              fontSize: 16,
              marginBottom: 16,
              color: textColor,
            }}
          >
            💰 Monthly Medical Expenses
          </div>

          <ResponsiveContainer
            width="100%"
            height={220}
          >

            <BarChart data={barData}>

              <CartesianGrid
                strokeDasharray="3 3"
                stroke={border}
              />

              <XAxis
                dataKey="month"
                tick={{
                  fontSize: 12,
                  fill: mutedColor,
                }}
              />

              <YAxis
                tick={{
                  fontSize: 12,
                  fill: mutedColor,
                }}
              />

              <Tooltip
                formatter={(v) => `₹${v}`}
              />

              <Bar
                dataKey="amount"
                fill={palette.primary}
                radius={[6, 6, 0, 0]}
              />

            </BarChart>

          </ResponsiveContainer>

        </Card>


        {/* PIE CHART */}

        <Card {...cardProps}>

          <div
            style={{
              fontWeight: 700,
              fontSize: 16,
              marginBottom: 16,
              color: textColor,
            }}
          >
            By Category
          </div>

          <ResponsiveContainer
            width="100%"
            height={160}
          >

            <PieChart>

              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                outerRadius={65}
                dataKey="value"
                label={({ value }) =>
                  `${value}%`
                }
                labelLine={false}
                fontSize={10}
              >

                {
                  pieData.map((e, i) => (

                    <Cell
                      key={i}
                      fill={e.color}
                    />

                  ))
                }

              </Pie>

              <Tooltip
                formatter={(v) => `${v}%`}
              />

            </PieChart>

          </ResponsiveContainer>

        </Card>

      </div>


      {/* ─── TOTAL BANNER ────────────────────── */}

      <Card {...cardProps}>

        <div
          style={{
            display: "flex",
            gap: 32,
            flexWrap: "wrap",
          }}
        >

          <div>

            <div
              style={{
                fontSize: 12,
                color: mutedColor,
              }}
            >
              TOTAL SPEND
            </div>

            <div
              style={{
                fontSize: 28,
                fontWeight: 800,
                color: palette.primary,
              }}
            >
              ₹
              {totalSpend.toLocaleString(
                "en-IN"
              )}
            </div>

          </div>


          <div>

            <div
              style={{
                fontSize: 12,
                color: mutedColor,
              }}
            >
              THIS MONTH
            </div>

            <div
              style={{
                fontSize: 28,
                fontWeight: 800,
                color: palette.teal,
              }}
            >
              ₹
              {thisMonthSpend.toLocaleString(
                "en-IN"
              )}
            </div>

          </div>


          <div>

            <div
              style={{
                fontSize: 12,
                color: mutedColor,
              }}
            >
              TREND
            </div>

            <div
              style={{
                fontSize: 28,
                fontWeight: 800,
                color:
                  trend > 0
                    ? palette.red
                    : palette.green,
              }}
            >
              {
                trend === null
                  ? "N/A"
                  : `${trend}%`
              }
            </div>

          </div>

        </div>

      </Card>


      {/* ─── ADD EXPENSE FORM ───────────────── */}

      <Card {...cardProps}>

        <div
          style={{
            fontWeight: 700,
            fontSize: 16,
            marginBottom: 16,
            color: textColor,
          }}
        >
          ➕ Add New Expense
        </div>

        <div
          style={{
            display: "grid",

            gridTemplateColumns:
              "repeat(auto-fit, minmax(180px, 1fr))",

            gap: 12,
          }}
        >

          <input
            type="number"
            placeholder="Amount"
            value={form.amount}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                amount: e.target.value,
              }))
            }
          />

          <input
            type="date"
            value={form.date}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                date: e.target.value,
              }))
            }
          />

          <input
            type="text"
            placeholder="Reason"
            value={form.reason}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                reason: e.target.value,
              }))
            }
          />

          <select
            value={form.category}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                category: e.target.value,
              }))
            }
          >

            {
              [
                "Medicines",
                "Doctor Visit",
                "Diagnostics",
                "Emergency",
                "Other",
              ].map((c) => (

                <option key={c}>
                  {c}
                </option>

              ))
            }

          </select>

        </div>


        <button
          onClick={handleAdd}

          style={{
            marginTop: 16,
            padding: "10px 24px",
            background: palette.primary,
            color: "#fff",
            border: "none",
            borderRadius: 8,
            fontWeight: 600,
            cursor: "pointer",
            fontSize: 14,
          }}
        >
          {
            editingId
              ? "Update Expense"
              : "+ Add Expense"
          }
        </button>

      </Card>


      {/* ─── EXPENSE LOG ─────────────────────── */}

      <Card {...cardProps}>

        <div
          style={{
            fontWeight: 700,
            fontSize: 16,
            marginBottom: 16,
            color: textColor,
          }}
        >
          🧾 Expense Log
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >

          {
            expenses.map((e, i) => (

              <div
                key={i}

                style={{
                  display: "flex",

                  alignItems: "center",

                  justifyContent:
                    "space-between",

                  padding: "12px 16px",

                  borderRadius: 10,

                  background:
                    darkMode
                      ? "#1e293b"
                      : palette.bg,

                  borderLeft:
                    `3px solid ${
                      catColor[e.category]
                    }`,
                }}
              >

                <div>

                  <div
                    style={{
                      fontWeight: 600,
                      color: textColor,
                    }}
                  >
                    {e.reason}
                  </div>

                  <div
                    style={{
                      color: mutedColor,
                      fontSize: 12,
                    }}
                  >
                    {e.date}
                  </div>

                </div>


                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >

                  <Tag
                    color={
                      catColor[e.category]
                    }
                  >
                    {e.category}
                  </Tag>

                  <span
                    style={{
                      fontWeight: 700,
                      color: palette.primary,
                    }}
                  >
                    ₹{e.amount}
                  </span>


                  {/* EDIT */}

                  <button
                    onClick={() => {

                      setEditingId(e._id);

                      setForm({

                        amount: e.amount,

                        category:
                          e.category,

                        reason:
                          e.reason,

                        date: e.date,
                      });
                    }}

                    style={{
                      padding: "6px 12px",
                      border: "none",
                      borderRadius: 6,
                      background:
                        palette.teal,
                      color: "#fff",
                      cursor: "pointer",
                    }}
                  >
                    Edit
                  </button>


                  {/* DELETE */}

                  <button
                    onClick={async () => {

                      await deleteExpense(
                        e._id
                      );

                      setExpenses((prev) =>
                        prev.filter(
                          (x) =>
                            x._id !== e._id
                        )
                      );
                    }}

                    style={{
                      padding: "6px 12px",
                      border: "none",
                      borderRadius: 6,
                      background:
                        palette.red,
                      color: "#fff",
                      cursor: "pointer",
                    }}
                  >
                    Delete
                  </button>

                </div>

              </div>

            ))
          }

        </div>

      </Card>

    </div>
  );
}