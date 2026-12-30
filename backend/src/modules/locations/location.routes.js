"use strict";

const express = require("express");
const { authenticate } = require("../../middlewares/auth.middleware");
const { authorize } = require("../../middlewares/role.middleware");
const locationController = require("./location.controller");

const router = express.Router();
const adminOnly = [authenticate, authorize("admin")];

router.get("/states", ...adminOnly, locationController.getStates);
router.get("/cities", ...adminOnly, locationController.getCities);
router.get("/localities", ...adminOnly, locationController.getLocalities);
router.get("/pincodes", ...adminOnly, locationController.getPincodes);

module.exports = router;
