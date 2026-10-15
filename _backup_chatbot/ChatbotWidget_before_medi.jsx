import Icon from "./Icon.jsx";
import { useEffect, useRef, useState } from "react";

import { palette } from "../data/constants.js";
import { askChatbot, addCalendarEvent, addDoctorVisit } from "../data/api.js";

// ─── HEALTH ASSISTANT ────────────────────────────────────────────────────────
// Bot replies come in 5 shapes (see backend/routes/chatbotRoutes.js):
//   info · question (tap options) · answer (card + actions) · emergency · selfharm

const URGENCY = {
  home: { label: "Home care", color: palette.green, bg: palette.greenSoft },
  soon: { label: "See a doctor this week", color: palette.amber, bg: palette.amberSoft },
  now: { label: "Go to hospital today", color: palette.red, bg: palette.redSoft },
};

const STARTERS = ["I feel tired all the time", "Headache for 2 days", "Skin rash and itching"];

const WELCOME = {
  from: "bot",
  type: "info",
  text: "Hi! Tell me what you're feeling. I'll check it with your reports and medicines and suggest the right doctor.",
};

const todayPlus = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const niceDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

// Short text version of a bot message, sent back as chat history
const asHistory = (m) => {
  if (m.from === "user") return { role: "user", text: m.text };
  if (m.type === "answer") return { role: "bot", kind: "answer", text: `Suggested ${m.data.specialist} (${m.data.urgency}). ${m.data.why}` };
  if (m.type === "question") return { role: "bot", kind: "question", text: m.data.question };
  if (m.type === "emergency" || m.type === "selfharm") return { role: "bot", kind: "emergency", text: m.data.title };
  return { role: "bot", text: m.text };
};

