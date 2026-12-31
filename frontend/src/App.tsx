import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './layouts/Layout';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import PlannerPage from './pages/PlannerPage';
import SyllabusPage from './pages/SyllabusPage';
import DailyExamPage from './pages/DailyExamPage';
import ModelTestsPage from './pages/ModelTestsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import AssistantPage from './pages/AssistantPage';
import JobsPage from './pages/JobsPage';
import ApplicationsPage from './pages/ApplicationsPage';
import CalendarPage from './pages/CalendarPage';
import MaterialsPage from './pages/MaterialsPage';
import SettingsPage from './pages/SettingsPage';
import TimerPage from './pages/TimerPage';
import AdminExamsPage from './pages/AdminExamsPage';

function Protected({ children }: { children: React.ReactElement }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen flex items-center justify-center text-slate-500">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/" element={<Protected><Layout /></Protected>}>
        <Route index element={<DashboardPage />} />
        <Route path="planner" element={<PlannerPage />} />
        <Route path="syllabus" element={<SyllabusPage />} />
        <Route path="daily-learning" element={<PlannerPage />} />
        <Route path="exams" element={<DailyExamPage />} />
        <Route path="exams/:examId" element={<DailyExamPage />} />
        <Route path="exams/:examId/review" element={<DailyExamPage />} />
        <Route path="model-tests" element={<ModelTestsPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="assistant" element={<AssistantPage />} />
        <Route path="jobs" element={<JobsPage />} />
        <Route path="applications" element={<ApplicationsPage />} />
        <Route path="calendar" element={<CalendarPage />} />
        <Route path="materials" element={<MaterialsPage />} />
        <Route path="timer" element={<TimerPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="admin/exams" element={<AdminExamsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
