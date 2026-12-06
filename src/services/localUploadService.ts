import { auth } from '../firebase';

export type LocalUploadKind = 'image' | 'cv';

const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export interface UploadResult {
  url: string;
  downloadUrl?: string;
  filename: string;
  size: number;
}

export async function uploadFileToPublicDir(
  file: File,
  kind: LocalUploadKind
): Promise<UploadResult> {
  if (kind === 'image') {
    const allowedImages = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedImages.includes(file.type)) {
      throw new Error('يرجى اختيار صورة صالحة بصيغة JPG أو PNG أو WebP أو GIF.');
    }
  } else if (kind === 'cv') {
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      throw new Error('يرجى اختيار ملف سيرة ذاتية بصيغة PDF.');
    }
  }

  if (file.size === 0) {
    throw new Error('الملف المحدد فارغ.');
  }
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('حجم الملف يتجاوز الحد المسموح به (10 ميجابايت).');
  }

  const currentUser = auth?.currentUser;
  if (!currentUser) {
    throw new Error('يجب تسجيل الدخول كمشرف لرفع الملفات.');
  }

  const idToken = await currentUser.getIdToken();

  const res = await fetch('/api/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': file.type || 'application/octet-stream',
      'X-Upload-Kind': kind,
      'X-File-Name': encodeURIComponent(file.name),
    },
    body: file,
  });

  let data: Partial<UploadResult> & { error?: string } = {};
  try {
    data = (await res.json()) as Partial<UploadResult> & { error?: string };
  } catch {
    data = {};
  }

  if (!res.ok || !data.url || !data.filename) {
    throw new Error(data.error || `فشل رفع الملف (${res.status}).`);
  }

  return {
    url: data.url,
    downloadUrl: data.downloadUrl,
    filename: data.filename,
    size: data.size ?? file.size,
  };
}
