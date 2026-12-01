import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { usePageMetadata } from '../../context/PortfolioContext';
import { deletePortfolioDocument, saveExperience } from '../../services/firestoreService';
import type { Experience } from '../../types/portfolio';
import { useAdminData } from './AdminDataContext';

const EMPTY_EXP: Omit<Experience, 'id'> = {
  jobTitle: '',
  company: '',
  employmentType: 'Full-Time',
  location: '',
  startDate: '',
  endDate: '',
  current: false,
  responsibilities: [],
  achievements: [],
  planetId: 'planet-systems',
  order: 1,
};

export function AdminExperiencePage() {
  const { bundle, refreshAdminData, showToast, requestConfirm } = useAdminData();
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Experience, 'id'>>(EMPTY_EXP);
  const [respText, setRespText] = useState('');
  const [achText, setAchText] = useState('');
  const [saving, setSaving] = useState(false);

  usePageMetadata('إدارة الخبرات العملية — لوحة التحكم');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bundle.experience;
    return bundle.experience.filter(
      (e) => e.jobTitle.toLowerCase().includes(q) || e.company.toLowerCase().includes(q)
    );
  }, [bundle.experience, search]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_EXP,
      planetId: bundle.planets[0]?.id || 'planet-systems',
      order: bundle.experience.length + 1,
    });
    setRespText('');
    setAchText('');
    setDrawerOpen(true);
  };

  const openEdit = (item: Experience) => {
    setEditingId(item.id);
    const { id: _id, ...rest } = item;
    setForm(rest);
    setRespText(item.responsibilities.join('\n'));
    setAchText(item.achievements.join('\n'));
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.jobTitle.trim() || !form.company.trim() || !form.startDate.trim()) {
      showToast('المسمى الوظيفي واسم الشركة وتاريخ البداية حقول مطلوبة.', 'error');
      return;
    }

    setSaving(true);
    try {
      await saveExperience(
        {
          ...form,
          responsibilities: respText.split('\n').map((s) => s.trim()).filter(Boolean),
          achievements: achText.split('\n').map((s) => s.trim()).filter(Boolean),
        },
        editingId || undefined
      );
      await refreshAdminData();
      setDrawerOpen(false);
      showToast(editingId ? 'تم تحديث الخبرة العملية.' : 'تمت إضافة الخبرة العملية.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل حفظ الخبرة العملية.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item: Experience) => {
    requestConfirm({
      title: `حذف "${item.jobTitle}"؟`,
      message: `سيتم حذف سجل الخبرة لدى ${item.company} نهائياً.`,
      confirmLabel: 'حذف السجل',
      onConfirm: async () => {
        await deletePortfolioDocument('experience', item.id);
        await refreshAdminData();
        showToast('تم حذف الخبرة العملية.');
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">الخبرات العملية</h1>
          <p className="text-sm text-zinc-400 mt-1">إدارة المناصب الوظيفية والشركات والإنجازات.</p>
        </div>
        <button
          type="button"
          data-tour-id="tour-experience-section"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة خبرة</span>
        </button>
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-zinc-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ابحث بالمسمى أو الشركة..."
          className="w-full ps-10 pe-4 py-2.5 rounded-xl border border-zinc-800 bg-[#0d0f17] text-sm text-white placeholder:text-zinc-500"
        />
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-[#0d0f17] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 text-[11px] text-zinc-500">
                <th className="py-3.5 px-4">الدور الوظيفي والشركة</th>
                <th className="py-3.5 px-4">الفترة</th>
                <th className="py-3.5 px-4">نوع العمل</th>
                <th className="py-3.5 px-4 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-zinc-500">لا توجد سجلات خبرات بعد.</td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-white">{item.jobTitle}</p>
                      <p className="text-xs text-zinc-400">{item.company} · {item.location}</p>
                    </td>
                    <td dir="ltr" className="py-3.5 px-4 font-mono text-xs text-zinc-400 tabular-nums text-right">
                      {item.startDate} — {item.current ? 'حتى الآن' : item.endDate}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-400">{item.employmentType}</td>
                    <td className="py-3.5 px-4 text-left">
                      <div className="inline-flex items-center gap-2">
                        <button type="button" onClick={() => openEdit(item)} aria-label={`تعديل ${item.jobTitle}`} className="p-2 rounded-lg border border-zinc-800 text-zinc-300 hover:text-white">
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button type="button" onClick={() => handleDelete(item)} aria-label={`حذف ${item.jobTitle}`} className="p-2 rounded-lg border border-zinc-800 text-rose-400 hover:bg-rose-500/10">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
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
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-2xl w-full rounded-2xl border border-zinc-800 bg-[#0d0f17] p-6 sm:p-8 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-white">
                {editingId ? 'تعديل الخبرة العملية' : 'إضافة خبرة عملية'}
              </h2>
              <button type="button" onClick={() => setDrawerOpen(false)} className="p-2 text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">المسمى الوظيفي *</label>
                  <input type="text" required value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">الشركة / الجهة *</label>
                  <input type="text" required value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">نوع الدوام</label>
                  <input type="text" value={form.employmentType} onChange={(e) => setForm({ ...form, employmentType: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">الموقع</label>
                  <input type="text" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">الكوكب المرتبط</label>
                  <select value={form.planetId} onChange={(e) => setForm({ ...form, planetId: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white">
                    {bundle.planets.map((p) => (
                      <option key={p.id} value={p.id}>{p.jobTitle}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">تاريخ البداية *</label>
                  <input type="text" dir="ltr" required placeholder="2023-01" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">تاريخ الانتهاء</label>
                  <input type="text" dir="ltr" disabled={form.current} placeholder="2025-06" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left disabled:opacity-40" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">الترتيب</label>
                  <input type="number" min={0} value={form.order} onChange={(e) => setForm({ ...form, order: Number(e.target.value) })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white tabular-nums" />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                <input type="checkbox" checked={form.current} onChange={(e) => setForm({ ...form, current: e.target.checked })} />
                <span>أعمل هنا حالياً</span>
              </label>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">المسؤوليات والمهام (سطر لكل مهمة)</label>
                <textarea rows={3} value={respText} onChange={(e) => setRespText(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">الإنجازات الرئيسية (سطر لكل إنجاز)</label>
                <textarea rows={3} value={achText} onChange={(e) => setAchText(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
              </div>

              <div className="pt-4 border-t border-zinc-800 flex justify-end gap-3">
                <button type="button" onClick={() => setDrawerOpen(false)} className="px-4 py-2 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-300">إلغاء</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-50">
                  {saving ? 'جارٍ الحفظ...' : 'حفظ الخبرة'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
