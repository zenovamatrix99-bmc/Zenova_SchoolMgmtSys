"use strict";

/**
 * auth.validation.js
 *
 * Lightweight validation helper for Authentication endpoints.
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateLoginPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Request body must be a valid JSON object.");
    error.statusCode = 400;
    throw error;
  }

  const email = body.email !== undefined && body.email !== null ? body.email : body.username;
  const { password } = body;
  const selectedRole = body.selectedRole !== undefined && body.selectedRole !== null ? body.selectedRole : body.role;

  if (email === undefined || email === null || (typeof email === "string" && email.trim() === "")) {
    const error = new Error("Email is required.");
    error.statusCode = 400;
    throw error;
  }

  if (typeof email !== "string") {
    const error = new Error("Email must be a string.");
    error.statusCode = 400;
    throw error;
  }

  const cleanEmail = email.trim().toLowerCase();

  if (!EMAIL_REGEX.test(cleanEmail)) {
    const error = new Error("Invalid email format.");
    error.statusCode = 400;
    throw error;
  }

  if (password === undefined || password === null || (typeof password === "string" && password === "")) {
    const error = new Error("Password is required.");
    error.statusCode = 400;
    throw error;
  }

  if (typeof password !== "string") {
    const error = new Error("Password must be a string.");
    error.statusCode = 400;
    throw error;
  }

  let cleanRole = null;
  if (selectedRole !== undefined && selectedRole !== null && selectedRole !== "") {
    if (typeof selectedRole !== "string") {
      const error = new Error("selectedRole must be a string.");
      error.statusCode = 400;
      throw error;
    }
    cleanRole = selectedRole.trim().toLowerCase();
    const validRoles = ["admin", "teacher", "faculty", "student", "parent", "librarian"];
    if (!validRoles.includes(cleanRole)) {
      const error = new Error(`Invalid role selection. Valid roles are: Admin, Faculty, Student, Parent, Librarian.`);
      error.statusCode = 400;
      throw error;
    }
  }

  return {
    email: cleanEmail,
    password,
    selectedRole: cleanRole,
  };
}

function validateChangePasswordPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Request body must be a valid JSON object.");
    error.statusCode = 400;
    throw error;
  }

  const { currentPassword, newPassword } = body;
  if (typeof currentPassword !== "string" || currentPassword.length === 0) {
    const error = new Error("Current password is required.");
    error.statusCode = 400;
    throw error;
  }

  if (
    typeof newPassword !== "string" ||
    newPassword.length < 8 ||
    Buffer.byteLength(newPassword, "utf8") > 72
  ) {
    const error = new Error("New password must be at least 8 characters and no more than 72 bytes.");
    error.statusCode = 400;
    throw error;
  }

  if (currentPassword === newPassword) {
    const error = new Error("New password must be different from the current password.");
    error.statusCode = 400;
    throw error;
  }

  return { currentPassword, newPassword };
}

function validateVerifyOtpPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Request body must be a valid JSON object.");
    error.statusCode = 400;
    throw error;
  }

  const { tempToken, otp } = body;

  if (!tempToken || typeof tempToken !== "string" || tempToken.trim() === "") {
    const error = new Error("tempToken is required for OTP verification.");
    error.statusCode = 400;
    throw error;
  }

  if (!otp || typeof otp !== "string" || !/^\d{6}$/.test(otp.trim())) {
    const error = new Error("A valid 6-digit OTP code is required.");
    error.statusCode = 400;
    throw error;
  }

  return {
    tempToken: tempToken.trim(),
    otp: otp.trim(),
  };
}

function validateResendOtpPayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Request body must be a valid JSON object.");
    error.statusCode = 400;
    throw error;
  }

  const { tempToken } = body;

  if (!tempToken || typeof tempToken !== "string" || tempToken.trim() === "") {
    const error = new Error("tempToken is required to resend OTP.");
    error.statusCode = 400;
    throw error;
  }

  return {
    tempToken: tempToken.trim(),
  };
}

module.exports = {
  validateLoginPayload,
  validateChangePasswordPayload,
  validateVerifyOtpPayload,
  validateResendOtpPayload,
};