export default function ChatbotWidget({ darkMode }) {
  const [open, setOpen] = useState(false);
  const [showIntro, setShowIntro] = useState(true);
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([WELCOME]);
  const [input, setInput] = useState("");
  const listRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => setShowIntro(false), 6000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [messages, loading, open]);

  const t = {
    card: darkMode ? "#152235" : "#ffffff",
    bg: darkMode ? "#0e1b2c" : "#f4f6f9",
    text: darkMode ? "#e6ebf2" : palette.text,
    muted: darkMode ? "#9aa8bb" : palette.textMuted,
    border: darkMode ? "#253650" : palette.border,
    soft: darkMode ? "#1c2c43" : palette.primarySoft,
  };

  const send = async (raw) => {
    const text = String(raw ?? input).trim();
    if (!text || loading) return;

    const history = messages.filter((m) => m !== WELCOME).map(asHistory);
    setMessages((prev) => [...prev, { from: "user", text }]);
    setInput("");
    setLoading(true);

    try {
      const r = await askChatbot(text, history);
      const type = r?.type || "info";
      setMessages((prev) => [
        ...prev,
        type === "info"
          ? { from: "bot", type, text: r?.reply || "Sorry, please try again." }
          : { from: "bot", type, data: r },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { from: "bot", type: "info", text: "I couldn't reach the assistant. If this is urgent, call 108." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  // What the user said in the current conversation (for saving a visit)
  const symptomsBefore = (index) => {
    const out = [];
    for (let i = index - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.from === "bot" && m.type === "answer") break;
      if (m.from === "user") out.unshift(m.text);
    }
    return out.join(". ");
  };

  const lastIndex = messages.length - 1;

  return (
    <>
      {/* INTRO POPUP */}
      {showIntro && !open && (
        <div
          style={{
            position: "fixed",
            bottom: 96,
            right: 24,
            width: 290,
            padding: 16,
            borderRadius: 12,
            background: palette.primary,
            color: "#fff",
            zIndex: 1000,
            boxShadow: "0 10px 30px rgba(16,24,40,0.25)",
            animation: "chatFadeIn 0.4s ease",
          }}
        >
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>Health Assistant</div>
          <div style={{ fontSize: 13, lineHeight: 1.5, opacity: 0.95 }}>
            Tell me your symptoms. I'll check them against your reports and suggest the right doctor.
          </div>
        </div>
      )}

      {/* CHAT WINDOW */}
      {open && (
        <div
          style={{
            position: "fixed",
            bottom: 96,
            right: 24,
            width: "min(400px, calc(100vw - 32px))",
            height: "min(620px, calc(100vh - 120px))",
            background: t.card,
            borderRadius: 14,
            overflow: "hidden",
            border: `1px solid ${t.border}`,
            boxShadow: "0 18px 50px rgba(16,24,40,0.28)",
            zIndex: 1000,
            display: "flex",
            flexDirection: "column",
            fontFamily: "inherit",
          }}
        >
          {/* HEADER */}
          <div style={{ padding: "14px 16px", background: palette.sidebar, color: "#fff", display: "flex", alignItems: "center", gap: 12 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: palette.primary,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
              }}
            >
              <Icon name="HeartPulse" size={19} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 700 }}>Health Assistant</div>
              <div style={{ fontSize: 12, color: "#9aa8bb", marginTop: 1 }}>Uses your reports, medicines & profile</div>
            </div>
            <button
              onClick={() => setMessages([WELCOME])}
              title="New conversation"
              style={{ background: "none", border: "1px solid rgba(255,255,255,0.15)", color: "#cdd6e2", borderRadius: 8, padding: "5px 9px", fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}
            >
              New chat
            </button>
          </div>

          {/* MESSAGES */}
          <div
            ref={listRef}
            style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 14, display: "grid", alignContent: "start", gap: 10, background: t.bg }}
          >
            {messages.map((m, i) => (
              <Message
                key={i}
                m={m}
                t={t}
                isLatest={i === lastIndex}
                loading={loading}
                onPick={send}
                symptoms={m.type === "answer" ? symptomsBefore(i) : ""}
              />
            ))}

            {messages.length === 1 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {STARTERS.map((s) => (
                  <Chip key={s} t={t} onClick={() => send(s)}>{s}</Chip>
                ))}
              </div>
            )}

            {loading && (
              <div style={{ display: "flex", gap: 5, padding: "6px 4px" }}>
                {[0, 1, 2].map((d) => (
                  <span key={d} style={{ width: 8, height: 8, borderRadius: "50%", background: palette.primary, animation: `chatBounce 1s ${d * 0.15}s infinite` }} />
                ))}
              </div>
            )}
          </div>

          {/* INPUT */}
          <div style={{ padding: 12, borderTop: `1px solid ${t.border}`, background: t.card }}>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && send()}
                placeholder="Describe how you feel…"
                style={{
                  flex: 1,
                  padding: "12px 14px",
                  borderRadius: 10,
                  border: `1px solid ${t.border}`,
                  background: t.bg,
                  color: t.text,
                  outline: "none",
                  fontSize: 14,
                  fontFamily: "inherit",
                }}
              />
              <button
                onClick={() => send()}
                disabled={loading || !input.trim()}
                title="Send"
                style={{
                  width: 46,
                  borderRadius: 10,
                  border: "none",
                  background: palette.primary,
                  color: "#fff",
                  cursor: loading || !input.trim() ? "default" : "pointer",
                  opacity: loading || !input.trim() ? 0.6 : 1,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Icon name="SendHorizontal" size={17} />
              </button>
            </div>
            <div style={{ fontSize: 11, color: t.muted, marginTop: 6, textAlign: "center" }}>
              Guidance only, not a diagnosis. In an emergency call 108.
            </div>
          </div>
        </div>
      )}

      {/* FLOATING BUTTON */}
      <button
        onClick={() => setOpen((p) => !p)}
        title={open ? "Close assistant" : "Health Assistant"}
        style={{
          position: "fixed",
          bottom: 24,
          right: 24,
          width: 56,
          height: 56,
          borderRadius: "50%",
          border: "none",
          background: palette.primary,
          color: "#fff",
          cursor: "pointer",
          zIndex: 1000,
          boxShadow: "0 6px 18px rgba(31,95,173,0.35)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name={open ? "X" : "MessageCircle"} size={25} />
      </button>

      <style>
        {`
          @keyframes chatBounce { 0%,100% { transform: translateY(0); opacity: .6 } 50% { transform: translateY(-5px); opacity: 1 } }
          @keyframes chatFadeIn { from { opacity: 0; transform: translateY(16px) } to { opacity: 1; transform: translateY(0) } }
        `}
      </style>
    </>
  );
}

// ─── ONE MESSAGE ─────────────────────────────────────────────────────────────

function Message({ m, t, isLatest, loading, onPick, symptoms }) {
  if (m.from === "user") {
    return (
      <div style={{ display: "flex", justifyContent: "flex-end" }}>
        <div style={{ maxWidth: "82%", padding: "10px 14px", borderRadius: "12px 12px 4px 12px", background: palette.primary, color: "#fff", fontSize: 14, lineHeight: 1.5 }}>
          {m.text}
        </div>
      </div>
    );
  }

  if (m.type === "question") {
    return (
      <div style={{ display: "grid", gap: 8 }}>
        <Bubble t={t}>{m.data.question}</Bubble>
        {m.data.options?.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {m.data.options.map((o) => (
              <Chip key={o} t={t} disabled={!isLatest || loading} onClick={() => onPick(o)}>{o}</Chip>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (m.type === "answer") return <AnswerCard d={m.data} t={t} symptoms={symptoms} />;
  if (m.type === "emergency" || m.type === "selfharm") return <EmergencyCard d={m.data} />;

  return <Bubble t={t}>{m.text}</Bubble>;
}

function Bubble({ t, children }) {
  return (
    <div style={{ display: "flex" }}>
      <div style={{ maxWidth: "88%", padding: "10px 14px", borderRadius: "12px 12px 12px 4px", background: t.card, color: t.text, border: `1px solid ${t.border}`, fontSize: 14, lineHeight: 1.55 }}>
        {children}
      </div>
    </div>
  );
}

function Chip({ t, onClick, disabled, children }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: "7px 12px",
        borderRadius: 999,
        border: `1px solid ${disabled ? t.border : palette.primary}`,
        background: t.card,
        color: disabled ? t.muted : palette.primary,
        fontSize: 13,
        fontWeight: 600,
        cursor: disabled ? "default" : "pointer",
        fontFamily: "inherit",
      }}
    >
      {children}
    </button>
  );
}

// ─── ANSWER CARD ─────────────────────────────────────────────────────────────

function AnswerCard({ d, t, symptoms }) {
  const u = URGENCY[d.urgency] || URGENCY.soon;
  const [booking, setBooking] = useState(false);
  const [date, setDate] = useState(todayPlus(d.urgency === "now" ? 0 : 1));
  const [booked, setBooked] = useState(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const label = `${d.specialist} visit`;

  const book = async () => {
    setBusy("book");
    setError("");
    try {
      const [y, mo, day] = date.split("-").map(Number);
      await addCalendarEvent({ date: day, month: mo - 1, year: y, type: "appointment", label, color: "#b25e09" });
      setBooked(date);
      setBooking(false);
    } catch {
      setError("Couldn't add to Calendar. Please try again.");
    } finally {
      setBusy("");
    }
  };

  const saveVisit = async () => {
    setBusy("save");
    setError("");
    try {
      await addDoctorVisit({
        date: booked || todayPlus(0),
        doctor: d.specialist,
        hospital: "Not decided yet",
        reason: (symptoms || d.why || "Suggested by Health Assistant").slice(0, 200),
        notes: [`Suggested by Health Assistant: ${d.why}`, d.tellDoctor?.length ? `Tell the doctor: ${d.tellDoctor.join("; ")}` : ""]
          .filter(Boolean)
          .join("\n"),
      });
      setSaved(true);
    } catch {
      setError("Couldn't save to Doctor Visits. Please try again.");
    } finally {
      setBusy("");
    }
  };

  const mapsUrl = `https://www.google.com/maps/search/${encodeURIComponent(`${d.specialist} near me`)}`;

  const small = { fontSize: 11, fontWeight: 700, color: t.muted, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 4 };

  return (
    <div style={{ background: t.card, border: `1px solid ${t.border}`, borderTop: `4px solid ${u.color}`, borderRadius: 12, maxWidth: "96%" }}>
      <div style={{ padding: 14, display: "grid", gap: 10 }}>
        {/* specialist + urgency */}
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: t.soft, color: palette.primary, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
            <Icon name="Stethoscope" size={19} />
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11, color: t.muted, fontWeight: 600 }}>SEE A</div>
            <div style={{ fontSize: 16, fontWeight: 700, color: t.text }}>{d.specialist}</div>
          </div>
        </div>
        <div>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 700, color: u.color, background: u.bg, padding: "4px 10px", borderRadius: 999 }}>
            <span style={{ width: 7, height: 7, borderRadius: "50%", background: u.color }} />
            {u.label}
          </span>
        </div>

        {d.quick && (
          <div style={{ fontSize: 12, color: t.muted, display: "flex", gap: 6, alignItems: "center" }}>
            <Icon name="Info" size={14} />
            Quick suggestion: the AI is busy right now, try again in a minute for a detailed answer.
          </div>
        )}

        {d.why && (
          <div style={{ fontSize: 14, color: t.text, lineHeight: 1.5 }}>
            <b>Why: </b>{d.why}
          </div>
        )}

        {d.recordNote && (
          <div style={{ display: "flex", gap: 8, background: t.soft, borderRadius: 8, padding: "8px 10px", fontSize: 13, color: t.text, lineHeight: 1.45 }}>
            <Icon name="FileHeart" size={16} style={{ color: palette.primary, marginTop: 1 }} />
            <span><b>From your records: </b>{d.recordNote}</span>
          </div>
        )}

        {d.tellDoctor?.length > 0 && (
          <div>
            <div style={small}>Tell the doctor</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: t.text, lineHeight: 1.55 }}>
              {d.tellDoctor.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </div>
        )}

        {d.homeCare?.length > 0 && (
          <div>
            <div style={small}>Meanwhile at home</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, color: t.text, lineHeight: 1.55 }}>
              {d.homeCare.map((x) => <li key={x}>{x}</li>)}
            </ul>
          </div>
        )}

        {/* actions */}
        <div style={{ display: "grid", gap: 6, paddingTop: 4, borderTop: `1px solid ${t.border}` }}>
          {booked ? (
            <Done t={t}>Added to Calendar on {niceDate(booked)}</Done>
          ) : booking ? (
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input
                type="date"
                value={date}
                min={todayPlus(0)}
                onChange={(e) => setDate(e.target.value)}
                style={{ flex: 1, padding: "7px 8px", borderRadius: 8, border: `1px solid ${t.border}`, background: t.card, color: t.text, fontSize: 13, fontFamily: "inherit" }}
              />
              <ActionBtn t={t} primary onClick={book} disabled={!date || busy === "book"}>{busy === "book" ? "Adding…" : "Add"}</ActionBtn>
              <ActionBtn t={t} onClick={() => setBooking(false)}>Cancel</ActionBtn>
            </div>
          ) : (
            <ActionBtn t={t} primary icon="CalendarPlus" onClick={() => setBooking(true)}>Book appointment</ActionBtn>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <ActionBtn t={t} icon="MapPin" onClick={() => window.open(mapsUrl, "_blank", "noopener")}>Find nearby</ActionBtn>
            {saved ? (
              <Done t={t}>Saved to Visits</Done>
            ) : (
              <ActionBtn t={t} icon="ClipboardPlus" onClick={saveVisit} disabled={busy === "save"}>
                {busy === "save" ? "Saving…" : "Save to Visits"}
              </ActionBtn>
            )}
          </div>
          {error && <div style={{ fontSize: 12, color: palette.red }}>{error}</div>}
        </div>
      </div>
    </div>
  );
}

function ActionBtn({ t, primary, icon, onClick, disabled, children }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        padding: "8px 10px",
        borderRadius: 8,
        border: primary ? "none" : `1px solid ${t.border}`,
        background: primary ? palette.primary : t.card,
        color: primary ? "#fff" : t.text,
        fontSize: 13,
        fontWeight: 600,
        cursor: disabled ? "default" : "pointer",
        opacity: disabled ? 0.6 : 1,
        fontFamily: "inherit",
        whiteSpace: "nowrap",
      }}
    >
      {icon && <Icon name={icon} size={15} />}
      {children}
    </button>
  );
}

