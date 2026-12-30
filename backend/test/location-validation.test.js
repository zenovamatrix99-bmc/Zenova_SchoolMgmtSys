"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { validatePatchStudentPayload } = require("../src/modules/students/student.validation");

test("student location patches accept stable IDs and a six-digit PIN", () => {
  assert.deepEqual(validatePatchStudentPayload({
    state: "Tamil Nadu",
    state_id: "33",
    city: "Coimbatore",
    city_id: "1273865",
    locality: "Gandhipuram",
    locality_id: "loc_1273865_gandhipuram",
    pincode: "641012",
  }), {
    state: "Tamil Nadu",
    state_id: "33",
    city: "Coimbatore",
    city_id: "1273865",
    locality: "Gandhipuram",
    locality_id: "loc_1273865_gandhipuram",
    pincode: "641012",
  });
});

test("student location patches reject invalid PINs and unknown fields", () => {
  assert.throws(
    () => validatePatchStudentPayload({ pincode: "012345" }),
    { statusCode: 400 }
  );
  assert.throws(
    () => validatePatchStudentPayload({ pincode: "64101" }),
    { statusCode: 400 }
  );
  assert.throws(
    () => validatePatchStudentPayload({ unknown_location: "Coimbatore" }),
    { statusCode: 400 }
  );
});
