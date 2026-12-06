import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { FileUploadButton } from '../../components/admin/FileUploadButton';
import { SafeImage } from '../../components/common/SafeMedia';
import { usePageMetadata } from '../../context/PortfolioContext';
import { deletePortfolioDocument, savePlanet } from '../../services/firestoreService';
import type { Planet } from '../../types/portfolio';
import { isSafeMediaOrWebUrl, isValidHexColor } from '../../utils/validation';
import { useAdminData } from './AdminDataContext';

const PLANET_COLOR_PALETTE = [
  '#e8a468',
  '#7eb6eb',
  '#d47d64',
  '#82c7b8',
  '#a996e8',
  '#e6c875',
  '#7bc9e8',
  '#d98da9',
];

const BUILTIN_TEXTURE_PRESETS = [
  { label: 'سطح صخري داكن', url: '/src/assets/images/planet_equirect_solis_1796041057729.jpg' },
  { label: 'عملاق جليدي مخطط', url: '/src/assets/images/planet_equirect_vespera_1796041058972.jpg' },
  { label: 'كوكب بازلتي بفوهات', url: '/src/assets/images/planet_equirect_kaelis_1796041059389.jpg' },
  { label: 'سطح جليدي متصدع', url: '/src/assets/images/planet_equirect_nereus_1796041058962.jpg' },
  { label: 'كوكب الكثبان والأخاديد', url: '/src/assets/images/planet_equirect_lyra_1796041059566.jpg' },
];

const EMPTY_PLANET: Omit<Planet, 'id'> = {
  name: '',
  jobTitle: '',
  description: '',
  color: '#e8a468',
  textureUrl: BUILTIN_TEXTURE_PRESETS[0].url,
  orbitRadius: 15,
  orbitSpeed: 0.06,
  orbitAngle: 0.5,
  size: 1.45,
  hasRings: false,
  visible: true,
  order: 1,
  highlights: [],
};

