import path from "path";
import {
  StorageSecurityEvent,
  SecurityEventType,
  SecuritySeverity,
} from "../modals/storageSecurityEventModal.js";
import {
  StorageSettings,
  DEFAULT_ALLOWED_MIME_TYPES,
  DEFAULT_ALLOWED_EXTENSIONS,
  DEFAULT_BLOCKED_EXTENSIONS,
} from "../modals/storageSettingsModal.js";

// In-memory sliding window rate limit buckets (keyed by `${action}:${userId}`)
const rateBuckets = new Map();

export const extractClientMeta = (req) => ({
  ipAddress:
    req?.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() ||
    req?.ip ||
    req?.connection?.remoteAddress ||
    null,
  userAgent: req?.get ? req.get("user-agent") : req?.headers?.["user-agent"] || null,
});

/**
 * Sanitizes a user-supplied filename, preventing path traversal and control chars.
 */
export const sanitizeFilename = (originalName = "file") => {
  const base = path.basename(String(originalName || "file").replace(/\0/g, ""));
  const cleaned = base
    .replace(/[/\\?%*:|"<>]/g, "_")
    .replace(/\.\.+/g, ".")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || cleaned === "." || cleaned === "..") {
    return `file-${Date.now()}`;
  }
  return cleaned.slice(0, 180);
};

/**
 * Detects path traversal or dangerous filename patterns (e.g., double extensions).
 */
export const inspectFilenameSecurity = (
  originalName = "",
  blockedExtensions = DEFAULT_BLOCKED_EXTENSIONS
) => {
  const raw = String(originalName || "");
  if (!raw) {
    return { safe: false, reason: "Empty filename", eventType: SecurityEventType.SUSPICIOUS_FILENAME };
  }
  if (raw.includes("\0") || raw.includes("..") || raw.includes("/") || raw.includes("\\")) {
    return {
      safe: false,
      reason: "Path traversal or illegal separator characters detected in filename",
      eventType: SecurityEventType.PATH_TRAVERSAL_ATTEMPT,
    };
  }

  const lower = raw.toLowerCase();
  const ext = path.extname(lower);
  if (ext && blockedExtensions.includes(ext)) {
    return {
      safe: false,
      reason: `Executable or blocked extension (${ext}) is not permitted`,
      eventType: SecurityEventType.SUSPICIOUS_FILENAME,
    };
  }

  // Check multi-extension tricks like invoice.pdf.exe
  const parts = lower.split(".");
  if (parts.length > 2) {
    for (let i = 1; i < parts.length; i++) {
      if (blockedExtensions.includes(`.${parts[i]}`)) {
        return {
          safe: false,
          reason: `Suspicious multi-extension filename (${raw})`,
          eventType: SecurityEventType.SUSPICIOUS_FILENAME,
        };
      }
    }
  }

  return { safe: true };
};

/**
 * Validates MIME type and file extension against configurable storage settings.
 */
export const validateFileFormat = (file, settings = null, customAllowedMimes = null) => {
  const allowedMimes =
    customAllowedMimes || settings?.allowedMimeTypes || DEFAULT_ALLOWED_MIME_TYPES;
  const allowedExtensions = settings?.allowedExtensions || DEFAULT_ALLOWED_EXTENSIONS;
  const blockedExtensions = settings?.blockedExtensions || DEFAULT_BLOCKED_EXTENSIONS;

  const originalName = file?.originalname || file?.originalName || "file";
  const mimeType = String(file?.mimetype || file?.mimeType || "").toLowerCase();
  const ext = path.extname(originalName).toLowerCase();

  const filenameCheck = inspectFilenameSecurity(originalName, blockedExtensions);
  if (!filenameCheck.safe) {
    return {
      valid: false,
      code: "SUSPICIOUS_FILE",
      message: filenameCheck.reason,
      eventType: filenameCheck.eventType,
    };
  }

  if (ext && blockedExtensions.includes(ext)) {
    return {
      valid: false,
      code: "UNSUPPORTED_FORMAT",
      message: `File extension "${ext}" is blocked for security reasons.`,
      eventType: SecurityEventType.UNSUPPORTED_FORMAT,
    };
  }

  const mimeOk = allowedMimes.map((m) => m.toLowerCase()).includes(mimeType);
  const extOk = !ext || allowedExtensions.map((e) => e.toLowerCase()).includes(ext);

  if (!mimeOk || !extOk) {
    return {
      valid: false,
      code: "UNSUPPORTED_FORMAT",
      message: `Unsupported file format (${ext || mimeType || "unknown"}).`,
      eventType: SecurityEventType.UNSUPPORTED_FORMAT,
    };
  }

  return { valid: true, ext, mimeType };
};

/**
 * Records a storage security event. Never throws so business flows remain resilient.
 */
export const logSecurityEvent = async ({
  userId = null,
  organizationId = null,
  eventType,
  severity = SecuritySeverity.LOW,
  description,
  ipAddress = null,
  userAgent = null,
  metadata = {},
}) => {
  try {
    return await StorageSecurityEvent.create({
      userId,
      organizationId,
      eventType,
      severity,
      description,
      ipAddress,
      userAgent,
      metadata,
    });
  } catch (err) {
    console.error("[StorageSecurityService] Failed to log event:", err.message);
    return null;
  }
};

/**
 * Checks sliding-window activity spikes and logs elevated security events for admin review.
 * Does NOT auto-suspend users; flags for Super Admin review.
 */
export const evaluateMisuseThresholds = async ({
  userId,
  organizationId = null,
  eventType,
  ipAddress = null,
  userAgent = null,
  settings = null,
}) => {
  if (!userId) return;

  try {
    const cfg = settings || (await StorageSettings.findOne({ key: "GLOBAL_STORAGE_SETTINGS" }).lean());
    const thresholds = cfg?.misuseThresholds || {
      churnCountInWindow: 15,
      failedUploadsInWindow: 10,
      quotaViolationsInWindow: 5,
      downloadSpikeCount: 60,
      windowMinutes: 60,
    };

    const windowStart = new Date(Date.now() - (thresholds.windowMinutes || 60) * 60 * 1000);

    if (eventType === SecurityEventType.QUOTA_EXCEEDED_ATTEMPT) {
      const count = await StorageSecurityEvent.countDocuments({
        userId,
        eventType: SecurityEventType.QUOTA_EXCEEDED_ATTEMPT,
        createdAt: { $gte: windowStart },
      });
      if (count === thresholds.quotaViolationsInWindow) {
        await logSecurityEvent({
          userId,
          organizationId,
          eventType: SecurityEventType.QUOTA_EXCEEDED_ATTEMPT,
          severity: SecuritySeverity.HIGH,
          description: `Repeated quota bypass attempts detected (${count} attempts in ${thresholds.windowMinutes}m).`,
          ipAddress,
          userAgent,
          metadata: { count, windowMinutes: thresholds.windowMinutes, escalated: true },
        });
      }
    }

    if (
      eventType === SecurityEventType.OVERSIZED_FILE ||
      eventType === SecurityEventType.UNSUPPORTED_FORMAT
    ) {
      const count = await StorageSecurityEvent.countDocuments({
        userId,
        eventType: {
          $in: [
            SecurityEventType.OVERSIZED_FILE,
            SecurityEventType.UNSUPPORTED_FORMAT,
            SecurityEventType.QUOTA_EXCEEDED_ATTEMPT,
          ],
        },
        createdAt: { $gte: windowStart },
      });
      if (count === thresholds.failedUploadsInWindow) {
        await logSecurityEvent({
          userId,
          organizationId,
          eventType: SecurityEventType.FAILED_UPLOAD_SPIKE,
          severity: SecuritySeverity.MEDIUM,
          description: `Repeated failed upload attempts detected (${count} in ${thresholds.windowMinutes}m).`,
          ipAddress,
          userAgent,
          metadata: { count, windowMinutes: thresholds.windowMinutes },
        });
      }
    }
  } catch (err) {
    console.warn("[StorageSecurityService] Threshold check error:", err.message);
  }
};

/**
 * Tracks upload/delete churn and download spikes using StorageTransaction/in-memory counters.
 */
export const checkRateLimit = ({ userId, action = "upload", maxRequests, windowMinutes }) => {
  const key = `${action}:${String(userId)}`;
  const now = Date.now();
  const windowMs = (windowMinutes || 15) * 60 * 1000;
  const max = maxRequests || (action === "upload" ? 30 : 120);

  let timestamps = rateBuckets.get(key) || [];
  timestamps = timestamps.filter((ts) => now - ts < windowMs);

  if (timestamps.length >= max) {
    rateBuckets.set(key, timestamps);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil((timestamps[0] + windowMs - now) / 1000),
      count: timestamps.length,
    };
  }

  timestamps.push(now);
  rateBuckets.set(key, timestamps);

  // Periodically prune stale map entries if large
  if (rateBuckets.size > 5000) {
    for (const [k, list] of rateBuckets.entries()) {
      if (list.length === 0 || now - list[list.length - 1] > windowMs) {
        rateBuckets.delete(k);
      }
    }
  }

  return { allowed: true, remaining: max - timestamps.length, count: timestamps.length };
};

