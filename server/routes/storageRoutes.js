import express from "express";
import { authenticateToken, roleAuth } from "../middleware/roleAuth.js";
import { upload } from "../utils/upload.js";
import { createDynamicStorageRateLimiter } from "../services/storageSecurityService.js";
import {
  getStorageOverview,
  uploadFilesDirectly,
  listUserFiles,
  getStoredFileById,
  downloadStoredFile,
  deleteStoredFile,
  getRecycleBin,
  restoreFromRecycleBin,
  permanentlyDeleteFromRecycleBin,
  emptyRecycleBin,
  getUserStorageAnalytics,
  getOrganizationStorageOverview,
  getOrganizationMembersStorage,
  getOrganizationMemberStorageDetail,
} from "../controller/storageController.js";

const router = express.Router();
const downloadRateLimiter = createDynamicStorageRateLimiter("download");

const orgMonitorRoles = ["org_admin", "admin", "manager", "super_admin"];

// User storage APIs
router.get("/overview", authenticateToken, getStorageOverview);
router.get("/analytics", authenticateToken, getUserStorageAnalytics);
router.post("/upload", authenticateToken, upload.array("files", 10), uploadFilesDirectly);
router.get("/files", authenticateToken, listUserFiles);
router.get("/files/:id", authenticateToken, getStoredFileById);
router.get("/files/:id/download", authenticateToken, downloadRateLimiter, downloadStoredFile);
router.delete("/files/:id", authenticateToken, deleteStoredFile);

// Recycle Bin APIs
router.get("/recycle-bin", authenticateToken, getRecycleBin);
router.post("/recycle-bin/:id/restore", authenticateToken, restoreFromRecycleBin);
router.delete("/recycle-bin/empty", authenticateToken, emptyRecycleBin);
router.delete("/recycle-bin/:id/permanent", authenticateToken, permanentlyDeleteFromRecycleBin);

// Organization Admin / Manager storage monitoring APIs
router.get(
  "/organization/overview",
  authenticateToken,
  roleAuth(orgMonitorRoles),
  getOrganizationStorageOverview
);
router.get(
  "/organization/members",
  authenticateToken,
  roleAuth(orgMonitorRoles),
  getOrganizationMembersStorage
);
router.get(
  "/organization/members/:userId",
  authenticateToken,
  roleAuth(orgMonitorRoles),
  getOrganizationMemberStorageDetail
);

export default router;
