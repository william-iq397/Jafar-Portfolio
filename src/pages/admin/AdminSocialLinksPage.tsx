import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { usePageMetadata } from '../../context/PortfolioContext';
import { deletePortfolioDocument, saveSocialLink } from '../../services/firestoreService';
import type { SocialLink } from '../../types/portfolio';
import { isSafeMediaOrWebUrl, normalizeSocialLinkUrl } from '../../utils/validation';
import { useAdminData } from './AdminDataContext';

const EMPTY_LINK: Omit<SocialLink, 'id'> = {
  platform: 'Instagram',
  label: 'Instagram',
  url: '',
  order: 1,
};

export function AdminSocialLinksPage() {
  const { bundle, refreshAdminData, showToast, requestConfirm } = useAdminData();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<SocialLink, 'id'>>(EMPTY_LINK);
  const [saving, setSaving] = useState(false);

  usePageMetadata('إدارة روابط التواصل — لوحة التحكم');

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_LINK, order: bundle.socialLinks.length + 1 });
    setDrawerOpen(true);
  };

  const openEdit = (item: SocialLink) => {
    setEditingId(item.id);
    const { id: _id, ...rest } = item;
    setForm(rest);
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedUrl = normalizeSocialLinkUrl(form.url, form.platform);
    if (!form.platform.trim() || !form.label.trim() || !normalizedUrl) {
      showToast('اسم المنصة والنص الظاهر والرابط حقول مطلوبة.', 'error');
      return;
    }
    if (!isSafeMediaOrWebUrl(normalizedUrl, true)) {
      showToast('أدخل رابطاً يبدأ بـ https:// أو بريداً إلكترونياً أو رقم هاتف.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveSocialLink({ ...form, url: normalizedUrl }, editingId || undefined);
      await refreshAdminData();
      setDrawerOpen(false);
      showToast(editingId ? 'تم تحديث رابط التواصل.' : 'تمت إضافة رابط التواصل.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل حفظ رابط التواصل.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item: SocialLink) => {
    requestConfirm({
      title: `حذف "${item.label}"؟`,
      message: 'سيتم إزالة هذا الرابط من الصفحة الرئيسية وتذييل الموقع.',
      confirmLabel: 'حذف الرابط',
      onConfirm: async () => {
        await deletePortfolioDocument('socialLinks', item.id);
        await refreshAdminData();
        showToast('تم حذف رابط التواصل.');
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">روابط التواصل</h1>
          <p className="text-sm text-zinc-400 mt-1">إدارة حسابات WhatsApp والهاتف وInstagram وVimeo والبريد الإلكتروني.</p>
        </div>
        <button
          type="button"
          data-tour-id="tour-social-section"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة رابط تواصل</span>
        </button>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-[#0d0f17] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 text-[11px] text-zinc-500">
                <th className="py-3.5 px-4">المنصة</th>
                <th className="py-3.5 px-4">النص الظاهر</th>
                <th className="py-3.5 px-4">الرابط</th>
                <th className="py-3.5 px-4 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-sm">
              {bundle.socialLinks.length === 0 ? (
                <tr><td colSpan={4} className="py-10 text-center text-zinc-500">لا توجد روابط تواصل مضافة بعد.</td></tr>
              ) : (
                bundle.socialLinks.map((link) => (
                  <tr key={link.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-4 font-medium text-white">{link.platform}</td>
                    <td className="py-3.5 px-4 text-zinc-300">{link.label}</td>
                    <td dir="ltr" className="py-3.5 px-4 font-mono text-xs text-zinc-400 truncate max-w-xs text-right">{link.url}</td>
                    <td className="py-3.5 px-4 text-left">
                      <div className="inline-flex items-center gap-2">
                        <button type="button" onClick={() => openEdit(link)} aria-label={`تعديل ${link.label}`} className="p-2 rounded-lg border border-zinc-800 text-zinc-300 hover:text-white"><Pencil className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => handleDelete(link)} aria-label={`حذف ${link.label}`} className="p-2 rounded-lg border border-zinc-800 text-rose-400 hover:bg-rose-500/10"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="max-w-md w-full rounded-2xl border border-zinc-800 bg-[#0d0f17] p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-white">{editingId ? 'تعديل رابط التواصل' : 'إضافة رابط تواصل'}</h2>
              <button type="button" onClick={() => setDrawerOpen(false)} className="p-2 text-zinc-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              {!editingId && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        platform: 'WhatsApp',
                        label: 'WhatsApp',
                        url: 'https://wa.me/9647733892260',
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg border border-zinc-700 text-[11px] text-zinc-300 hover:text-white hover:border-zinc-500"
                  >
                    + WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        platform: 'Phone',
                        label: '+964 773 389 2260',
                        url: 'tel:+9647733892260',
                      }))
                    }
                    className="px-2.5 py-1 rounded-lg border border-zinc-700 text-[11px] text-zinc-300 hover:text-white hover:border-zinc-500"
                  >
                    + Phone
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const defaultEmail =
                        bundle.settings.email && bundle.settings.email !== 'studio@example.com'
                          ? bundle.settings.email
                          : '';
                      setForm((prev) => ({
                        ...prev,
                        platform: 'Email',
                        label: 'Email',
                        url: defaultEmail ? `mailto:${defaultEmail}` : '',
                      }));
                    }}
                    className="px-2.5 py-1 rounded-lg border border-zinc-700 text-[11px] text-zinc-300 hover:text-white hover:border-zinc-500"
                  >
                    + Email
                  </button>
                </div>
              )}
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">المنصة *</label>
                <input type="text" required value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })} placeholder="WhatsApp, Phone, Email, Instagram" className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">النص الظاهر في الموقع *</label>
                <input type="text" required value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">الرابط / البريد / الرقم *</label>
                <input type="text" dir="ltr" required value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="name@gmail.com أو +9647733892260 أو https://..." className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left" />
                <p className="text-[11px] text-zinc-500 mt-1">
                  يمكنك كتابة البريد الإلكتروني أو رقم الهاتف مباشرة وسيتم تحويله تلقائياً.
                </p>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">الترتيب</label>
                <input type="number" min={0} value={form.order} onChange={(e) => setForm({ ...form, order: Number(e.target.value) })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white tabular-nums" />
              </div>
              <div className="pt-4 border-t border-zinc-800 flex justify-end gap-3">
                <button type="button" onClick={() => setDrawerOpen(false)} className="px-4 py-2 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-300">إلغاء</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-50">{saving ? 'جارٍ الحفظ...' : 'حفظ الرابط'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
