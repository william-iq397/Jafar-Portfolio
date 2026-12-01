import React, { useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import {
  isMediaUploadConfigured,
  uploadMediaFile,
  type UploadMediaKind,
} from '../../services/mediaUploadService';

interface MediaUploadButtonProps {
  kind: UploadMediaKind;
  label?: string;
  multiple?: boolean;
  accept?: string;
  onUploaded: (urls: string[]) => void;
  onError: (message: string) => void;
  className?: string;
}

const DEFAULT_ACCEPT: Record<UploadMediaKind, string> = {
  image: 'image/*',
  video: 'video/mp4,video/webm,video/quicktime,video/*',
  raw: 'application/pdf,.pdf',
};

export function MediaUploadButton({
  kind,
  label,
  multiple = false,
  accept,
  onUploaded,
  onError,
  className = '',
}: MediaUploadButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const defaultLabel =
    kind === 'video' ? 'رفع فيديو' : kind === 'raw' ? 'رفع PDF' : multiple ? 'رفع صور' : 'رفع صورة';

  const handleClick = () => {
    if (!isMediaUploadConfigured) {
      onError(
        'يتطلب الرفع المباشر ضبط متغيري البيئة VITE_CLOUDINARY_CLOUD_NAME و VITE_CLOUDINARY_UPLOAD_PRESET.'
      );
      return;
    }
    inputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setUploading(true);
    setProgress(0);
    try {
      const uploadedUrls: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const url = await uploadMediaFile(files[i], kind, (pct) => {
          const overall = Math.round(((i + pct / 100) / files.length) * 100);
          setProgress(overall);
        });
        uploadedUrls.push(url);
      }
      onUploaded(uploadedUrls);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'فشل رفع الملف.');
    } finally {
      setUploading(false);
      setProgress(0);
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={accept || DEFAULT_ACCEPT[kind]}
        multiple={multiple}
        onChange={handleFileChange}
        className="hidden"
      />
      <button
        type="button"
        onClick={handleClick}
        disabled={uploading}
        title={
          isMediaUploadConfigured
            ? 'رفع مباشر إلى خادم الوسائط السحابي'
            : 'يتطلب إعداد متغيرات Cloudinary في البيئة'
        }
        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
          isMediaUploadConfigured
            ? 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:text-white hover:border-zinc-500'
            : 'border-zinc-800 bg-zinc-900/50 text-zinc-400 hover:text-zinc-200'
        } ${className}`}
      >
        {uploading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-300" />
            <span className="tabular-nums">{progress}%</span>
          </>
        ) : (
          <>
            <Upload className="w-3.5 h-3.5" />
            <span>{label || defaultLabel}</span>
          </>
        )}
      </button>
    </>
  );
}
