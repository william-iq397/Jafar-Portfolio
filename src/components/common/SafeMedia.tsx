import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { resolveMediaUrl } from '../../services/firestoreMediaService';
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
  const isMediaRef = Boolean(safeSrc && safeSrc.startsWith('/media/'));
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(
    isMediaRef ? null : safeSrc
  );

  useEffect(() => {
    setFailed(false);
    if (!safeSrc) {
      setResolvedSrc(null);
      return undefined;
    }
    if (!safeSrc.startsWith('/media/')) {
      setResolvedSrc(safeSrc);
      return undefined;
    }

    let cancelled = false;
    setResolvedSrc(null);
    void resolveMediaUrl(safeSrc).then((url) => {
      if (cancelled) return;
      if (url) {
        setResolvedSrc(url);
      } else {
        setFailed(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [safeSrc]);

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

  if (!resolvedSrc) {
    return <div className={`bg-zinc-950 animate-pulse ${className}`} aria-label={alt} />;
  }

  return (
    <img
      src={resolvedSrc}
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

export function VideoEmbed({
  url,
  title = 'Project video',
  className = '',
}: VideoEmbedProps) {
  const parsed = url ? parseVideoUrl(url) : null;
  if (!parsed || parsed.type === 'invalid') return null;

  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-2xl border border-white/15 bg-black ${className}`}
    >
      {parsed.type === 'mp4' ? (
        <video
          src={parsed.embedUrl}
          controls
          playsInline
          preload="metadata"
          className="w-full h-full object-cover"
        />
      ) : (
        <iframe
          src={parsed.embedUrl}
          title={title}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          className="w-full h-full border-0"
        />
      )}
    </div>
  );
}
