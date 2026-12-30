"use strict";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function invalid(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function requireObject(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw invalid("Request body must be a valid JSON object.");
  }
}

function validateEmail(value) {
  if (typeof value !== "string") {
    throw invalid("Email is required.");
  }

  const email = value.trim().toLowerCase();
  if (email.length > 150 || !EMAIL_REGEX.test(email)) {
    throw invalid("Enter a valid email address.");
  }
  return email;
}

function validateAccountRequestPayload(body) {
  requireObject(body);
  const { name, role } = body;
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";

  if (typeof name !== "string" || !name.trim() || name.trim().length > 150) {
    throw invalid("Enter a name between 1 and 150 characters.");
  }
  if (!["student", "parent"].includes(role)) {
    throw invalid("Account requests are available for students and parents.");
  }
  if ((role === "parent" && !phone) || phone.length > 20) {
    throw invalid(role === "parent" ? "A phone number is required for parent accounts." : "Phone number cannot exceed 20 characters.");
  }

  return {
    name: name.trim(),
    email: validateEmail(body.email),
    role,
    phone: phone || null,
  };
}

function validatePasswordResetRequestPayload(body) {
  requireObject(body);
  return { email: validateEmail(body.email) };
}

function validatePasswordCompletionPayload(body) {
  requireObject(body);

  if (typeof body.token !== "string" || body.token.length < 40 || body.token.length > 128) {
    throw invalid("The password link is invalid or expired.");
  }
  if (
    typeof body.password !== "string" ||
    body.password.length < 8 ||
    Buffer.byteLength(body.password, "utf8") > 72
  ) {
    throw invalid("Password must be at least 8 characters and no more than 72 bytes.");
  }

  return { token: body.token, password: body.password };
}

function validateStudentLinkMatches(matches) {
  if (!Array.isArray(matches) || matches.length !== 1 || matches[0].user_id) {
    throw invalid("A unique, unlinked student record must match this email before setup can continue.", 409);
  }
  return matches[0];
}

function validateRequestId(id) {
  if (typeof id !== "string" || !UUID_REGEX.test(id)) {
    throw invalid("Invalid request ID.");
  }
  return id;
}

module.exports = {
  validateAccountRequestPayload,
  validatePasswordResetRequestPayload,
  validatePasswordCompletionPayload,
  validateStudentLinkMatches,
  validateRequestId,
};
