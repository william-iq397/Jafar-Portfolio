import React, { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Award,
  Briefcase,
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
import { useAuth } from '../../context/AuthContext';
import { AdminDataProvider, useAdminData } from './AdminDataContext';

const SIDEBAR_ITEMS = [
  { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/admin/settings', label: 'General Settings', icon: Settings, end: false },
  { to: '/admin/planets', label: 'Titles & Orbits', icon: Globe, end: false },
  { to: '/admin/projects', label: 'Projects', icon: FolderKanban, end: false },
  { to: '/admin/experience', label: 'Experience', icon: Briefcase, end: false },
  { to: '/admin/skills', label: 'Skills', icon: Sparkles, end: false },
  { to: '/admin/education', label: 'Education', icon: GraduationCap, end: false },
  { to: '/admin/certifications', label: 'Certifications', icon: Award, end: false },
  { to: '/admin/social-links', label: 'Social Links', icon: Link2, end: false },
] as const;

function AdminShellInner() {
  const { user, logout, sendVerification } = useAuth();
  const { showToast } = useAdminData();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/admin/login', { replace: true });
  };

  const handleSendVerify = async () => {
    try {
      await sendVerification();
      showToast('Verification email sent. Verify and sign back in to refresh your token.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to send verification email.', 'error');
    }
  };

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="px-5 h-16 flex items-center justify-between border-b border-zinc-800">
        <Link to="/admin" className="font-display text-sm font-semibold text-white tracking-tight">
          Portfolio Admin
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden text-zinc-400 hover:text-white"
          aria-label="Close sidebar"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav aria-label="Admin navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
        {SIDEBAR_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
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
          <span>View Live Universe</span>
        </Link>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium text-rose-300 hover:bg-rose-500/10 transition-colors"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#07080c] text-zinc-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-zinc-800 bg-[#0b0d14] sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setSidebarOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-[#0b0d14] border-r border-zinc-800 h-full z-10">
            {navContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b border-zinc-800 bg-[#0b0d14] px-5 sm:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
              className="lg:hidden p-2 rounded-lg border border-zinc-800 text-zinc-300 hover:text-white"
            >
              <Menu className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono text-zinc-400 truncate">
              Firestore Console · {user?.email}
            </span>
          </div>

          <Link
            to="/"
            className="text-xs font-mono text-amber-300 hover:text-amber-200 whitespace-nowrap shrink-0"
          >
            Open Portfolio →
          </Link>
        </header>

        {user && !user.emailVerified && (
          <div className="bg-amber-500/10 border-b border-amber-500/25 px-5 sm:px-8 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-200">
            <span>
              Your email token is currently unverified (<code className="font-mono">email_verified: false</code>). Security rules require a verified email token or an <code className="font-mono">/admins/{user.uid}</code> entry to write to Firestore.
            </span>
            <button
              type="button"
              onClick={() => void handleSendVerify()}
              className="px-3 py-1.5 rounded-lg bg-amber-300 text-zinc-950 font-medium whitespace-nowrap shrink-0 hover:bg-amber-200"
            >
              Send Verification Email
            </button>
          </div>
        )}

        <main className="flex-1 p-5 sm:p-8 max-w-6xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

export function AdminLayout() {
  return (
    <AdminDataProvider>
      <AdminShellInner />
    </AdminDataProvider>
  );
}
