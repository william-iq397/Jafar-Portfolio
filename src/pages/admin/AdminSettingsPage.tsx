import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { MediaUploadButton } from '../../components/admin/MediaUploadButton';
import { SafeImage } from '../../components/common/SafeMedia';
import { usePageMetadata } from '../../context/PortfolioContext';
import { saveGeneralSettings } from '../../services/firestoreService';
import type { GeneralSettings } from '../../types/portfolio';
import { isSafeMediaOrWebUrl } from '../../utils/validation';
import { useAdminData } from './AdminDataContext';

export function AdminSettingsPage() {
  const { bundle, refreshAdminData, showToast } = useAdminData();
  const [form, setForm] = useState<GeneralSettings>(bundle.settings);
  const [interestsText, setInterestsText] = useState(bundle.settings.interests.join(', '));
  const [saving, setSaving] = useState(false);

  usePageMetadata('General Settings — Portfolio Admin');

  useEffect(() => {
    setForm(bundle.settings);
    setInterestsText(bundle.settings.interests.join(', '));
  }, [bundle.settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.ownerName.trim() || !form.initials.trim() || !form.headline.trim()) {
      showToast('Owner name, initials, and headline are required.', 'error');
      return;
    }
    if (!isSafeMediaOrWebUrl(form.profileImageUrl) || !isSafeMediaOrWebUrl(form.resumeUrl)) {
      showToast('Profile image URL and Resume URL must be valid http/https or local paths.', 'error');
      return;
    }

    setSaving(true);
    try {
      const interests = interestsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await saveGeneralSettings({
        ...form,
        interests,
        isDemo: false,
      });
      await refreshAdminData();
      showToast('General settings saved to Firestore.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-white">General Settings</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Configure owner identity, biography, resume PDF URL, location, and availability.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-zinc-800 bg-[#0d0f17] p-6 sm:p-8 space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-mono text-zinc-400 mb-1.5">Owner Name *</label>
            <input
              type="text"
              required
              value={form.ownerName}
              onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5">Initials / Logo *</label>
            <input
              type="text"
              required
              maxLength={12}
              value={form.initials}
              onChange={(e) => setForm({ ...form, initials: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-mono text-zinc-400 mb-1.5">Professional Headline *</label>
          <input
            type="text"
            required
            value={form.headline}
            onChange={(e) => setForm({ ...form, headline: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
          />
        </div>

        <div>
          <label className="block text-xs font-mono text-zinc-400 mb-1.5">Homepage Introduction</label>
          <textarea
            rows={2}
            value={form.introText}
            onChange={(e) => setForm({ ...form, introText: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
          />
        </div>

        <div>
          <label className="block text-xs font-mono text-zinc-400 mb-1.5">Biography (About Page)</label>
          <textarea
            rows={5}
            value={form.bio}
            onChange={(e) => setForm({ ...form, bio: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_120px] gap-4 items-end">
          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5">
              Profile Image URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={form.profileImageUrl}
                onChange={(e) => setForm({ ...form, profileImageUrl: e.target.value })}
                placeholder="https://... or upload an image"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
              />
              <MediaUploadButton
                kind="image"
                label="Upload Photo"
                onUploaded={([url]) => {
                  if (url) {
                    setForm((prev) => ({ ...prev, profileImageUrl: url }));
                    showToast('Profile image uploaded.');
                  }
                }}
                onError={(msg) => showToast(msg, 'error')}
              />
            </div>
          </div>
          <div className="w-28 h-20 rounded-xl overflow-hidden border border-zinc-800 bg-[#07080c]">
            <SafeImage
              src={form.profileImageUrl}
              alt="Profile preview"
              fallbackLabel="Preview"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-mono text-zinc-400 mb-1.5">
            Resume / CV PDF URL (optional)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={form.resumeUrl}
              onChange={(e) => setForm({ ...form, resumeUrl: e.target.value })}
              placeholder="https://... or upload a PDF"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
            />
            <MediaUploadButton
              kind="raw"
              label="Upload PDF"
              onUploaded={([url]) => {
                if (url) {
                  setForm((prev) => ({ ...prev, resumeUrl: url }));
                  showToast('Resume PDF uploaded.');
                }
              }}
              onError={(msg) => showToast(msg, 'error')}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5">Location</label>
            <input
              type="text"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5">Years Experience</label>
            <input
              type="number"
              min={0}
              max={80}
              value={form.yearsExperience}
              onChange={(e) => setForm({ ...form, yearsExperience: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white tabular-nums focus:outline-none focus:border-amber-400/70"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5">Availability Status</label>
            <input
              type="text"
              value={form.availability}
              onChange={(e) => setForm({ ...form, availability: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
            />
          </div>
          <div>
            <label className="block text-xs font-mono text-zinc-400 mb-1.5">Contact Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-mono text-zinc-400 mb-1.5">
            Personal Interests (comma separated)
          </label>
          <input
            type="text"
            value={interestsText}
            onChange={(e) => setInterestsText(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
          />
        </div>

        <div className="pt-4 border-t border-zinc-800 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-sm font-medium hover:bg-white disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save General Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
