"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  validateAccountRequestPayload,
  validateStudentLinkMatches,
} = require("../src/modules/accessRequests/accessRequest.validation");

test("parent account requests require a phone number", () => {
  assert.throws(
    () => validateAccountRequestPayload({
      name: "Parent User",
      email: "parent@example.com",
      role: "parent",
    }),
    { statusCode: 400, message: "A phone number is required for parent accounts." }
  );
});

test("student account requests allow an optional phone number", () => {
  assert.deepEqual(
    validateAccountRequestPayload({
      name: "Student User",
      email: "Student@Example.com",
      role: "student",
    }),
    {
      name: "Student User",
      email: "student@example.com",
      role: "student",
      phone: null,
    }
  );
});

test("parent account requests retain a validated phone number", () => {
  assert.equal(
    validateAccountRequestPayload({
      name: "Parent User",
      email: "parent@example.com",
      role: "parent",
      phone: "+1 555 010 1234",
    }).phone,
    "+1 555 010 1234"
  );
});

test("student account setup requires exactly one unlinked student record", () => {
  const student = { id: "student-id", user_id: null };
  assert.equal(validateStudentLinkMatches([student]), student);

  for (const matches of [[], [student, { id: "another-student", user_id: null }], [{ ...student, user_id: "existing-user" }]]) {
    assert.throws(
      () => validateStudentLinkMatches(matches),
      { statusCode: 409 }
    );
  }
});
