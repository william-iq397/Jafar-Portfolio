import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { EMPTY_PORTFOLIO_BUNDLE } from '../data/demoData';
import { fetchPublicPortfolioBundle } from '../services/firestoreService';
import type { PortfolioBundle } from '../types/portfolio';

const PORTFOLIO_CACHE_KEY = 'eh_portfolio_bundle_v1';

function readCachedBundle(): PortfolioBundle | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PORTFOLIO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PortfolioBundle;
    if (!parsed || !parsed.settings || !Array.isArray(parsed.projects)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCachedBundle(data: PortfolioBundle): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PORTFOLIO_CACHE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

interface PortfolioContextValue {
  bundle: PortfolioBundle;
  loading: boolean;
  refreshPortfolio: () => Promise<void>;
}

const PortfolioContext = createContext<PortfolioContextValue | undefined>(undefined);

export function PortfolioProvider({ children }: { children: React.ReactNode }) {
  const [initialCache] = useState<PortfolioBundle | null>(() => readCachedBundle());
  const [bundle, setBundle] = useState<PortfolioBundle>(initialCache ?? EMPTY_PORTFOLIO_BUNDLE);
  const [loading, setLoading] = useState(!initialCache);

  const runRefresh = useCallback(async (background = false) => {
    if (!background) {
      setLoading(true);
    }
    try {
      const data = await fetchPublicPortfolioBundle();
      setBundle(data);
      writeCachedBundle(data);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshPortfolio = useCallback(() => runRefresh(false), [runRefresh]);

  useEffect(() => {
    void runRefresh(Boolean(initialCache));
  }, [runRefresh, initialCache]);

  const contextValue = useMemo<PortfolioContextValue>(
    () => ({
      bundle,
      loading,
      refreshPortfolio,
    }),
    [bundle, loading, refreshPortfolio]
  );

  return (
    <PortfolioContext.Provider value={contextValue}>
      {children}
    </PortfolioContext.Provider>
  );
}

export function usePortfolio(): PortfolioContextValue {
  const ctx = useContext(PortfolioContext);
  if (!ctx) {
    throw new Error('usePortfolio must be used inside PortfolioProvider');
  }
  return ctx;
}

export function usePageMetadata(title: string, description?: string) {
  useEffect(() => {
    document.title = title;
    if (description) {
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc) {
        metaDesc.setAttribute('content', description);
      }
      const ogTitle = document.querySelector('meta[property="og:title"]');
      if (ogTitle) {
        ogTitle.setAttribute('content', title);
      }
      const ogDesc = document.querySelector('meta[property="og:description"]');
      if (ogDesc) {
        ogDesc.setAttribute('content', description);
      }
    }
  }, [title, description]);
}
