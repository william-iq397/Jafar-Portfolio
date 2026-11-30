import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Database, RefreshCw } from 'lucide-react';
import { usePageMetadata } from '../../context/PortfolioContext';
import { seedDemoPortfolioToFirestore } from '../../services/firestoreService';
import { useAdminData } from './AdminDataContext';

export function AdminOverviewPage() {
  const { bundle, loading, refreshAdminData, showToast } = useAdminData();
  const [seeding, setSeeding] = useState(false);

  usePageMetadata('Admin Overview — Portfolio Console');

  const activePlanets = bundle.planets.filter((p) => p.visible).length;

  const stats = [
    { label: 'Titles & Planets', value: `${bundle.planets.length} (${activePlanets} active)`, to: '/admin/planets' },
    { label: 'Projects', value: String(bundle.projects.length), to: '/admin/projects' },
    { label: 'Experience', value: String(bundle.experience.length), to: '/admin/experience' },
    { label: 'Skills', value: String(bundle.skills.length), to: '/admin/skills' },
    { label: 'Certifications', value: String(bundle.certifications.length), to: '/admin/certifications' },
    {
      label: 'Portfolio Status',
      value: bundle.isDemoFallback ? 'Demo Fallback' : 'Live Firestore',
      to: '/admin/settings',
    },
  ];

  const handleSeedDemo = async () => {
    setSeeding(true);
    try {
      await seedDemoPortfolioToFirestore();
      await refreshAdminData();
      showToast('Demo universe (5 planets, projects, experience, and settings) saved to Firestore.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to seed Firestore.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-white">Overview</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Manage all Firestore portfolio collections and orbital universe settings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void refreshAdminData()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-zinc-800 bg-[#0d0f17] text-xs font-medium text-zinc-200 hover:border-zinc-600 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSeedDemo()}
            disabled={seeding}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-100 text-zinc-950 text-xs font-medium hover:bg-white disabled:opacity-50"
          >
            <Database className="w-3.5 h-3.5" />
            <span>{seeding ? 'Seeding Firestore...' : 'Seed Demo Universe'}</span>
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
            <p className="text-xs font-mono text-zinc-500 mb-2">{stat.label}</p>
            <p className="font-display text-2xl font-semibold text-white tabular-nums">
              {stat.value}
            </p>
          </Link>
        ))}
      </div>

      {/* Quick Start Note */}
      <div className="rounded-2xl border border-zinc-800 bg-[#0d0f17] p-6 space-y-3">
        <h2 className="font-display text-base font-semibold text-white">
          Firestore Persistence & Spark Plan Efficiency
        </h2>
        <p className="text-sm text-zinc-400 leading-relaxed">
          {bundle.isDemoFallback
            ? 'Your Firestore database currently has no published documents, so the public site displays starter content. Click "Seed Demo Universe" above to populate Firestore with editable records, or create records directly in each section.'
            : 'Your public portfolio is actively reading live records from Cloud Firestore. Every title you add in Titles & Planets automatically generates its own orbiting planet.'}
        </p>
      </div>
    </div>
  );
}
