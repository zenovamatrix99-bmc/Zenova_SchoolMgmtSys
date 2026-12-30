"use strict";

const express = require("express");
const controller = require("./dashboard.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { authorize } = require("../../middlewares/role.middleware");

const router = express.Router();

router.get("/admin-summary", authenticate, authorize("admin"), controller.getAdminSummary);

module.exports = router;
