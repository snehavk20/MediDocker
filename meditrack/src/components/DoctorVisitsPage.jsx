import {
  useState,
  useEffect,
} from "react";

import { palette }
from "../data/constants.js";

import {
  getDoctorVisits,
  addDoctorVisit,
} from "../data/api.js";

import {
  Card,
  Tag,
} from "./SharedUI.jsx";


export default function DoctorVisitsPage({
  darkMode,
}) {

  /* COLORS */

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


  /* STATES */

  const [visits, setVisits] =
    useState([]);

  const [form, setForm] =
    useState({

      doctor: "",

      hospital: "",

      reason: "",

      date: "",
    });


  /* FETCH VISITS */

  useEffect(() => {

    getDoctorVisits()
      .then(setVisits)
      .catch(console.error);

  }, []);


  /* ADD VISIT */

  const handleAdd = async () => {

    if (
      !form.doctor ||
      !form.hospital ||
      !form.reason
    ) {
      alert(
        "Please fill all fields"
      );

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

      const saved =
        await addDoctorVisit(payload);

      setVisits((prev) => [
        saved,
        ...prev,
      ]);

      // RESET FORM

      setForm({

        doctor: "",

        hospital: "",

        reason: "",

        date: "",
      });

    } catch (error) {

      console.log(error);

      alert(
        "Error saving visit"
      );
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

      {/* ADD VISIT */}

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

          {/* DOCTOR */}

          <div>

            <div
              style={{
                fontSize: 12,
                color: mutedColor,
                marginBottom: 6,
              }}
            >
              Doctor Name
            </div>

            <input
              type="text"

              placeholder="Dr. Sharma"

              value={form.doctor}

              onChange={(e) =>
                setForm((prev) => ({

                  ...prev,

                  doctor:
                    e.target.value,
                }))
              }

              style={{
                width: "100%",

                padding:
                  "10px 12px",

                borderRadius: 8,

                border:
                  `1px solid ${border}`,

                background:
                  inputBg,

                color: textColor,

                fontSize: 13,

                boxSizing:
                  "border-box",
              }}
            />

          </div>


          {/* HOSPITAL */}

          <div>

            <div
              style={{
                fontSize: 12,
                color: mutedColor,
                marginBottom: 6,
              }}
            >
              Hospital Name
            </div>

            <input
              type="text"

              placeholder="Apollo Hospital"

              value={form.hospital}

              onChange={(e) =>
                setForm((prev) => ({

                  ...prev,

                  hospital:
                    e.target.value,
                }))
              }

              style={{
                width: "100%",

                padding:
                  "10px 12px",

                borderRadius: 8,

                border:
                  `1px solid ${border}`,

                background:
                  inputBg,

                color: textColor,

                fontSize: 13,

                boxSizing:
                  "border-box",
              }}
            />

          </div>


          {/* REASON */}

          <div>

            <div
              style={{
                fontSize: 12,
                color: mutedColor,
                marginBottom: 6,
              }}
            >
              Reason
            </div>

            <input
              type="text"

              placeholder="Fever / Diabetes / Checkup"

              value={form.reason}

              onChange={(e) =>
                setForm((prev) => ({

                  ...prev,

                  reason:
                    e.target.value,
                }))
              }

              style={{
                width: "100%",

                padding:
                  "10px 12px",

                borderRadius: 8,

                border:
                  `1px solid ${border}`,

                background:
                  inputBg,

                color: textColor,

                fontSize: 13,

                boxSizing:
                  "border-box",
              }}
            />

          </div>


          {/* DATE */}

          <div>

            <div
              style={{
                fontSize: 12,
                color: mutedColor,
                marginBottom: 6,
              }}
            >
              Visit Date
            </div>

            <input
              type="date"

              value={form.date}

              onChange={(e) =>
                setForm((prev) => ({

                  ...prev,

                  date:
                    e.target.value,
                }))
              }

              style={{
                width: "100%",

                padding:
                  "10px 12px",

                borderRadius: 8,

                border:
                  `1px solid ${border}`,

                background:
                  inputBg,

                color: textColor,

                fontSize: 13,

                boxSizing:
                  "border-box",
              }}
            />

          </div>

        </div>


        {/* BUTTON */}

        <button
          onClick={handleAdd}

          style={{
            marginTop: 18,

            padding:
              "10px 24px",

            background:
              palette.primary,

            color: "#fff",

            border: "none",

            borderRadius: 8,

            fontWeight: 600,

            cursor: "pointer",

            fontSize: 14,
          }}
        >
          + Save Visit
        </button>

      </Card>


      {/* VISIT HISTORY */}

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
                      fontSize: 14,
                    }}
                  >
                    👨‍⚕️ {v.doctor}
                  </div>

                  <div
                    style={{
                      color: mutedColor,
                      fontSize: 12,
                      marginTop: 4,
                    }}
                  >
                    🏥 {v.hospital}
                  </div>

                  <div
                    style={{
                      color: mutedColor,
                      fontSize: 12,
                      marginTop: 2,
                    }}
                  >
                    📅 {v.date}
                  </div>

                </div>

                <Tag color={palette.primary}>
                  {v.reason}
                </Tag>

              </div>

            ))
          }

        </div>

      </Card>

    </div>
  );
}