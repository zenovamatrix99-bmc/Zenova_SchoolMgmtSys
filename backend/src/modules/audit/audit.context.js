"use strict";

const { AsyncLocalStorage } = require("node:async_hooks");

const auditContext = new AsyncLocalStorage();

function runWithAuditContext(context, callback) {
  return auditContext.run(context, callback);
}

function markAuditLogged() {
  const context = auditContext.getStore();
  if (context) {
    context.auditLogged = true;
  }
}

module.exports = {
  runWithAuditContext,
  markAuditLogged,
};
