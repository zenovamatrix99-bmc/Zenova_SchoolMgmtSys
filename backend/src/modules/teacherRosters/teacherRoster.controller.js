"use strict";

const service = require("./teacherRoster.service");

async function getClassTeachers(req, res, next) {
  try {
    const classTeachers = await service.getClassTeachers(req.query);
    res.status(200).json({
      success: true,
      message: "Class teacher assignments retrieved successfully.",
      data: { classTeachers },
    });
  } catch (err) {
    next(err);
  }
}

async function saveClassTeacher(req, res, next) {
  try {
    const result = await service.saveClassTeacher(req.body, req.user, req.ip);
    res.status(200).json({
      success: true,
      message: result.changed ? "Class teacher assignment saved." : "This teacher is already assigned to the selected section.",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function getFixedSlots(req, res, next) {
  try {
    const slots = await service.getFixedSlots(req.query);
    res.status(200).json({
      success: true,
      message: "Fixed teacher roster retrieved successfully.",
      data: { slots },
    });
  } catch (err) {
    next(err);
  }
}

async function createFixedSlot(req, res, next) {
  try {
    const slot = await service.createFixedSlot(req.body, req.user, req.ip);
    res.status(201).json({
      success: true,
      message: "Fixed weekly roster slot created.",
      data: slot,
    });
  } catch (err) {
    next(err);
  }
}

async function deleteFixedSlot(req, res, next) {
  try {
    const result = await service.deleteFixedSlot(req.params.id, req.user, req.ip);
    res.status(200).json({
      success: true,
      message: result.message,
      data: null,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getClassTeachers,
  saveClassTeacher,
  getFixedSlots,
  createFixedSlot,
  deleteFixedSlot,
};
