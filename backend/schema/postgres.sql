-- PostgreSQL migration generated from backend/scratch/backup_local_edumanage.sql
-- Schema/DDL only: no table data is included.

BEGIN;

CREATE TABLE IF NOT EXISTS "academic_years" (
  "id" uuid NOT NULL,
  "year_name" varchar(20) NOT NULL,
  "start_date" date NOT NULL,
  "end_date" date NOT NULL,
  "status" varchar(50) NOT NULL DEFAULT 'upcoming' CHECK ("status" IN ('upcoming','active','completed'))
);

CREATE TABLE IF NOT EXISTS "school_timings" (
  "id" uuid NOT NULL,
  "season" varchar(20) NOT NULL CHECK ("season" IN ('summer','winter')),
  "wing" varchar(30) NOT NULL CHECK ("wing" IN ('nursery_primary','higher')),
  "start_time" time NOT NULL,
  "end_time" time NOT NULL,
  "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pk_school_timings" PRIMARY KEY ("id"),
  CONSTRAINT "uq_school_timing_season_wing" UNIQUE ("season", "wing"),
  CONSTRAINT "chk_school_timing_range" CHECK ("end_time" > "start_time")
);

CREATE TABLE IF NOT EXISTS "announcements" (
  "id" uuid NOT NULL,
  "created_by" uuid NOT NULL,
  "title" varchar(200) NOT NULL,
  "message" text NOT NULL,
  "target_type" varchar(50) NOT NULL DEFAULT 'all' CHECK ("target_type" IN ('all','students','teachers','parents','class','section')),
  "class_id" uuid DEFAULT NULL,
  "section_id" uuid DEFAULT NULL,
  "publish_date" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiry_date" timestamptz DEFAULT NULL,
  "status" varchar(50) NOT NULL DEFAULT 'published' CHECK ("status" IN ('draft','published','expired')),
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "attendance" (
  "id" uuid NOT NULL,
  "attendance_session_id" uuid NOT NULL,
  "student_id" uuid NOT NULL,
  "status" varchar(50) NOT NULL CHECK ("status" IN ('present','absent','late','excused')),
  "remarks" varchar(255) DEFAULT NULL,
  "marked_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "attendance_sessions" (
  "id" uuid NOT NULL,
  "teacher_assignment_id" uuid NOT NULL,
  "session_date" date NOT NULL,
  "start_time" time NOT NULL,
  "end_time" time DEFAULT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" uuid NOT NULL,
  "entity_type" varchar(50) NOT NULL,
  "entity_id" uuid DEFAULT NULL,
  "action" varchar(50) NOT NULL,
  "user_id" uuid NOT NULL,
  "user_role" varchar(20) NOT NULL,
  "user_name" varchar(100) DEFAULT NULL,
  "old_values" jsonb DEFAULT NULL,
  "new_values" jsonb DEFAULT NULL,
  "reason" text,
  "ip_address" varchar(45) DEFAULT NULL,
  "created_at" timestamptz DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "classes" (
  "id" uuid NOT NULL,
  "class_name" varchar(50) NOT NULL,
  "section_name" varchar(20) DEFAULT NULL,
  "alias" varchar(255) DEFAULT NULL,
  "description" varchar(255) DEFAULT NULL,
  "min_age" integer DEFAULT NULL,
  "max_age" integer DEFAULT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" varchar(50) NOT NULL DEFAULT 'active' CHECK ("status" IN ('active','inactive'))
);

ALTER TABLE "classes" ADD COLUMN IF NOT EXISTS "section_name" varchar(20) DEFAULT NULL;
ALTER TABLE "classes" ADD COLUMN IF NOT EXISTS "alias" varchar(255) DEFAULT NULL;
ALTER TABLE "classes" ADD COLUMN IF NOT EXISTS "min_age" integer DEFAULT NULL;
ALTER TABLE "classes" ADD COLUMN IF NOT EXISTS "max_age" integer DEFAULT NULL;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'classes_age_range_check' AND conrelid = 'classes'::regclass) THEN
    ALTER TABLE "classes" ADD CONSTRAINT "classes_age_range_check"
      CHECK (
        ("min_age" IS NULL AND "max_age" IS NULL)
        OR (
          "min_age" IS NOT NULL AND "max_age" IS NOT NULL
          AND "min_age" >= 0 AND "max_age" <= 100 AND "min_age" <= "max_age"
        )
      );
  END IF;
  ALTER TABLE "classes" DROP CONSTRAINT IF EXISTS "classes_active_age_range_excl";
END $$;

CREATE TABLE IF NOT EXISTS "correction_requests" (
  "id" uuid NOT NULL,
  "request_type" varchar(50) NOT NULL CHECK ("request_type" IN ('attendance','result')),
  "teacher_id" uuid NOT NULL,
  "class_id" uuid DEFAULT NULL,
  "section_id" uuid DEFAULT NULL,
  "subject_id" uuid DEFAULT NULL,
  "target_id" uuid DEFAULT NULL,
  "target_date" date DEFAULT NULL,
  "proposed_changes" jsonb NOT NULL,
  "current_data" jsonb DEFAULT NULL,
  "reason" text NOT NULL,
  "status" varchar(50) DEFAULT 'pending' CHECK ("status" IN ('pending','approved','rejected')),
  "admin_notes" text,
  "reviewed_by" uuid DEFAULT NULL,
  "reviewed_at" timestamptz DEFAULT NULL,
  "created_at" timestamptz DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamptz DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "courses" (
  "id" uuid NOT NULL,
  "department_id" uuid DEFAULT NULL,
  "course_name" varchar(100) NOT NULL,
  "course_code" varchar(30) NOT NULL,
  "description" text,
  "status" varchar(50) NOT NULL DEFAULT 'active' CHECK ("status" IN ('active','inactive')),
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "departments" (
  "id" uuid NOT NULL,
  "department_name" varchar(100) NOT NULL,
  "department_code" varchar(20) NOT NULL,
  "description" text,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "enrollments" (
  "id" uuid NOT NULL,
  "student_id" uuid NOT NULL,
  "academic_year_id" uuid NOT NULL,
  "class_id" uuid NOT NULL,
  "section_id" uuid NOT NULL,
  "course_id" uuid DEFAULT NULL,
  "enrollment_date" date NOT NULL,
  "status" varchar(50) NOT NULL DEFAULT 'active' CHECK ("status" IN ('active','completed','transferred','withdrawn')),
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "exam_subjects" (
  "id" uuid NOT NULL,
  "exam_id" uuid NOT NULL,
  "subject_id" uuid NOT NULL,
  "total_marks" decimal(6,2) NOT NULL,
  "passing_marks" decimal(6,2) NOT NULL,
  "exam_date" date DEFAULT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "examinations" (
  "id" uuid NOT NULL,
  "academic_year_id" uuid NOT NULL,
  "term_id" uuid NOT NULL,
  "class_id" uuid NOT NULL,
  "exam_name" varchar(100) NOT NULL,
  "start_date" date DEFAULT NULL,
  "end_date" date DEFAULT NULL,
  "status" varchar(50) NOT NULL DEFAULT 'upcoming' CHECK ("status" IN ('upcoming','ongoing','completed','cancelled')),
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "fee_structures" (
  "id" uuid NOT NULL,
  "academic_year_id" uuid NOT NULL,
  "class_id" uuid NOT NULL,
  "fee_type" varchar(100) NOT NULL,
  "frequency" varchar(20) NOT NULL DEFAULT 'monthly',
  "amount" decimal(12,2) NOT NULL,
  "due_date" date DEFAULT NULL,
  "description" varchar(255) DEFAULT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE "fee_structures"
  ADD COLUMN IF NOT EXISTS "frequency" varchar(20) NOT NULL DEFAULT 'monthly';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'chk_fee_frequency'
      AND conrelid = 'fee_structures'::regclass
  ) THEN
    ALTER TABLE "fee_structures"
      ADD CONSTRAINT "chk_fee_frequency"
      CHECK ("frequency" IN ('monthly','quarterly','annual','one_time'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "library_book_copies" (
  "id" uuid NOT NULL,
  "book_id" uuid NOT NULL,
  "accession_number" varchar(50) NOT NULL,
  "barcode" varchar(100) DEFAULT NULL,
  "condition" varchar(50) NOT NULL DEFAULT 'good' CHECK ("condition" IN ('new','good','fair','damaged')),
  "shelf_location" varchar(100) DEFAULT NULL,
  "status" varchar(50) NOT NULL DEFAULT 'available' CHECK ("status" IN ('available','issued','lost','damaged','reserved')),
  "acquired_date" date DEFAULT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "library_books" (
  "id" uuid NOT NULL,
  "isbn" varchar(30) DEFAULT NULL,
  "title" varchar(255) NOT NULL,
  "author" varchar(200) NOT NULL,
  "publisher" varchar(200) DEFAULT NULL,
  "category_id" uuid DEFAULT NULL,
  "language" varchar(50) DEFAULT NULL,
  "edition" varchar(50) DEFAULT NULL,
  "publication_year" integer DEFAULT NULL,
  "total_copies" int NOT NULL DEFAULT '0',
  "available_copies" int NOT NULL DEFAULT '0',
  "shelf_location" varchar(100) DEFAULT NULL,
  "price" decimal(12,2) DEFAULT NULL,
  "status" varchar(50) NOT NULL DEFAULT 'active' CHECK ("status" IN ('active','inactive')),
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "library_categories" (
  "id" uuid NOT NULL,
  "category_name" varchar(100) NOT NULL,
  "description" varchar(255) DEFAULT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "library_fines" (
  "id" uuid NOT NULL,
  "issue_id" uuid NOT NULL,
  "fine_amount" decimal(12,2) NOT NULL DEFAULT '0.00',
  "paid_amount" decimal(12,2) NOT NULL DEFAULT '0.00',
  "reason" varchar(50) NOT NULL CHECK ("reason" IN ('overdue','lost','damaged')),
  "payment_status" varchar(50) NOT NULL DEFAULT 'unpaid' CHECK ("payment_status" IN ('unpaid','partial','paid','waived')),
  "paid_date" date DEFAULT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "library_issues" (
  "id" uuid NOT NULL,
  "book_copy_id" uuid NOT NULL,
  "student_id" uuid NOT NULL,
  "issued_by" uuid NOT NULL,
  "issue_date" date NOT NULL,
  "due_date" date NOT NULL,
  "return_date" date DEFAULT NULL,
  "status" varchar(50) NOT NULL DEFAULT 'issued' CHECK ("status" IN ('issued','returned','overdue','lost')),
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "parents_guardians" (
  "id" uuid NOT NULL,
  "user_id" uuid DEFAULT NULL,
  "full_name" varchar(150) NOT NULL,
  "phone" varchar(20) NOT NULL,
  "email" varchar(150) DEFAULT NULL,
  "whatsapp_phone" varchar(20) DEFAULT NULL,
  "occupation" varchar(100) DEFAULT NULL,
  "address" text,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE "parents_guardians"
  ADD COLUMN IF NOT EXISTS "whatsapp_phone" varchar(20) DEFAULT NULL;

CREATE TABLE IF NOT EXISTS "payments" (
  "id" uuid NOT NULL,
  "student_fee_id" uuid NOT NULL,
  "amount" decimal(12,2) NOT NULL,
  "payment_method" varchar(50) NOT NULL CHECK ("payment_method" IN ('cash','card','bank_transfer','online','cheque')),
  "transaction_id" varchar(100) DEFAULT NULL,
  "payment_date" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "payment_status" varchar(50) NOT NULL DEFAULT 'success' CHECK ("payment_status" IN ('success','pending','failed','refunded')),
  "receipt_number" varchar(100) NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "portal_deadlines" (
  "id" uuid NOT NULL,
  "policy_type" varchar(50) NOT NULL,
  "daily_deadline_time" time DEFAULT '14:00:00',
  "past_days_allowed" int DEFAULT '0',
  "grading_window_days" int DEFAULT '7',
  "timezone" varchar(50) DEFAULT 'Asia/Kolkata',
  "is_strict" boolean DEFAULT '1',
  "created_at" timestamptz DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamptz DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "results" (
  "id" uuid NOT NULL,
  "student_id" uuid NOT NULL,
  "exam_subject_id" uuid NOT NULL,
  "marks_obtained" decimal(6,2) NOT NULL,
  "grade" varchar(5) DEFAULT NULL,
  "result_status" varchar(50) DEFAULT NULL CHECK ("result_status" IN ('pass','fail')),
  "remarks" varchar(255) DEFAULT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "sections" (
  "id" uuid NOT NULL,
  "class_id" uuid NOT NULL,
  "section_name" varchar(20) NOT NULL,
  "alias_name" varchar(50) DEFAULT NULL,
  "capacity" int DEFAULT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "status" varchar(50) NOT NULL DEFAULT 'active' CHECK ("status" IN ('active','inactive'))
);

ALTER TABLE "sections" ADD COLUMN IF NOT EXISTS "alias_name" varchar(50) DEFAULT NULL;

UPDATE "classes" c
SET "section_name" = section.section_name
FROM (
  SELECT DISTINCT ON ("class_id") "class_id", "section_name"
  FROM "sections"
  WHERE "status" = 'active'
  ORDER BY "class_id", "section_name"
) section
WHERE c."id" = section."class_id" AND c."section_name" IS NULL;

UPDATE "classes" c
SET "alias" = aliases.alias
FROM (
  SELECT "class_id", STRING_AGG(DISTINCT "alias_name", ', ' ORDER BY "alias_name") AS alias
  FROM "sections"
  WHERE "status" = 'active' AND "alias_name" IS NOT NULL AND "alias_name" <> ''
  GROUP BY "class_id"
) aliases
WHERE c."id" = aliases."class_id" AND c."alias" IS NULL;

CREATE TABLE IF NOT EXISTS "student_fees" (
  "id" uuid NOT NULL,
  "student_id" uuid NOT NULL,
  "fee_structure_id" uuid NOT NULL,
  "amount_due" decimal(12,2) NOT NULL,
  "amount_paid" decimal(12,2) NOT NULL DEFAULT '0.00',
  "balance" decimal(12,2) NOT NULL DEFAULT '0.00',
  "status" varchar(50) NOT NULL DEFAULT 'unpaid' CHECK ("status" IN ('unpaid','partial','paid','waived')),
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "student_parents" (
  "id" uuid NOT NULL,
  "student_id" uuid NOT NULL,
  "parent_id" uuid NOT NULL,
  "relationship" varchar(50) NOT NULL CHECK ("relationship" IN ('father','mother','guardian','other')),
  "is_primary_contact" boolean NOT NULL DEFAULT '0',
  "is_emergency_contact" boolean NOT NULL DEFAULT '0',
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "students" (
  "id" uuid NOT NULL,
  "user_id" uuid DEFAULT NULL,
  "student_id" varchar(20) NOT NULL,
  "first_name" varchar(100) NOT NULL,
  "last_name" varchar(100) NOT NULL,
  "email" varchar(150) DEFAULT NULL,
  "phone" varchar(20) DEFAULT NULL,
  "date_of_birth" date DEFAULT NULL,
  "gender" varchar(50) DEFAULT NULL CHECK ("gender" IN ('male','female','other')),
  "blood_group" varchar(5) DEFAULT NULL,
  "address" text,
  "city" varchar(100) DEFAULT NULL,
  "state" varchar(100) DEFAULT NULL,
  "state_id" varchar(20) DEFAULT NULL,
  "city_id" varchar(30) DEFAULT NULL,
  "locality" varchar(150) DEFAULT NULL,
  "locality_id" varchar(180) DEFAULT NULL,
  "pincode" varchar(6) DEFAULT NULL,
  "admission_date" date NOT NULL,
  "status" varchar(50) NOT NULL DEFAULT 'active' CHECK ("status" IN ('active','graduated','transferred','withdrawn')),
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE "students"
  ADD COLUMN IF NOT EXISTS "city" varchar(100) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS "state" varchar(100) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS "state_id" varchar(20) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS "city_id" varchar(30) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS "locality" varchar(150) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS "locality_id" varchar(180) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS "pincode" varchar(6) DEFAULT NULL;

CREATE TABLE IF NOT EXISTS "subjects" (
  "id" uuid NOT NULL,
  "subject_name" varchar(100) NOT NULL,
  "subject_code" varchar(30) NOT NULL,
  "description" text,
  "status" varchar(50) NOT NULL DEFAULT 'active' CHECK ("status" IN ('active','inactive')),
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "class_subject_mappings" (
  "id" uuid NOT NULL,
  "class_id" uuid NOT NULL,
  "subject_id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "substitute_assignments" (
  "id" uuid NOT NULL,
  "original_teacher_id" uuid NOT NULL,
  "substitute_teacher_id" uuid NOT NULL,
  "class_id" uuid NOT NULL,
  "section_id" uuid NOT NULL,
  "subject_id" uuid NOT NULL,
  "academic_year_id" uuid DEFAULT NULL,
  "start_date" date NOT NULL,
  "end_date" date NOT NULL,
  "reason" varchar(255) DEFAULT NULL,
  "status" varchar(50) NOT NULL DEFAULT 'assigned' CHECK ("status" IN ('assigned','active','completed','cancelled')),
  "notes" text,
  "created_by" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "teacher_assignments" (
  "id" uuid NOT NULL,
  "teacher_id" uuid NOT NULL,
  "subject_id" uuid NOT NULL,
  "class_id" uuid NOT NULL,
  "section_id" uuid NOT NULL,
  "academic_year_id" uuid NOT NULL,
  "term_id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "teachers" (
  "id" uuid NOT NULL,
  "user_id" uuid DEFAULT NULL,
  "employee_id" varchar(20) NOT NULL,
  "department_id" uuid DEFAULT NULL,
  "first_name" varchar(100) NOT NULL,
  "last_name" varchar(100) NOT NULL,
  "phone" varchar(20) DEFAULT NULL,
  "qualification" varchar(150) DEFAULT NULL,
  "joining_date" date DEFAULT NULL,
  "status" varchar(50) NOT NULL DEFAULT 'active' CHECK ("status" IN ('active','on_leave','inactive')),
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "terms" (
  "id" uuid NOT NULL,
  "academic_year_id" uuid NOT NULL,
  "term_name" varchar(50) NOT NULL,
  "start_date" date NOT NULL,
  "end_date" date NOT NULL,
  "status" varchar(50) NOT NULL DEFAULT 'upcoming' CHECK ("status" IN ('upcoming','active','completed'))
);

CREATE TABLE IF NOT EXISTS "class_teacher_assignments" (
  "id" uuid PRIMARY KEY,
  "teacher_id" uuid NOT NULL,
  "class_id" uuid NOT NULL,
  "section_id" uuid NOT NULL,
  "academic_year_id" uuid NOT NULL,
  "created_by" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_class_teacher_section_year" UNIQUE ("section_id", "academic_year_id")
);

CREATE TABLE IF NOT EXISTS "teacher_roster_slots" (
  "id" uuid PRIMARY KEY,
  "teacher_id" uuid NOT NULL,
  "class_id" uuid NOT NULL,
  "section_id" uuid NOT NULL,
  "subject_id" uuid NOT NULL,
  "academic_year_id" uuid NOT NULL,
  "term_id" uuid NOT NULL,
  "day_of_week" smallint NOT NULL CHECK ("day_of_week" BETWEEN 1 AND 7),
  "period_number" smallint NOT NULL CHECK ("period_number" BETWEEN 1 AND 20),
  "start_time" time NOT NULL,
  "end_time" time NOT NULL,
  "created_by" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "uq_roster_section_slot" UNIQUE ("academic_year_id", "term_id", "section_id", "day_of_week", "period_number"),
  CONSTRAINT "uq_roster_teacher_slot" UNIQUE ("academic_year_id", "term_id", "teacher_id", "day_of_week", "period_number"),
  CONSTRAINT "chk_roster_slot_time" CHECK ("end_time" > "start_time")
);

CREATE TABLE IF NOT EXISTS "users" (
  "id" uuid NOT NULL,
  "name" varchar(150) NOT NULL,
  "email" varchar(150) NOT NULL,
  "password_hash" varchar(255) NOT NULL,
  "role" varchar(50) NOT NULL CHECK ("role" IN ('admin','teacher','student','parent','librarian')),
  "phone" varchar(20) DEFAULT NULL,
  "status" varchar(50) NOT NULL DEFAULT 'active' CHECK ("status" IN ('active','inactive','suspended')),
  "must_change_password" boolean NOT NULL DEFAULT false,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "access_requests" (
  "id" uuid NOT NULL PRIMARY KEY,
  "request_type" varchar(20) NOT NULL CHECK ("request_type" IN ('account','password_reset')),
  "name" varchar(150) NOT NULL,
  "email" varchar(150) NOT NULL,
  "role" varchar(50) NOT NULL,
  "phone" varchar(20) DEFAULT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'pending' CHECK ("status" IN ('pending','approved','rejected','completed')),
  "token_hash" varchar(64) DEFAULT NULL,
  "token_expires_at" timestamptz DEFAULT NULL,
  "requested_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processed_at" timestamptz DEFAULT NULL,
  "processed_by" uuid DEFAULT NULL,
  CONSTRAINT "chk_access_request_role" CHECK (
    ("request_type" = 'account' AND "role" IN ('student','parent'))
    OR ("request_type" = 'password_reset' AND "role" IN ('admin','teacher','student','parent','librarian'))
  )
);

ALTER TABLE "access_requests"
  ADD COLUMN IF NOT EXISTS "phone" varchar(20) DEFAULT NULL;

CREATE TABLE IF NOT EXISTS "homework" (
  "id" uuid NOT NULL PRIMARY KEY,
  "teacher_assignment_id" uuid NOT NULL REFERENCES "teacher_assignments" ("id") ON DELETE RESTRICT,
  "created_by" uuid NOT NULL REFERENCES "users" ("id") ON DELETE RESTRICT,
  "title" varchar(200) NOT NULL,
  "instructions" text NOT NULL DEFAULT '',
  "submission_type" varchar(20) NOT NULL DEFAULT 'text'
    CHECK ("submission_type" IN ('text','url')),
  "target_mode" varchar(30) NOT NULL DEFAULT 'class'
    CHECK ("target_mode" IN ('class','selected_students')),
  "publish_at" timestamptz DEFAULT NULL,
  "due_at" timestamptz NOT NULL,
  "max_marks" numeric(8,2) NOT NULL CHECK ("max_marks" > 0),
  "allow_late" boolean NOT NULL DEFAULT false,
  "late_until" timestamptz DEFAULT NULL,
  "late_penalty_percent" numeric(5,2) NOT NULL DEFAULT 0
    CHECK ("late_penalty_percent" >= 0 AND "late_penalty_percent" <= 100),
  "status" varchar(20) NOT NULL DEFAULT 'draft'
    CHECK ("status" IN ('draft','scheduled','published','archived')),
  "archived_at" timestamptz DEFAULT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "chk_homework_late_cutoff" CHECK (
    "late_until" IS NULL OR "late_until" >= "due_at"
  )
);

CREATE TABLE IF NOT EXISTS "homework_target_students" (
  "homework_id" uuid NOT NULL REFERENCES "homework" ("id") ON DELETE CASCADE,
  "student_id" uuid NOT NULL REFERENCES "students" ("id") ON DELETE RESTRICT,
  PRIMARY KEY ("homework_id", "student_id")
);

CREATE TABLE IF NOT EXISTS "homework_recipients" (
  "homework_id" uuid NOT NULL REFERENCES "homework" ("id") ON DELETE RESTRICT,
  "student_id" uuid NOT NULL REFERENCES "students" ("id") ON DELETE RESTRICT,
  "assigned_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY ("homework_id", "student_id")
);

CREATE TABLE IF NOT EXISTS "homework_submissions" (
  "id" uuid NOT NULL PRIMARY KEY,
  "homework_id" uuid NOT NULL,
  "student_id" uuid NOT NULL,
  "submission_type" varchar(20) NOT NULL CHECK ("submission_type" IN ('text','url')),
  "response" text NOT NULL,
  "status" varchar(30) NOT NULL DEFAULT 'submitted'
    CHECK ("status" IN ('submitted','graded','revision_requested')),
  "submitted_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "was_late" boolean NOT NULL DEFAULT false,
  "raw_marks_awarded" numeric(8,2) DEFAULT NULL,
  "marks_awarded" numeric(8,2) DEFAULT NULL,
  "feedback" text DEFAULT NULL,
  "evaluated_by" uuid DEFAULT NULL REFERENCES "users" ("id") ON DELETE RESTRICT,
  "evaluated_at" timestamptz DEFAULT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "fk_homework_submission_recipient"
    FOREIGN KEY ("homework_id", "student_id")
    REFERENCES "homework_recipients" ("homework_id", "student_id") ON DELETE RESTRICT,
  CONSTRAINT "uq_homework_submission_student" UNIQUE ("homework_id", "student_id"),
  CONSTRAINT "chk_homework_submission_marks" CHECK (
    ("raw_marks_awarded" IS NULL AND "marks_awarded" IS NULL)
    OR ("raw_marks_awarded" >= 0 AND "marks_awarded" >= 0)
  )
);

CREATE TABLE IF NOT EXISTS "homework_attachments" (
  "id" uuid NOT NULL PRIMARY KEY,
  "homework_id" uuid NOT NULL REFERENCES "homework" ("id") ON DELETE RESTRICT,
  "file_name" varchar(255) NOT NULL,
  "mime_type" varchar(150) NOT NULL,
  "size_bytes" integer NOT NULL CHECK ("size_bytes" > 0 AND "size_bytes" <= 10485760),
  "file_data" bytea NOT NULL,
  "uploaded_by" uuid NOT NULL REFERENCES "users" ("id") ON DELETE RESTRICT,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "homework_notification_events" (
  "id" uuid NOT NULL PRIMARY KEY,
  "homework_id" uuid NOT NULL REFERENCES "homework" ("id") ON DELETE RESTRICT,
  "student_id" uuid NOT NULL REFERENCES "students" ("id") ON DELETE RESTRICT,
  "event_type" varchar(20) NOT NULL
    CHECK ("event_type" IN ('published','updated','archived','reminder')),
  "delivery_status" varchar(20) NOT NULL
    CHECK ("delivery_status" IN ('sent','failed','skipped')),
  "error_summary" varchar(500) DEFAULT NULL,
  "sent_at" timestamptz DEFAULT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS "admin_otp" (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  email varchar(150) NOT NULL,
  otp_hash varchar(255) NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Constraints
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_academic_years' AND conrelid = 'academic_years'::regclass) THEN
    ALTER TABLE "academic_years" ADD CONSTRAINT "pk_academic_years" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'year_name' AND conrelid = 'academic_years'::regclass) THEN
    ALTER TABLE "academic_years" ADD CONSTRAINT "year_name" UNIQUE (year_name);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_academic_year_dates' AND conrelid = 'academic_years'::regclass) THEN
    ALTER TABLE "academic_years" ADD CONSTRAINT "chk_academic_year_dates" CHECK ((end_date > start_date));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_announcements' AND conrelid = 'announcements'::regclass) THEN
    ALTER TABLE "announcements" ADD CONSTRAINT "pk_announcements" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_attendance' AND conrelid = 'attendance'::regclass) THEN
    ALTER TABLE "attendance" ADD CONSTRAINT "pk_attendance" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_student_attendance_session' AND conrelid = 'attendance'::regclass) THEN
    ALTER TABLE "attendance" ADD CONSTRAINT "uq_student_attendance_session" UNIQUE (attendance_session_id,student_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_attendance_sessions' AND conrelid = 'attendance_sessions'::regclass) THEN
    ALTER TABLE "attendance_sessions" ADD CONSTRAINT "pk_attendance_sessions" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_attendance_session' AND conrelid = 'attendance_sessions'::regclass) THEN
    ALTER TABLE "attendance_sessions" ADD CONSTRAINT "uq_attendance_session" UNIQUE (teacher_assignment_id,session_date,start_time);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_session_time' AND conrelid = 'attendance_sessions'::regclass) THEN
    ALTER TABLE "attendance_sessions" ADD CONSTRAINT "chk_session_time" CHECK (((end_time IS NULL) or (end_time > start_time)));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_audit_logs' AND conrelid = 'audit_logs'::regclass) THEN
    ALTER TABLE "audit_logs" ADD CONSTRAINT "pk_audit_logs" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_classes' AND conrelid = 'classes'::regclass) THEN
    ALTER TABLE "classes" ADD CONSTRAINT "pk_classes" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  ALTER TABLE "classes" DROP CONSTRAINT IF EXISTS "class_name";
  DROP INDEX IF EXISTS "uq_classes_class_name_section_name";
  CREATE UNIQUE INDEX "uq_classes_class_name_section_name"
    ON "classes" (LOWER("class_name"), LOWER(COALESCE("section_name", '')));
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_correction_requests' AND conrelid = 'correction_requests'::regclass) THEN
    ALTER TABLE "correction_requests" ADD CONSTRAINT "pk_correction_requests" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_courses' AND conrelid = 'courses'::regclass) THEN
    ALTER TABLE "courses" ADD CONSTRAINT "pk_courses" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'course_code' AND conrelid = 'courses'::regclass) THEN
    ALTER TABLE "courses" ADD CONSTRAINT "course_code" UNIQUE (course_code);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_departments' AND conrelid = 'departments'::regclass) THEN
    ALTER TABLE "departments" ADD CONSTRAINT "pk_departments" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'department_name' AND conrelid = 'departments'::regclass) THEN
    ALTER TABLE "departments" ADD CONSTRAINT "department_name" UNIQUE (department_name);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'department_code' AND conrelid = 'departments'::regclass) THEN
    ALTER TABLE "departments" ADD CONSTRAINT "department_code" UNIQUE (department_code);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_enrollments' AND conrelid = 'enrollments'::regclass) THEN
    ALTER TABLE "enrollments" ADD CONSTRAINT "pk_enrollments" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_student_academic_year' AND conrelid = 'enrollments'::regclass) THEN
    ALTER TABLE "enrollments" ADD CONSTRAINT "uq_student_academic_year" UNIQUE (student_id,academic_year_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_exam_subjects' AND conrelid = 'exam_subjects'::regclass) THEN
    ALTER TABLE "exam_subjects" ADD CONSTRAINT "pk_exam_subjects" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_exam_subject' AND conrelid = 'exam_subjects'::regclass) THEN
    ALTER TABLE "exam_subjects" ADD CONSTRAINT "uq_exam_subject" UNIQUE (exam_id,subject_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_passing_marks' AND conrelid = 'exam_subjects'::regclass) THEN
    ALTER TABLE "exam_subjects" ADD CONSTRAINT "chk_passing_marks" CHECK (((passing_marks >= 0) AND (passing_marks <= total_marks)));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_total_marks' AND conrelid = 'exam_subjects'::regclass) THEN
    ALTER TABLE "exam_subjects" ADD CONSTRAINT "chk_total_marks" CHECK ((total_marks > 0));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_examinations' AND conrelid = 'examinations'::regclass) THEN
    ALTER TABLE "examinations" ADD CONSTRAINT "pk_examinations" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_exam_dates' AND conrelid = 'examinations'::regclass) THEN
    ALTER TABLE "examinations" ADD CONSTRAINT "chk_exam_dates" CHECK (((end_date IS NULL) or (start_date IS NULL) or (end_date >= start_date)));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_fee_structures' AND conrelid = 'fee_structures'::regclass) THEN
    ALTER TABLE "fee_structures" ADD CONSTRAINT "pk_fee_structures" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_fee_structure' AND conrelid = 'fee_structures'::regclass) THEN
    ALTER TABLE "fee_structures" ADD CONSTRAINT "uq_fee_structure" UNIQUE (academic_year_id,class_id,fee_type);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_fee_amount' AND conrelid = 'fee_structures'::regclass) THEN
    ALTER TABLE "fee_structures" ADD CONSTRAINT "chk_fee_amount" CHECK ((amount >= 0));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_library_book_copies' AND conrelid = 'library_book_copies'::regclass) THEN
    ALTER TABLE "library_book_copies" ADD CONSTRAINT "pk_library_book_copies" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'accession_number' AND conrelid = 'library_book_copies'::regclass) THEN
    ALTER TABLE "library_book_copies" ADD CONSTRAINT "accession_number" UNIQUE (accession_number);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'barcode' AND conrelid = 'library_book_copies'::regclass) THEN
    ALTER TABLE "library_book_copies" ADD CONSTRAINT "barcode" UNIQUE (barcode);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_library_books' AND conrelid = 'library_books'::regclass) THEN
    ALTER TABLE "library_books" ADD CONSTRAINT "pk_library_books" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'isbn' AND conrelid = 'library_books'::regclass) THEN
    ALTER TABLE "library_books" ADD CONSTRAINT "isbn" UNIQUE (isbn);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_available_copies' AND conrelid = 'library_books'::regclass) THEN
    ALTER TABLE "library_books" ADD CONSTRAINT "chk_available_copies" CHECK (((available_copies >= 0) AND (available_copies <= total_copies)));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_book_price' AND conrelid = 'library_books'::regclass) THEN
    ALTER TABLE "library_books" ADD CONSTRAINT "chk_book_price" CHECK (((price IS NULL) or (price >= 0)));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_total_copies' AND conrelid = 'library_books'::regclass) THEN
    ALTER TABLE "library_books" ADD CONSTRAINT "chk_total_copies" CHECK ((total_copies >= 0));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_library_categories' AND conrelid = 'library_categories'::regclass) THEN
    ALTER TABLE "library_categories" ADD CONSTRAINT "pk_library_categories" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'category_name' AND conrelid = 'library_categories'::regclass) THEN
    ALTER TABLE "library_categories" ADD CONSTRAINT "category_name" UNIQUE (category_name);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_library_fines' AND conrelid = 'library_fines'::regclass) THEN
    ALTER TABLE "library_fines" ADD CONSTRAINT "pk_library_fines" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'issue_id' AND conrelid = 'library_fines'::regclass) THEN
    ALTER TABLE "library_fines" ADD CONSTRAINT "issue_id" UNIQUE (issue_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_fine_amount' AND conrelid = 'library_fines'::regclass) THEN
    ALTER TABLE "library_fines" ADD CONSTRAINT "chk_fine_amount" CHECK ((fine_amount >= 0));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_fine_paid' AND conrelid = 'library_fines'::regclass) THEN
    ALTER TABLE "library_fines" ADD CONSTRAINT "chk_fine_paid" CHECK ((paid_amount >= 0));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_library_issues' AND conrelid = 'library_issues'::regclass) THEN
    ALTER TABLE "library_issues" ADD CONSTRAINT "pk_library_issues" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_library_dates' AND conrelid = 'library_issues'::regclass) THEN
    ALTER TABLE "library_issues" ADD CONSTRAINT "chk_library_dates" CHECK ((due_date >= issue_date));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_library_return_date' AND conrelid = 'library_issues'::regclass) THEN
    ALTER TABLE "library_issues" ADD CONSTRAINT "chk_library_return_date" CHECK (((return_date IS NULL) or (return_date >= issue_date)));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_parents_guardians' AND conrelid = 'parents_guardians'::regclass) THEN
    ALTER TABLE "parents_guardians" ADD CONSTRAINT "pk_parents_guardians" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'parents_guardians_user_id' AND conrelid = 'parents_guardians'::regclass) THEN
    ALTER TABLE "parents_guardians" ADD CONSTRAINT "parents_guardians_user_id" UNIQUE (user_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_payments' AND conrelid = 'payments'::regclass) THEN
    ALTER TABLE "payments" ADD CONSTRAINT "pk_payments" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'receipt_number' AND conrelid = 'payments'::regclass) THEN
    ALTER TABLE "payments" ADD CONSTRAINT "receipt_number" UNIQUE (receipt_number);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'transaction_id' AND conrelid = 'payments'::regclass) THEN
    ALTER TABLE "payments" ADD CONSTRAINT "transaction_id" UNIQUE (transaction_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_payment_amount' AND conrelid = 'payments'::regclass) THEN
    ALTER TABLE "payments" ADD CONSTRAINT "chk_payment_amount" CHECK ((amount > 0));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_portal_deadlines' AND conrelid = 'portal_deadlines'::regclass) THEN
    ALTER TABLE "portal_deadlines" ADD CONSTRAINT "pk_portal_deadlines" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'policy_type' AND conrelid = 'portal_deadlines'::regclass) THEN
    ALTER TABLE "portal_deadlines" ADD CONSTRAINT "policy_type" UNIQUE (policy_type);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_results' AND conrelid = 'results'::regclass) THEN
    ALTER TABLE "results" ADD CONSTRAINT "pk_results" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_student_exam_subject' AND conrelid = 'results'::regclass) THEN
    ALTER TABLE "results" ADD CONSTRAINT "uq_student_exam_subject" UNIQUE (student_id,exam_subject_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_marks_obtained' AND conrelid = 'results'::regclass) THEN
    ALTER TABLE "results" ADD CONSTRAINT "chk_marks_obtained" CHECK ((marks_obtained >= 0));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_sections' AND conrelid = 'sections'::regclass) THEN
    ALTER TABLE "sections" ADD CONSTRAINT "pk_sections" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_class_section' AND conrelid = 'sections'::regclass) THEN
    ALTER TABLE "sections" ADD CONSTRAINT "uq_class_section" UNIQUE (class_id,section_name);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_section_capacity' AND conrelid = 'sections'::regclass) THEN
    ALTER TABLE "sections" ADD CONSTRAINT "chk_section_capacity" CHECK (((capacity IS NULL) or (capacity > 0)));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_student_fees' AND conrelid = 'student_fees'::regclass) THEN
    ALTER TABLE "student_fees" ADD CONSTRAINT "pk_student_fees" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_student_fee' AND conrelid = 'student_fees'::regclass) THEN
    ALTER TABLE "student_fees" ADD CONSTRAINT "uq_student_fee" UNIQUE (student_id,fee_structure_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_amount_due' AND conrelid = 'student_fees'::regclass) THEN
    ALTER TABLE "student_fees" ADD CONSTRAINT "chk_amount_due" CHECK ((amount_due >= 0));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_amount_paid' AND conrelid = 'student_fees'::regclass) THEN
    ALTER TABLE "student_fees" ADD CONSTRAINT "chk_amount_paid" CHECK ((amount_paid >= 0));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_balance' AND conrelid = 'student_fees'::regclass) THEN
    ALTER TABLE "student_fees" ADD CONSTRAINT "chk_balance" CHECK ((balance >= 0));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_student_parents' AND conrelid = 'student_parents'::regclass) THEN
    ALTER TABLE "student_parents" ADD CONSTRAINT "pk_student_parents" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_student_parent' AND conrelid = 'student_parents'::regclass) THEN
    ALTER TABLE "student_parents" ADD CONSTRAINT "uq_student_parent" UNIQUE (student_id,parent_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_students' AND conrelid = 'students'::regclass) THEN
    ALTER TABLE "students" ADD CONSTRAINT "pk_students" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'student_id' AND conrelid = 'students'::regclass) THEN
    ALTER TABLE "students" ADD CONSTRAINT "student_id" UNIQUE (student_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'students_user_id' AND conrelid = 'students'::regclass) THEN
    ALTER TABLE "students" ADD CONSTRAINT "students_user_id" UNIQUE (user_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'students_email' AND conrelid = 'students'::regclass) THEN
    ALTER TABLE "students" ADD CONSTRAINT "students_email" UNIQUE (email);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_subjects' AND conrelid = 'subjects'::regclass) THEN
    ALTER TABLE "subjects" ADD CONSTRAINT "pk_subjects" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subject_code' AND conrelid = 'subjects'::regclass) THEN
    ALTER TABLE "subjects" ADD CONSTRAINT "subject_code" UNIQUE (subject_code);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_substitute_assignments' AND conrelid = 'substitute_assignments'::regclass) THEN
    ALTER TABLE "substitute_assignments" ADD CONSTRAINT "pk_substitute_assignments" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_teacher_assignments' AND conrelid = 'teacher_assignments'::regclass) THEN
    ALTER TABLE "teacher_assignments" ADD CONSTRAINT "pk_teacher_assignments" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_teacher_assignment' AND conrelid = 'teacher_assignments'::regclass) THEN
    ALTER TABLE "teacher_assignments" ADD CONSTRAINT "uq_teacher_assignment" UNIQUE (teacher_id,subject_id,class_id,section_id,academic_year_id,term_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_teachers' AND conrelid = 'teachers'::regclass) THEN
    ALTER TABLE "teachers" ADD CONSTRAINT "pk_teachers" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'employee_id' AND conrelid = 'teachers'::regclass) THEN
    ALTER TABLE "teachers" ADD CONSTRAINT "employee_id" UNIQUE (employee_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'teachers_user_id' AND conrelid = 'teachers'::regclass) THEN
    ALTER TABLE "teachers" ADD CONSTRAINT "teachers_user_id" UNIQUE (user_id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_terms' AND conrelid = 'terms'::regclass) THEN
    ALTER TABLE "terms" ADD CONSTRAINT "pk_terms" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_term_year' AND conrelid = 'terms'::regclass) THEN
    ALTER TABLE "terms" ADD CONSTRAINT "uq_term_year" UNIQUE (academic_year_id,term_name);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_term_dates' AND conrelid = 'terms'::regclass) THEN
    ALTER TABLE "terms" ADD CONSTRAINT "chk_term_dates" CHECK ((end_date > start_date));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_users' AND conrelid = 'users'::regclass) THEN
    ALTER TABLE "users" ADD CONSTRAINT "pk_users" PRIMARY KEY (id);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_email' AND conrelid = 'users'::regclass) THEN
    ALTER TABLE "users" ADD CONSTRAINT "users_email" UNIQUE (email);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_announcement_class' AND conrelid = 'announcements'::regclass) THEN
    ALTER TABLE "announcements" ADD CONSTRAINT "fk_announcement_class" FOREIGN KEY (class_id) REFERENCES "classes" (id) ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_announcement_creator' AND conrelid = 'announcements'::regclass) THEN
    ALTER TABLE "announcements" ADD CONSTRAINT "fk_announcement_creator" FOREIGN KEY (created_by) REFERENCES "users" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_announcement_section' AND conrelid = 'announcements'::regclass) THEN
    ALTER TABLE "announcements" ADD CONSTRAINT "fk_announcement_section" FOREIGN KEY (section_id) REFERENCES "sections" (id) ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_attendance_session' AND conrelid = 'attendance'::regclass) THEN
    ALTER TABLE "attendance" ADD CONSTRAINT "fk_attendance_session" FOREIGN KEY (attendance_session_id) REFERENCES "attendance_sessions" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_attendance_student' AND conrelid = 'attendance'::regclass) THEN
    ALTER TABLE "attendance" ADD CONSTRAINT "fk_attendance_student" FOREIGN KEY (student_id) REFERENCES "students" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_attendance_session_assignment' AND conrelid = 'attendance_sessions'::regclass) THEN
    ALTER TABLE "attendance_sessions" ADD CONSTRAINT "fk_attendance_session_assignment" FOREIGN KEY (teacher_assignment_id) REFERENCES "teacher_assignments" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_courses_department' AND conrelid = 'courses'::regclass) THEN
    ALTER TABLE "courses" ADD CONSTRAINT "fk_courses_department" FOREIGN KEY (department_id) REFERENCES "departments" (id) ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_enrollments_academic_year' AND conrelid = 'enrollments'::regclass) THEN
    ALTER TABLE "enrollments" ADD CONSTRAINT "fk_enrollments_academic_year" FOREIGN KEY (academic_year_id) REFERENCES "academic_years" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_enrollments_class' AND conrelid = 'enrollments'::regclass) THEN
    ALTER TABLE "enrollments" ADD CONSTRAINT "fk_enrollments_class" FOREIGN KEY (class_id) REFERENCES "classes" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_enrollments_course' AND conrelid = 'enrollments'::regclass) THEN
    ALTER TABLE "enrollments" ADD CONSTRAINT "fk_enrollments_course" FOREIGN KEY (course_id) REFERENCES "courses" (id) ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_enrollments_section' AND conrelid = 'enrollments'::regclass) THEN
    ALTER TABLE "enrollments" ADD CONSTRAINT "fk_enrollments_section" FOREIGN KEY (section_id) REFERENCES "sections" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_enrollments_student' AND conrelid = 'enrollments'::regclass) THEN
    ALTER TABLE "enrollments" ADD CONSTRAINT "fk_enrollments_student" FOREIGN KEY (student_id) REFERENCES "students" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_exam_subject_exam' AND conrelid = 'exam_subjects'::regclass) THEN
    ALTER TABLE "exam_subjects" ADD CONSTRAINT "fk_exam_subject_exam" FOREIGN KEY (exam_id) REFERENCES "examinations" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_exam_subject_subject' AND conrelid = 'exam_subjects'::regclass) THEN
    ALTER TABLE "exam_subjects" ADD CONSTRAINT "fk_exam_subject_subject" FOREIGN KEY (subject_id) REFERENCES "subjects" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_exam_class' AND conrelid = 'examinations'::regclass) THEN
    ALTER TABLE "examinations" ADD CONSTRAINT "fk_exam_class" FOREIGN KEY (class_id) REFERENCES "classes" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_exam_term' AND conrelid = 'examinations'::regclass) THEN
    ALTER TABLE "examinations" ADD CONSTRAINT "fk_exam_term" FOREIGN KEY (term_id) REFERENCES "terms" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_exam_year' AND conrelid = 'examinations'::regclass) THEN
    ALTER TABLE "examinations" ADD CONSTRAINT "fk_exam_year" FOREIGN KEY (academic_year_id) REFERENCES "academic_years" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_fee_class' AND conrelid = 'fee_structures'::regclass) THEN
    ALTER TABLE "fee_structures" ADD CONSTRAINT "fk_fee_class" FOREIGN KEY (class_id) REFERENCES "classes" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_fee_year' AND conrelid = 'fee_structures'::regclass) THEN
    ALTER TABLE "fee_structures" ADD CONSTRAINT "fk_fee_year" FOREIGN KEY (academic_year_id) REFERENCES "academic_years" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_book_copy_book' AND conrelid = 'library_book_copies'::regclass) THEN
    ALTER TABLE "library_book_copies" ADD CONSTRAINT "fk_book_copy_book" FOREIGN KEY (book_id) REFERENCES "library_books" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_book_category' AND conrelid = 'library_books'::regclass) THEN
    ALTER TABLE "library_books" ADD CONSTRAINT "fk_book_category" FOREIGN KEY (category_id) REFERENCES "library_categories" (id) ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_library_fine_issue' AND conrelid = 'library_fines'::regclass) THEN
    ALTER TABLE "library_fines" ADD CONSTRAINT "fk_library_fine_issue" FOREIGN KEY (issue_id) REFERENCES "library_issues" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_library_issue_copy' AND conrelid = 'library_issues'::regclass) THEN
    ALTER TABLE "library_issues" ADD CONSTRAINT "fk_library_issue_copy" FOREIGN KEY (book_copy_id) REFERENCES "library_book_copies" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_library_issue_student' AND conrelid = 'library_issues'::regclass) THEN
    ALTER TABLE "library_issues" ADD CONSTRAINT "fk_library_issue_student" FOREIGN KEY (student_id) REFERENCES "students" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_library_issue_user' AND conrelid = 'library_issues'::regclass) THEN
    ALTER TABLE "library_issues" ADD CONSTRAINT "fk_library_issue_user" FOREIGN KEY (issued_by) REFERENCES "users" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_parents_user' AND conrelid = 'parents_guardians'::regclass) THEN
    ALTER TABLE "parents_guardians" ADD CONSTRAINT "fk_parents_user" FOREIGN KEY (user_id) REFERENCES "users" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_payment_student_fee' AND conrelid = 'payments'::regclass) THEN
    ALTER TABLE "payments" ADD CONSTRAINT "fk_payment_student_fee" FOREIGN KEY (student_fee_id) REFERENCES "student_fees" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_results_exam_subject' AND conrelid = 'results'::regclass) THEN
    ALTER TABLE "results" ADD CONSTRAINT "fk_results_exam_subject" FOREIGN KEY (exam_subject_id) REFERENCES "exam_subjects" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_results_student' AND conrelid = 'results'::regclass) THEN
    ALTER TABLE "results" ADD CONSTRAINT "fk_results_student" FOREIGN KEY (student_id) REFERENCES "students" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_sections_class' AND conrelid = 'sections'::regclass) THEN
    ALTER TABLE "sections" ADD CONSTRAINT "fk_sections_class" FOREIGN KEY (class_id) REFERENCES "classes" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_student_fee_structure' AND conrelid = 'student_fees'::regclass) THEN
    ALTER TABLE "student_fees" ADD CONSTRAINT "fk_student_fee_structure" FOREIGN KEY (fee_structure_id) REFERENCES "fee_structures" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_student_fee_student' AND conrelid = 'student_fees'::regclass) THEN
    ALTER TABLE "student_fees" ADD CONSTRAINT "fk_student_fee_student" FOREIGN KEY (student_id) REFERENCES "students" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_student_parents_parent' AND conrelid = 'student_parents'::regclass) THEN
    ALTER TABLE "student_parents" ADD CONSTRAINT "fk_student_parents_parent" FOREIGN KEY (parent_id) REFERENCES "parents_guardians" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_student_parents_student' AND conrelid = 'student_parents'::regclass) THEN
    ALTER TABLE "student_parents" ADD CONSTRAINT "fk_student_parents_student" FOREIGN KEY (student_id) REFERENCES "students" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_students_user' AND conrelid = 'students'::regclass) THEN
    ALTER TABLE "students" ADD CONSTRAINT "fk_students_user" FOREIGN KEY (user_id) REFERENCES "users" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_sub_class' AND conrelid = 'substitute_assignments'::regclass) THEN
    ALTER TABLE "substitute_assignments" ADD CONSTRAINT "fk_sub_class" FOREIGN KEY (class_id) REFERENCES "classes" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_sub_creator' AND conrelid = 'substitute_assignments'::regclass) THEN
    ALTER TABLE "substitute_assignments" ADD CONSTRAINT "fk_sub_creator" FOREIGN KEY (created_by) REFERENCES "users" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_sub_orig' AND conrelid = 'substitute_assignments'::regclass) THEN
    ALTER TABLE "substitute_assignments" ADD CONSTRAINT "fk_sub_orig" FOREIGN KEY (original_teacher_id) REFERENCES "teachers" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_sub_section' AND conrelid = 'substitute_assignments'::regclass) THEN
    ALTER TABLE "substitute_assignments" ADD CONSTRAINT "fk_sub_section" FOREIGN KEY (section_id) REFERENCES "sections" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_sub_subject' AND conrelid = 'substitute_assignments'::regclass) THEN
    ALTER TABLE "substitute_assignments" ADD CONSTRAINT "fk_sub_subject" FOREIGN KEY (subject_id) REFERENCES "subjects" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_sub_subst' AND conrelid = 'substitute_assignments'::regclass) THEN
    ALTER TABLE "substitute_assignments" ADD CONSTRAINT "fk_sub_subst" FOREIGN KEY (substitute_teacher_id) REFERENCES "teachers" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_assignment_class' AND conrelid = 'teacher_assignments'::regclass) THEN
    ALTER TABLE "teacher_assignments" ADD CONSTRAINT "fk_assignment_class" FOREIGN KEY (class_id) REFERENCES "classes" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_assignment_section' AND conrelid = 'teacher_assignments'::regclass) THEN
    ALTER TABLE "teacher_assignments" ADD CONSTRAINT "fk_assignment_section" FOREIGN KEY (section_id) REFERENCES "sections" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_assignment_subject' AND conrelid = 'teacher_assignments'::regclass) THEN
    ALTER TABLE "teacher_assignments" ADD CONSTRAINT "fk_assignment_subject" FOREIGN KEY (subject_id) REFERENCES "subjects" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pk_class_subject_mappings' AND conrelid = 'class_subject_mappings'::regclass) THEN
    ALTER TABLE "class_subject_mappings" ADD CONSTRAINT "pk_class_subject_mappings" PRIMARY KEY (id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_class_subject_mapping' AND conrelid = 'class_subject_mappings'::regclass) THEN
    ALTER TABLE "class_subject_mappings" ADD CONSTRAINT "uq_class_subject_mapping" UNIQUE (class_id, subject_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_class_subject_mapping_class' AND conrelid = 'class_subject_mappings'::regclass) THEN
    ALTER TABLE "class_subject_mappings" ADD CONSTRAINT "fk_class_subject_mapping_class" FOREIGN KEY (class_id) REFERENCES "classes" (id) ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_class_subject_mapping_subject' AND conrelid = 'class_subject_mappings'::regclass) THEN
    ALTER TABLE "class_subject_mappings" ADD CONSTRAINT "fk_class_subject_mapping_subject" FOREIGN KEY (subject_id) REFERENCES "subjects" (id) ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_assignment_teacher' AND conrelid = 'teacher_assignments'::regclass) THEN
    ALTER TABLE "teacher_assignments" ADD CONSTRAINT "fk_assignment_teacher" FOREIGN KEY (teacher_id) REFERENCES "teachers" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_assignment_term' AND conrelid = 'teacher_assignments'::regclass) THEN
    ALTER TABLE "teacher_assignments" ADD CONSTRAINT "fk_assignment_term" FOREIGN KEY (term_id) REFERENCES "terms" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_assignment_year' AND conrelid = 'teacher_assignments'::regclass) THEN
    ALTER TABLE "teacher_assignments" ADD CONSTRAINT "fk_assignment_year" FOREIGN KEY (academic_year_id) REFERENCES "academic_years" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_teachers_department' AND conrelid = 'teachers'::regclass) THEN
    ALTER TABLE "teachers" ADD CONSTRAINT "fk_teachers_department" FOREIGN KEY (department_id) REFERENCES "departments" (id) ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_teachers_user' AND conrelid = 'teachers'::regclass) THEN
    ALTER TABLE "teachers" ADD CONSTRAINT "fk_teachers_user" FOREIGN KEY (user_id) REFERENCES "users" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_terms_academic_year' AND conrelid = 'terms'::regclass) THEN
    ALTER TABLE "terms" ADD CONSTRAINT "fk_terms_academic_year" FOREIGN KEY (academic_year_id) REFERENCES "academic_years" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_sub_academic_year' AND conrelid = 'substitute_assignments'::regclass) THEN
    ALTER TABLE "substitute_assignments" ADD CONSTRAINT "fk_sub_academic_year" FOREIGN KEY (academic_year_id) REFERENCES "academic_years" (id) ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_class_teacher_teacher' AND conrelid = 'class_teacher_assignments'::regclass) THEN
    ALTER TABLE "class_teacher_assignments" ADD CONSTRAINT "fk_class_teacher_teacher" FOREIGN KEY (teacher_id) REFERENCES "teachers" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_class_teacher_class' AND conrelid = 'class_teacher_assignments'::regclass) THEN
    ALTER TABLE "class_teacher_assignments" ADD CONSTRAINT "fk_class_teacher_class" FOREIGN KEY (class_id) REFERENCES "classes" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_class_teacher_section' AND conrelid = 'class_teacher_assignments'::regclass) THEN
    ALTER TABLE "class_teacher_assignments" ADD CONSTRAINT "fk_class_teacher_section" FOREIGN KEY (section_id) REFERENCES "sections" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_class_teacher_year' AND conrelid = 'class_teacher_assignments'::regclass) THEN
    ALTER TABLE "class_teacher_assignments" ADD CONSTRAINT "fk_class_teacher_year" FOREIGN KEY (academic_year_id) REFERENCES "academic_years" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_class_teacher_creator' AND conrelid = 'class_teacher_assignments'::regclass) THEN
    ALTER TABLE "class_teacher_assignments" ADD CONSTRAINT "fk_class_teacher_creator" FOREIGN KEY (created_by) REFERENCES "users" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_roster_teacher' AND conrelid = 'teacher_roster_slots'::regclass) THEN
    ALTER TABLE "teacher_roster_slots" ADD CONSTRAINT "fk_roster_teacher" FOREIGN KEY (teacher_id) REFERENCES "teachers" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_roster_class' AND conrelid = 'teacher_roster_slots'::regclass) THEN
    ALTER TABLE "teacher_roster_slots" ADD CONSTRAINT "fk_roster_class" FOREIGN KEY (class_id) REFERENCES "classes" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_roster_section' AND conrelid = 'teacher_roster_slots'::regclass) THEN
    ALTER TABLE "teacher_roster_slots" ADD CONSTRAINT "fk_roster_section" FOREIGN KEY (section_id) REFERENCES "sections" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_roster_subject' AND conrelid = 'teacher_roster_slots'::regclass) THEN
    ALTER TABLE "teacher_roster_slots" ADD CONSTRAINT "fk_roster_subject" FOREIGN KEY (subject_id) REFERENCES "subjects" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_roster_year' AND conrelid = 'teacher_roster_slots'::regclass) THEN
    ALTER TABLE "teacher_roster_slots" ADD CONSTRAINT "fk_roster_year" FOREIGN KEY (academic_year_id) REFERENCES "academic_years" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_roster_term' AND conrelid = 'teacher_roster_slots'::regclass) THEN
    ALTER TABLE "teacher_roster_slots" ADD CONSTRAINT "fk_roster_term" FOREIGN KEY (term_id) REFERENCES "terms" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_roster_creator' AND conrelid = 'teacher_roster_slots'::regclass) THEN
    ALTER TABLE "teacher_roster_slots" ADD CONSTRAINT "fk_roster_creator" FOREIGN KEY (created_by) REFERENCES "users" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "admission_enquiries" (
  "id" uuid PRIMARY KEY,
  "student_name" varchar(150) NOT NULL,
  "guardian_name" varchar(150) NOT NULL,
  "phone" varchar(30) NOT NULL,
  "email" varchar(150) DEFAULT NULL,
  "class_sought" varchar(100) NOT NULL,
  "enquiry_date" date NOT NULL DEFAULT CURRENT_DATE,
  "status" varchar(20) NOT NULL DEFAULT 'new' CHECK ("status" IN ('new','contacted','admitted','closed')),
  "notes" text DEFAULT NULL,
  "created_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Indexes
CREATE INDEX IF NOT EXISTS "fk_announcement_creator" ON "announcements" (created_by);
CREATE INDEX IF NOT EXISTS "fk_announcement_class" ON "announcements" (class_id);
CREATE INDEX IF NOT EXISTS "fk_announcement_section" ON "announcements" (section_id);
CREATE INDEX IF NOT EXISTS "idx_attendance_session" ON "attendance" (attendance_session_id);
CREATE INDEX IF NOT EXISTS "idx_attendance_student" ON "attendance" (student_id);
CREATE INDEX IF NOT EXISTS "idx_audit_entity" ON "audit_logs" (entity_type,entity_id);
CREATE INDEX IF NOT EXISTS "idx_audit_user" ON "audit_logs" (user_id);
CREATE INDEX IF NOT EXISTS "idx_audit_created" ON "audit_logs" (created_at);
CREATE INDEX IF NOT EXISTS "idx_cr_teacher" ON "correction_requests" (teacher_id);
CREATE INDEX IF NOT EXISTS "idx_cr_status" ON "correction_requests" (status);
CREATE INDEX IF NOT EXISTS "idx_cr_type" ON "correction_requests" (request_type);
CREATE INDEX IF NOT EXISTS "fk_courses_department" ON "courses" (department_id);
CREATE INDEX IF NOT EXISTS "fk_enrollments_course" ON "enrollments" (course_id);
CREATE INDEX IF NOT EXISTS "idx_enrollments_student" ON "enrollments" (student_id);
CREATE INDEX IF NOT EXISTS "idx_enrollments_class" ON "enrollments" (class_id);
CREATE INDEX IF NOT EXISTS "idx_enrollments_section" ON "enrollments" (section_id);
CREATE INDEX IF NOT EXISTS "idx_enrollments_year" ON "enrollments" (academic_year_id);
CREATE INDEX IF NOT EXISTS "fk_exam_subject_subject" ON "exam_subjects" (subject_id);
CREATE INDEX IF NOT EXISTS "fk_exam_term" ON "examinations" (term_id);
CREATE INDEX IF NOT EXISTS "idx_examinations_year" ON "examinations" (academic_year_id);
CREATE INDEX IF NOT EXISTS "idx_examinations_class" ON "examinations" (class_id);
CREATE INDEX IF NOT EXISTS "fk_fee_class" ON "fee_structures" (class_id);
CREATE INDEX IF NOT EXISTS "idx_book_copies_book" ON "library_book_copies" (book_id);
CREATE INDEX IF NOT EXISTS "idx_books_category" ON "library_books" (category_id);
CREATE INDEX IF NOT EXISTS "idx_library_fines_issue" ON "library_fines" (issue_id);
CREATE INDEX IF NOT EXISTS "fk_library_issue_user" ON "library_issues" (issued_by);
CREATE INDEX IF NOT EXISTS "idx_library_issues_student" ON "library_issues" (student_id);
CREATE INDEX IF NOT EXISTS "idx_library_issues_copy" ON "library_issues" (book_copy_id);
CREATE INDEX IF NOT EXISTS "idx_payments_student_fee" ON "payments" (student_fee_id);
CREATE INDEX IF NOT EXISTS "idx_payments_date" ON "payments" (payment_date);
CREATE INDEX IF NOT EXISTS "idx_results_student" ON "results" (student_id);
CREATE INDEX IF NOT EXISTS "idx_results_exam_subject" ON "results" (exam_subject_id);
CREATE INDEX IF NOT EXISTS "fk_student_fee_structure" ON "student_fees" (fee_structure_id);
CREATE INDEX IF NOT EXISTS "idx_student_fees_student" ON "student_fees" (student_id);
CREATE INDEX IF NOT EXISTS "idx_homework_assignment_status_due"
  ON "homework" (teacher_assignment_id, status, due_at);
CREATE INDEX IF NOT EXISTS "idx_homework_publish_queue"
  ON "homework" (publish_at) WHERE status = 'scheduled';
CREATE INDEX IF NOT EXISTS "idx_homework_recipients_student"
  ON "homework_recipients" (student_id, homework_id);
CREATE INDEX IF NOT EXISTS "idx_homework_submissions_status"
  ON "homework_submissions" (homework_id, status);
CREATE INDEX IF NOT EXISTS "idx_homework_notifications_delivery"
  ON "homework_notification_events" (homework_id, event_type, created_at DESC);
CREATE INDEX IF NOT EXISTS "fk_student_parents_parent" ON "student_parents" (parent_id);
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM "student_parents"
    GROUP BY student_id
    HAVING COUNT(*) > 1
  ) THEN
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_student_parents_single_parent"
      ON "student_parents" (student_id);
  ELSE
    RAISE NOTICE 'Student-parent rows with multiple parents were preserved; unique student-parent index was not created.';
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS "uq_access_requests_pending_email"
  ON "access_requests" (request_type, LOWER(email))
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS "idx_access_requests_status_requested_at"
  ON "access_requests" (status, requested_at DESC);
CREATE INDEX IF NOT EXISTS "idx_students_status" ON "students" (status);
CREATE INDEX IF NOT EXISTS "idx_admission_enquiries_date_status" ON "admission_enquiries" (enquiry_date, status);
CREATE INDEX IF NOT EXISTS "idx_sub_orig" ON "substitute_assignments" (original_teacher_id);
CREATE INDEX IF NOT EXISTS "idx_sub_subst" ON "substitute_assignments" (substitute_teacher_id);
CREATE INDEX IF NOT EXISTS "idx_sub_class" ON "substitute_assignments" (class_id);
CREATE INDEX IF NOT EXISTS "idx_sub_dates" ON "substitute_assignments" (start_date,end_date);
CREATE INDEX IF NOT EXISTS "idx_class_teacher_class_year" ON "class_teacher_assignments" (class_id, academic_year_id);
CREATE INDEX IF NOT EXISTS "idx_roster_teacher_day" ON "teacher_roster_slots" (teacher_id, academic_year_id, term_id, day_of_week);
CREATE INDEX IF NOT EXISTS "fk_sub_section" ON "substitute_assignments" (section_id);
CREATE INDEX IF NOT EXISTS "fk_sub_subject" ON "substitute_assignments" (subject_id);
CREATE INDEX IF NOT EXISTS "fk_sub_creator" ON "substitute_assignments" (created_by);
CREATE INDEX IF NOT EXISTS "fk_assignment_section" ON "teacher_assignments" (section_id);
CREATE INDEX IF NOT EXISTS "fk_assignment_year" ON "teacher_assignments" (academic_year_id);
CREATE INDEX IF NOT EXISTS "fk_assignment_term" ON "teacher_assignments" (term_id);
CREATE INDEX IF NOT EXISTS "idx_assignments_teacher" ON "teacher_assignments" (teacher_id);
CREATE INDEX IF NOT EXISTS "idx_assignments_subject" ON "teacher_assignments" (subject_id);
CREATE INDEX IF NOT EXISTS "idx_assignments_class" ON "teacher_assignments" (class_id);
CREATE INDEX IF NOT EXISTS "idx_teachers_department" ON "teachers" (department_id);
CREATE INDEX IF NOT EXISTS idx_otp_user ON admin_otp (user_id);
CREATE INDEX IF NOT EXISTS idx_otp_email ON admin_otp (email);
CREATE INDEX IF NOT EXISTS idx_otp_expiry ON admin_otp (expires_at);

CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = CURRENT_TIMESTAMP;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS set_updated_at_trigger ON "correction_requests";
CREATE TRIGGER set_updated_at_trigger BEFORE UPDATE ON "correction_requests" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS set_updated_at_trigger ON "parents_guardians";
CREATE TRIGGER set_updated_at_trigger BEFORE UPDATE ON "parents_guardians" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS set_updated_at_trigger ON "portal_deadlines";
CREATE TRIGGER set_updated_at_trigger BEFORE UPDATE ON "portal_deadlines" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS set_updated_at_trigger ON "student_fees";
CREATE TRIGGER set_updated_at_trigger BEFORE UPDATE ON "student_fees" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS set_updated_at_trigger ON "students";
CREATE TRIGGER set_updated_at_trigger BEFORE UPDATE ON "students" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS set_updated_at_trigger ON "substitute_assignments";
CREATE TRIGGER set_updated_at_trigger BEFORE UPDATE ON "substitute_assignments" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS set_updated_at_trigger ON "teachers";
CREATE TRIGGER set_updated_at_trigger BEFORE UPDATE ON "teachers" FOR EACH ROW EXECUTE FUNCTION set_updated_at();
DROP TRIGGER IF EXISTS set_updated_at_trigger ON "users";
CREATE TRIGGER set_updated_at_trigger BEFORE UPDATE ON "users" FOR EACH ROW EXECUTE FUNCTION set_updated_at();

COMMIT;
