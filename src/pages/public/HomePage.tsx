import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Expand,
  MessageCircle,
  Phone,
  Play,
  Send,
  X,
} from 'lucide-react';
import {
  CosmicUniverseCanvas,
  type CosmicSceneController,
} from '../../components/cosmos/CosmicUniverseCanvas';
import { CosmicNavbar } from '../../components/layout/CosmicNavbar';
import { CosmicFooter } from '../../components/layout/CosmicFooter';
import { SafeImage, VideoEmbed } from '../../components/common/SafeMedia';
import { usePageMetadata, usePortfolio } from '../../context/PortfolioContext';
import { downloadCvAsset, resolveMediaUrl } from '../../services/firestoreMediaService';
import {
  warmDriveImageAssets,
  warmDriveVideoAssets,
} from '../../services/googleDriveService';
import type { Planet, Project } from '../../types/portfolio';
import { getCoverFrameStyle, parseCoverImageSpec } from '../../utils/coverImageSpec';
import { parseProjectGallery } from '../../utils/gallerySpec';
import { resolveDirectContacts, sanitizeHref } from '../../utils/validation';

interface ContactFallbackSnapshot {
  targetEmail: string;
  mailtoHref: string;
  gmailHref: string;
  whatsappHref: string;
  textSummary: string;
}

