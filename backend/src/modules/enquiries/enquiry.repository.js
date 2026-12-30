"use strict";

const pool = require("../../config/db");

async function findAll({ page, limit, status, search, from_date, to_date }) {
  const offset = (page - 1) * limit;
  const where = [];
  const params = [];
  if (status) {
    where.push("status = ?");
    params.push(status);
  }
  if (from_date) {
    where.push("enquiry_date >= ?");
    params.push(from_date);
  }
  if (to_date) {
    where.push("enquiry_date <= ?");
    params.push(to_date);
  }
  if (search) {
    where.push("(student_name ILIKE ? OR guardian_name ILIKE ? OR phone ILIKE ? OR class_sought ILIKE ?)");
    const pattern = `%${search}%`;
    params.push(pattern, pattern, pattern, pattern);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [[{ total }]] = await pool.execute(
    `SELECT COUNT(*) AS total FROM admission_enquiries ${whereSql}`,
    params
  );
  const [enquiries] = await pool.execute(
    `SELECT id, student_name, guardian_name, phone, email, class_sought, enquiry_date, status, notes, created_at
     FROM admission_enquiries ${whereSql}
     ORDER BY enquiry_date DESC, created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return { enquiries, total: Number(total) };
}

async function create({ id, ...data }) {
  await pool.execute(
    `INSERT INTO admission_enquiries
      (id, student_name, guardian_name, phone, email, class_sought, enquiry_date, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, data.student_name, data.guardian_name, data.phone, data.email, data.class_sought, data.enquiry_date, data.status, data.notes]
  );
  const [rows] = await pool.execute(
    `SELECT id, student_name, guardian_name, phone, email, class_sought, enquiry_date, status, notes, created_at
     FROM admission_enquiries WHERE id = ?`,
    [id]
  );
  return rows[0];
}

async function updateStatus(id, status) {
  await pool.execute("UPDATE admission_enquiries SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", [status, id]);
  const [rows] = await pool.execute(
    `SELECT id, student_name, guardian_name, phone, email, class_sought, enquiry_date, status, notes, created_at
     FROM admission_enquiries WHERE id = ?`,
    [id]
  );
  return rows[0] || null;
}

module.exports = { findAll, create, updateStatus };
