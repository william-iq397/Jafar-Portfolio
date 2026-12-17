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

export const DEFAULT_CONTACT_PHONE_RAW = '9647733892260';
export const DEFAULT_CONTACT_PHONE_DISPLAY = '+964 773 389 2260';
export const DEFAULT_CONTACT_PHONE_HREF = 'tel:+9647733892260';
export const DEFAULT_CONTACT_WHATSAPP_HREF = 'https://wa.me/9647733892260';

export function resolveDirectContacts(
  socialLinks: ReadonlyArray<{ platform: string; label: string; url: string }>,
  settingsEmail?: string
): {
  emailAddress: string;
  emailHref: string;
  phoneDisplay: string;
  phoneHref: string;
  whatsappHref: string;
  whatsappDigits: string;
} {
  const phoneLink = socialLinks.find((l) => l.url.trim().toLowerCase().startsWith('tel:'));
  const waLink = socialLinks.find((l) => {
    const u = l.url.trim().toLowerCase();
    return u.includes('wa.me/') || u.includes('whatsapp.com') || l.platform.trim().toLowerCase().includes('whatsapp');
  });
  const emailLink = socialLinks.find((l) => l.url.trim().toLowerCase().startsWith('mailto:'));

  const cleanSettingsEmail = (settingsEmail || '').trim();
  const safeEmailLink = emailLink ? sanitizeHref(emailLink.url, true) : null;
  const linkEmailAddress =
    safeEmailLink && safeEmailLink.toLowerCase().startsWith('mailto:')
      ? safeEmailLink.slice('mailto:'.length).split('?')[0].trim()
      : '';

  const emailAddress =
    cleanSettingsEmail && cleanSettingsEmail.toLowerCase() !== 'studio@example.com'
      ? cleanSettingsEmail
      : linkEmailAddress || cleanSettingsEmail || 'hsenmhmd1022@gmail.com';
  const emailHref = `mailto:${emailAddress}`;

  const safePhone = phoneLink ? sanitizeHref(phoneLink.url, true) : null;
  const phoneHref = safePhone && safePhone.toLowerCase().startsWith('tel:')
    ? safePhone
    : DEFAULT_CONTACT_PHONE_HREF;
  const phoneDisplay =
    phoneLink && phoneLink.label.trim() && safePhone
      ? phoneLink.label.trim()
      : DEFAULT_CONTACT_PHONE_DISPLAY;

  const safeWa = waLink ? sanitizeHref(waLink.url, false) : null;
  const whatsappHref = safeWa || DEFAULT_CONTACT_WHATSAPP_HREF;
  const waDigitsMatch = whatsappHref.match(/wa\.me\/(\d{6,18})/i);
  const whatsappDigits = waDigitsMatch?.[1] || DEFAULT_CONTACT_PHONE_RAW;

  return { emailAddress, emailHref, phoneDisplay, phoneHref, whatsappHref, whatsappDigits };
}

/**
 * Normalizes direct emails or phone numbers pasted into social link forms into
 * safe mailto:, tel:, or wa.me: URLs before validation.
 */
export function normalizeSocialLinkUrl(raw: string, platform = ''): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('http://') ||
    lower.startsWith('https://') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('tel:') ||
    trimmed.startsWith('/')
  ) {
    return trimmed;
  }

  // Raw email address e.g. client@gmail.com
  if (/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(trimmed)) {
    return `mailto:${trimmed}`;
  }

  // Raw phone number e.g. +964 773 389 2260 or 9647733892260
  if (/^\+?[0-9][0-9\s\-().]{4,24}$/.test(trimmed)) {
    const digitsOnly = trimmed.replace(/\D+/g, '');
    if (platform.trim().toLowerCase().includes('whatsapp')) {
      return `https://wa.me/${digitsOnly}`;
    }
    return `tel:${trimmed.startsWith('+') ? `+${digitsOnly}` : digitsOnly}`;
  }

  return trimmed;
}

/**
 * Validates external URLs and local static paths while strictly blocking
 * dangerous schemes (javascript:, data:, vbscript:, file:).
 */
export function isSafeMediaOrWebUrl(raw: string, allowContactSchemes = false): boolean {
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
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return true;
    }
    if (allowContactSchemes && parsed.protocol === 'mailto:') {
      const addrPart = trimmed.slice('mailto:'.length).split('?')[0].trim();
      return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(addrPart);
    }
    if (allowContactSchemes && parsed.protocol === 'tel:') {
      const digitsPart = trimmed.slice('tel:'.length).trim();
      return /^\+?[0-9][0-9\s\-().]{4,24}$/.test(digitsPart);
    }
    return false;
  } catch {
    return false;
  }
}

export function sanitizeHref(raw: string, allowContactSchemes = false): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  return isSafeMediaOrWebUrl(trimmed, allowContactSchemes) ? trimmed : null;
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