export function HomePage() {
  const { bundle } = usePortfolio();
  const sceneControllerRef = useRef<CosmicSceneController | null>(null);
  const [activePlanetId, setActivePlanetId] = useState<string | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [lightboxPlate, setLightboxPlate] = useState<{ urls: string[]; index: number; title: string } | null>(null);
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [copiedPhone, setCopiedPhone] = useState(false);

  // Contact brief state (bottom section)
  const [senderName, setSenderName] = useState('');
  const [senderEmail, setSenderEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sendingBrief, setSendingBrief] = useState(false);
  const [briefStatus, setBriefStatus] = useState<'idle' | 'sent' | 'fallback' | 'error'>('idle');
  const [briefNotice, setBriefNotice] = useState<string | null>(null);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [fallbackSnapshot, setFallbackSnapshot] = useState<ContactFallbackSnapshot | null>(null);

  const directContacts = useMemo(
    () => resolveDirectContacts(bundle.socialLinks, bundle.settings.email),
    [bundle.socialLinks, bundle.settings.email]
  );

  const hasPhoneLink = useMemo(
    () => bundle.socialLinks.some((l) => l.url.trim().toLowerCase().startsWith('tel:')),
    [bundle.socialLinks]
  );

  const hasWaLink = useMemo(
    () =>
      bundle.socialLinks.some((l) => {
        const u = l.url.trim().toLowerCase();
        return (
          u.includes('wa.me/') ||
          u.includes('whatsapp.com') ||
          l.platform.trim().toLowerCase().includes('whatsapp')
        );
      }),
    [bundle.socialLinks]
  );

  usePageMetadata(
    bundle.settings.ownerName,
    bundle.settings.headline || 'Cosmic Portfolio'
  );

  const visiblePlanets = useMemo(
    () => bundle.planets.filter((p) => p.visible),
    [bundle.planets]
  );

  const filteredProjects = useMemo(() => {
    if (!activePlanetId) return bundle.projects;
    return bundle.projects.filter((p) => p.planetId === activePlanetId);
  }, [bundle.projects, activePlanetId]);

  useEffect(() => {
    filteredProjects.forEach((p) => {
      if (p.videoUrl) warmDriveVideoAssets(p.videoUrl);
      const gallery = parseProjectGallery(p.galleryUrls);
      if (gallery.urls.length > 0) warmDriveImageAssets(gallery.urls);
    });
  }, [filteredProjects]);

  useEffect(() => {
    if (!lightboxPlate && !selectedProject) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (lightboxPlate) {
          setLightboxPlate(null);
        } else {
          setSelectedProject(null);
        }
      } else if (lightboxPlate && lightboxPlate.urls.length > 1) {
        if (e.key === 'ArrowRight') {
          setLightboxPlate((prev) =>
            prev ? { ...prev, index: (prev.index + 1) % prev.urls.length } : null
          );
        } else if (e.key === 'ArrowLeft') {
          setLightboxPlate((prev) =>
            prev
              ? { ...prev, index: (prev.index - 1 + prev.urls.length) % prev.urls.length }
              : null
          );
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxPlate, selectedProject]);

  const planetById = useMemo(() => {
    const map: Record<string, Planet> = {};
    bundle.planets.forEach((p) => {
      map[p.id] = p;
    });
    return map;
  }, [bundle.planets]);

  const activePlanet = activePlanetId ? planetById[activePlanetId] : null;
  const rawResumeUrl = (bundle.settings.resumeUrl || '').trim();
  const safeResumeHref = sanitizeHref(rawResumeUrl, false);
  const [resolvedCvViewHref, setResolvedCvViewHref] = useState<string | null>(
    safeResumeHref && !safeResumeHref.startsWith('/media/') ? safeResumeHref : null
  );
  const [downloadingCv, setDownloadingCv] = useState(false);

  useEffect(() => {
    if (!safeResumeHref) {
      setResolvedCvViewHref(null);
      return undefined;
    }
    if (!safeResumeHref.startsWith('/media/')) {
      setResolvedCvViewHref(safeResumeHref);
      return undefined;
    }
    let cancelled = false;
    void resolveMediaUrl(safeResumeHref).then((url) => {
      if (!cancelled) setResolvedCvViewHref(url);
    });
    return () => {
      cancelled = true;
    };
  }, [safeResumeHref]);

  const handleDownloadCv = async () => {
    if (!safeResumeHref || downloadingCv) return;
    setDownloadingCv(true);
    try {
      const safeOwner = (bundle.settings.ownerName || 'CV')
        .replace(/[^a-zA-Z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '');
      await downloadCvAsset(safeResumeHref, `${safeOwner || 'CV'}.pdf`);
    } finally {
      setDownloadingCv(false);
    }
  };

  const scrollToProjectsSection = useCallback(() => {
    const projectsEl = document.getElementById('projects');
    if (!projectsEl) return;
    const targetY = Math.max(
      0,
      projectsEl.getBoundingClientRect().top + window.scrollY - 24
    );
    window.scrollTo({ top: targetY, behavior: 'smooth' });
  }, []);

  const handleSelectPlanet = useCallback(
    (planet: Planet, fromCanvas = false) => {
      setActivePlanetId(planet.id);
      if (fromCanvas && sceneControllerRef.current) {
        sceneControllerRef.current.plungeToProjects(planet, () => {
          window.requestAnimationFrame(scrollToProjectsSection);
        });
      } else {
        window.requestAnimationFrame(scrollToProjectsSection);
      }
    },
    [scrollToProjectsSection]
  );

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(directContacts.emailAddress);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 2400);
    } catch {
      setCopiedEmail(false);
    }
  };

  const handleCopyPhone = async () => {
    try {
      await navigator.clipboard.writeText(directContacts.phoneDisplay);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 2400);
    } catch {
      setCopiedPhone(false);
    }
  };

  const handleCopyBrief = async () => {
    if (!fallbackSnapshot) return;
    try {
      await navigator.clipboard.writeText(
        `To: ${fallbackSnapshot.targetEmail}\n${fallbackSnapshot.textSummary}`
      );
      setCopiedBrief(true);
      window.setTimeout(() => setCopiedBrief(false), 2400);
    } catch {
      setCopiedBrief(false);
    }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendingBrief) return;

    const cleanName = senderName.trim();
    const cleanEmail = senderEmail.trim();
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();

    if (cleanName.length < 2 || !cleanEmail || cleanMessage.length < 5) {
      setBriefStatus('error');
      setBriefNotice('Please complete your name, email address, and a brief note.');
      return;
    }

    const configuredEmail = directContacts.emailAddress;
    const finalSubject =
      cleanSubject || `Commission Inquiry — ${bundle.settings.ownerName || 'Portfolio'}`;
    const textSummary = `From: ${cleanName} (${cleanEmail})\nScope: ${
      cleanSubject || 'General Inquiry'
    }\n\n${cleanMessage}`;

    const snapshot: ContactFallbackSnapshot = {
      targetEmail: configuredEmail,
      mailtoHref: `mailto:${configuredEmail}?subject=${encodeURIComponent(
        finalSubject
      )}&body=${encodeURIComponent(textSummary)}`,
      gmailHref: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
        configuredEmail
      )}&su=${encodeURIComponent(finalSubject)}&body=${encodeURIComponent(textSummary)}`,
      whatsappHref: `https://wa.me/${directContacts.whatsappDigits}?text=${encodeURIComponent(
        `Hello ${bundle.settings.ownerName || ''},\n\n${textSummary}`
      )}`,
      textSummary,
    };

    setSendingBrief(true);
    setBriefNotice(null);
    setFallbackSnapshot(null);

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName: cleanName,
          senderEmail: cleanEmail,
          subject: cleanSubject,
          message: cleanMessage,
        }),
      });

      let data: { ok?: boolean; configured?: boolean; error?: string; message?: string } = {};
      try {
        data = (await response.json()) as {
          ok?: boolean;
          configured?: boolean;
          error?: string;
          message?: string;
        };
      } catch {
        data = {};
      }

      if (response.ok && data.ok) {
        setBriefStatus('sent');
        setBriefNotice(
          `Brief transmitted directly to ${bundle.settings.ownerName || 'the studio'}.`
        );
        setSenderName('');
        setSenderEmail('');
        setSubject('');
        setMessage('');
        return;
      }

      if (response.status === 400 || response.status === 429) {
        setBriefStatus('error');
        setBriefNotice(data.error || 'Please check the form fields and try again.');
        return;
      }

      setFallbackSnapshot(snapshot);
      setBriefStatus('fallback');
      setBriefNotice(
        'Direct server email is not active yet—send your prepared brief in one click via Gmail, Mail App, WhatsApp, or Copy:'
      );
    } catch {
      setFallbackSnapshot(snapshot);
      setBriefStatus('fallback');
      setBriefNotice(
        'Could not reach the email server—send your prepared brief in one click via Gmail, Mail App, WhatsApp, or Copy:'
      );
    } finally {
      setSendingBrief(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-black text-white">
      {/* Persistent Full-Page 3D Space Canvas (Hero Black Hole -> Milky Way -> Second Spiral Galaxy) */}
      <div className="fixed inset-0 z-0">
        <CosmicUniverseCanvas
          planets={visiblePlanets}
          ownerName={bundle.settings.ownerName}
          activePlanetId={activePlanetId}
          controllerRef={sceneControllerRef}
          onSelectPlanet={handleSelectPlanet}
        />
      </div>

      <CosmicNavbar />

      {/* ============================================================
          SECTION 1: HERO COSMIC UNIVERSE (Unobstructed 3D + Live Planet Titles)
          ============================================================ */}
      <section
        id="universe"
        aria-label="Cosmic universe"
        className="pointer-events-none relative z-10 h-screen min-h-[680px] flex flex-col justify-between px-6 sm:px-10 pt-24 pb-8"
      >
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-[11px] font-mono uppercase tracking-[0.28em] text-zinc-300 mb-2">
            {bundle.settings.ownerName}
          </p>
          <p className="font-display italic text-lg sm:text-xl text-zinc-400">
            {bundle.settings.headline}
          </p>
        </div>

        {/* Center stays open for black hole, 5 monochrome planets & always-visible job titles */}
        <div />

        {/* Bottom Monochrome Architectural Bar */}
        <div className="max-w-7xl w-full mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-white/15 pt-5 text-[11px] font-mono uppercase tracking-[0.18em]">
          <div className="pointer-events-auto flex items-center gap-3 text-zinc-400 order-2 sm:order-1">
            <span>{bundle.settings.location}</span>
            <span aria-hidden="true">·</span>
            <span className="text-white">{bundle.settings.availability}</span>
          </div>

          <button
            type="button"
            onClick={() => scrollToSection('about')}
            className="pointer-events-auto order-1 sm:order-2 inline-flex items-center gap-2 text-white hover:text-zinc-300 transition-colors"
          >
            <span>Enter Monograph</span>
            <ArrowDown className="w-3.5 h-3.5" />
          </button>

          <div className="pointer-events-auto flex flex-wrap items-center justify-center sm:justify-end gap-x-5 gap-y-2 order-3">
            {bundle.socialLinks.slice(0, 6).map((link) => {
              const safeUrl = sanitizeHref(link.url, true);
              if (!safeUrl) return null;
              const isDirectProtocol = safeUrl.startsWith('mailto:') || safeUrl.startsWith('tel:');
              return (
                <a
                  key={link.id}
                  href={safeUrl}
                  target={isDirectProtocol ? undefined : '_blank'}
                  rel={isDirectProtocol ? undefined : 'noopener noreferrer'}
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
      </section>

      {/* ============================================================
          SCROLLING EDITORIAL FLOW OVER MILKY WAY & SECOND GALAXY
          ============================================================ */}
      <main className="relative z-10 bg-gradient-to-b from-black/15 via-black/58 to-black/74">
        {/* ============================================================
            SECTION 2: FIVE PLANETARY DISCIPLINES (Unboxed Hairline Index)
            ============================================================ */}
        <section
          aria-label="Creative disciplines"
          className="max-w-7xl mx-auto px-6 sm:px-10 pt-24 pb-20"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end mb-14">
            <div className="lg:col-span-7">
              <p className="text-[11px] font-mono uppercase tracking-[0.24em] text-zinc-400 mb-4">
                {visiblePlanets.length === 1
                  ? 'Orbiting Discipline'
                  : `${visiblePlanets.length} Orbiting Disciplines`}
              </p>
              <h2 className="font-display text-4xl sm:text-5xl lg:text-6xl font-normal text-white leading-[1.04]">
                {bundle.settings.headline}
              </h2>
            </div>
            <div className="lg:col-span-5 lg:text-right">
              <p className="text-sm text-zinc-400 leading-relaxed max-w-md lg:ml-auto">
                {bundle.settings.introText}
              </p>
            </div>
          </div>

          <div className="divide-y divide-white/15 border-y border-white/15">
            {visiblePlanets.map((planet, index) => {
              const fallbackPalette = ['#e8a468', '#7eb6eb', '#d47d64', '#82c7b8', '#a996e8'];
              const rawColor = (planet.color || '').toLowerCase();
              const isOldMonochrome = ['#ffffff', '#e4e4e7', '#d4d4d8', '#f4f4f5', '#a1a1aa', ''].includes(rawColor);
              const dotColor = isOldMonochrome
                ? fallbackPalette[index % fallbackPalette.length]
                : planet.color;

              return (
              <div
                key={planet.id}
                className="py-8 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start"
              >
                <div className="lg:col-span-5 flex items-baseline gap-4">
                  <span className="font-mono text-xs text-zinc-500 tabular-nums">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="flex items-center gap-3">
                    <h3 className="font-display text-2xl sm:text-3xl font-normal text-white">
                      {planet.jobTitle}
                    </h3>
                  </div>
                </div>

                <div className="lg:col-span-5 space-y-3">
                  <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
                    {planet.description}
                  </p>
                  {planet.highlights.length > 0 && (
                    <ul className="space-y-1.5 text-xs text-zinc-400">
                      {planet.highlights.map((h, hIdx) => (
                        <li key={hIdx} className="flex items-start gap-2.5">
                          <span className="text-zinc-500 mt-0.5">—</span>
                          <span>{h}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="lg:col-span-2 lg:text-right">
                  <button
                    type="button"
                    onClick={() => handleSelectPlanet(planet)}
                    className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-white hover:text-zinc-300 border-b border-white/40 hover:border-white pb-0.5 transition-colors"
                  >
                    <span>View Work</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              );
            })}
          </div>
        </section>

        {/* ============================================================
            SECTION 3: ABOUT & MONOGRAPH (Zero Cards, Monochrome Editorial)
            ============================================================ */}
        <section
          id="about"
          aria-label="About the director"
          className="scroll-mt-16 max-w-7xl mx-auto px-6 sm:px-10 py-24 border-t border-white/15"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
            {/* Left Column: Unboxed Monochrome Portrait + Metadata */}
            <div className="lg:col-span-5 space-y-6">
              <div className="relative aspect-[3/4] w-full overflow-hidden bg-black">
                <SafeImage
                  src={bundle.settings.profileImageUrl}
                  alt={bundle.settings.ownerName}
                  fallbackLabel={bundle.settings.ownerName}
                  className="w-full h-full object-cover object-center grayscale contrast-[1.08]"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black to-transparent" />
              </div>

              <div className="grid grid-cols-3 gap-4 border-t border-white/15 pt-4 text-xs">
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 mb-1">
                    Practice
                  </p>
                  <p className="text-white tabular-nums">
                    {bundle.settings.yearsExperience}+ Years
                  </p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 mb-1">
                    Base
                  </p>
                  <p className="text-white">{bundle.settings.location}</p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500 mb-1">
                    Status
                  </p>
                  <p className="text-zinc-200">{bundle.settings.availability}</p>
                </div>
              </div>

              {safeResumeHref && (
                <div className="border-t border-white/15 pt-4 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => void handleDownloadCv()}
                    disabled={downloadingCv}
                    className="inline-flex items-center gap-2.5 text-xs font-mono uppercase tracking-[0.2em] text-white hover:text-zinc-300 border-b border-white/50 hover:border-white pb-1 transition-colors disabled:opacity-60"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{downloadingCv ? 'Preparing CV...' : 'Download CV (PDF)'}</span>
                  </button>
                  {resolvedCvViewHref && (
                    <a
                      href={resolvedCvViewHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400 hover:text-white transition-colors"
                    >
                      <span>View</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                  )}
                </div>
              )}
            </div>

            {/* Right Column: Biography, Craft Matrix & Education */}
            <div className="lg:col-span-7 space-y-14">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.24em] text-zinc-400 mb-4">
                  {bundle.settings.headline || 'Profile'}
                </p>
                <h2 className="font-display text-4xl sm:text-5xl font-normal text-white leading-[1.06] mb-8">
                  {bundle.settings.ownerName}
                </h2>
                <div className="space-y-5 text-base sm:text-lg text-zinc-300 leading-relaxed whitespace-pre-line font-light">
                  {bundle.settings.bio}
                </div>
              </div>

              {bundle.skills.length > 0 && (
                <div className="border-t border-white/15 pt-10">
                  <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-zinc-500 mb-6">
                    Craft & Mediums
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-10 divide-y divide-white/15 sm:divide-y-0">
                    {bundle.skills.map((skill) => (
                      <div
                        key={skill.id}
                        className="py-3 border-b border-white/15 flex items-baseline justify-between gap-4"
                      >
                        <span className="font-display text-xl text-white">{skill.name}</span>
                        <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-500">
                          {skill.category}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(bundle.education.length > 0 || bundle.certifications.length > 0) && (
                <div className="border-t border-white/15 pt-10 grid grid-cols-1 sm:grid-cols-2 gap-10">
                  {bundle.education.length > 0 && (
                    <div>
                      <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-zinc-500 mb-5">
                        Academic Formation
                      </p>
                      <div className="space-y-5">
                        {bundle.education.map((edu) => (
                          <div key={edu.id} className="space-y-1">
                            <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
                              {edu.startDate} — {edu.graduationDate}
                            </p>
                            <p className="font-display text-xl text-white">
                              {edu.degree}, {edu.fieldOfStudy}
                            </p>
                            <p className="text-xs text-zinc-400">{edu.institution}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {bundle.certifications.length > 0 && (
                    <div>
                      <p className="text-[11px] font-mono uppercase tracking-[0.22em] text-zinc-500 mb-5">
                        Honors & Citations
                      </p>
                      <div className="space-y-5">
                        {bundle.certifications.map((cert) => (
                          <div key={cert.id} className="space-y-1">
                            <p className="font-mono text-[11px] text-zinc-500 tabular-nums">
                              {cert.issueDate}
                            </p>
                            <p className="font-display text-xl text-white">{cert.title}</p>
                            <p className="text-xs text-zinc-400">{cert.issuingOrganization}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ============================================================
            SECTION 4: EXPERIENCE LEDGER (Zero Cards, Hairline Rules)
            ============================================================ */}
        <section
          id="experience"
          aria-label="Experience"
          className="scroll-mt-16 max-w-7xl mx-auto px-6 sm:px-10 py-24 border-t border-white/15"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-14">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.24em] text-zinc-400 mb-3">
                Chronology
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-normal text-white">
                Appointments &amp; Practice
              </h2>
            </div>
            <p className="text-xs font-mono uppercase tracking-[0.18em] text-zinc-500">
              {bundle.settings.yearsExperience}+ Years of Practice
            </p>
          </div>

          <div className="divide-y divide-white/15 border-y border-white/15">
            {bundle.experience.map((exp) => {
              const linkedPlanet = planetById[exp.planetId];
              return (
                <div
                  key={exp.id}
                  className="py-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start"
                >
                  <div className="lg:col-span-3 space-y-1">
                    <p className="font-mono text-xs text-white tabular-nums">
                      {exp.startDate} — {exp.current ? 'Present' : exp.endDate || 'Present'}
                    </p>
                    <p className="text-xs text-zinc-500">{exp.location}</p>
                    {linkedPlanet && (
                      <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-zinc-500 pt-2">
                        {linkedPlanet.jobTitle}
                      </p>
                    )}
                  </div>

                  <div className="lg:col-span-4 space-y-1">
                    <h3 className="font-display text-2xl sm:text-3xl font-normal text-white">
                      {exp.jobTitle}
                    </h3>
                    <p className="text-sm text-zinc-300">
                      {exp.company}
                      {exp.employmentType ? ` · ${exp.employmentType}` : ''}
                    </p>
                  </div>

                  <div className="lg:col-span-5 space-y-3 text-sm text-zinc-300 leading-relaxed">
                    {exp.responsibilities.map((item, idx) => (
                      <p key={`r-${idx}`}>{item}</p>
                    ))}
                    {exp.achievements.length > 0 && (
                      <ul className="pt-2 space-y-1.5 text-xs text-zinc-400">
                        {exp.achievements.map((ach, idx) => (
                          <li key={`a-${idx}`} className="flex items-start gap-2.5">
                            <span className="text-zinc-500 mt-0.5">—</span>
                            <span>{ach}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* ============================================================
            SECTION 5: SELECTED WORK (Editorial Cinema Spreads, Zero Cards)
            ============================================================ */}
        <section
          id="projects"
          aria-label="Selected works"
          className="scroll-mt-16 max-w-7xl mx-auto px-6 sm:px-10 py-24 border-t border-white/15"
        >
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-8 mb-14">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.24em] text-zinc-400 mb-3">
                {activePlanet ? `Sector · ${activePlanet.jobTitle}` : 'Selected Archive'}
              </p>
              <h2 className="font-display text-4xl sm:text-5xl font-normal text-white">
                {activePlanet ? activePlanet.jobTitle : 'Selected Works'}
              </h2>
            </div>

            {/* Minimal Hairline Discipline Filter */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] font-mono uppercase tracking-[0.18em]">
              <button
                type="button"
                onClick={() => setActivePlanetId(null)}
                className={`pb-1 border-b transition-colors ${
                  activePlanetId === null
                    ? 'text-white border-white'
                    : 'text-zinc-500 border-transparent hover:text-zinc-200'
                }`}
              >
                All ({bundle.projects.length})
              </button>
              {visiblePlanets.map((planet) => (
                <button
                  key={planet.id}
                  type="button"
                  onClick={() => setActivePlanetId(planet.id)}
                  className={`pb-1 border-b transition-colors ${
                    activePlanetId === planet.id
                      ? 'text-white border-white'
                      : 'text-zinc-500 border-transparent hover:text-zinc-200'
                  }`}
                >
                  {planet.jobTitle}
                </button>
              ))}
            </div>
          </div>

          {filteredProjects.length === 0 ? (
            <div className="py-20 border-y border-white/15 text-center space-y-4">
              <p className="font-display text-2xl text-zinc-400">
                No works cataloged in this discipline yet.
              </p>
              <button
                type="button"
                onClick={() => setActivePlanetId(null)}
                className="text-xs font-mono uppercase tracking-[0.18em] text-white border-b border-white/50 pb-0.5"
              >
                Show All Works
              </button>
            </div>
          ) : (
            <div className="space-y-24">
              {filteredProjects.map((project, idx) => {
                const isReversed = idx % 2 === 1;
                const planet = planetById[project.planetId];
                const { dimensions: coverDims } = parseCoverImageSpec(project.coverImageUrl);
                const coverFrameStyle = getCoverFrameStyle(coverDims);
                const gallery = parseProjectGallery(project.galleryUrls);
                const galleryGridClass =
                  gallery.columns === 1
                    ? 'grid-cols-1 gap-6'
                    : 'grid-cols-1 md:grid-cols-2 gap-6';

                return (
                  <article
                    key={project.id}
                    className="border-t border-white/15 pt-14 space-y-8"
                  >
                    {gallery.urls.length > 0 ? (
                      <>
                        {/* Monograph Header + Selected Plates Grid (shown once) */}
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-end">
                          <div className="lg:col-span-7 space-y-4">
                            <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-500">
                              <span className="tabular-nums">{String(idx + 1).padStart(2, '0')}</span>
                              <span aria-hidden="true">·</span>
                              <span>{project.category || 'Commission'}</span>
                              {planet && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-zinc-200">{planet.jobTitle}</span>
                                </>
                              )}
                            </div>

                            <h3 className="font-display text-3xl sm:text-4xl lg:text-5xl font-normal text-white leading-[1.08]">
                              {project.title}
                            </h3>
                          </div>

                          <div className="lg:col-span-5 space-y-4">
                            <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
                              {project.shortDescription}
                            </p>

                            {project.technologies.length > 0 && (
                              <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-zinc-500">
                                {project.technologies.join('  /  ')}
                              </p>
                            )}

                            <div className="pt-1 flex flex-wrap items-center gap-6 text-xs font-mono uppercase tracking-[0.18em]">
                              <button
                                type="button"
                                onMouseEnter={() => {
                                  warmDriveVideoAssets(project.videoUrl);
                                  warmDriveImageAssets(gallery.urls);
                                }}
                                onClick={() => setSelectedProject(project)}
                                className="inline-flex items-center gap-2 text-white hover:text-zinc-300 border-b border-white/50 hover:border-white pb-0.5 transition-colors"
                              >
                                {project.videoUrl && <Play className="w-3 h-3" />}
                                <span>{project.videoUrl ? 'Watch Film & Monograph' : 'Read Monograph'}</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">
                            <span>
                              Selected Plates · {String(gallery.urls.length).padStart(2, '0')}
                            </span>
                            <span className="hidden md:inline">
                              {gallery.columns === 1 ? 'Single Column' : 'Two-Column Grid'}
                            </span>
                          </div>
                          <div className={`grid ${galleryGridClass}`}>
                            {gallery.urls.map((imgUrl, plateIdx) => (
                              <button
                                key={`${project.id}-plate-${plateIdx}`}
                                type="button"
                                onMouseEnter={() => warmDriveImageAssets(gallery.urls)}
                                onClick={() =>
                                  setLightboxPlate({
                                    urls: gallery.urls,
                                    index: plateIdx,
                                    title: project.title,
                                  })
                                }
                                className="group relative aspect-[16/10] w-full overflow-hidden bg-black border border-white/10 text-left focus:outline-none focus:border-white/50"
                              >
                                <SafeImage
                                  src={imgUrl}
                                  alt={`${project.title} — Plate ${plateIdx + 1}`}
                                  fallbackLabel={`Plate ${plateIdx + 1}`}
                                  priority={idx === 0 && plateIdx < 2}
                                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-700"
                                />
                                <span className="pointer-events-none absolute bottom-3 left-3 px-2 py-0.5 bg-black/75 border border-white/15 text-[10px] font-mono text-zinc-200 tabular-nums">
                                  {String(plateIdx + 1).padStart(2, '0')}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      </>
                    ) : (
                      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
                        {/* Widescreen Monochrome Editorial Plate (when project has no multi-image gallery) */}
                        <div
                          className={`lg:col-span-7 group relative overflow-hidden bg-black cursor-pointer mx-auto ${
                            isReversed ? 'lg:order-2' : ''
                          }`}
                          style={coverFrameStyle}
                          onMouseEnter={() => warmDriveVideoAssets(project.videoUrl)}
                          onFocus={() => warmDriveVideoAssets(project.videoUrl)}
                          onClick={() => setSelectedProject(project)}
                        >
                          <div className="w-full h-full overflow-hidden">
                            <SafeImage
                              src={project.coverImageUrl}
                              alt={project.title}
                              fallbackLabel={project.title}
                              priority={idx < 2}
                              imgStyle={{
                                objectFit: coverDims.fit,
                                objectPosition: `${coverDims.posX}% ${coverDims.posY}%`,
                              }}
                              className="w-full h-full grayscale contrast-[1.08] group-hover:scale-[1.025] transition-transform duration-700"
                            />
                          </div>
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent opacity-65 group-hover:opacity-40 transition-opacity" />
                          <span className="pointer-events-none absolute bottom-4 right-4 inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.2em] text-white opacity-0 group-hover:opacity-100 transition-opacity">
                            {project.videoUrl ? (
                              <>
                                <Play className="w-3 h-3" />
                                <span>View Film & Plates</span>
                              </>
                            ) : (
                              <>
                                <Expand className="w-3 h-3" />
                                <span>Inspect Plates</span>
                              </>
                            )}
                          </span>
                        </div>

                        {/* Monograph Details */}
                        <div
                          className={`lg:col-span-5 space-y-5 ${
                            isReversed ? 'lg:order-1' : ''
                          }`}
                        >
                          <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-500">
                            <span className="tabular-nums">{String(idx + 1).padStart(2, '0')}</span>
                            <span aria-hidden="true">·</span>
                            <span>{project.category || 'Commission'}</span>
                            {planet && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-zinc-200">{planet.jobTitle}</span>
                              </>
                            )}
                          </div>

                          <h3 className="font-display text-3xl sm:text-4xl lg:text-5xl font-normal text-white leading-[1.08]">
                            {project.title}
                          </h3>

                          <p className="text-sm sm:text-base text-zinc-300 leading-relaxed">
                            {project.shortDescription}
                          </p>

                          {project.technologies.length > 0 && (
                            <p className="text-[11px] font-mono uppercase tracking-[0.16em] text-zinc-500 pt-1">
                              {project.technologies.join('  /  ')}
                            </p>
                          )}

                          <div className="pt-3 flex flex-wrap items-center gap-6 text-xs font-mono uppercase tracking-[0.18em]">
                            <button
                              type="button"
                              onMouseEnter={() => warmDriveVideoAssets(project.videoUrl)}
                              onClick={() => setSelectedProject(project)}
                              className="text-white hover:text-zinc-300 border-b border-white/50 hover:border-white pb-0.5 transition-colors"
                            >
                              Read Monograph
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* ============================================================
            SECTION 6: CONTACT AT BOTTOM (Monumental Unboxed Closing)
            ============================================================ */}
        <section
          id="contact"
          aria-label="Contact and commissions"
          className="scroll-mt-16 max-w-7xl mx-auto px-6 sm:px-10 pt-28 pb-24 border-t border-white/15"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-14 items-start">
            <div className="lg:col-span-6 space-y-6">
              <p className="text-[11px] font-mono uppercase tracking-[0.24em] text-zinc-400">
                Direct Representation · {bundle.settings.availability}
              </p>
              <h2 className="font-display text-4xl sm:text-5xl lg:text-6xl font-normal text-white leading-[1.05]">
                Initiate a commission or collaboration.
              </h2>

              <div className="pt-4 space-y-6">
                <div>
                  <a
                    href={directContacts.emailHref}
                    className="block font-display italic text-3xl sm:text-4xl lg:text-5xl text-white hover:text-zinc-300 transition-colors break-all"
                  >
                    {directContacts.emailAddress}
                  </a>
                </div>

                {/* Direct Phone & WhatsApp Contact Lines */}
                <div className="border-t border-white/15 pt-5 grid grid-cols-1 sm:grid-cols-2 gap-6">
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">
                      Phone / Direct Line
                    </p>
                    <a
                      href={directContacts.phoneHref}
                      className="inline-flex items-center gap-2 font-mono text-sm sm:text-base text-white hover:text-zinc-300 transition-colors tabular-nums"
                    >
                      <Phone className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{directContacts.phoneDisplay}</span>
                    </a>
                    <div>
                      <button
                        type="button"
                        onClick={() => void handleCopyPhone()}
                        className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.18em] text-zinc-400 hover:text-white transition-colors"
                      >
                        {copiedPhone ? (
                          <>
                            <Check className="w-3 h-3 text-white" />
                            <span>Number Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy Number</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500">
                      WhatsApp Studio Desk
                    </p>
                    <a
                      href={directContacts.whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 font-mono text-sm sm:text-base text-white hover:text-zinc-300 border-b border-white/40 hover:border-white pb-0.5 transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-zinc-300" />
                      <span>Message on WhatsApp</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </a>
                    <p className="text-[10px] font-mono text-zinc-500 tabular-nums">
                      {directContacts.phoneDisplay}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 border-t border-white/15 pt-4">
                  <button
                    type="button"
                    onClick={() => void handleCopyEmail()}
                    className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-400 hover:text-white transition-colors"
                  >
                    {copiedEmail ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-white" />
                        <span>Address Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Email</span>
                      </>
                    )}
                  </button>

                  {safeResumeHref && (
                    <button
                      type="button"
                      onClick={() => void handleDownloadCv()}
                      disabled={downloadingCv}
                      className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-white hover:text-zinc-300 border-b border-white/40 hover:border-white pb-0.5 transition-colors disabled:opacity-60"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{downloadingCv ? 'Preparing CV...' : 'Download CV (PDF)'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Unboxed Hairline Inquiry Form */}
            <form onSubmit={(e) => void handleContactSubmit(e)} className="lg:col-span-6 space-y-7">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500 mb-2">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={senderName}
                    onChange={(e) => setSenderName(e.target.value)}
                    placeholder="Elena Vance"
                    className="w-full bg-transparent border-b border-white/20 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500 mb-2">
                    Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={senderEmail}
                    onChange={(e) => setSenderEmail(e.target.value)}
                    placeholder="elena@maison.com"
                    className="w-full bg-transparent border-b border-white/20 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500 mb-2">
                  Discipline / Project Scope
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Commercial Film · Visual Identity · Editorial Book"
                  className="w-full bg-transparent border-b border-white/20 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white transition-colors"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500 mb-2">
                  Brief *
                </label>
                <textarea
                  rows={3}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Outline timeline, creative direction, or deliverables..."
                  className="w-full bg-transparent border-b border-white/20 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white transition-colors resize-none"
                />
              </div>

              <div className="space-y-4 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <button
                    type="submit"
                    disabled={sendingBrief}
                    className="inline-flex items-center gap-3 text-xs font-mono uppercase tracking-[0.22em] text-white hover:text-zinc-300 border-b border-white/60 hover:border-white pb-1.5 transition-colors disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sendingBrief ? 'Transmitting...' : 'Transmit Brief'}</span>
                  </button>
                  {briefNotice && (
                    <p
                      className={`text-xs font-mono ${
                        briefStatus === 'error'
                          ? 'text-rose-300'
                          : briefStatus === 'sent'
                            ? 'text-emerald-300'
                            : 'text-zinc-300'
                      }`}
                    >
                      {briefNotice}
                    </p>
                  )}
                </div>

                {briefStatus === 'fallback' && fallbackSnapshot && (
                  <div className="border-t border-white/15 pt-4 flex flex-wrap items-center gap-x-6 gap-y-3 text-[11px] font-mono uppercase tracking-[0.18em]">
                    <a
                      href={fallbackSnapshot.gmailHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-white hover:text-zinc-300 border-b border-white/40 pb-0.5 transition-colors"
                    >
                      <span>Compose in Gmail</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                    <a
                      href={fallbackSnapshot.mailtoHref}
                      className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-white border-b border-white/25 pb-0.5 transition-colors"
                    >
                      <span>Open Mail App</span>
                    </a>
                    <a
                      href={fallbackSnapshot.whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-white hover:text-zinc-300 border-b border-white/40 pb-0.5 transition-colors"
                    >
                      <MessageCircle className="w-3 h-3" />
                      <span>Send via WhatsApp</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleCopyBrief()}
                      className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-white transition-colors"
                    >
                      {copiedBrief ? (
                        <>
                          <Check className="w-3 h-3 text-white" />
                          <span>Brief Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy Brief</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </form>
          </div>
        </section>

        <CosmicFooter />
      </main>

      {/* ============================================================
          MONOCHROME MONOGRAPH LIGHTBOX MODAL
          ============================================================ */}
      {selectedProject && (
        <div
          className="fixed inset-0 z-50 bg-black/96 overflow-y-auto px-6 sm:px-10 py-10"
          role="dialog"
          aria-modal="true"
          aria-label={selectedProject.title}
        >
          <div className="max-w-5xl mx-auto space-y-10">
            <div className="flex items-start justify-between gap-6 border-b border-white/15 pb-6">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-400 mb-2">
                  {selectedProject.category || 'Monograph'}
                </p>
                <h2 className="font-display text-3xl sm:text-5xl font-normal text-white">
                  {selectedProject.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProject(null)}
                aria-label="Close monograph"
                className="p-2 text-zinc-400 hover:text-white transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {selectedProject.videoUrl ? (
              <VideoEmbed
                url={selectedProject.videoUrl}
                title={selectedProject.title}
                className="w-full"
              />
            ) : parseProjectGallery(selectedProject.galleryUrls).urls.length === 0 ? (() => {
              const { dimensions: modalDims } = parseCoverImageSpec(selectedProject.coverImageUrl);
              return (
                <div
                  style={getCoverFrameStyle(modalDims)}
                  className="mx-auto overflow-hidden bg-black"
                >
                  <SafeImage
                    src={selectedProject.coverImageUrl}
                    alt={selectedProject.title}
                    fallbackLabel={selectedProject.title}
                    priority
                    imgStyle={{
                      objectFit: modalDims.fit,
                      objectPosition: `${modalDims.posX}% ${modalDims.posY}%`,
                    }}
                    className="w-full h-full grayscale contrast-[1.08]"
                  />
                </div>
              );
            })() : null}

            <div className="grid grid-cols-1 md:grid-cols-12 gap-8 border-t border-white/15 pt-8">
              <div className="md:col-span-8 text-base sm:text-lg text-zinc-300 leading-relaxed whitespace-pre-line font-light">
                {selectedProject.detailedDescription || selectedProject.shortDescription}
              </div>
              <div className="md:col-span-4 space-y-6">
                {selectedProject.technologies.length > 0 && (
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-[0.2em] text-zinc-500 mb-2">
                      Credits & Mediums
                    </p>
                    <p className="text-xs font-mono text-zinc-300 leading-relaxed">
                      {selectedProject.technologies.join(' · ')}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {(() => {
              const modalGallery = parseProjectGallery(selectedProject.galleryUrls);
              if (modalGallery.urls.length === 0) return null;
              return (
                <div className="border-t border-white/15 pt-8 space-y-5">
                  <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.2em] text-zinc-400">
                    <span>Project Plates ({modalGallery.urls.length})</span>
                    <span className="hidden md:inline text-zinc-500">
                      {modalGallery.columns === 1 ? 'Single Column' : 'Two Columns'}
                    </span>
                  </div>
                  <div
                    className={`grid ${
                      modalGallery.columns === 1
                        ? 'grid-cols-1 gap-6'
                        : 'grid-cols-1 md:grid-cols-2 gap-6'
                    }`}
                  >
                    {modalGallery.urls.map((imgUrl, plateIdx) => (
                      <button
                        key={`modal-plate-${plateIdx}`}
                        type="button"
                        onClick={() =>
                          setLightboxPlate({
                            urls: modalGallery.urls,
                            index: plateIdx,
                            title: selectedProject.title,
                          })
                        }
                        className="group relative aspect-[16/10] w-full overflow-hidden bg-black border border-white/15 text-left"
                      >
                        <SafeImage
                          src={imgUrl}
                          alt={`${selectedProject.title} — Plate ${plateIdx + 1}`}
                          fallbackLabel={`Plate ${plateIdx + 1}`}
                          priority={plateIdx < 2}
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
                        />
                        <span className="pointer-events-none absolute bottom-3 left-3 px-2 py-0.5 bg-black/80 border border-white/15 text-[10px] font-mono text-zinc-200 tabular-nums">
                          {String(plateIdx + 1).padStart(2, '0')}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* Full-Screen Single Plate Lightbox */}
      {lightboxPlate && (
        <div
          className="fixed inset-0 z-[70] bg-black/95 flex flex-col items-center justify-center p-4 sm:p-8"
          role="dialog"
          aria-modal="true"
          aria-label={`${lightboxPlate.title} — Plate ${lightboxPlate.index + 1}`}
        >
          <div className="w-full max-w-6xl flex items-center justify-between gap-4 pb-4">
            <p className="text-xs font-mono uppercase tracking-[0.2em] text-zinc-300 truncate">
              {lightboxPlate.title} · {String(lightboxPlate.index + 1).padStart(2, '0')} /{' '}
              {String(lightboxPlate.urls.length).padStart(2, '0')}
            </p>
            <button
              type="button"
              onClick={() => setLightboxPlate(null)}
              aria-label="Close plate view"
              className="p-2 text-zinc-400 hover:text-white transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          <div className="relative w-full max-w-6xl flex-1 flex items-center justify-center min-h-0">
            <SafeImage
              src={lightboxPlate.urls[lightboxPlate.index]}
              alt={`${lightboxPlate.title} — Plate ${lightboxPlate.index + 1}`}
              priority
              className="max-h-[82vh] max-w-full w-auto h-auto object-contain"
            />

            {lightboxPlate.urls.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxPlate((prev) =>
                      prev
                        ? {
                            ...prev,
                            index:
                              (prev.index - 1 + prev.urls.length) % prev.urls.length,
                          }
                        : null
                    )
                  }
                  aria-label="Previous plate"
                  className="absolute left-2 sm:left-4 p-3 rounded-full bg-black/75 border border-white/20 text-white hover:bg-black"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setLightboxPlate((prev) =>
                      prev
                        ? {
                            ...prev,
                            index: (prev.index + 1) % prev.urls.length,
                          }
                        : null
                    )
                  }
                  aria-label="Next plate"
                  className="absolute right-2 sm:right-4 p-3 rounded-full bg-black/75 border border-white/20 text-white hover:bg-black"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
