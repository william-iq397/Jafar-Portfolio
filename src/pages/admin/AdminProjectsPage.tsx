import React, { useMemo, useState } from 'react';
import { HardDrive, Pencil, Plus, Search, Sparkles, Trash2, X } from 'lucide-react';
import { CoverImageResizer } from '../../components/admin/CoverImageResizer';
import { FileUploadButton } from '../../components/admin/FileUploadButton';
import { GoogleDriveImagePicker } from '../../components/admin/GoogleDriveImagePicker';
import { GoogleDriveVideoPicker } from '../../components/admin/GoogleDriveVideoPicker';
import {
  EXAMPLE_GALLERY_IMAGES,
  ProjectGalleryManager,
} from '../../components/admin/ProjectGalleryManager';
import { SafeImage, VideoEmbed } from '../../components/common/SafeMedia';
import { usePageMetadata } from '../../context/PortfolioContext';
import { deletePortfolioDocument, saveProject } from '../../services/firestoreService';
import type { Project } from '../../types/portfolio';
import {
  DEFAULT_COVER_DIMENSIONS,
  parseCoverImageSpec,
  serializeCoverImageSpec,
  type CoverImageDimensions,
} from '../../utils/coverImageSpec';
import {
  parseProjectGallery,
  serializeProjectGallery,
  type GalleryGridColumns,
} from '../../utils/gallerySpec';
import { isSafeMediaOrWebUrl } from '../../utils/validation';
import { useAdminData } from './AdminDataContext';

const EMPTY_PROJECT: Omit<Project, 'id'> = {
  title: '',
  shortDescription: '',
  detailedDescription: '',
  coverImageUrl: '',
  galleryUrls: [],
  videoUrl: '',
  technologies: [],
  category: '',
  liveUrl: '',
  githubUrl: '',
  planetId: 'planet-systems',
  featured: false,
  published: true,
  order: 1,
};

