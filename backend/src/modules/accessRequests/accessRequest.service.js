"use strict";

const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const pool = require("../../config/db");
const accessRequestRepository = require("./accessRequest.repository");
const {
  validateAccountRequestPayload,
  validatePasswordResetRequestPayload,
  validatePasswordCompletionPayload,
  validateStudentLinkMatches,
  validateRequestId,
} = require("./accessRequest.validation");
const { createOneTimeToken, hashOneTimeToken } = require("./accessRequest.tokens");
const {
  sendAccessRequestNotification,
  sendAccountSetupEmail,
  sendPasswordResetEmail,
} = require("../../utils/email.service");

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function frontendBaseUrl() {
  const configuredUrl = process.env.FRONTEND_URL;
  const baseUrl = configuredUrl && configuredUrl !== "*"
    ? configuredUrl
    : "https://student-management-system-eight-rust.vercel.app";
  return baseUrl.replace(/\/+$/, "");
}

async function notifyAdmins({ requestType, name, email, role }) {
  const recipients = await accessRequestRepository.findAdminEmails();
  if (recipients.length === 0) {
    console.warn("[AccessRequests] No active admin email is available for request notification.");
    return;
  }

  const result = await sendAccessRequestNotification({
    recipients,
    requestType,
    name,
    email,
    role,
    adminUrl: `${frontendBaseUrl()}/account-requests`,
  });
  if (!result.sent) {
    console.warn("[AccessRequests] Request is saved, but admin notification email was not delivered.");
  }
}

async function submitAccountRequest(body) {
  const { name, email, role, phone } = validateAccountRequestPayload(body);
  const existingUser = await accessRequestRepository.findUserByEmail(email);

  if (!existingUser) {
    const created = await accessRequestRepository.createRequest({
      id: crypto.randomUUID(),
      requestType: "account",
      name,
      email,
      role,
      phone,
    });
    if (created) {
      await notifyAdmins({ requestType: "account", name, email, role });
    }
  }

  return {
    message: "Your request has been recorded. If approved, you will receive an email with a secure account setup link.",
  };
}

async function submitPasswordResetRequest(body) {
  const { email } = validatePasswordResetRequestPayload(body);
  const user = await accessRequestRepository.findUserByEmail(email);

  if (user?.status === "active") {
    const created = await accessRequestRepository.createRequest({
      id: crypto.randomUUID(),
      requestType: "password_reset",
      name: user.name,
      email: user.email,
      role: user.role,
    });
    if (created) {
      await notifyAdmins({
        requestType: "password_reset",
        name: user.name,
        email: user.email,
        role: user.role,
      });
    }
  }

  return {
    message: "If an active account matches that email, the request has been recorded for administrator review.",
  };
}

async function getRequests() {
  return accessRequestRepository.listRequests();
}

async function rejectRequest(requestId, requester) {
  const id = validateRequestId(requestId);
  const request = await accessRequestRepository.findRequestById(id);
  if (!request) {
    throw createError("Request not found.", 404);
  }
  if (request.status !== "pending") {
    throw createError("Only pending requests can be rejected.", 409);
  }

  const rejected = await accessRequestRepository.rejectRequest({
    id,
    adminId: requester.userId,
  });
  if (!rejected) {
    throw createError("The request changed before it could be rejected. Refresh and try again.", 409);
  }
  return { message: "Request rejected." };
}

async function issueAccountSetupLink(requestId, requester) {
  const id = validateRequestId(requestId);
  const request = await accessRequestRepository.findRequestById(id);
  if (!request) {
    throw createError("Request not found.", 404);
  }
  if (request.request_type !== "account" || !["pending", "approved"].includes(request.status)) {
    throw createError("This account request is not available for approval.", 409);
  }
  if (await accessRequestRepository.findUserByEmail(request.email)) {
    throw createError("An account already exists for this email address.", 409);
  }

  const token = createOneTimeToken();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const saved = await accessRequestRepository.saveRequestToken({
    id,
    tokenHash: hashOneTimeToken(token),
    expiresAt,
    adminId: requester.userId,
  });
  if (!saved) {
    throw createError("The request changed before it could be approved. Refresh and try again.", 409);
  }

  const result = await sendAccountSetupEmail({
    to: request.email,
    name: request.name,
    role: request.role,
    setupUrl: `${frontendBaseUrl()}/account/setup#token=${encodeURIComponent(token)}`,
  });
  if (!result.sent) {
    throw createError(
      "The request is approved, but the setup email could not be sent. Configure SMTP_USER and SMTP_PASS, then resend the link.",
      503
    );
  }

  return { message: "Account approved. A setup link has been emailed to the requester.", expiresAt };
}

