import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Compass, Database, RefreshCw } from 'lucide-react';
import { useAdminTutorial } from '../../components/admin/AdminTutorialTour';
import { usePageMetadata } from '../../context/PortfolioContext';
import { seedDemoPortfolioToFirestore } from '../../services/firestoreService';
import { useAdminData } from './AdminDataContext';

export function AdminOverviewPage() {
  const { bundle, loading, refreshAdminData, showToast } = useAdminData();
  const { startTour } = useAdminTutorial();
  const [seeding, setSeeding] = useState(false);

  usePageMetadata('نظرة عامة — لوحة التحكم');

  const activePlanets = bundle.planets.filter((p) => p.visible).length;

  const stats = [
    { label: 'المسميات والكواكب', value: `${bundle.planets.length} (${activePlanets} نشط)`, to: '/admin/planets' },
    { label: 'المشاريع', value: String(bundle.projects.length), to: '/admin/projects' },
    { label: 'الخبرات العملية', value: String(bundle.experience.length), to: '/admin/experience' },
    { label: 'المهارات', value: String(bundle.skills.length), to: '/admin/skills' },
    { label: 'الشهادات', value: String(bundle.certifications.length), to: '/admin/certifications' },
    {
      label: 'حالة الموقع',
      value: bundle.isDemoFallback ? 'بيانات تجريبية' : 'متصل بقاعدة البيانات',
      to: '/admin/settings',
    },
  ];

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      await seedDemoPortfolioToFirestore();
      await refreshAdminData();
      showToast('تم حفظ البيانات التجريبية (5 كواكب، مشاريع، خبرات، وإعدادات) بنجاح.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'فشل تحميل البيانات التجريبية.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">نظرة عامة</h1>
          <p className="text-sm text-zinc-400 mt-1">
            إدارة كافة أقسام الموقع التفاعلي والكواكب المدارية من مكان واحد.
          </p>
        </div>

        <div data-tour-id="tour-overview-actions" className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => startTour(0)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-amber-400/35 bg-amber-400/10 text-xs font-medium text-amber-200 hover:bg-amber-400/20 whitespace-nowrap shrink-0"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>بدء الجولة التفاعلية</span>
          </button>
          <button
            type="button"
            onClick={() => void refreshAdminData()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-zinc-800 bg-[#0d0f17] text-xs font-medium text-zinc-200 hover:border-zinc-600 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث البيانات</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSeedDemo()}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Database className="w-3.5 h-3.5" />
            <span>{seeding ? 'جارٍ الحفظ...' : 'تحميل البيانات التجريبية'}</span>
          </button>
        </div>
      </div>

      {/* Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {stats.map((stat) => (
          <Link
            key={stat.label}
            to={stat.to}
            className="rounded-2xl border border-zinc-800 bg-[#0d0f17] p-5 hover:border-zinc-600 transition-colors"
          >
            <p className="text-xs text-zinc-500 mb-2">{stat.label}</p>
            <p className="text-2xl font-semibold text-white tabular-nums">
              {stat.value}
            </p>
          </Link>
        ))}
      </div>

      {/* Quick Start Note */}
      <div className="rounded-2xl border border-zinc-800 bg-[#0d0f17] p-6 space-y-3">
        <h2 className="text-base font-semibold text-white">
          كيف تعمل التعديلات والمزامنة المباشرة
        </h2>
        <p className="text-sm text-zinc-400 leading-relaxed">
          {bundle.isDemoFallback
            ? 'لا توجد سجلات منشورة في قاعدة البيانات حالياً، لذا يعرض الموقع العام البيانات الافتراضية. اضغط "تحميل البيانات التجريبية" أعلاه لنسخها وتعديلها بحرية، أو أضف سجلاتك مباشرة من كل قسم.'
            : 'موقعك العام يقرأ السجلات الحية مباشرة من Cloud Firestore. أي مسمى وظيفي تضيفه في قسم "المسميات والمدارات" يُنشئ كوكباً مدارياً خاصاً به تلقائياً.'}
        </p>
      </div>
    </div>
  );
}
