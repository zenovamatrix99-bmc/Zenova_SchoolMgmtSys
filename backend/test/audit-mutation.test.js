"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { markAuditLogged } = require("../src/modules/audit/audit.context");
const { createAuditMutationMiddleware } = require("../src/middlewares/audit-mutation.middleware");

function createRequest({
  method = "POST",
  originalUrl = "/api/v1/students",
  user = { userId: "user-123", role: "admin" },
  statusCode = 201,
  markExistingAudit = false,
} = {}) {
  let finishHandler;
  const calls = [];
  const middleware = createAuditMutationMiddleware({
    repository: {
      async createAuditLog(entry) {
        calls.push(entry);
      },
    },
    logger: {
      error(message) {
        throw new Error(message);
      },
    },
  });
  const req = { method, originalUrl, user, ip: "127.0.0.1" };
  const res = {
    statusCode,
    once(event, handler) {
      assert.equal(event, "finish");
      finishHandler = handler;
    },
  };

  middleware(req, res, () => {
    if (markExistingAudit) {
      markAuditLogged();
    }
  });
  return { calls, finish: () => finishHandler?.() };
}

test("records the authenticated actor for a successful student update", async () => {
  const { calls, finish } = createRequest({
    method: "PATCH",
    originalUrl: "/api/v1/students/123e4567-e89b-12d3-a456-426614174000?tab=profile",
  });

  await finish();

  assert.equal(calls.length, 1);
  assert.equal(calls[0].user_id, "user-123");
  assert.equal(calls[0].entity_type, "student");
  assert.equal(calls[0].entity_id, "123e4567-e89b-12d3-a456-426614174000");
  assert.equal(calls[0].action, "UPDATE_STUDENT");
  assert.equal(calls[0].reason, "PATCH /api/v1/students/123e4567-e89b-12d3-a456-426614174000");
});

test("does not duplicate a module-specific audit entry", async () => {
  const { calls, finish } = createRequest({ markExistingAudit: true });

  await finish();

  assert.equal(calls.length, 0);
});

test("does not audit failed writes or requests without an authenticated actor", async () => {
  const failed = createRequest({ statusCode: 400 });
  const unauthenticated = createRequest({ user: null });

  await failed.finish();
  await unauthenticated.finish();

  assert.equal(failed.calls.length, 0);
  assert.equal(unauthenticated.calls.length, 0);
});
