import React, { useRef, useState } from 'react';
import { Loader2, Upload } from 'lucide-react';
import {
  uploadFileToPublicDir,
  type LocalUploadKind,
} from '../../services/localUploadService';

interface FileUploadButtonProps {
  kind: LocalUploadKind;
  label?: string;
  multiple?: boolean;
  onUploaded: (urls: string[]) => void;
  onError: (message: string) => void;
  className?: string;
}

const ACCEPT_MAP: Record<LocalUploadKind, string> = {
  image: 'image/jpeg,image/png,image/webp,image/gif',
  cv: 'application/pdf,.pdf',
};

export function FileUploadButton({
  kind,
  label,
  multiple = false,
  onUploaded,
  onError,
  className = '',
}: FileUploadButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');

  const defaultLabel =
    kind === 'cv' ? 'رفع CV (PDF)' : multiple ? 'رفع صور' : 'رفع صورة';

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    setUploading(true);
    try {
      const urls: string[] = [];
      for (let i = 0; i < files.length; i++) {
        setProgressLabel(
          files.length > 1 ? `${i + 1}/${files.length}` : 'جارٍ الرفع...'
        );
        const result = await uploadFileToPublicDir(files[i], kind);
        urls.push(result.url);
      }
      onUploaded(urls);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'فشل رفع الملف.');
    } finally {
      setUploading(false);
      setProgressLabel('');
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_MAP[kind]}
        multiple={kind === 'image' && multiple}
        onChange={handleFileChange}
        className="hidden"
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        disabled={uploading}
        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-medium text-zinc-200 hover:text-white hover:border-zinc-500 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${className}`}
      >
        {uploading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-200" />
            <span>{progressLabel}</span>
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
