import { useCallback, useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from './supabase';
import { MASJID_ID } from './mockData';
import type { PrayerTime } from './types';

export interface BulkPrayerTimes {
  adhan: string;
  iqamah: string;
}

// One generated day: midday slot is Dhuhr except on Friday (Jumu'ah).
export interface BulkDay {
  date: string; // YYYY-MM-DD
  fajr: BulkPrayerTimes;
  dhuhr: BulkPrayerTimes;
  jumah: BulkPrayerTimes;
  asr: BulkPrayerTimes;
  maghrib: BulkPrayerTimes;
  isha: BulkPrayerTimes;
  sunrise: string;
}

// Row shape of the `prayer_schedule_days` table.
interface ScheduleRow {
  date: string;
  fajr_adhan: string;
  fajr_iqamah: string;
  dhuhr_adhan: string;
  dhuhr_iqamah: string;
  jumah_adhan: string;
  jumah_iqamah: string;
  asr_adhan: string;
  asr_iqamah: string;
  maghrib_adhan: string;
  maghrib_iqamah: string;
  isha_adhan: string;
  isha_iqamah: string;
  sunrise: string;
}

const toRow = (d: BulkDay): ScheduleRow => ({
  date: d.date,
  fajr_adhan: d.fajr.adhan,
  fajr_iqamah: d.fajr.iqamah,
  dhuhr_adhan: d.dhuhr.adhan,
  dhuhr_iqamah: d.dhuhr.iqamah,
  jumah_adhan: d.jumah.adhan,
  jumah_iqamah: d.jumah.iqamah,
  asr_adhan: d.asr.adhan,
  asr_iqamah: d.asr.iqamah,
  maghrib_adhan: d.maghrib.adhan,
  maghrib_iqamah: d.maghrib.iqamah,
  isha_adhan: d.isha.adhan,
  isha_iqamah: d.isha.iqamah,
  sunrise: d.sunrise,
});

const fromRow = (r: ScheduleRow): BulkDay => ({
  date: r.date,
  fajr: { adhan: r.fajr_adhan, iqamah: r.fajr_iqamah },
  dhuhr: { adhan: r.dhuhr_adhan, iqamah: r.dhuhr_iqamah },
  jumah: { adhan: r.jumah_adhan, iqamah: r.jumah_iqamah },
  asr: { adhan: r.asr_adhan, iqamah: r.asr_iqamah },
  maghrib: { adhan: r.maghrib_adhan, iqamah: r.maghrib_iqamah },
  isha: { adhan: r.isha_adhan, iqamah: r.isha_iqamah },
  sunrise: r.sunrise,
});

const daySort = (a: BulkDay, b: BulkDay) => a.date.localeCompare(b.date);

/** Load the saved schedule for this masjid from the database. Throws on failure. */
export async function fetchBulkSchedule(): Promise<BulkDay[]> {
  if (!isSupabaseConfigured) return [];
  const { data, error } = await supabase
    .from('prayer_schedule_days')
    .select('*')
    .eq('masjid_id', MASJID_ID)
    .order('date', { ascending: true });
  if (error) throw new Error(error.message);
  return ((data ?? []) as ScheduleRow[]).map(fromRow).sort(daySort);
}

/** Save the schedule to the database (upsert on date, per masjid). Throws on failure. */
export async function saveBulkSchedule(days: BulkDay[]): Promise<number> {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
  const rows = days.map(toRow);
  const { error } = await supabase
    .from('prayer_schedule_days')
    .upsert(rows, { onConflict: 'masjid_id,date' });
  if (error) throw new Error(error.message);
  return rows.length;
}

/** Remove all saved days for this masjid. Throws on failure. */
export async function clearBulkSchedule(): Promise<void> {
  if (!isSupabaseConfigured) throw new Error('Supabase is not configured.');
  const { error } = await supabase
    .from('prayer_schedule_days')
    .delete()
    .eq('masjid_id', MASJID_ID);
  if (error) throw new Error(error.message);
}

/**
 * Shared loader: fetches the schedule once and keeps it in memory so the
 * manager, Home Page and TV Display all see the same saved data.
 */
let cache: BulkDay[] | null = null;
const listeners = new Set<(days: BulkDay[]) => void>();

// Legacy browser-storage key from before the schedule moved to the database.
const LEGACY_KEY = 'prayer-30-day-schedule';

function notify(next: BulkDay[]) {
  cache = next;
  listeners.forEach((l) => l(next));
}

// One-time migration: move a schedule saved in this browser into the database.
async function migrateLegacy(): Promise<void> {
  try {
    const raw = localStorage.getItem(LEGACY_KEY);
    if (!raw) return;
    localStorage.removeItem(LEGACY_KEY);
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length) {
      await saveBulkSchedule(parsed as BulkDay[]);
    }
  } catch {
    // best-effort; the old copy stays harmless if upload fails
  }
}

