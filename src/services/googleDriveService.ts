import {
  GoogleAuthProvider,
  linkWithPopup,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  unlink,
  type User,
  type UserCredential,
} from 'firebase/auth';
import { auth } from '../firebase';
import { extractGoogleDriveFileId } from '../utils/validation';

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive'] as const;

const PORTFOLIO_VIDEOS_FOLDER_NAME = 'Event Horizon Portfolio Videos';
const PORTFOLIO_IMAGES_FOLDER_NAME = 'Event Horizon Portfolio Images';
const RESUMABLE_CHUNK_BYTES = 2 * 1024 * 1024; // 2 MB (multiple of 256 KB, ideal for low bandwidth)
const MAX_CHUNK_RETRIES = 3;

const driveProvider = new GoogleAuthProvider();
DRIVE_SCOPES.forEach((scope) => driveProvider.addScope(scope));
driveProvider.setCustomParameters({
  prompt: 'consent select_account',
  include_granted_scopes: 'true',
});

// In-memory access token cache ONLY (never stored in localStorage/sessionStorage)
let cachedDriveAccessToken: string | null = null;
let cachedTokenExpiresAt = 0;

export interface DriveVideoItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  thumbnailLink?: string;
  webViewLink: string;
  modifiedTime?: string;
  durationMillis?: number;
  width?: number;
  height?: number;
  isPublic: boolean;
}

export interface DriveImageItem {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  thumbnailLink?: string;
  webViewLink: string;
  modifiedTime?: string;
  width?: number;
  height?: number;
  isPublic: boolean;
}

export interface DriveUploadProgress {
  percent: number;
  uploadedBytes: number;
  totalBytes: number;
  phase: 'preparing' | 'uploading' | 'sharing';
}

export function clearDriveAccessToken(): void {
  cachedDriveAccessToken = null;
  cachedTokenExpiresAt = 0;
}

export function getCachedDriveAccessToken(): string | null {
  if (!cachedDriveAccessToken) return null;
  if (cachedTokenExpiresAt && Date.now() >= cachedTokenExpiresAt) {
    clearDriveAccessToken();
    return null;
  }
  return cachedDriveAccessToken;
}

export function getConnectedDriveAccountEmail(): string | null {
  const user = auth?.currentUser;
  if (!user) return null;
  const googleProfile = user.providerData.find((p) => p.providerId === 'google.com');
  return googleProfile?.email || user.email || null;
}

export function canSwitchDriveAccount(): boolean {
  const user = auth?.currentUser;
  if (!user) return false;
  return user.providerData.some((p) => p.providerId === 'password');
}

export function initDriveAuthListener(
  onTokenStateChange?: (hasToken: boolean, user: User | null) => void
): () => void {
  if (!auth) {
    onTokenStateChange?.(false, null);
    return () => {};
  }

  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      clearDriveAccessToken();
      onTokenStateChange?.(false, null);
      return;
    }
    onTokenStateChange?.(Boolean(getCachedDriveAccessToken()), user);
  });
}

function mapDriveAuthError(err: unknown): Error {
  const code = (err as { code?: string })?.code || '';
  const rawMsg = err instanceof Error ? err.message.toLowerCase() : '';
  if (code === 'auth/popup-closed-by-user') {
    return new Error('تم إغلاق نافذة تسجيل الدخول بحساب Google قبل إتمام الربط.');
  }
  if (code === 'auth/popup-blocked') {
    return new Error('حظر المتصفح النافذة المنبثقة. يرجى السماح بالنوافذ المنبثقة لهذا الموقع ثم المحاولة مجدداً.');
  }
  if (code === 'auth/unauthorized-domain') {
    return new Error('نطاق الموقع غير مضاف في Authorized domains داخل Firebase Authentication.');
  }
  if (
    code === 'auth/access-denied' ||
    rawMsg.includes('access_denied') ||
    rawMsg.includes('verification') ||
    rawMsg.includes('testers')
  ) {
    return new Error(
      'حظر Google تسجيل الدخول لأن التطبيق في وضع الاختبار (Testing) ولم يُضَف هذا البريد إلى Test users في Google Cloud. يمكنك إضافته هناك خلال ثوانٍ، أو استخدام تبويب «ربط رابط Drive مباشر» الآن بدون تسجيل دخول!'
    );
  }
  if (code === 'auth/credential-already-in-use') {
    return new Error(
      'حساب Google هذا مرتبط مسبقاً بمستخدم مستقل في Firebase. يمكنك اختيار حساب Google آخر أو استخدام تبويب «ربط رابط Drive مباشر» فوراً.'
    );
  }
  return err instanceof Error ? err : new Error('تعذر الاتصال بحساب Google Drive.');
}

