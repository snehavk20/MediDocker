const express = require("express");
const mongoose = require("mongoose");

const auth = require("../middleware/authMiddleware");
const Visit = require("../models/Visit");
const CalendarEvent = require("../models/CalendarEvent");

const { TYPES, STATUSES } = Visit;
const router = express.Router();

// ─── HELPERS ─────────────────────────────────────────────────────────────────

const wrap = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    console.error("Visits API error:", err);
    res.status(500).json({ error: err.message });
  });

const userIdOf = (req) => req.user?.userId;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const TEXT_FIELDS = ["doctor", "specialty", "doctorPhone", "hospital", "hospitalPhone", "reason", "notes"];

const pad = (n) => String(n).padStart(2, "0");

// Only accept known fields, trimmed and size-limited. `partial` = PUT.
function cleanBody(body = {}, partial = false) {
  const out = {};
  const errors = [];

  for (const f of TEXT_FIELDS) {
    if (body[f] !== undefined) out[f] = String(body[f] ?? "").trim().slice(0, f === "notes" ? 4000 : 300);
  }

  if (body.type !== undefined) {
    if (TYPES.includes(body.type)) out.type = body.type;
    else errors.push(`type must be one of ${TYPES.join(", ")}`);
  }
  if (body.status !== undefined) {
    if (STATUSES.includes(body.status)) out.status = body.status;
    else errors.push(`status must be one of ${STATUSES.join(", ")}`);
  }
  if (body.date !== undefined) {
    const d = String(body.date || "");
    if (d === "" || DATE_RE.test(d)) out.date = d;
    else errors.push("date must look like YYYY-MM-DD");
  }
  if (body.time !== undefined) {
    const t = String(body.time || "");
    if (t === "" || TIME_RE.test(t)) out.time = t;
    else errors.push("time must look like HH:MM");
  }
  if (body.remindDaysBefore !== undefined) {
    const n = Number(body.remindDaysBefore);
    if (Number.isInteger(n) && n >= -1 && n <= 30) out.remindDaysBefore = n;
    else errors.push("remindDaysBefore must be a whole number from -1 to 30");
  }

  if (!partial) {
    if (!out.type) out.type = "appointment";
    if (!out.status) out.status = "upcoming";
    const hasWhat = out.reason || out.doctor || out.hospital;
    if (!hasWhat) errors.push("add a doctor, a hospital or a reason");
    if (!out.date && out.status !== "upcoming") errors.push("a past visit needs a date");
  }

  return { data: out, errors };
}

// Copy this user's old Calendar events into Visits (runs once; idempotent).
// Parallel requests for the same user share one run.
const running = new Map();
function migrateCalendar(userId) {
  const key = String(userId);
  if (!running.has(key)) {
    running.set(key, copyCalendar(userId).finally(() => running.delete(key)));
  }
  return running.get(key);
}

async function copyCalendar(userId) {
  const events = await CalendarEvent.find({ userId }).lean();
  if (!events.length) return 0;

  const already = new Set(
    (await Visit.find({ userId, legacyCalendarId: { $in: events.map((e) => e._id) } }, "legacyCalendarId").lean()).map(
      (v) => String(v.legacyCalendarId)
    )
  );

  const docs = events
    .filter((e) => !already.has(String(e._id)))
    .filter((e) => Number.isInteger(e.year) && Number.isInteger(e.month) && Number.isInteger(e.date))
    .map((e) => ({
      userId,
      type: TYPES.includes(e.type) ? e.type : "other",
      date: `${e.year}-${pad(e.month + 1)}-${pad(e.date)}`,
      reason: e.label || "Appointment",
      remindDaysBefore: 1,
      legacyCalendarId: e._id,
      // status left empty: the app works it out from the date
    }));

  if (docs.length) {
    try {
      await Visit.insertMany(docs, { ordered: false });
    } catch (err) {
      if (err.code !== 11000 && !err.writeErrors) throw err; // duplicates = already copied
    }
  }
  await CalendarEvent.deleteMany({ userId, _id: { $in: events.map((e) => e._id) } });
  return docs.length;
}

const validId = (id) => mongoose.Types.ObjectId.isValid(id);

// ─── ROUTES ──────────────────────────────────────────────────────────────────

// GET /api/visits            -> everything (newest date first)
// GET /api/visits?from=&to=  -> only dates in that range (YYYY-MM-DD)
router.get(
  "/",
  auth,
  wrap(async (req, res) => {
    const userId = userIdOf(req);
    await migrateCalendar(userId);

    const filter = { userId };
    const { from, to } = req.query;
    if ((from && DATE_RE.test(from)) || (to && DATE_RE.test(to))) {
      filter.date = {};
      if (from && DATE_RE.test(from)) filter.date.$gte = from;
      if (to && DATE_RE.test(to)) filter.date.$lte = to;
    }

    const visits = await Visit.find(filter).sort({ date: -1, time: -1, createdAt: -1 }).lean();
    res.json(visits);
  })
);

router.post(
  "/",
  auth,
  wrap(async (req, res) => {
    const { data, errors } = cleanBody(req.body);
    if (errors.length) return res.status(400).json({ error: errors.join("; ") });
    const saved = await Visit.create({ ...data, userId: userIdOf(req) });
    res.status(201).json(saved);
  })
);

router.put(
  "/:id",
  auth,
  wrap(async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ error: "Invalid id" });
    const { data, errors } = cleanBody(req.body, true);
    if (errors.length) return res.status(400).json({ error: errors.join("; ") });

    const updated = await Visit.findOneAndUpdate(
      { _id: req.params.id, userId: userIdOf(req) },
      { $set: data },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(404).json({ error: "Not found" });
    res.json(updated);
  })
);

router.delete(
  "/:id",
  auth,
  wrap(async (req, res) => {
    if (!validId(req.params.id)) return res.status(400).json({ error: "Invalid id" });
    const gone = await Visit.findOneAndDelete({ _id: req.params.id, userId: userIdOf(req) });
    if (!gone) return res.status(404).json({ error: "Not found" });
    res.json({ success: true });
  })
);

module.exports = router;
