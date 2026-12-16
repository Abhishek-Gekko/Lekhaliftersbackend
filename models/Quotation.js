const mongoose = require("mongoose");

const quotationScheme = new mongoose.Schema({
  product: {
    type: String,
    default: "General Enquiry",
  },

  Customername: {
    type: String,
    required: true,
  },

  phone: {
    type: String,
    required: true,
  },

  email: {
    type: String,
    required: true,
  },
  brand: {
    type: String,
    required: true,
  },

  model: {
    type: String,
    required: true,
  },

  Companyname: {
    type: String,
    required: true,
  },

  Quantity: {
    type: Number,
    required: true,
    min: 1,
  },

  requirements: {
    type: String,
  },

  status: {
    type: String,
    enum: ["Pending", "Approved", "Closed"],
    default: "Pending",
  },

  CreatedAt: {
    type: Date,
    default: Date.now,
  },
});

const Quotation = mongoose.model("QuoteScheme", quotationScheme);

module.exports = Quotation;
