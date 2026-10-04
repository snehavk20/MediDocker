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
    {
      timestamps: true,
      // Never send file locations or decryption material to the browser
      toJSON: {
        transform: (_doc, ret) => {
          delete ret.encryptedPath;
          delete ret.encryptedKey;
          delete ret.iv;
          delete ret.authTag;
          return ret;
        },
      },
    }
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

// Date the blood sample was collected / report issued (read from the report,
// or the upload date). Used to order reports for trend analysis.
reportDate: Date,
})
);

module.exports = Report;
