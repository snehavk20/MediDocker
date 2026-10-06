import { palette } from "../data/constants.js";
import { Card } from "./SharedUI.jsx";
import { useState, useEffect } from "react";
import { saveProfile } from "../data/api.js";
import { downloadEmergencyWallpaper } from "../data/api";

/**
 * SettingsPage
 */

export default function SettingsPage({
  darkMode,
  setDarkMode,
  userProfile,
  setUserProfile,
}) {

  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const mutedColor = darkMode ? "#94a3b8" : palette.textMuted;
  const border = darkMode ? "#253650" : palette.border;
  const inputBg = darkMode ? "#0b1522" : palette.bg;

  const cardProps = { darkMode };

  // GLOBAL PROFILE
  const profile = userProfile;
  const setProfile = setUserProfile;

  const [saved, setSaved] = useState(false);

  // WALLPAPER  TESTING

const handleDownloadWallpaper = async () => {

  try {

    const blob =
      await downloadEmergencyWallpaper();

    const url =
      window.URL.createObjectURL(blob);

    const a =
      document.createElement("a");

    a.href = url;

    a.download =
      "MediDocker-Emergency-Wallpaper.png";

    document.body.appendChild(a);

    a.click();

    a.remove();

    window.URL.revokeObjectURL(url);

  } catch (err) {

    console.error(err);

    alert(
      "Wallpaper generation failed"
    );

  }

};

  // AUTO BMI CALCULATION
  useEffect(() => {

    if (!profile.height || !profile.weight) return;

    const heightInMeters = Number(profile.height) / 100;

    const bmi = (
      Number(profile.weight) /
      (heightInMeters * heightInMeters)
    ).toFixed(1);

    // Prevent infinite rerender
    if (profile.bmi !== bmi) {

      setProfile((p) => ({
        ...p,
        bmi,
      }));

    }

  }, [profile.height, profile.weight]);

  // SAVE PROFILE
  const handleSave = async () => {

    try {

      const cleanedProfile = {

        ...profile,

        age: Number(profile.age),
        height: Number(profile.height),
        weight: Number(profile.weight),

        allergies: Array.isArray(profile.allergies)
          ? profile.allergies
          : [],

      };

      const updated = await saveProfile(cleanedProfile);

      setProfile(updated);

      setSaved(true);

      setTimeout(() => {
        setSaved(false);
      }, 2000);

    } catch (err) {

      console.error(err);

    }
  };

  // TOGGLE COMPONENT
  const Toggle = ({ label, value, onChange }) => (

    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: "12px 0",
        borderBottom: `1px solid ${border}`,
      }}
    >

      <span
        style={{
          fontSize: 14,
          color: textColor,
        }}
      >
        {label}
      </span>

      <div
        onClick={onChange}
        style={{
          width: 44,
          height: 24,
          borderRadius: 12,
          cursor: "pointer",
          background: value ? palette.primary : border,
          position: "relative",
          transition: "background 0.2s",
        }}
      >

        <div
          style={{
            width: 18,
            height: 18,
            borderRadius: "50%",
            background: "#fff",
            position: "absolute",
            top: 3,
            left: value ? 23 : 3,
            transition: "left 0.2s",
          }}
        />

      </div>

    </div>

  );

  return (

    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >

      {/* PROFILE */}
      <Card {...cardProps}>

        <div
          style={{
            fontWeight: 700,
            fontSize: 16,
            marginBottom: 20,
            color: textColor,
          }}
        >
          Patient Profile
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(200px, 1fr))",
            gap: 14,
          }}
        >

          {[
            { label: "Full Name", key: "name" },
            { label: "Age", key: "age" },
            { label: "Gender", key: "gender" },
            { label: "Blood Group", key: "bloodGroup" },
            { label: "Height (cm)", key: "height" },
            { label: "Weight (kg)", key: "weight" },
            { label: "BMI", key: "bmi" },
          ].map((field) => (

            <div key={field.key}>

              <div
                style={{
                  fontSize: 12,
                  color: mutedColor,
                  marginBottom: 4,
                }}
              >
                {field.label}
              </div>

              <input
                value={String(profile[field.key] ?? "")}
                onChange={(e) =>
                  setProfile((p) => ({
                    ...p,
                    [field.key]: e.target.value,
                  }))
                }
                disabled={field.key === "bmi"}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: 8,
                  border: `1px solid ${border}`,
                  background: inputBg,
                  color: textColor,
                  fontSize: 13,
                  boxSizing: "border-box",
                  opacity: field.key === "bmi" ? 0.7 : 1,
                }}
              />

            </div>

          ))}

        </div>

        {/* ALLERGIES */}
        <div style={{ marginTop: 14 }}>

          <div
            style={{
              fontSize: 12,
              color: mutedColor,
              marginBottom: 4,
            }}
          >
            Allergies (comma-separated)
          </div>

          <input
            value={(profile.allergies || []).join(", ")}
            onChange={(e) =>
              setProfile((p) => ({
                ...p,
                allergies: e.target.value
                  .split(",")
                  .map((s) => s.trim()),
              }))
            }
            style={{
              width: "100%",
              padding: "8px 12px",
              borderRadius: 8,
              border: `1px solid ${border}`,
              background: inputBg,
              color: textColor,
              fontSize: 13,
              boxSizing: "border-box",
            }}
          />

        </div>

        {/* EMERGENCY CONTACT */}
        <div style={{ marginTop: 14 }}>

          <div
            style={{
              fontSize: 12,
              color: mutedColor,
              marginBottom: 4,
            }}
          >
            Emergency contact number (used in your Emergency QR)
          </div>

          <input
            type="tel"
            placeholder="e.g. +91 98765 43210"
            value={profile.emergencyContact || ""}
            onChange={(e) =>
              setProfile((p) => ({
                ...p,
                emergencyContact: e.target.value,
              }))
            }
            style={{
              width: "100%",
              maxWidth: 320,
              padding: "8px 12px",
              borderRadius: 8,
              border: `1px solid ${border}`,
              background: inputBg,
              color: textColor,
              fontSize: 13,
              boxSizing: "border-box",
            }}
          />

          <div style={{ fontSize: 11, color: mutedColor, marginTop: 4 }}>
            After saving, download the Emergency Wallpaper again so the QR has the new number.
          </div>

        </div>

        {/* SAVE BUTTON */}
        <button
          onClick={handleSave}
          style={{
            marginTop: 16,
            padding: "10px 24px",
            background: saved
              ? palette.green
              : palette.primary,
            color: "#fff",
            border: "none",
            borderRadius: 8,
            fontWeight: 600,
            cursor: "pointer",
            fontSize: 14,
            transition: "background 0.3s",
          }}
        >
          {saved ? "Saved!" : "Save Profile"}
        </button>

      </Card>


    {/* EMERGENCY WALLPAPER */}
    <Card {...cardProps}>

      <div
        style={{
          fontWeight: 700,
          fontSize: 16,
          marginBottom: 16,
          color: textColor,
        }}
      >
        Emergency QR Wallpaper
      </div>

      <button
        onClick={handleDownloadWallpaper}
        style={{
          padding: "10px 24px",
          background: palette.primary,
          color: "#fff",
          border: "none",
          borderRadius: 8,
          cursor: "pointer",
          fontWeight: 600,
        }}
      >
        Download Emergency Wallpaper
      </button>

    </Card>
      {/* APPEARANCE */}
      <Card {...cardProps}>

        <div
          style={{
            fontWeight: 700,
            fontSize: 16,
            marginBottom: 16,
            color: textColor,
          }}
        >
          Appearance
        </div>

        <Toggle
          label="Dark Mode"
          value={darkMode}
          onChange={() => setDarkMode((p) => !p)}
        />

      </Card>

    </div>
  );
}
