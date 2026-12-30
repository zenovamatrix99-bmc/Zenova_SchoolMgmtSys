"use strict";

const accessRequestService = require("./accessRequest.service");

async function submitAccountRequest(req, res, next) {
  try {
    const result = await accessRequestService.submitAccountRequest(req.body);
    return res.status(202).json({ success: true, message: result.message, data: null });
  } catch (error) {
    return next(error);
  }
}

async function submitPasswordResetRequest(req, res, next) {
  try {
    const result = await accessRequestService.submitPasswordResetRequest(req.body);
    return res.status(202).json({ success: true, message: result.message, data: null });
  } catch (error) {
    return next(error);
  }
}

async function completeAccountSetup(req, res, next) {
  try {
    const result = await accessRequestService.completeAccountSetup(req.body);
    return res.status(200).json({ success: true, message: result.message, data: null });
  } catch (error) {
    return next(error);
  }
}

async function completePasswordReset(req, res, next) {
  try {
    const result = await accessRequestService.completePasswordReset(req.body);
    return res.status(200).json({ success: true, message: result.message, data: null });
  } catch (error) {
    return next(error);
  }
}

async function getRequests(req, res, next) {
  try {
    const requests = await accessRequestService.getRequests();
    return res.status(200).json({
      success: true,
      message: "Access requests fetched successfully.",
      data: { requests },
    });
  } catch (error) {
    return next(error);
  }
}

async function rejectRequest(req, res, next) {
  try {
    const result = await accessRequestService.rejectRequest(req.params.id, req.user);
    return res.status(200).json({ success: true, message: result.message, data: null });
  } catch (error) {
    return next(error);
  }
}

async function issueAccountSetupLink(req, res, next) {
  try {
    const result = await accessRequestService.issueAccountSetupLink(req.params.id, req.user);
    return res.status(200).json({
      success: true,
      message: result.message,
      data: { expiresAt: result.expiresAt },
    });
  } catch (error) {
    return next(error);
  }
}

async function issuePasswordResetLink(req, res, next) {
  try {
    const result = await accessRequestService.issuePasswordResetLink(req.params.id, req.user);
    return res.status(200).json({
      success: true,
      message: result.message,
      data: { expiresAt: result.expiresAt },
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  submitAccountRequest,
  submitPasswordResetRequest,
  completeAccountSetup,
  completePasswordReset,
  getRequests,
  rejectRequest,
  issueAccountSetupLink,
  issuePasswordResetLink,
};
