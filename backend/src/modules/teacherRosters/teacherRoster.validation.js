"use strict";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIME_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function createError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

function validateId(value, field) {
  if (typeof value !== "string" || !UUID_REGEX.test(value.trim())) {
    throw createError(`${field} must be a valid UUID.`);
  }
  return value.trim().toLowerCase();
}

function validateListFilters(query) {
  const filters = {};
  for (const field of ["academic_year_id", "term_id", "class_id", "section_id"]) {
    if (query[field]) filters[field] = validateId(String(query[field]), field);
  }
  return filters;
}

function validateReason(reason, fallback) {
  if (reason === undefined || reason === null || String(reason).trim() === "") return fallback;
  const cleanReason = String(reason).trim();
  if (cleanReason.length > 500) throw createError("reason must not exceed 500 characters.");
  return cleanReason;
}

function validateClassTeacherPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw createError("Request body must be a JSON object.");
  }
  const allowed = new Set(["teacher_id", "class_id", "section_id", "academic_year_id", "reason"]);
  for (const key of Object.keys(body)) {
    if (!allowed.has(key)) throw createError(`Unknown field: '${key}'`);
  }
  return {
    teacher_id: validateId(body.teacher_id, "teacher_id"),
    class_id: validateId(body.class_id, "class_id"),
    section_id: validateId(body.section_id, "section_id"),
    academic_year_id: validateId(body.academic_year_id, "academic_year_id"),
    reason: validateReason(body.reason, "Class teacher assignment"),
  };
}

function validateFixedSlotPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw createError("Request body must be a JSON object.");
  }
  const allowed = new Set([
    "teacher_id",
    "class_id",
    "section_id",
    "subject_id",
    "academic_year_id",
    "term_id",
    "day_of_week",
    "period_number",
    "start_time",
    "end_time",
    "reason",
  ]);
  for (const key of Object.keys(body)) {
    if (!allowed.has(key)) throw createError(`Unknown field: '${key}'`);
  }

  const dayOfWeek = Number(body.day_of_week);
  const periodNumber = Number(body.period_number);
  if (!Number.isInteger(dayOfWeek) || dayOfWeek < 1 || dayOfWeek > 7) {
    throw createError("day_of_week must be a number from 1 (Monday) to 7 (Sunday).");
  }
  if (!Number.isInteger(periodNumber) || periodNumber < 1 || periodNumber > 20) {
    throw createError("period_number must be a number from 1 to 20.");
  }
  if (typeof body.start_time !== "string" || !TIME_REGEX.test(body.start_time)) {
    throw createError("start_time must use HH:MM 24-hour format.");
  }
  if (typeof body.end_time !== "string" || !TIME_REGEX.test(body.end_time)) {
    throw createError("end_time must use HH:MM 24-hour format.");
  }
  if (body.end_time <= body.start_time) {
    throw createError("end_time must be after start_time.");
  }

  return {
    teacher_id: validateId(body.teacher_id, "teacher_id"),
    class_id: validateId(body.class_id, "class_id"),
    section_id: validateId(body.section_id, "section_id"),
    subject_id: validateId(body.subject_id, "subject_id"),
    academic_year_id: validateId(body.academic_year_id, "academic_year_id"),
    term_id: validateId(body.term_id, "term_id"),
    day_of_week: dayOfWeek,
    period_number: periodNumber,
    start_time: body.start_time,
    end_time: body.end_time,
    reason: validateReason(body.reason, "Fixed weekly roster slot"),
  };
}

module.exports = {
  validateId,
  validateListFilters,
  validateClassTeacherPayload,
  validateFixedSlotPayload,
};
