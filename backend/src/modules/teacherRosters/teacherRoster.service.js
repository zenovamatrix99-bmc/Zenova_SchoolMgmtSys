"use strict";

const crypto = require("crypto");
const pool = require("../../config/db");
const auditRepo = require("../audit/audit.repository");
const repo = require("./teacherRoster.repository");
const {
  validateId,
  validateListFilters,
  validateClassTeacherPayload,
  validateFixedSlotPayload,
} = require("./teacherRoster.validation");

function assertAdmin(requester) {
  if (!requester?.userId || requester.role !== "admin") {
    const err = new Error("Only authenticated administrators can manage teacher rosters.");
    err.statusCode = requester?.userId ? 403 : 401;
    throw err;
  }
}

function createError(message, statusCode = 400) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

async function writeAudit({ connection, entityType, entityId, action, requester, oldValues, newValues, reason, ipAddress }) {
  const [[user]] = await connection.execute(
    `SELECT name FROM users WHERE id = ?`,
    [requester.userId]
  );
  await auditRepo.createAuditLog({
    entity_type: entityType,
    entity_id: entityId,
    action,
    user_id: requester.userId,
    user_role: requester.role,
    user_name: user?.name || null,
    old_values: oldValues,
    new_values: newValues,
    reason,
    ip_address: ipAddress || null,
  }, connection);
}

async function verifyTeacher(connection, teacherId) {
  const [[teacher]] = await connection.execute(
    `SELECT id, status FROM teachers WHERE id = ? FOR UPDATE`,
    [teacherId]
  );
  if (!teacher) throw createError("Selected teacher does not exist.", 404);
  if (teacher.status !== "active") throw createError("Only active teachers can be scheduled.");
}

async function verifyClassAndSection(connection, classId, sectionId) {
  const [[cls]] = await connection.execute(
    `SELECT id FROM classes WHERE id = ?`,
    [classId]
  );
  if (!cls) throw createError("Selected class does not exist.", 404);
  const [[section]] = await connection.execute(
    `SELECT id, class_id FROM sections WHERE id = ? FOR UPDATE`,
    [sectionId]
  );
  if (!section) throw createError("Selected section does not exist.", 404);
  if (section.class_id !== classId) throw createError("Selected section does not belong to this class.");
}

async function verifyAcademicYear(connection, academicYearId) {
  const [[year]] = await connection.execute(
    `SELECT id FROM academic_years WHERE id = ?`,
    [academicYearId]
  );
  if (!year) throw createError("Selected academic year does not exist.", 404);
}

async function getClassTeachers(query) {
  const filters = validateListFilters(query);
  return repo.findAllClassTeachers({
    academic_year_id: filters.academic_year_id,
    class_id: filters.class_id,
  });
}

async function saveClassTeacher(body, requester, ipAddress) {
  assertAdmin(requester);
  const data = validateClassTeacherPayload(body);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await verifyTeacher(connection, data.teacher_id);
    await verifyClassAndSection(connection, data.class_id, data.section_id);
    await verifyAcademicYear(connection, data.academic_year_id);

    const existing = await repo.findClassTeacherForSectionYear(
      data.section_id,
      data.academic_year_id,
      connection
    );
    if (existing?.teacher_id === data.teacher_id) {
      const current = await repo.findClassTeacherById(existing.id, connection);
      await connection.commit();
      return { classTeacher: current, changed: false };
    }

    const id = existing?.id || crypto.randomUUID();
    if (existing) {
      await repo.updateClassTeacher(id, data.teacher_id, connection);
    } else {
      await repo.createClassTeacher({
        id,
        ...data,
        created_by: requester.userId,
      }, connection);
    }
    const classTeacher = await repo.findClassTeacherById(id, connection);
    await writeAudit({
      connection,
      entityType: "class_teacher_assignment",
      entityId: id,
      action: existing ? "REASSIGN_CLASS_TEACHER" : "ASSIGN_CLASS_TEACHER",
      requester,
      oldValues: existing ? { teacher_id: existing.teacher_id } : null,
      newValues: {
        teacher_id: classTeacher.teacher_id,
        teacher_name: classTeacher.teacher_name,
        class_id: classTeacher.class_id,
        class_name: classTeacher.class_name,
        section_id: classTeacher.section_id,
        section_name: classTeacher.section_name,
        academic_year_id: classTeacher.academic_year_id,
        year_name: classTeacher.year_name,
      },
      reason: data.reason,
      ipAddress,
    });
    await connection.commit();
    return { classTeacher, changed: true };
  } catch (err) {
    await connection.rollback();
    if (err.code === "ER_DUP_ENTRY" || err.code === "23505") {
      err.statusCode = 409;
      err.message = "A class teacher is already assigned to this section for the selected academic year.";
    }
    throw err;
  } finally {
    connection.release();
  }
}

