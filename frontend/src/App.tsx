import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { Layout } from './components/Layout';
import { LandingPage } from './pages/LandingPage';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { ExplorePage } from './pages/ExplorePage';
import { AIGeneratorPage } from './pages/AIGeneratorPage';
import { QuizBuilderPage } from './pages/QuizBuilderPage';
import { QuizPlayerPage } from './pages/QuizPlayerPage';
import { ResultsPage } from './pages/ResultsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { BadgesPage } from './pages/BadgesPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { MultiplayerPage } from './pages/MultiplayerPage';
import { RevisionPage } from './pages/RevisionPage';
import { HistoryPage } from './pages/HistoryPage';
import { ProfileSettingsPage } from './pages/ProfileSettingsPage';
import { AdminPage } from './pages/AdminPage';

function ProtectedShell({
  children,
  adminOnly = false,
}: {
  children: React.ReactNode;
  adminOnly?: boolean;
}) {
  const { user, loadingAuth } = useApp();
  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-[#0B1020] flex items-center justify-center text-slate-300 text-sm">
        Loading QuizFlow...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/auth?mode=login" replace />;
  }
  if (adminOnly && user.role !== 'admin') {
    return <Navigate to="/dashboard" replace />;
  }
  return <Layout>{children}</Layout>;
}

function PublicOrShell({ children }: { children: React.ReactNode }) {
  const { user } = useApp();
  if (user) return <Layout>{children}</Layout>;
  return (
    <div className="min-h-screen bg-midnight-bg text-midnight-text p-4 sm:p-8 max-w-7xl mx-auto">
      {children}
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route
            path="/explore"
            element={
              <PublicOrShell>
                <ExplorePage />
              </PublicOrShell>
            }
          />
          <Route
            path="/quiz/:quizId"
            element={
              <PublicOrShell>
                <QuizPlayerPage />
              </PublicOrShell>
            }
          />

          <Route
            path="/dashboard"
            element={
              <ProtectedShell>
                <DashboardPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/ai-generator"
            element={
              <ProtectedShell>
                <AIGeneratorPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/builder"
            element={
              <ProtectedShell>
                <QuizBuilderPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/results/:attemptId"
            element={
              <ProtectedShell>
                <ResultsPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/analytics"
            element={
              <ProtectedShell>
                <AnalyticsPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/badges"
            element={
              <ProtectedShell>
                <BadgesPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/leaderboard"
            element={
              <ProtectedShell>
                <LeaderboardPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/multiplayer"
            element={
              <ProtectedShell>
                <MultiplayerPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/multiplayer/:roomCode"
            element={
              <ProtectedShell>
                <MultiplayerPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/revision"
            element={
              <ProtectedShell>
                <RevisionPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/history"
            element={
              <ProtectedShell>
                <HistoryPage />
              </ProtectedShell>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedShell>
                <ProfileSettingsPage initialTab="profile" />
              </ProtectedShell>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedShell>
                <ProfileSettingsPage initialTab="settings" />
              </ProtectedShell>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedShell adminOnly>
                <AdminPage />
              </ProtectedShell>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
