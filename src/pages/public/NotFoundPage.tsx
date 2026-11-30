import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { CosmicNavbar } from '../../components/layout/CosmicNavbar';
import { CosmicFooter } from '../../components/layout/CosmicFooter';
import { usePageMetadata } from '../../context/PortfolioContext';

export function NotFoundPage() {
  usePageMetadata('404 — Beyond the Event Horizon');

  return (
    <div className="min-h-screen bg-black text-white flex flex-col">
      <CosmicNavbar />
      <main className="flex-1 flex flex-col items-center justify-center px-6 text-center pt-20">
        <div className="relative w-24 h-24 mb-8 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full border border-white/25 rotate-12 scale-y-[0.34]" />
          <div className="w-14 h-14 rounded-full bg-black border border-white/45 shadow-[0_0_40px_rgba(255,255,255,0.25)] flex items-center justify-center">
            <span className="font-mono text-xs text-white">404</span>
          </div>
        </div>
        <h1 className="font-display text-4xl sm:text-5xl font-normal text-white mb-4">
          Beyond the Event Horizon
        </h1>
        <p className="text-sm sm:text-base text-zinc-400 max-w-md mb-8 leading-relaxed">
          These cosmic coordinates do not map to any known sector in this monograph.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-white hover:text-zinc-300 border-b border-white/50 pb-1 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Return to Universe</span>
        </Link>
      </main>
      <CosmicFooter />
    </div>
  );
}
