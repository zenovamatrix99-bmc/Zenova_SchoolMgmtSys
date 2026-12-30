"use strict";

const repository = require("./schoolTiming.repository");

const VALID_SEASONS = ["summer", "winter"];
const VALID_WINGS = ["nursery_primary", "higher"];
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

function invalid(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

async function getAll() {
  return repository.findAll();
}

async function upsert(params, body) {
  const { season, wing } = params;
  if (!VALID_SEASONS.includes(season)) {
    throw invalid(`season must be one of: ${VALID_SEASONS.join(", ")}.`);
  }
  if (!VALID_WINGS.includes(wing)) {
    throw invalid(`wing must be one of: ${VALID_WINGS.join(", ")}.`);
  }

  const { start_time, end_time } = body || {};
  if (typeof start_time !== "string" || !TIME_PATTERN.test(start_time)) {
    throw invalid("start_time must be a valid 24-hour time in HH:MM format.");
  }
  if (typeof end_time !== "string" || !TIME_PATTERN.test(end_time)) {
    throw invalid("end_time must be a valid 24-hour time in HH:MM format.");
  }
  if (end_time <= start_time) {
    throw invalid("end_time must be later than start_time.");
  }

  return repository.upsert({ season, wing, start_time, end_time });
}

module.exports = { getAll, upsert };
