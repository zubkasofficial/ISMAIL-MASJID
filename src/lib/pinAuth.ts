import { supabase, isSupabaseConfigured } from './supabase';
import { MASJID_ID } from './mockData';

const PIN_KEY = 'masjid_login_pin_hash';

// localStorage mirror of the DB hash, used for a fast synchronous check.
// The database is the source of truth; the cache is refreshed from it.
function cachedHash(): string | null {
  return window.localStorage.getItem(PIN_KEY);
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function hashPin(pin: string): Promise<string> {
  const salted = `masjid-pin:${pin}`;
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salted));
    return toHex(buf);
  } catch {
    let h = 5381;
    for (let i = 0; i < salted.length; i++) h = ((h << 5) + h + salted.charCodeAt(i)) | 0;
    return `fnv:${(h >>> 0).toString(16)}`;
  }
}

/** True when a PIN is configured in the database (or a cached copy exists). */
export async function hasPin(): Promise<boolean> {
  if (!isSupabaseConfigured) return !!cachedHash();
  const { data, error } = await supabase
    .from('masajid')
    .select('login_pin_hash')
    .eq('id', MASJID_ID)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const dbHash = (data as { login_pin_hash: string | null } | null)?.login_pin_hash ?? null;
  if (dbHash) {
    if (cachedHash() !== dbHash) window.localStorage.setItem(PIN_KEY, dbHash);
    return true;
  }
  window.localStorage.removeItem(PIN_KEY);
  return false;
}

/** Synchronous check used for instant UI hints; may lag one load behind. */
export function hasPinCached(): boolean {
  return !!cachedHash();
}

/** Save the PIN: writes the salted hash to Supabase, then mirrors it locally. */
export async function savePin(pin: string): Promise<void> {
  const hash = await hashPin(pin);
  if (isSupabaseConfigured) {
    const { error } = await supabase
      .from('masajid')
      .update({ login_pin_hash: hash })
      .eq('id', MASJID_ID);
    if (error) throw new Error(error.message);
  }
  window.localStorage.setItem(PIN_KEY, hash);
}

export async function removePin(): Promise<void> {
  if (isSupabaseConfigured) {
    const { error } = await supabase
      .from('masajid')
      .update({ login_pin_hash: null })
      .eq('id', MASJID_ID);
    if (error) throw new Error(error.message);
  }
  window.localStorage.removeItem(PIN_KEY);
}

export async function verifyPin(pin: string): Promise<boolean> {
  let stored: string | null = null;
  if (isSupabaseConfigured) {
    const { data, error } = await supabase
      .from('masajid')
      .select('login_pin_hash')
      .eq('id', MASJID_ID)
      .maybeSingle();
    if (error) throw new Error(error.message);
    stored = (data as { login_pin_hash: string | null } | null)?.login_pin_hash ?? null;
  } else {
    stored = cachedHash();
  }
  if (!stored) return false;
  // Keep the cache in sync with the authoritative DB value.
  if (isSupabaseConfigured && cachedHash() !== stored) {
    window.localStorage.setItem(PIN_KEY, stored);
  }
  return stored === (await hashPin(pin));
}
