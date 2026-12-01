import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, LogIn } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePageMetadata } from '../../context/PortfolioContext';

export function AdminLoginPage() {
  const { user, loading, isConfigured, loginWithEmail } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const fromPath = (location.state as { from?: string } | null)?.from || '/admin';

  usePageMetadata('تسجيل دخول المشرف — لوحة التحكم');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!loading && user) {
      navigate(fromPath, { replace: true });
    }
  }, [user, loading, fromPath, navigate]);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      return 'تسجيل الدخول بالبريد وكلمة المرور غير مفعّل في Firebase Authentication حالياً.';
    }
    if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') {
      return 'بيانات الدخول غير صحيحة أو لم يتم إنشاء حساب المشرف بعد.';
    }
    if (code === 'auth/too-many-requests') {
      return 'محاولات متكررة كثيرة. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.';
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية.';
    }
    return err instanceof Error ? err.message : 'تعذر تسجيل الدخول.';
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await loginWithEmail(email, password);
      navigate(fromPath, { replace: true });
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  // const handleGoogleSignIn = async () => {
  //   setError('');
  //   setSubmitting(true);
  //   try {
  //     await loginWithGoogle();
  //     navigate(fromPath, { replace: true });
  //   } catch (err) {
  //     setError(mapAuthError(err));
  //   } finally {
  //     setSubmitting(false);
  //   }
  // };

  return (
    <div dir="rtl" className="min-h-screen bg-[#07080c] text-zinc-100 flex flex-col justify-center items-center p-5">
      <div className="w-full max-w-md">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs text-zinc-400 hover:text-white mb-6 transition-colors"
        >
          <ArrowRight className="w-3.5 h-3.5" />
          <span>العودة إلى الموقع</span>
        </Link>

        <div className="rounded-2xl border border-zinc-800 bg-[#0d0f17] p-7 sm:p-8 shadow-2xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl border border-zinc-700 bg-[#121521] flex items-center justify-center">
              <Lock className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <h1 className="text-xl font-semibold text-white">
                لوحة تحكم المشرف
              </h1>
              <p className="text-xs text-zinc-400">دخول مخصص للمالك · إدارة محتوى الموقع</p>
            </div>
          </div>

          {!isConfigured && (
            <div className="mb-5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200 leading-relaxed">
              إعدادات Firebase مفقودة. يرجى ضبط متغيرات <code className="font-mono" dir="ltr">VITE_FIREBASE_*</code> قبل تسجيل الدخول.
            </div>
          )}

          {error && (
            <div className="mb-5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200 leading-relaxed">
              {error}
            </div>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-email" className="block text-xs text-zinc-400 mb-1.5">
                البريد الإلكتروني للمشرف
              </label>
              <input
                id="admin-email"
                type="email"
                required
                dir="ltr"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jafar@admin.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left placeholder:text-zinc-600 focus:outline-none focus:border-amber-400/70"
              />
            </div>

            <div>
              <label htmlFor="admin-password" className="block text-xs text-zinc-400 mb-1.5">
                كلمة المرور
              </label>
              <input
                id="admin-password"
                type="password"
                required
                dir="ltr"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="أدخل كلمة المرور"
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left placeholder:text-zinc-600 focus:outline-none focus:border-amber-400/70"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !isConfigured}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-sm font-medium hover:bg-white disabled:opacity-50 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>{submitting ? 'جارٍ تسجيل الدخول...' : 'تسجيل الدخول'}</span>
            </button>
          </form>


          {/* <button
            type="button"
            disabled={submitting || !isConfigured}
            onClick={handleGoogleSignIn}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-zinc-700 bg-[#121521] hover:bg-[#171b2a] text-sm font-medium text-zinc-100 disabled:opacity-50 transition-colors"
          >
            <span>Continue with Google</span>
          </button> */}

          {/* <p className="mt-6 text-[11px] text-zinc-500 leading-relaxed">
            Sign in with your authorized administrator email and password configured in Firebase Authentication.
          </p> */}
        </div>
      </div>
    </div>
  );
}
