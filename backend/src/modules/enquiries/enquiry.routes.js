"use strict";

const express = require("express");
const controller = require("./enquiry.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { authorize } = require("../../middlewares/role.middleware");

const router = express.Router();
router.use(authenticate, authorize("admin"));
router.get("/", controller.getAll);
router.post("/", controller.create);
router.patch("/:id/status", controller.updateStatus);

module.exports = router;
