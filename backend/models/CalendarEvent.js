const mongoose = require("mongoose");

// OLD calendar events (before Visits & Appointments). Only read once per user to
// copy them into the Visit collection - see routes/visitRoutes.js.
const calendarEventSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    date: Number, // day of month
    month: Number, // 0-11
    year: Number,
    type: String,
    label: String,
    color: String,
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.CalendarEvent || mongoose.model("CalendarEvent", calendarEventSchema);
