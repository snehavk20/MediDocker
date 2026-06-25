import { useState } from "react";
import { saveProfile } from "./data/api";
const STEPS = [
  { id: 1, title: "Welcome!", subtitle: "Let's start with your name" },
  { id: 2, title: "Your Body", subtitle: "Help us personalise your dashboard" },
  { id: 3, title: "Health Info", subtitle: "Important details for your profile" },
];
 
const inputStyle = {
  width: "100%",
  padding: "12px 16px",
  borderRadius: 12,
  border: "1.5px solid #e2e8f0",
  fontSize: 15,
  fontFamily: "inherit",
  outline: "none",
  transition: "border 0.2s",
  background: "#f8fafc",
  color: "#1e293b",
};
 
const labelStyle = {
  fontSize: 13,
  fontWeight: 600,
  color: "#64748b",
  marginBottom: 6,
  display: "block",
  textTransform: "uppercase",
  letterSpacing: "0.05em",
};
 
export default function OnboardingPage({ onComplete }) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({
    name: "",
    age: "",
    gender: "",
    weight: "",
    height: "",
    bloodGroup: "",
    allergies: "",
    conditions: "",
    emergencyContact: "",
  });
  const [errors, setErrors] = useState({});
  const [focused, setFocused] = useState(null);
 
  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  }
 
  function validateStep() {
    const e = {};
    if (step === 1) {
      if (!form.name.trim()) e.name = "Please enter your name";
      if (!form.age || isNaN(form.age) || form.age < 1 || form.age > 120)
        e.age = "Enter a valid age";
      if (!form.gender) e.gender = "Please select your gender";
    }
    if (step === 2) {
      if (!form.weight || isNaN(form.weight) || form.weight < 1)
        e.weight = "Enter a valid weight";
      if (!form.height || isNaN(form.height) || form.height < 1)
        e.height = "Enter a valid height";
      if (!form.bloodGroup) e.bloodGroup = "Please select your blood group";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  }
 
  function next() {
    if (!validateStep()) return;
    if (step < 3) setStep((s) => s + 1);
    else finish();
  }
 
  async function finish() {

  if (!validateStep()) return;

  try {

    const profile = {
  name: form.name?.trim(),
  age: Number(form.age),
  gender: form.gender,
  weight: Number(form.weight),
  height: Number(form.height),
  bloodGroup: form.bloodGroup,

  bmi: form.weight && form.height
    ? (form.weight / ((form.height / 100) ** 2)).toFixed(1)
    : "",

  allergies: form.allergies
    ? form.allergies.split(",").map(a => a.trim()).filter(Boolean)
    : [],

  conditions: form.conditions
    ? form.conditions.split(",").map(c => c.trim()).filter(Boolean)
    : [],

  emergencyContact: form.emergencyContact?.trim(),
};

    // SAVE TO MONGODB
    const savedProfile = await saveProfile(profile);

    // UPDATE GLOBAL APP STATE
    onComplete(savedProfile);

  } catch (err) {

    console.error(err);

  }
}
    // const token = localStorage.getItem('token');
    // localStorage.setItem(`userProfile_${token}`, JSON.stringify(profile));
    // localStorage.setItem(`profileComplete_${token}`, 'true');
  //   onComplete(profile);
  // }
 
  const progress = ((step - 1) / (STEPS.length - 1)) * 100;
 
  return (
    <div
      style={{
        minHeight: "100vh",
        background: "linear-gradient(135deg, #e8f4f8 0%, #f0f9ff 50%, #e8f7ff 100%)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "'Nunito', 'Segoe UI', system-ui, sans-serif",
        padding: "24px",
      }}
    >
      {/* Background blobs */}
      <div style={{
        position: "fixed", top: -100, right: -100, width: 400, height: 400,
        borderRadius: "50%", background: "radial-gradient(circle, rgba(0,180,216,0.12) 0%, transparent 70%)",
        pointerEvents: "none",
      }} />
      <div style={{
        position: "fixed", bottom: -80, left: -80, width: 300, height: 300,
        borderRadius: "50%", background: "radial-gradient(circle, rgba(0,119,182,0.1) 0%, transparent 70%)",
        pointerEvents: "none",
      }} />
 
      <div style={{
        background: "white",
        borderRadius: 24,
        boxShadow: "0 20px 60px rgba(0,119,182,0.12), 0 4px 16px rgba(0,0,0,0.06)",
        padding: "48px 44px",
        width: "100%",
        maxWidth: 520,
        position: "relative",
      }}>
 
        {/* Logo */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 32 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: "linear-gradient(135deg, #0077b6, #00b4d8)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontSize: 18,
          }}>🏥</div>
          <span style={{ fontWeight: 800, fontSize: 18, color: "#0077b6", letterSpacing: "-0.3px" }}>
            MediDocker
          </span>
        </div>
 
        {/* Step indicators */}
        <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          {STEPS.map((s) => (
            <div key={s.id} style={{
              flex: 1, height: 4, borderRadius: 4,
              background: s.id <= step ? "linear-gradient(90deg, #0077b6, #00b4d8)" : "#e2e8f0",
              transition: "background 0.4s ease",
            }} />
          ))}
        </div>
        <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 28 }}>
          Step {step} of {STEPS.length}
        </div>
 
        {/* Title */}
        <div style={{ marginBottom: 32 }}>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: "#0f172a", margin: 0, letterSpacing: "-0.5px" }}>
            {STEPS[step - 1].title}
          </h1>
          <p style={{ fontSize: 15, color: "#64748b", marginTop: 6 }}>
            {STEPS[step - 1].subtitle}
          </p>
        </div>
 
        {/* ── Step 1: Personal ── */}
        {step === 1 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div>
              <label style={labelStyle}>Full Name</label>
              <input
                style={{ ...inputStyle, border: `1.5px solid ${errors.name ? "#ef4444" : focused === "name" ? "#0077b6" : "#e2e8f0"}` }}
                placeholder="e.g. Sneha Kanhurkar"
                value={form.name}
                onChange={(e) => set("name", e.target.value)}
                onFocus={() => setFocused("name")}
                onBlur={() => setFocused(null)}
              />
              {errors.name && <div style={{ color: "#ef4444", fontSize: 12, marginTop: 4 }}>{errors.name}</div>}
            </div>
 
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div>
                <label style={labelStyle}>Age</label>
                <input
                  style={{ ...inputStyle, border: `1.5px solid ${errors.age ? "#ef4444" : focused === "age" ? "#0077b6" : "#e2e8f0"}` }}
                  placeholder="e.g. 24"
                  type="number"
                  min="1" max="120"
                  value={form.age}
                  onChange={(e) => set("age", e.target.value)}
                  onFocus={() => setFocused("age")}
                  onBlur={() => setFocused(null)}
                />
                {errors.age && <div style={{ color: "#ef4444", fontSize: 12, marginTop: 4 }}>{errors.age}</div>}
              </div>
 
              <div>
                <label style={labelStyle}>Gender</label>
                <select
                  style={{ ...inputStyle, cursor: "pointer", border: `1.5px solid ${errors.gender ? "#ef4444" : focused === "gender" ? "#0077b6" : "#e2e8f0"}` }}
                  value={form.gender}
                  onChange={(e) => set("gender", e.target.value)}
                  onFocus={() => setFocused("gender")}
                  onBlur={() => setFocused(null)}
                >
                  <option value="">Select</option>
                  <option>Male</option>
                  <option>Female</option>
                  <option>Other</option>
                  <option>Prefer not to say</option>
                </select>
                {errors.gender && <div style={{ color: "#ef4444", fontSize: 12, marginTop: 4 }}>{errors.gender}</div>}
              </div>
            </div>
          </div>
        )}
 
        {/* ── Step 2: Body metrics ── */}
        {step === 2 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <div>
                <label style={labelStyle}>Weight (kg)</label>
                <input
                  style={{ ...inputStyle, border: `1.5px solid ${errors.weight ? "#ef4444" : focused === "weight" ? "#0077b6" : "#e2e8f0"}` }}
                  placeholder="e.g. 62"
                  type="number" min="1"
                  value={form.weight}
                  onChange={(e) => set("weight", e.target.value)}
                  onFocus={() => setFocused("weight")}
                  onBlur={() => setFocused(null)}
                />
                {errors.weight && <div style={{ color: "#ef4444", fontSize: 12, marginTop: 4 }}>{errors.weight}</div>}
              </div>
 
              <div>
                <label style={labelStyle}>Height (cm)</label>
                <input
                  style={{ ...inputStyle, border: `1.5px solid ${errors.height ? "#ef4444" : focused === "height" ? "#0077b6" : "#e2e8f0"}` }}
                  placeholder="e.g. 165"
                  type="number" min="1"
                  value={form.height}
                  onChange={(e) => set("height", e.target.value)}
                  onFocus={() => setFocused("height")}
                  onBlur={() => setFocused(null)}
                />
                {errors.height && <div style={{ color: "#ef4444", fontSize: 12, marginTop: 4 }}>{errors.height}</div>}
              </div>
            </div>
 
            <div>
              <label style={labelStyle}>Blood Group</label>
              <select
                style={{ ...inputStyle, cursor: "pointer", border: `1.5px solid ${errors.bloodGroup ? "#ef4444" : focused === "bloodGroup" ? "#0077b6" : "#e2e8f0"}` }}
                value={form.bloodGroup}
                onChange={(e) => set("bloodGroup", e.target.value)}
                onFocus={() => setFocused("bloodGroup")}
                onBlur={() => setFocused(null)}
              >
                <option value="">Select blood group</option>
                {["A+", "A−", "B+", "B−", "AB+", "AB−", "O+", "O−"].map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
              {errors.bloodGroup && <div style={{ color: "#ef4444", fontSize: 12, marginTop: 4 }}>{errors.bloodGroup}</div>}
            </div>
 
            {/* BMI preview */}
            {form.weight && form.height && (
              <div style={{
                background: "linear-gradient(135deg, #e8f7ff, #f0f9ff)",
                borderRadius: 12, padding: "14px 18px",
                border: "1px solid #bae6fd",
                display: "flex", alignItems: "center", gap: 12,
              }}>
                <span style={{ fontSize: 22 }}>📊</span>
                <div>
                  <div style={{ fontSize: 12, color: "#0077b6", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em" }}>Your BMI</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: "#0f172a" }}>
                    {(form.weight / ((form.height / 100) ** 2)).toFixed(1)}
                    <span style={{ fontSize: 13, fontWeight: 500, color: "#64748b", marginLeft: 8 }}>
                      {(() => {
                        const bmi = form.weight / ((form.height / 100) ** 2);
                        if (bmi < 18.5) return "Underweight";
                        if (bmi < 25) return "Normal";
                        if (bmi < 30) return "Overweight";
                        return "Obese";
                      })()}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
 
        {/* ── Step 3: Health info ── */}
        {step === 3 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <div>
              <label style={labelStyle}>Allergies</label>
              <input
                style={{ ...inputStyle, border: `1.5px solid ${focused === "allergies" ? "#0077b6" : "#e2e8f0"}` }}
                placeholder="e.g. Penicillin, Peanuts, Dust (comma separated)"
                value={form.allergies}
                onChange={(e) => set("allergies", e.target.value)}
                onFocus={() => setFocused("allergies")}
                onBlur={() => setFocused(null)}
              />
              <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 4 }}>Leave blank if none</div>
            </div>
 
            <div>
              <label style={labelStyle}>Existing Conditions</label>
              <input
                style={{ ...inputStyle, border: `1.5px solid ${focused === "conditions" ? "#0077b6" : "#e2e8f0"}` }}
                placeholder="e.g. Diabetes, Hypertension (comma separated)"
                value={form.conditions}
                onChange={(e) => set("conditions", e.target.value)}
                onFocus={() => setFocused("conditions")}
                onBlur={() => setFocused(null)}
              />
              <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 4 }}>Leave blank if none</div>
            </div>
 
            <div>
              <label style={labelStyle}>Emergency Contact</label>
              <input
                style={{ ...inputStyle, border: `1.5px solid ${focused === "emergencyContact" ? "#0077b6" : "#e2e8f0"}` }}
                placeholder="e.g. +91 98765 43210"
                value={form.emergencyContact}
                onChange={(e) => set("emergencyContact", e.target.value)}
                onFocus={() => setFocused("emergencyContact")}
                onBlur={() => setFocused(null)}
              />
            </div>
 
            {/* Summary card */}
            <div style={{
              background: "#f8fafc", borderRadius: 14,
              border: "1.5px solid #e2e8f0", padding: "16px 20px",
            }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 12 }}>
                Profile Summary
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px 24px" }}>
                {[
                  ["Name", form.name],
                  ["Age", form.age ? `${form.age} yrs` : "—"],
                  ["Gender", form.gender || "—"],
                  ["Weight", form.weight ? `${form.weight} kg` : "—"],
                  ["Height", form.height ? `${form.height} cm` : "—"],
                  ["Blood", form.bloodGroup || "—"],
                ].map(([label, val]) => (
                  <div key={label}>
                    <span style={{ fontSize: 11, color: "#94a3b8", fontWeight: 600 }}>{label}: </span>
                    <span style={{ fontSize: 13, color: "#1e293b", fontWeight: 700 }}>{val}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
 
        {/* Navigation buttons */}
        <div style={{ display: "flex", gap: 12, marginTop: 36 }}>
          {step > 1 && (
            <button
              onClick={() => setStep((s) => s - 1)}
              style={{
                flex: 1, padding: "13px", borderRadius: 12,
                border: "1.5px solid #e2e8f0", background: "white",
                fontSize: 15, fontWeight: 700, color: "#64748b",
                cursor: "pointer", fontFamily: "inherit",
              }}
            >
              ← Back
            </button>
          )}
          <button
            onClick={next}
            style={{
              flex: 2, padding: "13px", borderRadius: 12,
              border: "none",
              background: "linear-gradient(135deg, #0077b6, #00b4d8)",
              fontSize: 15, fontWeight: 700, color: "white",
              cursor: "pointer", fontFamily: "inherit",
              boxShadow: "0 4px 16px rgba(0,119,182,0.3)",
              transition: "transform 0.15s, box-shadow 0.15s",
            }}
            onMouseEnter={(e) => { e.target.style.transform = "translateY(-1px)"; e.target.style.boxShadow = "0 6px 20px rgba(0,119,182,0.4)"; }}
            onMouseLeave={(e) => { e.target.style.transform = ""; e.target.style.boxShadow = "0 4px 16px rgba(0,119,182,0.3)"; }}
          >
            {step === 3 ? "Go to Dashboard →" : "Continue →"}
          </button>
        </div>
      </div>
    </div>
  );
}