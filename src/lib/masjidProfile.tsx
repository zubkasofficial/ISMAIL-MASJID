import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getMasjid, updateMasjidProfile } from './dataService';
import type { Masjid } from './types';

const STORAGE_KEY = 'masjid_profile_v1';

interface MasjidProfileValue {
  profile: Masjid | null;
  loading: boolean;
  saveProfile: (p: Pick<Masjid, 'name' | 'address' | 'phone' | 'currency' | 'receipt_prefix'>) => Promise<void>;
}

const MasjidProfileContext = createContext<MasjidProfileValue | null>(null);

function readStored(): Masjid | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Masjid) : null;
  } catch {
    return null;
  }
}

export function MasjidProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Masjid | null>(readStored);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    document.title = profile ? `${profile.name} — Masjid Management` : 'Masjid Management';
  }, [profile?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    getMasjid()
      .then((m) => {
        if (!alive) return;
        // localStorage wins when it already holds an edited profile; otherwise adopt the source.
        const stored = readStored();
        const merged = stored ?? m;
        setProfile(merged);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      })
      .catch(() => {
        if (alive) setLoading(false);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const saveProfile = async (p: MasjidProfileValue['saveProfile'] extends (a: infer A) => unknown ? A : never) => {
    await updateMasjidProfile(p);
    setProfile((prev) => {
      const next = { ...(prev as Masjid), ...p };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const value = useMemo(
    () => ({ profile, loading, saveProfile }),
    [profile, loading],
  );

  return <MasjidProfileContext.Provider value={value}>{children}</MasjidProfileContext.Provider>;
}

export function useMasjidProfile(): MasjidProfileValue {
  const ctx = useContext(MasjidProfileContext);
  if (!ctx) throw new Error('useMasjidProfile must be used within MasjidProfileProvider');
  return ctx;
}
