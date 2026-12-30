"use strict";

const pool = require("../../config/db");
const studentRepository = require("./student.repository");
const indiaLocations = require("./indiaLocations");
const locationService = require("../locations/location.service");
const {
  validateStudentId,
  validateUserId,
  validateStudentPaginationAndSearch,
  validatePatchStudentPayload,
} = require("./student.validation");
const {
  getRegistrationErrorColumns,
  validateBulkStudentRequest,
} = require("./student.bulk.validation");

/**
 * student.service.js
 *
 * Business logic layer for the Students module.
 * Completely independent of Express req/res.
 *
 * Ownership enforcement:
 *   - A student (role='student') may only read or modify their OWN record.
 *     Ownership is verified by comparing student.user_id === requester.userId.
 *     The requester identity comes ONLY from the verified JWT (req.user),
 *     never from req.body, query params, or any client-supplied value.
 *   - Teachers and admins have no ownership restriction on reads.
 *   - Only admins and students can PATCH; students are still ownership-restricted.
 *
 * Parent access:
 *   - Parent-child relationships are NOT yet modelled in the database.
 *   - Parents are excluded from all student endpoints in Phase 4A.
 *   - This will be revisited in Phase 4C when the relationship table exists.
 *
 * POST:
 *   - Admin-only registration creates the student, guardian relationship,
 *     and active academic enrollment atomically.
 *
 * DELETE:
 *   - Intentionally disabled (HTTP 501) to preserve dependent records.
 */

// ─── GET ALL ──────────────────────────────────────────────────────────────────

/**
 * Returns a paginated list of students.
 * No ownership restriction — only accessible to admin/teacher (enforced at route level).
 *
 * @param {object} query — raw req.query
 * @returns {{ students: object[], pagination: object }}
 */
