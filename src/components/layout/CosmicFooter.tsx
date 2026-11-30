import React from 'react';
import { usePortfolio } from '../../context/PortfolioContext';
import { sanitizeHref } from '../../utils/validation';
import { CosmicLogo } from '../common/CosmicLogo';

export function CosmicFooter() {
  const { bundle } = usePortfolio();
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-white/15 text-zinc-500">
      <div className="max-w-7xl mx-auto px-6 sm:px-10 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono uppercase tracking-[0.18em]">
          <CosmicLogo size={20} className="text-white" />
          <span className="text-white">{bundle.settings.ownerName}</span>
          <span aria-hidden="true">·</span>
          <span>{bundle.settings.location}</span>
          <span aria-hidden="true">·</span>
          <span>© {year}</span>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-[11px] font-mono uppercase tracking-[0.18em]">
          {bundle.socialLinks.map((link) => {
            const safeUrl = sanitizeHref(link.url, true);
            if (!safeUrl) return null;
            return (
              <a
                key={link.id}
                href={safeUrl}
                target={safeUrl.startsWith('mailto:') ? undefined : '_blank'}
                rel={safeUrl.startsWith('mailto:') ? undefined : 'noopener noreferrer'}
                className="text-zinc-400 hover:text-white transition-colors"
              >
                {link.label}
              </a>
            );
          })}
        </div>
      </div>
    </footer>
  );
}
