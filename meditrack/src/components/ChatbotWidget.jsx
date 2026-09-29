import Icon from "./Icon.jsx";
import {
  useEffect,
  useState,
} from "react";

import { palette } from "../data/constants.js";

import { askChatbot } from "../data/api.js";

export default function ChatbotWidget({
  darkMode,
}) {
  const [open, setOpen] =
    useState(false);

  const [showIntro, setShowIntro] =
    useState(true);

  const [loading, setLoading] =
    useState(false);

  const [messages, setMessages] =
    useState([
      {
        from: "bot",
        text: "Hello I'm your AI Health Assistant. Describe symptoms and I’ll suggest which specialist doctor you should consult.",
      },
    ]);

  const [input, setInput] =
    useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowIntro(false);
    }, 6000);

    return () => clearTimeout(timer);
  }, []);

  const cardBg = darkMode
    ? "#111827"
    : "#ffffff";

  const textColor = darkMode
    ? "#e2e8f0"
    : "#0b1522";

  const border = darkMode
    ? "#253650"
    : "#e2e8f0";

  const bgLight = darkMode
    ? "#152235"
    : "#f8fafc";

  const send = async () => {
    if (!input.trim()) return;

    const userMessage = input;

    setMessages((prev) => [
      ...prev,
      {
        from: "user",
        text: userMessage,
      },
    ]);

    setInput("");

    setLoading(true);

    try {
      const response =
        await askChatbot(
          userMessage
        );

      setMessages((prev) => [
        ...prev,
        {
          from: "bot",
          text: response.reply,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          from: "bot",
          text: "Unable to analyze symptoms currently.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* INTRO POPUP */}
      {showIntro && !open && (
        <div
          style={{
            position: "fixed",
            bottom: 120,
            right: 24,
            width: 300,
            padding: 18,
            borderRadius: 12,
            background:
              "#1f5fad",
            color: "white",
            zIndex: 1000,
            boxShadow:
              "0 10px 30px rgba(0,0,0,0.25)",
            animation:
              "fadeIn 0.5s ease",
          }}
        >
          <div
            style={{
              fontWeight: 700,
              fontSize: 16,
              marginBottom: 8,
            }}
          >
            AI Health Assistant
          </div>

          <div
            style={{
              fontSize: 14,
              lineHeight: 1.6,
            }}
          >
            Describe your symptoms and
            I’ll help suggest the right
            medical specialist.
          </div>
        </div>
      )}

      {/* CHAT WINDOW */}
      {open && (
        <div
          style={{
            position: "fixed",
            bottom: 110,
            right: 24,
            width: 380,
            height: 560,
            background: cardBg,
            borderRadius: 12,
            overflow: "hidden",
            border: `1px solid ${border}`,
            boxShadow:
              "0 15px 50px rgba(0,0,0,0.25)",
            zIndex: 1000,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {/* HEADER */}
          <div
            style={{
              padding: 20,
              background:
                "#1f5fad",
              color: "white",
            }}
          >
            <div
              style={{
                fontSize: 20,
                fontWeight: 700,
              }}
            >
              Health Assistant
            </div>

            <div
              style={{
                opacity: 0.9,
                marginTop: 4,
                fontSize: 13,
              }}
            >
              Symptom guidance &
              specialist suggestions
            </div>
          </div>

          {/* MESSAGES */}
          <div
            style={{
              flex: 1,
              overflowY: "auto",
              padding: 16,
              display: "flex",
              flexDirection: "column",
              gap: 12,
              background: bgLight,
            }}
          >
            {messages.map((m, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  justifyContent:
                    m.from === "user"
                      ? "flex-end"
                      : "flex-start",
                }}
              >
                <div
                  style={{
                    maxWidth: "80%",
                    padding:
                      "12px 16px",
                    borderRadius: 12,
                    background:
                      m.from === "user"
                        ? "#1f5fad"
                        : cardBg,
                    color:
                      m.from === "user"
                        ? "#fff"
                        : textColor,
                    lineHeight: 1.7,
                    fontSize: 14,
                    boxShadow:
                      "0 2px 8px rgba(0,0,0,0.05)",
                  }}
                >
                  {m.text}
                </div>
              </div>
            ))}

            {/* LOADING */}
            {loading && (
              <div
                style={{
                  display: "flex",
                  gap: 6,
                  paddingLeft: 8,
                }}
              >
                <div style={dot()} />
                <div style={dot()} />
                <div style={dot()} />
              </div>
            )}
          </div>

          {/* INPUT */}
          <div
            style={{
              padding: 14,
              borderTop: `1px solid ${border}`,
              display: "flex",
              gap: 10,
              background: cardBg,
            }}
          >
            <input
              value={input}
              onChange={(e) =>
                setInput(
                  e.target.value
                )
              }
              onKeyDown={(e) =>
                e.key === "Enter" &&
                send()
              }
              placeholder="Describe symptoms..."
              style={{
                flex: 1,
                padding:
                  "14px 16px",
                borderRadius: 10,
                border: `1px solid ${border}`,
                background:
                  bgLight,
                color: textColor,
                outline: "none",
                fontSize: 14,
              }}
            />

            <button
              onClick={send}
              style={{
                width: 52,
                borderRadius: 10,
                border: "none",
                background:
                  "#1f5fad",
                color: "white",
                fontSize: 18,
                cursor: "pointer",
              }}
            >
              <Icon name="SendHorizontal" size={17} />
            </button>
          </div>
        </div>
      )}

      {/* FLOATING BUTTON */}
      <button
        onClick={() =>
          setOpen((p) => !p)
        }
        style={{
          position: "fixed",
          bottom: 24,
          right: 24,
          width: 58,
          height: 58,
          borderRadius: "50%",
          border: "none",
          background:
            "#1f5fad",
          color: "white",
          fontSize: 36,
          cursor: "pointer",
          zIndex: 1000,
          boxShadow:
            "0 1px 2px rgba(16,24,40,0.08)",
        }}
      >
        <Icon name={open ? "X" : "MessageCircle"} size={26} />
      </button>

      {/* ANIMATION */}
      <style>
        {`
          @keyframes bounce {
            0% { transform: translateY(0px); }
            50% { transform: translateY(-6px); }
            100% { transform: translateY(0px); }
          }

          @keyframes fadeIn {
            from {
              opacity: 0;
              transform: translateY(20px);
            }

            to {
              opacity: 1;
              transform: translateY(0px);
            }
          }
        `}
      </style>
    </>
  );
}

const dot = () => ({
  width: 10,
  height: 10,
  borderRadius: "50%",
  background: "#1f5fad",
  animation: "bounce 1s infinite",
});