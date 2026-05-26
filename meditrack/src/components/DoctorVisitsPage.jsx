import {
  useState,
  useEffect,
} from "react";

import { palette }
from "../data/constants.js";

import {
  getDoctorVisits,
  addDoctorVisit,
  updateDoctorVisit,
  deleteDoctorVisit,
} from "../data/api.js";

import {
  Card,
  Tag,
} from "./SharedUI.jsx";


export default function DoctorVisitsPage({
  darkMode,
}) {

  const textColor =
    darkMode
      ? "#e2e8f0"
      : palette.text;

  const mutedColor =
    darkMode
      ? "#94a3b8"
      : palette.textMuted;

  const border =
    darkMode
      ? "#334155"
      : palette.border;

  const bgLight =
    darkMode
      ? "#0f172a"
      : palette.bg;

  const inputBg =
    darkMode
      ? "#020617"
      : "#ffffff";

  const cardProps = { darkMode };

  const [visits, setVisits] =
    useState([]);

  const [editingId, setEditingId] =
    useState(null);

const [form, setForm] = useState({
  doctor: "",
  doctorPhone: "",
  hospital: "",
  hospitalPhone: "",
  reason: "",
  date: "",
});

  useEffect(() => {

    getDoctorVisits()
      .then(setVisits)
      .catch(console.error);

  }, []);


  const handleAdd = async () => {

    if (
      !form.doctor ||
      !form.hospital ||
      !form.reason
    ) {

      alert("Please fill all fields");

      return;
    }

    try {

      const payload = {

        ...form,

        date:
          form.date ||
          new Date()
            .toISOString()
            .split("T")[0],
      };

      if (editingId) {

        const updated =
          await updateDoctorVisit(
            editingId,
            payload
          );

        setVisits((prev) =>
          prev.map((v) =>
            v._id === editingId
              ? updated
              : v
          )
        );

        setEditingId(null);

      } else {

        const saved =
          await addDoctorVisit(payload);

        setVisits((prev) => [
          saved,
          ...prev,
        ]);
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

    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >

      <Card {...cardProps}>

        <div
          style={{
            fontWeight: 700,
            fontSize: 16,
            marginBottom: 18,
            color: textColor,
          }}
        >
          ➕ Log Doctor Visit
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
              setForm((prev) => ({
                ...prev,
                doctor: e.target.value,
              }))
            }
          />

          <input
            type="text"
            placeholder="Hospital"
            value={form.hospital}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                hospital: e.target.value,
              }))
            }
          />
          
          <input
  placeholder="Doctor Contact No."
  value={form.doctorPhone}
  onChange={(e) =>
    setForm({
      ...form,
      doctorPhone: e.target.value,
    })
  }
/>

          <input
  placeholder="Hospital Contact No."
  value={form.hospitalPhone}
  onChange={(e) =>
    setForm({
      ...form,
      hospitalPhone: e.target.value,
    })
  }
/>


          <input
            type="text"
            placeholder="Reason"
            value={form.reason}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                reason: e.target.value,
              }))
            }
          />

          <input
            type="date"
            value={form.date}
            onChange={(e) =>
              setForm((prev) => ({
                ...prev,
                date: e.target.value,
              }))
            }
          />

        </div>

        <button
          onClick={handleAdd}
          style={{
            marginTop: 18,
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
          {editingId
            ? "Update Visit"
            : "+ Save Visit"}
        </button>

      </Card>


      <Card {...cardProps}>

        <div
          style={{
            fontWeight: 700,
            fontSize: 16,
            marginBottom: 18,
            color: textColor,
          }}
        >
          🩺 Visit History
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >

          {
            visits.map((v, i) => (

              <div
                key={i}

                style={{
                  padding: 16,

                  background:
                    bgLight,

                  borderRadius: 12,

                  display: "flex",

                  justifyContent:
                    "space-between",

                  alignItems: "center",

                  flexWrap: "wrap",

                  gap: 10,

                  borderLeft:
                    `4px solid ${palette.primary}`,
                }}
              >

                <div>

                  <div
                    style={{
                      fontWeight: 700,
                      color: textColor,
                    }}
                  >
                    👨‍⚕️ {v.doctor}
                  </div>

                  <div
                    style={{
                      color: mutedColor,
                    }}
                  >
                    🏥 {v.hospital}
                  </div>

                  <div
                    style={{
                      color: mutedColor,
                    }}
                  >
                    📅 {v.date}
                  </div>

                  <div
  style={{
    color: mutedColor,
    marginTop: 4,
  }}
>
  📞 Doctor: {v.doctorPhone || "N/A"}
</div>

<div
  style={{
    color: mutedColor,
  }}
>
  ☎️ Hospital: {v.hospitalPhone || "N/A"}
</div>

                </div>

                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                  }}
                >

                  <Tag color={palette.primary}>
                    {v.reason}
                  </Tag>

                  <button
                    onClick={() => {

                      setEditingId(v._id);

                     setForm({

  doctor: v.doctor,

  doctorPhone:
    v.doctorPhone || "",

  hospital: v.hospital,

  hospitalPhone:
    v.hospitalPhone || "",

  reason: v.reason,

  date: v.date,
});
                    }}
                  >

                    Edit
                  </button>

                  <button
                    onClick={async () => {

                      await deleteDoctorVisit(v._id);

                      setVisits((prev) =>
                        prev.filter(
                          (x) => x._id !== v._id
                        )
                      );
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