"use strict";

const crypto = require("crypto");
const pool = require("../../config/db");

/**
 * student.repository.js
 *
 * Direct database access layer for the Students module.
 *
 * Rules:
 *   - All queries use parameterized pool.execute() — NO raw string interpolation.
 *   - Never SELECT *; always name explicit, safe columns.
 *   - Never return or select password_hash from users.
 *   - No Express req/res here — pure data-access functions only.
 *
 * students columns selected (safe):
 *   s.id, s.user_id, s.student_id, s.first_name, s.last_name,
 *   s.phone, s.date_of_birth, s.gender, s.blood_group,
 *   s.address, s.admission_date, s.status, s.created_at, s.updated_at,
 *   current enrollment class and section
 *
 * users columns joined (safe — NO password_hash):
 *   u.id AS user_id, u.name AS user_name, u.email AS user_email,
 *   u.phone AS user_phone, u.status AS user_status, u.role AS user_role
 */

// Explicit safe column list for students (aliased to avoid ambiguity with JOIN)
const SAFE_STUDENT_COLUMNS = `
  s.id,
  s.user_id,
  s.student_id,
  s.first_name,
  s.last_name,
  s.phone,
  s.date_of_birth,
  s.gender,
  s.blood_group,
  s.address,
  s.city,
  s.state,
  s.state_id,
  s.city_id,
  s.locality,
  s.locality_id,
  s.pincode,
  s.admission_date,
  s.status,
  s.created_at,
  s.updated_at,
  current_enrollment.academic_year_id,
  current_enrollment.academic_year_name,
  current_enrollment.class_id,
  current_enrollment.class_name,
  current_enrollment.section_id,
  current_enrollment.section_name,
  current_enrollment.enrollment_date
`;

const CURRENT_ENROLLMENT_JOIN = `
  LEFT JOIN LATERAL (
    SELECT
      e.academic_year_id,
      ay.year_name AS academic_year_name,
      e.class_id,
      c.class_name,
      e.section_id,
      sec.section_name,
      e.enrollment_date
    FROM enrollments e
    JOIN academic_years ay ON ay.id = e.academic_year_id
    JOIN classes c ON c.id = e.class_id
    JOIN sections sec ON sec.id = e.section_id
    WHERE e.student_id = s.id AND e.status = 'active'
    ORDER BY
      CASE WHEN ay.status = 'active' THEN 0 ELSE 1 END,
      ay.start_date DESC,
      e.enrollment_date DESC,
      e.created_at DESC
    LIMIT 1
  ) current_enrollment ON TRUE
`;

// Safe user columns joined (NO password_hash)
const SAFE_USER_JOIN_COLUMNS = `
  u.id        AS linked_user_id,
  u.name      AS linked_user_name,
  u.email     AS linked_user_email,
  u.phone     AS linked_user_phone,
  u.status    AS linked_user_status,
  u.role      AS linked_user_role
`;

/**
 * Fetch a paginated list of students with optional full-text search.
 *
 * Search columns (all from confirmed actual schema):
 *   - s.first_name
 *   - s.last_name
 *   - s.student_id   (admission number)
 *
 * @param {{ page: number, limit: number, search: string|null }} params
 * @returns {{ students: object[], total: number }}
 */
async function findAllStudents({ page = 1, limit = 10, search, status = null, from_date = null, to_date = null } = {}) {
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.max(1, Math.min(200, parseInt(limit, 10) || 10));
  const offset = (safePage - 1) * safeLimit;
  const whereClauses = [];
  const queryParams = [];

  if (search && search.trim() !== "") {
    const pattern = `%${search.trim()}%`;
    // Search against confirmed student columns only
    whereClauses.push(
      "(s.first_name LIKE ? OR s.last_name LIKE ? OR s.student_id LIKE ?)"
    );
    queryParams.push(pattern, pattern, pattern);
  }
  if (status) {
    whereClauses.push("s.status = ?");
    queryParams.push(status);
  }
  if (from_date) {
    whereClauses.push("s.admission_date >= ?");
    queryParams.push(from_date);
  }
  if (to_date) {
    whereClauses.push("s.admission_date <= ?");
    queryParams.push(to_date);
  }

  const whereSql =
    whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  // Count matching rows (without LIMIT/OFFSET)
  const countSql = `
    SELECT COUNT(*) AS total
    FROM students s
    LEFT JOIN users u ON s.user_id = u.id
    ${whereSql}
  `;
  const [countRows] = await pool.execute(countSql, queryParams);
  const total = Number(countRows[0].total);

  // Fetch paginated rows with numeric LIMIT/OFFSET parameters.
  const dataSql = `
    SELECT
      ${SAFE_STUDENT_COLUMNS},
      ${SAFE_USER_JOIN_COLUMNS}
    FROM students s
    LEFT JOIN users u ON s.user_id = u.id
    ${CURRENT_ENROLLMENT_JOIN}
    ${whereSql}
    ORDER BY s.created_at DESC
    LIMIT ${safeLimit} OFFSET ${offset}
  `;

  const [students] = await pool.execute(dataSql, queryParams);

  return { students, total };
}

