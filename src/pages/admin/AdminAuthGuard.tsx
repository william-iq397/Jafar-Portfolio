import React, { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert, LogOut, MailCheck, RefreshCw } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ADMIN_ALLOWLIST_EMAILS } from '../../firebase';

export function AdminAuthGuard({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, loading, isConfigured, sendVerification, refreshSession, logout } =
    useAuth();
  const location = useLocation();
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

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

  const normalizedEmail = (user.email || '').toLowerCase();
  const isAllowlistedEmail = ADMIN_ALLOWLIST_EMAILS.some(
    (allowed) => allowed.toLowerCase() === normalizedEmail
  );

  if (!isAdmin && isAllowlistedEmail && !user.emailVerified) {
    const handleSend = async () => {
      setSending(true);
      setNotice(null);
      try {
        await sendVerification();
        setNotice(`Verification link sent to ${user.email}. Click the link in your inbox, then click Refresh Session.`);
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'Unable to send verification email.');
      } finally {
        setSending(false);
      }
    };

    const handleRefresh = async () => {
      setRefreshing(true);
      setNotice(null);
      try {
        await refreshSession();
        setNotice('Checked verification status. If still pending, click the email link first.');
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'Failed to refresh session.');
      } finally {
        setRefreshing(false);
      }
    };

    return (
      <div className="min-h-screen bg-[#07080c] text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-amber-500/30 bg-[#0d0f17] p-8 space-y-5">
          <MailCheck className="w-8 h-8 text-amber-300" />
          <div>
            <h1 className="font-display text-xl font-semibold mb-2">Verify Admin Email</h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Signed in as <span className="text-zinc-200 font-mono">{user.email}</span>. Firestore security rules require a verified email before allowing dashboard reads and writes.
            </p>
          </div>

          {notice && (
            <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-xl p-3 leading-relaxed">
              {notice}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleSend()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-50"
            >
              <MailCheck className="w-4 h-4" />
              <span>{sending ? 'Sending...' : 'Send Verification Email'}</span>
            </button>
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefresh()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-zinc-700 bg-[#121521] text-xs font-medium text-zinc-200 hover:border-zinc-500 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Refresh Session</span>
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-2 px-3 py-2.5 text-xs text-zinc-400 hover:text-white"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    );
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
