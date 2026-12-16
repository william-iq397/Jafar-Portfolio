import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Lightbulb,
  Sparkles,
  X,
} from 'lucide-react';

export interface TourStep {
  id: string;
  route: string;
  targetId: string;
  sectionLabel: string;
  title: string;
  description: string;
  tip: string;
  requiresSidebarOnMobile?: boolean;
}

const TOUR_STORAGE_KEY = 'cosmic_admin_tour_done_v1';

const TOUR_STEPS: TourStep[] = [
  {
    id: 'sidebar',
    route: '/admin',
    targetId: 'tour-sidebar-nav',
    sectionLabel: 'القائمة الجانبية',
    title: 'التنقل بين أقسام لوحة التحكم',
    description:
      'من هنا يمكنك الانتقال بسهولة إلى كل قسم في موقعك. كل تبويب يتحكم بجزء محدد يظهر للزوار في الموقع التفاعلي.',
    tip: 'أي تعديل تحفظه في أي قسم ينعكس فوراً في قاعدة البيانات ويظهر مباشرة في الموقع الرئيسي.',
    requiresSidebarOnMobile: true,
  },
  {
    id: 'overview',
    route: '/admin',
    targetId: 'tour-overview-actions',
    sectionLabel: 'نظرة عامة',
    title: 'مراقبة المحتوى وتحديث البيانات',
    description:
      'تعرض هذه الصفحة ملخصاً فورياً لعدد الكواكب، المشاريع، الخبرات، والمهارات المنشورة، بالإضافة إلى حالة الاتصال المباشر بقاعدة البيانات.',
    tip: 'اضغط "تحديث البيانات" لجلب أحدث حالة، أو استخدم "تحميل البيانات التجريبية" إذا أردت استعادة أمثلة البداية.',
  },
  {
    id: 'settings',
    route: '/admin/settings',
    targetId: 'tour-settings-form',
    sectionLabel: 'الإعدادات العامة',
    title: 'تعديل الاسم، النبذة الشخصية، والسيرة الذاتية',
    description:
      'من هنا تعدّل اسمك الكامل، الأحرف الأولى للشعار، العنوان المهني أسفل الاسم في الصفحة الرئيسية، والنبذة التفصيلية في قسم التعريف.',
    tip: 'يمكنك رفع صورتك الشخصية وملف السيرة الذاتية CV (PDF) مباشرة ليُحفظا في مجلد الموقع العام ويظهر زر التحميل للزوار، ثم الضغط على "حفظ الإعدادات العامة".',
  },
  {
    id: 'planets',
    route: '/admin/planets',
    targetId: 'tour-planets-add',
    sectionLabel: 'المسميات والمدارات',
    title: 'إضافة وتعديل المسميات الوظيفية والكواكب',
    description:
      'كل مسمى وظيفي تضيفه هنا يتحول تلقائياً إلى كوكب ثلاثي الأبعاد يدور حول الثقب الأسود في الواجهة الرئيسية.',
    tip: 'اضغط "إضافة مسمى / كوكب" لإنشاء تخصص جديد، أو أيقونة التعديل لتغيير لون الكوكب، خامة السطح، الحلقات، حجم الكوكب، وسرعة مداره.',
  },
  {
    id: 'projects',
    route: '/admin/projects',
    targetId: 'tour-projects-add',
    sectionLabel: 'المشاريع',
    title: 'إدارة الأعمال والمشاريع وربطها بالكواكب',
    description:
      'أضف أعمالك برفع صورة الغلاف والتحكم بأبعادها، مع إضافة معارض صور متعددة من Google Drive أو جهازك بترتيب مخصص وتوزيع عمود أو عمودين، أو ربط الفيديوهات.',
    tip: 'فعّل خيار "منشور" ليظهر المشروع للزوار، ويمكنك ضغط "إضافة مشروع مثال بالصور" لمعاينة شكل الشبكة فوراً.',
  },
  {
    id: 'experience',
    route: '/admin/experience',
    targetId: 'tour-experience-section',
    sectionLabel: 'الخبرات العملية',
    title: 'توثيق المسار المهني والشركات',
    description:
      'أضف الوظائف السابقة والحالية مع اسم الشركة، نوع الدوام، الموقع، التواريخ، وقائمة المسؤوليات والإنجازات.',
    tip: 'فعّل خيار "أعمل هنا حالياً" ليظهر التاريخ تلقائياً كـ (حتى الآن) ورتّب الخبرات عبر حقل الترتيب.',
  },
  {
    id: 'skills',
    route: '/admin/skills',
    targetId: 'tour-skills-section',
    sectionLabel: 'المهارات',
    title: 'عرض المهارات ومستوى الإتقان',
    description:
      'أضف مهاراتك التقنية والإبداعية، صنّفها ضمن فئات واضحة، وحدد نسبة الإتقان عبر شريط التمرير مع ربط كل مهارة بالتخصص المناسب.',
    tip: 'التصنيف المتسق للمهارات يجعل عرضها منظماً وسهل التصفح في صفحة التفاصيل.',
  },
  {
    id: 'education',
    route: '/admin/education',
    targetId: 'tour-education-section',
    sectionLabel: 'التعليم',
    title: 'المؤهلات الأكاديمية والجامعات',
    description:
      'أضف درجاتك العلمية، المؤسسات التعليمية، التخصصات، وسنوات الدراسة والتخرج لتظهر في الملف الأكاديمي للموقع.',
    tip: 'يمكنك إضافة وصف مختصر للأبحاث أو الجوائز الأكاديمية داخل كل سجل تعليمي.',
  },
  {
    id: 'certifications',
    route: '/admin/certifications',
    targetId: 'tour-certifications-section',
    sectionLabel: 'الشهادات',
    title: 'الشهادات والاعتمادات المهنية',
    description:
      'اعرض شهاداتك المعتمدة مع الجهة المانحة، تاريخ الإصدار، رابط التحقق الرسمي، وصورة الشهادة.',
    tip: 'استخدم زر "رفع صورة" لإرفاق نسخة من الشهادة وحفظها في مجلد الموقع.',
  },
  {
    id: 'social',
    route: '/admin/social-links',
    sectionLabel: 'روابط التواصل',
    targetId: 'tour-social-section',
    title: 'إدارة حسابات التواصل والبريد الإلكتروني',
    description:
      'حدّث روابط حساباتك مثل LinkedIn وInstagram وVimeo أو البريد الإلكتروني لتظهر في أسفل الصفحة الرئيسية وتذييل الموقع.',
    tip: 'تأكد من استخدام رابط يبدأ بـ https:// أو mailto: للبريد الإلكتروني.',
  },
  {
    id: 'preview',
    route: '/admin',
    targetId: 'tour-live-preview',
    sectionLabel: 'المعاينة المباشرة',
    title: 'معاينة تعديلاتك في الكون التفاعلي',
    description:
      'في أي وقت بعد حفظ تغييراتك، يمكنك الضغط هنا للانتقال مباشرة إلى الموقع الرئيسي ومشاهدة التحديثات على الطبيعة.',
    tip: 'يمكنك إعادة تشغيل هذا الدليل التفاعلي في أي وقت عبر زر "الدليل التفاعلي" في الشريط العلوي.',
  },
];

