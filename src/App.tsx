import React, { Suspense, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { CosmicLoader } from './components/cosmos/CosmicLoader';
import { CursorTrail } from './components/cosmos/CursorTrail';
import { AuthProvider } from './context/AuthContext';
import { PortfolioProvider, usePortfolio } from './context/PortfolioContext';
import { AdminAuthGuard } from './pages/admin/AdminAuthGuard';
import { HomePage } from './pages/public/HomePage';
import { NotFoundPage } from './pages/public/NotFoundPage';

// Lazy-load admin bundle; accessible only by navigating manually to /admin or /admin/login
const AdminLoginPage = React.lazy(() =>
  import('./pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage }))
);
const AdminLayout = React.lazy(() =>
  import('./pages/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminOverviewPage = React.lazy(() =>
  import('./pages/admin/AdminOverviewPage').then((m) => ({ default: m.AdminOverviewPage }))
);
const AdminPlanetsPage = React.lazy(() =>
  import('./pages/admin/AdminPlanetsPage').then((m) => ({ default: m.AdminPlanetsPage }))
);
const AdminProjectsPage = React.lazy(() =>
  import('./pages/admin/AdminProjectsPage').then((m) => ({ default: m.AdminProjectsPage }))
);
const AdminExperiencePage = React.lazy(() =>
  import('./pages/admin/AdminExperiencePage').then((m) => ({ default: m.AdminExperiencePage }))
);
const AdminSkillsPage = React.lazy(() =>
  import('./pages/admin/AdminSkillsPage').then((m) => ({ default: m.AdminSkillsPage }))
);
const AdminEducationPage = React.lazy(() =>
  import('./pages/admin/AdminEducationPage').then((m) => ({ default: m.AdminEducationPage }))
);
const AdminCertificationsPage = React.lazy(() =>
  import('./pages/admin/AdminCertificationsPage').then((m) => ({
    default: m.AdminCertificationsPage,
  }))
);
const AdminSocialLinksPage = React.lazy(() =>
  import('./pages/admin/AdminSocialLinksPage').then((m) => ({ default: m.AdminSocialLinksPage }))
);
const AdminSettingsPage = React.lazy(() =>
  import('./pages/admin/AdminSettingsPage').then((m) => ({ default: m.AdminSettingsPage }))
);

function RouteFallback() {
  return (
    <div dir="rtl" className="min-h-screen bg-[#030305] text-zinc-400 flex items-center justify-center text-xs">
      جارٍ تحميل لوحة التحكم...
    </div>
  );
}

function AppShell() {
  const { bundle, loading } = usePortfolio();
  const [introDone, setIntroDone] = useState(false);

  return (
    <>
      {!introDone && (
        <CosmicLoader
          ownerName={bundle.settings.ownerName}
          initials={bundle.settings.initials}
          headline={bundle.settings.headline}
          ready={!loading}
          onFinish={() => setIntroDone(true)}
        />
      )}
      <CursorTrail />

      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* Single-Page Public Portfolio */}
          <Route path="/" element={<HomePage />} />

          {/* Manual-URL Admin Login & Protected Admin Dashboard */}
          <Route path="/admin/login" element={<AdminLoginPage />} />
          <Route
            path="/admin"
            element={
              <AdminAuthGuard>
                <AdminLayout />
              </AdminAuthGuard>
            }
          >
            <Route index element={<AdminOverviewPage />} />
            <Route path="planets" element={<AdminPlanetsPage />} />
            <Route path="projects" element={<AdminProjectsPage />} />
            <Route path="experience" element={<AdminExperiencePage />} />
            <Route path="skills" element={<AdminSkillsPage />} />
            <Route path="education" element={<AdminEducationPage />} />
            <Route path="certifications" element={<AdminCertificationsPage />} />
            <Route path="social-links" element={<AdminSocialLinksPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
          </Route>

          {/* Cosmic 404 */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <PortfolioProvider>
            <AppShell />
          </PortfolioProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