export async function connectGoogleDrive(
  options: { switchAccount?: boolean } = {}
): Promise<{ user: User; accessToken: string }> {
  if (!auth) {
    throw new Error('لم يتم تهيئة مصادقة Firebase بعد.');
  }

  const currentUser = auth.currentUser;
  let result: UserCredential;

  try {
    if (!currentUser) {
      result = await signInWithPopup(auth, driveProvider);
    } else {
      const hasPassword = currentUser.providerData.some((p) => p.providerId === 'password');
      const hasGoogle = currentUser.providerData.some((p) => p.providerId === 'google.com');

      if (options.switchAccount && hasGoogle && hasPassword) {
        await unlink(currentUser, 'google.com');
        result = await linkWithPopup(currentUser, driveProvider);
      } else if (!hasGoogle) {
        result = await linkWithPopup(currentUser, driveProvider);
      } else {
        try {
          result = await reauthenticateWithPopup(currentUser, driveProvider);
        } catch (reauthErr) {
          const code = (reauthErr as { code?: string })?.code || '';
          if (code === 'auth/user-mismatch' && hasPassword) {
            await unlink(currentUser, 'google.com');
            result = await linkWithPopup(currentUser, driveProvider);
          } else {
            throw reauthErr;
          }
        }
      }
    }
  } catch (err) {
    throw mapDriveAuthError(err);
  }

  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('تعذر الحصول على رمز الوصول إلى Google Drive. يرجى المحاولة مرة أخرى.');
  }

  // Verify the user actually checked the Google Drive consent box (granular permissions)
  try {
    const infoRes = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(
        credential.accessToken
      )}`
    );
    if (infoRes.ok) {
      const info = (await infoRes.json()) as { scope?: string };
      const granted = (info.scope || '').split(/\s+/);
      const hasDriveScope = granted.some(
        (s) =>
          s === 'https://www.googleapis.com/auth/drive' ||
          s === 'https://www.googleapis.com/auth/drive.file' ||
          s === 'https://www.googleapis.com/auth/drive.readonly'
      );
      if (!hasDriveScope) {
        clearDriveAccessToken();
        throw new Error(
          'لم يتم منح صلاحية Google Drive في نافذة الموافقة. يرجى الضغط على "Sign in with Google" وتحديد مربع صلاحية Google Drive بالكامل، والتأكد من إضافة البريد ضمن Test users في Google Cloud.'
        );
      }
    }
  } catch (scopeCheckErr) {
    if (
      scopeCheckErr instanceof Error &&
      scopeCheckErr.message.includes('لم يتم منح صلاحية Google Drive')
    ) {
      throw scopeCheckErr;
    }
    // Ignore transient tokeninfo network failures; Drive API call will validate next
  }

  cachedDriveAccessToken = credential.accessToken;
  // OAuth access tokens typically live ~55-60 mins; refresh safely before expiry
  cachedTokenExpiresAt = Date.now() + 50 * 60 * 1000;

  return {
    user: result.user,
    accessToken: cachedDriveAccessToken,
  };
}

function buildCanonicalDriveUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${fileId}/view`;
}

