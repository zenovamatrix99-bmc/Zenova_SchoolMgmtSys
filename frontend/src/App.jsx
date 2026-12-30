import { useEffect } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { BrowserRouter, Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LanguageProvider } from './context/LanguageContext';
import { ToastProvider } from './context/ToastContext';
import PrivateRoute from './components/PrivateRoute';
import Layout from './components/Layout';

import PublicLandingPage from './pages/PublicLandingPage';
import LoginPage from './pages/LoginPage';
import AccountPasswordPage from './pages/AccountPasswordPage';
import AccessRequestsPage from './pages/AccessRequestsPage';
import ForcedPasswordChangePage from './pages/ForcedPasswordChangePage';
import DashboardPage from './pages/DashboardPage';
import StudentsPage from './pages/StudentsPage';
import StudentBulkUploadPage from './pages/StudentBulkUploadPage';
import TeachersPage from './pages/TeachersPage';
import DepartmentsPage from './pages/DepartmentsPage';
import ParentsPage from './pages/ParentsPage';
import AcademicYearsPage from './pages/AcademicYearsPage';
import SchoolTimingPage from './pages/SchoolTimingPage';
import ClassesPage from './pages/ClassesPage';
import SubjectsPage from './pages/SubjectsPage';
import ClassSubjectMappingPage from './pages/ClassSubjectMappingPage';
import EnrollmentsPage from './pages/EnrollmentsPage';
import AttendancePage from './pages/AttendancePage';
import ExaminationsPage from './pages/ExaminationsPage';
import ResultsPage from './pages/ResultsPage';
import FeesPage from './pages/FeesPage';
import AnnouncementsPage from './pages/AnnouncementsPage';
import SettingsPage from './pages/SettingsPage';
import InstitutionManagementPage from './pages/InstitutionManagementPage';
import AdmissionEnquiriesPage from './pages/AdmissionEnquiriesPage';
import TeacherRosterPage from './pages/TeacherRosterPage';
import HomeworkPage from './pages/HomeworkPage';

import './App.css';

function AndroidBackButtonHandler() {
  const navigate = useNavigate();

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined;

    let listener;
    let isMounted = true;

    CapacitorApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) {
        navigate(-1);
        return;
      }

      if (window.confirm('Do you want to exit EduManage?')) {
        CapacitorApp.exitApp();
      }
    })
      .then((registeredListener) => {
        if (isMounted) {
          listener = registeredListener;
        } else {
          registeredListener.remove();
        }
      })
      .catch((error) => {
        console.error('Failed to register Android back button handler:', error);
      });

    return () => {
      isMounted = false;
      listener?.remove();
    };
  }, [navigate]);

  return null;
}

function HomeRoute() {
  const { isAuthenticated, user } = useAuth();
  if (isAuthenticated && user?.mustChangePassword) return <Navigate to="/change-password" replace />;
  return isAuthenticated ? <Layout><DashboardPage /></Layout> : <PublicLandingPage />;
}

function AdminRoute({ children }) {
  const { role } = useAuth();
  return role?.toLowerCase() === 'admin' ? children : <Navigate to="/" replace />;
}

export default function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <AndroidBackButtonHandler />
              <Routes>
                <Route path="/" element={<HomeRoute />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/account/setup" element={<AccountPasswordPage />} />
                <Route path="/account/reset" element={<AccountPasswordPage />} />
                <Route path="/change-password" element={<ForcedPasswordChangePage />} />
                <Route path="/institution/manage-accounts" element={<InstitutionManagementPage />} />

                <Route element={<PrivateRoute />}>
                  <Route path="/students/bulk-upload" element={<AdminRoute><Layout><StudentBulkUploadPage /></Layout></AdminRoute>} />
                  <Route path="/students" element={<Layout><StudentsPage /></Layout>} />
                  <Route path="/teachers" element={<Layout><TeachersPage /></Layout>} />
                  <Route path="/teacher-rosters" element={<AdminRoute><Layout><TeacherRosterPage /></Layout></AdminRoute>} />
                  <Route path="/departments" element={<AdminRoute><Layout><DepartmentsPage /></Layout></AdminRoute>} />
                  <Route path="/parents" element={<Layout><ParentsPage /></Layout>} />
                  <Route path="/academic-years" element={<Layout><AcademicYearsPage /></Layout>} />
                  <Route path="/school-timing" element={<Layout><SchoolTimingPage /></Layout>} />
                  <Route path="/classes" element={<Layout><ClassesPage /></Layout>} />
                  <Route path="/subjects" element={<Layout><SubjectsPage /></Layout>} />
                  <Route path="/class-subject-mapping" element={<Layout><ClassSubjectMappingPage /></Layout>} />
                  <Route path="/enrollments" element={<Layout><EnrollmentsPage /></Layout>} />
                  <Route path="/admission-enquiries" element={<AdminRoute><Layout><AdmissionEnquiriesPage /></Layout></AdminRoute>} />
                  <Route path="/account-requests" element={<AdminRoute><Layout><AccessRequestsPage /></Layout></AdminRoute>} />
                  <Route path="/attendance" element={<Layout><AttendancePage /></Layout>} />
                  <Route path="/homework" element={<Layout><HomeworkPage /></Layout>} />
                  <Route path="/examinations" element={<Layout><ExaminationsPage /></Layout>} />
                  <Route path="/results" element={<Layout><ResultsPage /></Layout>} />
                  <Route path="/fees" element={<Layout><FeesPage /></Layout>} />
                  <Route path="/announcements" element={<Layout><AnnouncementsPage /></Layout>} />
                  <Route path="/settings" element={<Layout><SettingsPage /></Layout>} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}
