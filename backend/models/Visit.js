const mongoose = require("mongoose");

// ─── VISITS & APPOINTMENTS ───────────────────────────────────────────────────
// One record for everything that used to live in two places:
//   - Doctor Visits  (who, where, phone numbers, why, notes)
//   - Calendar       (date, time, type, reminders)
// A record starts as an "upcoming" appointment and becomes a "completed" visit
// after it happens, so the whole history of a visit stays in one place.
//
// The model keeps the old "DoctorVisit" name, so every visit saved before the
// merge is still here (Mongo collection: doctorvisits).

const TYPES = ["appointment", "test", "medicine", "exercise", "other"];
const STATUSES = ["upcoming", "completed", "missed", "cancelled"];

const visitSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },

    // what + when
    type: { type: String, enum: TYPES, default: "appointment" },
    status: { type: String, enum: STATUSES }, // empty on old records: worked out from the date
    date: { type: String, default: "" }, // "YYYY-MM-DD" (local); empty = not scheduled yet
    time: { type: String, default: "" }, // "HH:MM"

    // who + where
    doctor: String,
    specialty: String,
    doctorPhone: String,
    hospital: String,
    hospitalPhone: String,

    // why + what happened
    reason: String,
    notes: String,
    contact: String, // legacy field, kept so old data is not lost

    // alerts: how many days before to remind (0 = on the day, -1 = no reminder)
    remindDaysBefore: { type: Number, default: 1, min: -1, max: 30 },

    // set on records copied over from the old Calendar
    legacyCalendarId: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true }
);

visitSchema.index({ userId: 1, date: -1 });
// an old calendar event can only be copied once
visitSchema.index(
  { legacyCalendarId: 1 },
  { unique: true, partialFilterExpression: { legacyCalendarId: { $exists: true } } }
);

const Visit = mongoose.models.DoctorVisit || mongoose.model("DoctorVisit", visitSchema);

module.exports = Visit;
module.exports.TYPES = TYPES;
module.exports.STATUSES = STATUSES;
