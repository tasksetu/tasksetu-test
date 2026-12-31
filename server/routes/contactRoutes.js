import express from "express";
import cors from "cors";
import rateLimit from "express-rate-limit";
import {
  createContact,
  getContacts,
  getContactById,
  updateContactStatus,
} from "../controller/contactController.js";
import { authenticateToken } from "../middleware/roleAuth.js";
import { requireSuperAdmin } from "../middleware/superAdminAuth.js";

const router = express.Router();

const contactSubmitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: {
    success: false,
    message: "Too many contact requests from this IP. Please try again later.",
    error: "CONTACT_RATE_LIMIT",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const publicContactCors = cors({
  origin: true,
  methods: ["POST", "OPTIONS"],
  allowedHeaders: ["Content-Type", "X-Requested-With"],
});
router.options("/", publicContactCors);
router.post("/", publicContactCors, contactSubmitLimiter, createContact);
router.get("/", authenticateToken, requireSuperAdmin, getContacts);
router.get("/:id", authenticateToken, requireSuperAdmin, getContactById);

/**
 * @swagger
 * /api/contact/{id}/status:
 *   patch:
 *     summary: Update a Contact Us inquiry status (Super Admin)
 *     tags: [Contact]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: ["open", "in_progress", "completed"]
 *     responses:
 *       200:
 *         description: Status updated
 *       400:
 *         description: Invalid ID or status
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Forbidden
 *       404:
 *         description: Not found
 */
router.patch("/:id/status", authenticateToken, requireSuperAdmin, updateContactStatus);

export default router;