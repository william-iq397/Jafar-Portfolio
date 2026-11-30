import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { DEFAULT_DEMO_BUNDLE } from '../data/demoData';
import { fetchPublicPortfolioBundle } from '../services/firestoreService';
import type { PortfolioBundle } from '../types/portfolio';

interface PortfolioContextValue {
  bundle: PortfolioBundle;
  loading: boolean;
  refreshPortfolio: () => Promise<void>;
}

const PortfolioContext = createContext<PortfolioContextValue | undefined>(undefined);

export function PortfolioProvider({ children }: { children: React.ReactNode }) {
  const [bundle, setBundle] = useState<PortfolioBundle>(DEFAULT_DEMO_BUNDLE);
  const [loading, setLoading] = useState(true);

  const refreshPortfolio = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchPublicPortfolioBundle();
      setBundle(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPortfolio();
  }, [refreshPortfolio]);

  return (
    <PortfolioContext.Provider
      value={{
        bundle,
        loading,
        refreshPortfolio,
      }}
    >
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
