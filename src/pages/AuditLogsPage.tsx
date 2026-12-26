import { useEffect, useMemo, useState } from 'react';
import { History, Search } from 'lucide-react';
import { PageHeader } from '../components/ui';
import { getAuditLogs } from '../lib/dataService';
import { formatDateTime } from '../lib/format';
import type { AuditLog } from '../lib/types';

const ACTION_STYLES: Record<AuditLog['action'], string> = {
  CREATE: 'bg-emerald2-50 text-emerald2-700 ring-1 ring-emerald2-100',
  UPDATE: 'bg-blue-50 text-blue-700 ring-1 ring-blue-200',
  DELETE: 'bg-red-50 text-red-700 ring-1 ring-red-200',
};

export default function AuditLogsPage() {
  const [logs, setLogs] = useState<AuditLog[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<'All' | AuditLog['action']>('All');

  useEffect(() => {
    getAuditLogs().then(setLogs).catch((e) => setError(e.message));
  }, []);

  const filtered = useMemo(() => {
    if (!logs) return [];
    const q = query.trim().toLowerCase();
    return logs
      .filter((l) => (actionFilter === 'All' ? true : l.action === actionFilter))
      .filter(
        (l) =>
          !q ||
          l.summary.toLowerCase().includes(q) ||
          l.module.toLowerCase().includes(q) ||
          l.user_role.toLowerCase().includes(q) ||
          l.action.toLowerCase().includes(q),
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [logs, query, actionFilter]);

  if (error) {
    return (
      <div className="card p-8 text-center">
        <History className="mx-auto mb-3 h-10 w-10 text-amber-500" />
        <p className="font-semibold text-slate-700">Could not load audit logs</p>
        <p className="mt-1 text-sm text-slate-500">{error}</p>
      </div>
    );
  }

  if (!logs) {
    return (
      <div className="flex items-center justify-center py-24">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-brand-700 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs"
        subtitle="Read-only trail of all committee actions and changes."
      />

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-ivory-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-brand-700" />
            <h3 className="font-semibold text-slate-800">Audit Log</h3>
          </div>
          <span className="badge bg-slate-100 text-slate-500 ring-1 ring-slate-200">read-only</span>
        </div>
        <div className="flex flex-col gap-3 border-b border-ivory-200 px-5 py-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by module, role, action, or summary..."
              className="input pl-9"
            />
          </div>
          <div className="flex gap-1.5">
            {(['All', 'CREATE', 'UPDATE', 'DELETE'] as const).map((a) => (
              <button
                key={a}
                onClick={() => setActionFilter(a)}
                className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  actionFilter === a ? 'bg-brand-700 text-white' : 'border border-ivory-200 text-slate-600 hover:bg-ivory-100'
                }`}
              >
                {a}
              </button>
            ))}
          </div>
        </div>
        <div className="max-h-[560px] overflow-y-auto">
          <table className="w-full">
            <thead className="sticky top-0 bg-ivory-50 shadow-[0_1px_0_0_#e2e8e6]">
              <tr>
                <th className="table-th">Time</th>
                <th className="table-th">Role</th>
                <th className="table-th">Action</th>
                <th className="table-th">Module</th>
                <th className="table-th">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-200">
              {filtered.map((l) => (
                <tr key={l.id} className="hover:bg-ivory-50">
                  <td className="table-td whitespace-nowrap text-slate-500">{formatDateTime(l.created_at)}</td>
                  <td className="table-td whitespace-nowrap text-slate-600">{l.user_role}</td>
                  <td className="table-td">
                    <span className={`badge font-semibold ${ACTION_STYLES[l.action]}`}>{l.action}</span>
                  </td>
                  <td className="table-td">
                    <span className="badge bg-brand-50 text-brand-700 ring-1 ring-brand-100">{l.module}</span>
                  </td>
                  <td className="table-td text-slate-700">{l.summary}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-400">
                    {logs.length === 0 ? 'No audit entries recorded yet.' : 'No entries match your filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-ivory-200 px-5 py-3 text-xs text-slate-400">
          Showing {filtered.length} of {logs.length} entries
        </div>
      </div>
    </div>
  );
}
