"use strict";

const crypto = require("crypto");
const pool = require("../../config/db");

const SAFE_COLS = `c.id, c.class_name, c.alias, c.description, c.min_age, c.max_age, c.status, c.created_at`;

async function findAll({ page = 1, limit = 20, search = null }) {
  const offset = (page - 1) * limit;
  const where = [];
  const params = [];

  if (search) {
    where.push("(c.class_name LIKE ? OR c.alias LIKE ? OR c.description LIKE ? OR EXISTS (SELECT 1 FROM sections alias_section WHERE alias_section.class_id = c.id AND alias_section.alias_name LIKE ?))");
    params.push(`%${search}%`, `%${search}%`, `%${search}%`, `%${search}%`);
  }

  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const [[{ total }]] = await pool.execute(
    `SELECT COUNT(*) AS total FROM classes c ${whereSql}`,
    params
  );

  const [rows] = await pool.execute(
    `SELECT
       c.id, c.class_name, c.alias, c.description, c.min_age, c.max_age, c.status, c.created_at,
      STRING_AGG(DISTINCT s.section_name, ', ') FILTER (WHERE s.status = 'active') AS section_names,
      COUNT(DISTINCT s.id) FILTER (WHERE s.status = 'active') AS section_count,
       COALESCE(SUM(s.capacity), 0) AS total_capacity,
       COUNT(DISTINCT e.id) AS total_enrolled
     FROM classes c
     LEFT JOIN sections s ON s.class_id = c.id
     LEFT JOIN enrollments e ON e.class_id = c.id AND e.status = 'active'
     ${whereSql}
     GROUP BY c.id, c.class_name, c.alias, c.description, c.min_age, c.max_age, c.status, c.created_at
     ORDER BY c.class_name ASC
     LIMIT ? OFFSET ?`,
    [...params, Number(limit), Number(offset)]
  );

  return { classes: rows, total: Number(total) };
}

async function findById(id) {
  const [rows] = await pool.execute(
    `SELECT
       c.id, c.class_name, c.alias, c.description, c.min_age, c.max_age, c.status, c.created_at,
       STRING_AGG(DISTINCT s.section_name, ', ') FILTER (WHERE s.status = 'active') AS section_names,
       COUNT(DISTINCT s.id) FILTER (WHERE s.status = 'active') AS section_count,
       COALESCE(SUM(s.capacity), 0) AS total_capacity,
       COUNT(DISTINCT e.id) AS total_enrolled
     FROM classes c
     LEFT JOIN sections s ON s.class_id = c.id
     LEFT JOIN enrollments e ON e.class_id = c.id AND e.status = 'active'
     WHERE c.id = ?
     GROUP BY c.id, c.class_name, c.alias, c.description, c.min_age, c.max_age, c.status, c.created_at`,
    [id]
  );
  if (!rows[0]) return null;

  const cls = rows[0];

  const [sections] = await pool.execute(
    `SELECT
       s.id, s.section_name, s.alias_name,
       CASE WHEN s.alias_name IS NULL OR s.alias_name = '' THEN s.section_name
            ELSE s.section_name || ' - ' || s.alias_name END AS section_display_name,
       s.capacity, s.status,
       (SELECT COUNT(*) FROM enrollments e WHERE e.section_id = s.id AND e.status = 'active') AS enrolled_count,
       (
         SELECT GROUP_CONCAT(DISTINCT CONCAT(t.first_name, ' ', t.last_name) SEPARATOR ', ')
         FROM teacher_assignments ta
         JOIN teachers t ON t.id = ta.teacher_id
         WHERE ta.section_id = s.id
       ) AS teachers
     FROM sections s
     WHERE s.class_id = ?
     ORDER BY s.section_name ASC`,
    [id]
  );

  // Load subject assignments for the class
  const [assignments] = await pool.execute(
    `SELECT
       ta.id AS assignment_id,
       ta.subject_id,
       sub.subject_name,
       sub.subject_code,
       ta.section_id,
       sec.section_name,
       ta.teacher_id,
       CONCAT(t.first_name, ' ', t.last_name) AS teacher_name,
       ta.academic_year_id,
       ay.year_name
     FROM teacher_assignments ta
     JOIN subjects sub ON sub.id = ta.subject_id
     JOIN sections sec ON sec.id = ta.section_id
     JOIN teachers t ON t.id = ta.teacher_id
     JOIN academic_years ay ON ay.id = ta.academic_year_id
     WHERE ta.class_id = ?
     ORDER BY sec.section_name ASC, sub.subject_name ASC`,
    [id]
  );

  cls.sections = sections || [];
  cls.assignments = assignments || [];
  return cls;
}

