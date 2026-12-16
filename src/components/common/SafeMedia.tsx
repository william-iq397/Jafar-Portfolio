import React, { useEffect, useState } from 'react';
import { ExternalLink, ImageOff, RotateCw } from 'lucide-react';
import { resolveMediaUrl } from '../../services/firestoreMediaService';
import {
  buildDriveImageFallbackUrl,
  buildDriveThumbnailUrl,
  getNetworkBandwidthProfile,
  warmDriveVideoAssets,
} from '../../services/googleDriveService';
import { stripMediaMetadataHash } from '../../utils/gallerySpec';
import { extractGoogleDriveFileId, parseVideoUrl, sanitizeHref } from '../../utils/validation';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  priority?: boolean;
  imgStyle?: React.CSSProperties;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
  priority = false,
  imgStyle,
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);
  const [triedDriveFallback, setTriedDriveFallback] = useState(false);
  const cleanSrc = stripMediaMetadataHash(src);
  const safeSrc = cleanSrc ? sanitizeHref(cleanSrc, false) : null;
  const driveId = safeSrc ? extractGoogleDriveFileId(safeSrc) : null;
  const { isSlowConnection } = getNetworkBandwidthProfile();
  const targetWidth = isSlowConnection ? 1080 : 1600;
  const normalizedSrc = driveId ? buildDriveThumbnailUrl(driveId, targetWidth) : safeSrc;
  const isMediaRef = Boolean(normalizedSrc && normalizedSrc.startsWith('/media/'));
  const [resolvedSrc, setResolvedSrc] = useState<string | null>(
    isMediaRef ? null : normalizedSrc
  );

  useEffect(() => {
    setFailed(false);
    setTriedDriveFallback(false);
    if (!normalizedSrc) {
      setResolvedSrc(null);
      return undefined;
    }
    if (!normalizedSrc.startsWith('/media/')) {
      setResolvedSrc(normalizedSrc);
      return undefined;
    }

    let cancelled = false;
    setResolvedSrc(null);
    void resolveMediaUrl(normalizedSrc).then((url) => {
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
  }, [normalizedSrc]);

  if (!normalizedSrc || failed) {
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
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        if (driveId && !triedDriveFallback) {
          setTriedDriveFallback(true);
          setResolvedSrc(buildDriveImageFallbackUrl(driveId, targetWidth));
          return;
        }
        setFailed(true);
      }}
      style={imgStyle}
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
  const [frameReady, setFrameReady] = useState(false);
  const [slowFallbackVisible, setSlowFallbackVisible] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    setFrameReady(false);
    setSlowFallbackVisible(false);

    if (!parsed || parsed.type !== 'gdrive') return undefined;
    warmDriveVideoAssets(url);

    const timer = window.setTimeout(() => {
      setSlowFallbackVisible(true);
    }, 8000);
    return () => window.clearTimeout(timer);
  }, [url, parsed?.type, reloadNonce]);

  if (!parsed || parsed.type === 'invalid') return null;

  if (parsed.type === 'gdrive') {
    const driveSrc =
      reloadNonce > 0 ? `${parsed.embedUrl}?r=${reloadNonce}` : parsed.embedUrl;

    return (
      <div
        className={`relative aspect-video w-full overflow-hidden rounded-2xl border border-white/15 bg-black ${className}`}
      >
        {/* Instant thumbnail backdrop so slow connections never show a blank frame */}
        {parsed.thumbnailUrl && !frameReady && (
          <img
            src={parsed.thumbnailUrl}
            alt={title}
            decoding="async"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
        )}

        {!frameReady && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/35">
            <div className="h-8 w-8 rounded-full border border-white/25 border-t-white animate-spin" />
          </div>
        )}

        <iframe
          key={`${parsed.videoId}-${reloadNonce}`}
          src={driveSrc}
          title={title}
          loading="eager"
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          onLoad={() => {
            setFrameReady(true);
            setSlowFallbackVisible(false);
          }}
          className={`relative z-10 w-full h-full border-0 transition-opacity duration-300 ${
            frameReady ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {!frameReady && slowFallbackVisible && parsed.directUrl && (
          <div className="absolute bottom-3 right-3 z-20 flex items-center gap-3 rounded-lg border border-white/20 bg-black/85 px-3 py-1.5 text-[11px] font-mono text-zinc-200 backdrop-blur-sm">
            <button
              type="button"
              onClick={() => {
                setFrameReady(false);
                setSlowFallbackVisible(false);
                setReloadNonce((n) => n + 1);
              }}
              className="inline-flex items-center gap-1 hover:text-white transition-colors"
            >
              <RotateCw className="w-3 h-3" />
              <span>Retry</span>
            </button>
            <span className="text-white/25">|</span>
            <a
              href={parsed.directUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-white transition-colors"
            >
              <span>Open in Drive</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative aspect-video w-full overflow-hidden rounded-2xl border border-white/15 bg-black ${className}`}
    >
      {parsed.type === 'mp4' ? (
        <video
          src={parsed.embedUrl}
          controls
          playsInline
          preload="auto"
          className="w-full h-full object-cover"
        />
      ) : (
        <iframe
          src={parsed.embedUrl}
          title={title}
          loading="eager"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          className="w-full h-full border-0"
        />
      )}
    </div>
  );
}
