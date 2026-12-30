"use strict";

const { randomUUID } = require("crypto");
const pool = require("../src/config/db");

const defaultTimings = [
  ["summer", "nursery_primary", "07:30", "13:31"],
  ["summer", "higher", "08:30", "14:30"],
];

async function ensureRuntimeSchema() {
  let connection;

  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();

    try {
      await connection.execute(
        `ALTER TABLE students
         ADD COLUMN IF NOT EXISTS state_id VARCHAR(20),
         ADD COLUMN IF NOT EXISTS city_id VARCHAR(30),
         ADD COLUMN IF NOT EXISTS locality VARCHAR(150),
         ADD COLUMN IF NOT EXISTS locality_id VARCHAR(180)`
      );

      await connection.execute(
        `ALTER TABLE users
         ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE`
      );

      await connection.execute(
        `CREATE TABLE IF NOT EXISTS school_timings (
          id UUID NOT NULL,
          season VARCHAR(20) NOT NULL CHECK (season IN ('summer', 'winter')),
          wing VARCHAR(30) NOT NULL CHECK (wing IN ('nursery_primary', 'higher')),
          start_time TIME NOT NULL,
          end_time TIME NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT pk_school_timings PRIMARY KEY (id),
          CONSTRAINT uq_school_timing_season_wing UNIQUE (season, wing),
          CONSTRAINT chk_school_timing_range CHECK (end_time > start_time)
        )`
      );

      await connection.execute(
        `CREATE TABLE IF NOT EXISTS access_requests (
          id UUID NOT NULL PRIMARY KEY,
          request_type VARCHAR(20) NOT NULL CHECK (request_type IN ('account', 'password_reset')),
          name VARCHAR(150) NOT NULL,
          email VARCHAR(150) NOT NULL,
          role VARCHAR(50) NOT NULL,
          phone VARCHAR(20),
          status VARCHAR(20) NOT NULL DEFAULT 'pending'
            CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
          token_hash VARCHAR(64),
          token_expires_at TIMESTAMPTZ,
          requested_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          processed_at TIMESTAMPTZ,
          processed_by UUID,
          CONSTRAINT chk_access_request_role CHECK (
            (request_type = 'account' AND role IN ('student', 'parent'))
            OR (request_type = 'password_reset' AND role IN ('admin', 'teacher', 'student', 'parent', 'librarian'))
          )
        )`
      );
      await connection.execute(
        `ALTER TABLE access_requests
         ADD COLUMN IF NOT EXISTS phone VARCHAR(20)`
      );
      await connection.execute(
        `CREATE TABLE IF NOT EXISTS homework (
          id UUID NOT NULL PRIMARY KEY,
          teacher_assignment_id UUID NOT NULL REFERENCES teacher_assignments(id) ON DELETE RESTRICT,
          created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
          title VARCHAR(200) NOT NULL,
          instructions TEXT NOT NULL DEFAULT '',
          submission_type VARCHAR(20) NOT NULL DEFAULT 'text'
            CHECK (submission_type IN ('text', 'url')),
          target_mode VARCHAR(30) NOT NULL DEFAULT 'class'
            CHECK (target_mode IN ('class', 'selected_students')),
          publish_at TIMESTAMPTZ,
          due_at TIMESTAMPTZ NOT NULL,
          max_marks NUMERIC(8,2) NOT NULL CHECK (max_marks > 0),
          allow_late BOOLEAN NOT NULL DEFAULT FALSE,
          late_until TIMESTAMPTZ,
          late_penalty_percent NUMERIC(5,2) NOT NULL DEFAULT 0
            CHECK (late_penalty_percent >= 0 AND late_penalty_percent <= 100),
          status VARCHAR(20) NOT NULL DEFAULT 'draft'
            CHECK (status IN ('draft', 'scheduled', 'published', 'archived')),
          archived_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT chk_homework_late_cutoff CHECK (
            late_until IS NULL OR late_until >= due_at
          )
        )`
      );
      await connection.execute(
        `CREATE TABLE IF NOT EXISTS homework_target_students (
          homework_id UUID NOT NULL REFERENCES homework(id) ON DELETE CASCADE,
          student_id UUID NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
          PRIMARY KEY (homework_id, student_id)
        )`
      );
      await connection.execute(
        `CREATE TABLE IF NOT EXISTS homework_recipients (
          homework_id UUID NOT NULL REFERENCES homework(id) ON DELETE RESTRICT,
          student_id UUID NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
          assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (homework_id, student_id)
        )`
      );
      await connection.execute(
        `CREATE TABLE IF NOT EXISTS homework_submissions (
          id UUID NOT NULL PRIMARY KEY,
          homework_id UUID NOT NULL,
          student_id UUID NOT NULL,
          submission_type VARCHAR(20) NOT NULL CHECK (submission_type IN ('text', 'url')),
          response TEXT NOT NULL,
          status VARCHAR(30) NOT NULL DEFAULT 'submitted'
            CHECK (status IN ('submitted', 'graded', 'revision_requested')),
          submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          was_late BOOLEAN NOT NULL DEFAULT FALSE,
          raw_marks_awarded NUMERIC(8,2),
          marks_awarded NUMERIC(8,2),
          feedback TEXT,
          evaluated_by UUID REFERENCES users(id) ON DELETE RESTRICT,
          evaluated_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT fk_homework_submission_recipient
            FOREIGN KEY (homework_id, student_id)
            REFERENCES homework_recipients(homework_id, student_id) ON DELETE RESTRICT,
          CONSTRAINT uq_homework_submission_student UNIQUE (homework_id, student_id),
          CONSTRAINT chk_homework_submission_marks CHECK (
            (raw_marks_awarded IS NULL AND marks_awarded IS NULL)
            OR (raw_marks_awarded >= 0 AND marks_awarded >= 0)
          )
        )`
      );
      await connection.execute(
        `CREATE TABLE IF NOT EXISTS homework_attachments (
          id UUID NOT NULL PRIMARY KEY,
          homework_id UUID NOT NULL REFERENCES homework(id) ON DELETE RESTRICT,
          file_name VARCHAR(255) NOT NULL,
          mime_type VARCHAR(150) NOT NULL,
          size_bytes INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 10485760),
          file_data BYTEA NOT NULL,
          uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      );
      await connection.execute(
        `CREATE TABLE IF NOT EXISTS homework_notification_events (
          id UUID NOT NULL PRIMARY KEY,
          homework_id UUID NOT NULL REFERENCES homework(id) ON DELETE RESTRICT,
          student_id UUID NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
          event_type VARCHAR(20) NOT NULL
            CHECK (event_type IN ('published', 'updated', 'archived', 'reminder')),
          delivery_status VARCHAR(20) NOT NULL
            CHECK (delivery_status IN ('sent', 'failed', 'skipped')),
          error_summary VARCHAR(500),
          sent_at TIMESTAMPTZ,
          created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
        )`
      );
      await connection.execute(
        `CREATE INDEX IF NOT EXISTS idx_homework_assignment_status_due
         ON homework (teacher_assignment_id, status, due_at)`
      );
      await connection.execute(
        `CREATE INDEX IF NOT EXISTS idx_homework_publish_queue
         ON homework (publish_at) WHERE status = 'scheduled'`
      );
      await connection.execute(
        `CREATE INDEX IF NOT EXISTS idx_homework_recipients_student
         ON homework_recipients (student_id, homework_id)`
      );
      await connection.execute(
        `CREATE INDEX IF NOT EXISTS idx_homework_submissions_status
         ON homework_submissions (homework_id, status)`
      );
      await connection.execute(
        `CREATE INDEX IF NOT EXISTS idx_homework_notifications_delivery
         ON homework_notification_events (homework_id, event_type, created_at DESC)`
      );

      await connection.execute(
        `CREATE UNIQUE INDEX IF NOT EXISTS uq_access_requests_pending_email
         ON access_requests (request_type, LOWER(email))
         WHERE status = 'pending'`
      );
      await connection.execute(
        `CREATE INDEX IF NOT EXISTS idx_access_requests_status_requested_at
         ON access_requests (status, requested_at DESC)`
      );

      let seededCount = 0;
      for (const [season, wing, startTime, endTime] of defaultTimings) {
        const [result] = await connection.execute(
          `INSERT INTO school_timings (id, season, wing, start_time, end_time)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (season, wing) DO NOTHING`,
          [randomUUID(), season, wing, startTime, endTime]
        );
        seededCount += result.affectedRows;
      }

      const [duplicateLinks] = await connection.execute(
        `SELECT COUNT(*) AS duplicate_students
         FROM (
           SELECT student_id
           FROM student_parents
           GROUP BY student_id
           HAVING COUNT(*) > 1
         ) duplicates`
      );
      const hasDuplicateParentLinks = Number(duplicateLinks[0].duplicate_students) > 0;
      if (!hasDuplicateParentLinks) {
        await connection.execute(
          `CREATE UNIQUE INDEX IF NOT EXISTS uq_student_parents_single_parent
           ON student_parents (student_id)`
        );
      }

      await connection.commit();
      console.log(
        `Runtime schema is ready. Added ${seededCount} missing school timing default(s).`
      );
      if (hasDuplicateParentLinks) {
        console.warn(
          "Existing student-parent links include students with multiple parents; existing links were preserved."
        );
      }
    } catch (error) {
      await connection.rollback();
      throw error;
    }
  } finally {
    if (connection) {
      connection.release();
    }
    await pool.end();
  }
}

ensureRuntimeSchema().catch((error) => {
  console.error("Runtime schema migration failed:", error.message);
  process.exitCode = 1;
});
