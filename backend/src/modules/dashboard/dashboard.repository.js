"use strict";

const pool = require("../../config/db");

async function getAdminSummary(today) {
  const [rows] = await pool.execute(
    `SELECT
       (SELECT COUNT(*) FROM students WHERE status = 'active') AS active_students,
       (SELECT COUNT(*) FROM teachers WHERE status = 'active')
         + (SELECT COUNT(*) FROM users WHERE role IN ('admin', 'librarian') AND status = 'active') AS active_staff,
       (SELECT COUNT(*) FROM attendance att
        JOIN attendance_sessions ats ON ats.id = att.attendance_session_id
        WHERE ats.session_date = ? AND att.status = 'present') AS present_today,
       (SELECT COUNT(*) FROM attendance att
        JOIN attendance_sessions ats ON ats.id = att.attendance_session_id
        WHERE ats.session_date = ? AND att.status = 'absent') AS absent_today,
       (SELECT COUNT(*) FROM attendance att
        JOIN attendance_sessions ats ON ats.id = att.attendance_session_id
        WHERE ats.session_date = ?) AS attendance_marked_today,
       (SELECT COALESCE(SUM(p.amount), 0) FROM payments p
        WHERE p.payment_status = 'success' AND p.payment_date = ?) AS fees_collected_today,
       (SELECT COALESCE(SUM(p.amount), 0) FROM payments p
        WHERE p.payment_status = 'success'
          AND p.payment_date >= DATE_TRUNC('month', ?::date)::date
          AND p.payment_date <= ?) AS fees_collected_month,
       (SELECT COALESCE(SUM(balance), 0) FROM student_fees
        WHERE balance > 0 AND status IN ('unpaid', 'partial')) AS outstanding_fees,
       (SELECT COUNT(*) FROM students
        WHERE admission_date >= DATE_TRUNC('month', ?::date)::date
          AND admission_date <= ?) AS new_admissions,
       (SELECT COUNT(*) FROM admission_enquiries
        WHERE enquiry_date >= DATE_TRUNC('month', ?::date)::date
          AND enquiry_date <= ?) AS new_enquiries,
       (SELECT COUNT(*) FROM examinations
        WHERE start_date >= ? AND status IN ('upcoming', 'scheduled', 'ongoing')) AS upcoming_examinations,
       (SELECT COUNT(*) FROM correction_requests WHERE status = 'pending') AS pending_approvals`,
    [today, today, today, today, today, today, today, today, today, today, today]
  );

  const row = rows[0];
  const marked = Number(row.attendance_marked_today || 0);
  const present = Number(row.present_today || 0);
  return {
    activeStudents: Number(row.active_students || 0),
    activeStaff: Number(row.active_staff || 0),
    attendance: {
      present,
      absent: Number(row.absent_today || 0),
      marked,
      percentage: marked ? Math.round((present / marked) * 100) : 0,
    },
    feesCollectedToday: Number(row.fees_collected_today || 0),
    feesCollectedMonth: Number(row.fees_collected_month || 0),
    outstandingFees: Number(row.outstanding_fees || 0),
    newAdmissions: Number(row.new_admissions || 0),
    newEnquiries: Number(row.new_enquiries || 0),
    upcomingExaminations: Number(row.upcoming_examinations || 0),
    pendingApprovals: Number(row.pending_approvals || 0),
  };
}

module.exports = { getAdminSummary };
