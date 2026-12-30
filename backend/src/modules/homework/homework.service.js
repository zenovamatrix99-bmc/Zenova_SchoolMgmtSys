"use strict";

const crypto = require("crypto");
const pool = require("../../config/db");
const repository = require("./homework.repository");
const {
  validateId,
  validateHomeworkPayload,
  validateSubmissionPayload,
  validateEvaluationPayload,
  validateListFilters,
  validateAttachment,
  createError,
} = require("./homework.validation");
const { sendHomeworkNotification } = require("../../utils/email.service");

const FRONTEND_URL = (process.env.FRONTEND_URL || "https://student-management-system-eight-rust.vercel.app")
  .split(",")[0]
  .replace(/\/+$/, "");

function assertManager(requester) {
  if (!requester?.userId || !["admin", "teacher"].includes(requester.role)) {
    throw createError("Only administrators and teachers can manage homework.", requester?.userId ? 403 : 401);
  }
}

function assertTeacherOrAdmin(requester) {
  assertManager(requester);
}

function validateTargetRoster(studentIds, roster) {
  if (studentIds.length === 0) return;
  const rosterIds = new Set(roster.map((student) => student.id));
  if (studentIds.some((id) => !rosterIds.has(id))) {
    throw createError("Every selected student must be active and enrolled in the assigned class, section, and academic year.");
  }
}

async function getVisibleHomework(id, requester, connection = pool, forUpdate = false) {
  if (requester.role === "student") {
    const studentId = await repository.findStudentIdByUserId(requester.userId, connection);
    if (!studentId) throw createError("Student profile not found.", 404);
    const homework = await repository.findStudentHomework(studentId, id, connection, forUpdate);
    if (!homework) throw createError("Homework not found.", 404);
    return homework;
  }
  assertManager(requester);
  const homework = await repository.findHomeworkById(id, requester, connection, forUpdate);
  if (!homework) throw createError("Homework not found.", 404);
  return homework;
}

async function recordAndSendNotifications(homeworkId, eventType) {
  const [homework, recipients] = await Promise.all([
    repository.findHomeworkById(homeworkId, { role: "admin" }),
    repository.findNotificationRecipients(homeworkId),
  ]);
  if (!homework) throw createError("Homework was saved but could not be loaded for notification.", 500);

  const summary = { attempted: 0, sent: 0, failed: 0, skipped: 0 };
  const items = recipients.map((recipient) => ({ recipient, event: null }));

  for (let offset = 0; offset < items.length; offset += 10) {
    const batch = items.slice(offset, offset + 10);
    await Promise.all(batch.map(async ({ recipient }) => {
      let deliveryStatus = "skipped";
      let errorSummary = null;
      let sentAt = null;
      if (!recipient.email) {
        errorSummary = "No email address is associated with this student.";
      } else {
        summary.attempted += 1;
        try {
          const result = await sendHomeworkNotification({
            to: recipient.email,
            studentName: `${recipient.first_name} ${recipient.last_name}`.trim(),
            eventType,
            title: homework.title,
            dueAt: homework.due_at,
            homeworkUrl: `${FRONTEND_URL}/homework`,
          });
          deliveryStatus = result.sent ? "sent" : "failed";
          errorSummary = result.sent ? null : result.reason || "Email delivery failed.";
          sentAt = result.sent ? new Date() : null;
        } catch (error) {
          deliveryStatus = "failed";
          errorSummary = error.message;
        }
      }

      summary[deliveryStatus] += 1;
      await repository.recordNotification(pool, {
        id: crypto.randomUUID(),
        homework_id: homeworkId,
        student_id: recipient.student_id,
        event_type: eventType,
        delivery_status: deliveryStatus,
        error_summary: errorSummary ? errorSummary.slice(0, 500) : null,
        sent_at: sentAt,
      });
    }));
  }
  return summary;
}

function publicationStatus(publishAt) {
  if (!publishAt) return "draft";
  return Date.parse(publishAt) > Date.now() ? "scheduled" : "published";
}