function Done({ t, children }) {
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "8px 10px", borderRadius: 8, background: palette.greenSoft, color: palette.green, fontSize: 13, fontWeight: 600 }}>
      <Icon name="Check" size={15} />
      {children}
    </div>
  );
}

// ─── EMERGENCY CARD (from fixed rules, no AI) ────────────────────────────────

function EmergencyCard({ d }) {
  const selfHarm = d.type === "selfharm";
  const tel = (n) => `tel:${String(n).replace(/[^\d+]/g, "")}`;

  const btn = (bg, color, border) => ({
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: "10px 12px",
    borderRadius: 8,
    background: bg,
    color,
    border: border || "none",
    fontSize: 14,
    fontWeight: 700,
    textDecoration: "none",
  });

  return (
    <div style={{ background: palette.redSoft, border: `1px solid ${palette.red}55`, borderRadius: 12, padding: 14, display: "grid", gap: 10, maxWidth: "96%" }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", color: palette.red }}>
        <Icon name={selfHarm ? "HeartPulse" : "Siren"} size={22} />
        <div style={{ fontSize: 15, fontWeight: 800 }}>{d.title}</div>
      </div>

      <ol style={{ margin: 0, paddingLeft: 20, fontSize: 13.5, color: "#5a1610", lineHeight: 1.55 }}>
        {(d.steps || []).map((s) => <li key={s}>{s}</li>)}
      </ol>

      <div style={{ display: "grid", gap: 6 }}>
        {selfHarm ? (
          <>
            <a href="tel:14416" style={btn(palette.red, "#fff")}><Icon name="Phone" size={16} /> Call Tele-MANAS 14416</a>
            <a href="tel:112" style={btn("#fff", palette.red, `1px solid ${palette.red}`)}><Icon name="Phone" size={16} /> Call 112</a>
          </>
        ) : (
          <>
            <a href="tel:108" style={btn(palette.red, "#fff")}><Icon name="Phone" size={16} /> Call 108 · Ambulance</a>
            <div style={{ display: "grid", gridTemplateColumns: d.contact ? "1fr 1fr" : "1fr", gap: 6 }}>
              {d.contact && (
                <a href={tel(d.contact)} style={btn("#fff", palette.red, `1px solid ${palette.red}`)}><Icon name="Phone" size={15} /> Call family</a>
              )}
              <a
                href="https://www.google.com/maps/search/hospital+near+me"
                target="_blank"
                rel="noopener noreferrer"
                style={btn("#fff", palette.red, `1px solid ${palette.red}`)}
              >
                <Icon name="MapPin" size={15} /> Nearest hospital
              </a>
            </div>
          </>
        )}
      </div>
      <div style={{ fontSize: 11.5, color: "#7a2a22" }}>
        Shown because of the words you typed. This check doesn't use AI.
      </div>
    </div>
  );
}