export function buildDriveThumbnailUrl(fileId: string, size = 1280): string {
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(fileId)}&sz=w${size}`;
}

export function buildDriveImageFallbackUrl(fileId: string, size = 1600): string {
  return `https://lh3.googleusercontent.com/d/${encodeURIComponent(fileId)}=w${size}`;
}

export function normalizeGoogleDriveVideoInput(rawInput: string): {
  fileId: string;
  url: string;
  thumbnailUrl: string;
} | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const fromUrl = extractGoogleDriveFileId(trimmed);
  const fileId =
    fromUrl || (/^[a-zA-Z0-9_-]{15,120}$/.test(trimmed) ? trimmed : null);

  if (!fileId) return null;

  return {
    fileId,
    url: buildCanonicalDriveUrl(fileId),
    thumbnailUrl: buildDriveThumbnailUrl(fileId, 1280),
  };
}

export function parseMultipleDriveLinks(rawText: string): Array<{
  fileId: string;
  url: string;
  thumbnailUrl: string;
}> {
  const tokens = rawText
    .split(/[\n,\s]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const seen = new Set<string>();
  const results: Array<{ fileId: string; url: string; thumbnailUrl: string }> = [];

  for (const token of tokens) {
    const parsed = normalizeGoogleDriveVideoInput(token);
    if (parsed && !seen.has(parsed.fileId)) {
      seen.add(parsed.fileId);
      results.push(parsed);
    }
  }
  return results;
}

async function driveJsonFetch<T>(url: string, token: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {}),
    },
  });

  if (res.status === 401) {
    clearDriveAccessToken();
    throw new Error('انتهت صلاحية جلسة Google Drive. يرجى إعادة الربط بحساب Google.');
  }

  if (!res.ok) {
    let message = `Google Drive API error (${res.status})`;
    let rawReason = '';
    try {
      const payload = (await res.json()) as {
        error?: {
          message?: string;
          errors?: Array<{ reason?: string }>;
          details?: Array<{ reason?: string }>;
        };
      };
      if (payload?.error?.message) {
        message = payload.error.message;
      }
      rawReason = [
        payload?.error?.errors?.[0]?.reason || '',
        payload?.error?.details?.[0]?.reason || '',
      ].join(' ');
    } catch {
      // keep default message
    }

    if (
      res.status === 403 &&
      (rawReason.includes('ACCESS_TOKEN_SCOPE_INSUFFICIENT') ||
        rawReason.includes('insufficientPermissions') ||
        message.toLowerCase().includes('insufficient authentication scopes'))
    ) {
      clearDriveAccessToken();
      throw new Error(
        'صلاحية الوصول إلى Google Drive غير مفعّلة في هذا الرمز. أعد الضغط على "Sign in with Google" وتأكد من تحديد مربع الموافقة على Google Drive بالكامل، ومن تفعيل Drive API وإضافة الحساب ضمن Test users في Google Cloud.'
      );
    }

    throw new Error(message);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

async function ensurePortfolioFolderByName(
  token: string,
  folderName: string
): Promise<string> {
  const query = encodeURIComponent(
    `name = '${folderName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const existing = await driveJsonFetch<{ files?: Array<{ id: string }> }>(
    `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)&pageSize=1`,
    token
  );

  if (existing.files && existing.files.length > 0) {
    return existing.files[0].id;
  }

  const created = await driveJsonFetch<{ id: string }>(
    'https://www.googleapis.com/drive/v3/files?fields=id',
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );

  return created.id;
}

export function ensurePortfolioVideosFolder(token: string): Promise<string> {
  return ensurePortfolioFolderByName(token, PORTFOLIO_VIDEOS_FOLDER_NAME);
}

export function ensurePortfolioImagesFolder(token: string): Promise<string> {
  return ensurePortfolioFolderByName(token, PORTFOLIO_IMAGES_FOLDER_NAME);
}

interface RawDriveFile {
  id: string;
  name?: string;
  mimeType?: string;
  size?: string;
  thumbnailLink?: string;
  webViewLink?: string;
  modifiedTime?: string;
  videoMediaMetadata?: {
    durationMillis?: string;
    width?: number;
    height?: number;
  };
  imageMediaMetadata?: {
    width?: number;
    height?: number;
  };
  permissions?: Array<{
    id?: string;
    type?: string;
    role?: string;
  }>;
}

export async function listDriveVideos(
  token: string,
  options: { search?: string; folderOnly?: boolean } = {}
): Promise<DriveVideoItem[]> {
  const clauses: string[] = ["mimeType contains 'video/'", 'trashed = false'];

  if (options.folderOnly) {
    const folderId = await ensurePortfolioVideosFolder(token);
    clauses.push(`'${folderId}' in parents`);
  }

  const trimmedSearch = (options.search || '').trim().replace(/'/g, "\\'");
  if (trimmedSearch) {
    clauses.push(`name contains '${trimmedSearch}'`);
  }

  const q = encodeURIComponent(clauses.join(' and '));
  const fields = encodeURIComponent(
    'files(id,name,mimeType,size,thumbnailLink,webViewLink,modifiedTime,videoMediaMetadata,permissions(id,type,role))'
  );

  const data = await driveJsonFetch<{ files?: RawDriveFile[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&orderBy=modifiedTime%20desc&pageSize=40`,
    token
  );

  return (data.files || []).map((file) => {
    const isPublic = Boolean(
      file.permissions?.some(
        (perm) => perm.type === 'anyone' && (perm.role === 'reader' || perm.role === 'commenter')
      )
    );

    return {
      id: file.id,
      name: file.name || 'Untitled video',
      mimeType: file.mimeType || 'video/mp4',
      size: Number(file.size || 0),
      thumbnailLink: file.thumbnailLink || buildDriveThumbnailUrl(file.id, 640),
      webViewLink: file.webViewLink || buildCanonicalDriveUrl(file.id),
      modifiedTime: file.modifiedTime,
      durationMillis: file.videoMediaMetadata?.durationMillis
        ? Number(file.videoMediaMetadata.durationMillis)
        : undefined,
      width: file.videoMediaMetadata?.width,
      height: file.videoMediaMetadata?.height,
      isPublic,
    };
  });
}

