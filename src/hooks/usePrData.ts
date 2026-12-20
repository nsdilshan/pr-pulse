import { useCallback, useEffect, useState } from 'react';
import { defaultSettings, emptySnapshot, tauriApi } from '@/services/tauriApi';
import type { AppSettings, PrSnapshot } from '@/types/pr';

export function usePrData() {
  const [snapshot, setSnapshot] = useState<PrSnapshot>(emptySnapshot);
  const [settings, setSettings] = useState<AppSettings>(defaultSettings);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isPinned, setIsPinnedState] = useState(false);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    async function init() {
      const [snap, cfg, pinned] = await Promise.all([
        tauriApi.getSnapshot(),
        tauriApi.getSettings(),
        tauriApi.getPinned(),
      ]);
      setSnapshot(snap);
      setSettings(cfg);
      setIsPinnedState(pinned);
      setIsLoaded(true);
      unlisten = await tauriApi.onSnapshotUpdated((next) => {
        setSnapshot(next);
        setIsRefreshing(false);
      });
    }

    void init();
    return () => {
      unlisten?.();
    };
  }, []);

  // Apply theme class to document root
  useEffect(() => {
    const root = document.documentElement;
    const apply = (mode: 'dark' | 'light') => {
      root.classList.toggle('dark', mode === 'dark');
      root.classList.toggle('light', mode === 'light');
    };

    if (settings.theme === 'system') {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      apply(mq.matches ? 'dark' : 'light');
      const onChange = (e: MediaQueryListEvent) => apply(e.matches ? 'dark' : 'light');
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }

    apply(settings.theme);
  }, [settings.theme]);

  const refresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const next = await tauriApi.refreshNow();
      setSnapshot(next);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  const togglePin = useCallback(async () => {
    const next = await tauriApi.setPinned(!isPinned);
    setIsPinnedState(next);
  }, [isPinned]);

  const updateSettings = useCallback(async (next: AppSettings) => {
    const saved = await tauriApi.saveSettings(next);
    setSettings(saved);
  }, []);

  return {
    snapshot,
    settings,
    isRefreshing,
    isPinned,
    isLoaded,
    refresh,
    togglePin,
    updateSettings,
  };
}
