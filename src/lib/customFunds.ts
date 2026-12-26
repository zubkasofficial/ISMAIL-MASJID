import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from './supabase';
import { MASJID_ID } from './mockData';
import { FUNDS } from './constants';
import { CHANDA_FUND } from './chanda';

export interface CustomFund {
  name: string;
  restricted: boolean;
}

export interface FundEntry {
  name: string;
  restricted: boolean;
  /** Original constant name for built-in funds; null for custom funds. */
  base: string | null;
}

// Legacy browser-storage key from before funds moved to the database.
const LEGACY_KEY = 'custom-fund-types';

const isBuiltinName = (name: string) =>
  FUNDS.some((f) => f.toLowerCase() === name.trim().toLowerCase());

export function useFundList() {
  const [builtin, setBuiltin] = useState<CustomFund[]>([]);
  const [custom, setCustom] = useState<CustomFund[]>([]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    let active = true;

    async function load() {
      // One-time migration: move funds saved in this browser into the database.
      try {
        const raw = localStorage.getItem(LEGACY_KEY);
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            const rows = parsed
              .filter((f): f is CustomFund => !!f && typeof (f as CustomFund).name === 'string')
              .map((f) => ({ name: f.name.trim(), restricted: !!f.restricted }))
              .filter((f) => f.name)
              .map((f) => ({ ...f, masjid_id: MASJID_ID }));
            if (rows.length) await supabase!.from('fund_types').insert(rows);
          }
          localStorage.removeItem(LEGACY_KEY);
        }
      } catch {
        // migration is best-effort; duplicates are rejected by a unique index
      }

      const { data, error } = await supabase!
        .from('fund_types')
        .select('name, restricted')
        .eq('masjid_id', MASJID_ID)
        .order('created_at');
      if (!active) return;
      if (error || !data) {
        // Even if the database is unreachable, keep the built-in funds visible.
        setBuiltin(FUNDS.map((f) => ({ name: f, restricted: f === 'Zakat' })));
        return;
      }

      let rows = data.map((r) => ({ name: String(r.name), restricted: !!r.restricted }));

      // Heal: re-insert built-in funds that are missing so they stay editable.
      const have = new Set(rows.map((r) => r.name.trim().toLowerCase()));
      const missing = FUNDS
        .filter((f) => !have.has(f.toLowerCase()))
        .map((f) => ({ masjid_id: MASJID_ID, name: f, restricted: f === 'Zakat' }));
      if (missing.length) {
        const { data: healed } = await supabase!
          .from('fund_types')
          .insert(missing)
          .select('name, restricted');
        if (healed) {
          rows = [...rows, ...healed.map((r) => ({ name: String(r.name), restricted: !!r.restricted }))];
        }
      }
      if (!active) return;

      setBuiltin(rows.filter((r) => isBuiltinName(r.name)));
      setCustom(rows.filter((r) => !isBuiltinName(r.name)));
    }

    void load();

    // Live sync: reflect changes made from other admin devices immediately.
    const channel = supabase!
      .channel('fund-types')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'fund_types' },
        () => void load(),
      )
      .subscribe();

    return () => {
      active = false;
      void supabase!.removeChannel(channel);
    };
  }, []);

  const exists = useCallback(
    (name: string) =>
      [...builtin.map((f) => f.name), ...custom.map((f) => f.name)].some(
        (f) => f.toLowerCase() === name.toLowerCase(),
      ),
    [builtin, custom],
  );

  const add = useCallback(
    async (name: string, restricted: boolean): Promise<boolean> => {
      const trimmed = name.trim();
      if (!trimmed) return false;
      if (exists(trimmed)) return false;
      setCustom((prev) => [...prev, { name: trimmed, restricted }]);
      if (!isSupabaseConfigured || !supabase) return true;
      const { error } = await supabase
        .from('fund_types')
        .insert({ masjid_id: MASJID_ID, name: trimmed, restricted });
      if (error) {
        setCustom((prev) => prev.filter((f) => f.name !== trimmed));
        return false;
      }
      return true;
    },
    [exists],
  );

  const update = useCallback(
    async (originalName: string, name: string, restricted: boolean): Promise<boolean> => {
      const trimmed = name.trim();
      if (!trimmed) return false;
      if (trimmed.toLowerCase() !== originalName.toLowerCase() && exists(trimmed)) return false;
      const snapshot = { name: originalName, restricted };
      const apply = (list: CustomFund[]) =>
        list.map((f) => (f.name === originalName ? { name: trimmed, restricted } : f));
      setBuiltin((prev) => apply(prev));
      setCustom((prev) => apply(prev));
      if (!isSupabaseConfigured || !supabase) return true;
      const { data: updated, error } = await supabase
        .from('fund_types')
        .update({ name: trimmed, restricted })
        .eq('masjid_id', MASJID_ID)
        .eq('name', originalName)
        .select('name');
      if (error || !updated || updated.length === 0) {
        const revert = (list: CustomFund[]) =>
          list.map((f) => (f.name === trimmed ? snapshot : f));
        setBuiltin((prev) => revert(prev));
        setCustom((prev) => revert(prev));
        return false;
      }
      return true;
    },
    [exists],
  );

  const remove = useCallback(async (name: string): Promise<boolean> => {
    setCustom((prev) => prev.filter((f) => f.name !== name));
    if (!isSupabaseConfigured || !supabase) return true;
    const { error } = await supabase
      .from('fund_types')
      .delete()
      .eq('masjid_id', MASJID_ID)
      .eq('name', name);
    if (error) {
      setCustom((prev) => (prev.some((f) => f.name === name) ? prev : [...prev, { name, restricted: false }]));
      return false;
    }
    return true;
  }, []);

  const all: FundEntry[] = [
    ...builtin.map((f) => ({ name: f.name, restricted: f.restricted, base: f.name })),
    { name: CHANDA_FUND, restricted: false, base: null },
    ...custom.map((c) => ({ name: c.name, restricted: c.restricted, base: null })),
  ];

  const allNames = all.map((a) => a.name);
  const restrictedNames = all.filter((a) => a.restricted).map((a) => a.name);

  return { custom, all, allNames, restrictedNames, add, update, remove };
}
