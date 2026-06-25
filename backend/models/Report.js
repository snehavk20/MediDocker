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
    encryptedPath: String,

fileName: String,

mimeType: String,

encryptedKey: String,

iv: String,

authTag: String,
})
);

module.exports = Report;
