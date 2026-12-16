const nodemailer = require("nodemailer");

/**
 * Escapes HTML special characters to prevent injection inside email templates.
 * @param {unknown} value
 * @returns {string}
 */
const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/**
 * Creates a configured Nodemailer transporter from environment variables.
 */
const createTransporter = () => {
  const user = process.env.EMAIL_USER;
  const pass = process.env.EMAIL_PASS;

  if (!user || !pass) {
    throw new Error(
      "Email credentials are missing. Set EMAIL_USER and EMAIL_PASS in backend/.env."
    );
  }

  if (process.env.SMTP_HOST) {
    const port = Number(process.env.SMTP_PORT) || 587;
    const secure =
      process.env.SMTP_SECURE !== undefined
        ? process.env.SMTP_SECURE === "true"
        : port === 465;

    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure,
      auth: { user, pass },
    });
  }

  return nodemailer.createTransport({
    service: process.env.EMAIL_SERVICE || "gmail",
    auth: { user, pass },
  });
};

/**
 * Sends a formatted quotation request email directly to the business inbox.
 * @param {Object} quotation
 */
const sendQuotationEmail = async (quotation) => {
  const transporter = createTransporter();
  const receiver =
    process.env.QUOTATION_RECEIVER_EMAIL || process.env.EMAIL_USER;

  const {
    product = "General Enquiry",
    Customername,
    phone,
    email,
    brand,
    model,
    Companyname,
    Quantity,
    requirements,
  } = quotation;

  const subject = `New Quotation Request: ${product} (${brand} ${model}) - ${Companyname}`;

  const text = [
    "New Quotation Request - Lekha Lifters",
    "----------------------------------------",
    `Product: ${product}`,
    `Brand: ${brand}`,
    `Model: ${model}`,
    `Quantity: ${Quantity}`,
    "",
    `Customer Name: ${Customername}`,
    `Company Name: ${Companyname}`,
    `Phone: ${phone}`,
    `Email: ${email}`,
    `Requirements: ${requirements || "None provided"}`,
  ].join("\n");

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #111827;">
      <div style="background: #111827; color: #ffffff; padding: 20px 24px; border-radius: 12px 12px 0 0;">
        <h2 style="margin: 0; font-size: 20px;">New Quotation Request</h2>
        <p style="margin: 6px 0 0; color: #d1d5db; font-size: 13px;">Lekha Lifters Website</p>
      </div>
      <div style="border: 1px solid #e5e7eb; border-top: none; padding: 24px; border-radius: 0 0 12px 12px;">
        <h3 style="margin: 0 0 12px; font-size: 16px;">Equipment Details</h3>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 20px;">
          <tr><td style="padding: 6px 0; color: #6b7280; width: 150px;">Product</td><td style="padding: 6px 0; font-weight: 600;">${escapeHtml(product)}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Brand</td><td style="padding: 6px 0;">${escapeHtml(brand)}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Model</td><td style="padding: 6px 0;">${escapeHtml(model)}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Quantity</td><td style="padding: 6px 0;">${escapeHtml(Quantity)}</td></tr>
        </table>

        <h3 style="margin: 0 0 12px; font-size: 16px;">Customer Details</h3>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tr><td style="padding: 6px 0; color: #6b7280; width: 150px;">Customer Name</td><td style="padding: 6px 0; font-weight: 600;">${escapeHtml(Customername)}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Company Name</td><td style="padding: 6px 0;">${escapeHtml(Companyname)}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Phone</td><td style="padding: 6px 0;">${escapeHtml(phone)}</td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280;">Email</td><td style="padding: 6px 0;"><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></td></tr>
          <tr><td style="padding: 6px 0; color: #6b7280; vertical-align: top;">Requirements</td><td style="padding: 6px 0;">${escapeHtml(requirements || "None provided")}</td></tr>
        </table>
      </div>
    </div>
  `;

  await transporter.sendMail({
    from: `"Lekha Lifters Website" <${process.env.EMAIL_USER}>`,
    to: receiver,
    replyTo: email,
    subject,
    text,
    html,
  });
};

module.exports = { sendQuotationEmail };