async function getStudents(query) {
  const { page, limit, search, status, from_date, to_date } = validateStudentPaginationAndSearch(query);

  const { students, total } = await studentRepository.findAllStudents({
    page,
    limit,
    search,
    status,
    from_date,
    to_date,
  });

  const totalPages = total > 0 ? Math.ceil(total / limit) : 0;

  return {
    students,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}

// ─── GET BY ID ────────────────────────────────────────────────────────────────

/**
 * Returns a single student by students.id.
 *
 * Ownership enforcement:
 *   - admin/teacher: unrestricted
 *   - student: may only access their own record (student.user_id === requester.userId)
 *   - parent: denied (Phase 4A limitation; will be enabled in Phase 4C)
 *
 * @param {string} id         — students.id from URL param
 * @param {{ userId: string, role: string }} requester — from verified JWT
 * @returns {object}
 * @throws {Error} 400, 403, 404
 */
async function getStudentById(id, requester) {
  const cleanId = validateStudentId(id);

  const student = await studentRepository.findStudentById(cleanId);
  if (!student) {
    const err = new Error("Student not found");
    err.statusCode = 404;
    throw err;
  }

  // Ownership check for student role
  if (requester.role === "student") {
    if (student.user_id !== requester.userId) {
      const err = new Error("Forbidden: you may only access your own student record.");
      err.statusCode = 403;
      throw err;
    }
  }

  // Parent access denied until Phase 4C
  if (requester.role === "parent") {
    const err = new Error(
      "Parent access to student records is not yet enabled. " +
        "This will be implemented in Phase 4C when parent-child relationships are available."
    );
    err.statusCode = 403;
    throw err;
  }

  return student;
}

// ─── GET BY USER ID ───────────────────────────────────────────────────────────

/**
 * Returns the student record whose students.user_id matches the given userId.
 *
 * Ownership enforcement:
 *   - admin/teacher: unrestricted
 *   - student: may only retrieve their own linked record (userId must match requester.userId)
 *   - parent: denied (Phase 4A limitation)
 *
 * @param {string} userId     — users.id from URL param
 * @param {{ userId: string, role: string }} requester — from verified JWT
 * @returns {object}
 * @throws {Error} 400, 403, 404
 */
async function getStudentByUserId(userId, requester) {
  const cleanUserId = validateUserId(userId);

  // Student role: only allowed to look up their own userId
  if (requester.role === "student") {
    if (cleanUserId !== requester.userId) {
      const err = new Error("Forbidden: you may only access your own student record.");
      err.statusCode = 403;
      throw err;
    }
  }

  // Parent access denied until Phase 4C
  if (requester.role === "parent") {
    const err = new Error(
      "Parent access to student records is not yet enabled. " +
        "This will be implemented in Phase 4C when parent-child relationships are available."
    );
    err.statusCode = 403;
    throw err;
  }

  const student = await studentRepository.findStudentByUserId(cleanUserId);
  if (!student) {
    const err = new Error("Student not found");
    err.statusCode = 404;
    throw err;
  }

  return student;
}

// ─── PATCH ────────────────────────────────────────────────────────────────────

/**
 * Updates allowed fields on a student record.
 *
 * Ownership enforcement:
 *   - admin: unrestricted
 *   - student: may only patch their own record
 *   - teacher/parent: not allowed (enforced at route level; double-checked here)
 *
 * @param {string} id         — students.id from URL param
 * @param {object} body       — raw req.body
 * @param {{ userId: string, role: string }} requester — from verified JWT
 * @returns {object} Updated student record
 * @throws {Error} 400, 403, 404
 */
async function updateStudent(id, body, requester) {
  const cleanId = validateStudentId(id);

  // Validate payload first (fast-fail on bad input before DB hit)
  const updates = validatePatchStudentPayload(body);

  // Verify student exists
  const existing = await studentRepository.findStudentById(cleanId);
  if (!existing) {
    const err = new Error("Student not found");
    err.statusCode = 404;
    throw err;
  }

  // Ownership check for student role
  if (requester.role === "student") {
    if (existing.user_id !== requester.userId) {
      const err = new Error("Forbidden: you may only modify your own student record.");
      err.statusCode = 403;
      throw err;
    }
  }

  if (updates.city || updates.state || updates.state_id || updates.city_id || updates.locality_id) {
    const mergedLocation = {
      stateId: updates.state_id ?? existing.state_id,
      cityId: updates.city_id ?? existing.city_id,
      localityId: updates.locality_id ?? existing.locality_id,
      stateName: updates.state ?? existing.state,
      cityName: updates.city ?? existing.city,
      localityName: updates.locality ?? existing.locality,
    };
    if (mergedLocation.stateId || mergedLocation.cityId || mergedLocation.localityId) {
      locationService.validateLocationIds(mergedLocation);
    }
  }

  const updated = await studentRepository.updateStudent(cleanId, updates);
  return updated;
}

// ─── POST (CREATE STUDENT) ────────────────────────────────────────────────────

/**
 * Register a student with guardian details and an active academic enrollment.
 *
 * Required body fields:
 *   - first_name, last_name, date_of_birth, gender, admission_date
 *   - address, city, state, pincode
 *   - parent_name, parent_email, parent_phone, parent_relationship
 *   - class_id, section_id, academic_year_id
 *
 * Optional body fields:
 *   - phone, blood_group, whatsapp_phone
 *
 * @param {object} body       — raw req.body
 * @param {{ userId: string, role: string }} requester — from verified JWT
 * @returns {object} Newly created student record
 */
function getRegistrationLocations() {
  return {
    country: "India",
    states: Object.entries(indiaLocations)
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([name, cities]) => ({ name, cities })),
  };
}

