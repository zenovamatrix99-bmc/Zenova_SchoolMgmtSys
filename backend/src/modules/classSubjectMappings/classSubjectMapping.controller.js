"use strict";

const service = require("./classSubjectMapping.service");

async function getAll(req, res, next) {
  try {
    const mappings = await service.getAll();
    res.status(200).json({
      success: true,
      message: "Class-subject mappings retrieved successfully.",
      data: { mappings },
    });
  } catch (err) {
    next(err);
  }
}

async function create(req, res, next) {
  try {
    const mapping = await service.create(req.body, req.user, req.ip);
    res.status(201).json({
      success: true,
      message: "Subject mapped to class successfully.",
      data: mapping,
    });
  } catch (err) {
    next(err);
  }
}

async function setForClass(req, res, next) {
  try {
    const result = await service.setForClass(req.params.classId, req.body, req.user, req.ip);
    res.status(200).json({
      success: true,
      message: result.changed ? "Subject mappings updated and audited successfully." : "Subject mappings are already up to date.",
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

async function remove(req, res, next) {
  try {
    const result = await service.remove(req.params.id, req.user, req.ip);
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
  getAll,
  setForClass,
  create,
  remove,
};
