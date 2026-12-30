"use strict";

const crypto = require("crypto");
const pool = require("../../config/db");
const auditRepo = require("../audit/audit.repository");
const repo = require("./classSubjectMapping.repository");

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateUuid(value, field) {
  if (typeof value !== "string" || !UUID_REGEX.test(value.trim())) {
    const err = new Error(`${field} must be a valid UUID.`);
    err.statusCode = 400;
    throw err;
  }
  return value.trim();
}

function validateReason(reason) {
  const cleanReason = typeof reason === "string" ? reason.trim() : "";
  if (cleanReason.length < 5 || cleanReason.length > 500) {
    const err = new Error("Please provide an edit reason between 5 and 500 characters.");
    err.statusCode = 400;
    throw err;
  }
  return cleanReason;
}

function validateRequester(requester) {
  if (!requester?.userId || !requester?.role) {
    const err = new Error("Authenticated user information is required to audit mapping changes.");
    err.statusCode = 401;
    throw err;
  }
}

function snapshotMappings(mappings) {
  return mappings.map(({ subject_id, subject_name, subject_code }) => ({
    subject_id,
    subject_name,
    subject_code,
  }));
}

async function writeAudit({ connection, classId, requester, oldMappings, newMappings, reason, ipAddress }) {
  const [[user]] = await connection.execute(
    `SELECT name FROM users WHERE id = ?`,
    [requester.userId]
  );
  await auditRepo.createAuditLog({
    entity_type: "class_subject_mapping",
    entity_id: classId,
    action: "UPDATE_CLASS_SUBJECT_MAPPINGS",
    user_id: requester.userId,
    user_role: requester.role,
    user_name: user?.name || null,
    old_values: { subjects: snapshotMappings(oldMappings) },
    new_values: { subjects: snapshotMappings(newMappings) },
    reason,
    ip_address: ipAddress || null,
  }, connection);
}

async function getAll() {
  return repo.findAll();
}

async function setForClass(classIdParam, body, requester, ipAddress) {
  const classId = validateUuid(classIdParam, "class_id");
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const err = new Error("Request body must be a JSON object.");
    err.statusCode = 400;
    throw err;
  }
  for (const key of Object.keys(body)) {
    if (!["subject_ids", "reason"].includes(key)) {
      const err = new Error(`Unknown field: '${key}'`);
      err.statusCode = 400;
      throw err;
    }
  }
  if (!Array.isArray(body.subject_ids)) {
    const err = new Error("subject_ids must be an array.");
    err.statusCode = 400;
    throw err;
  }

  const subjectIds = body.subject_ids.map((id) => validateUuid(id, "subject_id"));
  if (new Set(subjectIds).size !== subjectIds.length) {
    const err = new Error("Duplicate subject IDs are not allowed.");
    err.statusCode = 400;
    throw err;
  }
  const reason = validateReason(body.reason);
  validateRequester(requester);

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[classRow]] = await connection.execute(
      `SELECT id FROM classes WHERE id = ? FOR UPDATE`,
      [classId]
    );
    if (!classRow) {
      const err = new Error("Selected class does not exist.");
      err.statusCode = 404;
      throw err;
    }

    const subjects = await repo.findSubjectsByIds(subjectIds, connection);
    if (subjects.length !== subjectIds.length) {
      const err = new Error("One or more selected subjects do not exist.");
      err.statusCode = 400;
      throw err;
    }

    const oldMappings = await repo.findByClassId(classId, connection);
    const oldSubjectIds = new Set(oldMappings.map((mapping) => mapping.subject_id));
    const selectedSubjectIds = new Set(subjectIds);
    const toRemove = oldMappings.filter((mapping) => !selectedSubjectIds.has(mapping.subject_id));
    const toAdd = subjects.filter((subject) => !oldSubjectIds.has(subject.id));

    if (toRemove.length === 0 && toAdd.length === 0) {
      await connection.commit();
      return { mappings: oldMappings, changed: false };
    }

    for (const mapping of toRemove) {
      await repo.remove(mapping.id, connection);
    }
    for (const subject of toAdd) {
      await repo.create({
        id: crypto.randomUUID(),
        class_id: classId,
        subject_id: subject.id,
      }, connection);
    }

    const newMappings = await repo.findByClassId(classId, connection);
    await writeAudit({
      connection,
      classId,
      requester,
      oldMappings,
      newMappings,
      reason,
      ipAddress,
    });
    await connection.commit();
    return { mappings: newMappings, changed: true };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

