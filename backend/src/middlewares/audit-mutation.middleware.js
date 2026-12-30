"use strict";

const auditRepository = require("../modules/audit/audit.repository");
const { runWithAuditContext } = require("../modules/audit/audit.context");

const MUTATION_ACTIONS = Object.freeze({
  POST: "CREATE",
  PUT: "UPDATE",
  PATCH: "UPDATE",
  DELETE: "DELETE",
});

const ENTITY_TYPES = Object.freeze({
  "academic-years": "academic_year",
  "class-subject-mappings": "class_subject_mapping",
  "teacher-assignments": "teacher_assignment",
  "teacher-rosters": "teacher_roster",
  "correction-requests": "correction_request",
  "access-requests": "access_request",
  "school-timings": "school_timing",
  students: "student",
  teachers: "teacher",
  parents: "parent",
  users: "user",
  classes: "class",
  sections: "section",
  subjects: "subject",
  enrollments: "enrollment",
  departments: "department",
  courses: "course",
  announcements: "announcement",
  attendance: "attendance",
  examinations: "examination",
  "exam-subjects": "exam_subject",
  results: "result",
  fees: "fee",
  deadlines: "deadline",
  substitutes: "substitute",
  homework: "homework",
});

function getAuditDetails(req) {
  const methodAction = MUTATION_ACTIONS[req.method];
  if (!methodAction || !req.originalUrl.startsWith("/api/")) {
    return null;
  }

  const path = req.originalUrl.split("?")[0];
  const segments = path.replace(/^\/api\/v\d+\//, "").split("/").filter(Boolean);
  const resource = segments[0];
  if (!resource) {
    return null;
  }

  const entityType = ENTITY_TYPES[resource] || resource.slice(0, 50);
  const id = segments.find((segment) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(segment)
  );

  return {
    entity_type: entityType,
    entity_id: id || null,
    action: `${methodAction}_${entityType}`.toUpperCase().slice(0, 50),
    reason: `${req.method} ${path}`,
    ip_address: req.ip && req.ip.length <= 45 ? req.ip : null,
  };
}

function createAuditMutationMiddleware({
  repository = auditRepository,
  logger = console,
} = {}) {
  return function auditMutation(req, res, next) {
    const details = getAuditDetails(req);
    if (!details) {
      return next();
    }

    const context = { auditLogged: false };
    res.once("finish", async () => {
      if (res.statusCode >= 400 || context.auditLogged || !req.user?.userId) {
        return;
      }

      try {
        await repository.createAuditLog({
          ...details,
          user_id: req.user.userId,
          user_role: req.user.role,
        });
      } catch (error) {
        logger.error(`[Audit] Failed to record ${details.action}: ${error.message}`);
      }
    });

    return runWithAuditContext(context, next);
  };
}

module.exports = {
  createAuditMutationMiddleware,
  getAuditDetails,
};
