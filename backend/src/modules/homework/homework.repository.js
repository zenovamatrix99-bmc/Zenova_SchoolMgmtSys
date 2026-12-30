"use strict";

const crypto = require("crypto");
const pool = require("../../config/db");

function addTeacherScope(where, params, requester, teacherAlias = "t") {
  if (requester?.role === "teacher") {
    where.push(`${teacherAlias}.user_id = ?`);
    params.push(requester.userId);
  }
}

async function findAssignment(assignmentId, requester, connection = pool, forUpdate = false) {
  const where = ["ta.id = ?"];
  const params = [assignmentId];
  addTeacherScope(where, params, requester);
  const [rows] = await connection.execute(
    `SELECT ta.id, ta.teacher_id, ta.subject_id, ta.class_id, ta.section_id,
            ta.academic_year_id, ta.term_id, t.user_id AS teacher_user_id,
            sub.subject_name, c.class_name, sec.section_name, ay.year_name,
            tm.term_name
     FROM teacher_assignments ta
     JOIN teachers t ON t.id = ta.teacher_id
     JOIN subjects sub ON sub.id = ta.subject_id
     JOIN classes c ON c.id = ta.class_id
     JOIN sections sec ON sec.id = ta.section_id
     JOIN academic_years ay ON ay.id = ta.academic_year_id
     JOIN terms tm ON tm.id = ta.term_id
     WHERE ${where.join(" AND ")}
     ${forUpdate ? "FOR UPDATE OF ta" : ""}`,
    params
  );
  return rows[0] || null;
}

async function findRosterStudents(assignmentId, requester, connection = pool, forUpdate = false) {
  const where = [
    "ta.id = ?",
    "e.academic_year_id = ta.academic_year_id",
    "e.class_id = ta.class_id",
    "e.section_id = ta.section_id",
    "e.status = 'active'",
    "s.status = 'active'",
  ];
  const params = [assignmentId];
  addTeacherScope(where, params, requester);
  const [rows] = await connection.execute(
    `SELECT s.id, s.student_id, s.first_name, s.last_name, s.user_id
     FROM teacher_assignments ta
     JOIN teachers t ON t.id = ta.teacher_id
     JOIN enrollments e ON e.academic_year_id = ta.academic_year_id
       AND e.class_id = ta.class_id AND e.section_id = ta.section_id
     JOIN students s ON s.id = e.student_id
     WHERE ${where.join(" AND ")}
     ORDER BY s.first_name, s.last_name, s.student_id
     ${forUpdate ? "FOR UPDATE OF s" : ""}`,
    params
  );
  return rows;
}

async function findHomeworkById(id, requester, connection = pool, forUpdate = false) {
  const where = ["h.id = ?"];
  const params = [id];
  addTeacherScope(where, params);
  const [rows] = await connection.execute(
    `SELECT h.*, ta.teacher_id, ta.subject_id, ta.class_id, ta.section_id,
            ta.academic_year_id, ta.term_id, t.user_id AS teacher_user_id,
            t.first_name AS teacher_first_name, t.last_name AS teacher_last_name,
            sub.subject_name, sub.subject_code, c.class_name, sec.section_name,
            ay.year_name, tm.term_name
     FROM homework h
     JOIN teacher_assignments ta ON ta.id = h.teacher_assignment_id
     JOIN teachers t ON t.id = ta.teacher_id
     JOIN subjects sub ON sub.id = ta.subject_id
     JOIN classes c ON c.id = ta.class_id
     JOIN sections sec ON sec.id = ta.section_id
     JOIN academic_years ay ON ay.id = ta.academic_year_id
     JOIN terms tm ON tm.id = ta.term_id
     WHERE ${where.join(" AND ")}
     ${forUpdate ? "FOR UPDATE OF h" : ""}`,
    params
  );
  return rows[0] || null;
}

