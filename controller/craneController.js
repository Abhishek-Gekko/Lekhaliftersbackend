
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const CraneSubmission = require("../models/CraneSubmission");
const cloudinary = require("../config/cloudinary");
const { Readable } = require("stream");

const UPLOADS_DIR = path.join(__dirname, "..", "uploads");

const MIME_TO_EXT = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

const isCloudinaryConfigured = () => {
  const name = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const key = process.env.CLOUDINARY_API_KEY?.trim();
  const secret = process.env.CLOUDINARY_API_SECRET?.trim();
  return (
    Boolean(name && key && secret) &&
    name !== "your_cloud_name" &&
    key !== "your_api_key" &&
    secret !== "your_api_secret"
  );
};

// Save image buffer to local uploads/ folder when Cloudinary credentials are not set
const saveImageLocally = async (file, req) => {
  await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
  const ext = MIME_TO_EXT[file.mimetype] || ".jpg";
  const filename = `${Date.now()}-${crypto.randomUUID()}${ext}`;
  await fs.promises.writeFile(path.join(UPLOADS_DIR, filename), file.buffer);
  return {
    secure_url: `${req.protocol}://${req.get("host")}/uploads/${filename}`,
    public_id: `local:${filename}`,
  };
};

// Delete uploaded image from Cloudinary or local uploads/ folder
const deleteUploadedImage = async (publicId) => {
  if (!publicId) return;
  if (publicId.startsWith("local:")) {
    const filename = path.basename(publicId.slice("local:".length));
    await fs.promises.unlink(path.join(UPLOADS_DIR, filename)).catch((err) => {
      if (err.code !== "ENOENT") console.error("Local image cleanup error:", err);
    });
    return;
  }
  await cloudinary.uploader.destroy(publicId);
};

// Upload image buffer to Cloudinary
const uploadToCloudinary = (buffer) => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: "lekha-lifters/customer-cranes",
        resource_type: "image",
      },
      (error, result) => {
        if (error) {
          reject(error);
        } else {
          resolve(result);
        }
      }
    );

    Readable.from(buffer).pipe(uploadStream);
  });
};

// POST: Submit a crane
const submitCrane = async (req, res) => {
  let uploadedImage;

  try {
    const {
      customerName,
      companyName,
      email,
      craneBrand,
      craneModel,
      location,
      message,
      consentGiven,
    } = req.body;

    const isNonEmptyString = (val) =>
      typeof val === "string" && val.trim().length > 0;

    // Validate required fields
    if (
      !isNonEmptyString(customerName) ||
      !isNonEmptyString(companyName) ||
      !isNonEmptyString(email) ||
      !isNonEmptyString(craneBrand) ||
      !isNonEmptyString(craneModel)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please fill in all required fields.",
      });
    }

    // Validate email
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email.trim())) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address.",
      });
    }

    // Validate consent
    if (consentGiven !== "true" && consentGiven !== true) {
      return res.status(400).json({
        success: false,
        message: "Customer consent is required.",
      });
    }

    // Validate image
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: "Please upload a crane image.",
      });
    }

    // Upload image to Cloudinary (or local uploads/ fallback if Cloudinary is unconfigured)
    uploadedImage = isCloudinaryConfigured()
      ? await uploadToCloudinary(req.file.buffer)
      : await saveImageLocally(req.file, req);

    // Save submission in MongoDB
    const newCrane = await CraneSubmission.create({
      customerName: customerName.trim(),
      companyName: companyName.trim(),
      email: email.trim().toLowerCase(),
      craneBrand: craneBrand.trim(),
      craneModel: craneModel.trim(),
      location: location?.trim() || "",
      message: message?.trim() || "",

      imageUrl: uploadedImage.secure_url,
      imagePublicId: uploadedImage.public_id,

      consentGiven: true,
      consentTimestamp: new Date(),
      consentVersion: "v1.0-2026",

      status: "pending",
    });

    return res.status(201).json({
      success: true,
      message: "Crane submitted successfully. It is awaiting admin approval.",
      crane: {
        id: newCrane._id,
        status: newCrane.status,
      },
    });
  } catch (error) {
    console.error("Crane submission error:", error);

    // Remove uploaded image if MongoDB save fails
    if (uploadedImage?.public_id) {
      try {
        await deleteUploadedImage(uploadedImage.public_id);
      } catch (cleanupError) {
        console.error("Image cleanup error:", cleanupError);
      }
    }

    return res.status(500).json({
      success: false,
      message: "Unable to submit crane. Please try again.",
    });
  }
};

// GET: Fetch only approved cranes
const getApprovedCranes = async (req, res) => {
  try {
    const cranes = await CraneSubmission.find({
      status: "approved",
    })
      .select(
        "customerName companyName craneBrand craneModel location message imageUrl createdAt"
      )
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: cranes.length,
      cranes,
    });
  } catch (error) {
    console.error("Fetch cranes error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch cranes.",
    });
  }
};

// GET: Fetch all cranes (for admin moderation)
const getAllCranes = async (req, res) => {
  try {
    const cranes = await CraneSubmission.find().sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: cranes.length,
      cranes,
    });
  } catch (error) {
    console.error("Fetch all cranes error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch crane submissions.",
    });
  }
};

// PATCH: Update crane approval status
const updateCraneStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const rawStatus = req.body?.status;
    const normalizedStatus =
      typeof rawStatus === "string" ? rawStatus.trim().toLowerCase() : "";

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid crane submission ID.",
      });
    }

    if (!["pending", "approved", "rejected"].includes(normalizedStatus)) {
      return res.status(400).json({
        success: false,
        message: "Invalid status. Expected pending, approved, or rejected.",
      });
    }

    const crane = await CraneSubmission.findByIdAndUpdate(
      id,
      { status: normalizedStatus },
      { new: true, runValidators: true }
    );

    if (!crane) {
      return res.status(404).json({
        success: false,
        message: "Crane submission not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: `Crane status updated to ${normalizedStatus}.`,
      crane,
    });
  } catch (error) {
    console.error("Update crane status error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update crane status.",
    });
  }
};

// DELETE: Remove crane submission and its Cloudinary image
const deleteCrane = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid crane submission ID.",
      });
    }

    const crane = await CraneSubmission.findByIdAndDelete(id);

    if (!crane) {
      return res.status(404).json({
        success: false,
        message: "Crane submission not found.",
      });
    }

    if (crane.imagePublicId) {
      try {
        await deleteUploadedImage(crane.imagePublicId);
      } catch (cleanupError) {
        console.error("Image cleanup error:", cleanupError);
      }
    }

    return res.status(200).json({
      success: true,
      message: "Crane submission deleted.",
    });
  } catch (error) {
    console.error("Delete crane error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete crane submission.",
    });
  }
};

module.exports = {
  submitCrane,
  getApprovedCranes,
  getAllCranes,
  updateCraneStatus,
  deleteCrane,
};
