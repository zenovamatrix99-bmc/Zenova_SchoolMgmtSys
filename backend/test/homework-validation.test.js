"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  validateHomeworkPayload,
  validateSubmissionPayload,
  validateEvaluationPayload,
} = require("../src/modules/homework/homework.validation");

const ASSIGNMENT_ID = "10000000-0000-4000-8000-000000000001";
const STUDENT_ID = "10000000-0000-4000-8000-000000000002";

function validPayload(overrides = {}) {
  return {
    teacher_assignment_id: ASSIGNMENT_ID,
    title: "Read chapter 1",
    instructions: "Answer the questions.",
    submission_type: "text",
    target_mode: "class",
    student_ids: [],
    publish_at: null,
    due_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    max_marks: 20,
    allow_late: false,
    late_until: null,
    late_penalty_percent: 0,
    ...overrides,
  };
}

test("homework validates selected student targets and rejects duplicates", () => {
  const selected = validateHomeworkPayload(validPayload({
    target_mode: "selected_students",
    student_ids: [STUDENT_ID],
  }));
  assert.deepEqual(selected.student_ids, [STUDENT_ID]);

  assert.throws(
    () => validateHomeworkPayload(validPayload({
      target_mode: "selected_students",
      student_ids: [],
    })),
    { statusCode: 400 }
  );
  assert.throws(
    () => validateHomeworkPayload(validPayload({
      target_mode: "selected_students",
      student_ids: [STUDENT_ID, STUDENT_ID],
    })),
    { statusCode: 400 }
  );
});

test("late cutoff and penalty require late submissions to be enabled", () => {
  assert.throws(
    () => validateHomeworkPayload(validPayload({ late_penalty_percent: 10 })),
    { statusCode: 400 }
  );

  assert.throws(
    () => validateHomeworkPayload(validPayload({
      late_until: new Date(Date.now() + 8 * 24 * 60 * 60 * 1000).toISOString(),
    })),
    { statusCode: 400 }
  );
});

test("editing unchanged overdue homework is allowed without accepting a new past due date", () => {
  const overdue = validPayload({ due_at: "2020-01-01T00:00:00.000Z" });
  assert.throws(() => validateHomeworkPayload(overdue), { statusCode: 400 });
  assert.equal(validateHomeworkPayload(overdue, { allowPastDue: true }).due_at, overdue.due_at);
});

test("URL submissions accept only HTTP(S) links", () => {
  assert.equal(validateSubmissionPayload({ response: "https://example.com/work" }, "url"), "https://example.com/work");
  assert.throws(
    () => validateSubmissionPayload({ response: "javascript:alert(1)" }, "url"),
    { statusCode: 400 }
  );
  assert.throws(
    () => validateSubmissionPayload({ response: "https://" }, "url"),
    { statusCode: 400 }
  );
  assert.throws(
    () => validateSubmissionPayload({ response: "https://user:pass@example.com" }, "url"),
    { statusCode: 400 }
  );
});

test("evaluation enforces marks maximum and requires revision feedback", () => {
  assert.equal(
    validateEvaluationPayload({ status: "graded", marks_awarded: 18, feedback: "" }, 20).raw_marks_awarded,
    18
  );
  assert.throws(
    () => validateEvaluationPayload({ status: "graded", marks_awarded: 21 }, 20),
    { statusCode: 400 }
  );
  assert.throws(
    () => validateEvaluationPayload({ status: "revision_requested", feedback: "" }, 20),
    { statusCode: 400 }
  );
});
