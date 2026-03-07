import { useState } from "react";
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  palette,
  expenseData,
  expenseCategories,
  initialExpenses,
} from "../data/constants.js";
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

  const [expenses, setExpenses]   = useState(initialExpenses);
  const [form, setForm]           = useState({
    amount: "", category: "Medicines", reason: "", date: "",
  });

  const handleAdd = () => {
    if (!form.amount || !form.reason) return;
    setExpenses((prev) => [
      {
        ...form,
        date: form.date || new Date().toISOString().split("T")[0],
      },
      ...prev,
    ]);
    setForm({ amount: "", category: "Medicines", reason: "", date: "" });
  };

  const totalSpend = expenses.reduce((s, e) => s + Number(e.amount), 0);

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
            <BarChart data={expenseData}>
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
                data={expenseCategories}
                cx="50%" cy="50%"
                outerRadius={65}
                dataKey="value"
                label={({ value }) => `${value}%`}
                labelLine={false}
                fontSize={10}
              >
                {expenseCategories.map((e, i) => (
                  <Cell key={i} fill={e.color} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 8 }}>
            {expenseCategories.map((c, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                <span style={{ width: 10, height: 10, borderRadius: 2, background: c.color, display: "inline-block" }} />
                <span style={{ color: textColor }}>{c.name}</span>
                <span style={{ marginLeft: "auto", color: mutedColor }}>{c.value}%</span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* ── Total Banner ──────────────────────────────────────────────── */}
      <Card
        {...cardProps}
        style={{ borderLeft: `4px solid ${palette.primary}` }}
      >
        <div style={{ display: "flex", gap: 32, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 12, color: mutedColor, fontWeight: 600 }}>TOTAL SPEND (all time)</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: palette.primary }}>
              ₹{totalSpend.toLocaleString("en-IN")}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: mutedColor, fontWeight: 600 }}>THIS MONTH</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: palette.teal }}>₹1,340</div>
          </div>
          <div>
            <div style={{ fontSize: 12, color: mutedColor, fontWeight: 600 }}>TREND</div>
            <div style={{ fontSize: 28, fontWeight: 800, color: palette.red }}>+22%</div>
          </div>
        </div>
      </Card>

      {/* ── Add Expense Form ──────────────────────────────────────────── */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: textColor }}>
          ➕ Add New Expense
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
            gap: 12,
          }}
        >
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

      {/* ── Expense Table ─────────────────────────────────────────────── */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 16, color: textColor }}>
          📋 Expense History
        </div>
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: `2px solid ${border}` }}>
                {["Date", "Amount", "Category", "Reason"].map((h) => (
                  <th
                    key={h}
                    style={{ padding: "8px 12px", textAlign: "left", color: mutedColor, fontWeight: 600 }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {expenses.map((e, i) => (
                <tr key={i} style={{ borderBottom: `1px solid ${border}` }}>
                  <td style={{ padding: "10px 12px", color: textColor }}>{e.date}</td>
                  <td style={{ padding: "10px 12px", color: palette.primary, fontWeight: 700 }}>
                    ₹{Number(e.amount).toLocaleString("en-IN")}
                  </td>
                  <td style={{ padding: "10px 12px" }}>
                    <Tag color={palette.teal}>{e.category}</Tag>
                  </td>
                  <td style={{ padding: "10px 12px", color: textColor }}>{e.reason}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* AI insight banner */}
        <div
          style={{
            marginTop: 16, padding: 12,
            background: palette.amber + "15",
            borderRadius: 8,
            borderLeft: `3px solid ${palette.amber}`,
            fontSize: 13, color: textColor,
          }}
        >
          💡 <strong>Insight:</strong> Most spending on Doctor Visits. Expenses up 22% this month vs last month.
        </div>
      </Card>

    </div>
  );
}
