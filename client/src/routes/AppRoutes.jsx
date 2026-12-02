import React, { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import AppShell from '../components/AppShell';
import ProtectedRoute from '../components/ProtectedRoute';
import AuthStatus from '../components/auth/AuthStatus';

const Landing = lazy(() => import('../pages/Landing'));
const LoginPage = lazy(() => import('../pages/LoginPage'));
const RegisterPage = lazy(() => import('../pages/RegisterPage'));
const AuthLoadingPage = lazy(() => import('../pages/AuthLoadingPage'));
const ResetPasswordPage = lazy(() => import('../pages/ResetPasswordPage'));
const OAuthCallbackPage = lazy(() => import('../pages/OAuthCallbackPage'));
const Onboarding = lazy(() => import('../pages/Onboarding'));
const Dashboard = lazy(() => import('../pages/Dashboard'));
const Problems = lazy(() => import('../pages/Problems'));
const Analytics = lazy(() => import('../pages/Analytics'));
const Contests = lazy(() => import('../pages/ContestHub'));
const Goals = lazy(() => import('../pages/Goals'));
const Coach = lazy(() => import('../pages/Coach'));
const Settings = lazy(() => import('../pages/Settings'));
const PublicProfile = lazy(() => import('../pages/PublicProfile'));

export default function AppRoutes() {
  return (
    <Suspense fallback={<AuthStatus title="Loading CodeONE" />}>
      <Routes>
        {/* Public Landing & Marketing */}
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<RegisterPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/auth/loading" element={<AuthLoadingPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/auth/callback" element={<OAuthCallbackPage />} />

        {/* Public Shareable Profile Card */}
        <Route path="/u/:handle" element={<PublicProfile />} />
        <Route path="/profile" element={<Navigate to="/u/karan_cp" replace />} />

        {/* Authenticated Workspace App Shell */}
        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route path="/onboarding" element={<Onboarding />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/problems" element={<Problems />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/contests" element={<Contests />} />
            <Route path="/goals" element={<Goals />} />
            <Route path="/coach" element={<Coach />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
        </Route>

        {/* Catch-all 404 Route */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
