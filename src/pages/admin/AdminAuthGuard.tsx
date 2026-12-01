import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldAlert, LogOut } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function AdminAuthGuard({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, loading, isConfigured, logout } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#07080c] text-zinc-200 flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 rounded-full border-2 border-zinc-700 border-t-amber-400 animate-spin mx-auto" />
          <p className="text-xs text-zinc-400">جارٍ التحقق من جلسة المشرف...</p>
        </div>
      </div>
    );
  }

  if (!isConfigured) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#07080c] text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-zinc-800 bg-[#0d0f17] p-8">
          <h1 className="text-xl font-semibold mb-2">إعدادات Firebase غير مكتملة</h1>
          <p className="text-sm text-zinc-400 leading-relaxed mb-6">
            يرجى إضافة متغيرات إعداد Firebase (<code className="text-zinc-200 font-mono" dir="ltr">VITE_FIREBASE_*</code>) لتفعيل تسجيل دخول المشرف.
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
      <div dir="rtl" className="min-h-screen bg-[#07080c] text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-rose-500/30 bg-[#0d0f17] p-8">
          <ShieldAlert className="w-8 h-8 text-rose-400 mb-4" />
          <h1 className="text-xl font-semibold mb-2">صلاحية المشرف مطلوبة</h1>
          <p className="text-sm text-zinc-400 leading-relaxed mb-6">
            تم تسجيل الدخول بحساب <span className="text-zinc-200 font-mono" dir="ltr">{user.email}</span>، وهو غير مصرح له بالدخول إلى لوحة التحكم.
          </p>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-100 text-zinc-950 text-sm font-medium hover:bg-white transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
