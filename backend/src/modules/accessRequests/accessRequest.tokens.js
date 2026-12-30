"use strict";

const crypto = require("crypto");

function createOneTimeToken() {
  return crypto.randomBytes(32).toString("base64url");
}

function hashOneTimeToken(token) {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

module.exports = { createOneTimeToken, hashOneTimeToken };