export async function listDriveImages(
  token: string,
  options: { search?: string; folderOnly?: boolean } = {}
): Promise<DriveImageItem[]> {
  const clauses: string[] = ["mimeType contains 'image/'", 'trashed = false'];

  if (options.folderOnly) {
    const folderId = await ensurePortfolioImagesFolder(token);
    clauses.push(`'${folderId}' in parents`);
  }

  const trimmedSearch = (options.search || '').trim().replace(/'/g, "\\'");
  if (trimmedSearch) {
    clauses.push(`name contains '${trimmedSearch}'`);
  }

  const q = encodeURIComponent(clauses.join(' and '));
  const fields = encodeURIComponent(
    'files(id,name,mimeType,size,thumbnailLink,webViewLink,modifiedTime,imageMediaMetadata,permissions(id,type,role))'
  );

  const data = await driveJsonFetch<{ files?: RawDriveFile[] }>(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&orderBy=modifiedTime%20desc&pageSize=60`,
    token
  );

  return (data.files || []).map((file) => {
    const isPublic = Boolean(
      file.permissions?.some(
        (perm) => perm.type === 'anyone' && (perm.role === 'reader' || perm.role === 'commenter')
      )
    );

    return {
      id: file.id,
      name: file.name || 'Untitled image',
      mimeType: file.mimeType || 'image/jpeg',
      size: Number(file.size || 0),
      thumbnailLink: file.thumbnailLink || buildDriveThumbnailUrl(file.id, 640),
      webViewLink: file.webViewLink || buildCanonicalDriveUrl(file.id),
      modifiedTime: file.modifiedTime,
      width: file.imageMediaMetadata?.width,
      height: file.imageMediaMetadata?.height,
      isPublic,
    };
  });
}

export async function makeDriveFilePublic(token: string, fileId: string): Promise<void> {
  await driveJsonFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/permissions?fields=id`,
    token,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        role: 'reader',
        type: 'anyone',
      }),
    }
  );
}

