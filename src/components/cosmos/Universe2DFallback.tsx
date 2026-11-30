import React from 'react';
import type { Planet } from '../../types/portfolio';
import { CosmicLogo } from '../common/CosmicLogo';

interface Universe2DFallbackProps {
  planets: Planet[];
  ownerName: string;
  onSelectPlanet: (planet: Planet) => void;
}

/**
 * Pure black-and-white 2D orbital map used when reduced-motion or WebGL fallback applies.
 */
export function Universe2DFallback({
  planets,
  ownerName,
  onSelectPlanet,
}: Universe2DFallbackProps) {
  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center overflow-hidden bg-black px-6 py-24">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.03) 36%, rgba(0,0,0,1) 72%)',
        }}
      />

      {/* Central Monochrome Singularity */}
      <div className="relative z-10 flex flex-col items-center mb-14">
        <div className="relative w-32 h-32 sm:w-40 sm:h-40 flex items-center justify-center">
          <div className="absolute -inset-4 rounded-full border border-white/25 rotate-12 scale-y-[0.34]" />
          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-black border border-white/50 shadow-[0_0_65px_rgba(255,255,255,0.28)] flex flex-col items-center justify-center text-center px-3 gap-1.5">
            <CosmicLogo size={26} className="text-white" />
            <span className="font-display text-xs italic text-white tracking-wide">
              {ownerName}
            </span>
          </div>
        </div>
      </div>

      {/* Unboxed Hairline Planetary Index */}
      <div className="relative z-10 w-full max-w-2xl divide-y divide-white/15 border-y border-white/15">
        {planets.map((planet, index) => {
          const fallbackPalette = ['#e8a468', '#7eb6eb', '#d47d64', '#82c7b8', '#a996e8'];
          const rawColor = (planet.color || '').toLowerCase();
          const isOldMonochrome = ['#ffffff', '#e4e4e7', '#d4d4d8', '#f4f4f5', '#a1a1aa', ''].includes(rawColor);
          const orbColor = isOldMonochrome
            ? fallbackPalette[index % fallbackPalette.length]
            : planet.color;

          return (
            <button
              key={planet.id}
              type="button"
              onClick={() => onSelectPlanet(planet)}
              className="w-full group flex items-center justify-between gap-6 text-left py-4 hover:bg-white/[0.03] transition-colors"
            >
              <div className="flex items-center gap-4 min-w-0">
                <span className="font-mono text-xs text-zinc-500 tabular-nums">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span
                  className="w-5 h-5 rounded-full shrink-0 border border-white/30"
                  style={{
                    background: `radial-gradient(circle at 30% 30%, #ffffff, ${orbColor} 58%, #000000 95%)`,
                    boxShadow: `0 0 14px ${orbColor}66`,
                  }}
                />
                <span className="font-display text-lg sm:text-xl text-zinc-100 group-hover:text-white truncate">
                  {planet.jobTitle}
                </span>
              </div>
              <span className="font-mono text-[11px] uppercase tracking-[0.18em] text-zinc-500 group-hover:text-zinc-200 shrink-0">
                View Work →
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
