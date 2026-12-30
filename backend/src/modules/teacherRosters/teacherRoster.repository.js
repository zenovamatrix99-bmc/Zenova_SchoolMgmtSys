"use strict";

const pool = require("../../config/db");

const CLASS_TEACHER_COLUMNS = `
  cta.id,
  cta.teacher_id,
  CONCAT(t.first_name, ' ', t.last_name) AS teacher_name,
  t.employee_id,
  cta.class_id,
  c.class_name,
  cta.section_id,
  sec.section_name,
  cta.academic_year_id,
  ay.year_name,
  cta.created_by,
  cta.created_at,
  cta.updated_at
`;

const ROSTER_SLOT_COLUMNS = `
  r.id,
  r.teacher_id,
  CONCAT(t.first_name, ' ', t.last_name) AS teacher_name,
  t.employee_id,
  r.class_id,
  c.class_name,
  r.section_id,
  sec.section_name,
  r.subject_id,
  sub.subject_name,
  sub.subject_code,
  r.academic_year_id,
  ay.year_name,
  r.term_id,
  tm.term_name,
  r.day_of_week,
  r.period_number,
  r.start_time,
  r.end_time,
  r.created_by,
  r.created_at
`;

async function findAllClassTeachers({ academic_year_id = null, class_id = null }, connection = pool) {
  const where = [];
  const params = [];
  if (academic_year_id) {
    where.push("cta.academic_year_id = ?");
    params.push(academic_year_id);
  }
  if (class_id) {
    where.push("cta.class_id = ?");
    params.push(class_id);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [rows] = await connection.execute(
    `SELECT ${CLASS_TEACHER_COLUMNS}
     FROM class_teacher_assignments cta
     JOIN teachers t ON t.id = cta.teacher_id
     JOIN classes c ON c.id = cta.class_id
     JOIN sections sec ON sec.id = cta.section_id
     JOIN academic_years ay ON ay.id = cta.academic_year_id
     ${whereSql}
     ORDER BY c.class_name, sec.section_name`,
    params
  );
  return rows;
}

async function findClassTeacherForSectionYear(sectionId, academicYearId, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT id, teacher_id, class_id, section_id, academic_year_id, created_by, created_at, updated_at
     FROM class_teacher_assignments
     WHERE section_id = ? AND academic_year_id = ?
     FOR UPDATE`,
    [sectionId, academicYearId]
  );
  return rows[0] || null;
}

async function findClassTeacherById(id, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT ${CLASS_TEACHER_COLUMNS}
     FROM class_teacher_assignments cta
     JOIN teachers t ON t.id = cta.teacher_id
     JOIN classes c ON c.id = cta.class_id
     JOIN sections sec ON sec.id = cta.section_id
     JOIN academic_years ay ON ay.id = cta.academic_year_id
     WHERE cta.id = ?`,
    [id]
  );
  return rows[0] || null;
}

async function createClassTeacher({ id, teacher_id, class_id, section_id, academic_year_id, created_by }, connection) {
  await connection.execute(
    `INSERT INTO class_teacher_assignments
       (id, teacher_id, class_id, section_id, academic_year_id, created_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [id, teacher_id, class_id, section_id, academic_year_id, created_by]
  );
}

async function updateClassTeacher(id, teacherId, connection) {
  await connection.execute(
    `UPDATE class_teacher_assignments SET teacher_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    [teacherId, id]
  );
}

async function findAllFixedSlots({ academic_year_id = null, term_id = null, class_id = null, section_id = null }, connection = pool) {
  const where = [];
  const params = [];
  for (const [column, value] of [
    ["r.academic_year_id", academic_year_id],
    ["r.term_id", term_id],
    ["r.class_id", class_id],
    ["r.section_id", section_id],
  ]) {
    if (value) {
      where.push(`${column} = ?`);
      params.push(value);
    }
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [rows] = await connection.execute(
    `SELECT ${ROSTER_SLOT_COLUMNS}
     FROM teacher_roster_slots r
     JOIN teachers t ON t.id = r.teacher_id
     JOIN classes c ON c.id = r.class_id
     JOIN sections sec ON sec.id = r.section_id
     JOIN subjects sub ON sub.id = r.subject_id
     JOIN academic_years ay ON ay.id = r.academic_year_id
     JOIN terms tm ON tm.id = r.term_id
     ${whereSql}
     ORDER BY r.day_of_week, r.period_number, c.class_name, sec.section_name`,
    params
  );
  return rows;
}

async function findFixedSlotById(id, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT ${ROSTER_SLOT_COLUMNS}
     FROM teacher_roster_slots r
     JOIN teachers t ON t.id = r.teacher_id
     JOIN classes c ON c.id = r.class_id
     JOIN sections sec ON sec.id = r.section_id
     JOIN subjects sub ON sub.id = r.subject_id
     JOIN academic_years ay ON ay.id = r.academic_year_id
     JOIN terms tm ON tm.id = r.term_id
     WHERE r.id = ?`,
    [id]
  );
  return rows[0] || null;
}

async function findOverlappingFixedSlot({ teacher_id, class_id, section_id, academic_year_id, term_id, day_of_week, start_time, end_time }, connection) {
  const [rows] = await connection.execute(
    `SELECT id
     FROM teacher_roster_slots
     WHERE academic_year_id = ?
       AND term_id = ?
       AND day_of_week = ?
       AND (teacher_id = ? OR (class_id = ? AND section_id = ?))
       AND start_time < ?
       AND end_time > ?
     LIMIT 1`,
    [academic_year_id, term_id, day_of_week, teacher_id, class_id, section_id, end_time, start_time]
  );
  return rows[0] || null;
}

async function createFixedSlot(slot, connection) {
  await connection.execute(
    `INSERT INTO teacher_roster_slots
       (id, teacher_id, class_id, section_id, subject_id, academic_year_id, term_id,
        day_of_week, period_number, start_time, end_time, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      slot.id,
      slot.teacher_id,
      slot.class_id,
      slot.section_id,
      slot.subject_id,
      slot.academic_year_id,
      slot.term_id,
      slot.day_of_week,
      slot.period_number,
      slot.start_time,
      slot.end_time,
      slot.created_by,
    ]
  );
}

async function deleteFixedSlot(id, connection) {
  const [result] = await connection.execute(
    `DELETE FROM teacher_roster_slots WHERE id = ?`,
    [id]
  );
  return result.affectedRows > 0;
}

module.exports = {
  findAllClassTeachers,
  findClassTeacherForSectionYear,
  findClassTeacherById,
  createClassTeacher,
  updateClassTeacher,
  findAllFixedSlots,
  findFixedSlotById,
  findOverlappingFixedSlot,
  createFixedSlot,
  deleteFixedSlot,
};
