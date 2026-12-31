import mongoose from "mongoose";
import Contact from "../modals/contactModal.js";
import { sanitizeString } from "../middleware/sanitizationMiddleware.js";

const ALLOWED_TOPICS = [
  "Product Demo",
  "Onboarding Help",
  "Billing & Plans",
  "Product Support",
  "Feedback",
  "Partnership",
  "Other",
];

const ALLOWED_STATUSES = ["open", "in_progress", "completed"];

const normalizeStatusInput = (value) => {
  if (typeof value !== "string") return "";
  const cleaned = value.trim().toLowerCase();
  if (cleaned === "inprogress" || cleaned === "in-progress") return "in_progress";
  return cleaned;
};

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Validate and sanitize incoming contact form payload.
 */
const parseAndValidateContactPayload = (body = {}) => {
  const clean = {
    name: typeof body.name === "string" ? sanitizeString(body.name, "strict").trim() : "",
    email: typeof body.email === "string" ? sanitizeString(body.email, "strict").trim().toLowerCase() : "",
    phone: typeof body.phone === "string" ? sanitizeString(body.phone, "strict").trim() : "",
    companyName:
      typeof body.companyName === "string" ? sanitizeString(body.companyName, "strict").trim() : "",
    industry: typeof body.industry === "string" ? sanitizeString(body.industry, "strict").trim() : "",
    role: typeof body.role === "string" ? sanitizeString(body.role, "strict").trim() : "",
    topic: typeof body.topic === "string" ? sanitizeString(body.topic, "strict").trim() : "Product Demo",
    description:
      typeof body.description === "string" ? sanitizeString(body.description, "strict").trim() : "",
    source: typeof body.source === "string" ? sanitizeString(body.source, "strict").trim() : "website_contact_form",
    employeeCount: body.employeeCount,
  };

  const errors = {};

  if (!clean.name) {
    errors.name = "Full name is required.";
  } else if (clean.name.length > 150) {
    errors.name = "Full name cannot exceed 150 characters.";
  }

  if (!clean.email) {
    errors.email = "Work email is required.";
  } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean.email)) {
    errors.email = "Please provide a valid email address.";
  }

  const phoneDigits = clean.phone.replace(/\D/g, "");
  if (!clean.phone) {
    errors.phone = "Phone number is required.";
  } else if (phoneDigits.length < 7 || phoneDigits.length > 15) {
    errors.phone = "Please provide a valid phone number (7–15 digits).";
  }

  if (!clean.companyName) {
    errors.companyName = "Company name is required.";
  } else if (clean.companyName.length > 200) {
    errors.companyName = "Company name cannot exceed 200 characters.";
  }

  if (!clean.industry) {
    errors.industry = "Industry is required.";
  } else if (clean.industry.length > 150) {
    errors.industry = "Industry cannot exceed 150 characters.";
  }

  const empCount = Number(clean.employeeCount);
  if (
    clean.employeeCount === undefined ||
    clean.employeeCount === null ||
    String(clean.employeeCount).trim() === ""
  ) {
    errors.employeeCount = "Number of employees is required.";
  } else if (Number.isNaN(empCount) || !Number.isInteger(empCount) || empCount < 1) {
    errors.employeeCount = "Number of employees must be a whole number of 1 or more.";
  } else {
    clean.employeeCount = empCount;
  }

  if (!clean.description) {
    errors.description = "Description is required.";
  } else if (clean.description.length < 10) {
    errors.description = "Description must be at least 10 characters.";
  } else if (clean.description.length > 2000) {
    errors.description = "Description cannot exceed 2000 characters.";
  }

  if (!ALLOWED_TOPICS.includes(clean.topic)) {
    clean.topic = "Other";
  }

  return { clean, errors };
};

/**
 * @desc Submit a new Contact Us inquiry
 * @route POST /api/contact
 * @access Public
 */
