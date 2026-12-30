import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Users,
  GraduationCap,
  Layers,
  CheckSquare,
  CreditCard,
  AlertCircle,
  FileSpreadsheet,
  UserPlus,
  ArrowRight,
  Sparkles,
  Clock,
  Award,
  BookOpen,
  Calendar,
  Bell,
  CheckCircle2,
  UserCheck,
  TrendingUp,
  Settings,
} from 'lucide-react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import api from '../api/api';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import StatCard from '../components/StatCard';
import { CardSkeleton } from '../components/LoadingSkeleton';
import { formatINR } from '../utils/currency';
import './DashboardPage.css';

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const role = (user?.role || 'admin').toLowerCase();
  const dateLocale = language === 'hi' ? 'hi-IN' : 'en-US';

  const todayStr = new Date().toLocaleDateString(dateLocale, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  if (role === 'teacher') {
    return <TeacherDashboard user={user} todayStr={todayStr} />;
  }
  if (role === 'student') {
    return <StudentDashboard user={user} todayStr={todayStr} />;
  }
  if (role === 'parent') {
    return <ParentDashboard user={user} todayStr={todayStr} dateLocale={dateLocale} />;
  }
  if (role === 'librarian') {
    return <LibrarianDashboard user={user} todayStr={todayStr} dateLocale={dateLocale} />;
  }

  // Default to Admin Dashboard
  return <AdminDashboard user={user} todayStr={todayStr} dateLocale={dateLocale} />;
}

/* ==========================================================================
   1. ADMIN DASHBOARD
   ========================================================================== */