async function findAll({ requester, page, limit, classId, subjectId, status }) {
  const where = [];
  const params = [];
  addTeacherScope(where, params, requester);
  if (classId) {
    where.push("ta.class_id = ?");
    params.push(classId);
  }
  if (subjectId) {
    where.push("ta.subject_id = ?");
    params.push(subjectId);
  }
  if (status) {
    where.push("h.status = ?");
    params.push(status);
  } else {
    where.push("h.status <> 'archived'");
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const joins = `
    FROM homework h
    JOIN teacher_assignments ta ON ta.id = h.teacher_assignment_id
    JOIN teachers t ON t.id = ta.teacher_id
    JOIN subjects sub ON sub.id = ta.subject_id
    JOIN classes c ON c.id = ta.class_id
    JOIN sections sec ON sec.id = ta.section_id
    LEFT JOIN (
      SELECT hr.homework_id,
             COUNT(*) AS assigned_count,
             COUNT(*) FILTER (WHERE hs.id IS NULL) AS pending_count,
             COUNT(*) FILTER (WHERE hs.status = 'submitted') AS submitted_count,
             COUNT(*) FILTER (WHERE hs.status = 'graded') AS graded_count,
             COUNT(*) FILTER (WHERE hs.status = 'revision_requested') AS revision_count
      FROM homework_recipients hr
      LEFT JOIN homework_submissions hs
        ON hs.homework_id = hr.homework_id AND hs.student_id = hr.student_id
      GROUP BY hr.homework_id
    ) metrics ON metrics.homework_id = h.id`;
  const [[{ total }]] = await pool.execute(
    `SELECT COUNT(*) AS total ${joins} ${whereSql}`,
    params
  );
  const offset = (page - 1) * limit;
  const [homework] = await pool.execute(
    `SELECT h.id, h.title, h.instructions, h.submission_type, h.target_mode,
            h.publish_at, h.due_at, h.max_marks, h.allow_late, h.late_until,
            h.late_penalty_percent, h.status, h.created_at, h.updated_at,
            ta.class_id, ta.subject_id, c.class_name, sec.section_name,
            sub.subject_name,
            COALESCE(metrics.assigned_count, 0) AS assigned_count,
            COALESCE(metrics.pending_count, 0) AS pending_count,
            COALESCE(metrics.submitted_count, 0) AS submitted_count,
            COALESCE(metrics.graded_count, 0) AS graded_count,
            COALESCE(metrics.revision_count, 0) AS revision_count
     ${joins}
     ${whereSql}
     ORDER BY COALESCE(h.publish_at, h.created_at) DESC, h.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return { homework, total: Number(total) };
}

async function findStudentTargets(homeworkId, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT student_id FROM homework_target_students WHERE homework_id = ? ORDER BY student_id`,
    [homeworkId]
  );
  return rows.map(({ student_id }) => student_id);
}

async function createHomework(connection, data) {
  await connection.execute(
    `INSERT INTO homework (
       id, teacher_assignment_id, created_by, title, instructions, submission_type,
       target_mode, publish_at, due_at, max_marks, allow_late, late_until,
       late_penalty_percent, status
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      data.id, data.teacher_assignment_id, data.created_by, data.title, data.instructions,
      data.submission_type, data.target_mode, data.publish_at, data.due_at, data.max_marks,
      data.allow_late, data.late_until, data.late_penalty_percent, data.status,
    ]
  );
  await replaceStudentTargets(connection, data.id, data.student_ids);
}

async function replaceStudentTargets(connection, homeworkId, studentIds) {
  await connection.execute(`DELETE FROM homework_target_students WHERE homework_id = ?`, [homeworkId]);
  if (studentIds.length === 0) return;
  const values = [];
  const tuples = studentIds.map((studentId) => {
    values.push(homeworkId, studentId);
    return "(?, ?)";
  });
  await connection.execute(
    `INSERT INTO homework_target_students (homework_id, student_id) VALUES ${tuples.join(", ")}`,
    values
  );
}

async function updateHomework(connection, id, updates) {
  const allowedFields = [
    "title", "instructions", "submission_type", "target_mode", "publish_at",
    "due_at", "max_marks", "allow_late", "late_until", "late_penalty_percent",
  ];
  const fields = allowedFields.filter((field) => Object.hasOwn(updates, field));
  if (fields.length > 0) {
    const sets = fields.map((field) => `\`${field}\` = ?`);
    const values = fields.map((field) => updates[field]);
    values.push(id);
    await connection.execute(
      `UPDATE homework SET ${sets.join(", ")}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      values
    );
  }
  if (Object.hasOwn(updates, "student_ids")) {
    await replaceStudentTargets(connection, id, updates.student_ids);
  }
}

async function setHomeworkStatus(connection, id, status) {
  await connection.execute(
    `UPDATE homework
     SET status = ?, archived_at = CASE WHEN ? = 'archived' THEN CURRENT_TIMESTAMP ELSE NULL END,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [status, status, id]
  );
}

async function setPublishedNow(connection, id) {
  await connection.execute(
    `UPDATE homework
     SET status = 'published', publish_at = CURRENT_TIMESTAMP,
         archived_at = NULL, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [id]
  );
}

async function materializeRecipients(connection, homework) {
  if (homework.target_mode === "selected_students") {
    await connection.execute(
      `INSERT INTO homework_recipients (homework_id, student_id)
       SELECT ht.homework_id, ht.student_id
       FROM homework_target_students ht
       JOIN teacher_assignments ta ON ta.id = ?
       JOIN enrollments e ON e.student_id = ht.student_id
         AND e.academic_year_id = ta.academic_year_id
         AND e.class_id = ta.class_id AND e.section_id = ta.section_id
         AND e.status = 'active'
       JOIN students s ON s.id = e.student_id AND s.status = 'active'
       WHERE ht.homework_id = ?
       ON CONFLICT (homework_id, student_id) DO NOTHING`,
      [homework.teacher_assignment_id, homework.id]
    );
    return;
  }
  await connection.execute(
    `INSERT INTO homework_recipients (homework_id, student_id)
     SELECT ?, e.student_id
     FROM teacher_assignments ta
     JOIN enrollments e ON e.academic_year_id = ta.academic_year_id
       AND e.class_id = ta.class_id AND e.section_id = ta.section_id
       AND e.status = 'active'
     JOIN students s ON s.id = e.student_id AND s.status = 'active'
     WHERE ta.id = ?
     ON CONFLICT (homework_id, student_id) DO NOTHING`,
    [homework.id, homework.teacher_assignment_id]
  );
}

async function findRoster(homeworkId) {
  const [rows] = await pool.execute(
    `SELECT hr.student_id, s.student_id AS student_number, s.first_name, s.last_name,
            hs.id AS submission_id, hs.status AS submission_status, hs.response,
            hs.submission_type, hs.submitted_at, hs.was_late, hs.raw_marks_awarded,
            hs.marks_awarded, hs.feedback, hs.evaluated_at
     FROM homework_recipients hr
     JOIN students s ON s.id = hr.student_id
     LEFT JOIN homework_submissions hs
       ON hs.homework_id = hr.homework_id AND hs.student_id = hr.student_id
     WHERE hr.homework_id = ?
     ORDER BY s.first_name, s.last_name, s.student_id`,
    [homeworkId]
  );
  return rows.map((row) => ({
    ...row,
    submission_status: row.submission_status || "pending",
  }));
}

async function countSubmissions(homeworkId, connection = pool) {
  const [[{ total }]] = await connection.execute(
    `SELECT COUNT(*) AS total FROM homework_submissions WHERE homework_id = ?`,
    [homeworkId]
  );
  return Number(total);
}

async function findStudentHomework(studentId, homeworkId, connection = pool, forUpdate = false) {
  const [rows] = await connection.execute(
    `SELECT h.*, hr.student_id
     FROM homework_recipients hr
     JOIN homework h ON h.id = hr.homework_id
     WHERE hr.student_id = ? AND h.id = ? AND h.status = 'published'
     ${forUpdate ? "FOR UPDATE OF h" : ""}`,
    [studentId, homeworkId]
  );
  return rows[0] || null;
}

async function findStudentIdByUserId(userId, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT id FROM students WHERE user_id = ? AND status = 'active'`,
    [userId]
  );
  return rows[0]?.id || null;
}

async function findSubmission(homeworkId, studentId, connection = pool, forUpdate = false) {
  const [rows] = await connection.execute(
    `SELECT * FROM homework_submissions
     WHERE homework_id = ? AND student_id = ?
     ${forUpdate ? "FOR UPDATE" : ""}`,
    [homeworkId, studentId]
  );
  return rows[0] || null;
}

async function findSubmissionById(id, connection = pool, forUpdate = false) {
  const [rows] = await connection.execute(
    `SELECT * FROM homework_submissions WHERE id = ? ${forUpdate ? "FOR UPDATE" : ""}`,
    [id]
  );
  return rows[0] || null;
}

async function saveSubmission(connection, submission) {
  if (submission.id) {
    await connection.execute(
      `UPDATE homework_submissions
       SET submission_type = ?, response = ?, status = 'submitted',
           submitted_at = CURRENT_TIMESTAMP, was_late = ?,
           raw_marks_awarded = NULL, marks_awarded = NULL, feedback = NULL,
           evaluated_by = NULL, evaluated_at = NULL, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [submission.submission_type, submission.response, submission.was_late, submission.id]
    );
    return submission.id;
  }
  const id = crypto.randomUUID();
  await connection.execute(
    `INSERT INTO homework_submissions (
       id, homework_id, student_id, submission_type, response, was_late
     ) VALUES (?, ?, ?, ?, ?, ?)`,
    [id, submission.homework_id, submission.student_id, submission.submission_type, submission.response, submission.was_late]
  );
  return id;
}

async function evaluateSubmission(connection, { id, status, rawMarks, marks, feedback, evaluatorId }) {
  await connection.execute(
    `UPDATE homework_submissions
     SET status = ?, raw_marks_awarded = ?, marks_awarded = ?, feedback = ?,
         evaluated_by = ?, evaluated_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [status, rawMarks, marks, feedback || null, evaluatorId, id]
  );
}

async function findNotificationRecipients(homeworkId) {
  const [rows] = await pool.execute(
    `SELECT DISTINCT hr.student_id, s.first_name, s.last_name,
            COALESCE(u.email, s.email) AS email
     FROM homework_recipients hr
     JOIN students s ON s.id = hr.student_id
     LEFT JOIN users u ON u.id = s.user_id AND u.status = 'active'
     WHERE hr.homework_id = ?`,
    [homeworkId]
  );
  return rows;
}

async function recordNotification(connection, event) {
  await connection.execute(
    `INSERT INTO homework_notification_events (
       id, homework_id, student_id, event_type, delivery_status, error_summary, sent_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      event.id, event.homework_id, event.student_id, event.event_type,
      event.delivery_status, event.error_summary, event.sent_at,
    ]
  );
}

async function findAttachments(homeworkId) {
  const [rows] = await pool.execute(
    `SELECT id, homework_id, file_name, mime_type, size_bytes, uploaded_by, created_at
     FROM homework_attachments
     WHERE homework_id = ?
     ORDER BY created_at`,
    [homeworkId]
  );
  return rows;
}

async function addAttachment(connection, attachment) {
  await connection.execute(
    `INSERT INTO homework_attachments (
       id, homework_id, file_name, mime_type, size_bytes, file_data, uploaded_by
     ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      attachment.id, attachment.homework_id, attachment.file_name, attachment.mime_type,
      attachment.size_bytes, attachment.file_data, attachment.uploaded_by,
    ]
  );
}

async function findAttachment(id, connection = pool) {
  const [rows] = await connection.execute(
    `SELECT id, homework_id, file_name, mime_type, size_bytes, file_data
     FROM homework_attachments WHERE id = ?`,
    [id]
  );
  return rows[0] || null;
}

async function deleteAttachment(connection, id) {
  const [result] = await connection.execute(`DELETE FROM homework_attachments WHERE id = ?`, [id]);
  return result.affectedRows === 1;
}

function buildReportWhere(filters, requester) {
  const where = ["h.status = 'published'"];
  const params = [];
  addTeacherScope(where, params, requester);
  if (filters.class_id) {
    where.push("ta.class_id = ?");
    params.push(filters.class_id);
  }
  if (filters.subject_id) {
    where.push("ta.subject_id = ?");
    params.push(filters.subject_id);
  }
  if (filters.from) {
    where.push("h.created_at >= ?");
    params.push(filters.from);
  }
  if (filters.to) {
    where.push("h.created_at < ?");
    params.push(filters.to);
  }
  return { sql: where.join(" AND "), params };
}

async function getClassReport(filters, requester) {
  const { sql, params } = buildReportWhere(filters, requester);
  const [rows] = await pool.execute(
    `SELECT ta.class_id, c.class_name, ta.section_id, sec.section_name,
            sub.subject_name, COUNT(DISTINCT h.id) AS homework_count,
            COUNT(hr.student_id) AS assigned_count,
            COUNT(hs.id) FILTER (WHERE hs.status IN ('submitted','graded','revision_requested')) AS submitted_count,
            COUNT(hs.id) FILTER (WHERE hs.status = 'graded') AS graded_count,
            ROUND(
              100.0 * COUNT(hs.id) FILTER (WHERE hs.status IN ('submitted','graded','revision_requested'))
              / NULLIF(COUNT(hr.student_id), 0), 2
            ) AS submission_rate
     FROM homework h
     JOIN teacher_assignments ta ON ta.id = h.teacher_assignment_id
     JOIN teachers t ON t.id = ta.teacher_id
     JOIN classes c ON c.id = ta.class_id
     JOIN sections sec ON sec.id = ta.section_id
     JOIN subjects sub ON sub.id = ta.subject_id
     LEFT JOIN homework_recipients hr ON hr.homework_id = h.id
     LEFT JOIN homework_submissions hs
       ON hs.homework_id = hr.homework_id AND hs.student_id = hr.student_id
     WHERE ${sql}
     GROUP BY ta.class_id, c.class_name, ta.section_id, sec.section_name, sub.subject_name
     ORDER BY c.class_name, sec.section_name, sub.subject_name`,
    params
  );
  return rows.map((row) => ({
    ...row,
    homework_count: Number(row.homework_count),
    assigned_count: Number(row.assigned_count),
    submitted_count: Number(row.submitted_count),
    graded_count: Number(row.graded_count),
    submission_rate: Number(row.submission_rate) || 0,
  }));
}

async function getStudentReport(filters, requester) {
  const { sql, params } = buildReportWhere(filters, requester);
  const [rows] = await pool.execute(
    `SELECT s.id AS student_id, s.student_id AS student_number,
            s.first_name, s.last_name, c.class_name, sec.section_name,
            COUNT(DISTINCT hr.homework_id) AS assigned_count,
            COUNT(DISTINCT hs.homework_id) FILTER (
              WHERE hs.status IN ('submitted','graded','revision_requested')
            ) AS submitted_count,
            COUNT(hs.id) FILTER (WHERE hs.was_late = false) AS on_time_count,
            COUNT(hs.id) FILTER (WHERE hs.was_late = true) AS late_count,
            COUNT(hs.id) FILTER (WHERE hs.status = 'graded') AS graded_count,
            ROUND(
              100.0 * COUNT(DISTINCT hs.homework_id) FILTER (
                WHERE hs.status IN ('submitted','graded','revision_requested')
              ) / NULLIF(COUNT(DISTINCT hr.homework_id), 0), 2
            ) AS consistency_rate
     FROM homework h
     JOIN teacher_assignments ta ON ta.id = h.teacher_assignment_id
     JOIN teachers t ON t.id = ta.teacher_id
     JOIN homework_recipients hr ON hr.homework_id = h.id
     JOIN students s ON s.id = hr.student_id
     JOIN classes c ON c.id = ta.class_id
     JOIN sections sec ON sec.id = ta.section_id
     LEFT JOIN homework_submissions hs
       ON hs.homework_id = hr.homework_id AND hs.student_id = hr.student_id
     WHERE ${sql}
     GROUP BY s.id, s.student_id, s.first_name, s.last_name, c.class_name, sec.section_name
     ORDER BY c.class_name, sec.section_name, s.last_name, s.first_name`,
    params
  );
  return rows.map((row) => ({
    ...row,
    assigned_count: Number(row.assigned_count),
    submitted_count: Number(row.submitted_count),
    on_time_count: Number(row.on_time_count),
    late_count: Number(row.late_count),
    graded_count: Number(row.graded_count),
    consistency_rate: Number(row.consistency_rate) || 0,
  }));
}

async function getStudentHomework(studentId) {
  const [rows] = await pool.execute(
    `SELECT h.id, h.title, h.instructions, h.submission_type, h.due_at,
            h.max_marks, h.allow_late, h.late_until, h.late_penalty_percent,
            ta.class_id, ta.section_id, sub.subject_name, c.class_name,
            sec.section_name, hs.id AS submission_id, hs.status AS submission_status,
            hs.response, hs.submitted_at, hs.was_late, hs.marks_awarded, hs.feedback
     FROM homework_recipients hr
     JOIN homework h ON h.id = hr.homework_id AND h.status = 'published'
     JOIN teacher_assignments ta ON ta.id = h.teacher_assignment_id
     JOIN subjects sub ON sub.id = ta.subject_id
     JOIN classes c ON c.id = ta.class_id
     JOIN sections sec ON sec.id = ta.section_id
     LEFT JOIN homework_submissions hs
       ON hs.homework_id = hr.homework_id AND hs.student_id = hr.student_id
     WHERE hr.student_id = ?
     ORDER BY h.due_at`,
    [studentId]
  );
  return rows;
}

async function insertScheduledRecipients(connection, homework) {
  await materializeRecipients(connection, homework);
}

async function findDueScheduled(connection, limit = 50) {
  const [rows] = await connection.execute(
    `SELECT id, teacher_assignment_id, target_mode
     FROM homework
     WHERE status = 'scheduled' AND publish_at <= CURRENT_TIMESTAMP
     ORDER BY publish_at
     LIMIT ?
     FOR UPDATE SKIP LOCKED`,
    [limit]
  );
  return rows;
}

async function listNotificationRecipients(homeworkId) {
  return findNotificationRecipients(homeworkId);
}

module.exports = {
  findAssignment,
  findRosterStudents,
  findHomeworkById,
  findAll,
  findStudentTargets,
  createHomework,
  replaceStudentTargets,
  updateHomework,
  setHomeworkStatus,
  setPublishedNow,
  materializeRecipients,
  findRoster,
  countSubmissions,
  findStudentHomework,
  findStudentIdByUserId,
  findSubmission,
  findSubmissionById,
  saveSubmission,
  evaluateSubmission,
  findNotificationRecipients,
  recordNotification,
  findAttachments,
  addAttachment,
  findAttachment,
  deleteAttachment,
  getClassReport,
  getStudentReport,
  getStudentHomework,
  insertScheduledRecipients,
  findDueScheduled,
  listNotificationRecipients,
};
