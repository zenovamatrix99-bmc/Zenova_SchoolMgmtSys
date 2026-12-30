"use strict";

const express = require("express");
const controller = require("./schoolTiming.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { authorize } = require("../../middlewares/role.middleware");

const router = express.Router();

router.get("/", authenticate, authorize("admin"), controller.getAll);
router.put("/:season/:wing", authenticate, authorize("admin"), controller.upsert);

module.exports = router;
