import React, { useRef } from 'react';
import { Maximize2, MoveHorizontal, MoveVertical, RotateCcw } from 'lucide-react';
import {
  DEFAULT_COVER_DIMENSIONS,
  getCoverFrameStyle,
  type CoverAspectPreset,
  type CoverImageDimensions,
} from '../../utils/coverImageSpec';
import { SafeImage } from '../common/SafeMedia';

interface CoverImageResizerProps {
  imageUrl: string;
  dimensions: CoverImageDimensions;
  onChange: (next: CoverImageDimensions) => void;
}

const ASPECT_PRESETS: Array<{ value: CoverAspectPreset; label: string }> = [
  { value: '16/10', label: '16:10' },
  { value: '16/9', label: '16:9' },
  { value: '21/9', label: '21:9' },
  { value: '4/3', label: '4:3' },
  { value: '1/1', label: '1:1' },
  { value: '3/4', label: '3:4' },
  { value: 'custom', label: 'حر (مخصص)' },
];

export function CoverImageResizer({
  imageUrl,
  dimensions,
  onChange,
}: CoverImageResizerProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);

  const startDragResize = (
    mode: 'width' | 'height' | 'both',
    e: React.PointerEvent
  ) => {
    e.preventDefault();
    e.stopPropagation();

    const stageEl = stageRef.current;
    const frameEl = frameRef.current;
    if (!stageEl || !frameEl) return;

    const stageWidth = stageEl.getBoundingClientRect().width || 560;
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidthPct = dimensions.widthPercent;
    const startHeightPx = frameEl.getBoundingClientRect().height || 260;

    const handleMove = (moveEvt: PointerEvent) => {
      const next: CoverImageDimensions = { ...dimensions };

      if (mode === 'width' || mode === 'both') {
        // In RTL layout, dragging left expands width from right or centered frame
        const deltaX = startX - moveEvt.clientX;
        const deltaPct = ((deltaX * 2) / stageWidth) * 100;
        next.widthPercent = Math.min(
          100,
          Math.max(35, Math.round(startWidthPct + deltaPct))
        );
      }

      if (mode === 'height' || mode === 'both') {
        const deltaY = moveEvt.clientY - startY;
        next.aspect = 'custom';
        next.heightPx = Math.min(
          760,
          Math.max(140, Math.round(startHeightPx + deltaY))
        );
      }

      onChange(next);
    };

    const handleUp = () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
  };

  const handleFocalClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (dimensions.fit !== 'cover') return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.min(100, Math.max(0, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
    const y = Math.min(100, Math.max(0, Math.round(((e.clientY - rect.top) / rect.height) * 100)));
    onChange({ ...dimensions, posX: x, posY: y });
  };

  const frameStyle = getCoverFrameStyle(dimensions);

  return (
    <div className="rounded-xl border border-zinc-800 bg-[#07080c] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-medium text-zinc-200">
            التحكم بأبعاد صورة الغلاف
          </p>
          <p className="text-[11px] text-zinc-500">
            اسحب الحواف أو الزاوية لتغيير المقاس بحرية، أو اضبط الأبعاد والنسبة بدقة أدناه
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            dir="ltr"
            className="px-2.5 py-1 rounded-lg border border-zinc-800 bg-[#0d0f17] font-mono text-[11px] text-zinc-300 tabular-nums"
          >
            {dimensions.widthPercent}% ·{' '}
            {dimensions.aspect === 'custom'
              ? `${dimensions.heightPx}px`
              : dimensions.aspect.replace('/', ':')}
          </span>
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_COVER_DIMENSIONS })}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-800 text-[11px] text-zinc-400 hover:text-white hover:border-zinc-700 transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
            <span>إعادة ضبط</span>
          </button>
        </div>
      </div>

      {/* Interactive Resizable Stage */}
      <div
        ref={stageRef}
        className="w-full rounded-xl border border-dashed border-zinc-800 bg-black/70 p-4 flex flex-col items-center justify-center overflow-hidden"
      >
        <div
          ref={frameRef}
          style={frameStyle}
          onClick={handleFocalClick}
          className={`relative max-w-full max-h-[420px] rounded-lg overflow-hidden border border-zinc-600/70 bg-black select-none ${
            dimensions.fit === 'cover' ? 'cursor-crosshair' : ''
          }`}
        >
          <SafeImage
            src={imageUrl}
            alt="معاينة أبعاد صورة الغلاف"
            fallbackLabel="أدخل رابط الغلاف أو ارفع صورة للمعاينة"
            imgStyle={{
              objectFit: dimensions.fit,
              objectPosition: `${dimensions.posX}% ${dimensions.posY}%`,
            }}
            className="w-full h-full pointer-events-none"
          />

          {dimensions.fit === 'cover' && imageUrl && (
            <div
              className="pointer-events-none absolute w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-black/50 shadow"
              style={{
                left: `${dimensions.posX}%`,
                top: `${dimensions.posY}%`,
              }}
            />
          )}

          {/* Left edge drag handle (width) */}
          <button
            type="button"
            aria-label="سحب لتغيير العرض"
            onPointerDown={(e) => startDragResize('width', e)}
            onClick={(e) => e.stopPropagation()}
            className="absolute left-0 top-1/2 -translate-y-1/2 w-3.5 h-12 rounded-r bg-white/85 text-black flex items-center justify-center cursor-ew-resize hover:bg-white shadow"
            title="اسحب لتغيير العرض"
          >
            <MoveHorizontal className="w-2.5 h-2.5" />
          </button>

          {/* Bottom edge drag handle (height) */}
          <button
            type="button"
            aria-label="سحب لتغيير الارتفاع"
            onPointerDown={(e) => startDragResize('height', e)}
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-0 left-1/2 -translate-x-1/2 h-3.5 w-14 rounded-t bg-white/85 text-black flex items-center justify-center cursor-ns-resize hover:bg-white shadow"
            title="اسحب لتغيير الارتفاع"
          >
            <MoveVertical className="w-2.5 h-2.5" />
          </button>

          {/* Bottom-left corner drag handle (width & height) */}
          <button
            type="button"
            aria-label="سحب لتغيير العرض والارتفاع معاً"
            onPointerDown={(e) => startDragResize('both', e)}
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-0 left-0 w-5 h-5 rounded-tr bg-white text-black flex items-center justify-center cursor-nesw-resize shadow"
            title="اسحب لتغيير العرض والارتفاع معاً"
          >
            <Maximize2 className="w-2.5 h-2.5" />
          </button>
        </div>
      </div>

      {/* Aspect Ratio Presets */}
      <div className="space-y-1.5">
        <label className="block text-[11px] text-zinc-400">نسبة الأبعاد</label>
        <div className="flex flex-wrap gap-1.5">
          {ASPECT_PRESETS.map((preset) => {
            const active = dimensions.aspect === preset.value;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() =>
                  onChange({
                    ...dimensions,
                    aspect: preset.value,
                    heightPx:
                      preset.value === 'custom'
                        ? dimensions.heightPx || 360
                        : 0,
                  })
                }
                className={`px-3 py-1.5 rounded-lg text-[11px] font-mono border transition-colors ${
                  active
                    ? 'border-zinc-200 bg-zinc-100 text-zinc-950 font-medium'
                    : 'border-zinc-800 bg-[#0d0f17] text-zinc-300 hover:border-zinc-700'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Precision Sliders & Inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
            <span>العرض داخل القسم (%)</span>
            <span className="font-mono text-zinc-200 tabular-nums">
              {dimensions.widthPercent}%
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={35}
              max={100}
              value={dimensions.widthPercent}
              onChange={(e) =>
                onChange({ ...dimensions, widthPercent: Number(e.target.value) })
              }
              className="flex-1 accent-zinc-100"
            />
            <input
              type="number"
              min={35}
              max={100}
              value={dimensions.widthPercent}
              onChange={(e) =>
                onChange({
                  ...dimensions,
                  widthPercent: Math.min(100, Math.max(35, Number(e.target.value) || 35)),
                })
              }
              className="w-16 px-2 py-1 rounded-lg border border-zinc-800 bg-[#0d0f17] text-xs text-white text-center font-mono tabular-nums"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
            <span>الارتفاع المخصص (px)</span>
            <span className="font-mono text-zinc-200 tabular-nums">
              {dimensions.aspect === 'custom' ? `${dimensions.heightPx}px` : 'تلقائي حسب النسبة'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={140}
              max={760}
              step={10}
              value={dimensions.aspect === 'custom' ? dimensions.heightPx : 360}
              onChange={(e) =>
                onChange({
                  ...dimensions,
                  aspect: 'custom',
                  heightPx: Number(e.target.value),
                })
              }
              className="flex-1 accent-zinc-100"
            />
            <input
              type="number"
              min={140}
              max={760}
              value={dimensions.aspect === 'custom' ? dimensions.heightPx : 360}
              onChange={(e) =>
                onChange({
                  ...dimensions,
                  aspect: 'custom',
                  heightPx: Math.min(760, Math.max(140, Number(e.target.value) || 140)),
                })
              }
              className="w-16 px-2 py-1 rounded-lg border border-zinc-800 bg-[#0d0f17] text-xs text-white text-center font-mono tabular-nums"
            />
          </div>
        </div>
      </div>

      {/* Fit Mode & Focal Point */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1 border-t border-zinc-800/80">
        <div className="space-y-1.5">
          <label className="block text-[11px] text-zinc-400">طريقة احتواء الصورة</label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...dimensions, fit: 'cover' })}
              className={`flex-1 px-3 py-1.5 rounded-lg border text-[11px] transition-colors ${
                dimensions.fit === 'cover'
                  ? 'border-zinc-200 bg-zinc-100 text-zinc-950 font-medium'
                  : 'border-zinc-800 bg-[#0d0f17] text-zinc-300'
              }`}
            >
              ملء الإطار (Cover)
            </button>
            <button
              type="button"
              onClick={() => onChange({ ...dimensions, fit: 'contain' })}
              className={`flex-1 px-3 py-1.5 rounded-lg border text-[11px] transition-colors ${
                dimensions.fit === 'contain'
                  ? 'border-zinc-200 bg-zinc-100 text-zinc-950 font-medium'
                  : 'border-zinc-800 bg-[#0d0f17] text-zinc-300'
              }`}
            >
              كامل الصورة بدون قص (Contain)
            </button>
          </div>
        </div>

        {dimensions.fit === 'cover' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                <span>موضع أفقي</span>
                <span className="font-mono tabular-nums">{dimensions.posX}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={dimensions.posX}
                onChange={(e) =>
                  onChange({ ...dimensions, posX: Number(e.target.value) })
                }
                className="w-full accent-zinc-100"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                <span>موضع عمودي</span>
                <span className="font-mono tabular-nums">{dimensions.posY}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={dimensions.posY}
                onChange={(e) =>
                  onChange({ ...dimensions, posY: Number(e.target.value) })
                }
                className="w-full accent-zinc-100"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