/**
 * Middleware factory for dynamic storage upload/download rate limiting.
 */
export const createDynamicStorageRateLimiter = (action = "upload") => {
  return async (req, res, next) => {
    try {
      const userId = req.user?.id || req.user?._id || req.ip;
      if (!userId) return next();

      const settings = await StorageSettings.findOne({ key: "GLOBAL_STORAGE_SETTINGS" }).lean();
      const limits = settings?.rateLimits || {};
      const maxRequests =
        action === "upload"
          ? limits.uploadMaxRequestsPerWindow || 30
          : limits.downloadMaxRequestsPerWindow || 120;
      const windowMinutes =
        action === "upload"
          ? limits.uploadWindowMinutes || 15
          : limits.downloadWindowMinutes || 15;

      const check = checkRateLimit({ userId, action, maxRequests, windowMinutes });
      if (!check.allowed) {
        const meta = extractClientMeta(req);
        await logSecurityEvent({
          userId: req.user?.id || null,
          organizationId: req.user?.organizationId || null,
          eventType:
            action === "upload"
              ? SecurityEventType.RATE_LIMIT_HIT
              : SecurityEventType.HIGH_DOWNLOAD_VOLUME,
          severity: SecuritySeverity.HIGH,
          description: `${action === "upload" ? "Upload" : "Download"} rate limit exceeded (${check.count} requests in ${windowMinutes}m).`,
          ...meta,
          metadata: { action, maxRequests, windowMinutes, retryAfterSeconds: check.retryAfterSeconds },
        });

        return res.status(429).json({
          success: false,
          code: "RATE_LIMIT_EXCEEDED",
          message: `Too many ${action} requests. Please try again in ${check.retryAfterSeconds} seconds.`,
          retryAfterSeconds: check.retryAfterSeconds,
        });
      }

      next();
    } catch (err) {
      next();
    }
  };
};
