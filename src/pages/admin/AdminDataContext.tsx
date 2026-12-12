import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { EMPTY_PORTFOLIO_BUNDLE } from '../../data/demoData';
import { fetchAdminPortfolioBundle } from '../../services/firestoreService';
import type { PortfolioBundle } from '../../types/portfolio';
import { usePortfolio } from '../../context/PortfolioContext';

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

interface ConfirmDialogState {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => Promise<void> | void;
}

interface AdminDataContextValue {
  bundle: PortfolioBundle;
  loading: boolean;
  refreshAdminData: () => Promise<void>;
  showToast: (text: string, type?: 'success' | 'error' | 'info') => void;
  requestConfirm: (opts: Omit<ConfirmDialogState, 'open'>) => void;
}

const AdminDataContext = createContext<AdminDataContextValue | undefined>(undefined);

function formatToastText(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) return raw;
  try {
    const parsed = JSON.parse(trimmed) as { error?: string; path?: string | null };
    const errMsg = (parsed.error || '').toLowerCase();
    const pathLabel = parsed.path ? ` (${parsed.path})` : '';
    if (errMsg.includes('permission') || errMsg.includes('insufficient')) {
      return `صلاحيات Firestore غير كافية${pathLabel}: تأكد من نشر قواعد الأمان (firestore.rules) في مشروع Firebase الخاص بك.`;
    }
    if (errMsg.includes('quota')) {
      return 'تم تجاوز الحد اليومي المجاني لقاعدة البيانات (Firestore Quota).';
    }
    if (errMsg.includes('offline') || errMsg.includes('unavailable')) {
      return 'تعذر الاتصال بقاعدة بيانات Firestore. تحقق من الإنترنت أو إعدادات المشروع.';
    }
    if (parsed.error) {
      return `خطأ في قاعدة البيانات${pathLabel}: ${parsed.error}`;
    }
  } catch {
    // Keep original message if not valid JSON
  }
  return raw;
}

export function AdminDataProvider({ children }: { children: React.ReactNode }) {
  const { refreshPortfolio } = usePortfolio();
  const refreshPortfolioRef = useRef(refreshPortfolio);
  refreshPortfolioRef.current = refreshPortfolio;

  const [bundle, setBundle] = useState<PortfolioBundle>(EMPTY_PORTFOLIO_BUNDLE);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [confirmState, setConfirmState] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const showToast = useCallback((text: string, type: 'success' | 'error' | 'info' = 'success') => {
    const formattedText = type === 'error' ? formatToastText(text) : text;
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, type, text: formattedText }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5200);
  }, []);

  const refreshAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAdminPortfolioBundle();
      setBundle(data);
      await refreshPortfolioRef.current();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تحميل البيانات من Firestore.';
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void refreshAdminData();
  }, [refreshAdminData]);

  const requestConfirm = useCallback((opts: Omit<ConfirmDialogState, 'open'>) => {
    setConfirmState({ ...opts, open: true });
  }, []);

  const handleConfirm = async () => {
    if (!confirmState) return;
    setConfirmBusy(true);
    try {
      await confirmState.onConfirm();
      setConfirmState(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <AdminDataContext.Provider
      value={{
        bundle,
        loading,
        refreshAdminData,
        showToast,
        requestConfirm,
      }}
    >
      {children}

      {/* Toast Stack */}
      <div
        dir="rtl"
        aria-live="polite"
        className="fixed bottom-5 left-5 z-[80] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl ${
              toast.type === 'error'
                ? 'border-rose-500/40 bg-[#1a0d12] text-rose-100'
                : toast.type === 'info'
                ? 'border-amber-500/40 bg-[#17130b] text-amber-100'
                : 'border-emerald-500/40 bg-[#0b1912] text-emerald-100'
            }`}
          >
            {toast.text}
          </div>
        ))}
      </div>

      {/* Confirmation Modal */}
      {confirmState?.open && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[80] bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-w-md w-full rounded-2xl border border-zinc-800 bg-[#0d0f17] p-6 shadow-2xl">
            <h2 className="text-lg font-semibold text-white mb-2">
              {confirmState.title}
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed mb-6">{confirmState.message}</p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 rounded-lg border border-zinc-700 text-xs font-medium text-zinc-300 hover:text-white"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void handleConfirm()}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-medium text-white disabled:opacity-50"
              >
                {confirmBusy ? 'جارٍ التنفيذ...' : confirmState.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminDataContext.Provider>
  );
}

export function useAdminData(): AdminDataContextValue {
  const ctx = useContext(AdminDataContext);
  if (!ctx) {
    throw new Error('useAdminData must be used inside AdminDataProvider');
  }
  return ctx;
}
