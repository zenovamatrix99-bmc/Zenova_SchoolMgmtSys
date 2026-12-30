"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  generateTemporaryPassword,
  isSafeTemporaryPassword,
} = require("../src/utils/password");

test("generated temporary passwords meet the safety policy", () => {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    const password = generateTemporaryPassword();

    assert.equal(password.length, 20);
    assert.equal(isSafeTemporaryPassword(password), true);
  }
});

test("safety policy rejects short or incomplete passwords", () => {
  for (const password of ["123456", "alllowercase123456!", "ALLUPPERCASE123456!"]) {
    assert.equal(isSafeTemporaryPassword(password), false);
  }

  assert.equal(isSafeTemporaryPassword(null), false);
});
