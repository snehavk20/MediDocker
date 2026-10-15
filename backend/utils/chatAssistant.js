// ─── HEALTH ASSISTANT LOGIC ──────────────────────────────────────────────────
// 1. Red-flag rules (no AI)            -> emergency card, instantly
// 2. User's own health data            -> profile, medicines, last 3 CBC reports
// 3. Gemini (JSON answer)              -> follow-up question OR answer card
// Kept free of Express so it can be tested on its own.

const { checkRedFlags } = require("./redFlags");

const MAX_QUESTIONS = 2; // follow-up questions before the bot must answer

// CBC values worth mentioning in chat
const KEYS = {
  HGB: "Hemoglobin",
  WBC: "White blood cells",
  PLT: "Platelets",
  RBC: "Red blood cells",
  HCT: "Hematocrit",
  MCV: "MCV (red cell size)",
};

const clean = (v, max = 200) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const fmt = (n) => (Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10);
const status = (s) => {
  const v = String(s || "").toUpperCase();
  return ["LOW", "HIGH", "NORMAL"].includes(v) ? v : "";
};

// ─── HEALTH CONTEXT ──────────────────────────────────────────────────────────

/**
 * analyses: ReportAnalysis docs (any order). Uses the last 3 by date.
 * Returns lines like
 *   "Hemoglobin: 12.1 → 11.0 → 10.2 g/dL (latest LOW, falling)"
 */
function summarizeReports(analyses = []) {
  const dated = analyses
    .filter((a) => Array.isArray(a.parameters) && a.parameters.length)
    .map((a) => ({ a, when: new Date(a.reportDate || a.createdAt || 0) }))
    .sort((x, y) => x.when - y.when)
    .slice(-3);

  if (!dated.length) return { lines: [], latestDate: null, count: 0 };

  const lines = [];
  Object.entries(KEYS).forEach(([key, name]) => {
    const pts = [];
    let unit = "";
    dated.forEach(({ a }) => {
      const p = a.parameters.find((x) => x.key === key);
      if (!p || (p.suspect && !p.userVerified)) return;
      const value = Number(p.normalizedValue ?? p.value);
      if (!Number.isFinite(value)) return;
      unit = p.normalizedUnit || p.unit || unit;
      pts.push({ value, status: status(p.status) });
    });
    if (!pts.length) return;

    const last = pts[pts.length - 1];
    const notes = [];
    if (last.status && last.status !== "NORMAL") notes.push(`latest ${last.status}`);
    if (pts.length >= 2) {
      const first = pts[0].value;
      const change = first ? (last.value - first) / Math.abs(first) : 0;
      if (change <= -0.05) notes.push("falling");
      else if (change >= 0.05) notes.push("rising");
      else notes.push("steady");
    }
    // Only mention values that are out of range or changing
    if (!notes.length || (notes.length === 1 && notes[0] === "steady" && last.status === "NORMAL")) return;

    lines.push(
      `${name}: ${pts.map((p) => fmt(p.value)).join(" → ")}${unit ? " " + unit : ""}${
        notes.length ? ` (${notes.join(", ")})` : ""
      }`
    );
  });

  const latest = dated[dated.length - 1];
  const headline = latest.a?.prediction?.currentReport?.headline;
  if (headline) lines.push(`Latest report summary: ${clean(headline, 160)}`);

  return {
    lines,
    count: dated.length,
    latestDate: latest.when.toISOString().slice(0, 10),
  };
}

function medicinesFrom(prescriptions = []) {
  const names = [];
  prescriptions
    .slice()
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .slice(0, 3)
    .forEach((p) =>
      (p?.extractedData?.medicines || []).forEach((m) => {
        const n = clean(m.name, 40);
        if (n && !names.some((x) => x.toLowerCase() === n.toLowerCase())) names.push(n);
      })
    );
  return names.slice(0, 10);
}

