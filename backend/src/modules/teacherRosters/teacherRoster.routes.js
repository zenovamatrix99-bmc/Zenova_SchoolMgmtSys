"use strict";

const express = require("express");
const controller = require("./teacherRoster.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { authorize } = require("../../middlewares/role.middleware");

const router = express.Router();

router.use(authenticate, authorize("admin"));
router.get("/class-teachers", controller.getClassTeachers);
router.post("/class-teachers", controller.saveClassTeacher);
router.get("/fixed", controller.getFixedSlots);
router.post("/fixed", controller.createFixedSlot);
router.delete("/fixed/:id", controller.deleteFixedSlot);

module.exports = router;
