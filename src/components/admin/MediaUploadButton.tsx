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
    kind === 'video' ? 'Upload Video' : kind === 'raw' ? 'Upload PDF' : multiple ? 'Upload Images' : 'Upload Image';

  const handleClick = () => {
    if (!isMediaUploadConfigured) {
      onError(
        'Direct upload requires VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET in your environment variables.'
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
      onError(err instanceof Error ? err.message : 'Media upload failed.');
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
            ? 'Upload directly to cloud media CDN'
            : 'Requires Cloudinary env vars (VITE_CLOUDINARY_CLOUD_NAME & VITE_CLOUDINARY_UPLOAD_PRESET)'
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