/** Plain-text block for the prompt + a few facts for the UI. */
function buildHealthContext({ profile = {}, analyses = [], prescriptions = [] } = {}) {
  const list = (v) => (Array.isArray(v) ? v : []).map((x) => clean(x, 40)).filter(Boolean);
  const reports = summarizeReports(analyses);
  const meds = medicinesFrom(prescriptions);
  const allergies = list(profile.allergies);
  const conditions = list(profile.conditions);

  const lines = [];
  const basics = [profile.age && `${profile.age} years`, clean(profile.gender, 12)].filter(Boolean).join(", ");
  if (basics) lines.push(`Patient: ${basics}`);
  if (profile.pregnant === true) lines.push("Pregnant: yes");
  lines.push(`Known conditions: ${conditions.join(", ") || "none recorded"}`);
  lines.push(`Allergies: ${allergies.join(", ") || "none recorded"}`);
  lines.push(`Current medicines (from prescriptions): ${meds.join(", ") || "none recorded"}`);
  if (reports.count) {
    lines.push(`Blood reports: last ${reports.count}, latest dated ${reports.latestDate}`);
    if (reports.lines.length) reports.lines.forEach((l) => lines.push("  - " + l));
    else lines.push("  - All key blood values normal and steady");
  } else {
    lines.push("Blood reports: none uploaded");
  }

  return {
    text: lines.join("\n"),
    usedRecords: Boolean(reports.count || meds.length || conditions.length || allergies.length),
  };
}

// ─── CONVERSATION ────────────────────────────────────────────────────────────

/**
 * history: [{ role: "user" | "bot", text, kind? }]  (oldest first, from the widget)
 * Only the current "episode" counts: messages after the last answer card.
 */
function currentEpisode(history = []) {
  const h = (Array.isArray(history) ? history : [])
    .slice(-12)
    .map((m) => ({ role: m?.role === "user" ? "user" : "bot", text: clean(m?.text, 400), kind: m?.kind || "" }))
    .filter((m) => m.text);
  let start = 0;
  h.forEach((m, i) => {
    if (m.role === "bot" && (m.kind === "answer" || m.kind === "emergency")) start = i + 1;
  });
  const episode = h.slice(start);
  return {
    all: h,
    episode,
    questionsAsked: episode.filter((m) => m.role === "bot" && m.kind === "question").length,
    userText: episode.filter((m) => m.role === "user").map((m) => m.text).join(". "),
  };
}

function buildPrompt({ message, history, contextText, questionsAsked }) {
  const transcript = history.length
    ? history.map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text}`).join("\n")
    : "(no earlier messages)";
  const mustAnswer = questionsAsked >= MAX_QUESTIONS;

  return `You are the MediDocker Health Assistant inside a personal health-record app in India.
You help a user decide WHICH kind of doctor to see and HOW urgently. You are not a doctor.

RULES
- Never diagnose a disease and never name or suggest a medicine or dose.
- Use the patient's records below when they are relevant (e.g. falling hemoglobin with tiredness, an existing condition, an allergy). Do not invent records.
- Short, plain English a non-medical person understands. No markdown.
- Specialist names used in India: General Physician, Cardiologist, Dermatologist, ENT Specialist, Ophthalmologist, Gastroenterologist, Neurologist, Orthopedic, Pulmonologist, Gynecologist, Pediatrician, Psychiatrist, Endocrinologist, Nephrologist, Urologist, Hematologist, Dentist.
- urgency: "home" = home care and watch, "soon" = see a doctor within a few days, "now" = go to hospital today.
${mustAnswer ? "- You have already asked enough questions. You MUST reply with type \"answer\" now." : `- If one important detail is missing (how long, fever, how severe, age group), you may ask ONE short follow-up question with 2-4 tap options. You have asked ${questionsAsked} of ${MAX_QUESTIONS} questions so far. Prefer answering when you have enough.`}
- If the message is not about symptoms (greeting, thanks, general question), reply with type "info" in 1-3 short sentences and invite them to describe symptoms.

PATIENT RECORDS (from MediDocker)
${contextText}

CONVERSATION SO FAR
${transcript}

NEW MESSAGE
User: ${clean(message, 600)}

