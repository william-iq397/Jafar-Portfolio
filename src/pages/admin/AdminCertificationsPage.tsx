import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { FileUploadButton } from '../../components/admin/FileUploadButton';
import { SafeImage } from '../../components/common/SafeMedia';
import { usePageMetadata } from '../../context/PortfolioContext';
import { deletePortfolioDocument, saveCertification } from '../../services/firestoreService';
import type { Certification } from '../../types/portfolio';
import { isSafeMediaOrWebUrl } from '../../utils/validation';
import { useAdminData } from './AdminDataContext';

const EMPTY_CERT: Omit<Certification, 'id'> = {
  title: '',
  issuingOrganization: '',
  issueDate: '',
  credentialUrl: '',
  imageUrl: '',
  order: 1,
};

export function AdminCertificationsPage() {
  const { bundle, refreshAdminData, showToast, requestConfirm } = useAdminData();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Certification, 'id'>>(EMPTY_CERT);
  const [saving, setSaving] = useState(false);

  usePageMetadata('إدارة الشهادات — لوحة التحكم');

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_CERT, order: bundle.certifications.length + 1 });
    setDrawerOpen(true);
  };

  const openEdit = (item: Certification) => {
    setEditingId(item.id);
    const { id: _id, ...rest } = item;
    setForm(rest);
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.issuingOrganization.trim() || !form.issueDate.trim()) {
      showToast('اسم الشهادة والجهة المانحة وتاريخ الإصدار حقول مطلوبة.', 'error');
      return;
    }
    if (!isSafeMediaOrWebUrl(form.credentialUrl) || !isSafeMediaOrWebUrl(form.imageUrl)) {
      showToast('رابط الشهادة أو الصورة غير صالح.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveCertification(form, editingId || undefined);
      await refreshAdminData();
      setDrawerOpen(false);
      showToast(editingId ? 'تم تحديث الشهادة.' : 'تمت إضافة الشهادة.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل حفظ الشهادة.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item: Certification) => {
    requestConfirm({
      title: `حذف "${item.title}"؟`,
      message: 'سيتم حذف هذه الشهادة نهائياً من قاعدة البيانات.',
      confirmLabel: 'حذف الشهادة',
      onConfirm: async () => {
        await deletePortfolioDocument('certifications', item.id);
        await refreshAdminData();
        showToast('تم حذف الشهادة.');
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">الشهادات</h1>
          <p className="text-sm text-zinc-400 mt-1">إدارة الشهادات المهنية والاعتمادات الموثقة.</p>
        </div>
        <button
          type="button"
          data-tour-id="tour-certifications-section"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة شهادة</span>
        </button>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-[#0d0f17] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 text-[11px] text-zinc-500">
                <th className="py-3.5 px-4">الشهادة</th>
                <th className="py-3.5 px-4">تاريخ الإصدار</th>
                <th className="py-3.5 px-4 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-sm">
              {bundle.certifications.length === 0 ? (
                <tr><td colSpan={3} className="py-10 text-center text-zinc-500">لا توجد شهادات مضافة بعد.</td></tr>
              ) : (
                bundle.certifications.map((cert) => (
                  <tr key={cert.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-white">{cert.title}</p>
                      <p className="text-xs text-zinc-400">{cert.issuingOrganization}</p>
                    </td>
                    <td dir="ltr" className="py-3.5 px-4 font-mono text-xs text-zinc-400 tabular-nums text-right">{cert.issueDate}</td>
                    <td className="py-3.5 px-4 text-left">
                      <div className="inline-flex items-center gap-2">
                        <button type="button" onClick={() => openEdit(cert)} aria-label={`تعديل ${cert.title}`} className="p-2 rounded-lg border border-zinc-800 text-zinc-300 hover:text-white"><Pencil className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => handleDelete(cert)} aria-label={`حذف ${cert.title}`} className="p-2 rounded-lg border border-zinc-800 text-rose-400 hover:bg-rose-500/10"><Trash2 className="w-3.5 h-3.5" /></button>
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
          <div className="max-w-lg w-full rounded-2xl border border-zinc-800 bg-[#0d0f17] p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-white">{editingId ? 'تعديل الشهادة' : 'إضافة شهادة'}</h2>
              <button type="button" onClick={() => setDrawerOpen(false)} className="p-2 text-zinc-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">عنوان الشهادة *</label>
                <input type="text" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">الجهة المانحة *</label>
                  <input type="text" required value={form.issuingOrganization} onChange={(e) => setForm({ ...form, issuingOrganization: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">تاريخ الإصدار *</label>
                  <input type="text" dir="ltr" required placeholder="2024-08" value={form.issueDate} onChange={(e) => setForm({ ...form, issueDate: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left" />
                </div>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">رابط التحقق من الشهادة</label>
                <input type="text" dir="ltr" value={form.credentialUrl} onChange={(e) => setForm({ ...form, credentialUrl: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left" />
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">رابط صورة الشهادة</label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={form.imageUrl}
                    onChange={(e) => setForm({ ...form, imageUrl: e.target.value })}
                    placeholder="https://... أو ارفع صورة"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left"
                  />
                  <FileUploadButton
                    kind="image"
                    label="رفع صورة"
                    onUploaded={([url]) => {
                      if (url) {
                        setForm((prev) => ({ ...prev, imageUrl: url }));
                        showToast('تم رفع صورة الشهادة وحفظها في مجلد public.');
                      }
                    }}
                    onError={(msg) => showToast(msg, 'error')}
                  />
                </div>
              </div>
              {form.imageUrl && (
                <div className="h-24 w-44 rounded-xl overflow-hidden border border-zinc-800">
                  <SafeImage src={form.imageUrl} alt="معاينة الشهادة" className="w-full h-full object-cover" />
                </div>
              )}
              <div className="pt-4 border-t border-zinc-800 flex justify-end gap-3">
                <button type="button" onClick={() => setDrawerOpen(false)} className="px-4 py-2 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-300">إلغاء</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-50">{saving ? 'جارٍ الحفظ...' : 'حفظ الشهادة'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
