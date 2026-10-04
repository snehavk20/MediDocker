import { palette } from "../data/constants.js";
import { useEffect, useState } from "react";
import axios from "axios";
import PrescriptionShareCard from "./PrescriptionShareCard.jsx";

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
  Share2,
  RefreshCw,
  AlertTriangle,
} from "lucide-react";

const STATUS_BADGE = {
  rxnorm: { label: "RxNorm verified", color: "#18794e", bg: "rgba(34,197,94,0.15)" },
  known: { label: "Known medicine", color: "#1f5fad", bg: "rgba(37,99,235,0.15)" },
  unverified: { label: "Not verified", color: "#b42318", bg: "rgba(239,68,68,0.15)" },
};

const confidenceStyle = (c) => ({
  background:
    c >= 80 ? "rgba(34,197,94,0.15)" : c >= 60 ? "rgba(245,158,11,0.15)" : "rgba(239,68,68,0.15)",
  color: c >= 80 ? "#18794e" : c >= 60 ? "#b25e09" : "#b42318",
});

export default function PrescriptionsPage({ darkMode }) {

  const cardBg = darkMode ? "#111827" : "#ffffff";
  const textColor = darkMode ? "#f1f5f9" : "#0b1522";
  const mutedColor = darkMode ? "#94a3b8" : "#64748b";
  const border = darkMode ? "#152235" : "#e2e8f0";

  const [file, setFile] = useState(null);

  const [name, setName] = useState("");

  const [medicines, setMedicines] = useState([]);

  const [extractionConfidence, setExtractionConfidence] = useState(null);

  const [extractionError, setExtractionError] = useState("");

  const [ocrText, setOcrText] = useState("");

  const [loading, setLoading] = useState(false);

  const [list, setList] = useState([]);

  const [selectedImage, setSelectedImage] = useState(null); // object URL of the decrypted image

  // prescription whose result is shown (for re-read + share card)
  const [active, setActive] = useState(null);

  const [showShare, setShowShare] = useState(false);

  // NEW STATES
  const [editingId, setEditingId] = useState(null);

  const [editName, setEditName] = useState("");

  const token = localStorage.getItem("token");

  // Prescription images are stored encrypted; the server decrypts them only
  // for their owner, so fetch with the login token and show a temporary URL.
  const openPrescriptionImage = async (id) => {
    try {
      const res = await axios.get(
        `http://localhost:5000/api/prescription/view/${id}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          responseType: "blob",
        }
      );
      setSelectedImage(URL.createObjectURL(res.data));
    } catch (err) {
      console.log("VIEW PRESCRIPTION ERROR:", err);
      alert("Unable to open this prescription image");
    }
  };

  const closePrescriptionImage = () => {
    if (selectedImage) URL.revokeObjectURL(selectedImage);
    setSelectedImage(null);
  };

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
  // force = true re-reads the image instead of using the saved result
  const handleSimplify = async (prescription, force = false) => {

    const id = prescription._id;

    try {

      setLoading(true);

      setActive(prescription);

      setMedicines([]);

      setExtractionError("");

      setOcrText("");

      const res = await axios.post(
        `http://localhost:5000/api/prescription/simplify/${id}`,
        { force },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setExtractionError(res.data.error || "");

      setOcrText(res.data.ocrText || "");

      setExtractionConfidence(res.data.confidence ?? null);

      setMedicines(
        Array.isArray(res.data.medicines) ? res.data.medicines : []
      );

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

      if (active?._id === id) {
        setActive(null);
        setMedicines([]);
        setExtractionConfidence(null);
      }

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
          borderRadius: 12,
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
                "#1f5fad",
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
            background: darkMode ? "#0b1522" : "#f8fafc",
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
              background: darkMode ? "#152235" : "#eef2ff",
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
                "#1f5fad",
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
          borderRadius: 12,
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

          <FileText size={20} color="#0e7c86" />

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
                borderRadius: 10,
                border: `1px solid ${border}`,
                background:
                  darkMode ? "#0b1522" : "#f8fafc",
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
                      "#1f5fad",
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
                            ? "#152235"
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
                    openPrescriptionImage(p._id)
                  }
                  style={{
                    ...buttonStyle,
                    background:
                      "#1f5fad",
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
                    handleSimplify(p)
                  }
                  disabled={loading}
                  style={{
                    ...buttonStyle,
                    background:
                      "#1f5fad",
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
                          "#18794e",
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
                          "#475467",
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
                        "#475467",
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
                      "#b42318",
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
            borderRadius: 12,
            padding: 20,
            textAlign: "center",
            color: textColor,
            fontWeight: 600,
          }}
        >
          Analyzing Prescription... (can take 1-3 min)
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
            borderRadius: 12,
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
                color: "#b42318",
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

      {/* RESULT TABLE */}
      {medicines.length > 0 && (

        <div
          style={{
            background: cardBg,
            border: `1px solid ${border}`,
            borderRadius: 12,
            padding: 24,
          }}
        >

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
              flexWrap: "wrap",
              marginBottom: 18,
            }}
          >

            <div
              style={{
                color: textColor,
                fontSize: 18,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              Simplified Prescription
              {active?.name && (
                <span style={{ color: mutedColor, fontSize: 14, fontWeight: 500 }}>
                  · {active.name}
                </span>
              )}
              {extractionConfidence !== null && (
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: 600,
                    padding: "4px 10px",
                    borderRadius: 8,
                    ...confidenceStyle(extractionConfidence),
                  }}
                >
                  {Math.round(extractionConfidence)}% overall confidence
                </span>
              )}
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>

              <button
                onClick={() => setShowShare(true)}
                style={{
                  ...buttonStyle,
                  background: "#1f5fad",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <Share2 size={15} />
                Share card
              </button>

              {active && (
                <button
                  onClick={() => handleSimplify(active, true)}
                  disabled={loading}
                  title="Read the image again instead of using the saved result"
                  style={{
                    ...buttonStyle,
                    background: "#475467",
                    display: "flex",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <RefreshCw size={15} />
                  Re-read
                </button>
              )}

            </div>

          </div>

          <div style={{ overflowX: "auto" }}>

            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                minWidth: 760,
              }}
            >

              <thead>

                <tr
                  style={{
                    background:
                      darkMode
                        ? "#0b1522"
                        : "#f1f5f9",
                  }}
                >
                  {["Medicine", "Dosage", "Purpose", "Warning", "Confidence"].map((h) => (
                    <th
                      key={h}
                      style={{
                        padding: 14,
                        textAlign: "left",
                        color: textColor,
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>

              </thead>

              <tbody>

                {medicines.map((m, i) => {

                  const badge = STATUS_BADGE[m.status] || STATUS_BADGE.unverified;

                  return (

                    <tr
                      key={i}
                      style={{
                        borderBottom:
                          `1px solid ${border}`,
                        verticalAlign: "top",
                      }}
                    >

                      <td style={{ padding: 14, color: textColor }}>
                        <div style={{ fontWeight: 600 }}>{m.name}</div>
                        {m.genericName &&
                          m.genericName.toLowerCase() !== m.name.toLowerCase() && (
                          <div style={{ color: mutedColor, fontSize: 13, fontStyle: "italic" }}>
                            {m.genericName}
                          </div>
                        )}
                        <span
                          title={m.source}
                          style={{
                            display: "inline-block",
                            marginTop: 6,
                            fontSize: 11,
                            fontWeight: 600,
                            padding: "2px 8px",
                            borderRadius: 6,
                            color: badge.color,
                            background: badge.bg,
                          }}
                        >
                          {badge.label}
                        </span>
                      </td>

                      <td style={{ padding: 14, color: mutedColor }}>
                        {m.dosage || "—"}
                        {m.dosageVerified && (
                          <div style={{ color: "#18794e", fontSize: 12 }}>
                            ✓ standard strength
                          </div>
                        )}
                      </td>

                      <td style={{ padding: 14, color: mutedColor }}>
                        {m.purpose || "—"}
                      </td>

                      <td style={{ padding: 14, color: mutedColor, fontSize: 13 }}>
                        {m.warning ? (
                          <div style={{ display: "flex", gap: 6 }}>
                            <AlertTriangle size={14} color="#b25e09" style={{ flexShrink: 0, marginTop: 2 }} />
                            <span>{m.warning}</span>
                          </div>
                        ) : "—"}
                      </td>

                      <td style={{ padding: 14 }}>
                        <span
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            padding: "4px 10px",
                            borderRadius: 8,
                            ...confidenceStyle(m.confidence || 0),
                          }}
                        >
                          {Math.round(m.confidence || 0)}%
                        </span>
                      </td>

                    </tr>

                  );

                })}

              </tbody>

            </table>

          </div>

          <div style={{ color: mutedColor, fontSize: 12, marginTop: 14 }}>
            Names are verified against RxNorm (US National Library of Medicine). Purpose and
            warnings come from a checked drug list or the FDA drug label. Always follow your
            doctor's instructions.
          </div>

        </div>

      )}

      {/* SHARE CARD */}
      {showShare && medicines.length > 0 && (
        <PrescriptionShareCard
          title={active?.name}
          medicines={medicines}
          confidence={extractionConfidence}
          darkMode={darkMode}
          onClose={() => setShowShare(false)}
        />
      )}

      {/* IMAGE MODAL */}
      {selectedImage && (

        <div
          onClick={closePrescriptionImage}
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
            src={selectedImage}
            alt=""
            style={{
              maxWidth: "85%",
              maxHeight: "85%",
              borderRadius: 10,
            }}
          />

        </div>

      )}

    </div>

  );
}
