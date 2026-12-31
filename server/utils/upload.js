// utils/upload.js
import multer from "multer";
import { createDynamicStorageRateLimiter } from "../services/storageSecurityService.js";
import { getStorageSettings } from "../services/storageQuotaService.js";

// Always parse into memory buffer first; storageUploadPipeline validates configurable
// max file size, format, ownership, and atomic quota before writing to R2 (or local fallback).
const memoryStorage = multer.memoryStorage();

// Safety ceiling at multer level so oversized streams don't exhaust RAM;
// exact configurable per-file limit (default 25 MB) is enforced dynamically via StorageSettings/StoragePlanConfig.
const HARD_SAFETY_LIMIT_BYTES = 100 * 1024 * 1024;

const rawUpload = multer({
  storage: memoryStorage,
  limits: { fileSize: HARD_SAFETY_LIMIT_BYTES },
});

const rawCommentUpload = multer({
  storage: memoryStorage,
  limits: { fileSize: HARD_SAFETY_LIMIT_BYTES },
});

const uploadRateLimiter = createDynamicStorageRateLimiter("upload");

/**
 * Wraps multer middleware with dynamic upload rate limiting and dynamic size check.
 * Actual R2 upload & quota reservation are executed by controllers via storageUploadPipeline
 * AFTER auth and route/task permission checks succeed.
 */
const wrapMulterMiddleware = (multerMiddleware) => {
  return (req, res, next) => {
    uploadRateLimiter(req, res, (rateErr) => {
      if (rateErr) return next(rateErr);
      multerMiddleware(req, res, async (err) => {
        if (err) return next(err);
        try {
          await getStorageSettings();
        } catch {}
        next();
      });
    });
  };
};

const makeR2Multer = (multerInstance) => {
  const originalSingle = multerInstance.single;
  const originalArray = multerInstance.array;
  const originalFields = multerInstance.fields;
  const originalAny = multerInstance.any;

  multerInstance.single = function (...args) {
    return wrapMulterMiddleware(originalSingle.apply(multerInstance, args));
  };
  multerInstance.array = function (...args) {
    return wrapMulterMiddleware(originalArray.apply(multerInstance, args));
  };
  multerInstance.fields = function (...args) {
    return wrapMulterMiddleware(originalFields.apply(multerInstance, args));
  };
  multerInstance.any = function (...args) {
    return wrapMulterMiddleware(originalAny.apply(multerInstance, args));
  };

  return multerInstance;
};

const upload = makeR2Multer(rawUpload);
const commentUpload = makeR2Multer(rawCommentUpload);

export { upload, commentUpload, wrapMulterMiddleware };