async function createHomework(body, requester) {
  assertManager(requester);
  const data = validateHomeworkPayload(body);
  const connection = await pool.getConnection();
  let created;
  try {
    await connection.beginTransaction();
    const assignment = await repository.findAssignment(data.teacher_assignment_id, requester, connection, true);
    if (!assignment) throw createError("Teacher assignment not found.", 404);
    const roster = await repository.findRosterStudents(data.teacher_assignment_id, requester, connection, true);
    validateTargetRoster(data.student_ids, roster);

    const status = publicationStatus(data.publish_at);
    const id = crypto.randomUUID();
    await repository.createHomework(connection, {
      ...data,
      id,
      created_by: requester.userId,
      status,
    });
    if (status === "published") {
      await repository.materializeRecipients(connection, {
        id,
        teacher_assignment_id: data.teacher_assignment_id,
        target_mode: data.target_mode,
      });
    }
    created = await repository.findHomeworkById(id, requester, connection);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  const notifications = created.status === "published"
    ? await recordAndSendNotifications(created.id, "published")
    : null;
  return { homework: created, notifications };
}

async function listHomework(query, requester) {
  assertManager(requester);
  const filters = validateListFilters(query);
  const result = await repository.findAll({
    requester,
    page: filters.page,
    limit: filters.limit,
    classId: filters.class_id,
    subjectId: filters.subject_id,
    status: filters.status,
  });
  const totalPages = Math.ceil(result.total / filters.limit);
  return {
    homework: result.homework,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total: result.total,
      totalPages,
      hasNextPage: filters.page < totalPages,
      hasPrevPage: filters.page > 1,
    },
  };
}

async function getHomework(idParam, requester) {
  const id = validateId(idParam);
  const homework = await getVisibleHomework(id, requester);
  const attachments = await repository.findAttachments(id);
  if (requester.role === "student") {
    return { homework, attachments };
  }
  const [studentIds, roster] = await Promise.all([
    repository.findStudentTargets(id),
    repository.findRoster(id),
  ]);
  return {
    homework,
    student_ids: studentIds,
    attachments,
    counts: {
      assigned: roster.length,
      pending: roster.filter((item) => item.submission_status === "pending").length,
      submitted: roster.filter((item) => item.submission_status === "submitted").length,
      graded: roster.filter((item) => item.submission_status === "graded").length,
      revision_requested: roster.filter((item) => item.submission_status === "revision_requested").length,
    },
  };
}

async function getAssignmentStudents(assignmentId, requester) {
  assertManager(requester);
  const id = validateId(assignmentId, "teacher assignment ID");
  const assignment = await repository.findAssignment(id, requester);
  if (!assignment) throw createError("Teacher assignment not found.", 404);
  return {
    assignment,
    students: await repository.findRosterStudents(id, requester),
  };
}

