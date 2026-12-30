"use strict";

const express = require("express");
const controller = require("./homework.controller");
const { authenticate } = require("../../middlewares/auth.middleware");
const { authorize } = require("../../middlewares/role.middleware");

const router = express.Router();
const rawFileBody = express.raw({ type: "*/*", limit: "10mb" });

router.get("/my", authenticate, authorize("student"), controller.myHomework);
router.get("/reports/classes", authenticate, authorize("admin", "teacher"), controller.classReport);
router.get("/reports/students", authenticate, authorize("admin", "teacher"), controller.studentReport);
router.get("/reports/export", authenticate, authorize("admin", "teacher"), controller.exportReport);
router.get(
  "/assignments/:assignmentId/students",
  authenticate,
  authorize("admin", "teacher"),
  controller.getAssignmentStudents
);
router.get(
  "/attachments/:attachmentId",
  authenticate,
  authorize("admin", "teacher", "student"),
  controller.downloadAttachment
);
router.delete(
  "/attachments/:attachmentId",
  authenticate,
  authorize("admin", "teacher"),
  controller.deleteAttachment
);
router.post(
  "/:id/attachments",
  authenticate,
  authorize("admin", "teacher"),
  rawFileBody,
  controller.addAttachment
);
router.post("/:id/submissions", authenticate, authorize("student"), controller.submit);
router.patch(
  "/:id/submissions/:submissionId",
  authenticate,
  authorize("admin", "teacher"),
  controller.evaluate
);
router.get("/:id/roster", authenticate, authorize("admin", "teacher"), controller.roster);
router.post("/:id/reminders", authenticate, authorize("admin", "teacher"), controller.reminders);
router.post("/:id/publish", authenticate, authorize("admin", "teacher"), controller.publish);
router.post("/", authenticate, authorize("admin", "teacher"), controller.create);
router.get("/", authenticate, authorize("admin", "teacher"), controller.list);
router.get("/:id", authenticate, authorize("admin", "teacher", "student"), controller.getById);
router.patch("/:id", authenticate, authorize("admin", "teacher"), controller.update);
router.delete("/:id", authenticate, authorize("admin", "teacher"), controller.archive);

module.exports = router;