async function createStudent(body, requester, { registrationOptions, dryRun = false } = {}) {
  // Only admins can create students
  if (requester.role !== "admin") {
    const err = new Error("Forbidden: only administrators can register students.");
    err.statusCode = 403;
    throw err;
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const err = new Error("Request body must be a JSON object.");
    err.statusCode = 400;
    throw err;
  }

  const allowedFields = new Set([
    "first_name", "last_name", "phone", "date_of_birth",
    "gender", "blood_group", "address", "city", "state", "state_id", "city_id",
    "locality", "locality_id", "pincode",
    "whatsapp_phone", "admission_date", "parent_name", "parent_email",
    "parent_phone", "parent_relationship", "class_id", "section_id",
    "academic_year_id",
  ]);
  for (const field of Object.keys(body)) {
    if (!allowedFields.has(field)) {
      const err = new Error(`Unknown field: '${field}'`);
      err.statusCode = 400;
      throw err;
    }
  }

  const {
    first_name,
    last_name,
    phone,
    date_of_birth,
    gender,
    blood_group,
    address,
    city,
    state,
    state_id,
    city_id,
    locality,
    locality_id,
    pincode,
    whatsapp_phone,
    admission_date,
    parent_name,
    parent_email,
    parent_phone,
    parent_relationship,
    class_id,
    section_id,
    academic_year_id,
  } = body;
  const requiredFields = {
    first_name,
    last_name,
    date_of_birth,
    gender,
    city,
    state,
    pincode,
    admission_date,
    parent_name,
    parent_email,
    parent_phone,
    parent_relationship,
    class_id,
    section_id,
    academic_year_id,
  };
  const missingFields = Object.entries(requiredFields)
    .filter(([, value]) => typeof value !== "string" || !value.trim())
    .map(([field]) => field);
  if (missingFields.length) {
    const err = new Error(`Required fields are missing: ${missingFields.join(", ")}.`);
    err.statusCode = 400;
    throw err;
  }

  const firstName = first_name.trim();
  const lastName = last_name.trim();
  const parentName = parent_name.trim();
  const parentPhone = parent_phone.trim();

  if (firstName.length > 100 || lastName.length > 100) {
    const err = new Error("Student first and last names cannot exceed 100 characters.");
    err.statusCode = 400;
    throw err;
  }
  if (parentName.length > 150) {
    const err = new Error("Parent or guardian name cannot exceed 150 characters.");
    err.statusCode = 400;
    throw err;
  }
  if (parentPhone.length > 20 || (phone && (typeof phone !== "string" || phone.trim().length > 20))) {
    const err = new Error("Phone numbers cannot exceed 20 characters.");
    err.statusCode = 400;
    throw err;
  }
  if (blood_group !== undefined && blood_group !== null
    && (typeof blood_group !== "string" || blood_group.trim().length > 5)) {
    const err = new Error("blood_group cannot exceed 5 characters.");
    err.statusCode = 400;
    throw err;
  }
  if (typeof parent_email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parent_email.trim()) || parent_email.trim().length > 150) {
    const err = new Error("Enter a valid parent or guardian email address.");
    err.statusCode = 400;
    throw err;
  }
  if (typeof address !== "string" || !address.trim()) {
    const err = new Error("Street address is required.");
    err.statusCode = 400;
    throw err;
  }
  if (typeof state !== "string" || typeof city !== "string") {
    const err = new Error("Select a valid Indian state and city.");
    err.statusCode = 400;
    throw err;
  }
  if (state.trim().length > 100 || city.trim().length > 100) {
    const err = new Error("State and city names cannot exceed 100 characters.");
    err.statusCode = 400;
    throw err;
  }
  for (const [field, maxLength] of [
    ["state_id", 20],
    ["city_id", 30],
    ["locality_id", 180],
  ]) {
    if (body[field] !== undefined && body[field] !== null
      && (typeof body[field] !== "string" || body[field].trim().length > maxLength)) {
      const err = new Error(`${field} cannot exceed ${maxLength} characters.`);
      err.statusCode = 400;
      throw err;
    }
  }
  if (state_id || city_id || locality_id) {
    locationService.validateLocationIds({
      stateId: state_id,
      cityId: city_id,
      localityId: locality_id,
      stateName: state,
      cityName: city,
      localityName: locality,
    });
  } else {
    if (!Object.hasOwn(indiaLocations, state)) {
      const err = new Error("Select a valid Indian state or union territory.");
      err.statusCode = 400;
      throw err;
    }
    if (!indiaLocations[state].includes(city)) {
      const err = new Error("Select a city that belongs to the selected state or union territory.");
      err.statusCode = 400;
      throw err;
    }
  }
  if (locality !== undefined && locality !== null
    && (typeof locality !== "string" || locality.trim().length > 150)) {
    const err = new Error("Town or locality cannot exceed 150 characters.");
    err.statusCode = 400;
    throw err;
  }
  if (typeof pincode !== "string" || !/^[1-9]\d{5}$/.test(pincode)) {
    const err = new Error("Enter a valid 6-digit Indian PIN code.");
    err.statusCode = 400;
    throw err;
  }
  if (whatsapp_phone !== undefined && whatsapp_phone !== null && whatsapp_phone !== ""
    && (typeof whatsapp_phone !== "string" || whatsapp_phone.trim().length > 20 || !/^\+?[0-9()\-\s]{7,20}$/.test(whatsapp_phone.trim()))) {
    const err = new Error("Enter a valid WhatsApp number no longer than 20 characters.");
    err.statusCode = 400;
    throw err;
  }
  if (typeof date_of_birth !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date_of_birth)) {
    const err = new Error("Date of birth is required in YYYY-MM-DD format.");
    err.statusCode = 400;
    throw err;
  }
  const birthDate = new Date(`${date_of_birth}T00:00:00.000Z`);
  if (Number.isNaN(birthDate.getTime()) || birthDate.toISOString().slice(0, 10) !== date_of_birth) {
    const err = new Error("Enter a valid date of birth.");
    err.statusCode = 400;
    throw err;
  }
  const today = new Date();
  const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  let age = todayUtc.getUTCFullYear() - birthDate.getUTCFullYear();
  if (
    todayUtc.getUTCMonth() < birthDate.getUTCMonth()
    || (todayUtc.getUTCMonth() === birthDate.getUTCMonth() && todayUtc.getUTCDate() < birthDate.getUTCDate())
  ) age -= 1;
  if (age < 3 || age > 16) {
    const err = new Error("Student age must be between 3 and 16 years, calculated from date of birth.");
    err.statusCode = 400;
    throw err;
  }
  if (typeof admission_date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(admission_date)) {
    const err = new Error("Admission date is required in YYYY-MM-DD format.");
    err.statusCode = 400;
    throw err;
  }
  const admissionDate = new Date(`${admission_date}T00:00:00.000Z`);
  if (Number.isNaN(admissionDate.getTime()) || admissionDate.toISOString().slice(0, 10) !== admission_date) {
    const err = new Error("Enter a valid admission date.");
    err.statusCode = 400;
    throw err;
  }
  const todayDate = new Date();
  const todayUtcDate = new Date(Date.UTC(todayDate.getUTCFullYear(), todayDate.getUTCMonth(), todayDate.getUTCDate()));
  if (admissionDate < todayUtcDate) {
    const err = new Error("Admission date cannot be before today.");
    err.statusCode = 400;
    throw err;
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(class_id)
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(section_id)
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(academic_year_id)) {
    const err = new Error("Academic year, class, and section must be valid IDs.");
    err.statusCode = 400;
    throw err;
  }
  const validRelationships = ["father", "mother", "guardian", "other"];
  const relationship = String(parent_relationship || "").trim().toLowerCase();
  if (!validRelationships.includes(relationship)) {
    const err = new Error(`parent_relationship must be one of: ${validRelationships.join(", ")}.`);
    err.statusCode = 400;
    throw err;
  }
  if (!["male", "female", "other"].includes(String(gender).toLowerCase())) {
    const err = new Error("gender must be male, female, or other.");
    err.statusCode = 400;
    throw err;
  }

  let classRecord;
  let sectionRecord;
  let yearRecord;
  if (registrationOptions) {
    ({ classRecord, sectionRecord, yearRecord } = registrationOptions);
  } else {
    [[classRecord]] = await pool.execute(
      `SELECT id, class_name, min_age, max_age FROM classes WHERE id = ? AND status = 'active'`,
      [class_id]
    );
    [[sectionRecord]] = await pool.execute(
      `SELECT id FROM sections WHERE id = ? AND class_id = ? AND status = 'active'`,
      [section_id, class_id]
    );
    [[yearRecord]] = await pool.execute(
      `SELECT id FROM academic_years WHERE id = ? AND status = 'active'`,
      [academic_year_id]
    );
  }
  if (!classRecord || !sectionRecord || !yearRecord) {
    const err = new Error("Select an active academic year, class, and section belonging to that class.");
    err.statusCode = 400;
    throw err;
  }
  if (
    classRecord.min_age !== null
    && classRecord.min_age !== undefined
    && classRecord.max_age !== null
    && classRecord.max_age !== undefined
    && (age < Number(classRecord.min_age) || age > Number(classRecord.max_age))
  ) {
    const err = new Error(
      `${classRecord.class_name} accepts students aged ${classRecord.min_age}–${classRecord.max_age}. The student's current age is ${age}.`
    );
    err.statusCode = 400;
    throw err;
  }

  const payload = {
    phone: phone || null,
    first_name: firstName,
    last_name: lastName,
    date_of_birth,
    gender: gender ? String(gender).toLowerCase() : null,
    blood_group: blood_group || null,
    address: address.trim(),
    city,
    state,
    state_id: state_id || null,
    city_id: city_id || null,
    locality: locality ? locality.trim() : null,
    locality_id: locality_id || null,
    pincode,
    whatsapp_phone: whatsapp_phone ? whatsapp_phone.trim() : null,
    admission_date,
    parent_name: parentName,
    parent_email: parent_email.trim().toLowerCase(),
    parent_phone: parentPhone,
    parent_relationship: relationship,
    class_id,
    section_id,
    academic_year_id,
  };

  if (dryRun) return payload;

  try {
    const student = await studentRepository.createStudent(payload);
    return student;
  } catch (err) {
    // Handle duplicate registration constraints.
    if (err.code === "ER_DUP_ENTRY" || err.code === "23505") {
      const duplicateMessage = err.constraint === "uq_student_academic_year"
        ? "Student is already enrolled in this academic year."
        : "Student registration conflicts with an existing record.";
      const dupErr = new Error(duplicateMessage);
      dupErr.statusCode = 409;
      throw dupErr;
    }
    throw err;
  }
}

