"use strict";

const express = require("express");
const ctrl = require("./classSubjectMapping.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { authorize } = require("../../middlewares/role.middleware");

const router = express.Router();

router.get("/", authenticate, authorize("admin"), ctrl.getAll);
router.put("/:classId", authenticate, authorize("admin"), ctrl.setForClass);
router.post("/", authenticate, authorize("admin"), ctrl.create);
router.delete("/:id", authenticate, authorize("admin"), ctrl.remove);

module.exports = router;
