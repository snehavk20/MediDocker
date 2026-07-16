import { palette } from "../data/constants.js";
import { useEffect, useState } from "react";
import axios from "axios";

import {
  Upload,
  FileText,
  Sparkles,
  Eye,
  Pill,
  Pencil,
  Trash2,
  Save,
  X,
} from "lucide-react";

export default function PrescriptionsPage({ darkMode }) {

  const cardBg = darkMode ? "#111827" : "#ffffff";
  const textColor = darkMode ? "#f1f5f9" : "#0f172a";
  const mutedColor = darkMode ? "#94a3b8" : "#64748b";
  const border = darkMode ? "#1e293b" : "#e2e8f0";

  const [file, setFile] = useState(null);

  const [name, setName] = useState("");

  const [medicines, setMedicines] = useState([]);

  const [extractionConfidence, setExtractionConfidence] = useState(null);

  const [extractionError, setExtractionError] = useState("");

  const [ocrText, setOcrText] = useState("");

  const [loading, setLoading] = useState(false);

  const [list, setList] = useState([]);

  const [selectedImage, setSelectedImage] = useState(null);

  // NEW STATES
  const [editingId, setEditingId] = useState(null);

  const [editName, setEditName] = useState("");

  const token = localStorage.getItem("token");

  // FETCH PRESCRIPTIONS
  const fetchPrescriptions = async () => {

    try {

      const res = await axios.get(
        "http://localhost:5000/api/prescription",
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setList(res.data);

    } catch (err) {

      console.log(err);

    }

  };

  useEffect(() => {

    fetchPrescriptions();

  }, []);

  // UPLOAD
  const handleUpload = async () => {

    if (!file || !name) {

      alert("Please select file and enter name");

      return;

    }

    const formData = new FormData();

    formData.append("file", file);

    formData.append("name", name);

    try {

      await axios.post(
        "http://localhost:5000/api/prescription/upload",
        formData,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setFile(null);

      setName("");

      fetchPrescriptions();

    } catch (err) {

      console.log(err);

      alert("Upload failed");

    }

  };

  // SIMPLIFY / PARSE
  const handleSimplify = async (id) => {

    try {

      setLoading(true);

      setExtractionError("");

      setOcrText("");

      const res = await axios.post(
        `http://localhost:5000/api/prescription/simplify/${id}`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setExtractionError(res.data.error || "");

      setOcrText(res.data.ocrText || "");

      setExtractionConfidence(res.data.confidence ?? null);

      if (res.data.medicines && Array.isArray(res.data.medicines)) {

        setMedicines(res.data.medicines);

      } else if (res.data.simplified) {

        let raw = res.data.simplified;

        raw = raw.replace(/```json|```/g, "").trim();

        const parsed = JSON.parse(raw);

        setMedicines(
          parsed.map((m) => ({
            medicine: m.Medicine || m.medicine,
            genericName: m.GenericName || m.genericName || "",
            dosage: m.Dosage || m.dosage || "",
            frequency: m.Frequency || m.frequency || "",
            purpose: m.Category || m.purpose || "",
          }))
        );

      } else {

        setMedicines([]);

      }

      fetchPrescriptions();

      setLoading(false);

    } catch (err) {

      console.log(err);

      setLoading(false);

      const message =
        err.response?.data?.error ||
        err.response?.data?.detail ||
        err.message ||
        "Simplify failed";

      setExtractionError(message);

      setMedicines([]);

      setExtractionConfidence(null);

      alert(message);

    }

  };

  // DELETE
  const handleDelete = async (id) => {

    const confirmDelete = window.confirm(
      "Delete this prescription?"
    );

    if (!confirmDelete) return;

    try {

      await axios.delete(
        `http://localhost:5000/api/prescription/${id}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      fetchPrescriptions();

    } catch (err) {

      console.log(err);

      alert("Delete failed");

    }

  };

  // EDIT SAVE
  const handleEditSave = async (id) => {

    if (!editName.trim()) {

      alert("Prescription name required");

      return;

    }

    try {

      await axios.put(
        `http://localhost:5000/api/prescription/${id}`,
        {
          name: editName,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setEditingId(null);

      setEditName("");

      fetchPrescriptions();

    } catch (err) {

      console.log(err);

      alert("Update failed");

    }

  };

  // BUTTON STYLE
  const buttonStyle = {
    border: "none",
    borderRadius: 10,
    padding: "10px 18px",
    color: "#fff",
    fontWeight: 600,
    cursor: "pointer",
    transition: "0.2s",
  };

  return (

    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 20,
        paddingBottom: 20,
      }}
    >

      {/* HEADER */}
      <div>

        <h1
          style={{
            color: textColor,
            fontSize: 28,
            fontWeight: 700,
            marginBottom: 5,
          }}
        >
          Prescription Simplifier
        </h1>

        <p
          style={{
            color: mutedColor,
            fontSize: 14,
          }}
        >
          Upload and simplify prescriptions
        </p>

      </div>

      {/* UPLOAD SECTION */}
      <div
        style={{
          background: cardBg,
          border: `1px solid ${border}`,
          borderRadius: 20,
          padding: 24,
        }}
      >

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 20,
          }}
        >

          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              background:
                "linear-gradient(135deg,#2563eb,#06b6d4)",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Upload size={18} color="#fff" />
          </div>

          <div>

            <div
              style={{
                color: textColor,
                fontSize: 18,
                fontWeight: 700,
              }}
            >
              Upload Prescription
            </div>

            <div
              style={{
                color: mutedColor,
                fontSize: 13,
              }}
            >
              Add prescription image for medicine extraction
            </div>

          </div>

        </div>

        <input
          type="text"
          placeholder="Prescription Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          style={{
            width: "100%",
            padding: 14,
            borderRadius: 12,
            border: `1px solid ${border}`,
            background: darkMode ? "#0f172a" : "#f8fafc",
            color: textColor,
            outline: "none",
            marginBottom: 16,
            fontSize: 14,
          }}
        />

        <div
          style={{
            display: "flex",
            gap: 12,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >

          {/* FILE BUTTON */}
          <label
            style={{
              background: darkMode ? "#1e293b" : "#eef2ff",
              border: `1px solid ${border}`,
              padding: "10px 16px",
              borderRadius: 10,
              cursor: "pointer",
              color: textColor,
              fontWeight: 500,
            }}
          >

            Choose File

            <input
              type="file"
              hidden
              onChange={(e) =>
                setFile(e.target.files[0])
              }
            />

          </label>

          {/* UPLOAD BUTTON */}
          <button
            onClick={handleUpload}
            style={{
              ...buttonStyle,
              background:
                "linear-gradient(135deg,#2563eb,#06b6d4)",
            }}
          >
            Upload
          </button>

          {file && (

            <span
              style={{
                color: mutedColor,
                fontSize: 13,
              }}
            >
              {file.name}
            </span>

          )}

        </div>

      </div>

      {/* PRESCRIPTION LIST */}
      <div
        style={{
          background: cardBg,
          border: `1px solid ${border}`,
          borderRadius: 20,
          padding: 24,
        }}
      >

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            marginBottom: 18,
          }}
        >

          <FileText size={20} color="#06b6d4" />

          <div
            style={{
              color: textColor,
              fontSize: 18,
              fontWeight: 700,
            }}
          >
            My Prescriptions
          </div>

        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >

          {list.map((p) => (

            <div
              key={p._id}
              style={{
                padding: 18,
                borderRadius: 16,
                border: `1px solid ${border}`,
                background:
                  darkMode ? "#0f172a" : "#f8fafc",
              }}
            >

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                }}
              >

                <div
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 10,
                    background:
                      "linear-gradient(135deg,#06b6d4,#2563eb)",
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                  }}
                >
                  <Pill size={16} color="#fff" />
                </div>

                <div>

                  {editingId === p._id ? (

                    <input
                      value={editName}
                      onChange={(e) =>
                        setEditName(e.target.value)
                      }
                      style={{
                        padding: 8,
                        borderRadius: 8,
                        border: `1px solid ${border}`,
                        background:
                          darkMode
                            ? "#1e293b"
                            : "#fff",
                        color: textColor,
                        outline: "none",
                        fontSize: 14,
                      }}
                    />

                  ) : (

                    <div
                      style={{
                        color: textColor,
                        fontWeight: 700,
                        fontSize: 16,
                      }}
                    >
                      {p.name}
                    </div>

                  )}

                  <div
                    style={{
                      color: mutedColor,
                      fontSize: 12,
                    }}
                  >
                    Prescription Record
                  </div>

                </div>

              </div>

              {/* BUTTONS */}
              <div
                style={{
                  display: "flex",
                  gap: 10,
                  marginTop: 16,
                  flexWrap: "wrap",
                }}
              >

                {/* VIEW */}
                <button
                  onClick={() =>
                    setSelectedImage(p.imageUrl)
                  }
                  style={{
                    ...buttonStyle,
                    background:
                      "linear-gradient(135deg,#14b8a6,#06b6d4)",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Eye size={15} />
                  View
                </button>

                {/* SIMPLIFY */}
                <button
                  onClick={() =>
                    handleSimplify(p._id)
                  }
                  style={{
                    ...buttonStyle,
                    background:
                      "linear-gradient(135deg,#2563eb,#7c3aed)",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Sparkles size={15} />
                  Simplify
                </button>

                {/* EDIT */}
                {editingId === p._id ? (

                  <>
                    <button
                      onClick={() =>
                        handleEditSave(p._id)
                      }
                      style={{
                        ...buttonStyle,
                        background:
                          "linear-gradient(135deg,#16a34a,#22c55e)",
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <Save size={15} />
                      Save
                    </button>

                    <button
                      onClick={() => {

                        setEditingId(null);

                        setEditName("");

                      }}
                      style={{
                        ...buttonStyle,
                        background:
                          "linear-gradient(135deg,#64748b,#475569)",
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <X size={15} />
                      Cancel
                    </button>
                  </>

                ) : (

                  <button
                    onClick={() => {

                      setEditingId(p._id);

                      setEditName(p.name);

                    }}
                    style={{
                      ...buttonStyle,
                      background:
                        "linear-gradient(135deg,#f59e0b,#f97316)",
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Pencil size={15} />
                    Edit
                  </button>

                )}

                {/* DELETE */}
                <button
                  onClick={() =>
                    handleDelete(p._id)
                  }
                  style={{
                    ...buttonStyle,
                    background:
                      "linear-gradient(135deg,#ef4444,#dc2626)",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <Trash2 size={15} />
                  Delete
                </button>

              </div>

            </div>

          ))}

        </div>

      </div>

      {/* LOADING */}
      {loading && (

        <div
          style={{
            background: cardBg,
            border: `1px solid ${border}`,
            borderRadius: 18,
            padding: 20,
            textAlign: "center",
            color: textColor,
            fontWeight: 600,
          }}
        >
          Analyzing Prescription...
        </div>

      )}

      {/* EXTRACTION STATUS */}
      {!loading &&
        (extractionError || ocrText || extractionConfidence !== null) &&
        medicines.length === 0 && (

        <div
          style={{
            background: cardBg,
            border: `1px solid ${border}`,
            borderRadius: 20,
            padding: 24,
          }}
        >

          <div
            style={{
              color: textColor,
              fontSize: 18,
              fontWeight: 700,
              marginBottom: 10,
            }}
          >
            Extraction Result
          </div>

          {extractionConfidence !== null && (

            <div
              style={{
                color: mutedColor,
                fontSize: 14,
                marginBottom: 10,
              }}
            >
              Confidence: {extractionConfidence}%
            </div>

          )}

          {extractionError && (

            <div
              style={{
                color: "#dc2626",
                background: "rgba(239,68,68,0.12)",
                borderRadius: 10,
                padding: 12,
                marginBottom: 12,
                fontSize: 14,
              }}
            >
              {extractionError}
            </div>

          )}

          {ocrText && (

            <pre
              style={{
                color: textColor,
                background: darkMode ? "#020617" : "#f8fafc",
                border: `1px solid ${border}`,
                borderRadius: 10,
                padding: 12,
                whiteSpace: "pre-wrap",
                overflowX: "auto",
                fontSize: 13,
                margin: 0,
              }}
            >
              {ocrText}
            </pre>

          )}

        </div>

      )}

      {/* TABLE */}
      {medicines.length > 0 && (

        <div
          style={{
            background: cardBg,
            border: `1px solid ${border}`,
            borderRadius: 20,
            padding: 24,
          }}
        >

          <div
            style={{
              color: textColor,
              fontSize: 18,
              fontWeight: 700,
              marginBottom: 18,
              display: "flex",
              alignItems: "center",
              gap: 12,
            }}
          >
            Simplified Prescription
            {extractionConfidence !== null && (
              <span
                style={{
                  fontSize: 13,
                  fontWeight: 600,
                  padding: "4px 10px",
                  borderRadius: 8,
                  background:
                    extractionConfidence >= 80
                      ? "rgba(34,197,94,0.15)"
                      : extractionConfidence >= 60
                        ? "rgba(245,158,11,0.15)"
                        : "rgba(239,68,68,0.15)",
                  color:
                    extractionConfidence >= 80
                      ? "#16a34a"
                      : extractionConfidence >= 60
                        ? "#d97706"
                        : "#dc2626",
                }}
              >
                {extractionConfidence}% confidence
              </span>
            )}
          </div>

          <div style={{ overflowX: "auto" }}>

            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
              }}
            >

              <thead>

                <tr
                  style={{
                    background:
                      darkMode
                        ? "#0f172a"
                        : "#f1f5f9",
                  }}
                >

                  <th
                    style={{
                      padding: 14,
                      textAlign: "left",
                      color: textColor,
                    }}
                  >
                    Medicine
                  </th>

                  <th
                    style={{
                      padding: 14,
                      textAlign: "left",
                      color: textColor,
                    }}
                  >
                    Generic Name
                  </th>

                  <th
                    style={{
                      padding: 14,
                      textAlign: "left",
                      color: textColor,
                    }}
                  >
                    Dosage
                  </th>

                  <th
                    style={{
                      padding: 14,
                      textAlign: "left",
                      color: textColor,
                    }}
                  >
                    Frequency
                  </th>

                  <th
                    style={{
                      padding: 14,
                      textAlign: "left",
                      color: textColor,
                    }}
                  >
                    Purpose
                  </th>

                </tr>

              </thead>

              <tbody>

                {medicines.map((m, i) => (

                  <tr
                    key={i}
                    style={{
                      borderBottom:
                        `1px solid ${border}`,
                    }}
                  >

                    <td
                      style={{
                        padding: 14,
                        color: textColor,
                      }}
                    >
                      {m.medicine || m.Medicine}
                    </td>

                    <td
                      style={{
                        padding: 14,
                        color: mutedColor,
                      }}
                    >
                      {m.genericName || m.GenericName || "—"}
                    </td>

                    <td
                      style={{
                        padding: 14,
                        color: mutedColor,
                      }}
                    >
                      {m.dosage || m.Dosage}
                    </td>

                    <td
                      style={{
                        padding: 14,
                        color: mutedColor,
                      }}
                    >
                      {m.frequency || m.Frequency || "—"}
                    </td>

                    <td
                      style={{
                        padding: 14,
                        color: mutedColor,
                      }}
                    >
                      {m.purpose || m.Category}
                    </td>

                  </tr>

                ))}

              </tbody>

            </table>

          </div>

        </div>

      )}

      {/* IMAGE MODAL */}
      {selectedImage && (

        <div
          onClick={() =>
            setSelectedImage(null)
          }
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.75)",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            zIndex: 999,
          }}
        >

          <img
            src={`http://localhost:5000/${selectedImage}`}
            alt=""
            style={{
              maxWidth: "85%",
              maxHeight: "85%",
              borderRadius: 14,
            }}
          />

        </div>

      )}

    </div>

  );
}
