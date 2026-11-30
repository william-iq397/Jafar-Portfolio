import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { MediaUploadButton } from '../../components/admin/MediaUploadButton';
import { SafeImage, VideoEmbed } from '../../components/common/SafeMedia';
import { usePageMetadata } from '../../context/PortfolioContext';
import { deletePortfolioDocument, saveProject } from '../../services/firestoreService';
import type { Project } from '../../types/portfolio';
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
  const [techText, setTechText] = useState('');
  const [galleryText, setGalleryText] = useState('');
  const [saving, setSaving] = useState(false);

  usePageMetadata('Projects Management — Portfolio Admin');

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
    setTechText('');
    setGalleryText('');
    setDrawerOpen(true);
  };

  const openEdit = (project: Project) => {
    setEditingId(project.id);
    const { id: _id, ...rest } = project;
    setForm(rest);
    setTechText(project.technologies.join(', '));
    setGalleryText(project.galleryUrls.join('\n'));
    setDrawerOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.shortDescription.trim()) {
      showToast('Title and short description are required.', 'error');
      return;
    }

    const galleryUrls = galleryText
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);

    const urlsToCheck = [form.coverImageUrl, form.videoUrl, form.liveUrl, form.githubUrl, ...galleryUrls];
    if (urlsToCheck.some((u) => !isSafeMediaOrWebUrl(u))) {
      showToast('One or more URLs have an invalid or unsafe format.', 'error');
      return;
    }

    const technologies = techText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    setSaving(true);
    try {
      await saveProject({ ...form, technologies, galleryUrls }, editingId || undefined);
      await refreshAdminData();
      setDrawerOpen(false);
      showToast(editingId ? 'Project updated.' : 'Project created.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save project.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (project: Project) => {
    requestConfirm({
      title: `Delete ${project.title}?`,
      message: 'This permanently deletes the project from Firestore.',
      confirmLabel: 'Delete Project',
      onConfirm: async () => {
        await deletePortfolioDocument('projects', project.id);
        await refreshAdminData();
        showToast('Project deleted.');
      },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Projects</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Create and edit case studies with cover images, gallery URLs, and video embeds.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Add Project</span>
        </button>
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search projects..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-zinc-800 bg-[#0d0f17] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/70"
        />
      </div>

      <div className="rounded-2xl border border-zinc-800 bg-[#0d0f17] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-zinc-800 text-[11px] font-mono text-zinc-500 uppercase">
                <th className="py-3.5 px-4">Project</th>
                <th className="py-3.5 px-4">Planet</th>
                <th className="py-3.5 px-4">Category</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-zinc-500">
                    No projects found.
                  </td>
                </tr>
              ) : (
                filtered.map((proj) => (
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
                        {proj.published ? 'Published' : 'Draft'}
                      </span>
                      {proj.featured && <span className="text-amber-300 ml-2">· Featured</span>}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(proj)}
                          aria-label={`Edit ${proj.title}`}
                          className="p-2 rounded-lg border border-zinc-800 text-zinc-300 hover:text-white"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(proj)}
                          aria-label={`Delete ${proj.title}`}
                          className="p-2 rounded-lg border border-zinc-800 text-rose-400 hover:bg-rose-500/10"
                        >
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
          <div className="max-w-3xl w-full rounded-2xl border border-zinc-800 bg-[#0d0f17] p-6 sm:p-8 my-8 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <h2 className="font-display text-xl font-semibold text-white">
                {editingId ? 'Edit Project' : 'Create Project'}
              </h2>
              <button type="button" onClick={() => setDrawerOpen(false)} className="p-2 text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-mono text-zinc-400 mb-1.5">Title *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono text-zinc-400 mb-1.5">Related Planet *</label>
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
                <label className="block text-xs font-mono text-zinc-400 mb-1.5">Short Description *</label>
                <textarea
                  rows={2}
                  required
                  value={form.shortDescription}
                  onChange={(e) => setForm({ ...form, shortDescription: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-zinc-400 mb-1.5">Detailed Case Study</label>
                <textarea
                  rows={4}
                  value={form.detailedDescription}
                  onChange={(e) => setForm({ ...form, detailedDescription: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-[1fr_160px] gap-4 items-end">
                <div>
                  <label className="block text-xs font-mono text-zinc-400 mb-1.5">Cover Image URL</label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={form.coverImageUrl}
                      onChange={(e) => setForm({ ...form, coverImageUrl: e.target.value })}
                      placeholder="https://... or upload an image"
                      className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                    />
                    <MediaUploadButton
                      kind="image"
                      label="Upload Cover"
                      onUploaded={([url]) => {
                        if (url) {
                          setForm((prev) => ({ ...prev, coverImageUrl: url }));
                          showToast('Cover image uploaded.');
                        }
                      }}
                      onError={(msg) => showToast(msg, 'error')}
                    />
                  </div>
                </div>
                <div className="h-24 rounded-xl overflow-hidden border border-zinc-800">
                  <SafeImage src={form.coverImageUrl} alt="Cover preview" className="w-full h-full object-cover" />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-mono text-zinc-400">
                    Gallery Image URLs (one per line)
                  </label>
                  <MediaUploadButton
                    kind="image"
                    multiple
                    label="Upload Gallery Images"
                    onUploaded={(urls) => {
                      if (urls.length > 0) {
                        setGalleryText((prev) =>
                          [...prev.split('\n').map((s) => s.trim()).filter(Boolean), ...urls].join('\n')
                        );
                        showToast(`Uploaded ${urls.length} gallery image${urls.length > 1 ? 's' : ''}.`);
                      }
                    }}
                    onError={(msg) => showToast(msg, 'error')}
                  />
                </div>
                <textarea
                  rows={2}
                  value={galleryText}
                  onChange={(e) => setGalleryText(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-mono text-zinc-400 mb-1.5">
                  Video URL (YouTube, Vimeo, or upload/paste .mp4)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={form.videoUrl}
                    onChange={(e) => setForm({ ...form, videoUrl: e.target.value })}
                    placeholder="https://youtube.com/watch?v=... or upload a video"
                    className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  />
                  <MediaUploadButton
                    kind="video"
                    label="Upload Video"
                    onUploaded={([url]) => {
                      if (url) {
                        setForm((prev) => ({ ...prev, videoUrl: url }));
                        showToast('Video uploaded.');
                      }
                    }}
                    onError={(msg) => showToast(msg, 'error')}
                  />
                </div>
                {form.videoUrl && (
                  <div className="mt-3 max-w-md">
                    <VideoEmbed url={form.videoUrl} title="Video preview" />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-mono text-zinc-400 mb-1.5">Category</label>
                  <input
                    type="text"
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono text-zinc-400 mb-1.5">Live Demo URL</label>
                  <input
                    type="text"
                    value={form.liveUrl}
                    onChange={(e) => setForm({ ...form, liveUrl: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono text-zinc-400 mb-1.5">GitHub URL</label>
                  <input
                    type="text"
                    value={form.githubUrl}
                    onChange={(e) => setForm({ ...form, githubUrl: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_120px] gap-4">
                <div>
                  <label className="block text-xs font-mono text-zinc-400 mb-1.5">
                    Technologies (comma separated)
                  </label>
                  <input
                    type="text"
                    value={techText}
                    onChange={(e) => setTechText(e.target.value)}
                    placeholder="Three.js, TypeScript, Firebase"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-mono text-zinc-400 mb-1.5">Order</label>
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
                  <span>Featured on Homepage</span>
                </label>
                <label className="inline-flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.published}
                    onChange={(e) => setForm({ ...form, published: e.target.checked })}
                  />
                  <span>Published</span>
                </label>
              </div>

              <div className="pt-4 border-t border-zinc-800 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="px-4 py-2 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