export function AdminPlanetsPage() {
  const { bundle, refreshAdminData, showToast, requestConfirm } = useAdminData();
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState<Omit<Planet, 'id'>>(EMPTY_PLANET);
  const [highlightsText, setHighlightsText] = useState('');
  const [saving, setSaving] = useState(false);

  usePageMetadata('المسميات والمدارات — لوحة التحكم');

  const activeCount = useMemo(
    () => bundle.planets.filter((p) => p.visible).length,
    [bundle.planets]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bundle.planets;
    return bundle.planets.filter(
      (p) => p.jobTitle.toLowerCase().includes(q) || p.name.toLowerCase().includes(q)
    );
  }, [bundle.planets, search]);

  const openCreate = () => {
    const idx = bundle.planets.length;
    const autoColor = PLANET_COLOR_PALETTE[idx % PLANET_COLOR_PALETTE.length];
    const autoTexture = BUILTIN_TEXTURE_PRESETS[idx % BUILTIN_TEXTURE_PRESETS.length].url;
    const autoAngle = Number(((idx * 2.39996) % 6.28).toFixed(2));
    const autoRadius = Number(Math.min(24.5, 11.4 + idx * 2.4).toFixed(1));
    const autoSpeed = Number(Math.max(0.025, 0.085 - idx * 0.01).toFixed(3));

    setEditingId(null);
    setForm({
      ...EMPTY_PLANET,
      color: autoColor,
      textureUrl: autoTexture,
      orbitRadius: autoRadius,
      orbitSpeed: autoSpeed,
      orbitAngle: autoAngle,
      size: 1.5,
      order: idx + 1,
      visible: true,
    });
    setHighlightsText('');
    setDrawerOpen(true);
  };

  const openEdit = (planet: Planet) => {
    setEditingId(planet.id);
    const { id: _id, ...rest } = planet;
    setForm(rest);
    setHighlightsText(planet.highlights.join('\n'));
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.jobTitle.trim()) {
      showToast('المسمى الوظيفي مطلوب.', 'error');
      return;
    }
    if (!isValidHexColor(form.color)) {
      showToast('يجب إدخال لون كوكب بصيغة Hex صحيحة (مثل #e8a468).', 'error');
      return;
    }
    if (!isSafeMediaOrWebUrl(form.textureUrl)) {
      showToast('يجب أن يكون رابط الخامة بصيغة http/https أو مسار محلي صالح.', 'error');
      return;
    }

    setSaving(true);
    try {
      const highlights = highlightsText
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const resolvedName = form.name.trim() || form.jobTitle.trim();
      await savePlanet({ ...form, name: resolvedName, highlights }, editingId || undefined);
      await refreshAdminData();
      setDrawerOpen(false);
      showToast(editingId ? 'تم تحديث المسمى والمدار.' : 'تم إنشاء المسمى والكوكب الجديد.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل حفظ الكوكب.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (planet: Planet) => {
    requestConfirm({
      title: `حذف "${planet.jobTitle}"؟`,
      message: 'سيتم حذف هذا المسمى وكوكبه المداري نهائياً من قاعدة البيانات. ستبقى المشاريع المرتبطة حتى تعيد ربطها.',
      confirmLabel: 'حذف المسمى',
      onConfirm: async () => {
        await deletePortfolioDocument('planets', planet.id);
        await refreshAdminData();
        showToast(`تم حذف ${planet.jobTitle}.`);
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">المسميات والمدارات</h1>
          <p className="text-sm text-zinc-400 mt-1">
            أضف أو عدّل أي مسمى وظيفي ليظهر ككوكب يدور حول الثقب الأسود ({activeCount} مداراً نشطاً).
          </p>
        </div>

        <button
          type="button"
          data-tour-id="tour-planets-add"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة مسمى / كوكب</span>
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-zinc-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ابحث في المسميات..."
          className="w-full ps-10 pe-4 py-2.5 rounded-xl border border-zinc-800 bg-[#0d0f17] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/70"
        />
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-zinc-800 bg-[#0d0f17] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 text-[11px] text-zinc-500">
                <th className="py-3.5 px-4">الترتيب</th>
                <th className="py-3.5 px-4">المسمى ولون الكوكب</th>
                <th className="py-3.5 px-4">المدار</th>
                <th className="py-3.5 px-4">المشاريع</th>
                <th className="py-3.5 px-4">الحالة</th>
                <th className="py-3.5 px-4 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-zinc-500">
                    لا توجد مسميات مضافة بعد. اضغط &ldquo;إضافة مسمى / كوكب&rdquo; لإنشاء مدار جديد.
                  </td>
                </tr>
              ) : (
                filtered.map((planet) => {
                  const linkedProjects = bundle.projects.filter((p) => p.planetId === planet.id).length;
                  return (
                    <tr key={planet.id} className="hover:bg-white/[0.02]">
                      <td className="py-3.5 px-4 font-mono text-xs text-zinc-400 tabular-nums">
                        {planet.order}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <span
                            className="w-6 h-6 rounded-full shrink-0 border border-white/20"
                            style={{ backgroundColor: planet.color }}
                          />
                          <div>
                            <p className="font-medium text-white">{planet.jobTitle}</p>
                            {planet.name && planet.name !== planet.jobTitle && (
                              <p className="text-xs text-zinc-500">{planet.name}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td dir="ltr" className="py-3.5 px-4 font-mono text-xs text-zinc-400 tabular-nums text-right">
                        R {planet.orbitRadius} · v {planet.orbitSpeed}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-zinc-300 tabular-nums">
                        {linkedProjects}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <span className={planet.visible ? 'text-emerald-400' : 'text-zinc-500'}>
                          {planet.visible ? 'مدار نشط' : 'مخفي'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-left">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(planet)}
                            aria-label={`تعديل ${planet.jobTitle}`}
                            className="p-2 rounded-lg border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-600"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(planet)}
                            aria-label={`حذف ${planet.jobTitle}`}
                            className="p-2 rounded-lg border border-zinc-800 text-rose-400 hover:bg-rose-500/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create / Edit Modal */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-2xl w-full rounded-2xl border border-zinc-800 bg-[#0d0f17] p-6 sm:p-8 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-white">
                {editingId ? 'تعديل المسمى والمدار' : 'إضافة مسمى ومدار'}
              </h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-2 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    المسمى الوظيفي *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="مثال: مخرج أفلام، مدير إبداعي"
                    value={form.jobTitle}
                    onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    التسمية الداخلية (اختياري)
                  </label>
                  <input
                    type="text"
                    placeholder="تستخدم المسمى الوظيفي تلقائياً"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">الوصف</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">لون الكوكب (Hex) *</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={isValidHexColor(form.color) ? form.color : '#e8a468'}
                      onChange={(e) => setForm({ ...form, color: e.target.value })}
                      className="w-11 h-10 rounded-lg border border-zinc-800 bg-[#07080c] cursor-pointer"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={form.color}
                      onChange={(e) => setForm({ ...form, color: e.target.value })}
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm font-mono text-white text-left"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    خامة السطح الجاهزة
                  </label>
                  <select
                    value={
                      BUILTIN_TEXTURE_PRESETS.some((t) => t.url === form.textureUrl)
                        ? form.textureUrl
                        : ''
                    }
                    onChange={(e) => {
                      if (e.target.value) {
                        setForm({ ...form, textureUrl: e.target.value });
                      }
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  >
                    <option value="">رابط خامة مخصص</option>
                    {BUILTIN_TEXTURE_PRESETS.map((preset) => (
                      <option key={preset.url} value={preset.url}>
                        {preset.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  رابط خريطة سطح الكوكب
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={form.textureUrl}
                    onChange={(e) => setForm({ ...form, textureUrl: e.target.value })}
                    placeholder="https://... أو ارفع صورة خامة"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left"
                  />
                  <FileUploadButton
                    kind="image"
                    label="رفع خامة"
                    onUploaded={([url]) => {
                      if (url) {
                        setForm((prev) => ({ ...prev, textureUrl: url }));
                        showToast('تم رفع صورة الخامة وحفظها في مجلد public.');
                      }
                    }}
                    onError={(msg) => showToast(msg, 'error')}
                  />
                </div>
              </div>

              {form.textureUrl && (
                <div className="h-24 w-48 rounded-xl overflow-hidden border border-zinc-800">
                  <SafeImage src={form.textureUrl} alt="معاينة الخامة" className="w-full h-full object-cover" />
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">نصف القطر</label>
                  <input
                    type="number"
                    step="0.5"
                    min={5}
                    max={60}
                    value={form.orbitRadius}
                    onChange={(e) => setForm({ ...form, orbitRadius: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">السرعة</label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    max={2}
                    value={form.orbitSpeed}
                    onChange={(e) => setForm({ ...form, orbitSpeed: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">زاوية البداية</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    max={6.28}
                    value={form.orbitAngle}
                    onChange={(e) => setForm({ ...form, orbitAngle: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">الحجم</label>
                  <input
                    type="number"
                    step="0.1"
                    min={0.4}
                    max={4}
                    value={form.size}
                    onChange={(e) => setForm({ ...form, size: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">الترتيب</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={form.order}
                    onChange={(e) => setForm({ ...form, order: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">
                  أبرز النقاط والمميزات (سطر لكل نقطة)
                </label>
                <textarea
                  rows={3}
                  value={highlightsText}
                  onChange={(e) => setHighlightsText(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                />
              </div>

              <div className="flex flex-wrap gap-6 pt-2">
                <label className="inline-flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.hasRings}
                    onChange={(e) => setForm({ ...form, hasRings: e.target.checked })}
                  />
                  <span>حلقات حول الكوكب</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.visible}
                    onChange={(e) => setForm({ ...form, visible: e.target.checked })}
                  />
                  <span>إظهار المدار في الموقع</span>
                </label>
              </div>

              <div className="pt-4 border-t border-zinc-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="px-4 py-2 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-300"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-50"
                >
                  {saving ? 'جارٍ الحفظ...' : 'حفظ المسمى والمدار'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