export async function deleteDriveVideo(token: string, fileId: string): Promise<void> {
  await driveJsonFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    token,
    { method: 'DELETE' }
  );
}

async function uploadChunkWithRetry(
  sessionUrl: string,
  chunk: Blob,
  start: number,
  end: number,
  total: number,
  signal?: AbortSignal
): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_CHUNK_RETRIES; attempt++) {
    if (signal?.aborted) {
      throw new Error('تم إلغاء رفع الفيديو.');
    }
    try {
      const res = await fetch(sessionUrl, {
        method: 'PUT',
        signal,
        headers: {
          'Content-Range': `bytes ${start}-${end}/${total}`,
        },
        body: chunk,
      });

      if (res.status === 308 || res.ok) {
        return res;
      }

      if (res.status >= 500 || res.status === 429) {
        throw new Error(`Transient upload error (${res.status})`);
      }

      const text = await res.text();
      throw new Error(text || `فشل رفع الجزء (${res.status}).`);
    } catch (err) {
      lastError = err;
      if (signal?.aborted) {
        throw new Error('تم إلغاء رفع الفيديو.');
      }
      if (attempt < MAX_CHUNK_RETRIES - 1) {
        const delayMs = 800 * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('تعذر رفع جزء الفيديو إلى Google Drive.');
}

export async function uploadVideoToDrive(
  token: string,
  file: File,
  options: {
    onProgress?: (progress: DriveUploadProgress) => void;
    signal?: AbortSignal;
  } = {}
): Promise<{
  fileId: string;
  url: string;
  thumbnailUrl: string;
  name: string;
  size: number;
}> {
  const isVideoMime = file.type.startsWith('video/');
  const hasVideoExt = /\.(mp4|mov|webm|mkv|avi|m4v|mpeg|mpg|ogg)$/i.test(file.name);
  if (!isVideoMime && !hasVideoExt) {
    throw new Error('يرجى اختيار ملف فيديو صالح (MP4 أو MOV أو WebM أو MKV).');
  }
  if (file.size <= 0) {
    throw new Error('ملف الفيديو المحدد فارغ.');
  }

  options.onProgress?.({
    percent: 2,
    uploadedBytes: 0,
    totalBytes: file.size,
    phase: 'preparing',
  });

  const folderId = await ensurePortfolioVideosFolder(token);
  const contentType = file.type || 'video/mp4';

  const initRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,thumbnailLink,webViewLink',
    {
      method: 'POST',
      signal: options.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': contentType,
        'X-Upload-Content-Length': String(file.size),
      },
      body: JSON.stringify({
        name: file.name || `portfolio-video-${Date.now()}.mp4`,
        mimeType: contentType,
        parents: [folderId],
      }),
    }
  );

  if (initRes.status === 401) {
    clearDriveAccessToken();
    throw new Error('انتهت صلاحية جلسة Google Drive. يرجى إعادة الربط بحساب Google.');
  }

  if (!initRes.ok) {
    throw new Error(`تعذر بدء رفع الفيديو إلى Google Drive (${initRes.status}).`);
  }

  const sessionUrl = initRes.headers.get('Location');
  if (!sessionUrl) {
    throw new Error('لم يرسل Google Drive رابط جلسة الرفع المتقطع.');
  }

  let uploadedBytes = 0;
  let finalMeta: RawDriveFile | null = null;

  while (uploadedBytes < file.size) {
    const endExclusive = Math.min(uploadedBytes + RESUMABLE_CHUNK_BYTES, file.size);
    const chunk = file.slice(uploadedBytes, endExclusive);

    const chunkRes = await uploadChunkWithRetry(
      sessionUrl,
      chunk,
      uploadedBytes,
      endExclusive - 1,
      file.size,
      options.signal
    );

    if (chunkRes.status === 308) {
      const rangeHeader = chunkRes.headers.get('Range');
      if (rangeHeader) {
        const match = rangeHeader.match(/bytes=0-(\d+)/);
        if (match?.[1]) {
          uploadedBytes = Number(match[1]) + 1;
        } else {
          uploadedBytes = endExclusive;
        }
      } else {
        uploadedBytes = endExclusive;
      }

      options.onProgress?.({
        percent: Math.min(94, Math.round((uploadedBytes / file.size) * 92) + 2),
        uploadedBytes,
        totalBytes: file.size,
        phase: 'uploading',
      });
      continue;
    }

    finalMeta = (await chunkRes.json()) as RawDriveFile;
    uploadedBytes = file.size;
  }

  if (!finalMeta?.id) {
    throw new Error('اكتمل الرفع لكن لم يتم استلام معرف الفيديو من Google Drive.');
  }

  options.onProgress?.({
    percent: 96,
    uploadedBytes: file.size,
    totalBytes: file.size,
    phase: 'sharing',
  });

  // Share the newly uploaded video for public link viewing so portfolio visitors can play it
  await makeDriveFilePublic(token, finalMeta.id);

  options.onProgress?.({
    percent: 100,
    uploadedBytes: file.size,
    totalBytes: file.size,
    phase: 'sharing',
  });

  return {
    fileId: finalMeta.id,
    url: buildCanonicalDriveUrl(finalMeta.id),
    thumbnailUrl: finalMeta.thumbnailLink || buildDriveThumbnailUrl(finalMeta.id, 1280),
    name: finalMeta.name || file.name,
    size: Number(finalMeta.size || file.size),
  };
}

