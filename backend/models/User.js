const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({

  name: {
    type: String,
    required: true,
  },

  email: {
    type: String,
    required: true,
    unique: true,
  },

  password: {
    type: String,
    required: true,
  },

  // age: Number,
  // gender: String,
  // bloodGroup: String,
  // height: Number,
  // weight: Number,
  // bmi: Number,

  // allergies: {
  //   type: [String],
  //   default: [],
  // },

  // conditions: {
  //   type: [String],
  //   default: [],
  // },

  // emergencyContact: {
  //   type: String,
  //   default: "",
  // },

  isVerified: {
    type: Boolean,
    default: false,
  },

  otp: String,
  otpExpires: Date,

});

module.exports = mongoose.model("User", userSchema);