/**
 * Find a single student by their students.id (UUID).
 * Returns null if not found.
 *
 * @param {string} id — students.id
 * @returns {object|null}
 */
async function findStudentById(id) {
  const sql = `
    SELECT
      ${SAFE_STUDENT_COLUMNS},
      ${SAFE_USER_JOIN_COLUMNS}
    FROM students s
    LEFT JOIN users u ON s.user_id = u.id
    ${CURRENT_ENROLLMENT_JOIN}
    WHERE s.id = ?
  `;
  const [rows] = await pool.execute(sql, [id]);
  return rows[0] || null;
}

/**
 * Find a single student by their linked users.id (students.user_id).
 * Returns null if not found.
 *
 * @param {string} userId — users.id
 * @returns {object|null}
 */
async function findStudentByUserId(userId) {
  const sql = `
    SELECT
      ${SAFE_STUDENT_COLUMNS},
      ${SAFE_USER_JOIN_COLUMNS}
    FROM students s
    LEFT JOIN users u ON s.user_id = u.id
    ${CURRENT_ENROLLMENT_JOIN}
    WHERE s.user_id = ?
  `;
  const [rows] = await pool.execute(sql, [userId]);
  return rows[0] || null;
}

/**
 * Update allowed fields on a student record.
 * Uses a dynamic parameterized SET clause — safe, never uses string concatenation
 * of user-supplied values (only column names, which come from validated whitelist).
 *
 * @param {string} id       — students.id
 * @param {object} updates  — validated map of allowed fields → new values
 * @returns {object|null}   — updated student row, or null if not found
 */
async function updateStudent(id, updates) {
  const setClauses = [];
  const params = [];

  for (const [key, value] of Object.entries(updates)) {
    setClauses.push(`\`${key}\` = ?`);
    params.push(value);
  }

  if (setClauses.length === 0) return null;

  params.push(id);
  const sql = `UPDATE students SET ${setClauses.join(", ")} WHERE id = ?`;

  const [result] = await pool.execute(sql, params);
  if (result.affectedRows === 0) {
    return null;
  }

  // Re-fetch to return fresh data with JOIN
  return findStudentById(id);
}

module.exports = {
  findAllStudents,
  findStudentById,
  findStudentByUserId,
  updateStudent,
  createStudent,
};

/**
 * Create a student, guardian relationship, and enrollment in one transaction.
 * Generates:
 *  - A UUID for students.id
 *  - A unique student_id like STU20260001
 *
 * @param {{ phone, first_name, last_name, date_of_birth, gender, blood_group, address, admission_date, parent_name, parent_email, parent_phone, parent_relationship, academic_year_id, class_id, section_id }} payload
 * @returns {object} Created student row
 */
async function createStudent(payload) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Generate student UUID
    const [[{ uuid: studentId }]] = await conn.execute('SELECT UUID() AS uuid');

    // Generate unique student_id (admission number)
    const year = new Date().getFullYear();
    const [[{ cnt }]] = await conn.execute(
      `SELECT COUNT(*) AS cnt FROM students WHERE student_id LIKE ?`,
      [`STU${year}%`]
    );
    const seq = String(Number(cnt) + 1).padStart(4, '0');
    const studentCode = `STU${year}${seq}`;

    // Students registered by an admin do not get login accounts or student emails.
    await conn.execute(
      `INSERT INTO students
         (id, user_id, student_id, first_name, last_name, phone,
          date_of_birth, gender, blood_group, address, city, state,
          state_id, city_id, locality, locality_id, pincode, admission_date, status)
       VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        studentId,
        studentCode,
        payload.first_name,
        payload.last_name,
        payload.phone || null,
        payload.date_of_birth || null,
        payload.gender || null,
        payload.blood_group || null,
        payload.address || null,
        payload.city,
        payload.state,
        payload.state_id,
        payload.city_id,
        payload.locality,
        payload.locality_id,
        payload.pincode,
        payload.admission_date || new Date().toISOString().slice(0, 10),
      ]
    );

    const [[{ uuid: parentId }]] = await conn.execute('SELECT UUID() AS uuid');
    await conn.execute(
      `INSERT INTO parents_guardians (id, user_id, full_name, phone, email, whatsapp_phone)
       VALUES (?, NULL, ?, ?, ?, ?)`,
      [parentId, payload.parent_name, payload.parent_phone, payload.parent_email || null, payload.whatsapp_phone || null]
    );
    await conn.execute(
      `INSERT INTO student_parents
         (id, student_id, parent_id, relationship, is_primary_contact, is_emergency_contact)
       VALUES (?, ?, ?, ?, TRUE, TRUE)`,
      [crypto.randomUUID(), studentId, parentId, payload.parent_relationship]
    );

    await conn.execute(
      `INSERT INTO enrollments
         (id, student_id, academic_year_id, class_id, section_id, enrollment_date, status)
       VALUES (?, ?, ?, ?, ?, ?, 'active')`,
      [
        crypto.randomUUID(),
        studentId,
        payload.academic_year_id,
        payload.class_id,
        payload.section_id,
        payload.admission_date,
      ]
    );

    await conn.commit();

    // Re-fetch with JOIN to return full student object
    return findStudentById(studentId);
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}