export async function uploadImageToDrive(
  token: string,
  file: File,
  options: {
    onProgress?: (progress: DriveUploadProgress) => void;
    signal?: AbortSignal;
  } = {}
): Promise<{
  fileId: string;
  url: string;
  thumbnailUrl: string;
  name: string;
  size: number;
}> {
  const isImageMime = file.type.startsWith('image/');
  const hasImageExt = /\.(jpg|jpeg|png|webp|gif|avif|svg)$/i.test(file.name);
  if (!isImageMime && !hasImageExt) {
    throw new Error('يرجى اختيار ملف صورة صالح (JPG أو PNG أو WebP أو GIF).');
  }
  if (file.size <= 0) {
    throw new Error('ملف الصورة المحدد فارغ.');
  }

  options.onProgress?.({
    percent: 5,
    uploadedBytes: 0,
    totalBytes: file.size,
    phase: 'preparing',
  });

  const folderId = await ensurePortfolioImagesFolder(token);
  const contentType = file.type || 'image/jpeg';

  const initRes = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,size,thumbnailLink,webViewLink',
    {
      method: 'POST',
      signal: options.signal,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': contentType,
        'X-Upload-Content-Length': String(file.size),
      },
      body: JSON.stringify({
        name: file.name || `portfolio-image-${Date.now()}.jpg`,
        mimeType: contentType,
        parents: [folderId],
      }),
    }
  );

  if (initRes.status === 401) {
    clearDriveAccessToken();
    throw new Error('انتهت صلاحية جلسة Google Drive. يرجى إعادة الربط بحساب Google.');
  }

  if (!initRes.ok) {
    throw new Error(`تعذر بدء رفع الصورة إلى Google Drive (${initRes.status}).`);
  }

  const sessionUrl = initRes.headers.get('Location');
  if (!sessionUrl) {
    throw new Error('لم يرسل Google Drive رابط جلسة الرفع.');
  }

  let uploadedBytes = 0;
  let finalMeta: RawDriveFile | null = null;

  while (uploadedBytes < file.size) {
    const endExclusive = Math.min(uploadedBytes + RESUMABLE_CHUNK_BYTES, file.size);
    const chunk = file.slice(uploadedBytes, endExclusive);

    const chunkRes = await uploadChunkWithRetry(
      sessionUrl,
      chunk,
      uploadedBytes,
      endExclusive - 1,
      file.size,
      options.signal
    );

    if (chunkRes.status === 308) {
      const rangeHeader = chunkRes.headers.get('Range');
      const match = rangeHeader?.match(/bytes=0-(\d+)/);
      uploadedBytes = match?.[1] ? Number(match[1]) + 1 : endExclusive;
      options.onProgress?.({
        percent: Math.min(92, Math.round((uploadedBytes / file.size) * 88) + 5),
        uploadedBytes,
        totalBytes: file.size,
        phase: 'uploading',
      });
      continue;
    }

    finalMeta = (await chunkRes.json()) as RawDriveFile;
    uploadedBytes = file.size;
  }

  if (!finalMeta?.id) {
    throw new Error('اكتمل الرفع لكن لم يتم استلام معرف الصورة من Google Drive.');
  }

  options.onProgress?.({
    percent: 96,
    uploadedBytes: file.size,
    totalBytes: file.size,
    phase: 'sharing',
  });

  await makeDriveFilePublic(token, finalMeta.id);

  options.onProgress?.({
    percent: 100,
    uploadedBytes: file.size,
    totalBytes: file.size,
    phase: 'sharing',
  });

  return {
    fileId: finalMeta.id,
    url: buildCanonicalDriveUrl(finalMeta.id),
    thumbnailUrl: finalMeta.thumbnailLink || buildDriveThumbnailUrl(finalMeta.id, 1280),
    name: finalMeta.name || file.name,
    size: Number(finalMeta.size || file.size),
  };
}

