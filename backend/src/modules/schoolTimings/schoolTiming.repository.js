"use strict";

const { randomUUID } = require("crypto");
const pool = require("../../config/db");

async function findAll() {
  const [rows] = await pool.execute(
    `SELECT id, season, wing, start_time, end_time, updated_at
     FROM school_timings
     ORDER BY season, wing`
  );
  return rows;
}

async function upsert({ season, wing, start_time, end_time }) {
  await pool.execute(
    `INSERT INTO school_timings (id, season, wing, start_time, end_time)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (season, wing) DO UPDATE
     SET start_time = EXCLUDED.start_time,
         end_time = EXCLUDED.end_time,
         updated_at = CURRENT_TIMESTAMP`,
    [randomUUID(), season, wing, start_time, end_time]
  );

  const [rows] = await pool.execute(
    `SELECT id, season, wing, start_time, end_time, updated_at
     FROM school_timings
     WHERE season = ? AND wing = ?`,
    [season, wing]
  );
  return rows[0];
}

module.exports = { findAll, upsert };
