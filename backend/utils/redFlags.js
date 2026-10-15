// ─── RED-FLAG CHECK (no AI) ──────────────────────────────────────────────────
// Fixed rules that catch danger signs in what the user typed. Runs BEFORE the
// AI, so an emergency card shows instantly and never depends on Gemini.
// Each rule: regex patterns; a match right after "no / not / without ..." is
// ignored ("no chest pain" is not an emergency).

const NEGATION = /\b(no|not|without|never|nahi|nahin|denies|don'?t have|doesn'?t have|didn'?t have)\b[^.!?]{0,20}$/;

const RULES = [
  {
    id: "heart",
    title: "Chest pain can be a heart emergency",
    patterns: [
      /\b(chest|seene|sine|seena)\s*(me|mein|main)?\s*(pain|dard|tight\w*|pressure|heav\w*|discomfort)/,
      /\bpain in (my |the )?chest\b/,
      /\bheart attack\b/,
      /\bleft arm (pain|numb\w*)/,
    ],
    steps: ["Call 108 now", "Sit down and rest. Do not walk or drive", "Loosen tight clothes"],
  },
  {
    id: "stroke",
    title: "These can be signs of a stroke",
    patterns: [
      /\bface\s+(is\s+)?(droop\w*|numb\w*|crooked|twist\w*)/,
      /\bslurred speech\b/,
      /\b(can'?t|cannot|unable to) (speak|talk) (properly|clearly)?/,
      /\bone side (of (my|the|his|her) (body|face) )?(is )?(weak|numb|not moving)/,
      /\b(sudden|suddenly)\b[^.]{0,20}\b(confus\w*|vision loss|can'?t see|numb\w*|weak\w*)/,
      /\bworst headache\b/,
      /\bstroke\b/,
      /\bparaly[sz]\w*/,
    ],
    steps: ["Call 108 now. Every minute matters", "Note the time the symptoms started", "Do not give food or water"],
  },
  {
    id: "breathing",
    title: "Serious breathing trouble",
    patterns: [
      /\b(can'?t|cannot|unable to|difficulty|trouble|hard to|struggling to)\s+(breath\w*)/,
      /\bshort(ness)? of breath\b/,
      /\bbreathless\w*/,
      /\bgasping\b/,
      /\bchoking\b/,
      /\blips? (are |is )?(turning )?blue\b/,
      /\bsaa?ns\b[^.]{0,15}\b(nahi|problem|takleef|phool)/,
    ],
    steps: ["Call 108 now", "Sit upright, do not lie flat", "Use an inhaler if a doctor prescribed one"],
  },
  {
    id: "unconscious",
    title: "Fainting, fits or not responding",
    patterns: [
      /\bunconscious\b/,
      /\b(fainted|passed out|blacked out)\b/,
      /\bnot respond\w*/,
      /\bunresponsive\b/,
      /\bbehosh\b/,
      /\b(seizure|fits|convulsion)s?\b/,
    ],
    steps: ["Call 108 now", "Lay the person on their side", "Do not put anything in their mouth"],
  },
  {
    id: "bleeding",
    title: "Heavy bleeding",
    patterns: [
      /\b(heavy|severe|lot of|lots of|non stop|nonstop)\s+bleed\w*/,
      /\bbleed\w*\b[^.]{0,15}\b(won'?t|not|doesn'?t) stop/,
      /\b(vomit\w*|cough\w*)( up)? blood\b/,
      /\bblood in (my )?(vomit|cough)\b/,
    ],
    steps: ["Call 108 now", "Press firmly on the wound with a clean cloth", "Keep the person lying down"],
  },
  {
    id: "allergy",
    title: "Possible severe allergic reaction",
    patterns: [
      /\b(throat|tongue|lips?|face)\s+(is |are )?(swell\w*|swollen)/,
      /\bswell\w* (of|in) (my |the )?(throat|tongue|lips?|face)\b/,
      /\banaphyla\w*/,
      /\bsevere allergic\b/,
    ],
    steps: ["Call 108 now", "Use an adrenaline pen if a doctor prescribed one", "Sit upright if breathing is hard"],
  },
  {
    id: "poison",
    title: "Possible poisoning or overdose",
    patterns: [
      /\bpoison\w*/,
      /\boverdose\w*/,
      /\btook too many (pills|tablets|medicines?)\b/,
      /\b(drank|swallowed)\b[^.]{0,15}\b(bleach|acid|phenyl|kerosene|chemical|pesticide)/,
    ],
    steps: ["Call 108 now", "Do not try to make them vomit", "Keep the packet or bottle to show the doctor"],
  },
  {
    id: "pregnancy",
    title: "Bleeding or severe pain in pregnancy",
    patterns: [
      /\bpregnan\w*\b[^.]{0,30}\b(bleed\w*|severe pain|water broke)/,
      /\b(bleed\w*|severe pain)\b[^.]{0,30}\bpregnan\w*/,
    ],
    steps: ["Call 108 now", "Lie down on your left side", "Do not eat or drink until a doctor sees you"],
  },
  {
    id: "head",
    title: "Head injury warning signs",
    patterns: [
      /\bhead (injury|hit|trauma)\b[^.]{0,40}\b(vomit\w*|unconscious|confus\w*|bleed\w*|drows\w*)/,
      /\b(accident|fell|fall)\b[^.]{0,30}\bhead\b[^.]{0,30}\b(vomit\w*|unconscious|bleed\w*)/,
    ],
    steps: ["Call 108 now", "Keep the person still", "Do not give painkillers before a doctor sees them"],
  },
];

// Fever + stiff neck together
const COMBOS = [
  {
    id: "meningitis",
    title: "Fever with a stiff neck needs urgent care",
    all: [/\bfever\w*|\bbukhar\b/, /\bstiff neck\b|\bneck (is )?stiff\b/],
    steps: ["Go to a hospital now or call 108", "Avoid bright light", "Do not wait for it to pass"],
  },
];

// Self-harm: different card (helpline instead of ambulance first)
const SELF_HARM = [
  /\bsuicid\w*/,
  /\bkill (my ?self|myself)\b/,
  /\bend (my|it) (life|all)\b/,
  /\bwant to die\b/,
  /\bself[- ]harm\w*/,
  /\bhurt(ing)? myself\b/,
  /\bmarna chahta|marna chahti\b/,
];

function matchPattern(text, re) {
  const g = new RegExp(re.source, "g");
  let m;
  while ((m = g.exec(text))) {
    const before = text.slice(Math.max(0, m.index - 30), m.index);
    if (!NEGATION.test(before)) return true;
    if (m.index === g.lastIndex) g.lastIndex++;
  }
  return false;
}

/**
 * Returns null, or an emergency card:
 * { kind: "emergency" | "selfharm", id, title, steps[] }
 */
function checkRedFlags(rawText) {
  const text = String(rawText || "").toLowerCase().replace(/\s+/g, " ");
  if (!text.trim()) return null;

  if (SELF_HARM.some((re) => matchPattern(text, re))) {
    return {
      kind: "selfharm",
      id: "selfharm",
      title: "Please talk to someone right now",
      steps: [
        "You don't have to go through this alone",
        "Call Tele-MANAS on 14416 (free, 24×7, many languages)",
        "If you are in danger now, call 112",
      ],
    };
  }

  for (const rule of RULES) {
    if (rule.patterns.some((re) => matchPattern(text, re))) {
      return { kind: "emergency", id: rule.id, title: rule.title, steps: rule.steps };
    }
  }

  for (const c of COMBOS) {
    if (c.all.every((re) => matchPattern(text, re))) {
      return { kind: "emergency", id: c.id, title: c.title, steps: c.steps };
    }
  }

  return null;
}

module.exports = { checkRedFlags };
