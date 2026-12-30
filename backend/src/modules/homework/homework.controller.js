"use strict";

const service = require("./homework.service");

function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function toCsv(rows) {
  if (rows.length === 0) return "";
  const columns = Object.keys(rows[0]);
  return [
    columns.map(csvCell).join(","),
    ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(",")),
  ].join("\r\n");
}

async function create(req, res, next) {
  try {
    const result = await service.createHomework(req.body, req.user);
    return res.status(201).json({
      success: true,
      message: "Homework created successfully.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

async function list(req, res, next) {
  try {
    const result = await service.listHomework(req.query, req.user);
    return res.status(200).json({ success: true, message: "Homework retrieved.", data: result });
  } catch (error) {
    return next(error);
  }
}

async function getById(req, res, next) {
  try {
    const result = await service.getHomework(req.params.id, req.user);
    return res.status(200).json({ success: true, message: "Homework retrieved.", data: result });
  } catch (error) {
    return next(error);
  }
}

async function getAssignmentStudents(req, res, next) {
  try {
    const result = await service.getAssignmentStudents(req.params.assignmentId, req.user);
    return res.status(200).json({ success: true, message: "Class roster retrieved.", data: result });
  } catch (error) {
    return next(error);
  }
}

async function update(req, res, next) {
  try {
    const result = await service.updateHomework(req.params.id, req.body, req.user);
    return res.status(200).json({ success: true, message: "Homework updated.", data: result });
  } catch (error) {
    return next(error);
  }
}

async function publish(req, res, next) {
  try {
    const result = await service.publishHomework(req.params.id, req.user);
    return res.status(200).json({ success: true, message: "Homework published.", data: result });
  } catch (error) {
    return next(error);
  }
}

async function archive(req, res, next) {
  try {
    const result = await service.archiveHomework(req.params.id, req.user);
    return res.status(200).json({ success: true, message: "Homework archived.", data: result });
  } catch (error) {
    return next(error);
  }
}

async function roster(req, res, next) {
  try {
    const result = await service.getRoster(req.params.id, req.user);
    return res.status(200).json({ success: true, message: "Submission roster retrieved.", data: result });
  } catch (error) {
    return next(error);
  }
}

async function reminders(req, res, next) {
  try {
    const result = await service.sendReminders(req.params.id, req.user);
    return res.status(200).json({
      success: true,
      message: `Reminder delivery completed: ${result.sent} sent, ${result.failed} failed, ${result.skipped} skipped.`,
      data: result,
    });
  } catch (error) {
    return next(error);
  }
}

async function submit(req, res, next) {
  try {
    const result = await service.submitHomework(req.params.id, req.body, req.user);
    return res.status(201).json({ success: true, message: "Homework submitted.", data: result });
  } catch (error) {
    return next(error);
  }
}

async function evaluate(req, res, next) {
  try {
    const result = await service.evaluateSubmission(
      req.params.id,
      req.params.submissionId,
      req.body,
      req.user
    );
    return res.status(200).json({ success: true, message: "Submission evaluated.", data: result });
  } catch (error) {
    return next(error);
  }
}

async function myHomework(req, res, next) {
  try {
    const result = await service.getMyHomework(req.user);
    return res.status(200).json({ success: true, message: "Homework retrieved.", data: result });
  } catch (error) {
    return next(error);
  }
}

async function classReport(req, res, next) {
  try {
    const result = await service.getClassReport(req.query, req.user);
    return res.status(200).json({ success: true, message: "Class homework report retrieved.", data: result });
  } catch (error) {
    return next(error);
  }
}

async function studentReport(req, res, next) {
  try {
    const result = await service.getStudentReport(req.query, req.user);
    return res.status(200).json({ success: true, message: "Student homework report retrieved.", data: result });
  } catch (error) {
    return next(error);
  }
}

async function exportReport(req, res, next) {
  try {
    const { type, rows } = await service.exportReport(req.query, req.user);
    const report = toCsv(rows);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="homework-${type}-report.csv"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    return res.status(200).send(report);
  } catch (error) {
    return next(error);
  }
}

async function addAttachment(req, res, next) {
  try {
    const mimeType = String(req.headers["content-type"] || "").split(";")[0].trim().toLowerCase();
    const result = await service.addAttachment(
      req.params.id,
      req.query.filename,
      mimeType,
      req.body,
      req.user
    );
    return res.status(201).json({ success: true, message: "Attachment uploaded.", data: result });
  } catch (error) {
    return next(error);
  }
}

async function deleteAttachment(req, res, next) {
  try {
    const result = await service.deleteAttachment(req.params.attachmentId, req.user);
    return res.status(200).json({ success: true, message: result.message, data: null });
  } catch (error) {
    return next(error);
  }
}

async function downloadAttachment(req, res, next) {
  try {
    const file = await service.downloadAttachment(req.params.attachmentId, req.user);
    const asciiName = file.file_name.replace(/[^A-Za-z0-9._ -]/g, "_");
    res.setHeader("Content-Type", file.mime_type);
    res.setHeader("Content-Length", file.size_bytes);
    res.setHeader("Content-Disposition", `attachment; filename="${asciiName}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    return res.status(200).send(file.file_data);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  create,
  list,
  getById,
  getAssignmentStudents,
  update,
  publish,
  archive,
  roster,
  reminders,
  submit,
  evaluate,
  myHomework,
  classReport,
  studentReport,
  exportReport,
  addAttachment,
  deleteAttachment,
  downloadAttachment,
};
