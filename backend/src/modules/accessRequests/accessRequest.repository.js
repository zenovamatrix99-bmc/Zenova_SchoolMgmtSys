"use strict";

const crypto = require("crypto");
const pool = require("../../config/db");

async function findUserByEmail(email, connection = pool, forUpdate = false) {
  const lockClause = forUpdate ? "FOR UPDATE" : "";
  const [rows] = await connection.execute(
    `SELECT id, name, email, role, status
     FROM users
     WHERE LOWER(email) = ?
     LIMIT 1
     ${lockClause}`,
    [email]
  );
  return rows[0] || null;
}

async function createRequest({ id, requestType, name, email, role, phone = null }) {
  const [result] = await pool.execute(
    `INSERT INTO access_requests (id, request_type, name, email, role, phone)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT DO NOTHING`,
    [id, requestType, name, email, role, phone]
  );
  return result.affectedRows > 0;
}

async function findAdminEmails() {
  const [rows] = await pool.execute(
    `SELECT email
     FROM users
     WHERE role = 'admin' AND status = 'active'
     ORDER BY created_at`
  );
  return rows.map(({ email }) => email).filter(Boolean);
}

async function findRequestById(id, connection = pool, forUpdate = false) {
  const lockClause = forUpdate ? "FOR UPDATE" : "";
  const [rows] = await connection.execute(
    `SELECT id, request_type, name, email, role, phone, status, requested_at, processed_at
     FROM access_requests
     WHERE id = ?
     ${lockClause}`,
    [id]
  );
  return rows[0] || null;
}

async function listRequests() {
  const [rows] = await pool.execute(
    `SELECT id, request_type, name, email, role, phone, status, requested_at, processed_at
     FROM access_requests
     ORDER BY
       CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
       requested_at DESC
     LIMIT 200`
  );
  return rows;
}

async function saveRequestToken({ id, tokenHash, expiresAt, adminId }) {
  const [result] = await pool.execute(
    `UPDATE access_requests
     SET status = 'approved',
         token_hash = ?,
         token_expires_at = ?,
         processed_by = ?,
         processed_at = CURRENT_TIMESTAMP
     WHERE id = ? AND status IN ('pending', 'approved')`,
    [tokenHash, expiresAt, adminId, id]
  );
  return result.affectedRows > 0;
}

async function rejectRequest({ id, adminId }) {
  const [result] = await pool.execute(
    `UPDATE access_requests
     SET status = 'rejected',
         token_hash = NULL,
         token_expires_at = NULL,
         processed_by = ?,
         processed_at = CURRENT_TIMESTAMP
     WHERE id = ? AND status = 'pending'`,
    [adminId, id]
  );
  return result.affectedRows > 0;
}

async function findUsableRequestByToken(requestType, tokenHash, connection, forUpdate = false) {
  const lockClause = forUpdate ? "FOR UPDATE" : "";
  const [rows] = await connection.execute(
    `SELECT id, request_type, name, email, role, phone
     FROM access_requests
     WHERE request_type = ?
       AND token_hash = ?
       AND status = 'approved'
       AND token_expires_at > CURRENT_TIMESTAMP
     LIMIT 1
     ${lockClause}`,
    [requestType, tokenHash]
  );
  return rows[0] || null;
}

async function findStudentRecordsByEmail(email, connection) {
  const [rows] = await connection.execute(
    `SELECT id, user_id
     FROM students
     WHERE LOWER(email) = ?
     ORDER BY id
     FOR UPDATE`,
    [email]
  );
  return rows;
}

async function linkStudentToUser(connection, studentId, userId) {
  const [result] = await connection.execute(
    `UPDATE students
     SET user_id = ?, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND user_id IS NULL`,
    [userId, studentId]
  );
  return result.affectedRows === 1;
}

async function createUserFromAccountRequest(connection, { id, name, email, role, phone, passwordHash }) {
  await connection.execute(
    `INSERT INTO users (id, name, email, password_hash, role, phone, status, must_change_password)
     VALUES (?, ?, ?, ?, ?, ?, 'active', FALSE)`,
    [id, name, email, passwordHash, role, phone]
  );

  if (role === "parent") {
    await connection.execute(
      `INSERT INTO parents_guardians (id, user_id, full_name, phone, email)
       VALUES (?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), id, name, phone, email]
    );
  }
}

async function updateUserPassword(connection, userId, passwordHash) {
  const [result] = await connection.execute(
    `UPDATE users
     SET password_hash = ?, must_change_password = FALSE, updated_at = CURRENT_TIMESTAMP
     WHERE id = ? AND status = 'active'`,
    [passwordHash, userId]
  );
  return result.affectedRows > 0;
}

async function completeRequest(connection, id) {
  await connection.execute(
    `UPDATE access_requests
     SET status = 'completed',
         token_hash = NULL,
         token_expires_at = NULL,
         processed_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [id]
  );
}

module.exports = {
  findUserByEmail,
  createRequest,
  findAdminEmails,
  findRequestById,
  listRequests,
  saveRequestToken,
  rejectRequest,
  findUsableRequestByToken,
  findStudentRecordsByEmail,
  linkStudentToUser,
  createUserFromAccountRequest,
  updateUserPassword,
  completeRequest,
};