async function getBulkRegistrationOptions(batch) {
  const [[classRecord]] = await pool.execute(
    "SELECT id, class_name, min_age, max_age FROM classes WHERE id = ? AND status = 'active'",
    [batch.class_id]
  );
  const [[sectionRecord]] = await pool.execute(
    "SELECT id FROM sections WHERE id = ? AND class_id = ? AND status = 'active'",
    [batch.section_id, batch.class_id]
  );
  const [[yearRecord]] = await pool.execute(
    "SELECT id FROM academic_years WHERE id = ? AND status = 'active'",
    [batch.academic_year_id]
  );
  if (!classRecord || !sectionRecord || !yearRecord) {
    const err = new Error("Select an active academic year, class, and section belonging to that class.");
    err.statusCode = 400;
    throw err;
  }
  return { classRecord, sectionRecord, yearRecord };
}

async function validateBulkStudents(body, requester) {
  if (requester.role !== "admin") {
    const err = new Error("Forbidden: only administrators can register students.");
    err.statusCode = 403;
    throw err;
  }

  const batch = validateBulkStudentRequest(body);
  const registrationOptions = await getBulkRegistrationOptions(batch);
  const results = [];

  for (const [index, row] of batch.students.entries()) {
    const rowNumber = batch.row_numbers[index];
    const source = row && typeof row === "object" && !Array.isArray(row) ? row : {};
    try {
      await createStudent({
        ...source,
        admission_date: batch.admission_date,
        academic_year_id: batch.academic_year_id,
        class_id: batch.class_id,
        section_id: batch.section_id,
      }, requester, { registrationOptions, dryRun: true });
      results.push({
        rowNumber,
        status: "valid",
        first_name: source.first_name || "",
        last_name: source.last_name || "",
      });
    } catch (error) {
      if (!error.statusCode || error.statusCode >= 500) throw error;
      results.push({
        rowNumber,
        status: "failed",
        first_name: source.first_name || "",
        last_name: source.last_name || "",
        errors: getRegistrationErrorColumns(error, source),
      });
    }
  }

  const valid = results.filter(result => result.status === "valid").length;
  return {
    summary: { total: results.length, valid, failed: results.length - valid },
    results,
  };
}

