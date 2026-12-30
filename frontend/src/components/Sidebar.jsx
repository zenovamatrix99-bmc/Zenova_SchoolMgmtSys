import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useMobileSidebar } from '../context/MobileSidebarContext';
import { useLanguage } from '../context/LanguageContext';
import {
  LayoutDashboard,
  GraduationCap,
  Users,
  UserCheck,
  UserPlus,
  Calendar,
  Clock3,
  Layers,
  BookOpen,
  ClipboardList,
  CheckSquare,
  FileSpreadsheet,
  Award,
  CreditCard,
  Bell,
  Settings,
  LogOut,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Building2,
  Building,
  Bus,
  ChartNoAxesCombined,
  KeyRound,
  Upload,
} from 'lucide-react';

const NAV_GROUPS = [
  {
    group: 'Dashboard',
    items: [
      { path: '/', label: 'Overview', icon: LayoutDashboard, exact: true },
    ],
  },
  {
    group: 'Academic Setup',
    items: [
      { path: '/academic-years', label: 'Academic Years', icon: Calendar },
      { path: '/school-timing', label: 'School Timing', icon: Clock3 },
      { path: '/classes', label: 'Classes & Sections', icon: Layers },
      { path: '/subjects', label: 'Subjects', icon: BookOpen },
      { path: '/class-subject-mapping', label: 'Class & Subject Mapping', icon: ClipboardList },
    ],
  },
  {
    group: 'Student Management',
    items: [
      { path: '/students', label: 'Students', icon: GraduationCap },
      { path: '/students/bulk-upload', label: 'Student Bulk Upload', icon: Upload },
      { path: '/parents', label: 'Parents & Guardians', icon: UserCheck },
      { path: '/enrollments', label: 'Enrollments', icon: ClipboardList },
      { path: '/admission-enquiries', label: 'Admission Enquiries', icon: UserPlus },
      { path: '/account-requests', label: 'Account Requests', icon: KeyRound },
    ],
  },
  {
    group: 'Staff Management',
    items: [
      { path: '/teachers', label: 'Teachers', icon: Users },
      { path: '/teacher-rosters', label: 'Teacher Rosters', icon: ClipboardList },
      { path: '/departments', label: 'Faculty Departments', icon: Building },
      { path: '/institution/manage-accounts', label: 'Staff Accounts', icon: Building2 },
    ],
  },
  {
    group: 'Academic Operations',
    items: [
      { path: '/homework', label: 'Homework', icon: ClipboardList },
      { path: '/attendance', label: 'Attendance', icon: CheckSquare },
      { path: '/examinations', label: 'Examinations', icon: FileSpreadsheet },
      { path: '/results', label: 'Results & Grades', icon: Award },
    ],
  },
  {
    group: 'Finance & Accounts',
    items: [
      { path: '/fees', label: 'Fee Management', icon: CreditCard },
    ],
  },
  {
    group: 'Communication',
    items: [
      { path: '/announcements', label: 'Announcements', icon: Bell },
    ],
  },
  {
    group: 'Transport & Facilities',
    items: [
      { label: 'Coming soon', icon: Bus, placeholder: true },
    ],
  },
  {
    group: 'Reports & Analytics',
    items: [
      { label: 'Coming soon', icon: ChartNoAxesCombined, placeholder: true },
    ],
  },
  {
    group: 'System Settings',
    items: [
      { path: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ROLE_PERMISSIONS = {
  admin: null,
  teacher: ['Overview', 'Students', 'Classes & Sections', 'Subjects', 'Homework', 'Attendance', 'Examinations', 'Results & Grades', 'Announcements'],
  student: ['Overview', 'Enrollments', 'Homework', 'Attendance', 'Results & Grades', 'Announcements'],
  parent: ['Overview', 'Attendance', 'Results & Grades', 'Fee Management', 'Announcements'],
  librarian: ['Overview', 'Subjects', 'Announcements', 'Settings'],
};

export default function Sidebar() {
  const { user, logout } = useAuth();
  const { open, close } = useMobileSidebar();
  const { t } = useLanguage();
  const [collapsed, setCollapsed] = useState(false);

  const role = user?.role || 'admin';
  const allowed = ROLE_PERMISSIONS[role];
  const filteredGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => {
      if (item.placeholder) return role === 'admin';
      return !allowed || allowed.includes(item.label);
    }),
  })).filter((group) => group.items.length > 0);

  const handleNavClick = () => close();

  return (
    <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${open ? 'mobile-open' : ''}`}>
      <div className="sidebar-header">
        <NavLink to="/" className="sidebar-brand" onClick={handleNavClick}>
          <div className="brand-icon-box">
            <ShieldCheck size={22} />
          </div>
          {!collapsed && (
            <div className="brand-info">
              <span className="brand-title">EduManage</span>
              <span className="brand-subtitle">{t('School System')}</span>
            </div>
          )}
        </NavLink>

        <button
          type="button"
          className="icon-btn btn-sm"
          onClick={() => setCollapsed((previous) => !previous)}
          title={t(collapsed ? 'Expand sidebar' : 'Collapse sidebar')}
          aria-label={t(collapsed ? 'Expand sidebar' : 'Collapse sidebar')}
          style={{ width: 28, height: 28, flexShrink: 0 }}
        >
          {collapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
        </button>
      </div>

      {!collapsed && user && (
        <div className="sidebar-user">
          <div className="sidebar-user-avatar">
            {user?.name?.charAt(0)?.toUpperCase() || 'A'}
          </div>
          <div className="sidebar-user-info">
            <div className="sidebar-user-name">{user?.name || 'Administrator'}</div>
            <div className="sidebar-user-role">{t(user?.role || 'admin')}</div>
          </div>
        </div>
      )}

      <nav className="sidebar-nav" aria-label="Main navigation">
        {filteredGroups.map(({ group, items }) => (
          <div key={group} className="nav-group">
            {!collapsed && <div className="nav-group-title">{t(group)}</div>}
            {items.map(({ path, label, icon: Icon, exact, placeholder }) => (
              placeholder ? (
                <div
                  key={group}
                  className="nav-link nav-link-disabled"
                  aria-disabled="true"
                  title={collapsed
                    ? `${t(group)}: ${t(label)}`
                    : `${t(group)} ${t('module is not available yet')}`}
                >
                  <Icon className="nav-icon" />
                  {!collapsed && <span>{t(label)}</span>}
                </div>
              ) : (
                <NavLink
                  key={path}
                  to={path}
                  end={exact}
                  className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                  title={collapsed ? t(label) : undefined}
                  onClick={handleNavClick}
                >
                  <Icon className="nav-icon" />
                  {!collapsed && <span>{t(label)}</span>}
                </NavLink>
              )
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <button
          type="button"
          className="nav-link"
          onClick={logout}
          style={{ width: '100%', border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--danger)' }}
          title={collapsed ? t('Sign Out') : undefined}
        >
          <LogOut className="nav-icon" />
          {!collapsed && <span>{t('Sign Out')}</span>}
        </button>
      </div>
    </aside>
  );
}
