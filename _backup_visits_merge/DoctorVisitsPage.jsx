import Icon from "./Icon.jsx";
import { useState, useEffect } from "react";

import { palette } from "../data/constants.js";

import {
  getDoctorVisits,
  addDoctorVisit,
  updateDoctorVisit,
  deleteDoctorVisit,
} from "../data/api.js";

import { Card, Tag } from "./SharedUI.jsx";

export default function DoctorVisitsPage({ darkMode }) {
  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border = darkMode ? "#253650" : palette.border;
  const bgLight = darkMode ? "#0b1522" : palette.bg;

  const cardProps = { darkMode };

  const [visits, setVisits] = useState([]);
  const [editingId, setEditingId] = useState(null);

  const [form, setForm] = useState({
    doctor: "",
    doctorPhone: "",
    hospital: "",
    hospitalPhone: "",
    reason: "",
    date: "",
  });

  useEffect(() => {
    getDoctorVisits().then(setVisits).catch(console.error);
  }, []);

  const handleAdd = async () => {
    if (!form.doctor || !form.hospital || !form.reason) {
      alert("Please fill all fields");
      return;
    }

    try {
      const payload = {
        ...form,
        date:
          form.date ||
          new Date().toISOString().split("T")[0],
      };

      if (editingId) {
        const updated = await updateDoctorVisit(
          editingId,
          payload
        );

        setVisits((prev) =>
          prev.map((v) =>
            v._id === editingId ? updated : v
          )
        );

        setEditingId(null);
      } else {
        const saved = await addDoctorVisit(payload);
        setVisits((prev) => [saved, ...prev]);
      }

      setForm({
        doctor: "",
        doctorPhone: "",
        hospital: "",
        hospitalPhone: "",
        reason: "",
        date: "",
      });
    } catch (error) {
      console.log(error);
      alert("Error saving visit");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      
      {/* FORM */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 18, color: textColor }}>
          Log Doctor Visit
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(220px, 1fr))",
            gap: 14,
          }}
        >
          <input
            type="text"
            placeholder="Doctor"
            value={form.doctor}
            onChange={(e) =>
              setForm((p) => ({ ...p, doctor: e.target.value }))
            }
            style={inputStyle(darkMode)}
          />

          <input
            type="text"
            placeholder="Hospital"
            value={form.hospital}
            onChange={(e) =>
              setForm((p) => ({ ...p, hospital: e.target.value }))
            }
            style={inputStyle(darkMode)}
          />

          <input
            placeholder="Doctor Contact No."
            value={form.doctorPhone}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                doctorPhone: e.target.value,
              }))
            }
            style={inputStyle(darkMode)}
          />

          <input
            placeholder="Hospital Contact No."
            value={form.hospitalPhone}
            onChange={(e) =>
              setForm((p) => ({
                ...p,
                hospitalPhone: e.target.value,
              }))
            }
            style={inputStyle(darkMode)}
          />

          <input
            type="text"
            placeholder="Reason"
            value={form.reason}
            onChange={(e) =>
              setForm((p) => ({ ...p, reason: e.target.value }))
            }
            style={inputStyle(darkMode)}
          />

          <input
            type="date"
            value={form.date}
            onChange={(e) =>
              setForm((p) => ({ ...p, date: e.target.value }))
            }
            style={inputStyle(darkMode)}
          />
        </div>

        <button
          onClick={handleAdd}
          style={{
            marginTop: 18,
            padding: "12px 22px",
            background: `${palette.primary}`,
            color: "#fff",
            border: "none",
            borderRadius: 12,
            fontWeight: 700,
            cursor: "pointer",
            fontSize: 14,
            boxShadow: "0 1px 2px rgba(16,24,40,0.08)",
          }}
        >
          {editingId ? "Update Visit" : "+ Save Visit"}
        </button>
      </Card>

      {/* LIST */}
      <Card {...cardProps}>
        <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 18, color: textColor }}>
          Visit History
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {visits.map((v, i) => (
            <div
              key={i}
              style={{
                padding: 16,
                background: bgLight,
                borderRadius: 12,
                display: "flex",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 10,
                borderLeft: `4px solid ${palette.primary}`,
              }}
            >
              <div style={{ display: "grid", gap: 6 }}>
                <div style={{ fontWeight: 700, fontSize: 15, color: textColor }}>
                  {v.doctor}
                  {v.reason && (
                    <span style={{ fontWeight: 500, color: mutedColor }}> · {v.reason}</span>
                  )}
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 18px", fontSize: 13, color: mutedColor }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Icon name="Building2" size={14} /> {v.hospital}
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Icon name="CalendarDays" size={14} /> {v.date}
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Icon name="Phone" size={14} /> Doctor: {v.doctorPhone || "N/A"}
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <Icon name="Phone" size={14} /> Hospital: {v.hospitalPhone || "N/A"}
                  </span>
                </div>
              </div>

              {/* FIXED BUTTONS */}
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                
                {/* EDIT */}
                <button
                  onClick={() => {
                    setEditingId(v._id);
                    setForm(v);
                  }}
                  style={actionBtnBlue()}
                >
                  Edit
                </button>

                {/* DELETE */}
                <button
                  onClick={async () => {
                    await deleteDoctorVisit(v._id);
                    setVisits((prev) =>
                      prev.filter((x) => x._id !== v._id)
                    );
                  }}
                  style={actionBtnRed()}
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

/* ───────── INPUT STYLE ───────── */

const inputStyle = (dark) => ({
  width: "100%",
  padding: "12px 14px",
  borderRadius: 12,
  fontSize: 14,
  border: dark
    ? "1px solid #253650"
    : "1px solid #d1d5db",
  background: dark ? "#0b1522" : "#fff",
  color: dark ? "#e2e8f0" : "#111827",
  outline: "none",
});

/* ───────── BUTTONS (FIXED) ───────── */

const actionBtnBlue = () => ({
  padding: "6px 12px",
  borderRadius: 999,
  border: "none",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
  color: "#fff",
  background: "#1f5fad",
  boxShadow: "0 1px 2px rgba(16,24,40,0.08)",
});

const actionBtnRed = () => ({
  padding: "6px 12px",
  borderRadius: 999,
  border: "none",
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
  color: "#fff",
  background: "#b42318",
  boxShadow: "0 1px 2px rgba(16,24,40,0.08)",
});