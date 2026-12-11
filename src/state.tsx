import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { liveQuery } from 'dexie';
import type { User } from '@supabase/supabase-js';
import { db, readRecords, saveRecord, saveBatch, seedLocal, recoverJournal, type Conflict } from './data/db';
import { cloud, cloudTransport } from './data/cloud';
import { useAuth } from './data/auth';
import { syncOnce } from './data/sync';
import { type FlowRecord } from './domain/model';
import { today } from './domain/dates';

export interface Settings {
  theme: 'light' | 'dark' | 'system';
  accent: 'sage' | 'lavender' | 'clay';
  gentle: boolean;
  notifications: boolean;
  health: boolean;
  wellbeing: boolean;
  healthReminder: string;
}
const defaults: Settings = {
  theme: 'system',
  accent: 'sage',
  gentle: false,
  notifications: false,
  health: false,
  wellbeing: false,
  healthReminder: '',
};
function readSettings(): Settings {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem('flow-settings') || '{}') };
  } catch {
    return defaults;
  }
}
const Context = createContext<{
  records: FlowRecord[];
  scope: string;
  user: User | null;
  ready: boolean;
  date: string;
  settings: Settings;
  setSettings: (s: Partial<Settings>) => void;
  save: (record: FlowRecord) => Promise<void>;
  saveMany: (records: FlowRecord[]) => Promise<void>;
  remove: (record: FlowRecord) => Promise<void>;
  toast: (message: string) => void;
  sync: () => Promise<void>;
  syncStatus: string;
  pending: number;
  conflicts: Conflict[];
  online: boolean;
}>(null!);
export function Provider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [records, setRecords] = useState<FlowRecord[]>([]),
    [ready, setReady] = useState(false);
  const [settings, updateSettings] = useState(readSettings),
    [message, setMessage] = useState('');
  const [online, setOnline] = useState(navigator.onLine),
    [date, setDate] = useState(today());
  const [pending, setPending] = useState(0),
    [conflicts, setConflicts] = useState<Conflict[]>([]),
    [syncStatus, setSyncStatus] = useState('Sur cet appareil');
  const scope = user ? `user:${user.id}` : 'local';
  const toast = useCallback((text: string) => setMessage(text), []);
  useEffect(() => {
    if (message) {
      const t = setTimeout(() => setMessage(''), 5500);
      return () => clearTimeout(t);
    }
  }, [message]);
  useEffect(() => {
    setReady(false);
    setRecords([]);
    let cancelled = false;
    let sub: { unsubscribe: () => void } | undefined;
    void (async () => {
      try {
        await recoverJournal(scope);
        await seedLocal();
        if (cancelled) return;
        sub = liveQuery(async () => ({
          rows: await readRecords(scope),
          queue: await db.outbox.where('scope').equals(scope).count(),
          issues: await db.conflicts.where('scope').equals(scope).toArray(),
        })).subscribe({
          next: (r) => {
            setRecords(r.rows);
            setPending(r.queue);
            setConflicts(r.issues);
            setReady(true);
          },
          error: () => toast('Impossible de lire les données locales.'),
        });
      } catch {
        toast('Le stockage local est indisponible. Vérifiez l’espace libre et le mode privé.');
      }
    })();
    return () => {
      cancelled = true;
      sub?.unsubscribe();
    };
  }, [scope, toast]);
  const sync = useCallback(async () => {
    if (!ready) return;
    if (!user || !cloud) {
      setSyncStatus('Sur cet appareil');
      return;
    }
    if (!navigator.onLine) {
      setSyncStatus('Hors ligne · modifications conservées');
      return;
    }
    const run = async () => {
      setSyncStatus('Synchronisation…');
      try {
        await syncOnce(scope, cloudTransport());
        setSyncStatus('À jour');
      } catch {
        setSyncStatus('Connexion interrompue · nouvelle tentative automatique');
      }
    };
    if (navigator.locks)
      await navigator.locks.request('flow-sync-' + scope, { ifAvailable: true }, async (lock) => {
        if (lock) await run();
      });
    else await run();
  }, [user, scope, ready]);
  useEffect(() => {
    void sync();
    const timer = setInterval(() => void sync(), 30000);
    const resume = () => {
      setOnline(navigator.onLine);
      void sync();
      setDate(today());
    };
    window.addEventListener('online', resume);
    window.addEventListener('offline', resume);
    const onVisibility = () => {
      if (!document.hidden) resume();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', resume);
      window.removeEventListener('offline', resume);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [sync]);
  useEffect(() => {
    if (!user || !cloud) return;
    const client = cloud;
    const channel = client
      .channel(`flow-sync-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'flow_sync_events',
          filter: `user_id=eq.${user.id}`,
        },
        () => void sync(),
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  }, [user, sync]);
  useEffect(() => {
    const timer = setTimeout(() => {
      if (pending) void sync();
    }, 1500);
    return () => clearTimeout(timer);
  }, [pending, records, sync]);
  useEffect(() => {
    const timer = setInterval(() => setDate(today()), 30000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    localStorage.setItem('flow-settings', JSON.stringify(settings));
    const media = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      document.documentElement.dataset.theme =
        settings.theme === 'system' ? (media.matches ? 'dark' : 'light') : settings.theme;
      document.documentElement.dataset.accent = settings.accent;
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [settings]);
  const save = useCallback(
    async (r: FlowRecord) => {
      setRecords((old) =>
        old.some((x) => x.id === r.id) ? old.map((x) => (x.id === r.id ? r : x)) : [...old, r],
      );
      try {
        await saveRecord(scope, r);
      } catch (error) {
        setRecords(await readRecords(scope));
        toast(error instanceof Error ? error.message : 'Enregistrement impossible.');
        throw error;
      }
    },
    [scope, toast],
  );
  const saveMany = useCallback(
    async (rows: FlowRecord[]) => {
      setRecords((old) => [...old.filter((r) => !rows.some((x) => x.id === r.id)), ...rows]);
      try {
        await saveBatch(scope, rows);
      } catch (error) {
        setRecords(await readRecords(scope));
        toast(error instanceof Error ? error.message : 'Enregistrement impossible.');
        throw error;
      }
    },
    [scope, toast],
  );
  return (
    <Context.Provider
      value={{
        records,
        scope,
        user,
        ready,
        date,
        settings,
        setSettings: (s) => updateSettings((old) => ({ ...old, ...s })),
        save,
        saveMany,
        remove: (r) => save({ ...r, deleted: true }),
        toast,
        sync,
        syncStatus,
        pending,
        conflicts,
        online,
      }}
    >
      {children}
      {message && (
        <div className="toast" role="status">
          {message}
          <button aria-label="Fermer le message" onClick={() => setMessage('')}>
            ×
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
export const useFlow = () => useContext(Context);
