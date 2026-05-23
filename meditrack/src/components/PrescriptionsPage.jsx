import { palette } from "../data/constants.js";
import { useEffect, useState } from "react";
import axios from "axios";
import {
  Upload,
  FileText,
  Sparkles,
  Eye,
  Pill,
} from "lucide-react";

export default function PrescriptionsPage({ darkMode }) {
  const cardBg = darkMode ? "#111827" : "#ffffff";
  const textColor = darkMode ? "#f1f5f9" : "#0f172a";
  const mutedColor = darkMode ? "#94a3b8" : "#64748b";
  const border = darkMode ? "#1e293b" : "#e2e8f0";

  const [file, setFile] = useState(null);
  const [name, setName] = useState("");
  const [medicines, setMedicines] = useState([]);
  const [loading, setLoading] = useState(false);

  const [list, setList] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);

  const token = localStorage.getItem("token");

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

  const handleSimplify = async (id) => {
    try {
      setLoading(true);

      const res = await axios.post(
        `http://localhost:5000/api/prescription/simplify/${id}`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      let raw = res.data.simplified;

      raw = raw.replace(/```json|```/g, "").trim();

      const parsed = JSON.parse(raw);

      setMedicines(parsed);
      setLoading(false);
    } catch (err) {
      console.log(err);
      setLoading(false);
      alert("Simplify failed");
    }
  };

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
              background: "linear-gradient(135deg,#2563eb,#06b6d4)",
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
              onChange={(e) => setFile(e.target.files[0])}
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
                background: darkMode ? "#0f172a" : "#f8fafc",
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
                  <div
                    style={{
                      color: textColor,
                      fontWeight: 700,
                      fontSize: 16,
                    }}
                  >
                    {p.name}
                  </div>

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

              <div
                style={{
                  display: "flex",
                  gap: 10,
                  marginTop: 16,
                }}
              >
                <button
                  onClick={() => setSelectedImage(p.imageUrl)}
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

                <button
                  onClick={() => handleSimplify(p._id)}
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
            }}
          >
            Simplified Prescription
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
                    background: darkMode ? "#0f172a" : "#f1f5f9",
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
                    Dosage
                  </th>

                  <th
                    style={{
                      padding: 14,
                      textAlign: "left",
                      color: textColor,
                    }}
                  >
                    Category
                  </th>
                </tr>
              </thead>

              <tbody>
                {medicines.map((m, i) => (
                  <tr
                    key={i}
                    style={{
                      borderBottom: `1px solid ${border}`,
                    }}
                  >
                    <td
                      style={{
                        padding: 14,
                        color: textColor,
                      }}
                    >
                      {m.Medicine}
                    </td>

                    <td
                      style={{
                        padding: 14,
                        color: mutedColor,
                      }}
                    >
                      {m.Dosage}
                    </td>

                    <td
                      style={{
                        padding: 14,
                        color: mutedColor,
                      }}
                    >
                      {m.Category}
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
          onClick={() => setSelectedImage(null)}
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