export function AdminProjectsPage() {
  const { bundle, refreshAdminData, showToast, requestConfirm } = useAdminData();
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Omit<Project, 'id'>>(EMPTY_PROJECT);
  const [coverDims, setCoverDims] = useState<CoverImageDimensions>({ ...DEFAULT_COVER_DIMENSIONS });
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [galleryColumns, setGalleryColumns] = useState<GalleryGridColumns>(2);
  const [techText, setTechText] = useState('');
  const [saving, setSaving] = useState(false);
  const [creatingExample, setCreatingExample] = useState(false);
  const [drivePickerOpen, setDrivePickerOpen] = useState(false);
  const [driveCoverPickerOpen, setDriveCoverPickerOpen] = useState(false);

  usePageMetadata('إدارة المشاريع — لوحة التحكم');

  const planetNameById = useMemo(() => {
    const map: Record<string, string> = {};
    bundle.planets.forEach((p) => {
      map[p.id] = p.jobTitle || p.name;
    });
    return map;
  }, [bundle.planets]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return bundle.projects;
    return bundle.projects.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.technologies.some((t) => t.toLowerCase().includes(q))
    );
  }, [bundle.projects, search]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      ...EMPTY_PROJECT,
      planetId: bundle.planets[0]?.id || 'planet-systems',
      order: bundle.projects.length + 1,
    });
    setCoverDims({ ...DEFAULT_COVER_DIMENSIONS });
    setGalleryImages([]);
    setGalleryColumns(2);
    setTechText('');
    setDrawerOpen(true);
  };

  const openEdit = (project: Project) => {
    setEditingId(project.id);
    const { id: _id, ...rest } = project;
    const parsedCover = parseCoverImageSpec(project.coverImageUrl);
    const parsedGallery = parseProjectGallery(project.galleryUrls);
    setForm({ ...rest, coverImageUrl: parsedCover.baseUrl, githubUrl: '', liveUrl: '' });
    setCoverDims(parsedCover.dimensions);
    setGalleryImages(parsedGallery.urls);
    setGalleryColumns(parsedGallery.columns);
    setTechText(project.technologies.join(', '));
    setDrawerOpen(true);
  };

  const handleCreateExampleProject = async () => {
    setCreatingExample(true);
    try {
      const targetPlanetId = bundle.planets[0]?.id || 'planet-film';
      await saveProject({
        title: 'Nocturne in Obsidian — Photo & Film Monograph',
        shortDescription:
          'Editorial visual series showcasing multi-image plates arranged in a responsive two-column desktop and single-column mobile grid.',
        detailedDescription:
          'Example Project: Demonstrates presenting multiple curated images in a controlled custom order alongside a two-column desktop grid (automatically collapsing to one column on mobile). You can edit this project to reorder plates, switch between 1 and 2 columns, or replace images from Google Drive or local uploads.',
        coverImageUrl: EXAMPLE_GALLERY_IMAGES[0],
        galleryUrls: serializeProjectGallery(EXAMPLE_GALLERY_IMAGES, 2),
        videoUrl: '',
        technologies: ['35mm Plates', 'Art Direction', 'Editorial Grid', 'Color Grading'],
        category: 'Visual Series',
        liveUrl: '',
        githubUrl: '',
        planetId: targetPlanetId,
        featured: true,
        published: true,
        order: bundle.projects.length + 1,
      });
      await refreshAdminData();
      showToast('تمت إضافة مشروع مثال بمعرض من 4 صور (عمودان على الكمبيوتر وعمود على الجوال).');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'تعذر إنشاء مشروع المثال.', 'error');
    } finally {
      setCreatingExample(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.shortDescription.trim()) {
      showToast('عنوان المشروع والوصف المختصر حقول مطلوبة.', 'error');
      return;
    }

    const serializedCoverUrl = serializeCoverImageSpec(form.coverImageUrl, coverDims);
    const serializedGallery = serializeProjectGallery(galleryImages, galleryColumns);
    const urlsToCheck = [serializedCoverUrl, form.videoUrl, ...serializedGallery];
    if (urlsToCheck.some((u) => !isSafeMediaOrWebUrl(u))) {
      showToast('أحد الروابط المدخلة غير صالح أو غير آمن.', 'error');
      return;
    }

    const technologies = techText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await saveProject(
        {
          ...form,
          coverImageUrl: serializedCoverUrl,
          galleryUrls: serializedGallery,
          githubUrl: '',
          liveUrl: '',
          technologies,
        },
        editingId || undefined
      );
      await refreshAdminData();
      setDrawerOpen(false);
      showToast(editingId ? 'تم تحديث المشروع.' : 'تم إنشاء المشروع بنجاح.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل حفظ المشروع.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (project: Project) => {
    requestConfirm({
      title: `حذف "${project.title}"؟`,
      message: 'سيتم حذف هذا المشروع نهائياً من قاعدة البيانات.',
      confirmLabel: 'حذف المشروع',
      onConfirm: async () => {
        await deletePortfolioDocument('projects', project.id);
        await refreshAdminData();
        showToast('تم حذف المشروع.');
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">المشاريع</h1>
          <p className="text-sm text-zinc-400 mt-1">
            إنشاء وتعديل المشاريع مع صور الغلاف، معارض الصور (من Drive أو محلياً) بتوزيع عمود أو عمودين، والفيديوهات.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={creatingExample}
            onClick={() => void handleCreateExampleProject()}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-amber-400/35 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20 text-xs font-medium whitespace-nowrap disabled:opacity-50"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{creatingExample ? 'جارٍ الإضافة...' : 'إضافة مشروع مثال بالصور'}</span>
          </button>

          <button
            type="button"
            data-tour-id="tour-projects-add"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مشروع</span>
          </button>
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-zinc-500 absolute right-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ابحث في المشاريع..."
          className="w-full ps-10 pe-4 py-2.5 rounded-xl border border-zinc-800 bg-[#0d0f17] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/70"
        />
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-[#0d0f17] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 text-[11px] text-zinc-500">
                <th className="py-3.5 px-4">المشروع</th>
                <th className="py-3.5 px-4">الكوكب / التخصص</th>
                <th className="py-3.5 px-4">التصنيف</th>
                <th className="py-3.5 px-4">الحالة</th>
                <th className="py-3.5 px-4 text-left">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-zinc-500">
                    لا توجد مشاريع مطابقة.
                  </td>
                </tr>
              ) : (
                filtered.map((proj) => {
                  const galleryInfo = parseProjectGallery(proj.galleryUrls);
                  return (
                  <tr key={proj.id} className="hover:bg-white/[0.02]">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-10 rounded-lg overflow-hidden border border-zinc-800 shrink-0">
                          <SafeImage src={proj.coverImageUrl} alt={proj.title} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-white truncate max-w-xs">{proj.title}</p>
                          <p className="text-xs text-zinc-500 truncate max-w-xs">
                            {proj.technologies.slice(0, 3).join(' · ')}
                            {galleryInfo.urls.length > 0 && (
                              <span className="text-amber-300/90">
                                {proj.technologies.length > 0 ? ' · ' : ''}
                                {galleryInfo.urls.length} صور ({galleryInfo.columns === 2 ? 'عمودان' : 'عمود'})
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-300">
                      {planetNameById[proj.planetId] || proj.planetId}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-zinc-400">{proj.category || '—'}</td>
                    <td className="py-3.5 px-4 text-xs">
                      <span className={proj.published ? 'text-emerald-400' : 'text-zinc-500'}>
                        {proj.published ? 'منشور' : 'مسودة'}
                      </span>
                      {proj.featured && <span className="text-amber-300 ms-2">· مميز</span>}
                    </td>
                    <td className="py-3.5 px-4 text-left">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(proj)}
                          aria-label={`تعديل ${proj.title}`}
                          className="p-2 rounded-lg border border-zinc-800 text-zinc-300 hover:text-white"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(proj)}
                          aria-label={`حذف ${proj.title}`}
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

      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <div className="max-w-3xl w-full rounded-2xl border border-zinc-800 bg-[#0d0f17] p-6 sm:p-8 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-white">
                {editingId ? 'تعديل المشروع' : 'إضافة مشروع جديد'}
              </h2>
              <button type="button" onClick={() => setDrawerOpen(false)} className="p-2 text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">عنوان المشروع *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">الكوكب المرتبط *</label>
                  <select
                    value={form.planetId}
                    onChange={(e) => setForm({ ...form, planetId: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  >
                    {bundle.planets.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.jobTitle}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">وصف مختصر *</label>
                <textarea
                  rows={2}
                  required
                  value={form.shortDescription}
                  onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs text-zinc-400 mb-1.5">تفاصيل المشروع الكاملة</label>
                <textarea
                  rows={4}
                  value={form.detailedDescription}
                  onChange={(e) => setForm({ ...form, detailedDescription: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                />
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">صورة الغلاف</label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={form.coverImageUrl}
                      onChange={(e) => setForm({ ...form, coverImageUrl: e.target.value })}
                      placeholder="https://... أو ارفع صورة"
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left"
                    />
                    <FileUploadButton
                      kind="image"
                      label="رفع الغلاف"
                      onUploaded={([url]) => {
                        if (url) {
                          setForm((prev) => ({ ...prev, coverImageUrl: url }));
                          showToast('تم رفع صورة الغلاف بنجاح.');
                        }
                      }}
                      onError={(msg) => showToast(msg, 'error')}
                    />
                    <button
                      type="button"
                      onClick={() => setDriveCoverPickerOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-700 bg-[#121521] hover:bg-[#191d2d] text-xs font-medium text-zinc-100 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <HardDrive className="w-3.5 h-3.5" />
                      <span>من Drive</span>
                    </button>
                  </div>
                </div>
                <CoverImageResizer
                  imageUrl={form.coverImageUrl}
                  dimensions={coverDims}
                  onChange={setCoverDims}
                />
              </div>

              <ProjectGalleryManager
                images={galleryImages}
                columns={galleryColumns}
                onChangeImages={setGalleryImages}
                onChangeColumns={setGalleryColumns}
                onNotify={showToast}
              />

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs text-zinc-400">
                    رابط الفيديو (Google Drive أو YouTube أو Vimeo)
                  </label>
                  <button
                    type="button"
                    onClick={() => setDrivePickerOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 bg-[#121521] hover:bg-[#191d2d] text-[11px] font-medium text-zinc-100 transition-colors"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    <span>اختيار أو رفع من Google Drive</span>
                  </button>
                </div>
                <input
                  type="text"
                  dir="ltr"
                  value={form.videoUrl}
                  onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                  placeholder="https://drive.google.com/file/d/.../view أو رابط YouTube"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left"
                />
                {form.videoUrl && (
                  <div className="mt-3 max-w-md">
                    <VideoEmbed
                      url={form.videoUrl}
                      title="معاينة الفيديو"
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_120px] gap-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">التصنيف</label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">
                    الأدوات والتقنيات (مفصولة بفاصلة إنجليزية ,)
                  </label>
                  <input
                    type="text"
                    value={techText}
                    onChange={(e) => setTechText(e.target.value)}
                    placeholder="DaVinci Resolve, 35mm, Typography"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-zinc-400 mb-1.5">الترتيب</label>
                  <input
                    type="number"
                    min={0}
                    max={1000}
                    value={form.order}
                    onChange={(e) => setForm({ ...form, order: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white tabular-nums"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-2">
                <label className="inline-flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.featured}
                    onChange={(e) => setForm({ ...form, featured: e.target.checked })}
                  />
                  <span>مميز في الصفحة الرئيسية</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.published}
                    onChange={(e) => setForm({ ...form, published: e.target.checked })}
                  />
                  <span>منشور</span>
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
                  {saving ? 'جارٍ الحفظ...' : 'حفظ المشروع'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <GoogleDriveVideoPicker
        open={drivePickerOpen}
        onClose={() => setDrivePickerOpen(false)}
        onSelectVideo={({ videoUrl, name }) => {
          setForm((prev) => ({
            ...prev,
            videoUrl,
            coverImageUrl: prev.coverImageUrl || videoUrl,
          }));
          showToast(`تم ربط الفيديو «${name}» من Google Drive بنجاح.`);
        }}
      />

      <GoogleDriveImagePicker
        open={driveCoverPickerOpen}
        onClose={() => setDriveCoverPickerOpen(false)}
        onSelectImages={([firstUrl]) => {
          if (firstUrl) {
            setForm((prev) => ({ ...prev, coverImageUrl: firstUrl }));
            showToast('تم اختيار صورة الغلاف من Google Drive بنجاح.');
          }
        }}
      />
    </div>
  );
}