async function bulkCreateStudents(body, requester) {
  if (requester.role !== "admin") {
    const err = new Error("Forbidden: only administrators can register students.");
    err.statusCode = 403;
    throw err;
  }

  const batch = validateBulkStudentRequest(body);
  const registrationOptions = await getBulkRegistrationOptions(batch);
  const results = [];
  for (const [index, row] of batch.students.entries()) {
    const rowNumber = batch.row_numbers[index];
    const source = row && typeof row === "object" && !Array.isArray(row) ? row : {};
    try {
      const student = await createStudent({
        ...source,
        admission_date: batch.admission_date,
        academic_year_id: batch.academic_year_id,
        class_id: batch.class_id,
        section_id: batch.section_id,
      }, requester, { registrationOptions });
      results.push({
        rowNumber,
        status: "created",
        student_id: student.student_id,
        first_name: student.first_name,
        last_name: student.last_name,
      });
    } catch (error) {
      if (error.statusCode && error.statusCode < 500) {
        results.push({
          rowNumber,
          status: "failed",
          first_name: source.first_name || "",
          last_name: source.last_name || "",
          errors: getRegistrationErrorColumns(error, source),
        });
        continue;
      }
      if (/^(22|23)/.test(error.code || "")) {
        results.push({
          rowNumber,
          status: "failed",
          first_name: source.first_name || "",
          last_name: source.last_name || "",
          errors: getRegistrationErrorColumns(error, source),
        });
        continue;
      }
      throw error;
    }
  }

  const succeeded = results.filter(result => result.status === "created").length;
  return {
    summary: {
      total: results.length,
      succeeded,
      failed: results.length - succeeded,
    },
    results,
  };
}

// ─── DELETE (DISABLED) ───────────────────────────────────────────────────────

/**
 * Student deletion is intentionally disabled.
 *
 * Reason: The foreign key constraint on students.id uses ON DELETE RESTRICT.
 * Future modules (class enrollments, grades, attendance) will reference students.
 * Deletion cannot be proven safe without auditing all downstream constraints.
 *
 * @returns {{ disabled: true, reason: string }}
 */
function deleteStudent() {
  return {
    disabled: true,
    reason:
      "Student deletion is disabled for data integrity. " +
      "The foreign key constraint uses ON DELETE RESTRICT.",
  };
}

module.exports = {
  getStudents,
  getStudentById,
  getStudentByUserId,
  updateStudent,
  createStudent,
  validateBulkStudents,
  bulkCreateStudents,
  getRegistrationLocations,
  deleteStudent,
};
