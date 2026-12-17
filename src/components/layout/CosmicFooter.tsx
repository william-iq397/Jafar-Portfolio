import React from 'react';
import { usePortfolio } from '../../context/PortfolioContext';
import { resolveDirectContacts, sanitizeHref } from '../../utils/validation';
import { CosmicLogo } from '../common/CosmicLogo';

export function CosmicFooter() {
  const { bundle } = usePortfolio();
  const year = new Date().getFullYear();
  const directContacts = resolveDirectContacts(bundle.socialLinks);

  const hasPhoneLink = bundle.socialLinks.some((l) =>
    l.url.trim().toLowerCase().startsWith('tel:')
  );
  const hasWaLink = bundle.socialLinks.some((l) => {
    const u = l.url.trim().toLowerCase();
    return u.includes('wa.me/') || u.includes('whatsapp.com') || l.platform.trim().toLowerCase().includes('whatsapp');
  });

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
            const isProtocolDirect = safeUrl.startsWith('mailto:') || safeUrl.startsWith('tel:');
            return (
              <a
                key={link.id}
                href={safeUrl}
                target={isProtocolDirect ? undefined : '_blank'}
                rel={isProtocolDirect ? undefined : 'noopener noreferrer'}
                className="text-zinc-400 hover:text-white transition-colors"
              >
                {link.label}
              </a>
            );
          })}
          {!hasWaLink && (
            <a
              href={directContacts.whatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-400 hover:text-white transition-colors"
            >
              WhatsApp
            </a>
          )}
          {!hasPhoneLink && (
            <a
              href={directContacts.phoneHref}
              className="text-zinc-400 hover:text-white transition-colors"
            >
              {directContacts.phoneDisplay}
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
