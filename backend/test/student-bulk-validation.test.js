"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  getRegistrationErrorColumns,
  MAX_BULK_STUDENTS,
  validateBulkStudentRequest,
} = require("../src/modules/students/student.bulk.validation");

const validRequest = {
  students: [{ first_name: "Asha" }],
  academic_year_id: "11111111-1111-4111-8111-111111111111",
  class_id: "22222222-2222-4222-8222-222222222222",
  section_id: "33333333-3333-4333-8333-333333333333",
  admission_date: "2026-06-01",
};

test("bulk request accepts an admission batch with shared enrollment details", () => {
  assert.deepEqual(validateBulkStudentRequest(validRequest), { ...validRequest, row_numbers: [2] });
});

test("bulk request rejects empty, oversized, and malformed batches", () => {
  assert.throws(() => validateBulkStudentRequest({ ...validRequest, students: [] }), /at least one student/);
  assert.throws(() => validateBulkStudentRequest({
    ...validRequest,
    students: Array.from({ length: MAX_BULK_STUDENTS + 1 }, () => ({})),
  }), /at most 100 students/);
  assert.throws(() => validateBulkStudentRequest({ ...validRequest, class_id: "invalid" }), /class_id must be a valid ID/);
  assert.throws(() => validateBulkStudentRequest({ ...validRequest, admission_date: "2026-02-30" }), /valid date/);
});

test("bulk request rejects unexpected fields", () => {
  assert.throws(() => validateBulkStudentRequest({ ...validRequest, status: "active" }), /Unknown field: 'status'/);
});

test("bulk request validates supplied source row numbers", () => {
  assert.throws(() => validateBulkStudentRequest({ ...validRequest, row_numbers: [2, 2] }), /increasing CSV row number/);
  assert.throws(() => validateBulkStudentRequest({ ...validRequest, row_numbers: [1] }), /increasing CSV row number/);
});

test("registration errors identify the failed admission columns", () => {
  assert.deepEqual(
    getRegistrationErrorColumns(new Error("Enter a valid parent or guardian email address."), {
      parent_email: "bad",
    }),
    [{ column: "parent_email", message: "Enter a valid parent or guardian email address." }]
  );
  assert.deepEqual(
    getRegistrationErrorColumns(new Error("Required fields are missing: first_name, pincode.")),
    [
      { column: "first_name", message: "first_name is required." },
      { column: "pincode", message: "pincode is required." },
    ]
  );
});
