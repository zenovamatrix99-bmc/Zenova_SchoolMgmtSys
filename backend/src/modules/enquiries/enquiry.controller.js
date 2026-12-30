"use strict";

const crypto = require("crypto");
const repository = require("./enquiry.repository");
const { validateCreate, validateStatus, STATUSES } = require("./enquiry.validation");

async function getAll(req, res, next) {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const status = req.query.status ? String(req.query.status) : null;
    if (status && !STATUSES.includes(status)) {
      const error = new Error(`status must be one of: ${STATUSES.join(", ")}.`);
      error.statusCode = 400;
      throw error;
    }
    const from_date = req.query.from_date ? String(req.query.from_date) : null;
    const to_date = req.query.to_date ? String(req.query.to_date) : null;
    for (const date of [from_date, to_date]) {
      if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        const error = new Error("from_date and to_date must be in YYYY-MM-DD format.");
        error.statusCode = 400;
        throw error;
      }
    }
    const search = req.query.search ? String(req.query.search).trim() : null;
    const { enquiries, total } = await repository.findAll({ page, limit, status, search, from_date, to_date });
    const totalPages = Math.ceil(total / limit);
    res.status(200).json({
      success: true,
      message: "Admission enquiries retrieved successfully.",
      data: { enquiries, pagination: { total, page, limit, totalPages } },
    });
  } catch (error) {
    next(error);
  }
}

async function create(req, res, next) {
  try {
    const data = await repository.create({ id: crypto.randomUUID(), ...validateCreate(req.body) });
    res.status(201).json({ success: true, message: "Admission enquiry created successfully.", data });
  } catch (error) {
    next(error);
  }
}

async function updateStatus(req, res, next) {
  try {
    const result = await repository.updateStatus(req.params.id, validateStatus(req.body));
    if (!result) {
      const error = new Error("Admission enquiry not found.");
      error.statusCode = 404;
      throw error;
    }
    res.status(200).json({ success: true, message: "Enquiry status updated.", data: result });
  } catch (error) {
    next(error);
  }
}

module.exports = { getAll, create, updateStatus };
