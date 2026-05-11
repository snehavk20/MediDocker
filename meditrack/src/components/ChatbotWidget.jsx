import { useState } from "react";
import { palette } from "../data/constants.js";
import { askChatbot } from "../data/api.js";

/**
 * ChatbotWidget — floating bottom-right chatbot
 * Props: darkMode
 */
export default function ChatbotWidget({ darkMode }) {
  const [open, setOpen]       = useState(false);
  const [messages, setMessages] = useState([
    {
      from: "bot",
      text: "Hi! I'm your health assistant 🩺 Describe your symptoms and I'll suggest which specialist to visit.",
    },
  ]);
  const [input, setInput] = useState("");

  const cardBg    = darkMode ? "#1e293b" : "#ffffff";
  const textColor = darkMode ? "#e2e8f0" : palette.text;
  const border    = darkMode ? "#334155" : palette.border;
  const bgLight   = darkMode ? "#0f172a" : "#f1f5f9";

  const send = async () => {

  if (!input.trim()) return;

  const userMessage = input;

  setMessages((prev) => [
    ...prev,
    { from: "user", text: userMessage },
  ]);

  setInput("");

  try {

    const response = await askChatbot(userMessage);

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
  }
};

  return (
    <div style={{ position: "fixed", bottom: 24, right: 24, zIndex: 100 }}>
      {/* Chat Window */}
      {open && (
        <div
          style={{
            position: "absolute",
            bottom: 68,
            right: 0,
            width: 320,
            background: cardBg,
            borderRadius: 16,
            boxShadow: "0 8px 32px rgba(0,0,0,0.18)",
            border: `1px solid ${border}`,
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {/* Header */}
          <div
            style={{
              background: `linear-gradient(135deg, ${palette.primary}, ${palette.teal})`,
              padding: "14px 16px",
              color: "#fff",
            }}
          >
            <div style={{ fontWeight: 700, fontSize: 15 }}>🤖 Health Assistant</div>
            <div style={{ fontSize: 11, opacity: 0.85 }}>
              Symptom checker &amp; specialist guide
            </div>
          </div>

          {/* Messages */}
          <div
            style={{
              height: 260,
              overflowY: "auto",
              padding: 12,
              display: "flex",
              flexDirection: "column",
              gap: 8,
            }}
          >
            {messages.map((m, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  justifyContent: m.from === "user" ? "flex-end" : "flex-start",
                }}
              >
                <div
                  style={{
                    maxWidth: "80%",
                    padding: "8px 12px",
                    borderRadius:
                      m.from === "user"
                        ? "12px 12px 2px 12px"
                        : "12px 12px 12px 2px",
                    background:
                      m.from === "user" ? palette.primary : bgLight,
                    color: m.from === "user" ? "#fff" : textColor,
                    fontSize: 12,
                    lineHeight: 1.55,
                  }}
                >
                  {m.text}
                </div>
              </div>
            ))}
          </div>

          {/* Input */}
          <div
            style={{
              padding: 10,
              borderTop: `1px solid ${border}`,
              display: "flex",
              gap: 8,
            }}
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
              placeholder="Describe your symptoms…"
              style={{
                flex: 1,
                padding: "8px 12px",
                borderRadius: 8,
                border: `1px solid ${border}`,
                background: bgLight,
                color: textColor,
                fontSize: 12,
              }}
            />
            <button
              onClick={send}
              style={{
                padding: "8px 14px",
                background: palette.primary,
                color: "#fff",
                border: "none",
                borderRadius: 8,
                cursor: "pointer",
                fontWeight: 700,
              }}
            >
              ➤
            </button>
          </div>
        </div>
      )}

      {/* Floating Button */}
      <button
        onClick={() => setOpen((p) => !p)}
        style={{
          width: 56,
          height: 56,
          borderRadius: "50%",
          background: `linear-gradient(135deg, ${palette.primary}, ${palette.teal})`,
          border: "none",
          color: "#fff",
          fontSize: 24,
          cursor: "pointer",
          boxShadow: "0 4px 16px rgba(14,165,233,0.4)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {open ? "✕" : "🤖"}
      </button>
    </div>
  );
}
