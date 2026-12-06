// Blueprint-synchronized volumetric limits & URL sanitization

export const PORTFOLIO_LIMITS = {
  ownerName: 120,
  initials: 12,
  headline: 200,
  introText: 500,
  bio: 5000,
  url: 500,
  location: 120,
  availability: 120,
  email: 160,
  planetName: 80,
  jobTitle: 120,
  planetDescription: 2000,
  projectTitle: 140,
  shortDescription: 400,
  detailedDescription: 8000,
  category: 80,
  company: 120,
  employmentType: 60,
  date: 40,
  skillName: 80,
  icon: 60,
  institution: 160,
  degree: 140,
  fieldOfStudy: 140,
  eduDescription: 2000,
  certTitle: 160,
  issuingOrg: 140,
  platform: 60,
  label: 80,
  maxInterests: 20,
  maxHighlights: 15,
  maxGallery: 20,
  maxTechnologies: 30,
  maxBullets: 20,
} as const;

export const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;
export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function clampStringList(items: unknown, maxItems: number, maxItemLen = 200): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export function isValidHexColor(color: string): boolean {
  return HEX_COLOR_REGEX.test(color.trim());
}

/**
 * Validates external URLs and local static paths while strictly blocking
 * dangerous schemes (javascript:, data:, vbscript:, file:).
 */
export function isSafeMediaOrWebUrl(raw: string, allowMailto = false): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true; // empty optional field is allowed
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return true; // local static asset path e.g. /src/assets/... or /resume.pdf
  }
  if (trimmed.startsWith('gdrive://') && extractGoogleDriveFileId(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    const allowedProtocols = allowMailto ? ['http:', 'https:', 'mailto:'] : ['http:', 'https:'];
    return allowedProtocols.includes(parsed.protocol);
  } catch {
    return false;
  }
}

export function sanitizeHref(raw: string, allowMailto = false): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return isSafeMediaOrWebUrl(trimmed, allowMailto) ? trimmed : null;
}

export function getCvDownloadHref(rawResumeUrl: string): string | null {
  const safe = sanitizeHref(rawResumeUrl, false);
  if (!safe) return null;
  if (safe.startsWith('/uploads/cv/')) {
    const fileName = safe.slice('/uploads/cv/'.length).split('?')[0];
    if (fileName) {
      return `/api/cv/download?file=${encodeURIComponent(fileName)}`;
    }
  }
  return safe;
}

export interface ParsedVideo {
  type: 'youtube' | 'vimeo' | 'gdrive' | 'mp4' | 'invalid';
  embedUrl: string;
  videoId?: string;
  thumbnailUrl?: string;
  directUrl?: string;
}

export function extractGoogleDriveFileId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('gdrive://')) {
    const id = trimmed.slice('gdrive://'.length).split(/[/?#]/)[0];
    return /^[a-zA-Z0-9_-]{10,120}$/.test(id) ? id : null;
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();
    if (
      host !== 'drive.google.com' &&
      host !== 'docs.google.com' &&
      host !== 'drive.usercontent.google.com'
    ) {
      return null;
    }

    const filePathMatch = url.pathname.match(/\/(?:file\/)?d\/([a-zA-Z0-9_-]{10,120})/);
    if (filePathMatch?.[1]) {
      return filePathMatch[1];
    }

    const queryId = url.searchParams.get('id');
    if (queryId && /^[a-zA-Z0-9_-]{10,120}$/.test(queryId)) {
      return queryId;
    }

    return null;
  } catch {
    return null;
  }
}

export function parseVideoUrl(raw: string): ParsedVideo | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const gdriveId = extractGoogleDriveFileId(trimmed);
  if (gdriveId) {
    return {
      type: 'gdrive',
      videoId: gdriveId,
      embedUrl: `https://drive.google.com/file/d/${gdriveId}/preview`,
      thumbnailUrl: `https://drive.google.com/thumbnail?id=${gdriveId}&sz=w1280`,
      directUrl: `https://drive.google.com/file/d/${gdriveId}/view`,
    };
  }

  if (!isSafeMediaOrWebUrl(trimmed, false)) {
    return { type: 'invalid', embedUrl: '' };
  }

  if (trimmed.startsWith('/')) {
    return { type: 'mp4', embedUrl: trimmed };
  }

  try {
    const url = new URL(trimmed);
    const host = url.hostname.toLowerCase();

    // YouTube
    if (host === 'youtu.be' || host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      let videoId = '';
      if (host === 'youtu.be') {
        videoId = url.pathname.replace('/', '').split('/')[0];
      } else if (url.pathname.startsWith('/embed/')) {
        videoId = url.pathname.replace('/embed/', '').split('/')[0];
      } else if (url.pathname.startsWith('/shorts/')) {
        videoId = url.pathname.replace('/shorts/', '').split('/')[0];
      } else {
        videoId = url.searchParams.get('v') || '';
      }
      if (/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
        return {
          type: 'youtube',
          embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1&playsinline=1`,
          videoId,
        };
      }
    }

    // Vimeo
    if (host.endsWith('vimeo.com')) {
      const match = url.pathname.match(/\/(?:video\/)?(\d{5,15})/);
      if (match?.[1]) {
        return {
          type: 'vimeo',
          embedUrl: `https://player.vimeo.com/video/${match[1]}`,
        };
      }
    }

    // Direct MP4 / WebM
    if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(url.pathname)) {
      return { type: 'mp4', embedUrl: trimmed };
    }

    return { type: 'invalid', embedUrl: '' };
  } catch {
    return { type: 'invalid', embedUrl: '' };
  }
}

export function generateSlugId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  const timePart = Date.now().toString(36);
  return `${prefix}-${timePart}-${randomPart}`.replace(/[^a-zA-Z0-9_-]/g, '');
}
