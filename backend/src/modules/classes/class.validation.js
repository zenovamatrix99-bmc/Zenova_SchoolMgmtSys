"use strict";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function validateSections(sections) {
  if (!Array.isArray(sections) || sections.length > 4) {
    const err = new Error("sections must be an array containing up to four sections.");
    err.statusCode = 400;
    throw err;
  }

  const seen = new Set();
  return sections.map((section) => {
    if (!section || typeof section !== "object" || Array.isArray(section)) {
      const err = new Error("Each section must include a section_name and optional alias_name.");
      err.statusCode = 400;
      throw err;
    }
    for (const key of Object.keys(section)) {
      if (!["id", "section_name", "alias_name"].includes(key)) {
        const err = new Error(`Unknown section field: '${key}'`);
        err.statusCode = 400;
        throw err;
      }
    }

    const name = typeof section.section_name === "string" ? section.section_name.trim() : "";
    if (!name || name.length > 20 || seen.has(name.toLowerCase())) {
      const err = new Error("Section names are required, must be unique, and cannot exceed 20 characters.");
      err.statusCode = 400;
      throw err;
    }
    seen.add(name.toLowerCase());

    let id = null;
    if (section.id !== undefined && section.id !== null) {
      if (typeof section.id !== "string" || !UUID_REGEX.test(section.id.trim())) {
        const err = new Error("Section ID must be a valid UUID.");
        err.statusCode = 400;
        throw err;
      }
      id = section.id.trim();
    }

    let aliasName = null;
    if (section.alias_name !== undefined && section.alias_name !== null) {
      if (typeof section.alias_name !== "string" || section.alias_name.trim().length > 50) {
        const err = new Error("Section alias must be a string no longer than 50 characters.");
        err.statusCode = 400;
        throw err;
      }
      aliasName = section.alias_name.trim() || null;
    }

    return { id, section_name: name, alias_name: aliasName };
  });
}

function validateId(id) {
  if (!id || typeof id !== "string" || !UUID_REGEX.test(id.trim())) {
    const err = new Error("Invalid ID format: must be a valid UUID.");
    err.statusCode = 400;
    throw err;
  }
  return id.trim();
}

function validatePagination({ page, limit }) {
  let p = parseInt(page, 10);
  let l = parseInt(limit, 10);
  if (isNaN(p) || p < 1) p = 1;
  if (isNaN(l) || l < 1) l = 20;
  if (l > 100) l = 100;
  return { page: p, limit: l };
}

function validateAgeRange(body, target) {
  const parseAge = (value) => {
    if (value === undefined || value === null || value === "") return null;
    if (typeof value !== "number" && (typeof value !== "string" || !/^\d+$/.test(value.trim()))) return NaN;
    return Number(value);
  };
  const minAge = parseAge(body.min_age);
  const maxAge = parseAge(body.max_age);

  if ((minAge === null) !== (maxAge === null)) {
    const err = new Error("min_age and max_age must either both be provided or both be empty.");
    err.statusCode = 400;
    throw err;
  }
  if (minAge !== null && (!Number.isInteger(minAge) || !Number.isInteger(maxAge) || minAge < 0 || maxAge > 100 || minAge > maxAge)) {
    const err = new Error("Age range must use whole years between 0 and 100, with minimum age no greater than maximum age.");
    err.statusCode = 400;
    throw err;
  }

  target.min_age = minAge;
  target.max_age = maxAge;
}

