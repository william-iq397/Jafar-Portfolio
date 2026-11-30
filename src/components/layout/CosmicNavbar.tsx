import React, { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { usePortfolio } from '../../context/PortfolioContext';
import { CosmicLogo } from '../common/CosmicLogo';

const SECTION_LINKS = [
  { href: '#universe', label: 'Universe' },
  { href: '#about', label: 'About' },
  { href: '#experience', label: 'Experience' },
  { href: '#projects', label: 'Selected Work' },
] as const;

export function CosmicNavbar() {
  const { bundle } = usePortfolio();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 40);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const scrollToSection = (href: string) => {
    setMobileOpen(false);
    const id = href.replace('#', '');
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header
      className={`fixed top-0 left-0 right-0 z-40 transition-colors duration-300 ${
        scrolled
          ? 'bg-black/92 border-b border-white/15'
          : 'bg-gradient-to-b from-black/90 via-black/50 to-transparent'
      }`}
    >
      <div className="max-w-7xl mx-auto px-6 sm:px-10 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Geometric Cosmic Logo + Owner Name */}
        <a
          href="#universe"
          onClick={(e) => {
            e.preventDefault();
            scrollToSection('#universe');
          }}
          className="inline-flex items-center gap-3 text-white hover:opacity-85 transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-none"
        >
          <CosmicLogo size={28} className="text-white shrink-0" />
          <span className="font-display text-lg tracking-wide">{bundle.settings.ownerName}</span>
        </a>

        {/* Zone 2: Single-Page Anchor Links */}
        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-8 text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-400"
        >
          {SECTION_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => {
                e.preventDefault();
                scrollToSection(item.href);
              }}
              className="whitespace-nowrap shrink-0 py-1 hover:text-white transition-colors"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Contact Action + Mobile Toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <a
            href="#contact"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection('#contact');
            }}
            className="hidden sm:inline-flex items-center text-[11px] font-mono uppercase tracking-[0.2em] text-white hover:text-zinc-300 border-b border-white/50 hover:border-white pb-0.5 transition-colors whitespace-nowrap shrink-0"
          >
            Inquire
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center w-9 h-9 text-zinc-200 hover:text-white"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-white/15 bg-black px-6 py-6 space-y-4">
          {[...SECTION_LINKS, { href: '#contact', label: 'Contact' }].map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => {
                e.preventDefault();
                scrollToSection(item.href);
              }}
              className="block font-display text-2xl text-zinc-200 hover:text-white transition-colors"
            >
              {item.label}
            </a>
          ))}
        </div>
      )}
    </header>
  );
}
