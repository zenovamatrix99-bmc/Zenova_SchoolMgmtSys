"use strict";

const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const authRepository = require("./auth.repository");
const {
  validateLoginPayload,
  validateChangePasswordPayload,
  validateVerifyOtpPayload,
  validateResendOtpPayload,
} = require("./auth.validation");
const { generateToken, verifyToken } = require("../../utils/jwt");
const { sendOtpEmail } = require("../../utils/email.service");
const otpCache = require("../../utils/otp-cache");

const DEMO_ADMIN_EMAIL = (process.env.DEMO_ADMIN_EMAIL || "demo@edumanage.com").toLowerCase();

/**
 * auth.service.js
 *
 * Business logic layer for Authentication module.
 * Independent of Express req/res.
 */

// Helper to generate a cryptographically strong 6-digit numeric OTP
function generateSecureOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

async function login(payload) {
  // 1. Validate payload structure and types
  const { email, password, selectedRole } = validateLoginPayload(payload);

  // 2. Lookup user by email
  const user = await authRepository.findUserForAuth(email);
  if (!user) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  // 3. Compare password with stored bcrypt hash
  let isPasswordValid = false;
  try {
    isPasswordValid = await bcrypt.compare(password, user.password_hash);
  } catch {
    isPasswordValid = false;
  }

  if (!isPasswordValid) {
    const error = new Error("Invalid email or password");
    error.statusCode = 401;
    throw error;
  }

  // 4. Verify account status
  if (user.status === "inactive") {
    const error = new Error("User account is inactive");
    error.statusCode = 403;
    throw error;
  }

  if (user.status === "suspended") {
    const error = new Error("User account is suspended");
    error.statusCode = 403;
    throw error;
  }

  if (user.status !== "active") {
    const error = new Error("User account is not active");
    error.statusCode = 403;
    throw error;
  }

  // 5. ROLE VALIDATION & PORTAL ACCESS CHECK
  if (selectedRole) {
    const normalizedSelected = selectedRole.toLowerCase();
    const roleMap = {
      admin: "admin",
      teacher: "teacher",
      faculty: "teacher",
      student: "student",
      parent: "parent",
      librarian: "librarian",
    };
    const expectedDbRole = roleMap[normalizedSelected] || normalizedSelected;

    if (user.role !== expectedDbRole) {
      const portalNames = {
        admin: "Admin",
        teacher: "Faculty",
        faculty: "Faculty",
        student: "Student",
        parent: "Parent",
        librarian: "Librarian",
      };
      const requestedPortal = portalNames[normalizedSelected] || selectedRole;
      const error = new Error(`Access denied: You do not have permission to access the ${requestedPortal} Portal.`);
      error.statusCode = 403;
      throw error;
    }
  }

  // 6. ADMIN 2FA OTP REQUIREMENT (COMMENTED OUT TEMPORARILY AS REQUESTED — DIRECT LOGIN ENABLED)
  /*
  const userRole = (user.role || "").toLowerCase();
  if (userRole === "admin") {
    const otp = generateSecureOtp();
    const otpHash = await bcrypt.hash(otp, 10);
    const otpId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes validity

    await authRepository.storeAdminOtp({
      id: otpId,
      userId: user.id,
      email: user.email,
      otpHash,
      expiresAt,
    });

    // Send the OTP via email service (safely race with a 3500ms timeout so serverless function never hangs)
    let emailStatus = { sent: false, configured: false };
    try {
      const emailPromise = sendOtpEmail({
        to: user.email,
        name: user.name,
        otp,
      });
      const timeoutPromise = new Promise((resolve) =>
        setTimeout(
          () =>
            resolve({
              sent: false,
              configured: true,
              reason: "Email dispatch timeout (proceeding with 2FA session)",
              method: "timeout",
            }),
          3500
        )
      );
      emailStatus = await Promise.race([emailPromise, timeoutPromise]);
    } catch (emailErr) {
      console.warn("[AuthService] OTP email dispatch warning:", emailErr.message);
    }

    // In development mode, cache demo OTP for developer inspection
    if (process.env.NODE_ENV !== "production" && user.email.toLowerCase() === DEMO_ADMIN_EMAIL) {
      otpCache.set(user.id, otp);
    }

    // Issue a short-lived temp token (valid for 5 mins) exclusively for verifying OTP
    const tempToken = generateToken({
      userId: user.id,
      role: "admin_pending_2fa",
      email: user.email,
      type: "admin_otp_session",
    });

    // Mask the email for user privacy display
    const maskedEmail = user.email ? user.email.replace(/(?<=.{3}).(?=.*@)/g, "*") : "registered email";
    const isDemoAdmin = user.email.toLowerCase() === DEMO_ADMIN_EMAIL;

    const message = emailStatus.sent
      ? `A 6-digit verification code has been dispatched to ${maskedEmail}.`
      : `Verification code generated. (Notice: Live email delivery requires SMTP_USER & SMTP_PASS in Vercel)`;

    return {
      requiresOtp: true,
      tempToken,
      email: maskedEmail,
      emailSent: emailStatus.sent,
      smtpConfigured: emailStatus.configured,
      deliveryReason: emailStatus.reason || undefined,
      message,
      demoOtp: isDemoAdmin ? otp : undefined,
    };
  }
  */

  // Direct login for all roles including Admin (OTP disabled as requested)
  const token = generateToken({
    userId: user.id,
    role: user.role,
    mustChangePassword: Boolean(user.must_change_password),
  });

  return {
    requiresOtp: false,
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      status: user.status,
      mustChangePassword: Boolean(user.must_change_password),
    },
  };
}

