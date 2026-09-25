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

  age: Number,
  gender: String,
  bloodGroup: String,
  height: Number,
  weight: Number,
  bmi: Number,

  allergies: {
    type: [String],
    default: [],
  },

  conditions: {
    type: [String],
    default: [],
  },

  // Optional information the user chooses to give for CBC trend interpretation
  symptoms: { type: [String], default: [] },
  medications: { type: [String], default: [] },
  pregnant: { type: Boolean, default: null },

  emergencyContact: {
    type: String,
    default: "",
  },

  // isVerified: {
  //   type: Boolean,
  //   default: false,
  // },

  // otp: String,
  // otpExpires: Date,

});

module.exports = mongoose.model("User", userSchema);