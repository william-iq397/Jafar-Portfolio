import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { usePageMetadata } from '../../context/PortfolioContext';
import { deletePortfolioDocument, saveSkill } from '../../services/firestoreService';
import type { Skill } from '../../types/portfolio';
import { useAdminData } from './AdminDataContext';

const EMPTY_SKILL: Omit<Skill, 'id'> = {
  name: '',
  category: '',
  proficiency: 85,
  icon: 'Code2',
  planetId: 'planet-systems',
  order: 1,
};

export function AdminSkillsPage() {
  const { bundle, refreshAdminData, showToast, requestConfirm } = useAdminData();
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Skill, 'id'>>(EMPTY_SKILL);
  const [saving, setSaving] = useState(false);

  usePageMetadata('إدارة المهارات — لوحة التحكم');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bundle.skills;
    return bundle.skills.filter(
      (s) => s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
    );
  }, [bundle.skills, search]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_SKILL,
      planetId: bundle.planets[0]?.id || 'planet-systems',
      order: bundle.skills.length + 1,
    });
    setDrawerOpen(true);
  };

  const openEdit = (item: Skill) => {
    setEditingId(item.id);
    const { id: _id, ...rest } = item;
    setForm(rest);
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.category.trim()) {
      showToast('اسم المهارة والتصنيف حقول مطلوبة.', 'error');
      return;
    }
    setSaving(true);
    try {
      await saveSkill(form, editingId || undefined);
      await refreshAdminData();
      setDrawerOpen(false);
      showToast(editingId ? 'تم تحديث المهارة.' : 'تمت إضافة المهارة.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل حفظ المهارة.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (item: Skill) => {
    requestConfirm({
      title: `حذف "${item.name}"؟`,
      message: 'سيتم حذف هذه المهارة نهائياً من قاعدة البيانات.',
      confirmLabel: 'حذف المهارة',
      onConfirm: async () => {
        await deletePortfolioDocument('skills', item.id);
        await refreshAdminData();
        showToast('تم حذف المهارة.');
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">المهارات</h1>
          <p className="text-sm text-zinc-400 mt-1">إدارة المهارات الإبداعية والتقنية ومستوى إتقانها.</p>
        </div>
        <button
          type="button"
          data-tour-id="tour-skills-section"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة مهارة</span>
        </button>
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-zinc-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ابحث في المهارات..."
          className="w-full ps-10 pe-4 py-2.5 rounded-xl border border-zinc-800 bg-[#0d0f17] text-sm text-white placeholder:text-zinc-500"
        />
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-[#0d0f17] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 text-[11px] text-zinc-500">
                <th className="py-3.5 px-4">المهارة</th>
                <th className="py-3.5 px-4">التصنيف</th>
                <th className="py-3.5 px-4">مستوى الإتقان</th>
                <th className="py-3.5 px-4 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-sm">
              {filtered.length === 0 ? (
                <tr><td colSpan={4} className="py-10 text-center text-zinc-500">لا توجد مهارات مضافة بعد.</td></tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-4 font-medium text-white">{item.name}</td>
                    <td className="py-3.5 px-4 text-xs text-zinc-400">{item.category}</td>
                    <td className="py-3.5 px-4 font-mono text-xs text-zinc-300 tabular-nums">{item.proficiency}%</td>
                    <td className="py-3.5 px-4 text-left">
                      <div className="inline-flex items-center gap-2">
                        <button type="button" onClick={() => openEdit(item)} aria-label={`تعديل ${item.name}`} className="p-2 rounded-lg border border-zinc-800 text-zinc-300 hover:text-white"><Pencil className="w-3.5 h-3.5" /></button>
                        <button type="button" onClick={() => handleDelete(item)} aria-label={`حذف ${item.name}`} className="p-2 rounded-lg border border-zinc-800 text-rose-400 hover:bg-rose-500/10"><Trash2 className="w-3.5 h-3.5" /></button>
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
              <h2 className="text-xl font-semibold text-white">{editingId ? 'تعديل المهارة' : 'إضافة مهارة'}</h2>
              <button type="button" onClick={() => setDrawerOpen(false)} className="p-2 text-zinc-400 hover:text-white"><X className="w-4 h-4" /></button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">اسم المهارة *</label>
                <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">التصنيف *</label>
                  <input type="text" required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">الكوكب المرتبط</label>
                  <select value={form.planetId} onChange={(e) => setForm({ ...form, planetId: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white">
                    {bundle.planets.map((p) => (<option key={p.id} value={p.id}>{p.jobTitle}</option>))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">مستوى الإتقان ({form.proficiency}%)</label>
                <input type="range" min={0} max={100} value={form.proficiency} onChange={(e) => setForm({ ...form, proficiency: Number(e.target.value) })} className="w-full" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">اسم الأيقونة</label>
                  <input type="text" dir="ltr" value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left" />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">الترتيب</label>
                  <input type="number" min={0} value={form.order} onChange={(e) => setForm({ ...form, order: Number(e.target.value) })} className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white tabular-nums" />
                </div>
              </div>
              <div className="pt-4 border-t border-zinc-800 flex justify-end gap-3">
                <button type="button" onClick={() => setDrawerOpen(false)} className="px-4 py-2 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-300">إلغاء</button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-50">{saving ? 'جارٍ الحفظ...' : 'حفظ المهارة'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
