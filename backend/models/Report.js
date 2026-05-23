const mongoose = require("mongoose");

const withUser = (fields) =>
  new mongoose.Schema(
    {
      userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
      },
      ...fields,
    },
    { timestamps: true }
  );

const Report = mongoose.model(
  "Report",
  withUser({
    filePath: String,
    fileName: String,
    mimeType: String,
  })
);

module.exports = Report;