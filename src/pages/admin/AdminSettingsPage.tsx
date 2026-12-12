import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Save } from 'lucide-react';
import { FileUploadButton } from '../../components/admin/FileUploadButton';
import { SafeImage } from '../../components/common/SafeMedia';
import { usePageMetadata } from '../../context/PortfolioContext';
import { downloadCvAsset, resolveMediaUrl } from '../../services/firestoreMediaService';
import { saveGeneralSettings } from '../../services/firestoreService';
import type { GeneralSettings } from '../../types/portfolio';
import { isSafeMediaOrWebUrl, sanitizeHref } from '../../utils/validation';
import { useAdminData } from './AdminDataContext';

export function AdminSettingsPage() {
  const { bundle, refreshAdminData, showToast } = useAdminData();
  const [form, setForm] = useState<GeneralSettings>(bundle.settings);
  const [interestsText, setInterestsText] = useState((bundle.settings.interests || []).join(', '));
  const [hasUnsavedEdits, setHasUnsavedEdits] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resolvedCvPreviewUrl, setResolvedCvPreviewUrl] = useState<string | null>(null);

  usePageMetadata('الإعدادات العامة — لوحة التحكم');

  useEffect(() => {
    if (!hasUnsavedEdits) {
      setForm({
        ...bundle.settings,
        availability: bundle.settings.availability ?? '',
        location: bundle.settings.location ?? '',
        interests: Array.isArray(bundle.settings.interests) ? bundle.settings.interests : [],
      });
      setInterestsText((bundle.settings.interests || []).join(', '));
    }
  }, [bundle.settings, hasUnsavedEdits]);

  const updateForm = (patch: Partial<GeneralSettings>) => {
    setHasUnsavedEdits(true);
    setForm((prev) => ({ ...prev, ...patch }));
  };

  useEffect(() => {
    const safe = sanitizeHref(form.resumeUrl || '', false);
    if (!safe) {
      setResolvedCvPreviewUrl(null);
      return undefined;
    }
    if (!safe.startsWith('/media/')) {
      setResolvedCvPreviewUrl(safe);
      return undefined;
    }
    let cancelled = false;
    void resolveMediaUrl(safe).then((url) => {
      if (!cancelled) setResolvedCvPreviewUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [form.resumeUrl]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.ownerName.trim() || !form.initials.trim() || !form.headline.trim()) {
      showToast('اسم المالك والأحرف الأولى والعنوان المهني حقول مطلوبة.', 'error');
      return;
    }
    if (!isSafeMediaOrWebUrl(form.profileImageUrl) || !isSafeMediaOrWebUrl(form.resumeUrl)) {
      showToast('يجب أن يكون رابط الصورة الشخصية ورابط السيرة الذاتية بصيغة صحيحة.', 'error');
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
      setHasUnsavedEdits(false);
      await refreshAdminData();
      showToast('تم حفظ الإعدادات العامة في قاعدة البيانات.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل حفظ الإعدادات.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">الإعدادات العامة</h1>
        <p className="text-sm text-zinc-400 mt-1">
          تعديل هوية صاحب الموقع، النبذة الشخصية، السيرة الذاتية PDF، الموقع، وحالة التوفر.
        </p>
      </div>

      <form
        data-tour-id="tour-settings-form"
        onSubmit={handleSubmit}
        className="rounded-2xl border border-zinc-800 bg-[#0d0f17] p-6 sm:p-8 space-y-6"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs text-zinc-400 mb-1.5">الاسم الكامل للمالك *</label>
            <input
              type="text"
              required
              value={form.ownerName ?? ''}
              onChange={(e) => updateForm({ ownerName: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">الأحرف الأولى / الشعار *</label>
            <input
              type="text"
              required
              maxLength={12}
              value={form.initials ?? ''}
              onChange={(e) => updateForm({ initials: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1.5">المسمى / العنوان المهني الرئيسي *</label>
          <input
            type="text"
            required
            value={form.headline ?? ''}
            onChange={(e) => updateForm({ headline: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1.5">المقدمة المختصرة في الصفحة الرئيسية</label>
          <textarea
            rows={2}
            value={form.introText ?? ''}
            onChange={(e) => updateForm({ introText: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
          />
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1.5">السيرة الذاتية التفصيلية (قسم من أنا)</label>
          <textarea
            rows={5}
            value={form.bio ?? ''}
            onChange={(e) => updateForm({ bio: e.target.value })}
            className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[1fr_120px] gap-4 items-end">
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">
              رابط الصورة الشخصية
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                dir="ltr"
                value={form.profileImageUrl ?? ''}
                onChange={(e) => updateForm({ profileImageUrl: e.target.value })}
                placeholder="https://... أو ارفع صورة"
                className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left focus:outline-none focus:border-amber-400/70"
              />
              <FileUploadButton
                kind="image"
                label="رفع صورة"
                onUploaded={([url]) => {
                  if (url) {
                    updateForm({ profileImageUrl: url });
                    showToast('تم رفع الصورة الشخصية بنجاح.');
                  }
                }}
                onError={(msg) => showToast(msg, 'error')}
              />
            </div>
          </div>
          <div className="w-28 h-20 rounded-xl overflow-hidden border border-zinc-800 bg-[#07080c]">
            <SafeImage
              src={form.profileImageUrl}
              alt="معاينة الصورة"
              fallbackLabel="معاينة"
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1.5">
            ملف السيرة الذاتية CV (PDF)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              dir="ltr"
              value={form.resumeUrl ?? ''}
              onChange={(e) => updateForm({ resumeUrl: e.target.value })}
              placeholder="/uploads/cv/... أو ارفع ملف PDF"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left focus:outline-none focus:border-amber-400/70"
            />
            <FileUploadButton
              kind="cv"
              label="رفع CV (PDF)"
              onUploaded={([url]) => {
                if (url) {
                  updateForm({ resumeUrl: url });
                  showToast('تم رفع ملف السيرة الذاتية بنجاح. اضغط حفظ الإعدادات لتفعيله.');
                }
              }}
              onError={(msg) => showToast(msg, 'error')}
            />
          </div>
          {sanitizeHref(form.resumeUrl, false) && (
            <div className="mt-2.5 flex flex-wrap items-center gap-4 text-xs">
              <button
                type="button"
                onClick={() => void downloadCvAsset(form.resumeUrl, 'CV.pdf')}
                className="inline-flex items-center gap-1.5 text-zinc-200 hover:text-white transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>تحميل السيرة الذاتية الحالية</span>
              </button>
              {resolvedCvPreviewUrl && (
                <a
                  href={resolvedCvPreviewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-zinc-400 hover:text-white transition-colors"
                >
                  <span>معاينة الملف</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">الموقع / المدينة</label>
            <input
              type="text"
              dir="auto"
              value={form.location ?? ''}
              onChange={(e) => updateForm({ location: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-amber-400/70"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">سنوات الخبرة</label>
            <input
              type="number"
              min={0}
              max={80}
              value={Number.isFinite(form.yearsExperience) ? form.yearsExperience : 0}
              onChange={(e) => updateForm({ yearsExperience: Number(e.target.value) })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white tabular-nums focus:outline-none focus:border-amber-400/70"
            />
          </div>
          <div>
            <label htmlFor="settings-availability" className="block text-xs text-zinc-400 mb-1.5">
              حالة التوفر
            </label>
            <input
              id="settings-availability"
              type="text"
              dir="auto"
              maxLength={120}
              value={form.availability ?? ''}
              onChange={(e) => updateForm({ availability: e.target.value })}
              placeholder="Accepting Select Commissions"
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-400/70"
            />
          </div>
          <div>
            <label className="block text-xs text-zinc-400 mb-1.5">البريد الإلكتروني للتواصل</label>
            <input
              type="email"
              dir="ltr"
              value={form.email ?? ''}
              onChange={(e) => updateForm({ email: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white text-left focus:outline-none focus:border-amber-400/70"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs text-zinc-400 mb-1.5">
            الاهتمامات الشخصية (مفصولة بفاصلة إنجليزية ,)
          </label>
          <input
            type="text"
            value={interestsText}
            onChange={(e) => {
              setHasUnsavedEdits(true);
              setInterestsText(e.target.value);
            }}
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
            <span>{saving ? 'جارٍ الحفظ...' : 'حفظ الإعدادات العامة'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
