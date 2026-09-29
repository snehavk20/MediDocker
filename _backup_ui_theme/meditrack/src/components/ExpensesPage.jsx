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

import { Card, Tag } from "./SharedUI.jsx";

export default function ExpensesPage({ darkMode }) {
  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border = darkMode ? "#334155" : palette.border;
  const cardProps = { darkMode };

  const [expenses, setExpenses] = useState([]);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({
    amount: "",
    category: "Medicines",
    reason: "",
    date: "",
  });

  useEffect(() => {
    getExpenses().then(setExpenses).catch(console.error);
  }, []);

  const inputStyle = {
    padding: "12px 14px",
    fontSize: 14,
    borderRadius: 10,
    border: darkMode
      ? "1px solid #334155"
      : "1px solid #d1d5db",
    background: darkMode ? "#0f172a" : "#ffffff",
    color: darkMode ? "#e2e8f0" : "#111827",
    outline: "none",
  };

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
        new Date().toISOString().split("T")[0],
    };

    try {
      if (editingId) {
        const updated = await updateExpense(
          editingId,
          payload
        );

        setExpenses((prev) =>
          prev.map((e) =>
            e._id === editingId ? updated : e
          )
        );

        setEditingId(null);
      } else {
        const saved = await addExpense(payload);
        setExpenses((prev) => [saved, ...prev]);
      }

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

  const totalSpend = useMemo(
    () =>
      expenses.reduce(
        (s, e) => s + Number(e.amount),
        0
      ),
    [expenses]
  );

  const currentMonth = new Date()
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
        .reduce((s, e) => s + Number(e.amount), 0),
    [expenses]
  );

  const prevMonthSpend = useMemo(
    () =>
      expenses
        .filter((e) =>
          e.date?.startsWith(prevMonth)
        )
        .reduce((s, e) => s + Number(e.amount), 0),
    [expenses]
  );

  const trend =
    prevMonthSpend === 0
      ? null
      : Math.round(
          ((thisMonthSpend - prevMonthSpend) /
            prevMonthSpend) *
            100
        );

  const barData = useMemo(() => {
    const map = {};

    expenses.forEach((e) => {
      if (!e.date) return;

      const month = new Date(e.date).toLocaleString(
        "en-US",
        {
          month: "short",
          year: "2-digit",
        }
      );

      map[month] =
        (map[month] || 0) + Number(e.amount);
    });

    return Object.entries(map).map(
      ([month, amount]) => ({
        month,
        amount,
      })
    );
  }, [expenses]);

  const pieData = useMemo(() => {
    const cat = {};

    expenses.forEach((e) => {
      cat[e.category] =
        (cat[e.category] || 0) +
        Number(e.amount);
    });

    const total =
      Object.values(cat).reduce(
        (a, b) => a + b,
        0
      ) || 1;

    const colorMap = {
      "Doctor Visit": palette.primary,
      Medicines: palette.teal,
      Diagnostics: palette.purple,
      Emergency: palette.red,
      Other: palette.amber,
    };

    return Object.entries(cat).map(
      ([name, value]) => ({
        name,
        value: Math.round((value / total) * 100),
        color:
          colorMap[name] ||
          palette.textMuted,
      })
    );
  }, [expenses]);

  const catColor = {
    "Doctor Visit": palette.primary,
    Medicines: palette.teal,
    Diagnostics: palette.purple,
    Emergency: palette.red,
    Other: palette.amber,
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      {/* CHARTS */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "2fr 1fr",
          gap: 18,
        }}
      >
        <Card {...cardProps}>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 12 }}>
            💰 Monthly Medical Expenses
          </div>

          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={barData}>
              <CartesianGrid strokeDasharray="3 3" stroke={border} />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 12, fill: mutedColor }}
              />
              <YAxis
                tick={{ fontSize: 12, fill: mutedColor }}
              />
              <Tooltip formatter={(v) => `₹${v}`} />
              <Bar
                dataKey="amount"
                fill={palette.primary}
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card {...cardProps}>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 12 }}>
            By Category
          </div>

          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                outerRadius={65}
                dataKey="value"
                label={({ value }) => `${value}%`}
                labelLine={false}
                fontSize={10}
              >
                {pieData.map((e, i) => (
                  <Cell key={i} fill={e.color} />
                ))}
              </Pie>

              <Tooltip formatter={(v) => `${v}%`} />
            </PieChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* TOTAL */}
      <Card {...cardProps}>
        <div style={{ display: "flex", gap: 30, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 12, color: mutedColor }}>
              TOTAL
            </div>
            <div style={{ fontSize: 24, fontWeight: 800 }}>
              ₹{totalSpend.toLocaleString("en-IN")}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, color: mutedColor }}>
              THIS MONTH
            </div>
            <div style={{ fontSize: 24, fontWeight: 800 }}>
              ₹{thisMonthSpend.toLocaleString("en-IN")}
            </div>
          </div>

          <div>
            <div style={{ fontSize: 12, color: mutedColor }}>
              TREND
            </div>
            <div
              style={{
                fontSize: 24,
                fontWeight: 800,
                color:
                  trend > 0
                    ? palette.red
                    : palette.green,
              }}
            >
              {trend === null ? "N/A" : `${trend}%`}
            </div>
          </div>
        </div>
      </Card>

      {/* FORM */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 12 }}>
          ➕ Add Expense
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 12,
          }}
        >
          <input
            placeholder="💰 Amount"
            type="number"
            value={form.amount}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                amount: e.target.value,
              }))
            }
            style={inputStyle}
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
            style={inputStyle}
          />

          <input
            placeholder="📝 Reason"
            value={form.reason}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                reason: e.target.value,
              }))
            }
            style={inputStyle}
          />

          <select
            value={form.category}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                category: e.target.value,
              }))
            }
            style={inputStyle}
          >
            {[
              "Medicines",
              "Doctor Visit",
              "Diagnostics",
              "Emergency",
              "Other",
            ].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>

        <button
          onClick={handleAdd}
          style={{
            marginTop: 14,
            padding: "12px 18px",
            border: "none",
            borderRadius: 10,
            background: palette.primary,
            color: "#fff",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          {editingId ? "Update Expense" : "+ Add Expense"}
        </button>
      </Card>

      {/* LOG */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 12 }}>
          🧾 Expense Log
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {expenses.map((e) => (
            <div
              key={e._id}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: "12px 14px",
                borderRadius: 10,
                background: darkMode ? "#1e293b" : palette.bg,
                borderLeft: `3px solid ${catColor[e.category]}`,
              }}
            >
              <div>
                <div style={{ fontWeight: 600 }}>{e.reason}</div>
                <div style={{ fontSize: 12, color: mutedColor }}>
                  {e.date}
                </div>
              </div>

              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <Tag color={catColor[e.category]}>
                  {e.category}
                </Tag>

                <b>₹{e.amount}</b>

                <button
                  onClick={() => {
                    setEditingId(e._id);
                    setForm(e);
                  }}
                  style={{
                    background: palette.teal,
                    color: "#fff",
                    border: "none",
                    padding: "6px 10px",
                    borderRadius: 6,
                    cursor: "pointer",
                  }}
                >
                  Edit
                </button>

                <button
                  onClick={async () => {
                    await deleteExpense(e._id);
                    setExpenses((p) =>
                      p.filter((x) => x._id !== e._id)
                    );
                  }}
                  style={{
                    background: palette.red,
                    color: "#fff",
                    border: "none",
                    padding: "6px 10px",
                    borderRadius: 6,
                    cursor: "pointer",
                  }}
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}