async function create(body, requester, ipAddress) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const err = new Error("Request body must be a JSON object.");
    err.statusCode = 400;
    throw err;
  }
  for (const key of Object.keys(body)) {
    if (!["class_id", "subject_id", "reason"].includes(key)) {
      const err = new Error(`Unknown field: '${key}'`);
      err.statusCode = 400;
      throw err;
    }
  }

  const classId = validateUuid(body.class_id, "class_id");
  const subjectId = validateUuid(body.subject_id, "subject_id");
  const reason = body.reason ? validateReason(body.reason) : "Subject mapped to class.";
  validateRequester(requester);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [[classRow]] = await connection.execute(
      `SELECT id FROM classes WHERE id = ? FOR UPDATE`,
      [classId]
    );
    if (!classRow) {
      const err = new Error("Selected class does not exist.");
      err.statusCode = 400;
      throw err;
    }
    const subjects = await repo.findSubjectsByIds([subjectId], connection);
    if (!subjects.length) {
      const err = new Error("Selected subject does not exist.");
      err.statusCode = 400;
      throw err;
    }
    const oldMappings = await repo.findByClassId(classId, connection);
    if (oldMappings.some((mapping) => mapping.subject_id === subjectId)) {
      const err = new Error("This subject is already mapped to the selected class.");
      err.statusCode = 409;
      throw err;
    }

    const mapping = await repo.create({
      id: crypto.randomUUID(),
      class_id: classId,
      subject_id: subjectId,
    }, connection);
    const newMappings = await repo.findByClassId(classId, connection);
    await writeAudit({
      connection,
      classId,
      requester,
      oldMappings,
      newMappings,
      reason,
      ipAddress,
    });
    await connection.commit();
    return mapping;
  } catch (err) {
    await connection.rollback();
    if (err.code === "ER_DUP_ENTRY" || err.code === "23505") {
      err.statusCode = 409;
      err.message = "This subject is already mapped to the selected class.";
    }
    throw err;
  } finally {
    connection.release();
  }
}

async function remove(idParam, requester, ipAddress) {
  const id = validateUuid(idParam, "id");
  validateRequester(requester);
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const existingMapping = await repo.findById(id, connection);
    if (!existingMapping) {
      const err = new Error("Class-subject mapping not found.");
      err.statusCode = 404;
      throw err;
    }
    const [[classRow]] = await connection.execute(
      `SELECT id FROM classes WHERE id = ? FOR UPDATE`,
      [existingMapping.class_id]
    );
    if (!classRow) {
      const err = new Error("Selected class does not exist.");
      err.statusCode = 404;
      throw err;
    }
    const mapping = await repo.findById(id, connection);
    if (!mapping) {
      const err = new Error("Class-subject mapping not found.");
      err.statusCode = 404;
      throw err;
    }
    const oldMappings = await repo.findByClassId(mapping.class_id, connection);
    await repo.remove(id, connection);
    const newMappings = await repo.findByClassId(mapping.class_id, connection);
    await writeAudit({
      connection,
      classId: mapping.class_id,
      requester,
      oldMappings,
      newMappings,
      reason: `Subject ${mapping.subject_name} removed from class.`,
      ipAddress,
    });
    await connection.commit();
    return { message: "Class-subject mapping removed successfully." };
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

module.exports = {
  getAll,
  setForClass,
  create,
  remove,
};
