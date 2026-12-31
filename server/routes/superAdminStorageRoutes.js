import express from "express";
import { authenticateToken, roleAuth } from "../middleware/roleAuth.js";
import {
  getPlatformStorageOverview,
  listPlatformUsersStorage,
  getPlatformUserStorageDetail,
  updateUserQuotaOverride,
  updateUserUploadRestriction,
  listStorageTransactions,
  getStoragePlansAndSettings,
  createCustomStoragePlan,
  updateStoragePlan,
  updateStorageGlobalSettings,
  getStorageSecurityEvents,
  reviewStorageSecurityEvent,
  getReconciliationReports,
  triggerManualReconciliation,
  reconcileSpecificUserAccount,
  getPlatformConsumptionAnalytics,
} from "../controller/superAdminStorageController.js";

const router = express.Router();

const superAdminOnly = [authenticateToken, roleAuth(["super_admin"])];

router.get("/overview", ...superAdminOnly, getPlatformStorageOverview);
router.get("/users", ...superAdminOnly, listPlatformUsersStorage);
router.get("/users/:userId", ...superAdminOnly, getPlatformUserStorageDetail);
router.put("/users/:userId/quota", ...superAdminOnly, updateUserQuotaOverride);
router.put("/users/:userId/restriction", ...superAdminOnly, updateUserUploadRestriction);

router.get("/transactions", ...superAdminOnly, listStorageTransactions);

router.get("/plans", ...superAdminOnly, getStoragePlansAndSettings);
router.post("/plans", ...superAdminOnly, createCustomStoragePlan);
router.put("/plans/:licenceId", ...superAdminOnly, updateStoragePlan);
router.put("/settings", ...superAdminOnly, updateStorageGlobalSettings);

router.get("/security-events", ...superAdminOnly, getStorageSecurityEvents);
router.put("/security-events/:eventId/review", ...superAdminOnly, reviewStorageSecurityEvent);

router.get("/reconciliation", ...superAdminOnly, getReconciliationReports);
router.post("/reconcile", ...superAdminOnly, triggerManualReconciliation);
router.post("/reconcile/users/:userId", ...superAdminOnly, reconcileSpecificUserAccount);

router.get("/consumption", ...superAdminOnly, getPlatformConsumptionAnalytics);

export default router;