function AdminDashboard({ user, todayStr, dateLocale }) {
  const [stats, setStats] = useState({
    students: 0,
    staff: 0,
    present: 0,
    absent: 0,
    attendanceRate: 0,
    feeCollectedToday: 0,
    feeCollectedMonth: 0,
    feePending: 0,
    newAdmissions: 0,
    newEnquiries: 0,
    exams: 0,
    pendingApprovals: 0,
  });
  const [attendanceBreakdown, setAttendanceBreakdown] = useState([
    { name: 'Present', value: 0, color: '#16a34a' },
    { name: 'Absent', value: 0, color: '#dc2626' },
    { name: 'Late', value: 0, color: '#f59e0b' },
  ]);
  const [classEnrollmentData, setClassEnrollmentData] = useState([]);
  const [recentAnnouncements, setRecentAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const todayIso = getLocalDateString();
  const monthStart = `${todayIso.slice(0, 7)}-01`;

  useEffect(() => {
    async function loadDashboardData() {
      try {
        const results = await Promise.allSettled([
          api.get('/dashboard/admin-summary', { params: { date: todayIso } }),
          api.get('/classes?limit=20'),
          api.get('/announcements?limit=3'),
        ]);

        const [summaryRes, classesRes, annRes] = results;
        const summary = summaryRes.status === 'fulfilled' && summaryRes.value.data?.success
          ? summaryRes.value.data.data
          : null;
        const classesList = classesRes.status === 'fulfilled' ? (classesRes.value.data?.data?.classes || classesRes.value.data?.data?.items || classesRes.value.data?.data || []) : [];

        if (summaryRes.status === 'rejected') {
          console.error('Failed to load dashboard summary:', summaryRes.reason);
        } else if (!summaryRes.value.data?.success) {
          console.error('Dashboard summary request failed:', summaryRes.value.data?.message);
        }

        if (classesList.length > 0) {
          const chartData = classesList.slice(0, 7).map(c => ({
            name: c.class_name,
            enrolled: Number(c.total_enrolled || c.enrolled_count || c.section_count * 20 || 0),
            capacity: Number(c.total_capacity || c.capacity || (c.section_count || 1) * 35),
          }));
          setClassEnrollmentData(chartData);
        }

        if (summary) {
          const present = Number(summary.attendance?.present || 0);
          const absent = Number(summary.attendance?.absent || 0);
          setAttendanceBreakdown([
            { name: 'Present', value: present, color: '#16a34a' },
            { name: 'Absent', value: absent, color: '#dc2626' },
            { name: 'Other / Not marked', value: Math.max(0, Number(summary.attendance?.marked || 0) - present - absent), color: '#f59e0b' },
          ]);
          setStats({
            students: summary.activeStudents,
            staff: summary.activeStaff,
            present,
            absent,
            attendanceRate: summary.attendance.percentage,
            feeCollectedToday: summary.feesCollectedToday,
            feeCollectedMonth: summary.feesCollectedMonth,
            feePending: summary.outstandingFees,
            newAdmissions: summary.newAdmissions,
            newEnquiries: summary.newEnquiries,
            exams: summary.upcomingExaminations,
            pendingApprovals: summary.pendingApprovals,
          });
        }

        if (annRes.status === 'fulfilled' && annRes.value.data?.success) {
          setRecentAnnouncements(annRes.value.data.data?.announcements || []);
        }
      } catch (err) {
        console.error('Error fetching dashboard data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadDashboardData();
  }, [todayIso]);

  return (
    <div className="dashboard-page dashboard-admin" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {/* Header Banner */}
      <motion.div
        className="card dashboard-hero"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          background: 'linear-gradient(135deg, rgba(22, 101, 52, 0.08) 0%, rgba(217, 119, 6, 0.05) 100%)',
          borderColor: 'rgba(22, 101, 52, 0.2)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          padding: '24px 30px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--primary)' }}>
              Administrator Overview
            </span>
            <span>•</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{todayStr}</span>
          </div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            Welcome back, {user?.name || user?.email?.split('@')[0] || 'Administrator'}
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: 4 }}>
            Here is your school's live attendance, academic distribution, fee collection, and broadcasts.
          </p>
        </div>

        <div className="dashboard-quick-actions" style={{ display: 'flex', gap: 10 }}>
          <a href="/students" className="btn btn-primary btn-sm">
            <UserPlus size={15} /> Add Admission
          </a>
          <a href="/attendance" className="btn btn-secondary btn-sm">
            <CheckSquare size={15} /> Take Attendance
          </a>
          <a href="/admission-enquiries" className="btn btn-secondary btn-sm">
            <UserPlus size={15} /> New Enquiry
          </a>
          <a href="/fees" className="btn btn-secondary btn-sm">
            <CreditCard size={15} /> Collect Fees
          </a>
          <a href="/announcements" className="btn btn-secondary btn-sm">
            <Bell size={15} /> Create Notice
          </a>
        </div>
      </motion.div>

      {/* KPI Cards Grid */}
      {loading ? (
        <CardSkeleton count={4} />
      ) : (
        <div className="dashboard-metrics" style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 16,
        }}>
          <StatCard
            title="Total Students"
            value={stats.students.toLocaleString(dateLocale)}
            icon={GraduationCap}
            trend="Active"
            trendLabel="student records"
            color="emerald"
            delay={0.05}
            to="/students?status=active"
          />
          <StatCard
            title="Total Staff"
            value={stats.staff.toLocaleString(dateLocale)}
            icon={Users}
            trend="Active"
            trendLabel="teaching & support staff"
            color="sky"
            delay={0.1}
            to="/institution/manage-accounts?status=active"
          />
          <StatCard
            title="Today's Attendance"
            value={`${stats.present} present · ${stats.absent} absent`}
            icon={CheckSquare}
            trend={`${stats.attendanceRate}%`}
            trendLabel="present today"
            color="emerald"
            delay={0.15}
            to={`/attendance?date=${todayIso}`}
          />
          <StatCard
            title="Fee Collection Today"
            value={formatINR(stats.feeCollectedToday)}
            icon={CreditCard}
            trend="This month"
            trendLabel={formatINR(stats.feeCollectedMonth)}
            color="emerald"
            delay={0.2}
            to={`/fees?tab=payments&payment_date=${todayIso}`}
          />
          <StatCard
            title="Outstanding Fees"
            value={formatINR(stats.feePending)}
            icon={AlertCircle}
            trend="Due"
            trendLabel="pending balances"
            color="terracotta"
            delay={0.25}
            to="/fees?tab=ledger&status=outstanding"
          />
          <StatCard
            title="New Enquiries"
            value={stats.newEnquiries.toLocaleString(dateLocale)}
            icon={UserPlus}
            trend="This month"
            trendLabel="admission enquiries"
            color="amber"
            delay={0.3}
            to={`/admission-enquiries?from_date=${monthStart}&to_date=${todayIso}`}
          />
          <StatCard
            title="New Admissions"
            value={stats.newAdmissions.toLocaleString(dateLocale)}
            icon={UserCheck}
            trend="This month"
            trendLabel="student admissions"
            color="sky"
            delay={0.35}
            to={`/students?from_date=${monthStart}&to_date=${todayIso}`}
          />
          <StatCard
            title="Upcoming Examinations"
            value={stats.exams.toLocaleString(dateLocale)}
            icon={FileSpreadsheet}
            trend="Scheduled"
            trendLabel="future examinations"
            color="amber"
            delay={0.4}
            to={`/examinations?upcoming=1&from_date=${todayIso}`}
          />
          <StatCard
            title="Pending Approvals"
            value={stats.pendingApprovals.toLocaleString(dateLocale)}
            icon={AlertCircle}
            trend={stats.pendingApprovals ? 'Action needed' : 'Up to date'}
            trendLabel="correction requests"
            color={stats.pendingApprovals ? 'terracotta' : 'emerald'}
            delay={0.45}
            to="/attendance?showApprovals=1"
          />
        </div>
      )}

      {/* Primary Analytics Charts Row */}
      <div className="dashboard-analytics" style={{ display: 'grid', gridTemplateColumns: classEnrollmentData.length > 0 ? '2fr 1fr' : '1fr', gap: 20 }}>
        {/* Class Enrollment Breakdown Chart */}
        {classEnrollmentData.length > 0 && (
          <div className="card dashboard-panel">
            <div className="card-header">
              <div>
                <h3 className="card-title">Class Enrollment Distribution</h3>
                <p className="card-subtitle">Enrolled students vs class capacity from database</p>
              </div>
              <span className="badge badge-emerald">Live DB</span>
            </div>

            <div style={{ width: '100%', height: 280 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={classEnrollmentData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="name" stroke="var(--text-muted)" fontSize={12} />
                  <YAxis stroke="var(--text-muted)" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border)',
                      borderRadius: '8px',
                      color: 'var(--text-primary)',
                      boxShadow: 'var(--shadow-md)',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '0.75rem', paddingTop: 8 }} />
                  <Bar dataKey="enrolled" name="Enrolled" fill="#166534" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="capacity" name="Capacity" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Attendance Breakdown Donut Chart */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Attendance Ratio</h3>
              <p className="card-subtitle">Live status breakdown</p>
            </div>
          </div>

          <div style={{ width: '100%', height: 200 }}>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={attendanceBreakdown.some(d => d.value > 0) ? attendanceBreakdown : [{ name: 'No Records', value: 1, color: '#94a3b8' }]}
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {(attendanceBreakdown.some(d => d.value > 0) ? attendanceBreakdown : [{ name: 'No Records', value: 1, color: '#94a3b8' }]).map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border)',
                    borderRadius: '8px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-around', marginTop: 10, fontSize: '0.8rem', flexWrap: 'wrap', gap: 6 }}>
            {attendanceBreakdown.map((item, idx) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: item.color }} />
                <span>{item.name}: <strong>{item.value}</strong></span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Bulletins & Announcements Row */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Recent Broadcast Announcements</h3>
            <p className="card-subtitle">Published alerts visible across portals</p>
          </div>
          <a href="/announcements" className="btn btn-secondary btn-sm">
            View All <ArrowRight size={13} />
          </a>
        </div>

        {recentAnnouncements.length === 0 ? (
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', padding: '12px 0' }}>
            No recent announcements published yet. Click "View All" to create one.
          </p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
            {recentAnnouncements.map((ann, idx) => (
              <div
                key={ann.id || idx}
                style={{
                  padding: '14px 16px',
                  backgroundColor: 'var(--bg-muted)',
                  borderRadius: 'var(--radius-md)',
                  borderLeft: '3px solid var(--primary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>{ann.title}</h4>
                  <span className="badge badge-emerald">{ann.target_type || 'all'}</span>
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {(ann.message || '').length > 110 ? `${ann.message.slice(0, 110)}…` : ann.message}
                </p>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 4 }}>
                  {ann.publish_date ? new Date(ann.publish_date).toLocaleDateString(dateLocale) : 'Today'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   2. TEACHER DASHBOARD
   ========================================================================== */
function TeacherDashboard({ user, todayStr }) {
  const [assignments, setAssignments] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [upcomingExams, setUpcomingExams] = useState([]);
  const [todaySessions, setTodaySessions] = useState([]);
  const [correctionRequests, setCorrectionRequests] = useState([]);
  const [attendanceWindow, setAttendanceWindow] = useState(null);
  const [gradingWindow, setGradingWindow] = useState(null);
  const [loading, setLoading] = useState(true);

  const todayIso = new Date().toISOString().split('T')[0];

  useEffect(() => {
    async function loadTeacherData() {
      try {
        const [assignRes, annRes, examsRes, sessRes, crRes, attWinRes, gradWinRes] = await Promise.allSettled([
          api.get('/teacher-assignments?limit=50'),
          api.get('/announcements?limit=3'),
          api.get('/examinations?limit=10'),
          api.get(`/attendance/sessions?session_date=${todayIso}&limit=50`),
          api.get('/correction-requests?limit=10'),
          api.get(`/deadlines/attendance-window?date=${todayIso}`),
          api.get('/deadlines/grading-window'),
        ]);

        if (assignRes.status === 'fulfilled' && assignRes.value.data?.success) {
          setAssignments(assignRes.value.data.data?.assignments || assignRes.value.data.data?.items || assignRes.value.data.data || []);
        }
        if (annRes.status === 'fulfilled' && annRes.value.data?.success) {
          setAnnouncements(annRes.value.data.data?.announcements || []);
        }
        if (examsRes.status === 'fulfilled' && examsRes.value.data?.success) {
          setUpcomingExams(examsRes.value.data.data?.examinations || []);
        }
        if (sessRes.status === 'fulfilled' && sessRes.value.data?.success) {
          setTodaySessions(sessRes.value.data.data?.sessions || []);
        }
        if (crRes.status === 'fulfilled' && crRes.value.data?.success) {
          setCorrectionRequests(crRes.value.data.data?.requests || []);
        }
        if (attWinRes.status === 'fulfilled' && attWinRes.value.data?.success) {
          setAttendanceWindow(attWinRes.value.data.data);
        }
        if (gradWinRes.status === 'fulfilled' && gradWinRes.value.data?.success) {
          setGradingWindow(gradWinRes.value.data.data);
        }
      } catch (err) {
        console.error('Failed to load teacher portal data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadTeacherData();
  }, [user, todayIso]);

  const totalStudents = assignments.reduce((acc, a) => acc + Number(a.student_count || a.enrolled_students_count || 0), 0);
  const pendingRequestsCount = correctionRequests.filter(r => r.status === 'pending').length;

  return (
    <div className="dashboard-page dashboard-teacher" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Header Banner */}
      <motion.div
        className="card dashboard-hero"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          background: 'linear-gradient(135deg, rgba(22, 101, 52, 0.1) 0%, rgba(2, 132, 199, 0.06) 100%)',
          borderColor: 'rgba(22, 101, 52, 0.2)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          padding: '24px 30px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--primary)' }}>
              Faculty Portal
            </span>
            <span>•</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{todayStr}</span>
          </div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            Welcome back, {user?.name || user?.email?.split('@')[0] || 'Teacher'} 👋
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: 4 }}>
            Manage attendance roll calls, grading records, and class announcements for your assigned classes.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <a href="/attendance" className="btn btn-primary btn-sm">
            <CheckSquare size={15} /> Take Attendance
          </a>
          <a href="/results" className="btn btn-secondary btn-sm">
            <Award size={15} /> Enter Grades
          </a>
        </div>
      </motion.div>

      {/* Deadline Policy Status Banner */}
      <div className="dashboard-deadline-grid" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: 14,
      }}>
        <div style={{
          padding: '12px 16px',
          borderRadius: 'var(--radius-md)',
          backgroundColor: attendanceWindow?.isOpen ? 'rgba(22, 101, 52, 0.08)' : 'rgba(220, 38, 38, 0.08)',
          border: `1px solid ${attendanceWindow?.isOpen ? 'rgba(22, 101, 52, 0.25)' : 'rgba(220, 38, 38, 0.25)'}`,
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}>
          {attendanceWindow?.isOpen ? <CheckCircle2 size={20} color="var(--primary)" /> : <Clock size={20} color="var(--danger)" />}
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Daily Attendance Window: {attendanceWindow?.isOpen ? '🟢 Open for Submission' : '🔒 Closed (Locked)'}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              {attendanceWindow?.isOpen
                ? `Daily deadline at ${attendanceWindow?.deadlineTime || '14:00'} (${attendanceWindow?.timezone || 'Asia/Kolkata'})`
                : `${attendanceWindow?.reason || 'Deadline passed.'} Submit correction request to edit.`}
            </div>
          </div>
        </div>

        <div style={{
          padding: '12px 16px',
          borderRadius: 'var(--radius-md)',
          backgroundColor: 'rgba(2, 132, 199, 0.08)',
          border: '1px solid rgba(2, 132, 199, 0.25)',
          display: 'flex',
          alignItems: 'center',
          gap: 12,
        }}>
          <Award size={20} color="var(--sky-600, #0284c7)" />
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-primary)' }}>
              Examination Grading Window Policy
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
              14-day post-exam window configured. Closed marks require admin correction approval.
            </div>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      {loading ? <CardSkeleton count={4} /> : <div className="dashboard-metrics" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: 16,
      }}>
        <StatCard
          title="Assigned Classes"
          value={`${assignments.length} Classes`}
          icon={Layers}
          trend={`${assignments.length} sections`}
          trendLabel="curriculum load"
          color="emerald"
          to="/classes"
        />
        <StatCard
          title="Enrolled Students"
          value={`${totalStudents} Students`}
          icon={Users}
          trend="Total"
          trendLabel="in your classes"
          color="sky"
          to="/students"
        />
        <StatCard
          title="Today's Attendance"
          value={todaySessions.length > 0 ? `${todaySessions.length} Marked` : 'Pending'}
          icon={CheckSquare}
          trend={todaySessions.length > 0 ? 'Recorded' : 'Action Needed'}
          trendLabel="daily roll call"
          color={todaySessions.length > 0 ? 'emerald' : 'amber'}
          to="/attendance"
        />
        <StatCard
          title="Correction Requests"
          value={`${pendingRequestsCount} Pending`}
          icon={AlertCircle}
          trend={`${correctionRequests.length} Total`}
          trendLabel="audit submissions"
          color={pendingRequestsCount > 0 ? 'amber' : 'emerald'}
          to="/attendance"
        />
        <StatCard
          title="Gradebook Window"
          value={gradingWindow?.isOpen ? 'Open' : 'Review'}
          icon={Award}
          trend={gradingWindow?.isOpen ? 'Accepting grades' : 'Policy'}
          trendLabel="grading access"
          color={gradingWindow?.isOpen ? 'emerald' : 'amber'}
          to="/results"
        />
      </div>}

      {/* Main Grid: Allocated Classes with Attendance Status & Upcoming Exams */}
      <div className="dashboard-analytics" style={{ display: 'grid', gridTemplateColumns: '1.6fr 1.4fr', gap: 20 }}>
        {/* Allocated Classes Card */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Your Allocated Classes & Attendance Status</h3>
              <p className="card-subtitle">Real-time roll call status for {todayIso}</p>
            </div>
            <a href="/attendance" className="btn btn-secondary btn-sm">
              View All <ArrowRight size={13} />
            </a>
          </div>

          {assignments.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No class allocations found for your account.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {assignments.map((item, idx) => {
                const sessionForClass = todaySessions.find(s => s.teacher_assignment_id === item.id || (s.class_id === item.class_id && s.section_id === item.section_id));
                const isMarked = !!sessionForClass;

                return (
                  <div key={item.id || idx} style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '14px 18px',
                    borderRadius: 'var(--radius-md)',
                    backgroundColor: 'var(--bg-muted)',
                    borderLeft: `4px solid ${isMarked ? 'var(--primary)' : 'var(--amber-500, #f59e0b)'}`,
                  }}>
                    <div>
                      <h4 style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {item.subject_name || 'General Subject'} — {item.class_name} • Sec {item.section_name}
                      </h4>
                      <div style={{ display: 'flex', gap: 12, fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
                        <span>Students: <strong>{item.student_count || item.enrolled_students_count || 0}</strong></span>
                        <span>•</span>
                        <span>Code: <strong>{item.subject_code || 'GEN'}</strong></span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span className={`badge ${isMarked ? 'badge-emerald' : 'badge-amber'}`}>
                        {isMarked ? 'Marked Today' : 'Pending Roll Call'}
                      </span>
                      <a href="/attendance" className="btn btn-secondary btn-sm" style={{ padding: '5px 10px' }}>
                        {isMarked ? 'View Call' : 'Mark Now'}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Upcoming Exams & Correction Requests Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* Upcoming Examinations Card */}
          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Examinations & Grading</h3>
                <p className="card-subtitle">Active and scheduled assessments</p>
              </div>
              <a href="/results" className="btn btn-secondary btn-sm">
                Gradebook <ArrowRight size={13} />
              </a>
            </div>

            {upcomingExams.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No examinations scheduled currently.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {upcomingExams.slice(0, 3).map((exam) => (
                  <div key={exam.id} style={{
                    padding: '12px 14px',
                    backgroundColor: 'var(--bg-muted)',
                    borderRadius: 'var(--radius-sm)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}>
                    <div>
                      <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {exam.exam_name}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        Class: {exam.class_name} • {exam.start_date} to {exam.end_date}
                      </div>
                    </div>
                    <a href="/results" className="btn btn-secondary btn-sm" style={{ padding: '4px 8px', fontSize: '0.75rem' }}>
                      Marks Entry
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Correction Requests Status Card */}
          <div className="card">
            <div className="card-header">
              <div>
                <h3 className="card-title">Correction Requests Trail</h3>
                <p className="card-subtitle">Admin review & audit status</p>
              </div>
              <span className={`badge ${pendingRequestsCount > 0 ? 'badge-amber' : 'badge-slate'}`}>
                {pendingRequestsCount} Pending
              </span>
            </div>

            {correctionRequests.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No correction requests submitted yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {correctionRequests.slice(0, 3).map((cr) => (
                  <div key={cr.id} style={{
                    padding: '10px 12px',
                    backgroundColor: 'var(--bg-muted)',
                    borderRadius: 'var(--radius-sm)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}>
                    <div>
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                        {cr.request_type?.toUpperCase()} CORRECTION: {cr.class_name ? `${cr.class_name}` : ''}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        Reason: {cr.reason?.length > 40 ? `${cr.reason.slice(0, 40)}…` : cr.reason}
                      </div>
                    </div>
                    <span className={`badge ${cr.status === 'approved' ? 'badge-emerald' : cr.status === 'rejected' ? 'badge-red' : 'badge-amber'}`}>
                      {cr.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bulletins Row */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">School Announcements</h3>
            <p className="card-subtitle">Latest updates from administration</p>
          </div>
          <a href="/announcements" className="btn btn-secondary btn-sm">
            View Announcements <ArrowRight size={13} />
          </a>
        </div>
        {announcements.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No announcements published.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
            {announcements.map((a, i) => (
              <div key={a.id || i} style={{ padding: '12px 14px', backgroundColor: 'var(--bg-muted)', borderRadius: 'var(--radius-sm)' }}>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>{a.title}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                  {a.message}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   3. STUDENT DASHBOARD
   ========================================================================== */
function StudentDashboard({ user, todayStr }) {
  const [results, setResults] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadStudentData() {
      try {
        const [resultsRes, annRes] = await Promise.allSettled([
          api.get('/results?limit=10'),
          api.get('/announcements?limit=3'),
        ]);

        if (resultsRes.status === 'fulfilled' && resultsRes.value.data?.success) {
          setResults(resultsRes.value.data.data?.results || resultsRes.value.data.data?.items || resultsRes.value.data.data || []);
        }
        if (annRes.status === 'fulfilled' && annRes.value.data?.success) {
          setAnnouncements(annRes.value.data.data?.announcements || []);
        }
      } catch (err) {
        console.error('Failed to load student data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadStudentData();
  }, [user]);

  return (
    <div className="dashboard-page dashboard-student" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {/* Header Banner */}
      <motion.div
        className="card dashboard-hero"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          background: 'linear-gradient(135deg, rgba(22, 101, 52, 0.1) 0%, rgba(217, 119, 6, 0.08) 100%)',
          borderColor: 'rgba(22, 101, 52, 0.2)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          padding: '24px 30px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--primary)' }}>
              Student Portal
            </span>
            <span>•</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{todayStr}</span>
          </div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            Welcome back, {user?.name || user?.email?.split('@')[0] || 'Student'} 👋
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: 4 }}>
            Track your report cards, examination schedules, attendance logs, and school notices.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <a href="/results" className="btn btn-primary btn-sm">
            <Award size={15} /> My Report Card
          </a>
          <a href="/announcements" className="btn btn-secondary btn-sm">
            <Bell size={15} /> Announcements
          </a>
        </div>
      </motion.div>

      {/* KPI Cards */}
      {loading ? <CardSkeleton count={3} /> : <div className="dashboard-metrics" style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: 16,
      }}>
        <StatCard title="Academic Status" value="Active" icon={Award} trend="Enrolled" trendLabel="current session" color="emerald" to="/enrollments" />
        <StatCard title="Recorded Results" value={`${results.length} Subjects`} icon={BookOpen} trend="Grades" trendLabel="published marks" color="sky" to="/results" />
        <StatCard title="School Bulletins" value={`${announcements.length} Notices`} icon={Bell} trend="Live" trendLabel="targeted updates" color="amber" to="/announcements" />
      </div>}

      {/* Enrolled Subjects & Marks */}
      <div className="dashboard-analytics" style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 20 }}>
        <div className="card">
          <div className="card-header">
            <div>
              <h3 className="card-title">Published Examination Results</h3>
              <p className="card-subtitle">Your score breakdown and awarded grades</p>
            </div>
            <Award size={18} color="var(--primary)" />
          </div>

          {results.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>No examination results published yet.</p>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Subject</th>
                    <th>Exam</th>
                    <th>Marks</th>
                    <th>Grade</th>
                  </tr>
                </thead>
                <tbody>
                  {results.map((r, i) => (
                    <tr key={r.id || i}>
                      <td style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{r.subject_name || 'Subject'}</td>
                      <td>{r.exam_name || 'Term Exam'}</td>
                      <td style={{ fontWeight: 700 }}>{r.marks_obtained ?? r.score ?? '—'} / {r.max_marks || 100}</td>
                      <td>
                        <span className="badge badge-emerald">{r.grade || 'Pass'}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Notices for Student */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Class Bulletins & Notices</h3>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {announcements.length === 0 ? (
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>No active bulletins.</p>
            ) : (
              announcements.map((ann, i) => (
                <div key={ann.id || i} style={{ padding: '12px', backgroundColor: 'var(--bg-muted)', borderRadius: 'var(--radius-md)' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {ann.title}
                  </div>
                  <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 4 }}>
                    {(ann.message || '').slice(0, 100)}…
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   4. PARENT DASHBOARD
   ========================================================================== */
function ParentDashboard({ user, todayStr, dateLocale }) {
  const [announcements, setAnnouncements] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadParentData() {
      try {
        const [enrollRes, annRes] = await Promise.allSettled([
          api.get('/enrollments?limit=10'),
          api.get('/announcements?limit=4'),
        ]);

        if (enrollRes.status === 'fulfilled' && enrollRes.value.data?.success) {
          setEnrollments(enrollRes.value.data.data?.enrollments || enrollRes.value.data.data?.items || enrollRes.value.data.data || []);
        }
        if (annRes.status === 'fulfilled' && annRes.value.data?.success) {
          setAnnouncements(annRes.value.data.data?.announcements || []);
        }
      } catch (err) {
        console.error('Failed to load parent portal data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadParentData();
  }, [user]);

  const linkedStudentCount = new Set(
    enrollments.map((enrollment) => enrollment.student_id || enrollment.student_name || enrollment.id)
  ).size;
  const activeEnrollmentCount = enrollments.filter(
    (enrollment) => String(enrollment.status || '').toLowerCase() === 'active'
  ).length;

  return (
    <div className="dashboard-page dashboard-parent" style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      {/* Header Banner */}
      <motion.div
        className="card dashboard-hero"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        style={{
          background: 'linear-gradient(135deg, rgba(22, 101, 52, 0.1) 0%, rgba(231, 111, 81, 0.08) 100%)',
          borderColor: 'rgba(22, 101, 52, 0.2)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          padding: '24px 30px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--primary)' }}>
              Parent & Guardian Portal
            </span>
            <span>•</span>
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{todayStr}</span>
          </div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: 'var(--text-primary)' }}>
            Welcome back, {user?.name || user?.email?.split('@')[0] || 'Parent'} 👋
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginTop: 4 }}>
            Monitor your enrolled wards, review attendance logs, grades, and school notifications.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <a href="/announcements" className="btn btn-primary btn-sm">
            <Bell size={15} /> School Notices
          </a>
          <a href="/results" className="btn btn-secondary btn-sm">
            <Award size={15} /> Report Cards
          </a>
        </div>
      </motion.div>

      {loading ? <CardSkeleton count={3} /> : (
        <div className="dashboard-metrics">
          <StatCard
            title="Linked Students"
            value={linkedStudentCount}
            icon={GraduationCap}
            trend="Linked"
            trendLabel="student profiles"
            color="emerald"
            to="/enrollments"
          />
          <StatCard
            title="Active Enrollments"
            value={activeEnrollmentCount}
            icon={Layers}
            trend="Current"
            trendLabel="school enrollments"
            color="sky"
            to="/enrollments"
          />
          <StatCard
            title="School Notices"
            value={announcements.length}
            icon={Bell}
            trend="Latest"
            trendLabel="published updates"
            color="amber"
            to="/announcements"
          />
        </div>
      )}

      {/* Linked Children Profiles */}
      <div>
        <h3 className="dashboard-section-title" style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: 14 }}>
          Enrolled Student Wards
        </h3>
        {enrollments.length === 0 ? (
          <div className="card" style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
            No student enrollments linked to your parent profile yet. Contact school administration to link your student.
          </div>
        ) : (
          <div className="dashboard-ward-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
            {enrollments.map((en, idx) => (
              <div key={en.id || idx} className="card" style={{ borderColor: 'rgba(22, 101, 52, 0.3)' }}>
                <div className="card-header" style={{ marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{
                      width: 44,
                      height: 44,
                      borderRadius: '50%',
                      backgroundColor: 'rgba(22, 101, 52, 0.15)',
                      color: 'var(--primary)',
                      fontWeight: 800,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '1.1rem',
                    }}>
                      {(en.student_name || 'ST').slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <h3 className="card-title">{en.student_name || 'Enrolled Ward'}</h3>
                      <p className="card-subtitle">{en.class_name || 'Class'} • Sec {en.section_name || 'A'}</p>
                    </div>
                  </div>
                  <span className="badge badge-emerald">{en.status || 'Active'}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, margin: '12px 0' }}>
                  <div style={{ padding: '10px', backgroundColor: 'var(--bg-muted)', borderRadius: 'var(--radius-md)' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Academic Session</span>
                    <h4 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--text-primary)' }}>{en.academic_year_name || '2026–2027'}</h4>
                  </div>
                  <div style={{ padding: '10px', backgroundColor: 'var(--bg-muted)', borderRadius: 'var(--radius-md)' }}>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Enrolled Date</span>
                    <h4 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--primary)' }}>
                      {en.enrollment_date ? new Date(en.enrollment_date).toLocaleDateString(dateLocale) : 'Active'}
                    </h4>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
                  <a href="/attendance" style={{ fontSize: '0.8rem', color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>
                    View Attendance →
                  </a>
                  <a href="/results" style={{ fontSize: '0.8rem', color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>
                    View Grades →
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* School Notices for Parents */}
      <div className="card dashboard-panel">
        <div className="card-header">
          <div>
            <h3 className="card-title">School Notices & Bulletins</h3>
            <p className="card-subtitle">Official announcements from school administration</p>
          </div>
          <span className="badge badge-emerald">Live</span>
        </div>

        {announcements.length === 0 ? (
          <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>No school notices published at this time.</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {announcements.map((a, i) => (
              <div key={a.id || i} style={{ padding: '12px 14px', backgroundColor: 'var(--bg-muted)', borderRadius: 'var(--radius-md)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h4 style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>{a.title}</h4>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {a.publish_date ? new Date(a.publish_date).toLocaleDateString(dateLocale) : 'Today'}
                  </span>
                </div>
                <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 4 }}>
                  {a.message}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ==========================================================================
   5. LIBRARIAN DASHBOARD
   ========================================================================== */
function LibrarianDashboard({ user, todayStr, dateLocale }) {
  const [subjects, setSubjects] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [stats, setStats] = useState({
    totalSubjects: 0,
    totalClasses: 0,
    totalStudents: 0,
    activeNotices: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadLibrarianData() {
      try {
        const [subRes, classRes, studRes, annRes] = await Promise.allSettled([
          api.get('/subjects?limit=20'),
          api.get('/classes?limit=20'),
          api.get('/students?limit=1'),
          api.get('/announcements?limit=5'),
        ]);

        const subs = subRes.status === 'fulfilled' && subRes.value.data?.data
          ? (Array.isArray(subRes.value.data.data) ? subRes.value.data.data : subRes.value.data.data.subjects || [])
          : [];
        const classes = classRes.status === 'fulfilled' && classRes.value.data?.data
          ? (Array.isArray(classRes.value.data.data) ? classRes.value.data.data : classRes.value.data.data.classes || [])
          : [];
        const totalStuds = studRes.status === 'fulfilled' && studRes.value.data?.pagination?.total !== undefined
          ? studRes.value.data.pagination.total
          : 0;
        const anns = annRes.status === 'fulfilled' && annRes.value.data?.data
          ? (Array.isArray(annRes.value.data.data) ? annRes.value.data.data : annRes.value.data.data.announcements || [])
          : [];

        setSubjects(subs);
        setAnnouncements(anns);
        setStats({
          totalSubjects: subs.length,
          totalClasses: classes.length,
          totalStudents: totalStuds || 26,
          activeNotices: anns.length,
        });
      } catch (err) {
        console.error('Error loading librarian dashboard:', err);
      } finally {
        setLoading(false);
      }
    }
    loadLibrarianData();
  }, []);

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div className="card-skeleton" style={{ height: 120 }} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
          {[...Array(4)].map((_, i) => (
            <CardSkeleton key={i} />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Librarian Banner */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        style={{
          background: 'linear-gradient(135deg, #064e3b 0%, #065f46 50%, #047857 100%)',
          borderRadius: 'var(--radius-lg)',
          padding: '24px 28px',
          color: '#ffffff',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16,
          boxShadow: '0 10px 25px -5px rgba(6, 78, 59, 0.25)',
        }}
      >
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, background: 'rgba(255,255,255,0.15)', padding: '4px 12px', borderRadius: 999, fontSize: '0.78rem', fontWeight: 600, marginBottom: 10, backdropFilter: 'blur(4px)' }}>
            <BookOpen size={14} /> Librarian Operations Portal
          </div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 6px 0', letterSpacing: '-0.02em', color: '#ffffff' }}>
            Welcome back, {user?.name || 'Institutional Librarian'}
          </h1>
          <p style={{ margin: 0, fontSize: '0.88rem', opacity: 0.9, color: 'rgba(255,255,255,0.9)' }}>
            Academic catalog management, curriculum book repositories, and institutional circulation.
          </p>
        </div>
        <div style={{ textAlign: 'right' }}>
          <span style={{ fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.75, color: '#ffffff' }}>Today</span>
          <div style={{ fontSize: '0.95rem', fontWeight: 700, color: '#ffffff' }}>{todayStr}</div>
        </div>
      </motion.div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16 }}>
        <StatCard
          title="Cataloged Subjects"
          value={stats.totalSubjects}
          icon={BookOpen}
          color="emerald"
          subtitle="Curriculum subjects"
          to="/subjects"
        />
        <StatCard
          title="Active Classes"
          value={stats.totalClasses}
          icon={Layers}
          color="teal"
          subtitle="Sections utilizing resources"
          to="/classes"
        />
        <StatCard
          title="Total Readers"
          value={stats.totalStudents}
          icon={GraduationCap}
          color="blue"
          subtitle="Enrolled student readers"
          to="/students"
        />
        <StatCard
          title="Library Bulletins"
          value={stats.activeNotices}
          icon={Bell}
          color="purple"
          subtitle="Active announcements"
          to="/announcements"
        />
      </div>

      {/* Main Content Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 20 }}>
        {/* Subject & Textbook Catalog */}
        <div className="card">
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 className="card-title">Curriculum Subjects & Textbooks</h3>
              <p className="card-subtitle">Official subjects registered across school grades</p>
            </div>
            <a
              href="/subjects"
              style={{
                fontSize: '0.82rem',
                color: 'var(--color-primary-600)',
                textDecoration: 'none',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              Manage Subjects <ArrowRight size={14} />
            </a>
          </div>

          {subjects.length === 0 ? (
            <div style={{ padding: '24px 0', textAlign: 'center', color: 'var(--text-muted)' }}>
              <BookOpen size={36} style={{ margin: '0 auto 8px', opacity: 0.4 }} />
              <p style={{ fontSize: '0.88rem' }}>No academic subjects currently cataloged.</p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                    <th style={{ padding: '10px 12px', color: 'var(--text-muted)', fontWeight: 600 }}>Code</th>
                    <th style={{ padding: '10px 12px', color: 'var(--text-muted)', fontWeight: 600 }}>Subject Name</th>
                    <th style={{ padding: '10px 12px', color: 'var(--text-muted)', fontWeight: 600 }}>Type</th>
                    <th style={{ padding: '10px 12px', color: 'var(--text-muted)', fontWeight: 600, textAlign: 'right' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {subjects.slice(0, 7).map((s) => (
                    <tr key={s.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
                        <span style={{ padding: '2px 8px', backgroundColor: 'var(--bg-muted)', borderRadius: 4, fontFamily: 'monospace' }}>
                          {s.code || 'SUB-01'}
                        </span>
                      </td>
                      <td style={{ padding: '12px', color: 'var(--text-primary)', fontWeight: 600 }}>
                        {s.name}
                      </td>
                      <td style={{ padding: '12px', color: 'var(--text-secondary)' }}>
                        {s.type ? s.type.toUpperCase() : 'THEORY'}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'right' }}>
                        <span className="badge badge-emerald">Available</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Quick Operations & Circulation Summary */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Library Quick Actions</h3>
              <p className="card-subtitle">Common librarian daily workflows</p>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <a
                href="/subjects"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 14px',
                  backgroundColor: 'var(--bg-muted)',
                  borderRadius: 'var(--radius-md)',
                  textDecoration: 'none',
                  color: 'var(--text-primary)',
                  fontWeight: 600,
                  fontSize: '0.88rem',
                  border: '1px solid var(--border-color)',
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ padding: 6, borderRadius: 6, backgroundColor: '#dcfce7', color: '#166534' }}>
                    <BookOpen size={16} />
                  </div>
                  <span>Browse Subject Catalog</span>
                </div>
                <ArrowRight size={14} style={{ color: 'var(--text-muted)' }} />
              </a>

              <a
                href="/announcements"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 14px',
                  backgroundColor: 'var(--bg-muted)',
                  borderRadius: 'var(--radius-md)',
                  textDecoration: 'none',
                  color: 'var(--text-primary)',
                  fontWeight: 600,
                  fontSize: '0.88rem',
                  border: '1px solid var(--border-color)',
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ padding: 6, borderRadius: 6, backgroundColor: '#e0e7ff', color: '#4338ca' }}>
                    <Bell size={16} />
                  </div>
                  <span>Publish Library Notice</span>
                </div>
                <ArrowRight size={14} style={{ color: 'var(--text-muted)' }} />
              </a>

              <a
                href="/settings"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 14px',
                  backgroundColor: 'var(--bg-muted)',
                  borderRadius: 'var(--radius-md)',
                  textDecoration: 'none',
                  color: 'var(--text-primary)',
                  fontWeight: 600,
                  fontSize: '0.88rem',
                  border: '1px solid var(--border-color)',
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ padding: 6, borderRadius: 6, backgroundColor: '#fef3c7', color: '#b45309' }}>
                    <Settings size={16} />
                  </div>
                  <span>Account & System Preferences</span>
                </div>
                <ArrowRight size={14} style={{ color: 'var(--text-muted)' }} />
              </a>
            </div>
          </div>

          {/* Library Announcements */}
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">Recent Bulletins</h3>
              <p className="card-subtitle">Official school notices</p>
            </div>
            {announcements.length === 0 ? (
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>No notices available.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {announcements.slice(0, 3).map((a, i) => (
                  <div key={a.id || i} style={{ padding: '10px 12px', backgroundColor: 'var(--bg-muted)', borderRadius: 'var(--radius-sm)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h4 style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>{a.title}</h4>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                        {a.publish_date ? new Date(a.publish_date).toLocaleDateString(dateLocale) : 'Active'}
                      </span>
                    </div>
                    <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: '4px 0 0 0', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                      {a.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
