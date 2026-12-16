import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FolderOpen,
  Globe,
  HardDrive,
  Image as ImageIcon,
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
  listDriveImages,
  makeDriveFilePublic,
  parseMultipleDriveLinks,
  uploadImageToDrive,
  type DriveImageItem,
  type DriveUploadProgress,
} from '../../services/googleDriveService';
import { SafeImage } from '../common/SafeMedia';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleDriveImagePickerProps {
  open: boolean;
  onClose: () => void;
  onSelectImages: (urls: string[]) => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function GoogleDriveImagePicker({
  open,
  onClose,
  onSelectImages,
}: GoogleDriveImagePickerProps) {
  const [accessToken, setAccessToken] = useState<string | null>(() =>
    getCachedDriveAccessToken()
  );
  const [connecting, setConnecting] = useState(false);
  const [activeTab, setActiveTab] = useState<'link' | 'browse' | 'upload'>(() =>
    getCachedDriveAccessToken() ? 'browse' : 'link'
  );
  const [directLinksText, setDirectLinksText] = useState('');
  const [folderOnly, setFolderOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [images, setImages] = useState<DriveImageItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [error, setError] = useState('');

  // Resumable multi-image upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadIndexLabel, setUploadIndexLabel] = useState('');
  const [uploadProgress, setUploadProgress] = useState<DriveUploadProgress | null>(null);

  // Explicit confirmation dialogs before modifying/deleting Drive user data
  const [pendingShareImages, setPendingShareImages] = useState<DriveImageItem[] | null>(null);
  const [sharingBusy, setSharingBusy] = useState(false);
  const [pendingDeleteImage, setPendingDeleteImage] = useState<DriveImageItem | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const parsedDirectLinks = useMemo(
    () => parseMultipleDriveLinks(directLinksText),
    [directLinksText]
  );

  useEffect(() => {
    return initDriveAuthListener((hasToken) => {
      setAccessToken(hasToken ? getCachedDriveAccessToken() : null);
    });
  }, []);

  const loadImages = useCallback(
    async (tokenOverride?: string) => {
      const token = tokenOverride || getCachedDriveAccessToken();
      if (!token) {
        setAccessToken(null);
        return;
      }
      setLoadingList(true);
      setError('');
      try {
        const items = await listDriveImages(token, {
          search: searchQuery,
          folderOnly,
        });
        setImages(items);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'تعذر جلب قائمة الصور من Google Drive.'
        );
        setAccessToken(getCachedDriveAccessToken());
      } finally {
        setLoadingList(false);
      }
    },
    [searchQuery, folderOnly]
  );

  useEffect(() => {
    if (open && accessToken && activeTab === 'browse') {
      void loadImages(accessToken);
    }
  }, [open, accessToken, activeTab, folderOnly, loadImages]);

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
      await loadImages(freshToken);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر الاتصال بحساب Google Drive.');
    } finally {
      setConnecting(false);
    }
  };

  const connectedDriveEmail = getConnectedDriveAccountEmail();
  const allowAccountSwitch = canSwitchDriveAccount();

  const handleConfirmDirectLinks = () => {
    if (parsedDirectLinks.length === 0) {
      setError('يرجى لصق رابط صورة واحد أو أكثر من Google Drive (مثل drive.google.com/file/d/...).');
      return;
    }
    onSelectImages(parsedDirectLinks.map((item) => item.url));
    setDirectLinksText('');
    setError('');
    onClose();
  };

  const toggleSelectImage = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleConfirmBrowseSelection = () => {
    const selectedItems = selectedIds
      .map((id) => images.find((img) => img.id === id))
      .filter((img): img is DriveImageItem => Boolean(img));

    if (selectedItems.length === 0) return;

    const privateItems = selectedItems.filter((item) => !item.isPublic);
    if (privateItems.length > 0) {
      setPendingShareImages(selectedItems);
      return;
    }

    onSelectImages(selectedItems.map((item) => item.webViewLink));
    setSelectedIds([]);
    onClose();
  };

  const handleConfirmShareAndSelect = async () => {
    if (!pendingShareImages || pendingShareImages.length === 0) return;
    const token = getCachedDriveAccessToken();
    if (!token) {
      setAccessToken(null);
      setPendingShareImages(null);
      return;
    }

    setSharingBusy(true);
    setError('');
    try {
      const toShare = pendingShareImages.filter((item) => !item.isPublic);
      await Promise.all(toShare.map((item) => makeDriveFilePublic(token, item.id)));

      const sharedIdSet = new Set(toShare.map((i) => i.id));
      setImages((prev) =>
        prev.map((img) => (sharedIdSet.has(img.id) ? { ...img, isPublic: true } : img))
      );

      const selectedUrls = pendingShareImages.map((item) => item.webViewLink);
      setPendingShareImages(null);
      setSelectedIds([]);
      onSelectImages(selectedUrls);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'تعذر تحديث صلاحيات مشاركة الصور على Google Drive.'
      );
    } finally {
      setSharingBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDeleteImage) return;
    const token = getCachedDriveAccessToken();
    if (!token) {
      setAccessToken(null);
      setPendingDeleteImage(null);
      return;
    }
    setDeletingBusy(true);
    setError('');
    try {
      await deleteDriveVideo(token, pendingDeleteImage.id);
      const removedId = pendingDeleteImage.id;
      setImages((prev) => prev.filter((img) => img.id !== removedId));
      setSelectedIds((prev) => prev.filter((id) => id !== removedId));
      setPendingDeleteImage(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الصورة من Google Drive.');
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleUploadSelectedFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const token = getCachedDriveAccessToken();
    if (!token) {
      setAccessToken(null);
      return;
    }

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploading(true);
    setError('');

    const uploadedUrls: string[] = [];
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        setUploadIndexLabel(
          files.length > 1 ? `الصورة ${i + 1} من ${files.length}` : file.name
        );
        setUploadProgress({
          percent: 5,
          uploadedBytes: 0,
          totalBytes: file.size,
          phase: 'preparing',
        });

        const uploaded = await uploadImageToDrive(token, file, {
          signal: controller.signal,
          onProgress: (progress) => setUploadProgress(progress),
        });
        uploadedUrls.push(uploaded.url);
      }

      if (uploadedUrls.length > 0) {
        onSelectImages(uploadedUrls);
        onClose();
      }
    } catch (err) {
      if (uploadedUrls.length > 0) {
        onSelectImages(uploadedUrls);
      }
      setError(
        err instanceof Error ? err.message : 'حدث خطأ أثناء رفع الصور إلى Google Drive.'
      );
    } finally {
      setUploading(false);
      setUploadProgress(null);
      setUploadIndexLabel('');
      uploadAbortRef.current = null;
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="صور Google Drive للمشروع"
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
                صور Google Drive للمشروع
              </h2>
              <p className="text-xs text-zinc-400">
                {accessToken && connectedDriveEmail
                  ? `متصل بحساب Drive: ${connectedDriveEmail}`
                  : 'أضف صورة أو عدة صور من Google Drive بالروابط المباشرة أو عبر مكتبة Drive'}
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
                <span>روابط Drive مباشرة (يعمل فوراً)</span>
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
                <span>مكتبة صور Drive</span>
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
                <span>رفع صور إلى Drive</span>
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
                  {folderOnly ? 'مجلد صور البورتفوليو' : 'كل صور Drive'}
                </button>
                <button
                  type="button"
                  onClick={() => void loadImages()}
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
                  استخدم الروابط المباشرة الآن
                </button>
              )}
            </div>
          )}

          {activeTab === 'link' ? (
            <div className="rounded-2xl border border-zinc-800 bg-[#07080c] p-6 space-y-5">
              <div className="space-y-1.5">
                <h3 className="text-sm font-medium text-white">
                  ربط صورة أو عدة صور من Google Drive فوراً (بدون تسجيل دخول)
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  اضبط صلاحية الصور في Drive على{' '}
                  <strong className="text-zinc-200">أي شخص لديه الرابط (Anyone with the link)</strong>{' '}
                  ثم الصق رابطاً واحداً أو عدة روابط (كل رابط في سطر جديد) ليتم عرضها بنفس الترتيب.
                </p>
              </div>

              <textarea
                rows={4}
                dir="ltr"
                value={directLinksText}
                onChange={(e) => {
                  setDirectLinksText(e.target.value);
                  if (error) setError('');
                }}
                placeholder={`https://drive.google.com/file/d/FILE_ID_1/view\nhttps://drive.google.com/file/d/FILE_ID_2/view`}
                className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-800 bg-[#0d0f17] text-xs font-mono text-white text-left focus:outline-none focus:border-zinc-500"
              />

              {parsedDirectLinks.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs text-zinc-300">
                    تم التعرف على {parsedDirectLinks.length}{' '}
                    {parsedDirectLinks.length === 1 ? 'صورة' : 'صور'} من Google Drive:
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {parsedDirectLinks.map((item, idx) => (
                      <div
                        key={item.fileId}
                        className="relative aspect-[4/3] rounded-xl overflow-hidden border border-zinc-800 bg-black"
                      >
                        <SafeImage
                          src={item.url}
                          alt={`معاينة صورة Drive ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">
                          #{idx + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={parsedDirectLinks.length === 0}
                  onClick={handleConfirmDirectLinks}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-40 transition-colors"
                >
                  <Check className="w-4 h-4" />
                  <span>
                    إضافة {parsedDirectLinks.length > 0 ? `(${parsedDirectLinks.length}) ` : ''}
                    للمشروع
                  </span>
                </button>
              </div>
            </div>
          ) : !accessToken ? (
            <div className="rounded-2xl border border-zinc-800 bg-[#07080c] p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl border border-zinc-800 bg-[#121521] mx-auto flex items-center justify-center">
                <ImageIcon className="w-5 h-5 text-zinc-200" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h3 className="text-sm font-medium text-white">
                  ربط حساب Google Drive لتصفح ورفع الصور
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  يتطلب تصفح مكتبة Drive أو الرفع المباشر إضافة بريد العميل في Test users داخل Google Cloud. أو يمكنك استخدام تبويب «روابط Drive مباشرة» فوراً بدون قيود.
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
                  أو لصق روابط الصور من Drive مباشرة بدون تسجيل دخول
                </button>
              </div>
            </div>
          ) : activeTab === 'browse' ? (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void loadImages();
                  }}
                  className="flex flex-1 gap-2"
                >
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-zinc-500 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="ابحث باسم الصورة داخل Google Drive..."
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

                {selectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={handleConfirmBrowseSelection}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-white shrink-0"
                  >
                    <Check className="w-4 h-4" />
                    <span>إضافة الصور المحددة ({selectedIds.length})</span>
                  </button>
                )}
              </div>

              {loadingList ? (
                <div className="py-14 flex flex-col items-center justify-center gap-2 text-xs text-zinc-400">
                  <Loader2 className="w-5 h-5 animate-spin text-zinc-300" />
                  <span>جارٍ تحميل الصور من Google Drive...</span>
                </div>
              ) : images.length === 0 ? (
                <div className="rounded-xl border border-zinc-800 bg-[#07080c] p-10 text-center space-y-2">
                  <p className="text-sm text-zinc-300">لا توجد صور مطابقة في Google Drive.</p>
                  <p className="text-xs text-zinc-500">
                    يمكنك التبديل إلى تبويب «رفع صور إلى Drive» أو «روابط Drive مباشرة».
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5">
                  {images.map((image) => {
                    const orderIdx = selectedIds.indexOf(image.id);
                    const isSelected = orderIdx !== -1;

                    return (
                      <div
                        key={image.id}
                        className={`rounded-xl border overflow-hidden flex flex-col justify-between transition-colors ${
                          isSelected
                            ? 'border-amber-400 bg-amber-400/5'
                            : 'border-zinc-800 bg-[#07080c]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSelectImage(image.id)}
                          className="text-right group"
                        >
                          <div className="relative aspect-[4/3] bg-black overflow-hidden">
                            {image.thumbnailLink ? (
                              <img
                                src={image.thumbnailLink}
                                alt={image.name}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center text-zinc-600">
                                <ImageIcon className="w-8 h-8" />
                              </div>
                            )}

                            <span
                              className={`absolute top-2 right-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                image.isPublic
                                  ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/30'
                                  : 'bg-amber-500/20 text-amber-200 border border-amber-500/30'
                              }`}
                            >
                              {image.isPublic ? (
                                <>
                                  <Globe className="w-2.5 h-2.5" />
                                  <span>عام</span>
                                </>
                              ) : (
                                <>
                                  <Lock className="w-2.5 h-2.5" />
                                  <span>خاص</span>
                                </>
                              )}
                            </span>

                            <span
                              className={`absolute top-2 left-2 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono font-bold border ${
                                isSelected
                                  ? 'bg-amber-400 text-zinc-950 border-amber-300'
                                  : 'bg-black/65 text-zinc-300 border-white/25'
                              }`}
                            >
                              {isSelected ? orderIdx + 1 : '+'}
                            </span>
                          </div>

                          <div className="p-2.5 space-y-0.5">
                            <p className="text-xs font-medium text-white truncate" title={image.name}>
                              {image.name}
                            </p>
                            <p className="text-[10px] text-zinc-500 flex items-center gap-2">
                              <span>{formatBytes(image.size)}</span>
                              {image.width && image.height ? (
                                <span>
                                  · {image.width}×{image.height}
                                </span>
                              ) : null}
                            </p>
                          </div>
                        </button>

                        <div className="px-2.5 pb-2.5 flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => toggleSelectImage(image.id)}
                            className={`flex-1 py-1 rounded-lg text-[11px] font-medium transition-colors ${
                              isSelected
                                ? 'bg-amber-400 text-zinc-950'
                                : 'bg-zinc-800 text-zinc-200 hover:bg-zinc-700'
                            }`}
                          >
                            {isSelected ? `محددة (#${orderIdx + 1})` : 'تحديد'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDeleteImage(image)}
                            className="p-1.5 rounded-lg border border-zinc-800 text-zinc-400 hover:text-rose-300 hover:border-rose-500/40 transition-colors"
                            title="حذف من Google Drive"
                            aria-label={`حذف ${image.name}`}
                          >
                            <Trash2 className="w-3 h-3" />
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
                multiple
                accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/*"
                className="hidden"
                onChange={(e) => void handleUploadSelectedFiles(e)}
              />

              <div className="w-12 h-12 rounded-2xl border border-zinc-800 bg-[#121521] mx-auto flex items-center justify-center">
                <Upload className="w-5 h-5 text-zinc-200" />
              </div>

              <div className="space-y-1.5 max-w-lg mx-auto">
                <h3 className="text-sm font-medium text-white">
                  رفع صورة أو عدة صور إلى مجلد Event Horizon Portfolio Images
                </h3>
                <p className="text-xs text-zinc-400 leading-relaxed">
                  يمكنك اختيار صورة واحدة أو تحديد عدة صور دفعة واحدة ليتم رفعها إلى Google Drive ومنحها صلاحية المشاهدة العامة وإضافتها مباشرة إلى المشروع.
                </p>
              </div>

              {uploading && uploadProgress ? (
                <div className="max-w-md mx-auto space-y-2.5 pt-2">
                  <div className="flex items-center justify-between text-xs text-zinc-300">
                    <span className="truncate">{uploadIndexLabel}</span>
                    <span className="font-mono tabular-nums">{uploadProgress.percent}%</span>
                  </div>
                  <progress
                    value={uploadProgress.percent}
                    max={100}
                    aria-label="نسبة رفع الصورة"
                    className="h-2 w-full overflow-hidden rounded-full bg-zinc-800 [&::-webkit-progress-bar]:bg-zinc-800 [&::-webkit-progress-value]:bg-white [&::-webkit-progress-value]:transition-all [&::-moz-progress-bar]:bg-white"
                  />
                  <div className="flex items-center justify-between text-[11px] text-zinc-500">
                    <span>
                      {uploadProgress.phase === 'sharing'
                        ? 'جارٍ تفعيل المشاركة العامة...'
                        : `${formatBytes(uploadProgress.uploadedBytes)} / ${formatBytes(
                            uploadProgress.totalBytes
                          )}`}
                    </span>
                    <button
                      type="button"
                      onClick={() => uploadAbortRef.current?.abort()}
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
                    <span>اختر صورة أو عدة صور للرفع</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Dialog: Make Private Drive Images Public */}
      {pendingShareImages && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[70] bg-black/75 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-[#0d0f17] p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white">
              تفعيل المشاهدة العامة للصور المحددة
            </h3>
            <p className="text-xs text-zinc-300 leading-relaxed">
              توجد صور محددة مضبوطة حالياً كملفات خاصة في Google Drive. هل تريد منحها صلاحية «أي شخص لديه الرابط يمكنه المشاهدة» ليتمكن زوار البورتفوليو من رؤيتها؟
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={sharingBusy}
                onClick={() => setPendingShareImages(null)}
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
                <span>تفعيل المشاركة وإضافة الصور</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog: Delete Drive Image */}
      {pendingDeleteImage && (
        <div
          dir="rtl"
          className="fixed inset-0 z-[70] bg-black/75 flex items-center justify-center p-4"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-rose-500/40 bg-[#0d0f17] p-6 space-y-4 shadow-2xl">
            <h3 className="text-sm font-semibold text-white">
              تأكيد حذف الصورة من Google Drive
            </h3>
            <p className="text-xs text-zinc-300 leading-relaxed">
              هل أنت متأكد من حذف الصورة{' '}
              <strong className="text-white">«{pendingDeleteImage.name}»</strong> من Google Drive؟
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingBusy}
                onClick={() => setPendingDeleteImage(null)}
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
