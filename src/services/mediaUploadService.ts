export type UploadMediaKind = 'image' | 'video' | 'raw';

export interface CloudinaryConfig {
  cloudName: string;
  uploadPreset: string;
}

export function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = (import.meta.env.VITE_CLOUDINARY_CLOUD_NAME || '').trim();
  const uploadPreset = (import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET || '').trim();
  if (!cloudName || !uploadPreset) return null;
  return { cloudName, uploadPreset };
}

export const isMediaUploadConfigured = Boolean(getCloudinaryConfig());

const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB (Cloudinary free tier limit)
const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB (Cloudinary free tier limit)
const MAX_RAW_BYTES = 10 * 1024 * 1024; // 10 MB

function normalizeCloudinaryUrl(secureUrl: string, kind: UploadMediaKind): string {
  if (kind === 'video') {
    // Normalize mobile/desktop video containers (.mov, .mkv, .avi, .m4v) to .mp4
    // so Cloudinary serves a universally playable H.264 stream.
    return secureUrl.replace(/\.(mov|mkv|avi|m4v)(\?.*)?$/i, '.mp4$2');
  }
  return secureUrl;
}

export function uploadMediaFile(
  file: File,
  kind: UploadMediaKind,
  onProgress?: (percent: number) => void
): Promise<string> {
  const config = getCloudinaryConfig();
  if (!config) {
    return Promise.reject(
      new Error(
        'Cloud upload is not configured yet. Add VITE_CLOUDINARY_CLOUD_NAME and VITE_CLOUDINARY_UPLOAD_PRESET to your environment variables.'
      )
    );
  }

  if (kind === 'image') {
    if (!file.type.startsWith('image/')) {
      return Promise.reject(new Error('Please select a valid image file (JPG, PNG, WebP, etc.).'));
    }
    if (file.size > MAX_IMAGE_BYTES) {
      return Promise.reject(new Error('Image exceeds the 10 MB free-tier upload limit.'));
    }
  } else if (kind === 'video') {
    if (!file.type.startsWith('video/')) {
      return Promise.reject(new Error('Please select a valid video file (MP4, MOV, WebM).'));
    }
    if (file.size > MAX_VIDEO_BYTES) {
      return Promise.reject(new Error('Video exceeds the 100 MB free-tier upload limit.'));
    }
  } else {
    if (file.size > MAX_RAW_BYTES) {
      return Promise.reject(new Error('File exceeds the 10 MB free-tier upload limit.'));
    }
  }

  return new Promise((resolve, reject) => {
    const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(
      config.cloudName
    )}/${kind}/upload`;

    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', config.uploadPreset);
    formData.append('folder', 'portfolio-media');

    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      try {
        const payload = JSON.parse(xhr.responseText) as {
          secure_url?: string;
          error?: { message?: string };
        };
        if (xhr.status >= 200 && xhr.status < 300 && payload.secure_url) {
          onProgress?.(100);
          resolve(normalizeCloudinaryUrl(payload.secure_url, kind));
        } else {
          reject(
            new Error(
              payload.error?.message || `Upload failed with status ${xhr.status}.`
            )
          );
        }
      } catch {
        reject(new Error(`Upload failed with status ${xhr.status}.`));
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading media to Cloudinary.'));
    };

    xhr.send(formData);
  });
}
