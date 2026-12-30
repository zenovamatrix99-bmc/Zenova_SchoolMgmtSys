"use strict";

const STATUSES = ["new", "contacted", "admitted", "closed"];
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function validateCreate(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Request body must be a JSON object.");
    error.statusCode = 400;
    throw error;
  }

  const allowed = ["student_name", "guardian_name", "phone", "email", "class_sought", "enquiry_date", "status", "notes"];
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) {
      const error = new Error(`Unknown field: '${key}'`);
      error.statusCode = 400;
      throw error;
    }
  }

  const studentName = typeof body.student_name === "string" ? body.student_name.trim() : "";
  const guardianName = typeof body.guardian_name === "string" ? body.guardian_name.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const classSought = typeof body.class_sought === "string" ? body.class_sought.trim() : "";
  if (!studentName || !guardianName || !phone || !classSought) {
    const error = new Error("Student name, guardian name, phone, and class sought are required.");
    error.statusCode = 400;
    throw error;
  }
  if (studentName.length > 150 || guardianName.length > 150 || phone.length > 30 || classSought.length > 100) {
    const error = new Error("Student and guardian names must be at most 150 characters, phone at most 30, and class sought at most 100.");
    error.statusCode = 400;
    throw error;
  }

  const email = body.email === undefined || body.email === null ? null : String(body.email).trim().toLowerCase() || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const error = new Error("Enter a valid email address.");
    error.statusCode = 400;
    throw error;
  }

  const enquiryDate = body.enquiry_date || new Date().toISOString().slice(0, 10);
  if (typeof enquiryDate !== "string" || !DATE_REGEX.test(enquiryDate) || isNaN(Date.parse(enquiryDate))) {
    const error = new Error("enquiry_date must be in YYYY-MM-DD format.");
    error.statusCode = 400;
    throw error;
  }

  const status = body.status || "new";
  if (!STATUSES.includes(status)) {
    const error = new Error(`status must be one of: ${STATUSES.join(", ")}.`);
    error.statusCode = 400;
    throw error;
  }

  const notes = body.notes === undefined || body.notes === null ? null : String(body.notes).trim() || null;
  if (email && email.length > 150) {
    const error = new Error("Email must be at most 150 characters.");
    error.statusCode = 400;
    throw error;
  }
  if (notes && notes.length > 2000) {
    const error = new Error("Notes must not exceed 2000 characters.");
    error.statusCode = 400;
    throw error;
  }

  return {
    student_name: studentName,
    guardian_name: guardianName,
    phone,
    email,
    class_sought: classSought,
    enquiry_date: enquiryDate,
    status,
    notes,
  };
}

function validateStatus(body) {
  const status = body?.status;
  if (!STATUSES.includes(status)) {
    const error = new Error(`status must be one of: ${STATUSES.join(", ")}.`);
    error.statusCode = 400;
    throw error;
  }
  return status;
}

module.exports = { validateCreate, validateStatus, STATUSES };