// Low-latency hover/viewport warmup for public portfolio cards
const warmedDriveIds = new Set<string>();

interface NavigatorWithConnection extends Navigator {
  connection?: {
    saveData?: boolean;
    effectiveType?: string;
  };
}

export function getNetworkBandwidthProfile(): {
  isSlowConnection: boolean;
  saveData: boolean;
  effectiveType: string;
} {
  if (typeof navigator === 'undefined') {
    return { isSlowConnection: false, saveData: false, effectiveType: '4g' };
  }
  const conn = (navigator as NavigatorWithConnection).connection;
  const effectiveType = conn?.effectiveType || '4g';
  const saveData = Boolean(conn?.saveData);
  const isSlowConnection =
    saveData || effectiveType === 'slow-2g' || effectiveType === '2g' || effectiveType === '3g';

  return { isSlowConnection, saveData, effectiveType };
}

export function warmDriveVideoAssets(rawUrl?: string): void {
  if (!rawUrl || typeof document === 'undefined') return;
  const fileId = extractGoogleDriveFileId(rawUrl);
  if (!fileId || warmedDriveIds.has(fileId)) return;

  const { saveData, isSlowConnection } = getNetworkBandwidthProfile();
  if (saveData) return;

  warmedDriveIds.add(fileId);

  const img = new Image();
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';
  img.src = buildDriveThumbnailUrl(fileId, isSlowConnection ? 960 : 1280);
}

export function warmDriveImageAssets(urls: string[]): void {
  if (!Array.isArray(urls) || urls.length === 0) return;
  const { saveData, isSlowConnection } = getNetworkBandwidthProfile();
  if (saveData) return;

  const width = isSlowConnection ? 1080 : 1600;
  for (const rawUrl of urls) {
    const fileId = extractGoogleDriveFileId(rawUrl);
    if (!fileId || warmedDriveIds.has(fileId)) continue;
    warmedDriveIds.add(fileId);
    const img = new Image();
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    img.src = buildDriveThumbnailUrl(fileId, width);
  }
}
