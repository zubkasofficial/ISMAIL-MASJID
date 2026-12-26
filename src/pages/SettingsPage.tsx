import { useEffect, useMemo, useState } from 'react';
import {
  Building2, Save,
  TriangleAlert as AlertTriangle, Loader as Loader2,
  ShieldCheck, Eye, EyeOff, UsersRound,
} from 'lucide-react';
import { PageHeader } from '../components/ui';
import { useToast } from '../components/Toast';
import { getMasjid, updateMasjidProfile } from '../lib/dataService';
import { useMasjidProfile } from '../lib/masjidProfile';
import { hasPin, hasPinCached, savePin, removePin } from '../lib/pinAuth';
import UsersPermissions from '../components/UsersPermissions';
import type { Masjid } from '../lib/types';

export default function SettingsPage() {
  const toast = useToast();
  const { profile, saveProfile } = useMasjidProfile();
  const [tab, setTab] = useState<'general' | 'users'>('general');
  const [masjid, setMasjid] = useState<Masjid | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [currency, setCurrency] = useState('INR');
  const [prefix, setPrefix] = useState('');

  const [pinEnabled, setPinEnabled] = useState(hasPinCached);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showNewPin, setShowNewPin] = useState(false);

  useEffect(() => {
    hasPin()
      .then(setPinEnabled)
      .catch(() => {
        // keep cached value when the check fails
      });
  }, []);

  useEffect(() => {
    if (profile) {
      setMasjid(profile);
      setName(profile.name);
      setAddress(profile.address ?? '');
      setPhone(profile.phone ?? '');
      setCurrency(profile.currency);
      setPrefix(profile.receipt_prefix);
      return;
    }
    getMasjid()
      .then((m) => {
        setMasjid(m);
        setName(m.name);
        setAddress(m.address ?? '');
        setPhone(m.phone ?? '');
        setCurrency(m.currency);
        setPrefix(m.receipt_prefix);
      })
      .catch((e) => setError(e.message));
  }, [profile]);

  if (error) {
    return (
      <div className="card p-8 text-center">
        <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-amber-500" />
        <p className="font-semibold text-slate-700">Could not load settings</p>
        <p className="mt-1 text-sm text-slate-500">{error}</p>
      </div>
    );
  }
  if (!masjid) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-brand-700" />
      </div>
    );
  }

  if (tab === 'users') {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Settings"
          subtitle="Create staff accounts, set their 6-digit PINs, and control module access."
        />
        <div className="flex gap-1.5">
          {([
            { key: 'general', label: 'Masjid Profile & Security' },
            { key: 'users', label: 'Users & Permissions' },
          ] as const).map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
                tab === key ? 'bg-brand-700 text-white shadow-sm' : 'border border-ivory-200 text-slate-600 hover:bg-ivory-100'
              }`}
            >
              {key === 'users' && <UsersRound className="h-4 w-4" />}
              {key === 'general' && <Building2 className="h-4 w-4" />}
              {label}
            </button>
          ))}
        </div>
        <UsersPermissions />
      </div>
    );
  }

  const dirty =
    name !== masjid.name || address !== (masjid.address ?? '') || phone !== (masjid.phone ?? '') ||
    currency !== masjid.currency || prefix !== masjid.receipt_prefix;

  async function save() {
    if (!name.trim()) return toast('error', 'Masjid name is required.');
    if (!prefix.trim()) return toast('error', 'Receipt prefix is required.');
    setSaving(true);
    try {
      const payload = {
        name: name.trim(), address: address.trim() || null, phone: phone.trim() || null,
        currency, receipt_prefix: prefix.trim().toUpperCase(),
      };
      await saveProfile(payload);
      setMasjid((prev) => (prev ? { ...prev, ...payload } : prev));
      toast('success', 'Masjid profile updated.');
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSavePin() {
    if (newPin.length !== 6 || confirmPin.length !== 6) return toast('error', 'Both PIN fields must be exactly 6 digits.');
    if (newPin !== confirmPin) return toast('error', 'PINs do not match. Please re-enter them.');
    setSaving(true);
    try {
      await savePin(newPin);
      setPinEnabled(true);
      setNewPin('');
      setConfirmPin('');
      toast('success', '6-digit login PIN saved. You can now sign in with it on the Login page.');
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not save the PIN.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRemovePin() {
    setSaving(true);
    try {
      await removePin();
      setPinEnabled(false);
      setNewPin('');
      setConfirmPin('');
      toast('success', 'Login PIN removed. PIN sign-in is now disabled.');
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not remove the PIN.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Masjid profile used on receipts and displays, plus login PIN security."
      />

      <div className="flex gap-1.5">
        {([
          { key: 'general', label: 'Masjid Profile & Security' },
          { key: 'users', label: 'Users & Permissions' },
        ] as const).map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
              tab === key ? 'bg-brand-700 text-white shadow-sm' : 'border border-ivory-200 text-slate-600 hover:bg-ivory-100'
            }`}
          >
            {key === 'users' && <UsersRound className="h-4 w-4" />}
            {key === 'general' && <Building2 className="h-4 w-4" />}
            {label}
          </button>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-5">
        <div className="card xl:col-span-2">
          <div className="flex items-center gap-2 border-b border-ivory-200 px-5 py-4">
            <Building2 className="h-5 w-5 text-brand-700" />
            <h3 className="font-semibold text-slate-800">Masjid Profile</h3>
          </div>
          <div className="space-y-4 p-5">
            <div>
              <label className="label">Masjid Name *</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="label">Address</label>
              <textarea
                className="input min-h-20"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Street, area, city, PIN"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Phone</label>
                <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 ..." />
              </div>
              <div>
                <label className="label">Currency</label>
                <select className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  <option value="INR">INR (₹)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label">Receipt Prefix *</label>
              <input
                className="input font-mono uppercase"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
                placeholder="e.g. MZN"
                maxLength={5}
              />
              <p className="mt-1 text-xs text-slate-400">
                New donation receipts are numbered {prefix.toUpperCase() || 'MZ'}-0001, {prefix.toUpperCase() || 'MZ'}-0002, ...
              </p>
            </div>
            <div className="flex justify-end border-t border-ivory-200 pt-4">
              <button className="btn-primary" onClick={save} disabled={saving || !dirty}>
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : dirty ? 'Save Profile' : 'Saved'}
              </button>
            </div>
          </div>
        </div>

        <div className="card xl:col-span-2">
          <div className="flex items-center justify-between border-b border-ivory-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-brand-700" />
              <h3 className="font-semibold text-slate-800">Login PIN Security</h3>
            </div>
            {pinEnabled ? (
              <span className="badge bg-emerald2-50 font-semibold text-emerald2-700 ring-1 ring-emerald2-100">PIN Enabled</span>
            ) : (
              <span className="badge bg-slate-100 text-slate-500 ring-1 ring-slate-200">PIN Not Set</span>
            )}
          </div>
          <div className="space-y-4 p-5">
            <div className="flex items-center justify-between rounded-xl bg-ivory-50 px-4 py-3 ring-1 ring-ivory-200">
              <div>
                <p className="text-sm font-semibold text-slate-700">Enable 6-Digit PIN Login</p>
                <p className="mt-0.5 text-xs text-slate-400">Allows quick sign-in with a 6-digit PIN.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={pinEnabled}
                aria-label="Enable 6-digit PIN login"
                onClick={() => {
                  if (pinEnabled) {
                    handleRemovePin();
                  } else {
                    toast('error', 'Enter and save a 6-digit PIN below to enable PIN login.');
                  }
                }}
                className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                  pinEnabled ? 'bg-brand-700' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    pinEnabled ? 'translate-x-5' : ''
                  }`}
                />
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label className="label" htmlFor="new-pin">New 6-Digit PIN</label>
                  <button
                    type="button"
                    onClick={() => setShowNewPin((s) => !s)}
                    className="text-slate-400 hover:text-brand-700"
                    aria-label={showNewPin ? 'Hide PIN' : 'Show PIN'}
                  >
                    {showNewPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <input
                  id="new-pin"
                  type={showNewPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="new-password"
                  className="input text-center font-mono text-lg tracking-[0.4em]"
                  placeholder="&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;"
                  maxLength={6}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              </div>
              <div>
                <label className="label" htmlFor="confirm-pin">Confirm 6-Digit PIN</label>
                <input
                  id="confirm-pin"
                  type={showNewPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="new-password"
                  className="input text-center font-mono text-lg tracking-[0.4em]"
                  placeholder="&#8226;&#8226;&#8226;&#8226;&#8226;&#8226;"
                  maxLength={6}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-ivory-200 pt-4">
              {pinEnabled && (
                <button className="btn-secondary text-red-600 hover:bg-red-50" onClick={handleRemovePin}>
                  Remove PIN
                </button>
              )}
              <button
                className="btn-primary"
                onClick={handleSavePin}
                disabled={newPin.length !== 6 || confirmPin.length !== 6}
              >
                <Save className="h-4 w-4" />
                Save PIN
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
