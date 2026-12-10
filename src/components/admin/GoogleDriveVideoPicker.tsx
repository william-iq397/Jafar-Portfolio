import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Film,
  FolderOpen,
  Globe,
  HardDrive,
  Link2,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  canSwitchDriveAccount,
  connectGoogleDrive,
  deleteDriveVideo,
  getCachedDriveAccessToken,
  getConnectedDriveAccountEmail,
  initDriveAuthListener,
  listDriveVideos,
  makeDriveFilePublic,
  normalizeGoogleDriveVideoInput,
  uploadVideoToDrive,
  type DriveUploadProgress,
  type DriveVideoItem,
} from '../../services/googleDriveService';
import { VideoEmbed } from '../common/SafeMedia';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleDriveVideoPickerProps {
  open: boolean;
  onClose: () => void;
  onSelectVideo: (selection: {
    videoUrl: string;
    thumbnailUrl?: string;
    name: string;
  }) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  return `${mb.toFixed(1)} MB`;
}

function formatDuration(ms?: number): string | null {
  if (!ms || ms <= 0) return null;
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function GoogleDriveVideoPicker({
  open,
  onClose,
  onSelectVideo,
}: GoogleDriveVideoPickerProps) {
  const [accessToken, setAccessToken] = useState<string | null>(() =>
    getCachedDriveAccessToken()
  );
  const [connecting, setConnecting] = useState(false);
  const [activeTab, setActiveTab] = useState<'link' | 'browse' | 'upload'>(() =>
    getCachedDriveAccessToken() ? 'browse' : 'link'
  );
  const [directLinkInput, setDirectLinkInput] = useState('');
  const [folderOnly, setFolderOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [videos, setVideos] = useState<DriveVideoItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [error, setError] = useState('');

  // Resumable upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<DriveUploadProgress | null>(null);

  // Explicit confirmation dialogs before modifying/deleting Drive user data
  const [pendingShareVideo, setPendingShareVideo] = useState<DriveVideoItem | null>(null);
  const [sharingBusy, setSharingBusy] = useState(false);
  const [pendingDeleteVideo, setPendingDeleteVideo] = useState<DriveVideoItem | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const normalizedDirectDrive = useMemo(
    () => normalizeGoogleDriveVideoInput(directLinkInput),
    [directLinkInput]
  );

  useEffect(() => {
    return initDriveAuthListener((hasToken) => {
      setAccessToken(hasToken ? getCachedDriveAccessToken() : null);
    });
  }, []);

  const loadVideos = useCallback(
    async (tokenOverride?: string) => {
      const token = tokenOverride || getCachedDriveAccessToken();
      if (!token) {
        setAccessToken(null);
        return;
      }
      setLoadingList(true);
      setError('');
      try {
        const items = await listDriveVideos(token, {
          search: searchQuery,
          folderOnly,
        });
        setVideos(items);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر جلب قائمة الفيديوهات من Google Drive.');
        setAccessToken(getCachedDriveAccessToken());
      } finally {
        setLoadingList(false);
      }
    },
    [searchQuery, folderOnly]
  );

  useEffect(() => {
    if (open && accessToken && activeTab === 'browse') {
      void loadVideos(accessToken);
    }
  }, [open, accessToken, activeTab, folderOnly, loadVideos]);

  if (!open) return null;

  const handleConnect = async (switchAccount = false) => {
    setConnecting(true);
    setError('');
    try {
      const { accessToken: freshToken } = await connectGoogleDrive({ switchAccount });
      setAccessToken(freshToken);
      if (activeTab === 'link') {
        setActiveTab('browse');
      }
      await loadVideos(freshToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال بحساب Google Drive.');
    } finally {
      setConnecting(false);
    }
  };

  const connectedDriveEmail = getConnectedDriveAccountEmail();
  const allowAccountSwitch = canSwitchDriveAccount();

  const handleConfirmDirectLink = () => {
    if (!normalizedDirectDrive) {
      setError('يرجى لصق رابط فيديو صالح من Google Drive (مثل drive.google.com/file/d/...).');
      return;
    }
    onSelectVideo({
      videoUrl: normalizedDirectDrive.url,
      thumbnailUrl: normalizedDirectDrive.thumbnailUrl,
      name: 'Google Drive Video',
    });
    setDirectLinkInput('');
    setError('');
    onClose();
  };

  const handleSelectExisting = (video: DriveVideoItem) => {
    if (!video.isPublic) {
      setPendingShareVideo(video);
      return;
    }
    onSelectVideo({
      videoUrl: video.webViewLink,
      thumbnailUrl: video.thumbnailLink,
      name: video.name,
    });
    onClose();
  };

  const handleConfirmShareAndSelect = async () => {
    if (!pendingShareVideo) return;
    const token = getCachedDriveAccessToken();
    if (!token) {
      setAccessToken(null);
      setPendingShareVideo(null);
      return;
    }
    setSharingBusy(true);
    setError('');
    try {
      await makeDriveFilePublic(token, pendingShareVideo.id);
      const selected = pendingShareVideo;
      setVideos((prev) =>
        prev.map((v) => (v.id === selected.id ? { ...v, isPublic: true } : v))
      );
      setPendingShareVideo(null);
      onSelectVideo({
        videoUrl: selected.webViewLink,
        thumbnailUrl: selected.thumbnailLink,
        name: selected.name,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'تعذر تحديث صلاحيات مشاركة الفيديو على Google Drive.'
      );
    } finally {
      setSharingBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteVideo) return;
    const token = getCachedDriveAccessToken();
    if (!token) {
      setAccessToken(null);
      setPendingDeleteVideo(null);
      return;
    }
    setDeletingBusy(true);
    setError('');
    try {
      await deleteDriveVideo(token, pendingDeleteVideo.id);
      const removedId = pendingDeleteVideo.id;
      setVideos((prev) => prev.filter((v) => v.id !== removedId));
      setPendingDeleteVideo(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الفيديو من Google Drive.');
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleUploadSelectedFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const token = getCachedDriveAccessToken();
    if (!token) {
      setAccessToken(null);
      return;
    }

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploading(true);
    setError('');
    setUploadProgress({
      percent: 1,
      uploadedBytes: 0,
      totalBytes: file.size,
      phase: 'preparing',
    });

    try {
      const uploaded = await uploadVideoToDrive(token, file, {
        signal: controller.signal,
        onProgress: (progress) => setUploadProgress(progress),
      });
      onSelectVideo({
        videoUrl: uploaded.url,
        thumbnailUrl: uploaded.thumbnailUrl,
        name: uploaded.name,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء رفع الفيديو إلى Google Drive.');
    } finally {
      setUploading(false);
      setUploadProgress(null);
      uploadAbortRef.current = null;
    }
  };

  const handleCancelUpload = () => {
    uploadAbortRef.current?.abort();
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="قاعدة بيانات فيديو Google Drive"
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-zinc-800 bg-[#0d0f17] text-zinc-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl border border-zinc-700 bg-[#121521] flex items-center justify-center">
              <HardDrive className="w-4 h-4 text-zinc-100" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white">
                فيديوهات Google Drive
              </h2>
              <p className="text-xs text-zinc-400">
                {accessToken && connectedDriveEmail
                  ? `متصل بحساب Drive: ${connectedDriveEmail}`
                  : 'اربط أي فيديو من Google Drive فوراً بالرابط المباشر أو عبر حساب Google'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {accessToken && allowAccountSwitch && (
              <button
                type="button"
                disabled={connecting || uploading}
                onClick={() => void handleConnect(true)}
                className="px-3 py-1.5 rounded-lg border border-zinc-700 bg-[#121521] text-[11px] text-zinc-300 hover:text-white disabled:opacity-40"
              >
                {connecting ? 'جارٍ التبديل...' : 'تبديل حساب Drive'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (!uploading) onClose();
              }}
              disabled={uploading}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 disabled:opacity-40"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Top-level Mode Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  setError('');
                  setActiveTab('link');
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors ${
                  activeTab === 'link'
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'border border-zinc-800 bg-[#07080c] text-zinc-300 hover:text-white'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>رابط Drive مباشر (يعمل فوراً)</span>
              </button>
              <button
                type="button"
                disabled={uploading}
                onClick={() => {
                  setError('');
                  setActiveTab('browse');
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors ${
                  activeTab === 'browse'
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'border border-zinc-800 bg-[#07080c] text-zinc-300 hover:text-white'
                }`}
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>مكتبة حساب Drive</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setActiveTab('upload');
                }}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium transition-colors ${
                  activeTab === 'upload'
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'border border-zinc-800 bg-[#07080c] text-zinc-300 hover:text-white'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>رفع فيديو إلى Drive</span>
              </button>
            </div>

            {accessToken && activeTab === 'browse' && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFolderOnly((prev) => !prev)}
                  className={`px-3 py-1.5 rounded-lg border text-[11px] transition-colors ${
                    folderOnly
                      ? 'border-zinc-400 bg-zinc-800 text-white'
                      : 'border-zinc-800 bg-[#07080c] text-zinc-400 hover:text-white'
                  }`}
                >
                  {folderOnly ? 'مجلد البورتفوليو فقط' : 'كل فيديوهات Drive'}
                </button>
                <button
                  type="button"
                  onClick={() => void loadVideos()}
                  disabled={loadingList}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-800 bg-[#07080c] text-[11px] text-zinc-300 hover:text-white disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
                  <span>تحديث</span>
                </button>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span>{error}</span>
              {activeTab !== 'link' && (
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setActiveTab('link');
                  }}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-zinc-100 text-zinc-950 text-[11px] font-medium hover:bg-white"
                >
                  استخدم الرابط المباشر الآن
                </button>
              )}
            </div>
          )}

          {activeTab === 'link' ? (
            <div className="rounded-2xl border border-zinc-800 bg-[#07080c] p-6 space-y-5">
              <div className="space-y-1.5">
                <h3 className="text-sm font-medium text-white">
                  ربط فيديو من Google Drive فوراً (بدون تحقق أو تسجيل دخول Google)
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  هذه الطريقة تعمل فوراً بنسبة 100% دون انتظار موافقة Google: ارفع الفيديو في Google Drive ← اضغط{' '}
                  <strong className="text-zinc-200">مشاركة (Share)</strong> ← اختر{' '}
                  <strong className="text-zinc-200">أي شخص لديه الرابط (Anyone with the link)</strong> ← انسخ الرابط والصقه هنا.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  dir="ltr"
                  value={directLinkInput}
                  onChange={(e) => {
                    setDirectLinkInput(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="https://drive.google.com/file/d/FILE_ID/view"
                  className="flex-1 px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#0d0f17] text-sm text-white text-left focus:outline-none focus:border-zinc-500"
                />
                <button
                  type="button"
                  disabled={!normalizedDirectDrive}
                  onClick={handleConfirmDirectLink}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-40 transition-colors shrink-0"
                >
                  <Check className="w-4 h-4" />
                  <span>اعتماد الفيديو للمشروع</span>
                </button>
              </div>

              {directLinkInput.trim() && !normalizedDirectDrive && (
                <p className="text-xs text-amber-300">
                  الرابط المدخل لا يحتوي على معرف ملف Google Drive صالح. تأكد من نسخ رابط الفيديو من Drive.
                </p>
              )}

              {normalizedDirectDrive && (
                <div className="space-y-2 pt-2">
                  <p className="text-xs text-zinc-400">معاينة البث التكيفي من Google Drive:</p>
                  <div className="max-w-lg">
                    <VideoEmbed
                      url={normalizedDirectDrive.url}
                      title="معاينة فيديو Google Drive"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : !accessToken ? (
            <div className="rounded-2xl border border-zinc-800 bg-[#07080c] p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl border border-zinc-800 bg-[#121521] mx-auto flex items-center justify-center">
                <Film className="w-5 h-5 text-zinc-200" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="text-sm font-medium text-white">
                  ربط حساب Google Drive (اختياري)
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  يتطلب تصفح مكتبة Drive أو الرفع المباشر إضافة بريد العميل في Test users داخل Google Cloud. إن ظهر حظر مؤقت، يمكنك استخدام تبويب «رابط Drive مباشر» فوراً بدون قيود.
                </p>
              </div>
              <div className="pt-2 flex flex-col items-center gap-3">
                <GoogleSignInButton
                  onClick={() => void handleConnect()}
                  loading={connecting}
                  label="Sign in with Google"
                />
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setActiveTab('link');
                  }}
                  className="text-xs text-zinc-300 hover:text-white underline underline-offset-4"
                >
                  أو لصق رابط الفيديو من Drive مباشرة بدون تسجيل دخول
                </button>
              </div>
            </div>
          ) : activeTab === 'browse' ? (
            <div className="space-y-4">
              {/* Search */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadVideos();
                }}
                className="flex gap-2"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-zinc-500 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ابحث باسم الفيديو داخل Google Drive..."
                    className="w-full pr-9 pl-3.5 py-2 rounded-xl border border-zinc-800 bg-[#07080c] text-sm text-white focus:outline-none focus:border-zinc-500"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loadingList}
                  className="px-4 py-2 rounded-xl border border-zinc-700 bg-[#121521] text-xs font-medium text-zinc-200 hover:bg-[#191d2d]"
                >
                  بحث
                </button>
              </form>

              {/* Video grid */}
              {loadingList ? (
                <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs text-zinc-400">
                  <Loader2 className="w-5 h-5 animate-spin text-zinc-300" />
                  <span>جارٍ تحميل الفيديوهات من Google Drive...</span>
                </div>
              ) : videos.length === 0 ? (
                <div className="rounded-xl border border-zinc-800 bg-[#07080c] p-10 text-center space-y-2">
                  <p className="text-sm text-zinc-300">لا توجد فيديوهات مطابقة في Google Drive.</p>
                  <p className="text-xs text-zinc-500">
                    يمكنك التبديل إلى تبويب «رفع فيديو إلى Drive» أو «رابط Drive مباشر».
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {videos.map((video) => {
                    const duration = formatDuration(video.durationMillis);
                    return (
                      <div
                        key={video.id}
                        className="rounded-xl border border-zinc-800 bg-[#07080c] overflow-hidden flex flex-col justify-between"
                      >
                        <div>
                          <div className="relative aspect-video bg-black overflow-hidden">
                            {video.thumbnailLink ? (
                              <img
                                src={video.thumbnailLink}
                                alt={video.name}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-zinc-600">
                                <Film className="w-8 h-8" />
                              </div>
                            )}
                            {duration && (
                              <span className="absolute bottom-2 left-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">
                                {duration}
                              </span>
                            )}
                            <span
                              className={`absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium ${
                                video.isPublic
                                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30'
                                  : 'bg-amber-500/20 text-amber-200 border border-amber-500/30'
                              }`}
                            >
                              {video.isPublic ? (
                                <>
                                  <Globe className="w-3 h-3" />
                                  <span>عام</span>
                                </>
                              ) : (
                                <>
                                  <Lock className="w-3 h-3" />
                                  <span>خاص</span>
                                </>
                              )}
                            </span>
                          </div>

                          <div className="p-3 space-y-1">
                            <p className="text-xs font-medium text-white truncate" title={video.name}>
                              {video.name}
                            </p>
                            <p className="text-[11px] text-zinc-500 flex items-center gap-2">
                              <span>{formatBytes(video.size)}</span>
                              {video.height ? <span>· {video.height}p</span> : null}
                            </p>
                          </div>
                        </div>

                        <div className="px-3 pb-3 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleSelectExisting(video)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white transition-colors"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>اختيار للمشروع</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteVideo(video)}
                            className="p-1.5 rounded-lg border border-zinc-800 text-zinc-400 hover:text-rose-300 hover:border-rose-500/40 transition-colors"
                            title="حذف من Google Drive"
                            aria-label={`حذف ${video.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-zinc-700 bg-[#07080c] p-8 text-center space-y-4">
              <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/x-matroska,video/*"
                className="hidden"
                onChange={(e) => void handleUploadSelectedFile(e)}
              />

              <div className="w-12 h-12 rounded-2xl border border-zinc-800 bg-[#121521] mx-auto flex items-center justify-center">
                <Upload className="w-5 h-5 text-zinc-200" />
              </div>

              <div className="space-y-1.5 max-w-lg mx-auto">
                <h3 className="text-sm font-medium text-white">
                  رفع فيديو مباشر إلى مجلد Event Horizon Portfolio Videos
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  يتم الرفع بتقنية الأجزاء المتقطعة (Resumable 2 MB) لضمان عدم انقطاع الرفع على الإنترنت البطيء، كما يقوم Google Drive بتوليد بث متكيّف تلقائياً (360p–1080p) ليعمل الفيديو بسلاسة ودون تقطيع لدى الزوار.
                </p>
              </div>

              {uploading && uploadProgress ? (
                <div className="max-w-md mx-auto space-y-2.5 pt-2">
                  <div className="flex items-center justify-between text-xs text-zinc-300">
                    <span>
                      {uploadProgress.phase === 'preparing'
                        ? 'جارٍ تجهيز جلسة الرفع...'
                        : uploadProgress.phase === 'sharing'
                        ? 'جارٍ تفعيل رابط المشاهدة العام...'
                        : 'جارٍ رفع الفيديو إلى Google Drive...'}
                    </span>
                    <span className="font-mono tabular-nums">{uploadProgress.percent}%</span>
                  </div>
                  <progress
                    value={uploadProgress.percent}
                    max={100}
                    aria-label="نسبة رفع الفيديو"
                    className="h-2 w-full overflow-hidden rounded-full bg-zinc-800 [&::-webkit-progress-bar]:bg-zinc-800 [&::-webkit-progress-value]:bg-white [&::-webkit-progress-value]:transition-all [&::-moz-progress-bar]:bg-white"
                  />
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>
                      {formatBytes(uploadProgress.uploadedBytes)} /{' '}
                      {formatBytes(uploadProgress.totalBytes)}
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelUpload}
                      className="text-rose-300 hover:text-rose-200"
                    >
                      إلغاء الرفع
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white transition-colors"
                  >
                    <Upload className="w-4 h-4" />
                    <span>اختر ملف فيديو للرفع</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Dialog: Make Private Drive Video Public */}
      {pendingShareVideo && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-[#0d0f17] p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white">
              تفعيل المشاهدة العامة للفيديو
            </h3>
            <p className="text-xs text-zinc-300 leading-relaxed">
              الفيديو <strong className="text-white">«{pendingShareVideo.name}»</strong> مضبوط حالياً كملف خاص في Google Drive. هل تريد منحه صلاحية «أي شخص لديه الرابط يمكنه المشاهدة» ليتمكن زوار البورتفوليو من تشغيله؟
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={sharingBusy}
                onClick={() => setPendingShareVideo(null)}
                className="px-4 py-2 rounded-xl border border-zinc-700 text-xs text-zinc-300 hover:text-white"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={sharingBusy}
                onClick={() => void handleConfirmShareAndSelect()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-50"
              >
                {sharingBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>تفعيل المشاركة والاختيار</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog: Delete Drive Video */}
      {pendingDeleteVideo && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#0d0f17] p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white">
              تأكيد حذف الفيديو من Google Drive
            </h3>
            <p className="text-xs text-zinc-300 leading-relaxed">
              هل أنت متأكد من حذف الملف <strong className="text-white">«{pendingDeleteVideo.name}»</strong> من Google Drive؟ لا يمكن التراجع عن هذا الإجراء.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setPendingDeleteVideo(null)}
                className="px-4 py-2 rounded-xl border border-zinc-700 text-xs text-zinc-300 hover:text-white"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-medium hover:bg-rose-500 disabled:opacity-50"
              >
                {deletingBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>تأكيد الحذف</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