export const createContact = async (req, res) => {
  try {
    const { clean, errors } = parseAndValidateContactPayload(req.body);

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        message: "Validation failed. Please check the highlighted fields.",
        errors,
      });
    }

    const contact = await Contact.create({
      ...clean,
      ipAddress:
        (typeof req.headers["x-forwarded-for"] === "string"
          ? req.headers["x-forwarded-for"].split(",")[0].trim()
          : null) ||
        req.ip ||
        null,
      userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : null,
    });

    return res.status(201).json({
      success: true,
      message: "Thank you for contacting TaskSetu. Our team will reach out shortly.",
      data: {
        id: contact._id,
        name: contact.name,
        email: contact.email,
        phone: contact.phone,
        companyName: contact.companyName,
        industry: contact.industry,
        employeeCount: contact.employeeCount,
        role: contact.role,
        topic: contact.topic,
        description: contact.description,
        status: contact.status,
        createdAt: contact.createdAt,
      },
    });
  } catch (error) {
    console.error("[ContactController] Error creating contact inquiry:", error);

    if (error.name === "ValidationError") {
      const validationErrors = {};
      for (const [key, err] of Object.entries(error.errors || {})) {
        validationErrors[key] = err.message;
      }
      return res.status(400).json({
        success: false,
        message: "Validation failed.",
        errors: validationErrors,
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to submit contact inquiry.",
      error: error.message,
    });
  }
};

/**
 * @desc Get all Contact Us inquiries with pagination and filters
 * @route GET /api/contact
 * @access Private (Super Admin)
 */
export const getContacts = async (req, res) => {
  try {
    const { status, industry, topic, search, page = 1, limit = 20 } = req.query;

    const parsedPage = Math.max(1, parseInt(page, 10) || 1);
    const parsedLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (parsedPage - 1) * parsedLimit;

    const query = {};

    const normalizedStatus = normalizeStatusInput(status);
    if (normalizedStatus && ALLOWED_STATUSES.includes(normalizedStatus)) {
      query.status =
        normalizedStatus === "open"
          ? { $in: ["open", "new"] }
          : normalizedStatus;
    }
    if (industry && typeof industry === "string" && industry.trim()) {
      query.industry = industry.trim();
    }
    if (topic && ALLOWED_TOPICS.includes(topic)) {
      query.topic = topic;
    }
    if (search && typeof search === "string" && search.trim()) {
      const regex = new RegExp(escapeRegex(search.trim()), "i");
      query.$or = [
        { name: regex },
        { email: regex },
        { companyName: regex },
        { phone: regex },
        { industry: regex },
        { description: regex },
      ];
    }

    const [contacts, totalCount, openCount, inProgressCount, completedCount] =
      await Promise.all([
        Contact.find(query).sort({ createdAt: -1 }).skip(skip).limit(parsedLimit).lean(),
        Contact.countDocuments(query),
        Contact.countDocuments({ status: { $in: ["open", "new"] } }),
        Contact.countDocuments({ status: "in_progress" }),
        Contact.countDocuments({ status: "completed" }),
      ]);

    const normalizedContacts = contacts.map((item) => ({
      ...item,
      status: item.status === "new" ? "open" : item.status,
    }));

    return res.status(200).json({
      success: true,
      data: {
        contacts: normalizedContacts,
        statusCounts: {
          total: openCount + inProgressCount + completedCount,
          open: openCount,
          in_progress: inProgressCount,
          completed: completedCount,
        },
        pagination: {
          currentPage: parsedPage,
          totalPages: Math.ceil(totalCount / parsedLimit),
          totalCount,
          limit: parsedLimit,
        },
      },
    });
  } catch (error) {
    console.error("[ContactController] Error fetching contact inquiries:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch contact inquiries.",
      error: error.message,
    });
  }
};

/**
 * @desc Get a single Contact Us inquiry by ID
 * @route GET /api/contact/:id
 * @access Private (Super Admin)
 */
export const getContactById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid contact inquiry ID.",
      });
    }

    const contact = await Contact.findById(id).lean();
    if (!contact) {
      return res.status(404).json({
        success: false,
        message: "Contact inquiry not found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: contact,
    });
  } catch (error) {
    console.error("[ContactController] Error fetching contact inquiry by ID:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch contact inquiry.",
      error: error.message,
    });
  }
};

/**
 * @desc Update Contact Us inquiry status
 * @route PATCH /api/contact/:id/status
 * @access Private (Super Admin)
 */
export const updateContactStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body || {};

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid contact inquiry ID.",
      });
    }

    const normalizedStatus = normalizeStatusInput(status);
    if (!normalizedStatus || !ALLOWED_STATUSES.includes(normalizedStatus)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Allowed values: ${ALLOWED_STATUSES.join(", ")}`,
      });
    }

    const updated = await Contact.findByIdAndUpdate(
      id,
      { status: normalizedStatus },
      { new: true, runValidators: true },
    ).lean();

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Contact inquiry not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Contact inquiry status updated successfully.",
      data: updated,
    });
  } catch (error) {
    console.error("[ContactController] Error updating contact status:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update contact inquiry status.",
      error: error.message,
    });
  }
};
