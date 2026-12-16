export type CoverAspectPreset =
  | '16/10'
  | '16/9'
  | '21/9'
  | '4/3'
  | '1/1'
  | '3/4'
  | 'custom';

export type CoverFitMode = 'cover' | 'contain';

export interface CoverImageDimensions {
  aspect: CoverAspectPreset;
  widthPercent: number;
  heightPx: number;
  fit: CoverFitMode;
  posX: number;
  posY: number;
}

export const DEFAULT_COVER_DIMENSIONS: CoverImageDimensions = {
  aspect: '16/10',
  widthPercent: 100,
  heightPx: 0,
  fit: 'cover',
  posX: 50,
  posY: 50,
};

const VALID_ASPECTS = new Set<CoverAspectPreset>([
  '16/10',
  '16/9',
  '21/9',
  '4/3',
  '1/1',
  '3/4',
  'custom',
]);

const DIM_HASH_REGEX = /#ehdim=([^#]*)$/;
const ANY_META_HASH_REGEX = /#(?:ehdim|ehgrid)=[^#]*$/i;

function clampInt(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.min(max, Math.max(min, Math.round(val)));
}

export function stripCoverImageDimensions(rawUrl?: string): string {
  let result = (rawUrl || '').trim();
  if (!result) return '';
  while (ANY_META_HASH_REGEX.test(result)) {
    result = result.replace(ANY_META_HASH_REGEX, '');
  }
  return result;
}

export function parseCoverImageSpec(rawUrl?: string): {
  baseUrl: string;
  dimensions: CoverImageDimensions;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { baseUrl: '', dimensions: { ...DEFAULT_COVER_DIMENSIONS } };
  }

  const match = trimmed.match(DIM_HASH_REGEX);
  const baseUrl = trimmed.replace(DIM_HASH_REGEX, '');
  const dims: CoverImageDimensions = { ...DEFAULT_COVER_DIMENSIONS };

  if (!match?.[1]) {
    return { baseUrl, dimensions: dims };
  }

  const entries = match[1].split(',');
  for (const entry of entries) {
    const [key, val] = entry.split(':');
    if (!key || val === undefined) continue;

    if (key === 'ar' && VALID_ASPECTS.has(val as CoverAspectPreset)) {
      dims.aspect = val as CoverAspectPreset;
    } else if (key === 'w') {
      dims.widthPercent = clampInt(Number(val), 35, 100, 100);
    } else if (key === 'h') {
      dims.heightPx = clampInt(Number(val), 0, 800, 0);
    } else if (key === 'fit' && (val === 'cover' || val === 'contain')) {
      dims.fit = val;
    } else if (key === 'x') {
      dims.posX = clampInt(Number(val), 0, 100, 50);
    } else if (key === 'y') {
      dims.posY = clampInt(Number(val), 0, 100, 50);
    }
  }

  if (dims.aspect === 'custom' && dims.heightPx <= 0) {
    dims.heightPx = 360;
  }

  return { baseUrl, dimensions: dims };
}

export function serializeCoverImageSpec(
  rawBaseUrl: string,
  dims: CoverImageDimensions
): string {
  const cleanBase = stripCoverImageDimensions(rawBaseUrl);
  if (!cleanBase) return '';

  const parts: string[] = [];
  if (dims.aspect !== DEFAULT_COVER_DIMENSIONS.aspect) {
    parts.push(`ar:${dims.aspect}`);
  }
  const widthPercent = clampInt(dims.widthPercent, 35, 100, 100);
  if (widthPercent !== DEFAULT_COVER_DIMENSIONS.widthPercent) {
    parts.push(`w:${widthPercent}`);
  }
  const heightPx =
    dims.aspect === 'custom' ? clampInt(dims.heightPx || 360, 140, 800, 360) : 0;
  if (heightPx > 0) {
    parts.push(`h:${heightPx}`);
  }
  if (dims.fit !== DEFAULT_COVER_DIMENSIONS.fit) {
    parts.push(`fit:${dims.fit}`);
  }
  const posX = clampInt(dims.posX, 0, 100, 50);
  const posY = clampInt(dims.posY, 0, 100, 50);
  if (posX !== 50) parts.push(`x:${posX}`);
  if (posY !== 50) parts.push(`y:${posY}`);

  if (parts.length === 0) {
    return cleanBase;
  }

  return `${cleanBase}#ehdim=${parts.join(',')}`;
}

export function getCoverFrameStyle(dims: CoverImageDimensions): {
  width: string;
  aspectRatio?: string;
  height?: string;
} {
  const width = `${clampInt(dims.widthPercent, 35, 100, 100)}%`;
  if (dims.aspect === 'custom' && dims.heightPx > 0) {
    return {
      width,
      height: `${clampInt(dims.heightPx, 140, 800, 360)}px`,
    };
  }
  return {
    width,
    aspectRatio: dims.aspect === 'custom' ? '16/10' : dims.aspect,
  };
}
