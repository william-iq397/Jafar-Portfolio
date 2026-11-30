import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function AdminAuthGuard({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, loading, isConfigured, logout } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-[#07080c] text-zinc-200 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-zinc-700 border-t-amber-400 animate-spin mx-auto" />
          <p className="text-xs font-mono text-zinc-400">Verifying administrator session...</p>
        </div>
      </div>
    );
  }

  if (!isConfigured) {
    return (
      <div className="min-h-screen bg-[#07080c] text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-zinc-800 bg-[#0d0f17] p-8">
          <h1 className="font-display text-xl font-semibold mb-2">Firebase Not Configured</h1>
          <p className="text-sm text-zinc-400 leading-relaxed mb-6">
            Add your Firebase Spark web configuration environment variables (<code className="text-zinc-200">VITE_FIREBASE_*</code>) or connect Firebase to enable administrator authentication.
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/admin/login" state={{ from: location.pathname }} replace />;
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#07080c] text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-rose-500/30 bg-[#0d0f17] p-8">
          <ShieldAlert className="w-8 h-8 text-rose-400 mb-4" />
          <h1 className="font-display text-xl font-semibold mb-2">Administrator Access Required</h1>
          <p className="text-sm text-zinc-400 leading-relaxed mb-6">
            Signed in as <span className="text-zinc-200 font-mono">{user.email}</span>, which is not authorized in the portfolio administrator allowlist.
          </p>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-100 text-zinc-950 text-sm font-medium hover:bg-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
