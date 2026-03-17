import { useState, useEffect, useMemo } from "react";
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from "recharts";
import { palette } from "../data/constants.js";
import { getExpenses, addExpense, deleteExpense } from "../data/api.js";
import { Card, Tag } from "./SharedUI.jsx";

/**
 * ExpensesPage
 * Props: darkMode
 */
export default function ExpensesPage({ darkMode }) {
  const textColor  = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border     = darkMode ? "#334155" : palette.border;
  const inputBg    = darkMode ? "#0f172a" : palette.bg;
  const cardProps  = { darkMode };

  const [expenses, setExpenses] = useState([]);

  useEffect(() => {
    getExpenses().then(setExpenses).catch(console.error);
  }, []);
  const [form, setForm]         = useState({
    amount: "", category: "Medicines", reason: "", date: "",
  });

  const handleAdd = async () => {
  if (!form.amount || !form.reason) return;
  const payload = {
    ...form,
    amount: Number(form.amount),
    date: form.date || new Date().toISOString().split("T")[0],
  };
  const saved = await addExpense(payload);
  setExpenses((prev) => [saved, ...prev]);
  setForm({ amount: "", category: "Medicines", reason: "", date: "" });
};

  // ── Derived stats ──────────────────────────────────────────────────────────
  const totalSpend = useMemo(
    () => expenses.reduce((s, e) => s + Number(e.amount), 0),
    [expenses]
  );

  const currentMonth = new Date().toISOString().slice(0, 7); // "2026-03"
  const prevMonth    = (() => {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    return d.toISOString().slice(0, 7);
  })();

  const thisMonthSpend = useMemo(
    () => expenses
      .filter((e) => e.date?.startsWith(currentMonth))
      .reduce((s, e) => s + Number(e.amount), 0),
    [expenses]
  );

  const prevMonthSpend = useMemo(
    () => expenses
      .filter((e) => e.date?.startsWith(prevMonth))
      .reduce((s, e) => s + Number(e.amount), 0),
    [expenses]
  );

  const trend = prevMonthSpend === 0
    ? null
    : Math.round(((thisMonthSpend - prevMonthSpend) / prevMonthSpend) * 100);

  // ── Dynamic bar chart — merge static data with new expenses ───────────────
  // REPLACE WITH:
const barData = useMemo(() => {
  const monthMap = {};
  expenses.forEach((e) => {
    if (!e.date) return;
    const month = new Date(e.date).toLocaleString("en-US", { month: "short", year: "2-digit" });
    monthMap[month] = (monthMap[month] || 0) + Number(e.amount);
  });
  return Object.entries(monthMap).map(([month, amount]) => ({ month, amount }));
}, [expenses]);

  // ── Dynamic pie chart data ─────────────────────────────────────────────────
  const pieData = useMemo(() => {
    const catTotals = {};
    expenses.forEach((e) => {
      catTotals[e.category] = (catTotals[e.category] || 0) + Number(e.amount);
    });
    const total = Object.values(catTotals).reduce((a, b) => a + b, 0) || 1;
    const colorMap = {
      "Doctor Visit": palette.primary,
      Medicines:      palette.teal,
      Diagnostics:    palette.purple,
      Emergency:      palette.red,
      Other:          palette.amber,
    };
    return Object.entries(catTotals).map(([name, value]) => ({
      name,
      value: Math.round((value / total) * 100),
      color: colorMap[name] || palette.textMuted,
    }));
  }, [expenses]);

  // ── Category tag color ─────────────────────────────────────────────────────
  const catColor = {
    "Doctor Visit": palette.primary,
    Medicines:      palette.teal,
    Diagnostics:    palette.purple,
    Emergency:      palette.red,
    Other:          palette.amber,
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* ── Charts Row ────────────────────────────────────────────────── */}
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 20 }}>

        {/* Bar Chart */}
        <Card {...cardProps}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: textColor }}>
            💰 Monthly Medical Expenses
          </div>
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={barData}>
              <CartesianGrid strokeDasharray="3 3" stroke={border} />
              <XAxis dataKey="month" tick={{ fontSize: 12, fill: mutedColor }} />
              <YAxis tick={{ fontSize: 12, fill: mutedColor }} />
              <Tooltip formatter={(v) => `₹${v}`} />
              <Bar dataKey="amount" fill={palette.primary} radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        {/* Pie Chart */}
        <Card {...cardProps}>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: textColor }}>
            By Category
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie
                data={pieData}
                cx="50%" cy="50%"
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
          <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 8 }}>
            {pieData.map((c, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                <span style={{
                  width: 10, height: 10, borderRadius: 2,
                  background: c.color, display: "inline-block",
                }} />
                <span style={{ color: textColor }}>{c.name}</span>
                <span style={{ marginLeft: "auto", color: mutedColor }}>{c.value}%</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* ── Total Banner ──────────────────────────────────────────────── */}
      <Card {...cardProps} style={{ borderLeft: `4px solid ${palette.primary}` }}>
        <div style={{ display: "flex", gap: 32, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 12, color: mutedColor, fontWeight: 600 }}>TOTAL SPEND (all time)</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: palette.primary }}>
              ₹{totalSpend.toLocaleString("en-IN")}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: mutedColor, fontWeight: 600 }}>THIS MONTH</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: palette.teal }}>
              ₹{thisMonthSpend.toLocaleString("en-IN")}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: mutedColor, fontWeight: 600 }}>TREND vs LAST MONTH</div>
            <div style={{
              fontSize: 28, fontWeight: 800,
              color: trend === null ? mutedColor : trend > 0 ? palette.red : palette.green,
            }}>
              {trend === null ? "N/A" : trend > 0 ? `+${trend}%` : `${trend}%`}
            </div>
          </div>
        </div>
      </Card>

      {/* ── Add Expense Form ──────────────────────────────────────────── */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: textColor }}>
          ➕ Add New Expense
        </div>
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
          gap: 12,
        }}>
          {[
            { label: "Amount (₹)", key: "amount", type: "number", placeholder: "e.g. 500" },
            { label: "Date",       key: "date",   type: "date"   },
            { label: "Reason",     key: "reason", type: "text",   placeholder: "e.g. Blood test" },
          ].map((f) => (
            <div key={f.key}>
              <div style={{ fontSize: 12, color: mutedColor, marginBottom: 4 }}>{f.label}</div>
              <input
                type={f.type}
                placeholder={f.placeholder}
                value={form[f.key]}
                onChange={(e) => setForm((p) => ({ ...p, [f.key]: e.target.value }))}
                style={{
                  width: "100%", padding: "8px 12px", borderRadius: 8,
                  border: `1px solid ${border}`, background: inputBg,
                  color: textColor, fontSize: 13, boxSizing: "border-box",
                }}
              />
            </div>
          ))}

          {/* Category select */}
          <div>
            <div style={{ fontSize: 12, color: mutedColor, marginBottom: 4 }}>Category</div>
            <select
              value={form.category}
              onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              style={{
                width: "100%", padding: "8px 12px", borderRadius: 8,
                border: `1px solid ${border}`, background: inputBg,
                color: textColor, fontSize: 13,
              }}
            >
              {["Medicines", "Doctor Visit", "Diagnostics", "Emergency", "Other"].map(
                (c) => <option key={c}>{c}</option>
              )}
            </select>
          </div>
        </div>

        <button
          onClick={handleAdd}
          style={{
            marginTop: 16, padding: "10px 24px",
            background: palette.primary, color: "#fff",
            border: "none", borderRadius: 8, fontWeight: 600,
            cursor: "pointer", fontSize: 14,
          }}
        >
          + Add Expense
        </button>
      </Card>

      {/* ── Expense Log ───────────────────────────────────────────────── */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: textColor }}>
          🧾 Expense Log
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {expenses.map((e, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "12px 16px",
                borderRadius: 10,
                background: darkMode ? "#1e293b" : palette.bg,
                borderLeft: `3px solid ${catColor[e.category] || palette.textMuted}`,
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontWeight: 600, fontSize: 13, color: textColor }}>{e.reason}</span>
                <span style={{ fontSize: 11, color: mutedColor }}>{e.date}</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <Tag color={catColor[e.category] || palette.textMuted}>{e.category}</Tag>
                <span style={{ fontWeight: 700, fontSize: 15, color: palette.primary }}>
                  ₹{Number(e.amount).toLocaleString("en-IN")}
                </span>
              </div>
            </div>
          ))}
        </div>
      </Card>

    </div>
  );
}