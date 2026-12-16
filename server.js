const express = require("express");
const path = require("path");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config();

// Existing models
const Enquiry = require("./models/Enquiry");
const Quotation = require("./models/Quotation");

// Crane submission imports
const upload = require("./middleware/upload");
const {
  submitCrane,
  getApprovedCranes,
  getAllCranes,
  updateCraneStatus,
  deleteCrane,
} = require("./controller/craneController");
const { sendQuotationEmail } = require("./utils/sendEmail");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Home route
app.get("/", (req, res) => {
  res.send("Lekha Lifters backend is running");
});

// MongoDB connection
mongoose
  .connect(process.env.MONG_URI)
  .then(() => {
    console.log("MongoDB connected successfully");
  })
  .catch((error) => {
    console.log("Failed to connect to MongoDB:", error);
  });

// ===================================
// EXISTING ENQUIRY API
// ===================================

app.post("/api/enquiries", async (req, res) => {
  try {
    const { name, email, phone, message } = req.body;

    const newEnquiry = new Enquiry({
      name,
      email,
      phone,
      message,
    });

    await newEnquiry.save();

    res.status(201).json({
      success: true,
      message: "Sent successfully",
    });
  } catch (error) {
    console.log("Failed to save enquiry:", error);

    const statusCode = error.name === "ValidationError" ? 400 : 500;

    res.status(statusCode).json({
      success: false,
      message:
        error.name === "ValidationError" ? error.message : "Failed to send",
    });
  }
});

app.get("/api/enquiries", async (req, res) => {
  try {
    const enquiries = await Enquiry.find().sort({ createdAt: -1 });
    res.status(200).json({
      success: true,
      count: enquiries.length,
      enquiries,
    });
  } catch (error) {
    console.log("Failed to fetch enquiries:", error);
    res.status(500).json({
      success: false,
      message: "Unable to fetch enquiries.",
    });
  }
});

// ===================================
// EXISTING QUOTATION API
// ===================================

app.post("/api/quotation", async (req, res) => {
  try {
    const {
      product,
      Customername,
      phone,
      email,
      brand,
      model,
      Companyname,
      Quantity,
      requirements,
    } = req.body;

    const newQuotation = new Quotation({
      product: product || "General Enquiry",
      Customername,
      phone,
      email,
      brand,
      model,
      Companyname,
      Quantity: Number(Quantity) || 1,
      requirements,
    });

    await newQuotation.save();

    let emailSent = false;
    let emailError;

    try {
      await sendQuotationEmail({
        product: newQuotation.product,
        Customername: newQuotation.Customername,
        phone: newQuotation.phone,
        email: newQuotation.email,
        brand: newQuotation.brand,
        model: newQuotation.model,
        Companyname: newQuotation.Companyname,
        Quantity: newQuotation.Quantity,
        requirements: newQuotation.requirements,
      });
      emailSent = true;
    } catch (mailError) {
      console.error("Failed to send quotation email:", mailError.message);
      emailError = mailError.message;
    }

    res.status(201).json({
      success: true,
      emailSent,
      ...(emailError ? { emailError } : {}),
      message: emailSent
        ? "Quotation submitted and sent to email successfully."
        : "Quotation saved, but email delivery failed.",
      quotation: newQuotation,
    });
  } catch (error) {
    console.log("Failed to send quotation:", error);

    const statusCode = error.name === "ValidationError" ? 400 : 500;

    res.status(statusCode).json({
      success: false,
      message:
        error.name === "ValidationError" ? error.message : "Failed to send",
    });
  }
});

app.get("/api/quotations", async (req, res) => {
  try {
    const quotations = await Quotation.find().sort({ CreatedAt: -1 });
    res.status(200).json({
      success: true,
      count: quotations.length,
      quotations,
    });
  } catch (error) {
    console.log("Failed to fetch quotations:", error);
    res.status(500).json({
      success: false,
      message: "Unable to fetch quotations.",
    });
  }
});

app.patch("/api/quotations/:id/status", async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid quotation ID.",
      });
    }

    if (!["Pending", "Approved", "Closed"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status. Expected Pending, Approved, or Closed.",
      });
    }

    const quotation = await Quotation.findByIdAndUpdate(
      id,
      { status },
      { new: true, runValidators: true }
    );

    if (!quotation) {
      return res.status(404).json({
        success: false,
        message: "Quotation not found.",
      });
    }

    res.status(200).json({
      success: true,
      quotation,
    });
  } catch (error) {
    console.log("Failed to update quotation status:", error);
    res.status(500).json({
      success: false,
      message: "Unable to update quotation status.",
    });
  }
});

// ===================================
// NEW CRANE SUBMISSION API
// ===================================

// Customer submits crane with image
app.post("/api/cranes/submit", upload.single("image"), submitCrane);

// Website displays only approved cranes
app.get("/api/cranes/approved", getApprovedCranes);

// Admin crane management routes
app.get("/api/cranes", getAllCranes);
app.patch("/api/cranes/:id/status", updateCraneStatus);
app.delete("/api/cranes/:id", deleteCrane);

// ===================================
// ERROR HANDLING
// ===================================

app.use((err, req, res, next) => {
  console.error("Server error:", err);

  res.status(400).json({
    success: false,
    message: err.message || "Something went wrong",
  });
});

// ===================================
// START SERVER
// ===================================

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
