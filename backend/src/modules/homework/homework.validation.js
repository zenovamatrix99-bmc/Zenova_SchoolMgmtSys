"use strict";

const crypto = require("crypto");

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SUBMISSION_TYPES = ["text", "url"];
const TARGET_MODES = ["class", "selected_students"];

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function validateId(value, label = "homework ID") {
  if (typeof value !== "string" || !UUID_REGEX.test(value)) {
    throw createError(`Invalid ${label}.`);
  }
  return value;
}

function parseDate(value, label, { optional = false } = {}) {
  if ((value === null || value === undefined || value === "") && optional) return null;
  if (typeof value !== "string" || !Number.isFinite(Date.parse(value))) {
    throw createError(`${label} must be a valid ISO date-time.`);
  }
  return new Date(value).toISOString();
}

function validateHomeworkPayload(body, { allowPastDue = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw createError("Request body must be a valid JSON object.");
  }

  const title = typeof body.title === "string" ? body.title.trim() : "";
  const instructions = typeof body.instructions === "string" ? body.instructions.trim() : "";
  const assignmentId = validateId(body.teacher_assignment_id, "teacher assignment ID");
  const submissionType = body.submission_type || "text";
  const targetMode = body.target_mode || "class";
  const dueAt = parseDate(body.due_at, "Due date");
  const publishAt = parseDate(body.publish_at, "Publish date", { optional: true });
  const maxMarks = Number(body.max_marks);
  const latePenaltyPercent = Number(body.late_penalty_percent ?? 0);
  const allowLate = body.allow_late === true;
  const lateUntil = parseDate(body.late_until, "Late submission cutoff", { optional: true });

  if (!title || title.length > 200) throw createError("Title is required and must be 200 characters or fewer.");
  if (instructions.length > 20000) throw createError("Instructions must be 20,000 characters or fewer.");
  if (!SUBMISSION_TYPES.includes(submissionType)) throw createError("Submission type must be text or URL.");
  if (!TARGET_MODES.includes(targetMode)) throw createError("Target mode must be class or selected_students.");
  if (!Number.isFinite(maxMarks) || maxMarks <= 0 || maxMarks > 100000) {
    throw createError("Maximum marks must be greater than 0 and no more than 100,000.");
  }
  if (!allowPastDue && dueAt <= new Date().toISOString()) {
    throw createError("Due date must be in the future.");
  }
  if (publishAt && publishAt >= dueAt) throw createError("Publish date must be earlier than the due date.");
  if (!Number.isFinite(latePenaltyPercent) || latePenaltyPercent < 0 || latePenaltyPercent > 100) {
    throw createError("Late penalty must be between 0 and 100 percent.");
  }
  if (lateUntil && lateUntil < dueAt) throw createError("Late submission cutoff cannot be earlier than the due date.");
  if (!allowLate && (lateUntil || latePenaltyPercent > 0)) {
    throw createError("Late cutoff and penalty require late submissions to be enabled.");
  }

  if (body.student_ids !== undefined && !Array.isArray(body.student_ids)) {
    throw createError("Student targets must be an array of student IDs.");
  }
  const studentIds = body.student_ids === undefined
    ? []
    : body.student_ids.map((id) => validateId(id, "student ID"));
  if (targetMode === "selected_students" && studentIds.length === 0) {
    throw createError("Choose at least one student for a selected-student assignment.");
  }
  if (targetMode === "class" && studentIds.length > 0) {
    throw createError("Student IDs can only be provided for selected-student assignments.");
  }
  if (new Set(studentIds).size !== studentIds.length) {
    throw createError("Student targets must not contain duplicates.");
  }

  return {
    teacher_assignment_id: assignmentId,
    title,
    instructions,
    submission_type: submissionType,
    target_mode: targetMode,
    student_ids: studentIds,
    publish_at: publishAt,
    due_at: dueAt,
    max_marks: Number(maxMarks.toFixed(2)),
    allow_late: allowLate,
    late_until: lateUntil,
    late_penalty_percent: Number(latePenaltyPercent.toFixed(2)),
  };
}

function validateSubmissionPayload(body, submissionType) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw createError("Request body must be a valid JSON object.");
  }
  if (!SUBMISSION_TYPES.includes(submissionType)) {
    throw createError("This homework has an unsupported submission type.", 409);
  }
  const response = typeof body.response === "string" ? body.response.trim() : "";
  if (!response || response.length > 20000) {
    throw createError("A response is required and must be 20,000 characters or fewer.");
  }
  if (submissionType === "url") {
    let url;
    try {
      url = new URL(response);
    } catch {
      throw createError("Enter a valid http or https URL.");
    }
    if (!["http:", "https:"].includes(url.protocol) || !url.hostname || url.username || url.password) {
      throw createError("Enter a valid http or https URL.");
    }
  }
  return response;
}

function validateEvaluationPayload(body, maxMarks) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw createError("Request body must be a valid JSON object.");
  }
  if (!["graded", "revision_requested"].includes(body.status)) {
    throw createError("Status must be graded or revision_requested.");
  }
  const feedback = typeof body.feedback === "string" ? body.feedback.trim() : "";
  if (feedback.length > 5000) throw createError("Feedback must be 5,000 characters or fewer.");

  if (body.status === "revision_requested") {
    if (!feedback) throw createError("Feedback is required when requesting a revision.");
    return { status: body.status, feedback, raw_marks_awarded: null };
  }

  const marks = Number(body.marks_awarded);
  if (!Number.isFinite(marks) || marks < 0 || marks > Number(maxMarks)) {
    throw createError(`Marks must be between 0 and ${maxMarks}.`);
  }
  return { status: body.status, feedback, raw_marks_awarded: Number(marks.toFixed(2)) };
}

function validateListFilters(query = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.max(1, Math.min(100, parseInt(query.limit, 10) || 20));
  const status = query.status ? String(query.status) : null;
  if (status && !["draft", "scheduled", "published", "archived"].includes(status)) {
    throw createError("Invalid homework status filter.");
  }
  return {
    page,
    limit,
    class_id: query.class_id ? validateId(String(query.class_id), "class ID") : null,
    subject_id: query.subject_id ? validateId(String(query.subject_id), "subject ID") : null,
    status,
  };
}

function validateAttachment({ filename, mimeType, buffer }) {
  const safeName = String(filename || "attachment").replace(/\\/g, "/").split("/").pop()
    .replace(/[^A-Za-z0-9._ -]/g, "_").replace(/^\.+/, "").slice(0, 255);
  const allowedTypes = new Set([
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "image/jpeg",
    "image/png",
    "image/webp",
    "text/plain",
  ]);
  if (!safeName || !allowedTypes.has(mimeType)) {
    throw createError("Attachment must be a PDF, Office document, image, or plain-text file.");
  }
  if (!Buffer.isBuffer(buffer) || buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
    throw createError("Attachment must be between 1 byte and 10 MB.");
  }
  return {
    id: crypto.randomUUID(),
    file_name: safeName,
    mime_type: mimeType,
    size_bytes: buffer.length,
    file_data: buffer,
  };
}

module.exports = {
  validateId,
  validateHomeworkPayload,
  validateSubmissionPayload,
  validateEvaluationPayload,
  validateListFilters,
  validateAttachment,
  createError,
};