async function findByClassAndSection(className, sectionName, excludeId = null) {
  const params = [className, sectionName];
  const excludeSql = excludeId ? " AND c.id <> ?" : "";
  if (excludeId) params.push(excludeId);
  const [rows] = await pool.execute(
    `SELECT ${SAFE_COLS} FROM classes c
     WHERE LOWER(c.class_name) = LOWER(?) AND LOWER(c.section_name) = LOWER(?)${excludeSql}`,
    params
  );
  return rows[0] || null;
}

async function syncSections(conn, classId, selectedSections) {
  const [existingSections] = await conn.execute(
    `SELECT id, section_name FROM sections WHERE class_id = ?`,
    [classId]
  );
  const existingByName = new Map(existingSections.map((section) => [section.section_name, section]));
  const existingById = new Map(existingSections.map((section) => [section.id, section]));

  for (const section of selectedSections) {
    const existing = section.id
      ? existingById.get(section.id)
      : existingByName.get(section.section_name);
    if (section.id && !existing) {
      const err = new Error("The selected section does not belong to this class.");
      err.statusCode = 400;
      throw err;
    }
    if (existing) {
      await conn.execute(
        `UPDATE sections SET section_name = ?, alias_name = ?, status = 'active' WHERE id = ?`,
        [section.section_name, section.alias_name, existing.id]
      );
    } else {
      await conn.execute(
        `INSERT INTO sections (id, class_id, section_name, alias_name, status) VALUES (?, ?, ?, ?, 'active')`,
        [crypto.randomUUID(), classId, section.section_name, section.alias_name]
      );
    }
  }
}

async function create({ id, class_name, alias, description, min_age, max_age, status = "active", sections = [] }) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `INSERT INTO classes (id, class_name, section_name, alias, description, min_age, max_age, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, class_name, sections[0]?.section_name || null, alias || null, description || null, min_age, max_age, status || "active"]
    );
    await syncSections(conn, id, sections);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
  return findById(id);
}

async function update(id, updates) {
  const { sections, ...classUpdates } = updates;
  if (sections?.length) classUpdates.section_name = sections[0].section_name;
  const sets = [];
  const params = [];
  for (const [k, v] of Object.entries(classUpdates)) {
    sets.push(`\`${k}\` = ?`);
    params.push(v);
  }
  if (!sets.length && sections === undefined) return findById(id);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    if (sets.length) {
      params.push(id);
      await conn.execute(`UPDATE classes SET ${sets.join(", ")} WHERE id = ?`, params);
    }
    if (sections !== undefined) await syncSections(conn, id, sections);
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
  return findById(id);
}

async function remove(id) {
  const [result] = await pool.execute(`DELETE FROM classes WHERE id = ?`, [id]);
  return result.affectedRows > 0;
}

async function countDependents(id) {
  const [[{ cnt: sections }]] = await pool.execute(
    `SELECT COUNT(*) AS cnt FROM sections WHERE class_id = ?`,
    [id]
  );
  const [[{ cnt: enrollments }]] = await pool.execute(
    `SELECT COUNT(*) AS cnt FROM enrollments WHERE class_id = ?`,
    [id]
  );
  const [[{ cnt: assignments }]] = await pool.execute(
    `SELECT COUNT(*) AS cnt FROM teacher_assignments WHERE class_id = ?`,
    [id]
  );
  const [[{ cnt: exams }]] = await pool.execute(
    `SELECT COUNT(*) AS cnt FROM examinations WHERE class_id = ?`,
    [id]
  );
  const [[{ cnt: fees }]] = await pool.execute(
    `SELECT COUNT(*) AS cnt FROM fee_structures WHERE class_id = ?`,
    [id]
  );

  return {
    sections: Number(sections),
    enrollments: Number(enrollments),
    assignments: Number(assignments),
    exams: Number(exams),
    fees: Number(fees),
  };
}

module.exports = {
  findAll,
  findById,
  findByClassAndSection,
  create,
  update,
  remove,
  countDependents,
};