async function changePassword(payload, requester) {
  if (!requester.mustChangePassword) {
    const error = new Error("A password change is not required for this account.");
    error.statusCode = 400;
    throw error;
  }

  const { currentPassword, newPassword } = validateChangePasswordPayload(payload);
  const user = await authRepository.findUserById(requester.userId);
  if (!user || user.status !== "active") {
    const error = new Error("User account is not accessible.");
    error.statusCode = 403;
    throw error;
  }

  const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password_hash);
  if (!isCurrentPasswordValid) {
    const error = new Error("Current password is incorrect.");
    error.statusCode = 401;
    throw error;
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  const updated = await authRepository.updateUserPassword(user.id, passwordHash);
  if (!updated) {
    const error = new Error("Password could not be updated. Please try again.");
    error.statusCode = 500;
    throw error;
  }

  const token = generateToken({
    userId: user.id,
    role: user.role,
    mustChangePassword: false,
  });

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      status: user.status,
      mustChangePassword: false,
    },
  };
}

async function verifyAdminOtp(payload) {
  const { tempToken, otp } = validateVerifyOtpPayload(payload);

  // 1. Verify and decode temp token
  let decoded;
  try {
    decoded = verifyToken(tempToken);
  } catch (err) {
    const error = new Error("Session expired or invalid. Please sign in again.");
    error.statusCode = 401;
    throw error;
  }

  if (decoded.role !== "admin_pending_2fa" || decoded.type !== "admin_otp_session") {
    const error = new Error("Invalid authentication session.");
    error.statusCode = 400;
    throw error;
  }

  // 2. Fetch active OTP record for user
  const otpRecord = await authRepository.findAdminOtpByUserId(decoded.userId);
  if (!otpRecord) {
    const error = new Error("No active OTP request found. Please request a new code.");
    error.statusCode = 400;
    throw error;
  }

  // 3. Check expiration (5 minutes)
  const now = new Date();
  const expiryDate = new Date(otpRecord.expires_at);
  if (now > expiryDate) {
    await authRepository.deleteAdminOtp(otpRecord.id);
    const error = new Error("Verification code has expired. Please request a new code.");
    error.statusCode = 400;
    throw error;
  }

  // 4. Check maximum attempts limit (max 5)
  if (otpRecord.attempts >= otpRecord.max_attempts) {
    await authRepository.deleteAdminOtp(otpRecord.id);
    const error = new Error("Too many invalid attempts. For security reasons, please login again.");
    error.statusCode = 429;
    throw error;
  }

  // 5. Compare OTP with stored hash
  const isValid = await bcrypt.compare(otp, otpRecord.otp_hash);
  if (!isValid) {
    await authRepository.incrementOtpAttempts(otpRecord.id);
    const remainingAttempts = Math.max(0, otpRecord.max_attempts - (otpRecord.attempts + 1));
    const error = new Error(`Invalid verification code. ${remainingAttempts} attempts remaining.`);
    error.statusCode = 400;
    throw error;
  }

  // 6. OTP is verified! Clean up OTP record and purge cache
  await authRepository.deleteAdminOtp(otpRecord.id);
  otpCache.del(decoded.userId); // purge demo cache entry if present

  // 7. Load fresh user record
  const user = await authRepository.findUserById(decoded.userId);
  if (!user || user.status !== "active") {
    const error = new Error("User account is not accessible.");
    error.statusCode = 403;
    throw error;
  }

  // 8. Generate full Admin JWT
  const token = generateToken({
    userId: user.id,
    role: "admin",
  });

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      phone: user.phone,
      status: user.status,
    },
  };
}