export function useBulkSchedule() {
  const [days, setDays] = useState<BulkDay[]>(cache ?? []);
  const [loading, setLoading] = useState(cache === null);

  useEffect(() => {
    const listener = (next: BulkDay[]) => setDays(next);
    listeners.add(listener);
    if (cache === null) {
      migrateLegacy()
        .then(fetchBulkSchedule)
        .then((next) => notify(next))
        .catch(() => notify([]))
        .finally(() => setLoading(false));
    }
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const save = useCallback((next: BulkDay[]) => {
    notify(next);
    return saveBulkSchedule(next);
  }, []);

  const clear = useCallback(() => {
    notify([]);
    return clearBulkSchedule();
  }, []);

  return { days, loading, save, clear };
}

// Build the complete prayer-time display list from a single saved day.
// Used when the base `prayer_times` table is empty — the saved schedule
// provides every timing shown on the Home Page and TV Display.
export function buildDayPrayerTimes(day: BulkDay): PrayerTime[] {
  const isFriday = new Date(day.date + 'T00:00:00').getDay() === 5;
  type DayEntry = [string, PrayerTime['kind'], string, string | null, number];
  const midday: DayEntry = isFriday
    ? ["Jumu'ah", 'jumah', day.jumah.adhan, day.jumah.iqamah || null, 3]
    : ['Dhuhr', 'waqt', day.dhuhr.adhan, day.dhuhr.iqamah || null, 3];
  const list: DayEntry[] = [
    ['Fajr', 'waqt', day.fajr.adhan, day.fajr.iqamah || null, 1],
    ['Sunrise', 'sunrise', day.sunrise, null, 2],
    midday,
    ['Asr', 'waqt', day.asr.adhan, day.asr.iqamah || null, 4],
    ['Maghrib', 'waqt', day.maghrib.adhan, day.maghrib.iqamah || null, 5],
    ['Isha', 'waqt', day.isha.adhan, day.isha.iqamah || null, 6],
  ];
  return list.map(([prayer, kind, adhan, iqamah, sort]) => ({
    id: `schedule-${day.date}-${prayer.replace(/[^a-z]/gi, '-').toLowerCase()}`,
    prayer,
    kind: (['waqt', 'sunrise', 'jumah'] as const).includes(kind as PrayerTime['kind'])
      ? (kind as PrayerTime['kind'])
      : 'waqt',
    adhan,
    iqamah,
    sort,
  }));
}

// Overlay saved database rows onto generated defaults: saved timings win
// for any date they cover.
export function mergeSavedDays(base: BulkDay[], saved: BulkDay[]): BulkDay[] {
  if (!saved.length) return base;
  const savedByDate = new Map(saved.map((d) => [d.date, d]));
  return base.map((d) => savedByDate.get(d.date) ?? d);
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function generateBulkRows(
  startDate: string,
  numDays: number,
  waqts: PrayerTime[],
  jumah: PrayerTime | undefined,
  sunrise: PrayerTime | undefined,
): BulkDay[] {
  const waqt = (name: string): BulkPrayerTimes => {
    const p = waqts.find((w) => w.prayer === name);
    return { adhan: p?.adhan ?? '', iqamah: p?.iqamah ?? '' };
  };

  const start = new Date(startDate + 'T00:00:00');
  const rows: BulkDay[] = [];
  for (let i = 0; i < numDays; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    rows.push({
      date: toISODate(d),
      fajr: waqt('Fajr'),
      dhuhr: waqt('Dhuhr'),
      jumah: { adhan: jumah?.adhan ?? '', iqamah: jumah?.iqamah ?? '' },
      asr: waqt('Asr'),
      maghrib: waqt('Maghrib'),
      isha: waqt('Isha'),
      sunrise: sunrise?.adhan ?? '',
    });
  }
  return rows;
}

// Overlay today's generated schedule onto the base prayer-time list.
// On Friday, Dhuhr is replaced by Jumu'ah (Adhan & Khutbah/Jamath).
export function applyBulkDay(times: PrayerTime[], now: Date, days: BulkDay[]): PrayerTime[] {
  const day = days.find((d) => d.date === toISODate(now));
  if (!day) return times;
  const isFriday = now.getDay() === 5;

  return times.map((p) => {
    if (p.kind === 'sunrise') return { ...p, adhan: day.sunrise || p.adhan };
    if (p.prayer === 'Fajr') return { ...p, adhan: day.fajr.adhan || p.adhan, iqamah: day.fajr.iqamah || null };
    if (p.prayer === 'Dhuhr') {
      if (isFriday) {
        return {
          ...p,
          prayer: "Jumu'ah",
          adhan: day.jumah.adhan || p.adhan,
          iqamah: day.jumah.iqamah || null,
        };
      }
      return { ...p, adhan: day.dhuhr.adhan || p.adhan, iqamah: day.dhuhr.iqamah || null };
    }
    if (p.prayer === 'Asr') return { ...p, adhan: day.asr.adhan || p.adhan, iqamah: day.asr.iqamah || null };
    if (p.prayer === 'Maghrib') return { ...p, adhan: day.maghrib.adhan || p.adhan, iqamah: day.maghrib.iqamah || null };
    if (p.prayer === 'Isha') return { ...p, adhan: day.isha.adhan || p.adhan, iqamah: day.isha.iqamah || null };
    return p;
  });
}
