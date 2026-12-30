"use strict";

const express = require("express");
const accessRequestController = require("./accessRequest.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { authorize } = require("../../middlewares/role.middleware");

const router = express.Router();

router.post("/accounts", accessRequestController.submitAccountRequest);
router.post("/password-resets", accessRequestController.submitPasswordResetRequest);
router.post("/accounts/complete-setup", accessRequestController.completeAccountSetup);
router.post("/password-resets/complete", accessRequestController.completePasswordReset);

router.get("/", authenticate, authorize("admin"), accessRequestController.getRequests);
router.post("/:id/approve", authenticate, authorize("admin"), accessRequestController.issueAccountSetupLink);
router.post("/:id/send-setup-link", authenticate, authorize("admin"), accessRequestController.issueAccountSetupLink);
router.post("/:id/send-reset-link", authenticate, authorize("admin"), accessRequestController.issuePasswordResetLink);
router.post("/:id/reject", authenticate, authorize("admin"), accessRequestController.rejectRequest);

module.exports = router;