Reply with ONLY one JSON object, one of:
{"type":"question","question":"...","options":["...","..."]}
{"type":"answer","specialist":"...","urgency":"home|soon|now","why":"one line, max 20 words","recordNote":"one line linking to their records, or empty string","tellDoctor":["2-3 short points to mention"],"homeCare":["0-2 simple safe tips, only if urgency is home"]}
{"type":"info","reply":"..."}`;
}

// ─── GEMINI ──────────────────────────────────────────────────────────────────

// gemini-flash-latest always points to Google's current Flash model.
// If one model is busy (503) or gone (404), the next one is tried.
const MODELS = [
  process.env.GEMINI_MODEL,
  "gemini-flash-latest",
  "gemini-2.5-flash",
  "gemini-flash-lite-latest",
].filter(Boolean);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isBusy = (err) => /\b(503|429|500)\b|overloaded|high demand|unavailable|rate limit|quota/i.test(String(err?.message));
const isGone = (err) => /\b404\b|not found|not supported|no longer available/i.test(String(err?.message));

async function askGemini(prompt) {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY missing in backend/.env");
  const { GoogleGenerativeAI } = require("@google/generative-ai");
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);

  let lastErr;
  for (const name of [...new Set(MODELS)]) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const model = genAI.getGenerativeModel({
          model: name,
          generationConfig: { responseMimeType: "application/json", temperature: 0.3 },
        });
        const result = await model.generateContent(prompt);
        return result.response.text();
      } catch (err) {
        lastErr = err;
        if (isBusy(err) && attempt === 1) {
          await sleep(800); // short wait, then one retry
          continue;
        }
        if (isBusy(err) || isGone(err)) {
          console.warn(`CHATBOT: ${name} ${isBusy(err) ? "busy" : "unavailable"}, trying next model`);
          break; // next model
        }
        throw err; // wrong key etc.
      }
    }
  }
  throw lastErr;
}

// ─── OFFLINE QUICK MATCH ─────────────────────────────────────────────────────
// Used only when every Gemini model is busy, so the user still gets a useful
// answer card instead of an error.
const QUICK = [
  [/skin|rash|itch|acne|pimple|eczema|hair ?fall/, "Dermatologist", "Skin and hair problems are checked by a skin specialist."],
  [/\beye|vision|blurr|red eye/, "Ophthalmologist", "Eye problems need an eye specialist."],
  [/\bear|throat|nose|sinus|tonsil|hearing|voice/, "ENT Specialist", "Ear, nose and throat problems are treated by an ENT doctor."],
  [/tooth|teeth|gum|jaw pain/, "Dentist", "Tooth and gum problems need a dentist."],
  [/stomach|acidity|gas|vomit|diarr|loose motion|constipat|indigestion|abdomen/, "Gastroenterologist", "Stomach and digestion problems are checked by a gastro specialist."],
  [/palpitation|heart|blood pressure|\bbp\b/, "Cardiologist", "Heart and blood pressure concerns need a heart specialist."],
  [/headache|migraine|dizz|numb|tingl|memory/, "Neurologist", "Headaches and nerve symptoms are checked by a neurologist."],
  [/joint|knee|back pain|bone|fracture|sprain|shoulder|neck pain/, "Orthopedic", "Bone, joint and back pain are treated by an orthopedic doctor."],
  [/cough|asthma|wheez|phlegm|chest congestion/, "Pulmonologist", "Long cough or breathing issues are checked by a lung specialist."],
  [/period|menstru|pregnan|vaginal|pcos|pcod/, "Gynecologist", "Periods and pregnancy concerns need a gynecologist."],
  [/urine|urinat|kidney stone|burning pee/, "Urologist", "Urine problems are checked by a urologist."],
  [/sugar|diabet|thyroid|weight gain/, "Endocrinologist", "Sugar and thyroid problems need a hormone specialist."],
  [/anxiety|stress|depress|panic|can'?t sleep|insomnia|sad/, "Psychiatrist", "Mood, stress and sleep problems are treated by a mental health doctor."],
];

function quickAnswer(text, ctxText) {
  const t = String(text || "").toLowerCase();
  const hit = QUICK.find(([re]) => re.test(t));
  const [, specialist, why] = hit || [null, "General Physician", "A general physician can examine you first and refer you if needed."];

  // Mention a worrying blood trend if there is one
  const trend = String(ctxText || "").split("\n").find((l) => /latest (LOW|HIGH)|falling|rising/.test(l));

  return {
    type: "answer",
    specialist,
    urgency: "soon",
    why,
    recordNote: trend ? trend.replace(/^\s*-\s*/, "") : "",
    tellDoctor: ["When it started and how it changed", "Any medicines you are taking", "Your recent reports in MediDocker"],
    homeCare: [],
    quick: true,
  };
}

const URGENCY = ["home", "soon", "now"];

function parseAiJson(raw) {
  let obj;
  try {
    const s = String(raw || "").trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    const start = s.indexOf("{");
    const end = s.lastIndexOf("}");
    obj = JSON.parse(s.slice(start, end + 1));
  } catch {
    return { type: "info", reply: clean(raw, 600) || "Sorry, I couldn't understand that. Please describe your symptoms." };
  }

  const arr = (v, n, max = 120) => (Array.isArray(v) ? v : []).map((x) => clean(x, max)).filter(Boolean).slice(0, n);

  if (obj.type === "question" && obj.question) {
    const options = arr(obj.options, 4, 40);
    return { type: "question", question: clean(obj.question, 200), options };
  }
  if (obj.type === "answer" && obj.specialist) {
    return {
      type: "answer",
      specialist: clean(obj.specialist, 40),
      urgency: URGENCY.includes(obj.urgency) ? obj.urgency : "soon",
      why: clean(obj.why, 200),
      recordNote: clean(obj.recordNote, 200),
      tellDoctor: arr(obj.tellDoctor, 3),
      homeCare: obj.urgency === "home" ? arr(obj.homeCare, 2) : [],
    };
  }
  return { type: "info", reply: clean(obj.reply || obj.text || obj.why, 600) || "Please describe your symptoms." };
}

// ─── MAIN ────────────────────────────────────────────────────────────────────

/**
 * deps.loadRecords(): Promise<{ profile, analyses, prescriptions }>
 * deps.ask(prompt):   Promise<string>   (defaults to Gemini)
 */
async function handleChat({ message, history }, deps) {
  const text = clean(message, 600);
  if (!text) return { type: "info", reply: "Please type your symptoms." };

  const conv = currentEpisode(history);

  // 1. Danger signs: answer instantly, no AI
  const flag = checkRedFlags(`${conv.userText}. ${text}`);
  const records = await deps.loadRecords().catch(() => ({ profile: {} }));
  const contact = clean(records?.profile?.emergencyContact, 20);

  if (flag) return { type: "emergency", ...flag, contact };

  // 2 + 3. Records + AI
  const ctx = buildHealthContext(records || {});
  const prompt = buildPrompt({
    message: text,
    history: conv.all,
    contextText: ctx.text,
    questionsAsked: conv.questionsAsked,
  });

  let raw;
  try {
    raw = await (deps.ask || askGemini)(prompt);
  } catch (err) {
    console.log("CHATBOT AI UNAVAILABLE:", err?.message || err);
    return quickAnswer(`${conv.userText}. ${text}`, ctx.text);
  }
  const out = parseAiJson(raw);

  // Safety net: never ask more than MAX_QUESTIONS in a row
  if (out.type === "question" && conv.questionsAsked >= MAX_QUESTIONS) {
    return { type: "info", reply: "Thanks. Based on what you've told me, please see a General Physician who can examine you properly." };
  }
  if (out.type === "answer") out.usedRecords = Boolean(out.recordNote) && ctx.usedRecords;
  return out;
}

module.exports = {
  handleChat,
  buildHealthContext,
  summarizeReports,
  currentEpisode,
  buildPrompt,
  parseAiJson,
  quickAnswer,
  MAX_QUESTIONS,
};
