import { useEffect, useState } from 'react';
import { CosmicLogo } from '../common/CosmicLogo';

interface CosmicLoaderProps {
  ownerName: string;
  initials: string;
  headline: string;
  ready: boolean;
  onFinish: () => void;
}

export function CosmicLoader({
  ownerName,
  headline,
  ready,
  onFinish,
}: CosmicLoaderProps) {
  const [progress, setProgress] = useState(20);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced && ready) {
      onFinish();
      return;
    }

    const interval = window.setInterval(() => {
      setProgress((prev) => {
        if (ready) {
          return Math.min(100, prev + 24);
        }
        return Math.min(82, prev + 8);
      });
    }, 55);

    return () => window.clearInterval(interval);
  }, [ready, onFinish]);

  useEffect(() => {
    if (progress >= 100 && ready && !exiting) {
      setExiting(true);
      const timer = window.setTimeout(onFinish, 450);
      return () => window.clearTimeout(timer);
    }
  }, [progress, ready, exiting, onFinish]);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-black px-6 transition-opacity duration-500 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="status"
      aria-label="Loading cosmic portfolio"
    >
      <div className="relative w-24 h-24 mb-8 flex items-center justify-center">
        <div
          className="absolute inset-0 rounded-full border border-white/15 animate-spin"
          style={{ animationDuration: '12s' }}
        />
        <CosmicLogo size={54} className="text-white" />
      </div>

      <p className="font-display text-3xl sm:text-4xl font-normal tracking-tight text-white text-center text-balance mb-2">
        {ownerName}
      </p>
      <p className="text-xs uppercase tracking-[0.24em] text-zinc-500 text-center max-w-md mb-8">
        {headline}
      </p>

      <div className="w-48 max-w-full">
        <div className="h-[1px] w-full bg-white/15 overflow-hidden">
          <div
            className="h-full bg-white transition-all duration-150"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between text-[10px] font-mono tracking-[0.2em] uppercase text-zinc-500 tabular-nums">
          <span>Horizon</span>
          <span>{progress}%</span>
        </div>
      </div>
    </div>
  );
}