async function resendAdminOtp(payload) {
  const { tempToken } = validateResendOtpPayload(payload);

  let decoded;
  try {
    decoded = verifyToken(tempToken);
  } catch (err) {
    const error = new Error("Session expired. Please sign in again.");
    error.statusCode = 401;
    throw error;
  }

  if (decoded.role !== "admin_pending_2fa" || decoded.type !== "admin_otp_session") {
    const error = new Error("Invalid session token.");
    error.statusCode = 400;
    throw error;
  }

  const user = await authRepository.findUserById(decoded.userId);
  if (!user || user.role !== "admin" || user.status !== "active") {
    const error = new Error("User account is invalid or inactive.");
    error.statusCode = 403;
    throw error;
  }

  // Rate limiting check: check if an OTP was generated less than 30 seconds ago
  const existingOtp = await authRepository.findAdminOtpByUserId(user.id);
  if (existingOtp) {
    const createdAt = new Date(existingOtp.created_at).getTime();
    const elapsedSeconds = (Date.now() - createdAt) / 1000;
    if (elapsedSeconds < 30) {
      const waitTime = Math.ceil(30 - elapsedSeconds);
      const error = new Error(`Please wait ${waitTime} seconds before requesting another code.`);
      error.statusCode = 429;
      throw error;
    }
  }

  // Generate new secure OTP
  const otp = generateSecureOtp();
  const otpHash = await bcrypt.hash(otp, 10);
  const otpId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await authRepository.storeAdminOtp({
    id: otpId,
    userId: user.id,
    email: user.email,
    otpHash,
    expiresAt,
  });

  let emailStatus = { sent: false, configured: false };
  try {
    const emailPromise = sendOtpEmail({
      to: user.email,
      name: user.name,
      otp,
    });
    const timeoutPromise = new Promise((resolve) =>
      setTimeout(
        () =>
          resolve({
            sent: false,
            configured: true,
            reason: "Email dispatch timeout (proceeding with 2FA session)",
            method: "timeout",
          }),
        3500
      )
    );
    emailStatus = await Promise.race([emailPromise, timeoutPromise]);
  } catch (emailErr) {
    console.warn("[AuthService] Resend OTP email dispatch warning:", emailErr.message);
  }

  // Update demo cache on resend in development mode
  if (process.env.NODE_ENV !== "production" && user.email.toLowerCase() === DEMO_ADMIN_EMAIL) {
    otpCache.set(user.id, otp);
  }

  // Issue refreshed temp token
  const newTempToken = generateToken({
    userId: user.id,
    role: "admin_pending_2fa",
    email: user.email,
    type: "admin_otp_session",
  });

  const maskedEmail = user.email ? user.email.replace(/(?<=.{3}).(?=.*@)/g, "*") : "registered email";
  const isDemoAdmin = user.email.toLowerCase() === DEMO_ADMIN_EMAIL;

  const message = emailStatus.sent
    ? `A fresh verification code has been dispatched to ${maskedEmail}.`
    : `A new code has been generated. (Notice: Live email delivery requires SMTP_USER & SMTP_PASS in Vercel)`;

  return {
    success: true,
    tempToken: newTempToken,
    emailSent: emailStatus.sent,
    smtpConfigured: emailStatus.configured,
    deliveryReason: emailStatus.reason || undefined,
    message,
    demoOtp: isDemoAdmin ? otp : undefined,
  };
}

async function getDemoOtp(payload) {
  const { tempToken, peekSecret } = payload || {};

  // Validate peek secret
  const configuredSecret = process.env.DEMO_PEEK_SECRET || "EduManage-Demo-2026";
  if (!peekSecret || peekSecret !== configuredSecret) {
    const error = new Error("Invalid demo peek secret.");
    error.statusCode = 403;
    throw error;
  }

  // Validate temp token
  let decoded;
  try {
    decoded = verifyToken(tempToken);
  } catch {
    const error = new Error("Invalid or expired session. Please initiate demo login again.");
    error.statusCode = 401;
    throw error;
  }

  if (decoded.role !== "admin_pending_2fa" || decoded.type !== "admin_otp_session") {
    const error = new Error("This endpoint is only valid during admin OTP verification.");
    error.statusCode = 400;
    throw error;
  }

  // Only for demo admin
  const user = await authRepository.findUserById(decoded.userId);
  if (!user || user.email.toLowerCase() !== DEMO_ADMIN_EMAIL) {
    const error = new Error("Demo OTP peek is only available for the designated demo account.");
    error.statusCode = 403;
    throw error;
  }

  const otp = otpCache.get(user.id);
  if (!otp) {
    const error = new Error("Demo OTP has expired or was already used. Please initiate login again.");
    error.statusCode = 404;
    throw error;
  }

  return { otp };
}

module.exports = {
  login,
  changePassword,
  verifyAdminOtp,
  resendAdminOtp,
  getDemoOtp,
};
