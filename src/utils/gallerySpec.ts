export type GalleryGridColumns = 1 | 2;

const MAX_GALLERY_ITEMS = 20;
const GRID_HASH_REGEX = /#ehgrid=(1|2)(?=$|#)/i;
const MEDIA_HASH_REGEX = /#(?:ehdim|ehgrid)=[^#]*$/i;

export function stripMediaMetadataHash(rawUrl?: string): string {
  let result = (rawUrl || '').trim();
  if (!result) return '';
  // Strip any trailing #ehdim=... or #ehgrid=... segments cleanly
  while (MEDIA_HASH_REGEX.test(result)) {
    result = result.replace(MEDIA_HASH_REGEX, '');
  }
  return result.trim();
}

export function parseProjectGallery(rawUrls?: string[]): {
  columns: GalleryGridColumns;
  urls: string[];
} {
  if (!Array.isArray(rawUrls) || rawUrls.length === 0) {
    return { columns: 2, urls: [] };
  }

  let detectedColumns: GalleryGridColumns | null = null;
  const cleanedUrls: string[] = [];

  for (const raw of rawUrls) {
    if (typeof raw !== 'string') continue;
    const match = raw.match(GRID_HASH_REGEX);
    if (match?.[1] && detectedColumns === null) {
      detectedColumns = match[1] === '1' ? 1 : 2;
    }
    const clean = stripMediaMetadataHash(raw);
    if (clean) {
      cleanedUrls.push(clean);
    }
  }

  const columns: GalleryGridColumns =
    detectedColumns ?? (cleanedUrls.length === 1 ? 1 : 2);

  return {
    columns,
    urls: cleanedUrls.slice(0, MAX_GALLERY_ITEMS),
  };
}

export function serializeProjectGallery(
  urls: string[],
  columns: GalleryGridColumns
): string[] {
  const cleaned = urls
    .map((u) => stripMediaMetadataHash(u))
    .filter(Boolean)
    .slice(0, MAX_GALLERY_ITEMS);

  if (cleaned.length === 0) return [];

  const safeCols: GalleryGridColumns = columns === 1 ? 1 : 2;
  cleaned[0] = `${cleaned[0]}#ehgrid=${safeCols}`;
  return cleaned;
}
