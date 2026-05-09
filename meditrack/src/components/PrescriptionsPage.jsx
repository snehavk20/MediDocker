import { palette } from "../data/constants.js";
import { Card } from "./SharedUI.jsx";
import { useState } from "react";
import axios from "axios";

/**
 * PrescriptionsPage
 * Props: darkMode
 */

export default function PrescriptionsPage({ darkMode }) {

  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border = darkMode ? "#334155" : palette.border;

  const cardProps = { darkMode };

  // ── STATES ─────────────────────────────────────────────
  const [file, setFile] = useState(null);

  const [medicines, setMedicines] = useState([]);

  const [loading, setLoading] = useState(false);


  // ── HANDLE SIMPLIFY ────────────────────────────────────
  const handleSimplify = async () => {

    if (!file) {
      alert("Please choose a prescription file");
      return;
    }

    const formData = new FormData();

    formData.append("file", file);

    try {

      setLoading(true);

      const response = await axios.post(
        "http://localhost:5000/api/prescription/simplify",
        formData
      );

      let parsed = [];

try {
  let raw = response.data.simplified;

  raw = raw.replace(/```json|```/g, "").trim();

  parsed = JSON.parse(raw);

} catch (err) {
  console.log("JSON PARSE ERROR:", err);
  parsed = [];
}

setMedicines(parsed);

      setMedicines(parsed);

      setLoading(false);

    } catch (error) {

      console.log(error);

      alert("Error simplifying prescription");

      setLoading(false);
    }
  };


  return (

    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* ── Upload Card ───────────────────────────────────── */}

      <Card
        {...cardProps}
        style={{
          border: `2px dashed ${border}`,
          textAlign: "center",
          padding: 40,
        }}
      >

        <div style={{ fontSize: 48 }}>📄</div>

        <div
          style={{
            fontWeight: 700,
            fontSize: 18,
            color: textColor,
            marginTop: 12,
          }}
        >
          Upload Prescription
        </div>

        <div
          style={{
            color: mutedColor,
            fontSize: 13,
            marginTop: 4,
          }}
        >
          Drag & drop or click to upload (JPG, PNG, PDF)
        </div>

        {/* FILE NAME */}
        {
          file && (
            <div
              style={{
                marginTop: 12,
                color: palette.primary,
                fontWeight: 600,
              }}
            >
              Selected File: {file.name}
            </div>
          )
        }

        {/* BUTTONS */}
        <div
          style={{
            marginTop: 16,
            display: "flex",
            justifyContent: "center",
            gap: 12,
          }}
        >

          {/* CHOOSE FILE */}
          <label
            style={{
              padding: "10px 24px",
              background: palette.primary,
              color: "#fff",
              borderRadius: 8,
              cursor: "pointer",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            📁 Choose File

            <input
              type="file"
              hidden
              onChange={(e) => setFile(e.target.files[0])}
            />
          </label>


          {/* SIMPLIFY BUTTON */}
          <button
            onClick={handleSimplify}
            style={{
              padding: "10px 24px",
              background: palette.teal,
              color: "#fff",
              border: "none",
              borderRadius: 8,
              fontWeight: 600,
              cursor: "pointer",
              fontSize: 14,
            }}
          >
            ✨ Simplify & Analyze
          </button>

        </div>

      </Card>


      {/* ── LOADING ──────────────────────────────────────── */}

      {
        loading && (
          <Card {...cardProps}>
            <div
              style={{
                textAlign: "center",
                fontWeight: 600,
                color: palette.primary,
              }}
            >
              Analyzing Prescription...
            </div>
          </Card>
        )
      }


      {/* ── SIMPLIFIED TABLE ─────────────────────────────── */}

      <Card {...cardProps}>

        <div
          style={{
            fontWeight: 700,
            fontSize: 16,
            marginBottom: 16,
            color: textColor,
          }}
        >
          💊 Simplified Prescription
        </div>

        <div style={{ overflowX: "auto" }}>

          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: 13,
            }}
          >

            <thead>

              <tr
                style={{
                  background: palette.primary + "10",
                  borderBottom: `2px solid ${border}`,
                }}
              >

                {
                  [
                    "Medicine",
                    "Dosage",
                    "Category",,
                  ].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: "10px 14px",
                        textAlign: "left",
                        color: palette.primary,
                        fontWeight: 700,
                      }}
                    >
                      {h}
                    </th>

                  ))
                }

              </tr>

            </thead>


            <tbody>

              {
                medicines.map((med, index) => (

                  <tr
                    key={index}
                    style={{
                      borderBottom: `1px solid ${border}`,
                    }}
                  >

                    <td style={{ padding: "12px" }}>{med.Medicine}</td>

                    <td style={{ padding: "12px" }}>{med.Dosage}</td>

                    <td style={{ padding: "12px" }}>{med.Category}</td>

                  </tr>

                ))
              }

            </tbody>

          </table>

        </div>

      </Card>

    </div>
  );
}