function validateCreate(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const err = new Error("Request body must be a JSON object.");
    err.statusCode = 400;
    throw err;
  }

  const allowed = ["class_name", "alias", "description", "status", "min_age", "max_age", "sections"];
  for (const k of Object.keys(body)) {
    if (!allowed.includes(k)) {
      const err = new Error(`Unknown field: '${k}'`);
      err.statusCode = 400;
      throw err;
    }
  }

  if (!body.class_name || typeof body.class_name !== "string" || !body.class_name.trim()) {
    const err = new Error("class_name is required and must be a non-empty string.");
    err.statusCode = 400;
    throw err;
  }

  if (body.class_name.trim().length > 50) {
    const err = new Error("class_name cannot exceed 50 characters.");
    err.statusCode = 400;
    throw err;
  }

  let alias = null;
  if (body.alias !== undefined && body.alias !== null) {
    if (typeof body.alias !== "string" || body.alias.trim().length > 255) {
      const err = new Error("alias must be a string no longer than 255 characters.");
      err.statusCode = 400;
      throw err;
    }
    alias = body.alias.trim() || null;
  }

  let description = null;
  if (body.description !== undefined && body.description !== null) {
    if (typeof body.description !== "string") {
      const err = new Error("description must be a string.");
      err.statusCode = 400;
      throw err;
    }
    if (body.description.length > 255) {
      const err = new Error("description cannot exceed 255 characters.");
      err.statusCode = 400;
      throw err;
    }
    description = body.description.trim() || null;
  }

  let status = "active";
  if (body.status !== undefined && body.status !== null) {
    const s = String(body.status).trim().toLowerCase();
    if (!["active", "inactive"].includes(s)) {
      const err = new Error("status must be either 'active' or 'inactive'.");
      err.statusCode = 400;
      throw err;
    }
    status = s;
  }

  const data = {
    class_name: body.class_name.trim(),
    alias,
    description,
    status,
    sections: body.sections === undefined ? [] : validateSections(body.sections),
  };
  validateAgeRange(body, data);
  return data;
}

function validatePatch(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const err = new Error("Request body must be a JSON object.");
    err.statusCode = 400;
    throw err;
  }

  const allowed = ["class_name", "alias", "description", "status", "min_age", "max_age", "sections"];
  const keys = Object.keys(body);
  if (keys.length === 0) {
    const err = new Error("Request body cannot be empty.");
    err.statusCode = 400;
    throw err;
  }

  for (const k of keys) {
    if (!allowed.includes(k)) {
      const err = new Error(`Unknown field: '${k}'`);
      err.statusCode = 400;
      throw err;
    }
  }

  const updates = {};
  if (body.class_name !== undefined) {
    if (typeof body.class_name !== "string" || !body.class_name.trim()) {
      const err = new Error("class_name must be a non-empty string.");
      err.statusCode = 400;
      throw err;
    }
    if (body.class_name.trim().length > 50) {
      const err = new Error("class_name cannot exceed 50 characters.");
      err.statusCode = 400;
      throw err;
    }
    updates.class_name = body.class_name.trim();
  }

  if (body.alias !== undefined) {
    if (body.alias !== null && (typeof body.alias !== "string" || body.alias.trim().length > 255)) {
      const err = new Error("alias must be a string no longer than 255 characters, or null.");
      err.statusCode = 400;
      throw err;
    }
    updates.alias = body.alias ? body.alias.trim() || null : null;
  }

  if (body.description !== undefined) {
    if (body.description !== null && typeof body.description !== "string") {
      const err = new Error("description must be a string or null.");
      err.statusCode = 400;
      throw err;
    }
    if (typeof body.description === "string" && body.description.length > 255) {
      const err = new Error("description cannot exceed 255 characters.");
      err.statusCode = 400;
      throw err;
    }
    updates.description = body.description ? body.description.trim() : null;
  }

  if (body.status !== undefined) {
    if (typeof body.status !== "string" || !["active", "inactive"].includes(body.status.trim().toLowerCase())) {
      const err = new Error("status must be either 'active' or 'inactive'.");
      err.statusCode = 400;
      throw err;
    }
    updates.status = body.status.trim().toLowerCase();
  }

  if (body.min_age !== undefined || body.max_age !== undefined) {
    const ageRange = {
      min_age: body.min_age,
      max_age: body.max_age,
    };
    validateAgeRange(ageRange, updates);
  }

  if (body.sections !== undefined) {
    updates.sections = validateSections(body.sections);
  }

  return updates;
}

module.exports = {
  validateId,
  validatePagination,
  validateCreate,
  validatePatch,
};
