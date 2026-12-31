import mongoose from "mongoose";

const contactSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Full name is required"],
      trim: true,
      maxlength: [150, "Full name cannot exceed 150 characters"],
    },
    email: {
      type: String,
      required: [true, "Work email is required"],
      trim: true,
      lowercase: true,
      maxlength: [254, "Email cannot exceed 254 characters"],
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Please provide a valid email address"],
      index: true,
    },
    phone: {
      type: String,
      required: [true, "Phone number is required"],
      trim: true,
      maxlength: [30, "Phone number cannot exceed 30 characters"],
    },
    companyName: {
      type: String,
      required: [true, "Company name is required"],
      trim: true,
      maxlength: [200, "Company name cannot exceed 200 characters"],
    },
    industry: {
      type: String,
      required: [true, "Industry is required"],
      trim: true,
      maxlength: [150, "Industry cannot exceed 150 characters"],
      index: true,
    },
    employeeCount: {
      type: Number,
      required: [true, "Number of employees is required"],
      min: [1, "Number of employees must be at least 1"],
    },
    role: {
      type: String,
      trim: true,
      maxlength: [150, "Role cannot exceed 150 characters"],
      default: "",
    },
    topic: {
      type: String,
      enum: [
        "Product Demo",
        "Onboarding Help",
        "Billing & Plans",
        "Product Support",
        "Feedback",
        "Partnership",
        "Other",
      ],
      default: "Product Demo",
      index: true,
    },
    description: {
      type: String,
      required: [true, "Description is required"],
      trim: true,
      maxlength: [2000, "Description cannot exceed 2000 characters"],
    },
    status: {
      type: String,
      enum: ["open", "in_progress", "completed"],
      default: "open",
      index: true,
    },
    source: {
      type: String,
      trim: true,
      default: "website_contact_form",
    },
    ipAddress: {
      type: String,
      default: null,
    },
    userAgent: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

contactSchema.index({ createdAt: -1 });
contactSchema.index({ status: 1, createdAt: -1 });

const Contact = mongoose.models.Contact || mongoose.model("Contact", contactSchema);

export default Contact;
export { Contact };
