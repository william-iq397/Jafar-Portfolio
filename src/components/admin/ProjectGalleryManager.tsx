import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Columns2,
  GripVertical,
  HardDrive,
  Plus,
  Rows3,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { GalleryGridColumns } from '../../utils/gallerySpec';
import { extractGoogleDriveFileId, isSafeMediaOrWebUrl } from '../../utils/validation';
import { SafeImage } from '../common/SafeMedia';
import { FileUploadButton } from './FileUploadButton';
import { GoogleDriveImagePicker } from './GoogleDriveImagePicker';

export const EXAMPLE_GALLERY_IMAGES = [
  '/src/assets/images/cinema_anamorphic_still_1796039689797.jpg',
  '/src/assets/images/kinetic_title_installation_1796039691426.jpg',
  '/src/assets/images/luxury_monograph_identity_1796039690189.jpg',
  '/src/assets/images/project_acoustic_monolith_1796037663618.jpg',
];

interface ProjectGalleryManagerProps {
  images: string[];
  columns: GalleryGridColumns;
  onChangeImages: (next: string[]) => void;
  onChangeColumns: (cols: GalleryGridColumns) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

function getSourceBadge(url: string): string {
  if (extractGoogleDriveFileId(url)) return 'Google Drive';
  if (url.startsWith('/media/') || url.startsWith('/uploads/')) return 'ملف محلي';
  if (url.startsWith('/src/assets/')) return 'مثال';
  return 'رابط خارجي';
}

export function ProjectGalleryManager({
  images,
  columns,
  onChangeImages,
  onChangeColumns,
  onNotify,
}: ProjectGalleryManagerProps) {
  const [drivePickerOpen, setDrivePickerOpen] = useState(false);
  const [manualUrl, setManualUrl] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const appendImages = (incoming: string[], sourceLabel: string) => {
    const cleanIncoming = incoming.map((u) => u.trim()).filter(Boolean);
    if (cleanIncoming.length === 0) return;

    const merged = [...images, ...cleanIncoming].slice(0, 20);
    onChangeImages(merged);
    if (images.length + cleanIncoming.length > 20) {
      onNotify('الحد الأقصى 20 صورة لكل مشروع، تم إضافة الصور الأولى.', 'info');
    } else {
      onNotify(
        `تمت إضافة ${cleanIncoming.length} ${cleanIncoming.length === 1 ? 'صورة' : 'صور'} (${sourceLabel}).`
      );
    }
  };

  const handleAddManualUrl = () => {
    const trimmed = manualUrl.trim();
    if (!trimmed) return;
    if (!isSafeMediaOrWebUrl(trimmed, false)) {
      onNotify('الرابط المدخل غير صالح. يرجى إدخال رابط يبدأ بـ https:// أو رابط Drive.', 'error');
      return;
    }
    appendImages([trimmed], 'رابط مباشر');
    setManualUrl('');
  };

  const moveImage = (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= images.length || fromIndex === toIndex) return;
    const next = [...images];
    const [moved] = next.splice(fromIndex, 1);
    next.splice(toIndex, 0, moved);
    onChangeImages(next);
  };

  const removeImage = (index: number) => {
    onChangeImages(images.filter((_, idx) => idx !== index));
  };

  const handleLoadExample = () => {
    const remainingSlots = 20 - images.length;
    if (remainingSlots <= 0) {
      onNotify('وصلت للحد الأقصى (20 صورة). احذف بعض الصور أولاً.', 'info');
      return;
    }
    const toAdd = EXAMPLE_GALLERY_IMAGES.filter((u) => !images.includes(u)).slice(0, remainingSlots);
    if (toAdd.length === 0) {
      onNotify('صور المثال مضافة بالفعل في هذا المشروع.', 'info');
      return;
    }
    appendImages(toAdd, 'مثال تجريبي');
  };

