import { doc, getDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { generateSlugId, sanitizeHref } from '../utils/validation';

const MAX_FIRESTORE_FILE_BYTES = 6 * 1024 * 1024; // 6 MB
const CHUNK_CHAR_SIZE = 600_000;
const MAX_IMAGE_DIMENSION = 1600;

interface MediaDocData {
  kind: 'image' | 'cv';
  filename: string;
  mimeType: string;
  size: number;
  totalChunks: number;
}

interface ResolvedMediaBlob {
  blob: Blob;
  objectUrl: string;
  filename: string;
  mimeType: string;
}

const resolvedMediaCache = new Map<string, ResolvedMediaBlob>();
const pendingMediaLoads = new Map<string, Promise<ResolvedMediaBlob | null>>();

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const blockSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += blockSize) {
    const slice = bytes.subarray(i, i + blockSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function optimizeImageBlob(file: File): Promise<{ blob: Blob; mimeType: string }> {
  // Keep small GIFs intact so animation isn't lost
  if (file.type === 'image/gif' && file.size <= 3 * 1024 * 1024) {
    return { blob: file, mimeType: 'image/gif' };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { blob: file, mimeType: file.type };
    }

    ctx.drawImage(img, 0, 0, width, height);

    const targetMime =
      file.type === 'image/png' ? 'image/webp' : file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';

    const compressed = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), targetMime, 0.84)
    );

    if (compressed && compressed.size > 0 && compressed.size < file.size) {
      return { blob: compressed, mimeType: compressed.type || targetMime };
    }
    return { blob: file, mimeType: file.type };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function uploadFileToFirestore(
  file: File,
  kind: 'image' | 'cv'
): Promise<{ url: string; filename: string; size: number }> {
  if (!db) {
    throw new Error('قاعدة بيانات Firestore غير مهيأة في متغيرات البيئة.');
  }
  if (!auth?.currentUser) {
    throw new Error('يجب تسجيل الدخول كمشرف لرفع الملفات.');
  }

  let payloadBlob: Blob = file;
  let mimeType = file.type;

  if (kind === 'image') {
    const allowedImages = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedImages.includes(file.type)) {
      throw new Error('يرجى اختيار صورة صالحة بصيغة JPG أو PNG أو WebP أو GIF.');
    }
    const optimized = await optimizeImageBlob(file);
    payloadBlob = optimized.blob;
    mimeType = optimized.mimeType;
  } else {
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      throw new Error('يرجى اختيار ملف سيرة ذاتية بصيغة PDF.');
    }
    const headerBuf = await file.slice(0, 5).arrayBuffer();
    const headerText = new TextDecoder().decode(headerBuf);
    if (headerText !== '%PDF-') {
      throw new Error('الملف المحدد ليس ملف PDF صالحاً.');
    }
    mimeType = 'application/pdf';
  }

  if (payloadBlob.size <= 0) {
    throw new Error('الملف المحدد فارغ.');
  }
  if (payloadBlob.size > MAX_FIRESTORE_FILE_BYTES) {
    throw new Error('حجم الملف يتجاوز الحد الأقصى المسموح به (6 ميجابايت).');
  }

  const buffer = await payloadBlob.arrayBuffer();
  const base64 = arrayBufferToBase64(buffer);
  const totalChunks = Math.ceil(base64.length / CHUNK_CHAR_SIZE);

  if (totalChunks < 1 || totalChunks > 20) {
    throw new Error('حجم الملف كبير جداً للتخزين المباشر.');
  }

  const mediaId = generateSlugId(kind === 'cv' ? 'cv' : 'img');
  const safeFilename = (file.name || (kind === 'cv' ? 'cv.pdf' : 'image.webp')).slice(0, 160);

  const batch = writeBatch(db);
  batch.set(doc(db, 'media', mediaId), {
    kind,
    filename: safeFilename,
    mimeType,
    size: payloadBlob.size,
    totalChunks,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  for (let i = 0; i < totalChunks; i++) {
    const chunkData = base64.slice(i * CHUNK_CHAR_SIZE, (i + 1) * CHUNK_CHAR_SIZE);
    batch.set(doc(db, 'media', mediaId, 'chunks', String(i)), {
      index: i,
      data: chunkData,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      throw new Error(
        'تم رفض الحفظ من قواعد Firestore. يرجى تحديث قواعد firestore.rules في Firebase Console لتفعيل رفع الصور والـ CV.'
      );
    }
    throw err;
  }

  const publicUrl = `/media/${mediaId}`;
  const objectUrl = URL.createObjectURL(payloadBlob);
  resolvedMediaCache.set(mediaId, {
    blob: payloadBlob,
    objectUrl,
    filename: safeFilename,
    mimeType,
  });

  return {
    url: publicUrl,
    filename: safeFilename,
    size: payloadBlob.size,
  };
}

export async function fetchFirestoreMediaBlob(
  mediaId: string
): Promise<ResolvedMediaBlob | null> {
  const cached = resolvedMediaCache.get(mediaId);
  if (cached) return cached;

  const pending = pendingMediaLoads.get(mediaId);
  if (pending) return pending;

  const task = (async (): Promise<ResolvedMediaBlob | null> => {
    if (!db) return null;
    const firestoreDb = db;
    try {
      const metaSnap = await getDoc(doc(firestoreDb, 'media', mediaId));
      if (!metaSnap.exists()) return null;

      const meta = metaSnap.data() as MediaDocData;
      if (!meta || typeof meta.totalChunks !== 'number' || meta.totalChunks < 1 || meta.totalChunks > 20) {
        return null;
      }
      const chunkPromises = Array.from({ length: meta.totalChunks }, (_, idx) =>
        getDoc(doc(firestoreDb, 'media', mediaId, 'chunks', String(idx)))
      );
      const chunkSnaps = await Promise.all(chunkPromises);

      let fullBase64 = '';
      for (const snap of chunkSnaps) {
        if (!snap.exists()) return null;
        const chunkData = (snap.data() as { data?: string }).data || '';
        fullBase64 += chunkData;
      }

      const bytes = base64ToUint8Array(fullBase64);
      const safeBytes = new Uint8Array(bytes.byteLength);
      safeBytes.set(bytes);
      const blob = new Blob([safeBytes], { type: meta.mimeType });
      const objectUrl = URL.createObjectURL(blob);

      const resolved: ResolvedMediaBlob = {
        blob,
        objectUrl,
        filename: meta.filename || 'asset',
        mimeType: meta.mimeType,
      };
      resolvedMediaCache.set(mediaId, resolved);
      return resolved;
    } catch {
      return null;
    } finally {
      pendingMediaLoads.delete(mediaId);
    }
  })();

  pendingMediaLoads.set(mediaId, task);
  return task;
}

export async function resolveMediaUrl(rawUrl?: string): Promise<string | null> {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith('/media/')) {
    return trimmed;
  }
  const mediaId = trimmed.slice('/media/'.length).split(/[?#]/)[0];
  if (!mediaId) return null;

  const resolved = await fetchFirestoreMediaBlob(mediaId);
  return resolved?.objectUrl || null;
}

export async function downloadCvAsset(
  rawResumeUrl: string,
  fallbackName = 'Curriculum-Vitae.pdf'
): Promise<boolean> {
  const safe = sanitizeHref(rawResumeUrl, false);
  if (!safe) return false;

  if (safe.startsWith('/media/')) {
    const mediaId = safe.slice('/media/'.length).split(/[?#]/)[0];
    const resolved = await fetchFirestoreMediaBlob(mediaId);
    if (!resolved) return false;

    const anchor = document.createElement('a');
    anchor.href = resolved.objectUrl;
    anchor.download = resolved.filename || fallbackName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  }

  if (safe.startsWith('/uploads/cv/')) {
    const fileName = safe.slice('/uploads/cv/'.length).split('?')[0];
    const anchor = document.createElement('a');
    anchor.href = `/api/cv/download?file=${encodeURIComponent(fileName)}`;
    anchor.download = fileName || fallbackName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    return true;
  }

  const anchor = document.createElement('a');
  anchor.href = safe;
  anchor.download = fallbackName;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  return true;
}
