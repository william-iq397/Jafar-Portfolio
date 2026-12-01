import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import { usePageMetadata } from '../../context/PortfolioContext';
import { deletePortfolioDocument, saveEducation } from '../../services/firestoreService';
import type { Education } from '../../types/portfolio';
import { useAdminData } from './AdminDataContext';

const EMPTY_EDU: Omit<Education, 'id'> = {
  institution: '',
  degree: '',
  fieldOfStudy: '',
  startDate: '',
  graduationDate: '',
  description: '',
  order: 1,
};

export function AdminEducationPage() {
  const { bundle, refreshAdminData, showToast, requestConfirm } = useAdminData();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Education, 'id'>>(EMPTY_EDU);
  const [saving, setSaving] = useState(false);

  usePageMetadata('إدارة التعليم — لوحة التحكم');

  const openCreate = () => {
    setEditingId(null);
    setForm({ ...EMPTY_EDU, order: bundle.education.length + 1 });
    setDrawerOpen(true);
  };

  const openEdit = (item: Education) => {
    setEditingId(item.id);
    const { id: _id, ...rest } = item;
    setForm(rest);
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.institution.trim() || !form.degree.trim() || !form.startDate.trim()) {
      showToast('المؤسسة التعليمية والدرجة العلمية وتاريخ البداية حقول مطلوبة.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveEducation(form, editingId || undefined);
      await refreshAdminData();
      setDrawerOpen(false);
      showToast(editingId ? 'تم تحديث السجل التعليمي.' : 'تمت إضافة السجل التعليمي.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل حفظ السجل التعليمي.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item: Education) => {
    requestConfirm({
      title: `حذف "${item.degree}"؟`,
      message: `سيتم حذف سجل ${item.institution} من المسار الأكاديمي.`,
      confirmLabel: 'حذف السجل',
      onConfirm: async () => {
        await deletePortfolioDocument('education', item.id);
        await refreshAdminData();
        showToast('تم حذف السجل التعليمي.');
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">التعليم</h1>
          <p className="text-sm text-zinc-400 mt-1">إدارة الدرجات العلمية والجامعات والمؤسسات الأكاديمية.</p>
        </div>
        <button
          type="button"
          data-tour-id="tour-education-section"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة تعليم</span>
        </button>
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-[#0d0f17] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 text-[11px] text-zinc-500">
                <th className="py-3.5 px-4">المؤسسة والدرجة العلمية</th>
                <th className="py-3.5 px-4">السنوات</th>
                <th className="py-3.5 px-4 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-sm">
              {bundle.education.length === 0 ? (
                <tr><td colSpan={3} className="py-10 text-center text-zinc-500">لا توجد سجلات تعليمية بعد.</td></tr>
              ) : (
                bundle.education.map((edu) => (
                  <tr key={edu.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-white">{edu.degree} · {edu.fieldOfStudy}</p>
                      <p className="text-xs text-zinc-400">{edu.institution}</p>
                    </td>
                    <td dir="ltr" className="py-3.5 px-4 font-mono text-xs text-zinc-400 tabular-nums text-right">
                      {edu.startDate} — {edu.graduationDate}
                    </td>
                    <td className="py-3.5 px-4 text-left">
                      <div className="inline-flex items-center gap-2">
                        <button type="button" onClick={() => openEdit(edu)} aria-label={`تعديل ${edu.degree}`} className="p-2 rounded-lg border border-zinc-800 text-zinc-300 hover:text-white"><Pencil className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => handleDelete(edu)} aria-label={`حذف ${edu.degree}`} className="p-2 rounded-lg border border-zinc-800 text-rose-400 hover:bg-rose-500/10"><Trash2 className="w-3.5 h-3.5" /></button>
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
              <h2 className="text-xl font-semibold text-white">{editingId ? 'تعديل التعليم' : 'إضافة تعليم'}</h2>
              <button type="button" onClick={() => setDrawerOpen(false)} className="p-2 text-zinc-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">المؤسسة التعليمية / الجامعة *</label>
                <input type="text" required value={form.institution} onChange={(e) => setForm({ ...form, institution: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">الدرجة العلمية *</label>
                  <input type="text" required value={form.degree} onChange={(e) => setForm({ ...form, degree: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">مجال التخصص</label>
                  <input type="text" value={form.fieldOfStudy} onChange={(e) => setForm({ ...form, fieldOfStudy: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">سنة البداية *</label>
                  <input type="text" dir="ltr" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">التخرج</label>
                  <input type="text" dir="ltr" value={form.graduationDate} onChange={(e) => setForm({ ...form, graduationDate: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">الترتيب</label>
                  <input type="number" min={0} value={form.order} onChange={(e) => setForm({ ...form, order: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white tabular-nums" />
                </div>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">الوصف</label>
                <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
              </div>
              <div className="pt-4 border-t border-zinc-800 flex justify-end gap-3">
                <button type="button" onClick={() => setDrawerOpen(false)} className="px-4 py-2 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-300">إلغاء</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-50">{saving ? 'جارٍ الحفظ...' : 'حفظ التعليم'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