  return (
    <div className="rounded-2xl border border-zinc-800 bg-[#07080c] p-4 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-white">
            معرض صور المشروع ({images.length}/20)
          </p>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            أضف صورة أو عدة صور من Google Drive أو من جهازك، واختر عدد الأعمدة ورتّب الصور بالسحب أو الأسهم.
          </p>
        </div>

        {/* Desktop Column Layout Selector (Mobile always 1 column) */}
        <div className="flex flex-col items-start sm:items-end gap-1 shrink-0">
          <div className="inline-flex items-center rounded-xl border border-zinc-800 bg-[#0d0f17] p-1">
            <button
              type="button"
              onClick={() => onChangeColumns(1)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                columns === 1
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Rows3 className="w-3.5 h-3.5" />
              <span>عمود واحد</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeColumns(2)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-medium transition-colors ${
                columns === 2
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Columns2 className="w-3.5 h-3.5" />
              <span>عمودان</span>
            </button>
          </div>
          <span className="text-[10px] text-zinc-500">
            في الجوال يُعرض المعرض دائماً في عمود واحد تلقائياً
          </span>
        </div>
      </div>

      {/* Add Buttons (Drive + Local single/multi + Example) */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setDrivePickerOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-700 bg-[#121521] hover:bg-[#191d2d] text-xs font-medium text-zinc-100 transition-colors"
        >
          <HardDrive className="w-3.5 h-3.5" />
          <span>صور من Google Drive</span>
        </button>

        <FileUploadButton
          kind="image"
          multiple
          label="رفع من الجهاز (صورة أو أكثر)"
          onUploaded={(urls) => appendImages(urls, 'رفع محلي')}
          onError={(msg) => onNotify(msg, 'error')}
        />

        <button
          type="button"
          onClick={handleLoadExample}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-amber-400/30 bg-amber-400/10 hover:bg-amber-400/20 text-xs font-medium text-amber-200 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>إدراج صور مثال</span>
        </button>
      </div>

      {/* Quick URL Add */}
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          dir="ltr"
          value={manualUrl}
          onChange={(e) => setManualUrl(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleAddManualUrl();
            }
          }}
          placeholder="أو الصق رابط صورة مباشر (Google Drive أو https://...)"
          className="flex-1 px-3 py-2 rounded-xl border border-zinc-800 bg-[#0d0f17] text-xs text-white text-left placeholder:text-zinc-600 focus:outline-none focus:border-zinc-600"
        />
        <button
          type="button"
          onClick={handleAddManualUrl}
          disabled={!manualUrl.trim()}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-700 bg-zinc-900 text-xs text-zinc-200 hover:text-white disabled:opacity-40"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>إضافة رابط</span>
        </button>
      </div>

      {/* Ordered Visual Grid Preview matching selected 1 or 2 column layout */}
      {images.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-800 bg-[#0b0d14] py-8 px-4 text-center space-y-1.5">
          <p className="text-xs text-zinc-300">لا توجد صور مضافة في هذا المشروع بعد.</p>
          <p className="text-[11px] text-zinc-500">
            اختر صوراً من Google Drive أو ارفع صورة أو عدة صور من جهازك أو اضغط «إدراج صور مثال».
          </p>
        </div>
      ) : (
        <div
          className={`grid gap-3 ${
            columns === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
          }`}
        >
          {images.map((url, idx) => (
            <div
              key={`${url}-${idx}`}
              draggable
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragIndex !== null && dragIndex !== idx) {
                  moveImage(dragIndex, idx);
                }
                setDragIndex(null);
              }}
              onDragEnd={() => setDragIndex(null)}
              className={`group relative rounded-xl border bg-[#0d0f17] overflow-hidden transition-colors ${
                dragIndex === idx ? 'border-amber-400 opacity-60' : 'border-zinc-800'
              }`}
            >
              <div className="relative aspect-[16/10] bg-black overflow-hidden">
                <SafeImage
                  src={url}
                  alt={`صورة المشروع ${idx + 1}`}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2 right-2 flex items-center gap-1.5">
                  <span className="px-2 py-0.5 rounded-md bg-black/80 border border-white/15 text-[10px] font-mono text-white">
                    #{idx + 1}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-black/80 border border-white/15 text-[10px] text-zinc-200">
                    {getSourceBadge(url)}
                  </span>
                </div>

                <span
                  title="اسحب لإعادة الترتيب"
                  className="absolute top-2 left-2 p-1 rounded-md bg-black/75 text-zinc-300 cursor-grab active:cursor-grabbing"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="px-3 py-2 flex items-center justify-between gap-2 border-t border-zinc-800/80">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveImage(idx, idx - 1)}
                    title="تقديم للأمام"
                    aria-label={`تقديم الصورة ${idx + 1}`}
                    className="p-1.5 rounded-lg border border-zinc-800 text-zinc-300 hover:text-white disabled:opacity-30"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === images.length - 1}
                    onClick={() => moveImage(idx, idx + 1)}
                    title="تأخير للخلف"
                    aria-label={`تأخير الصورة ${idx + 1}`}
                    className="p-1.5 rounded-lg border border-zinc-800 text-zinc-300 hover:text-white disabled:opacity-30"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => removeImage(idx)}
                  aria-label={`حذف الصورة ${idx + 1}`}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-800 text-[11px] text-rose-400 hover:bg-rose-500/10"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>حذف</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <GoogleDriveImagePicker
        open={drivePickerOpen}
        onClose={() => setDrivePickerOpen(false)}
        onSelectImages={(urls) => appendImages(urls, 'Google Drive')}
      />
    </div>
  );
}
