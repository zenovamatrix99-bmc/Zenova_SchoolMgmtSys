"use strict";

const repository = require("./dashboard.repository");

async function getAdminSummary(req, res, next) {
  try {
    const today = req.query.date;
    if (typeof today !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(today)) {
      const error = new Error("date is required in YYYY-MM-DD format.");
      error.statusCode = 400;
      throw error;
    }

    const data = await repository.getAdminSummary(today);
    res.status(200).json({ success: true, message: "Dashboard summary retrieved successfully.", data });
  } catch (error) {
    next(error);
  }
}

module.exports = { getAdminSummary };