async function issuePasswordResetLink(requestId, requester) {
  const id = validateRequestId(requestId);
  const request = await accessRequestRepository.findRequestById(id);
  if (!request) {
    throw createError("Request not found.", 404);
  }
  if (request.request_type !== "password_reset" || !["pending", "approved"].includes(request.status)) {
    throw createError("This password reset request is not available.", 409);
  }

  const user = await accessRequestRepository.findUserByEmail(request.email);
  if (!user || user.status !== "active") {
    throw createError("The active account for this request could not be found.", 409);
  }

  const token = createOneTimeToken();
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
  const saved = await accessRequestRepository.saveRequestToken({
    id,
    tokenHash: hashOneTimeToken(token),
    expiresAt,
    adminId: requester.userId,
  });
  if (!saved) {
    throw createError("The request changed before the link could be issued. Refresh and try again.", 409);
  }

  const result = await sendPasswordResetEmail({
    to: user.email,
    name: user.name,
    resetUrl: `${frontendBaseUrl()}/account/reset#token=${encodeURIComponent(token)}`,
  });
  if (!result.sent) {
    throw createError(
      "The request is approved, but the reset email could not be sent. Configure SMTP_USER and SMTP_PASS, then resend the link.",
      503
    );
  }

  return { message: "A one-time reset link has been emailed to the account address.", expiresAt };
}

async function completePasswordAction(requestType, body) {
  const { token, password } = validatePasswordCompletionPayload(body);
  const tokenHash = hashOneTimeToken(token);
  const passwordHash = await bcrypt.hash(password, 10);
  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();
    const request = await accessRequestRepository.findUsableRequestByToken(
      requestType,
      tokenHash,
      connection,
      true
    );
    if (!request) {
      throw createError("The password link is invalid or expired.", 400);
    }

    if (requestType === "account") {
      if (await accessRequestRepository.findUserByEmail(request.email, connection, true)) {
        throw createError("An account already exists for this email address.", 409);
      }
      if (request.role === "parent" && !request.phone) {
        throw createError("This parent request is missing a phone number. Ask the requester to submit a new request.", 400);
      }
      const studentRecord = request.role === "student"
        ? validateStudentLinkMatches(
          await accessRequestRepository.findStudentRecordsByEmail(request.email, connection)
        )
        : null;
      const userId = crypto.randomUUID();

      await accessRequestRepository.createUserFromAccountRequest(connection, {
        id: userId,
        name: request.name,
        email: request.email,
        role: request.role,
        phone: request.phone,
        passwordHash,
      });
      if (studentRecord && !await accessRequestRepository.linkStudentToUser(connection, studentRecord.id, userId)) {
        throw createError("The student record changed before it could be linked. Request a new setup link.", 409);
      }
    } else {
      const user = await accessRequestRepository.findUserByEmail(request.email, connection, true);
      if (!user || user.status !== "active") {
        throw createError("This account is not available for password reset.", 403);
      }
      const updated = await accessRequestRepository.updateUserPassword(connection, user.id, passwordHash);
      if (!updated) {
        throw createError("The password could not be updated. Please request a new reset link.", 409);
      }
    }

    await accessRequestRepository.completeRequest(connection, request.id);
    await connection.commit();
    return { message: requestType === "account" ? "Account setup is complete." : "Password reset is complete." };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function completeAccountSetup(body) {
  return completePasswordAction("account", body);
}

async function completePasswordReset(body) {
  return completePasswordAction("password_reset", body);
}

module.exports = {
  submitAccountRequest,
  submitPasswordResetRequest,
  getRequests,
  rejectRequest,
  issueAccountSetupLink,
  issuePasswordResetLink,
  completeAccountSetup,
  completePasswordReset,
};
