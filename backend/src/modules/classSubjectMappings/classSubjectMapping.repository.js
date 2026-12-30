"use strict";

const pool = require("../../config/db");

async function findAll(connection = pool) {
  const [rows] = await connection.execute(
    `SELECT
       m.id, m.class_id, c.class_name, m.subject_id,
       s.subject_name, s.subject_code, m.created_at
     FROM class_subject_mappings m
     JOIN classes c ON c.id = m.class_id
     JOIN subjects s ON s.id = m.subject_id
     ORDER BY c.class_name ASC, s.subject_name ASC`
  );
  return rows;
}

async function findByClassId(classId, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT
       m.id, m.class_id, c.class_name, m.subject_id,
       s.subject_name, s.subject_code, m.created_at
     FROM class_subject_mappings m
     JOIN classes c ON c.id = m.class_id
     JOIN subjects s ON s.id = m.subject_id
     WHERE m.class_id = ?
     ORDER BY s.subject_name ASC`,
    [classId]
  );
  return rows;
}

async function findById(id, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT
       m.id, m.class_id, c.class_name, m.subject_id,
       s.subject_name, s.subject_code, m.created_at
     FROM class_subject_mappings m
     JOIN classes c ON c.id = m.class_id
     JOIN subjects s ON s.id = m.subject_id
     WHERE m.id = ?`,
    [id]
  );
  return rows[0] || null;
}

async function findSubjectsByIds(subjectIds, connection = pool) {
  if (subjectIds.length === 0) return [];
  const placeholders = subjectIds.map(() => "?").join(", ");
  const [rows] = await connection.execute(
    `SELECT id, subject_name, subject_code FROM subjects WHERE id IN (${placeholders})`,
    subjectIds
  );
  return rows;
}

async function create({ id, class_id, subject_id }, connection = pool) {
  await connection.execute(
    `INSERT INTO class_subject_mappings (id, class_id, subject_id) VALUES (?, ?, ?)`,
    [id, class_id, subject_id]
  );
  return findById(id, connection);
}

async function remove(id, connection = pool) {
  const [result] = await connection.execute(
    `DELETE FROM class_subject_mappings WHERE id = ?`,
    [id]
  );
  return result.affectedRows > 0;
}

module.exports = {
  findAll,
  findByClassId,
  findById,
  findSubjectsByIds,
  create,
  remove,
};
