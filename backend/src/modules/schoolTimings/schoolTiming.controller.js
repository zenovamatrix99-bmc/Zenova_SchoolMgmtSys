"use strict";

const service = require("./schoolTiming.service");

async function getAll(req, res, next) {
  try {
    const timings = await service.getAll();
    return res.status(200).json({
      success: true,
      message: "School timings retrieved successfully.",
      data: timings,
    });
  } catch (error) {
    return next(error);
  }
}

async function upsert(req, res, next) {
  try {
    const timing = await service.upsert(req.params, req.body);
    return res.status(200).json({
      success: true,
      message: "School timing saved successfully.",
      data: timing,
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getAll, upsert };
