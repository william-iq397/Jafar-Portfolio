import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Award,
  Briefcase,
  Compass,
  ExternalLink,
  FolderKanban,
  Globe,
  GraduationCap,
  LayoutDashboard,
  Link2,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { AdminTutorialProvider, useAdminTutorial } from '../../components/admin/AdminTutorialTour';
import { useAuth } from '../../context/AuthContext';
import { AdminDataProvider } from './AdminDataContext';

const SIDEBAR_ITEMS = [
  { to: '/admin', label: 'نظرة عامة', icon: LayoutDashboard, end: true },
  { to: '/admin/settings', label: 'الإعدادات العامة', icon: Settings, end: false },
  { to: '/admin/planets', label: 'المسميات والمدارات', icon: Globe, end: false },
  { to: '/admin/projects', label: 'المشاريع', icon: FolderKanban, end: false },
  { to: '/admin/experience', label: 'الخبرات العملية', icon: Briefcase, end: false },
  { to: '/admin/skills', label: 'المهارات', icon: Sparkles, end: false },
  { to: '/admin/education', label: 'التعليم', icon: GraduationCap, end: false },
  { to: '/admin/certifications', label: 'الشهادات', icon: Award, end: false },
  { to: '/admin/social-links', label: 'روابط التواصل', icon: Link2, end: false },
] as const;

function AdminShellInner({
  sidebarOpen,
  setSidebarOpen,
}: {
  sidebarOpen: boolean;
  setSidebarOpen: React.Dispatch<React.SetStateAction<boolean>>;
}) {
  const { user, logout } = useAuth();
  const { startTour } = useAdminTutorial();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center justify-between border-b border-zinc-800">
        <Link to="/admin" className="text-sm font-semibold text-white tracking-tight">
          لوحة تحكم الموقع
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden text-zinc-400 hover:text-white"
          aria-label="إغلاق القائمة"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav
        aria-label="قائمة لوحة التحكم"
        data-tour-id="tour-sidebar-nav"
        className="flex-1 p-3 space-y-1 overflow-y-auto"
      >
        {SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-zinc-800 space-y-1">
        <Link
          to="/"
          className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium text-zinc-400 hover:text-white hover:bg-zinc-900 transition-colors"
        >
          <ExternalLink className="w-4 h-4 shrink-0" />
          <span>عرض الموقع المباشر</span>
        </Link>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium text-rose-300 hover:bg-rose-500/10 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>تسجيل الخروج</span>
        </button>
      </div>
    </div>
  );

  return (
    <div dir="rtl" className="min-h-screen bg-[#07080c] text-zinc-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-l border-zinc-800 bg-[#0b0d14] sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-[#0b0d14] border-l border-zinc-800 h-full z-10">
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b border-zinc-800 bg-[#0b0d14] px-4 sm:px-8 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="فتح القائمة"
              className="lg:hidden p-2 rounded-lg border border-zinc-800 text-zinc-300 hover:text-white shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-xs text-zinc-400 truncate">
              إدارة المحتوى · <span dir="ltr" className="font-mono text-zinc-300">{user?.email}</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => startTour(0)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-400/35 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20 text-xs font-medium whitespace-nowrap shrink-0 transition-colors"
            >
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span>الدليل التفاعلي</span>
            </button>

            <Link
              to="/"
              data-tour-id="tour-live-preview"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-[#07080c] text-xs font-medium text-zinc-200 hover:text-white hover:border-zinc-600 whitespace-nowrap shrink-0 transition-colors"
            >
              <span>معاينة الموقع</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
            </Link>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8 max-w-6xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <AdminDataProvider>
      <AdminTutorialProvider onSetMobileSidebar={setSidebarOpen}>
        <AdminShellInner sidebarOpen={sidebarOpen} setSidebarOpen={setSidebarOpen} />
      </AdminTutorialProvider>
    </AdminDataProvider>
  );
}