async function getFixedSlots(query) {
  const filters = validateListFilters(query);
  return repo.findAllFixedSlots(filters);
}

async function createFixedSlot(body, requester, ipAddress) {
  assertAdmin(requester);
  const data = validateFixedSlotPayload(body);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await verifyTeacher(connection, data.teacher_id);
    await verifyClassAndSection(connection, data.class_id, data.section_id);
    await verifyAcademicYear(connection, data.academic_year_id);

    const [[term]] = await connection.execute(
      `SELECT academic_year_id FROM terms WHERE id = ?`,
      [data.term_id]
    );
    if (!term) throw createError("Selected term does not exist.", 404);
    if (term.academic_year_id !== data.academic_year_id) {
      throw createError("Selected term does not belong to the selected academic year.");
    }

    const [[subject]] = await connection.execute(
      `SELECT id FROM subjects WHERE id = ?`,
      [data.subject_id]
    );
    if (!subject) throw createError("Selected subject does not exist.", 404);
    const [[mapping]] = await connection.execute(
      `SELECT id FROM class_subject_mappings WHERE class_id = ? AND subject_id = ?`,
      [data.class_id, data.subject_id]
    );
    if (!mapping) throw createError("The selected subject is not mapped to this class.");

    const conflict = await repo.findOverlappingFixedSlot(data, connection);
    if (conflict) {
      throw createError("This time overlaps an existing roster slot for the teacher or class section.", 409);
    }

    const id = crypto.randomUUID();
    await repo.createFixedSlot({ id, ...data, created_by: requester.userId }, connection);
    const slot = await repo.findFixedSlotById(id, connection);
    await writeAudit({
      connection,
      entityType: "teacher_roster_slot",
      entityId: id,
      action: "CREATE_FIXED_ROSTER_SLOT",
      requester,
      oldValues: null,
      newValues: {
        teacher_id: slot.teacher_id,
        teacher_name: slot.teacher_name,
        class_id: slot.class_id,
        class_name: slot.class_name,
        section_id: slot.section_id,
        section_name: slot.section_name,
        subject_id: slot.subject_id,
        subject_name: slot.subject_name,
        academic_year_id: slot.academic_year_id,
        term_id: slot.term_id,
        day_of_week: slot.day_of_week,
        period_number: slot.period_number,
        start_time: slot.start_time,
        end_time: slot.end_time,
      },
      reason: data.reason,
      ipAddress,
    });
    await connection.commit();
    return slot;
  } catch (err) {
    await connection.rollback();
    if (err.code === "ER_DUP_ENTRY" || err.code === "23505") {
      err.statusCode = 409;
      err.message = "This class or teacher already has a roster assignment for that period.";
    }
    throw err;
  } finally {
    connection.release();
  }
}

async function deleteFixedSlot(idParam, requester, ipAddress) {
  assertAdmin(requester);
  const id = validateId(idParam, "roster_slot_id");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[rawSlot]] = await connection.execute(
      `SELECT id FROM teacher_roster_slots WHERE id = ? FOR UPDATE`,
      [id]
    );
    if (!rawSlot) throw createError("Fixed roster slot not found.", 404);
    const slot = await repo.findFixedSlotById(id, connection);
    await repo.deleteFixedSlot(id, connection);
    await writeAudit({
      connection,
      entityType: "teacher_roster_slot",
      entityId: id,
      action: "DELETE_FIXED_ROSTER_SLOT",
      requester,
      oldValues: {
        teacher_id: slot.teacher_id,
        teacher_name: slot.teacher_name,
        class_id: slot.class_id,
        class_name: slot.class_name,
        section_id: slot.section_id,
        section_name: slot.section_name,
        subject_id: slot.subject_id,
        subject_name: slot.subject_name,
        academic_year_id: slot.academic_year_id,
        term_id: slot.term_id,
        day_of_week: slot.day_of_week,
        period_number: slot.period_number,
        start_time: slot.start_time,
        end_time: slot.end_time,
      },
      newValues: null,
      reason: "Fixed weekly roster slot removed.",
      ipAddress,
    });
    await connection.commit();
    return { message: "Fixed roster slot removed successfully." };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

module.exports = {
  getClassTeachers,
  saveClassTeacher,
  getFixedSlots,
  createFixedSlot,
  deleteFixedSlot,
};