interface AdminTutorialContextValue {
  isOpen: boolean;
  currentStepIndex: number;
  totalSteps: number;
  startTour: (stepIndex?: number) => void;
  closeTour: (markCompleted?: boolean) => void;
}

const AdminTutorialContext = createContext<AdminTutorialContextValue | undefined>(undefined);

interface HighlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function AdminTutorialProvider({
  children,
  onSetMobileSidebar,
}: {
  children: React.ReactNode;
  onSetMobileSidebar?: (open: boolean) => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [isOpen, setIsOpen] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<HighlightRect | null>(null);
  const [viewport, setViewport] = useState({ width: 1280, height: 800 });

  const currentStep = TOUR_STEPS[currentStepIndex];

  // Auto-launch once on first visit to /admin
  useEffect(() => {
    try {
      const done = window.localStorage.getItem(TOUR_STORAGE_KEY);
      if (!done) {
        const timer = window.setTimeout(() => {
          setCurrentStepIndex(0);
          setIsOpen(true);
        }, 550);
        return () => window.clearTimeout(timer);
      }
    } catch {
      // Ignore storage access errors in private contexts
    }
    return undefined;
  }, []);

  const markCompleted = useCallback(() => {
    try {
      window.localStorage.setItem(TOUR_STORAGE_KEY, '1');
    } catch {
      // Ignore
    }
  }, []);

  const closeTour = useCallback(
    (persist = true) => {
      if (persist) {
        markCompleted();
      }
      onSetMobileSidebar?.(false);
      setIsOpen(false);
      setTargetRect(null);
    },
    [markCompleted, onSetMobileSidebar]
  );

  const startTour = useCallback(
    (stepIndex = 0) => {
      const clamped = Math.max(0, Math.min(TOUR_STEPS.length - 1, stepIndex));
      setCurrentStepIndex(clamped);
      setIsOpen(true);
      const targetRoute = TOUR_STEPS[clamped].route;
      if (location.pathname !== targetRoute) {
        navigate(targetRoute);
      }
    },
    [location.pathname, navigate]
  );

  // Navigate automatically when the step changes
  useEffect(() => {
    if (!isOpen || !currentStep) return;

    if (window.innerWidth < 1024) {
      onSetMobileSidebar?.(Boolean(currentStep.requiresSidebarOnMobile));
    } else {
      onSetMobileSidebar?.(false);
    }

    if (location.pathname !== currentStep.route) {
      navigate(currentStep.route);
    }
  }, [isOpen, currentStep, location.pathname, navigate, onSetMobileSidebar]);

  // Measure target element cleanly, retrying briefly for React.lazy route transitions
  useLayoutEffect(() => {
    if (!isOpen || !currentStep) {
      setTargetRect(null);
      return undefined;
    }

    let cancelled = false;
    let retryTimer: number | null = null;
    let rafId = 0;
    let attempts = 0;

    const findVisibleTarget = (): HTMLElement | null => {
      const candidates = Array.from(
        document.querySelectorAll<HTMLElement>(`[data-tour-id="${currentStep.targetId}"]`)
      );
      for (const el of candidates) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          return el;
        }
      }
      return null;
    };

    const measure = (scrollIfNeeded: boolean) => {
      if (cancelled) return;
      setViewport({ width: window.innerWidth, height: window.innerHeight });

      const el = findVisibleTarget();
      if (!el) {
        attempts += 1;
        if (attempts < 35) {
          retryTimer = window.setTimeout(() => measure(true), 60);
        } else {
          setTargetRect(null);
        }
        return;
      }

      if (scrollIfNeeded) {
        const pre = el.getBoundingClientRect();
        const outOfView = pre.top < 72 || pre.bottom > window.innerHeight - 160;
        if (outOfView) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }
      }

      rafId = window.requestAnimationFrame(() => {
        if (cancelled) return;
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const pad = 8;
          setTargetRect({
            top: Math.max(4, rect.top - pad),
            left: Math.max(4, rect.left - pad),
            width: Math.min(window.innerWidth - 8, rect.width + pad * 2),
            height: Math.min(window.innerHeight - 8, rect.height + pad * 2),
          });
        }
      });
    };

    measure(true);

    const handleReposition = () => measure(false);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      cancelled = true;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, currentStep, location.pathname]);

  // Keyboard navigation (Escape / Arrow keys)
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeTour(true);
      } else if (e.key === 'ArrowLeft') {
        // In RTL, left arrow advances forward
        if (currentStepIndex < TOUR_STEPS.length - 1) {
          setCurrentStepIndex((i) => i + 1);
        } else {
          closeTour(true);
        }
      } else if (e.key === 'ArrowRight') {
        if (currentStepIndex > 0) {
          setCurrentStepIndex((i) => i - 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, currentStepIndex, closeTour]);

  const cardStyle = useMemo<React.CSSProperties>(() => {
    const cardWidth = Math.min(400, viewport.width - 24);
    const estCardHeight = 290;
    const margin = 14;

    if (!targetRect || viewport.width < 640) {
      // On narrow mobile screens or when centered, dock safely near the bottom
      return {
        width: `${cardWidth}px`,
        left: `${Math.max(12, Math.round((viewport.width - cardWidth) / 2))}px`,
        bottom: '16px',
      };
    }

    const spaceBelow = viewport.height - (targetRect.top + targetRect.height);
    const spaceAbove = targetRect.top;

    let top: number;
    if (spaceBelow >= estCardHeight + margin) {
      top = targetRect.top + targetRect.height + margin;
    } else if (spaceAbove >= estCardHeight + margin) {
      top = Math.max(12, targetRect.top - estCardHeight - margin);
    } else {
      top = Math.max(12, Math.min(viewport.height - estCardHeight - 12, targetRect.top + 16));
    }

    // Prefer aligning near target's right edge in RTL, clamped inside viewport
    const preferredLeft = targetRect.left + targetRect.width - cardWidth;
    const left = Math.max(12, Math.min(viewport.width - cardWidth - 12, preferredLeft));

    return {
      width: `${cardWidth}px`,
      top: `${Math.round(top)}px`,
      left: `${Math.round(left)}px`,
    };
  }, [targetRect, viewport]);

  const goNext = () => {
    if (currentStepIndex < TOUR_STEPS.length - 1) {
      setCurrentStepIndex((i) => i + 1);
    } else {
      closeTour(true);
    }
  };

  const goPrev = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex((i) => i - 1);
    }
  };

  return (
    <AdminTutorialContext.Provider
      value={{
        isOpen,
        currentStepIndex,
        totalSteps: TOUR_STEPS.length,
        startTour,
        closeTour,
      }}
    >
      {children}

      {isOpen && currentStep && (
        <div
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="الدليل التفاعلي للوحة التحكم"
          className="fixed inset-0 z-[70] pointer-events-none"
        >
          {/* Backdrop click layer (click outside card skips/closes? Keep intentional skip button to prevent accidental dismissal) */}
          {!targetRect && <div className="fixed inset-0 bg-black/75 pointer-events-auto" />}

          {/* Live Spotlight Cutout */}
          {targetRect && (
            <div
              aria-hidden="true"
              className="fixed rounded-2xl border-2 border-amber-400 transition-all duration-300 ease-out pointer-events-none"
              style={{
                top: `${targetRect.top}px`,
                left: `${targetRect.left}px`,
                width: `${targetRect.width}px`,
                height: `${targetRect.height}px`,
                boxShadow: '0 0 0 9999px rgba(4, 5, 10, 0.78)',
              }}
            />
          )}

          {/* Floating Interactive Tutorial Card */}
          <div
            style={cardStyle}
            className="fixed z-[75] pointer-events-auto rounded-2xl border border-zinc-700 bg-[#0d0f17] p-5 shadow-2xl transition-all duration-300"
          >
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-7 h-7 rounded-lg border border-amber-400/30 bg-amber-400/10 flex items-center justify-center shrink-0">
                  <Compass className="w-3.5 h-3.5 text-amber-300" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-amber-300 truncate">
                    {currentStep.sectionLabel} · الخطوة {currentStepIndex + 1} من {TOUR_STEPS.length}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => closeTour(true)}
                aria-label="إغلاق الدليل التفاعلي"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <h3 className="text-base font-semibold text-white mb-2 leading-snug">
              {currentStep.title}
            </h3>
            <p className="text-xs text-zinc-300 leading-relaxed mb-3">{currentStep.description}</p>

            <div className="rounded-xl border border-zinc-800 bg-[#07080c] p-3 mb-4 flex items-start gap-2.5">
              <Lightbulb className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <p className="text-[11px] text-zinc-400 leading-relaxed">{currentStep.tip}</p>
            </div>

            {/* Interactive Step Dots */}
            <div className="flex items-center justify-center gap-1.5 mb-4">
              {TOUR_STEPS.map((step, idx) => (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setCurrentStepIndex(idx)}
                  aria-label={`الانتقال إلى ${step.sectionLabel}`}
                  title={step.sectionLabel}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === currentStepIndex
                      ? 'w-5 bg-amber-300'
                      : 'w-1.5 bg-zinc-700 hover:bg-zinc-500'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-800">
              <button
                type="button"
                onClick={() => closeTour(true)}
                className="text-xs text-zinc-400 hover:text-white px-2 py-1.5 whitespace-nowrap shrink-0"
              >
                تخطي الجولة
              </button>

              <div className="flex items-center gap-2">
                {currentStepIndex > 0 && (
                  <button
                    type="button"
                    onClick={goPrev}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-zinc-700 text-xs font-medium text-zinc-200 hover:text-white hover:border-zinc-500 whitespace-nowrap shrink-0"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                    <span>السابق</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={goNext}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-semibold hover:bg-white whitespace-nowrap shrink-0"
                >
                  {currentStepIndex === TOUR_STEPS.length - 1 ? (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>إنهاء الجولة</span>
                    </>
                  ) : (
                    <>
                      <span>التالي</span>
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminTutorialContext.Provider>
  );
}

export function useAdminTutorial(): AdminTutorialContextValue {
  const ctx = useContext(AdminTutorialContext);
  if (!ctx) {
    throw new Error('useAdminTutorial must be used inside AdminTutorialProvider');
  }
  return ctx;
}
