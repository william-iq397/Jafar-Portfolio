import React, { useState } from 'react';
import { ImageOff, Play } from 'lucide-react';
import { parseVideoUrl, sanitizeHref } from '../../utils/validation';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export function SafeImage({ src, alt, className = '', fallbackLabel }: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = src ? sanitizeHref(src, false) : null;

  if (!safeSrc || failed) {
    return (
      <div
        className={`relative flex flex-col items-center justify-center overflow-hidden bg-black border border-white/15 text-zinc-500 ${className}`}
        role="img"
        aria-label={alt}
      >
        <div
          className="absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              'radial-gradient(circle at 30% 30%, rgba(255,255,255,0.18), transparent 55%), radial-gradient(circle at 75% 70%, rgba(255,255,255,0.08), transparent 55%)',
          }}
        />
        <ImageOff className="w-6 h-6 mb-2 text-zinc-500 relative z-10" />
        <span className="text-xs font-mono text-zinc-400 px-3 text-center truncate max-w-full relative z-10">
          {fallbackLabel || alt}
        </span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

interface VideoEmbedProps {
  url?: string;
  title?: string;
  className?: string;
}

export function VideoEmbed({ url, title = 'Project video', className = '' }: VideoEmbedProps) {
  if (!url?.trim()) return null;
  const parsed = parseVideoUrl(url);
  if (!parsed || parsed.type === 'invalid') {
    return (
      <div
        className={`flex items-center justify-center rounded-xl border border-white/10 bg-[#09090d] p-6 text-xs font-mono text-zinc-400 ${className}`}
      >
        <Play className="w-4 h-4 mr-2 text-zinc-500" />
        Unsupported or invalid video URL
      </div>
    );
  }

  if (parsed.type === 'mp4') {
    return (
      <video
        src={parsed.embedUrl}
        controls
        playsInline
        preload="metadata"
        className={`w-full rounded-xl border border-white/10 bg-black ${className}`}
      />
    );
  }

  return (
    <div className={`relative w-full aspect-video overflow-hidden rounded-xl border border-white/10 bg-black ${className}`}>
      <iframe
        src={parsed.embedUrl}
        title={title}
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        className="absolute inset-0 w-full h-full"
      />
    </div>
  );
}