async function updateHomework(idParam, body, requester) {
  assertManager(requester);
  const id = validateId(idParam);
  const connection = await pool.getConnection();
  let updated;
  let notificationEvent = null;
  try {
    await connection.beginTransaction();
    const existing = await repository.findHomeworkById(id, requester, connection, true);
    if (!existing) throw createError("Homework not found.", 404);
    if (existing.status === "archived") throw createError("Archived homework cannot be edited.", 409);
    if (body.teacher_assignment_id && body.teacher_assignment_id !== existing.teacher_assignment_id) {
      throw createError("The assigned class, subject, and teacher cannot be changed after creation.", 409);
    }

    const oldStudentIds = await repository.findStudentTargets(id, connection);
    const merged = validateHomeworkPayload({
      ...existing,
      ...body,
      teacher_assignment_id: existing.teacher_assignment_id,
      publish_at: existing.status === "published"
        ? new Date(existing.publish_at || existing.created_at).toISOString()
        : body.publish_at !== undefined
          ? body.publish_at
          : existing.publish_at ? new Date(existing.publish_at).toISOString() : null,
      due_at: body.due_at !== undefined ? body.due_at : new Date(existing.due_at).toISOString(),
      max_marks: body.max_marks !== undefined ? body.max_marks : existing.max_marks,
      allow_late: body.allow_late !== undefined ? body.allow_late : existing.allow_late,
      late_until: body.late_until !== undefined
        ? body.late_until
        : existing.late_until ? new Date(existing.late_until).toISOString() : null,
      late_penalty_percent: body.late_penalty_percent !== undefined
        ? body.late_penalty_percent
        : existing.late_penalty_percent,
      student_ids: body.student_ids !== undefined
        ? body.student_ids
        : body.target_mode === "class"
          ? []
          : oldStudentIds,
    }, { allowPastDue: true });

    if (body.due_at !== undefined && Date.parse(merged.due_at) <= Date.now()) {
      throw createError("A changed due date must be in the future.");
    }

    const submissions = await repository.countSubmissions(id, connection);
    const targetsChanged = merged.target_mode !== existing.target_mode
      || merged.student_ids.length !== oldStudentIds.length
      || merged.student_ids.some((studentId) => !oldStudentIds.includes(studentId));
    if (submissions > 0 && (merged.submission_type !== existing.submission_type || targetsChanged)) {
      throw createError("Submission type and student targets are locked after a student submits.", 409);
    }
    if (submissions > 0 && Number(merged.max_marks) !== Number(existing.max_marks)) {
      throw createError("Maximum marks are locked after a student submits.", 409);
    }
    if (existing.status === "published" && targetsChanged) {
      throw createError("Student targets cannot be changed after homework has been published.", 409);
    }
    if (submissions > 0 && Date.parse(merged.due_at) < Date.parse(existing.due_at)) {
      throw createError("Due dates cannot be shortened after submissions have been received.", 409);
    }

    const assignment = await repository.findAssignment(existing.teacher_assignment_id, requester, connection, true);
    if (!assignment) throw createError("Teacher assignment not found.", 404);
    const roster = await repository.findRosterStudents(existing.teacher_assignment_id, requester, connection, true);
    validateTargetRoster(merged.student_ids, roster);

    const nextStatus = existing.status === "published"
      ? "published"
      : publicationStatus(merged.publish_at);
    const updateValues = { ...merged };
    if (existing.status === "published") delete updateValues.publish_at;
    await repository.updateHomework(connection, id, updateValues);
    if (existing.status !== "published" && nextStatus !== existing.status) {
      await repository.setHomeworkStatus(connection, id, nextStatus);
      if (nextStatus === "published") {
        await repository.materializeRecipients(connection, {
          id,
          teacher_assignment_id: existing.teacher_assignment_id,
          target_mode: merged.target_mode,
        });
      }
    }
    updated = await repository.findHomeworkById(id, requester, connection);
    if (existing.status === "published" && Object.keys(body).length > 0) {
      notificationEvent = "updated";
    } else if (existing.status !== "published" && nextStatus === "published") {
      notificationEvent = "published";
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }

  const notifications = notificationEvent
    ? await recordAndSendNotifications(id, notificationEvent)
    : null;
  return { homework: updated, notifications };
}

async function publishHomework(idParam, requester) {
  assertManager(requester);
  const id = validateId(idParam);
  const connection = await pool.getConnection();
  let changed = false;
  try {
    await connection.beginTransaction();
    const homework = await repository.findHomeworkById(id, requester, connection, true);
    if (!homework) throw createError("Homework not found.", 404);
    if (homework.status === "archived") throw createError("Archived homework cannot be published.", 409);
    if (homework.status === "published") {
      await connection.commit();
      return { homework, notifications: null };
    }
    await repository.setPublishedNow(connection, id);
    await repository.materializeRecipients(connection, homework);
    changed = true;
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  const result = await repository.findHomeworkById(id, requester);
  const notifications = changed ? await recordAndSendNotifications(id, "published") : null;
  return { homework: result, notifications };
}

async function archiveHomework(idParam, requester) {
  assertManager(requester);
  const id = validateId(idParam);
  const connection = await pool.getConnection();
  let wasPublished = false;
  try {
    await connection.beginTransaction();
    const homework = await repository.findHomeworkById(id, requester, connection, true);
    if (!homework) throw createError("Homework not found.", 404);
    if (homework.status === "archived") {
      await connection.commit();
      return { homework, notifications: null };
    }
    wasPublished = homework.status === "published";
    await repository.setHomeworkStatus(connection, id, "archived");
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  const result = await repository.findHomeworkById(id, requester);
  const notifications = wasPublished ? await recordAndSendNotifications(id, "archived") : null;
  return { homework: result, notifications };
}

async function getRoster(idParam, requester) {
  assertManager(requester);
  const id = validateId(idParam);
  const homework = await repository.findHomeworkById(id, requester);
  if (!homework) throw createError("Homework not found.", 404);
  return { homework, students: await repository.findRoster(id) };
}

async function sendReminders(idParam, requester) {
  assertManager(requester);
  const id = validateId(idParam);
  const homework = await repository.findHomeworkById(id, requester);
  if (!homework) throw createError("Homework not found.", 404);
  if (homework.status !== "published") throw createError("Reminders can only be sent for published homework.", 409);

  const pendingIds = new Set(
    (await repository.findRoster(id))
      .filter((student) => student.submission_status === "pending")
      .map((student) => student.student_id)
  );
  const allRecipients = await repository.findNotificationRecipients(id);
  const selectedRecipients = allRecipients.filter((recipient) => pendingIds.has(recipient.student_id));
  const summary = { attempted: 0, sent: 0, failed: 0, skipped: 0 };

  for (let offset = 0; offset < selectedRecipients.length; offset += 10) {
    const batch = selectedRecipients.slice(offset, offset + 10);
    await Promise.all(batch.map(async (recipient) => {
      let deliveryStatus = "skipped";
      let errorSummary = null;
      let sentAt = null;
      if (recipient.email) {
        summary.attempted += 1;
        try {
          const result = await sendHomeworkNotification({
            to: recipient.email,
            studentName: `${recipient.first_name} ${recipient.last_name}`.trim(),
            eventType: "reminder",
            title: homework.title,
            dueAt: homework.due_at,
            homeworkUrl: `${FRONTEND_URL}/homework`,
          });
          deliveryStatus = result.sent ? "sent" : "failed";
          errorSummary = result.sent ? null : result.reason || "Email delivery failed.";
          sentAt = result.sent ? new Date() : null;
        } catch (error) {
          deliveryStatus = "failed";
          errorSummary = error.message;
        }
      } else {
        errorSummary = "No email address is associated with this student.";
      }
      summary[deliveryStatus] += 1;
      await repository.recordNotification(pool, {
        id: crypto.randomUUID(),
        homework_id: id,
        student_id: recipient.student_id,
        event_type: "reminder",
        delivery_status: deliveryStatus,
        error_summary: errorSummary ? errorSummary.slice(0, 500) : null,
        sent_at: sentAt,
      });
    }));
  }
  return summary;
}

async function submitHomework(idParam, body, requester) {
  if (!requester?.userId || requester.role !== "student") {
    throw createError("Only students can submit homework.", requester?.userId ? 403 : 401);
  }
  const homeworkId = validateId(idParam);
  const connection = await pool.getConnection();
  let result;
  try {
    await connection.beginTransaction();
    const studentId = await repository.findStudentIdByUserId(requester.userId, connection);
    if (!studentId) throw createError("Student profile not found.", 404);
    const homework = await repository.findStudentHomework(studentId, homeworkId, connection, true);
    if (!homework) throw createError("Homework not found or not assigned to this student.", 404);
    const response = validateSubmissionPayload(body, homework.submission_type);
    const now = Date.now();
    const dueAt = new Date(homework.due_at).getTime();
    const lateUntil = homework.late_until ? new Date(homework.late_until).getTime() : null;
    const wasLate = now > dueAt;
    if (wasLate && !homework.allow_late) {
      throw createError("The submission deadline has passed and late submissions are disabled.", 409);
    }
    if (wasLate && lateUntil && now > lateUntil) {
      throw createError("The late-submission window has closed.", 409);
    }

    const existing = await repository.findSubmission(homeworkId, studentId, connection, true);
    if (existing && existing.status !== "revision_requested") {
      throw createError("This homework has already been submitted and cannot be changed.", 409);
    }
    const submissionId = await repository.saveSubmission(connection, {
      id: existing?.id || null,
      homework_id: homeworkId,
      student_id: studentId,
      submission_type: homework.submission_type,
      response,
      was_late: wasLate,
    });
    await connection.commit();
    result = { id: submissionId, status: "submitted", was_late: wasLate };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  return result;
}

async function evaluateSubmission(homeworkIdParam, submissionIdParam, body, requester) {
  assertManager(requester);
  const homeworkId = validateId(homeworkIdParam);
  const submissionId = validateId(submissionIdParam, "submission ID");
  const connection = await pool.getConnection();
  let updated;
  try {
    await connection.beginTransaction();
    const homework = await repository.findHomeworkById(homeworkId, requester, connection, true);
    if (!homework) throw createError("Homework not found.", 404);
    const submission = await repository.findSubmissionById(submissionId, connection, true);
    if (!submission || submission.homework_id !== homeworkId) {
      throw createError("Submission not found.", 404);
    }
    if (submission.status !== "submitted") {
      throw createError("Only submitted work can be graded or returned for revision.", 409);
    }
    const evaluation = validateEvaluationPayload(body, homework.max_marks);
    const penalty = submission.was_late ? Number(homework.late_penalty_percent) : 0;
    const marks = evaluation.status === "graded"
      ? Number((evaluation.raw_marks_awarded * (1 - penalty / 100)).toFixed(2))
      : null;
    await repository.evaluateSubmission(connection, {
      id: submissionId,
      status: evaluation.status,
      rawMarks: evaluation.raw_marks_awarded,
      marks,
      feedback: evaluation.feedback,
      evaluatorId: requester.userId,
    });
    updated = await repository.findSubmissionById(submissionId, connection);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  return updated;
}

async function getMyHomework(requester) {
  if (!requester?.userId || requester.role !== "student") {
    throw createError("Only students can view their homework list.", requester?.userId ? 403 : 401);
  }
  const studentId = await repository.findStudentIdByUserId(requester.userId);
  if (!studentId) throw createError("Student profile not found.", 404);
  return repository.getStudentHomework(studentId);
}

async function validateReportQuery(query) {
  const filters = {
    class_id: query.class_id ? validateId(String(query.class_id), "class ID") : null,
    subject_id: query.subject_id ? validateId(String(query.subject_id), "subject ID") : null,
    from: null,
    to: null,
  };
  if (query.from) {
    const timestamp = Date.parse(String(query.from));
    if (!Number.isFinite(timestamp)) throw createError("Report start date must be valid.");
    filters.from = new Date(timestamp).toISOString();
  }
  if (query.to) {
    const timestamp = Date.parse(String(query.to));
    if (!Number.isFinite(timestamp)) throw createError("Report end date must be valid.");
    const endTimestamp = /^\d{4}-\d{2}-\d{2}$/.test(String(query.to))
      ? timestamp + 24 * 60 * 60 * 1000
      : timestamp;
    filters.to = new Date(endTimestamp).toISOString();
  }
  if (filters.from && filters.to && filters.to <= filters.from) {
    throw createError("Report end date must be after its start date.");
  }
  return filters;
}

async function getClassReport(query, requester) {
  assertManager(requester);
  return repository.getClassReport(await validateReportQuery(query), requester);
}

async function getStudentReport(query, requester) {
  assertManager(requester);
  return repository.getStudentReport(await validateReportQuery(query), requester);
}

async function exportReport(query, requester) {
  assertManager(requester);
  const filters = await validateReportQuery(query);
  if (query.type === "students") return { type: "students", rows: await repository.getStudentReport(filters, requester) };
  if (query.type === "classes") return { type: "classes", rows: await repository.getClassReport(filters, requester) };
  throw createError("Report type must be classes or students.");
}

async function addAttachment(homeworkIdParam, filename, mimeType, buffer, requester) {
  assertManager(requester);
  const homeworkId = validateId(homeworkIdParam);
  const file = validateAttachment({ filename, mimeType, buffer });
  const connection = await pool.getConnection();
  let homework;
  try {
    await connection.beginTransaction();
    homework = await repository.findHomeworkById(homeworkId, requester, connection, true);
    if (!homework) throw createError("Homework not found.", 404);
    if (homework.status === "archived") throw createError("Attachments cannot be added to archived homework.", 409);
    if (await repository.countSubmissions(homeworkId, connection) > 0) {
      throw createError("Attachments are locked after a student submits.", 409);
    }
    await repository.addAttachment(connection, {
      ...file,
      homework_id: homeworkId,
      uploaded_by: requester.userId,
    });
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  const notifications = homework.status === "published"
    ? await recordAndSendNotifications(homeworkId, "updated")
    : null;
  return { id: file.id, file_name: file.file_name, mime_type: file.mime_type, size_bytes: file.size_bytes, notifications };
}

async function deleteAttachment(attachmentIdParam, requester) {
  assertManager(requester);
  const attachmentId = validateId(attachmentIdParam, "attachment ID");
  const attachment = await repository.findAttachment(attachmentId);
  if (!attachment) throw createError("Attachment not found.", 404);
  const connection = await pool.getConnection();
  let homework;
  try {
    await connection.beginTransaction();
    homework = await repository.findHomeworkById(attachment.homework_id, requester, connection, true);
    if (!homework) throw createError("Attachment not found.", 404);
    if (await repository.countSubmissions(homework.id, connection) > 0) {
      throw createError("Attachments cannot be removed after a student submits.", 409);
    }
    if (!await repository.findAttachment(attachmentId, connection)) {
      throw createError("Attachment not found.", 404);
    }
    await repository.deleteAttachment(connection, attachmentId);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  if (homework.status === "published") await recordAndSendNotifications(homework.id, "updated");
  return { message: "Attachment removed." };
}

async function downloadAttachment(attachmentIdParam, requester) {
  const attachmentId = validateId(attachmentIdParam, "attachment ID");
  const attachment = await repository.findAttachment(attachmentId);
  if (!attachment) throw createError("Attachment not found.", 404);
  if (requester.role === "student") {
    const studentId = await repository.findStudentIdByUserId(requester.userId);
    if (!studentId || !await repository.findStudentHomework(studentId, attachment.homework_id)) {
      throw createError("Attachment not found.", 404);
    }
  } else {
    const homework = await repository.findHomeworkById(attachment.homework_id, requester);
    if (!homework) throw createError("Attachment not found.", 404);
  }
  return attachment;
}

async function publishDueScheduled() {
  const connection = await pool.getConnection();
  let dueHomework = [];
  try {
    await connection.beginTransaction();
    dueHomework = await repository.findDueScheduled(connection);
    for (const homework of dueHomework) {
      await repository.setHomeworkStatus(connection, homework.id, "published");
      await repository.insertScheduledRecipients(connection, homework);
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  for (const homework of dueHomework) {
    try {
      await recordAndSendNotifications(homework.id, "published");
    } catch (error) {
      console.error(`[HomeworkScheduler] Could not notify recipients for ${homework.id}: ${error.message}`);
    }
  }
  return dueHomework.length;
}

module.exports = {
  createHomework,
  listHomework,
  getHomework,
  getAssignmentStudents,
  updateHomework,
  publishHomework,
  archiveHomework,
  getRoster,
  sendReminders,
  submitHomework,
  evaluateSubmission,
  getMyHomework,
  getClassReport,
  getStudentReport,
  exportReport,
  addAttachment,
  deleteAttachment,
  downloadAttachment,
  publishDueScheduled,
};
