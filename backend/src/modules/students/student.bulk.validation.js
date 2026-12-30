"use strict";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_BULK_STUDENTS = 100;
const ALLOWED_FIELDS = new Set([
  "students",
  "academic_year_id",
  "class_id",
  "section_id",
  "admission_date",
  "row_numbers",
]);

function createBadRequest(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function getRegistrationErrorColumns(error, row = {}) {
  const message = error.message || "Student registration failed.";
  const normalizedMessage = message.toLowerCase();

  if (message.startsWith("Required fields are missing:")) {
    const fields = message.match(/missing: (.+)\.$/)?.[1].split(", ") || [];
    return fields.map(column => ({ column, message: `${column} is required.` }));
  }
  if (normalizedMessage.includes("first and last names cannot exceed")) {
    return ["first_name", "last_name"]
      .filter(column => String(row[column] || "").trim().length > 100)
      .map(column => ({ column, message: `${column} cannot exceed 100 characters.` }));
  }
  if (normalizedMessage.includes("parent or guardian name")) return [{ column: "parent_name", message }];
  if (normalizedMessage.includes("phone numbers cannot exceed")) {
    return ["phone", "parent_phone"]
      .filter(column => String(row[column] || "").trim().length > 20)
      .map(column => ({ column, message: `${column} cannot exceed 20 characters.` }));
  }
  if (normalizedMessage.includes("parent or guardian email")) return [{ column: "parent_email", message }];
  if (normalizedMessage.includes("blood_group")) return [{ column: "blood_group", message }];
  if (normalizedMessage.includes("street address")) return [{ column: "address", message }];
  if (normalizedMessage.includes("state and city names")) {
    return [
      { column: "state", message },
      { column: "city", message },
    ];
  }
  for (const column of ["state_id", "city_id", "locality_id"]) {
    if (normalizedMessage.includes(column)) return [{ column, message }];
  }
  if (normalizedMessage.includes("town or locality")) return [{ column: "locality", message }];
  if (normalizedMessage.includes("state and city")) {
    return [
      { column: "state", message },
      { column: "city", message },
    ];
  }
  if (normalizedMessage.includes("state or union territory")) return [{ column: "state", message }];
  if (normalizedMessage.includes("city that belongs")) {
    if (row.state_id || row.city_id || row.locality_id) {
      return [
        { column: "state_id", message },
        { column: "city_id", message },
      ];
    }
    return [{ column: "city", message }];
  }
  if (normalizedMessage.includes("location ids")) {
    return [
      { column: "state_id", message },
      { column: "city_id", message },
    ];
  }
  if (normalizedMessage.includes("locality")) {
    return [{ column: row.locality_id ? "locality_id" : "locality", message }];
  }
  if (normalizedMessage.includes("pin code")) return [{ column: "pincode", message }];
  if (normalizedMessage.includes("whatsapp number")) return [{ column: "whatsapp_phone", message }];
  if (normalizedMessage.includes("date of birth") || normalizedMessage.includes("student age")) {
    return [{ column: "date_of_birth", message }];
  }
  if (normalizedMessage.includes("admission date")) return [{ column: "admission_date", message }];
  if (normalizedMessage.includes("parent_relationship")) return [{ column: "parent_relationship", message }];
  if (normalizedMessage.includes("gender")) return [{ column: "gender", message }];
  if (normalizedMessage.includes("accepts students aged")) return [{ column: "date_of_birth", message }];
  if (normalizedMessage.includes("academic year, class, and section must be valid ids")) {
    return ["academic_year_id", "class_id", "section_id"]
      .map(column => ({ column, message }));
  }
  if (normalizedMessage.includes("active academic year, class, and section")) {
    return ["academic_year_id", "class_id", "section_id"]
      .map(column => ({ column, message }));
  }
  if (error.code === "ER_DUP_ENTRY" || error.code === "23505") {
    return [{ column: "student", message: "This student conflicts with an existing record." }];
  }
  if (/^(22|23)/.test(error.code || "")) {
    return [{ column: "student", message: "The database rejected this student record. Check the row values and try again." }];
  }
  return [{ column: "student", message }];
}

function validateBulkStudentRequest(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw createBadRequest("Request body must be a JSON object.");
  }

  const unknownFields = Object.keys(body).filter(field => !ALLOWED_FIELDS.has(field));
  if (unknownFields.length) {
    throw createBadRequest(`Unknown field: '${unknownFields[0]}'.`);
  }

  if (!Array.isArray(body.students) || body.students.length === 0) {
    throw createBadRequest("Provide at least one student row.");
  }
  if (body.students.length > MAX_BULK_STUDENTS) {
    throw createBadRequest(`A bulk upload can contain at most ${MAX_BULK_STUDENTS} students.`);
  }

  for (const field of ["academic_year_id", "class_id", "section_id"]) {
    if (typeof body[field] !== "string" || !UUID_REGEX.test(body[field])) {
      throw createBadRequest(`${field} must be a valid ID.`);
    }
  }

  const { admission_date: admissionDate } = body;
  if (typeof admissionDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(admissionDate)) {
    throw createBadRequest("admission_date must be a valid date in YYYY-MM-DD format.");
  }
  const parsedDate = new Date(`${admissionDate}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== admissionDate) {
    throw createBadRequest("admission_date must be a valid date in YYYY-MM-DD format.");
  }

  const rowNumbers = body.row_numbers ?? body.students.map((_, index) => index + 2);
  if (
    !Array.isArray(rowNumbers)
    || rowNumbers.length !== body.students.length
    || rowNumbers.some((rowNumber, index) =>
      !Number.isInteger(rowNumber)
      || rowNumber < 2
      || (index > 0 && rowNumber <= rowNumbers[index - 1]))
  ) {
    throw createBadRequest("row_numbers must contain an increasing CSV row number for each student.");
  }

  return {
    students: body.students,
    row_numbers: rowNumbers,
    academic_year_id: body.academic_year_id,
    class_id: body.class_id,
    section_id: body.section_id,
    admission_date: admissionDate,
  };
}

module.exports = {
  MAX_BULK_STUDENTS,
  getRegistrationErrorColumns,
  validateBulkStudentRequest,
};
