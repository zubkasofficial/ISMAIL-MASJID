import { useEffect, useMemo, useState } from 'react';
import {
  HandCoins, ClipboardList, ReceiptText, ChartBar as BarChart3, Plus, Printer, Search,
  TriangleAlert as AlertTriangle, Loader as Loader2, Share2, Download, Settings2, Trash2, Lock,
  Pencil, X, Check,
} from 'lucide-react';
import { PageHeader, Modal } from '../components/ui';
import { useToast } from '../components/Toast';
import {
  getFamilies, getDonations, getExpenses, getDues, deleteRecord,
  insertDonation, insertExpense, upsertChandaDue,
} from '../lib/dataService';
import { formatINR, formatINRFull, amountToWords, formatDate, downloadCSV } from '../lib/format';
import { CHANDA_FUND, chandaEntries, type ChandaEntry } from '../lib/chanda';
import { PAYMENT_MODES, EXPENSE_CATEGORIES, FUND_COLORS, CUSTOM_FUND_COLOR, MONTHS } from '../lib/constants';
import { useFundList, type FundEntry } from '../lib/customFunds';
import { useMasjidProfile } from '../lib/masjidProfile';
import {
  buildBrandedPdfBlob, buildReceiptPdfBlob, pdfFileFromBlob, sharePdfOnWhatsApp,
  downloadPdfFile, type PdfHeaderInfo,
} from '../lib/pdfShare';
import type { Donation, Expense, Due, Family, PaymentMode, ExpenseCategory } from '../lib/types';

type Tab = 'donations' | 'dues' | 'expenses' | 'reports';

const TABS: { key: Tab; label: string; icon: typeof HandCoins }[] = [
  { key: 'donations', label: 'All Donations', icon: HandCoins },
  { key: 'dues', label: 'Monthly Chanda (Dues)', icon: ClipboardList },
  { key: 'expenses', label: 'Expenses', icon: ReceiptText },
  { key: 'reports', label: 'Reports', icon: BarChart3 },
];

const VALID_TABS: Tab[] = ['donations', 'dues', 'expenses', 'reports'];

const PAGE_SIZE = 20;

const fundColor = (fund: string): string =>
  (FUND_COLORS as Record<string, string>)[fund] ?? CUSTOM_FUND_COLOR;

export default function Finance({ initialTab }: { initialTab?: Tab }) {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>(
    initialTab && VALID_TABS.includes(initialTab) ? initialTab : 'donations',
  );
  const [families, setFamilies] = useState<Family[]>([]);
  const [donations, setDonations] = useState<Donation[] | null>(null);
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [dues, setDues] = useState<Due[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [donationOpen, setDonationOpen] = useState(false);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [receipt, setReceipt] = useState<Donation | null>(null);
  const [fundManagerOpen, setFundManagerOpen] = useState(false);
  const fundList = useFundList();

  useEffect(() => {
    Promise.all([getFamilies(), getDonations(), getExpenses(), getDues()])
      .then(([f, d, e, du]) => {
        setFamilies(f);
        setDonations(d);
        setExpenses(e);
        setDues(du);
      })
      .catch((err) => setError(err.message));
  }, []);

  const loaded = donations && expenses && dues;

  function handleDonationSaved(d: Donation) {
    setDonations((prev) => (prev ? [d, ...prev] : [d]));
    setDonationOpen(false);
    setReceipt(d);
    if (d.fund === CHANDA_FUND && d.family_id) {
      upsertChandaDue({
        family_id: d.family_id,
        year: new Date(d.donated_at).getFullYear(),
        month: new Date(d.donated_at).getMonth() + 1,
        amount: Number(d.amount),
        payment_mode: d.payment_mode,
        paid_at: d.donated_at,
      })
        .then((due) => {
          if (due) setDues((prev) => (prev ? [due, ...prev.filter((x) => x.id !== due.id)] : prev));
        })
        .catch(() => {
          /* dues panel refreshes from source on next load */
        });
    }
    toast('success', `Donation recorded. Receipt ${d.receipt_no}.`);
  }

  function handleExpenseSaved(e: Expense) {
    setExpenses((prev) => (prev ? [e, ...prev] : [e]));
    setExpenseOpen(false);
    toast('success', 'Expense recorded successfully.');
  }

  async function handleDeleteDonation(d: Donation) {
    try {
      await deleteRecord('donations', d.id);
      setDonations((prev) => (prev ? prev.filter((x) => x.id !== d.id) : prev));
      toast('success', `Donation ${d.receipt_no} deleted.`);
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not delete donation.');
    }
  }

  async function handleDeleteExpense(e: Expense) {
    try {
      await deleteRecord('expenses', e.id);
      setExpenses((prev) => (prev ? prev.filter((x) => x.id !== e.id) : prev));
      toast('success', 'Expense deleted.');
    } catch (err) {
      toast('error', err instanceof Error ? err.message : 'Could not delete expense.');
    }
  }

  if (error) {
    return (
      <div className="card p-8 text-center">
        <AlertTriangle className="mx-auto mb-3 h-10 w-10 text-amber-500" />
        <p className="font-semibold text-slate-700">Could not load finance data</p>
        <p className="mt-1 text-sm text-slate-500">{error}</p>
      </div>
    );
  }
  if (!loaded) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-brand-700" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Finance & Donations"
        subtitle="Fund-tagged donations, expenses, dues, and reports."
        actions={
          <>
            <button className="btn-primary" onClick={() => setDonationOpen(true)}>
              <Plus className="h-4 w-4" /> Add Donation
            </button>
            <button className="btn-secondary" onClick={() => setExpenseOpen(true)}>
              <Plus className="h-4 w-4" /> Record Expense
            </button>
            <button
              className="btn-secondary"
              onClick={() => setFundManagerOpen(true)}
              title="Create or manage custom fund types"
            >
              <Settings2 className="h-4 w-4" /> Manage / Add Fund Type
            </button>
          </>
        }
      />

      <div className="flex gap-1 overflow-x-auto rounded-xl border border-ivory-200 bg-white p-1.5">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 py-2.5 text-sm font-medium transition-colors ${
              tab === key ? 'bg-brand-700 text-white shadow-sm' : 'text-slate-600 hover:bg-ivory-100'
            }`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>

      {tab === 'donations' && (
        <DonationsTab donations={donations} onDelete={handleDeleteDonation} />
      )}
      {tab === 'dues' && <DuesTab dues={dues} families={families} donations={donations} />}
      {tab === 'expenses' && <ExpensesTab expenses={expenses} onDelete={handleDeleteExpense} />}
      {tab === 'reports' && (
        <ReportsTab donations={donations} expenses={expenses} funds={fundList.all} />
      )}

      {donationOpen && (
        <DonationForm
          families={families}
          funds={fundList.all}
          nextReceiptNo={nextReceiptNo(donations)}
          onClose={() => setDonationOpen(false)}
          onSaved={handleDonationSaved}
        />
      )}
      {expenseOpen && (
        <ExpenseForm
          funds={fundList.allNames}
          onClose={() => setExpenseOpen(false)}
          onSaved={handleExpenseSaved}
        />
      )}
      {receipt && (
        <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />
      )}
      {fundManagerOpen && (
        <FundManagerModal
          fundList={fundList}
          onClose={() => setFundManagerOpen(false)}
        />
      )}
    </div>
  );
}

function nextReceiptNo(donations: Donation[]): string {
  const count = donations.length + 1;
  return `${count}`;
}

// ---------- Donations tab ----------

function DonationsTab({
  donations,
  onDelete,
}: {
  donations: Donation[];
  onDelete: (d: Donation) => void;
}) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return donations
      .filter(
        (d) =>
          !q ||
          d.donor_name.toLowerCase().includes(q) ||
          d.receipt_no.toLowerCase().includes(q) ||
          d.fund.toLowerCase().includes(q) ||
          d.payment_mode.toLowerCase().includes(q),
      )
      .sort((a, b) => b.donated_at.localeCompare(a.donated_at));
  }, [donations, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const rows = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const total = filtered.reduce((s, d) => s + Number(d.amount), 0);

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-ivory-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative sm:max-w-sm sm:flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Search donor, receipt no, fund..."
            className="input pl-9"
          />
        </div>
        <span className="text-sm font-medium text-slate-500">
          {filtered.length} donations • Total {formatINR(total)}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-ivory-50">
            <tr>
              <th className="table-th">Date</th>
              <th className="table-th">Receipt</th>
              <th className="table-th">Donor</th>
              <th className="table-th">Fund</th>
              <th className="table-th hidden sm:table-cell">Mode</th>
              <th className="table-th text-right">Amount</th>
              <th className="table-th text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ivory-200">
            {rows.map((d) => (
              <tr key={d.id} className="hover:bg-ivory-50">
                <td className="table-td whitespace-nowrap text-slate-600">{formatDate(d.donated_at)}</td>
                <td className="table-td font-mono text-xs text-slate-500">{d.receipt_no}</td>
                <td className="table-td font-medium text-slate-800">{d.donor_name}</td>
                <td className="table-td">
                  <span
                    className="badge text-white"
                    style={{ backgroundColor: fundColor(d.fund) }}
                  >
                    {d.fund}
                  </span>
                </td>
                <td className="table-td hidden text-slate-600 sm:table-cell">{d.payment_mode}</td>
                <td className="table-td text-right font-semibold text-slate-800">{formatINR(d.amount)}</td>
                <td className="table-td text-right">
                  <button
                    onClick={() => onDelete(d)}
                    className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                    title="Delete donation"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-400">
                  No donations match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-ivory-200 px-5 py-3">
          <button
            className="btn-secondary !py-1.5 text-xs"
            disabled={safePage === 0}
            onClick={() => setPage(safePage - 1)}
          >
            Previous
          </button>
          <span className="text-xs text-slate-400">
            Page {safePage + 1} of {totalPages}
          </span>
          <button
            className="btn-secondary !py-1.5 text-xs"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage(safePage + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

// ---------- Monthly Chanda (Dues) tab ----------

function DuesTab({
  dues,
  families,
  donations,
}: {
  dues: Due[];
  families: Family[];
  donations: Donation[];
}) {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [query, setQuery] = useState('');

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];

  const entries = useMemo(() => chandaEntries(donations), [donations]);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return families
      .filter((f) => f.status === 'Active')
      .filter((f) => !q || f.head_name.toLowerCase().includes(q) || f.house_number.toLowerCase().includes(q))
      .map((f) => {
        const entry = entries.find(
          (e) => e.familyId === f.id && e.year === year && e.month === month,
        );
        return { family: f, entry: entry ?? null };
      })
      .sort((a, b) => a.family.head_name.localeCompare(b.family.head_name));
  }, [families, entries, year, month, query]);

  const paid = rows.filter((r) => r.entry);
  const collected = paid.reduce((s, r) => s + (r.entry?.amount ?? 0), 0);
  const pending = rows.filter((r) => !r.entry);

  return (
    <div className="space-y-4">
      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <select className="input sm:w-44" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
          {MONTHS.map((m, i) => (
            <option key={m} value={i + 1}>{m}</option>
          ))}
        </select>
        <input
          type="number"
          className="input sm:w-28"
          value={year}
          onChange={(e) => setYear(Number(e.target.value) || year)}
        />
        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search family..."
            className="input pl-9"
          />
        </div>
        <span className="sm:ml-auto text-sm font-medium text-slate-500">
          {paid.length} paid • {pending.length} pending • {formatINR(collected)} collected
        </span>
      </div>

      <div className="card overflow-hidden">
        <div className="border-b border-ivory-200 px-5 py-4">
          <h3 className="font-semibold text-slate-800">
            Chanda Status — {MONTHS[month - 1]} {year}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-ivory-50">
              <tr>
                <th className="table-th">Family</th>
                <th className="table-th">House / Area</th>
                <th className="table-th">Status</th>
                <th className="table-th text-right">Amount</th>
                <th className="table-th text-right">Paid On</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-200">
              {rows.map(({ family, entry }) => (
                <tr key={family.id} className="hover:bg-ivory-50">
                  <td className="table-td font-medium text-slate-800">{family.head_name}</td>
                  <td className="table-td text-slate-600">
                    {family.house_number}, {family.street_area}
                  </td>
                  <td className="table-td">
                    {entry ? (
                      <span className="badge bg-emerald2-50 text-emerald2-700 ring-1 ring-emerald2-100">Paid</span>
                    ) : (
                      <span className="badge bg-amber-50 text-amber-700 ring-1 ring-amber-200">Pending</span>
                    )}
                  </td>
                  <td className="table-td text-right font-semibold text-slate-800">
                    {entry ? formatINR(entry.amount) : '-'}
                  </td>
                  <td className="table-td text-right text-slate-500">
                    {entry ? formatDate(entry.paidAt) : '-'}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-400">
                    No active families match your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-ivory-200 px-5 py-3 text-xs text-slate-400">
          Chanda payments are recorded as donations with the "{CHANDA_FUND}" fund — add one from the
          Add Donation button.
        </div>
      </div>
    </div>
  );
}

// ---------- Expenses tab ----------

function ExpensesTab({
  expenses,
  onDelete,
}: {
  expenses: Expense[];
  onDelete: (e: Expense) => void;
}) {
  const [categoryFilter, setCategoryFilter] = useState<'All' | ExpenseCategory>('All');

  const filtered = expenses
    .filter((e) => categoryFilter === 'All' || e.category === categoryFilter)
    .sort((a, b) => b.spent_at.localeCompare(a.spent_at));
  const total = filtered.reduce((s, e) => s + Number(e.amount), 0);

  const byCategory = useMemo(() => {
    const map = new Map<ExpenseCategory, number>();
    for (const e of expenses) {
      map.set(e.category, (map.get(e.category) ?? 0) + Number(e.amount));
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [expenses]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {byCategory.slice(0, 3).map(([cat, amt]) => (
          <div key={cat} className="card relative overflow-hidden p-5">
            <div className="absolute inset-x-0 top-0 h-1 bg-brand-700" />
            <div className="pt-1">
              <p className="text-sm font-medium text-slate-500">{cat}</p>
              <p className="mt-1.5 text-2xl font-bold text-slate-800">{formatINR(amt)}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-ivory-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-semibold text-slate-800">Expense Log</h3>
          <div className="flex gap-1.5 overflow-x-auto">
            {(['All', ...EXPENSE_CATEGORIES] as const).map((c) => (
              <button
                key={c}
                onClick={() => setCategoryFilter(c)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  categoryFilter === c
                    ? 'bg-brand-700 text-white'
                    : 'border border-ivory-200 text-slate-600 hover:bg-ivory-100'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-ivory-50">
              <tr>
                <th className="table-th">Date</th>
                <th className="table-th">Category</th>
                <th className="table-th">Vendor</th>
                <th className="table-th hidden sm:table-cell">Fund</th>
                <th className="table-th hidden md:table-cell">Mode</th>
                <th className="table-th text-right">Amount</th>
                <th className="table-th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-200">
              {filtered.map((e) => (
                <tr key={e.id} className="hover:bg-ivory-50">
                  <td className="table-td whitespace-nowrap text-slate-600">{formatDate(e.spent_at)}</td>
                  <td className="table-td">
                    <span className="badge bg-brand-50 text-brand-700 ring-1 ring-brand-100">{e.category}</span>
                  </td>
                  <td className="table-td font-medium text-slate-800">{e.vendor_name}</td>
                  <td className="table-td hidden text-slate-600 sm:table-cell">{e.fund}</td>
                  <td className="table-td hidden text-slate-600 md:table-cell">{e.payment_mode}</td>
                  <td className="table-td text-right font-semibold text-red-600">-{formatINR(e.amount)}</td>
                  <td className="table-td text-right">
                    <button
                      onClick={() => onDelete(e)}
                      className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      title="Delete expense"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-400">
                    No expenses recorded for this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="border-t border-ivory-200 px-5 py-3 text-sm">
          <span className="font-medium text-slate-500">Total: </span>
          <span className="font-bold text-slate-800">{formatINRFull(total)}</span>
        </div>
      </div>
    </div>
  );
}

// ---------- Reports tab ----------

type ReportType = 'all' | 'chanda' | 'expenses';
type DatePreset = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

const REPORT_TYPE_PILLS: { key: ReportType; label: string }[] = [
  { key: 'all', label: 'All Donations' },
  { key: 'chanda', label: 'Monthly Chanda' },
  { key: 'expenses', label: 'Expenses' },
];

const PRESET_PILLS: { key: DatePreset; label: string }[] = [
  { key: 'daily', label: 'Daily' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'yearly', label: 'Yearly' },
  { key: 'custom', label: 'Custom Date' },
];

const pad2 = (n: number): string => String(n).padStart(2, '0');
const isoDate = (d: Date): string => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

/** Latest donation/expense date in the data, so the report opens on real records. */
function latestRecordDate(donations: Donation[], expenses: Expense[]): string {
  let latest = '';
  for (const d of donations) {
    const s = d.donated_at.slice(0, 10);
    if (s > latest) latest = s;
  }
  for (const e of expenses) {
    const s = e.spent_at.slice(0, 10);
    if (s > latest) latest = s;
  }
  return latest || isoDate(new Date());
}

const REPORT_TITLES: Record<ReportType, string> = {
  all: 'Income & Expense Report',
  chanda: 'Monthly Chanda Report',
  expenses: 'Expense Report',
};

function ReportsTab({
  donations,
  expenses,
  funds,
}: {
  donations: Donation[];
  expenses: Expense[];
  funds: FundEntry[];
}) {
  const { profile } = useMasjidProfile();
  const toast = useToast();

  const anchor = useMemo(() => latestRecordDate(donations, expenses), [donations, expenses]);
  const anchorDate = useMemo(() => new Date(anchor + 'T00:00:00'), [anchor]);

  const [reportType, setReportType] = useState<ReportType>('all');
  const [preset, setPreset] = useState<DatePreset>('monthly');
  const [month, setMonth] = useState(anchorDate.getMonth() + 1);
  const [year, setYear] = useState(anchorDate.getFullYear());
  const [customFrom, setCustomFrom] = useState(anchor);
  const [customTo, setCustomTo] = useState(anchor);
  const [busy, setBusy] = useState(false);

  const years = useMemo(() => {
    const set = new Set<number>([new Date().getFullYear()]);
    for (const d of donations) set.add(Number(d.donated_at.slice(0, 4)));
    for (const e of expenses) set.add(Number(e.spent_at.slice(0, 4)));
    return [...set].filter((y) => !Number.isNaN(y)).sort((a, b) => b - a);
  }, [donations, expenses]);

  const { from, to } = useMemo(() => {
    if (preset === 'daily') {
      const d = isoDate(anchorDate);
      return { from: d, to: d };
    }
    if (preset === 'weekly') {
      const start = new Date(anchorDate);
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7)); // Monday start
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return { from: isoDate(start), to: isoDate(end) };
    }
    if (preset === 'monthly') {
      const last = new Date(year, month, 0).getDate();
      return { from: `${year}-${pad2(month)}-01`, to: `${year}-${pad2(month)}-${pad2(last)}` };
    }
    if (preset === 'yearly') {
      return { from: `${year}-01-01`, to: `${year}-12-31` };
    }
    return { from: customFrom, to: customTo };
  }, [preset, anchorDate, month, year, customFrom, customTo]);

  const inRange = (d: string) => d.slice(0, 10) >= from && d.slice(0, 10) <= to;

  const selDonations = useMemo(
    () => donations.filter((d) => inRange(d.donated_at)),
    [donations, from, to],
  );
  const selChanda = useMemo(
    () => selDonations.filter((d) => d.fund === CHANDA_FUND),
    [selDonations],
  );
  const selExpenses = useMemo(
    () => expenses.filter((e) => inRange(e.spent_at)),
    [expenses, from, to],
  );

  const totalIn =
    reportType === 'expenses' ? 0
      : reportType === 'chanda'
        ? selChanda.reduce((s, d) => s + Number(d.amount), 0)
        : selDonations.reduce((s, d) => s + Number(d.amount), 0);
  const totalOut = reportType === 'chanda' ? 0 : selExpenses.reduce((s, e) => s + Number(e.amount), 0);

  const byFund = funds.map((entry) => {
    const matches = (fund: string) => fund === entry.name || (entry.base !== null && fund === entry.base);
    const inc = selDonations.filter((d) => matches(d.fund)).reduce((s, d) => s + Number(d.amount), 0);
    const exp = selExpenses.filter((e) => matches(e.fund)).reduce((s, e) => s + Number(e.amount), 0);
    return { name: entry.name, income: inc, expense: exp, balance: inc - exp };
  });

  const header: PdfHeaderInfo = {
    name: profile?.name ?? 'Masjid-e-Noor',
    address: profile?.address ?? null,
    phone: profile?.phone ?? null,
  };

  const inr = (n: number) => n.toLocaleString('en-IN');

  async function buildReportBlob(): Promise<Blob> {
    const meta = `Period: ${from} to ${to}`;
    if (reportType === 'chanda') {
      const rows = [...selChanda]
        .sort((a, b) => b.donated_at.localeCompare(a.donated_at))
        .map((d) => [d.receipt_no, d.donated_at.slice(0, 10), d.donor_name, d.payment_mode, inr(Number(d.amount))]);
      return buildBrandedPdfBlob(header, {
        title: REPORT_TITLES.chanda,
        meta,
        columns: ['Receipt No', 'Date', 'Family', 'Mode', 'Amount (₹)'],
        rows,
        footRow: ['', '', '', 'Total', inr(totalIn)],
        rightAlignColumns: [4],
      });
    }
    if (reportType === 'expenses') {
      const rows = [...selExpenses]
        .sort((a, b) => b.spent_at.localeCompare(a.spent_at))
        .map((e) => [e.spent_at.slice(0, 10), e.category, e.vendor_name, e.payment_mode, inr(Number(e.amount))]);
      return buildBrandedPdfBlob(header, {
        title: REPORT_TITLES.expenses,
        meta,
        columns: ['Date', 'Category', 'Vendor', 'Mode', 'Amount (₹)'],
        rows,
        footRow: ['', '', '', 'Total', inr(totalOut)],
        rightAlignColumns: [4],
      });
    }
    return buildBrandedPdfBlob(header, {
      title: REPORT_TITLES.all,
      meta,
      columns: ['Fund', 'Income', 'Expense', 'Balance'],
      rows: byFund.map((f) => [f.name, inr(f.income), inr(f.expense), inr(f.balance)]),
      footRow: ['Total', inr(totalIn), inr(totalOut), inr(totalIn - totalOut)],
      rightAlignColumns: [1, 2, 3],
    });
  }

  async function exportPdf() {
    setBusy(true);
    try {
      const blob = await buildReportBlob();
      downloadPdfFile(blob, `report-${from}-to-${to}.pdf`);
      toast('success', 'Report PDF downloaded.');
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not build the PDF.');
    } finally {
      setBusy(false);
    }
  }

  async function sharePdf() {
    setBusy(true);
    try {
      const blob = await buildReportBlob();
      const file = pdfFileFromBlob(blob, `report-${from}-to-${to}.pdf`);
      const total = reportType === 'expenses' ? totalOut : totalIn;
      const result = await sharePdfOnWhatsApp(
        file,
        `${REPORT_TITLES[reportType]} (${from} to ${to}) — ${header.name}. Total: ₹ ${inr(total)}.`,
      );
      if (result === 'shared') toast('success', 'Report shared on WhatsApp.');
      else if (result === 'downloaded') toast('info', 'PDF downloaded! Drag & drop it into the WhatsApp chat to send with the message.');
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not share the PDF.');
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    if (reportType === 'chanda') {
      downloadCSV(`chanda-report-${from}-to-${to}.csv`, [
        ['Receipt No', 'Date', 'Family', 'Mode', 'Amount'],
        ...selChanda.map((d) => [d.receipt_no, d.donated_at.slice(0, 10), d.donor_name, d.payment_mode, Number(d.amount)]),
        ['', '', '', 'Total', totalIn],
      ]);
    } else if (reportType === 'expenses') {
      downloadCSV(`expense-report-${from}-to-${to}.csv`, [
        ['Date', 'Category', 'Vendor', 'Mode', 'Amount'],
        ...selExpenses.map((e) => [e.spent_at.slice(0, 10), e.category, e.vendor_name, e.payment_mode, Number(e.amount)]),
        ['', '', '', 'Total', totalOut],
      ]);
    } else {
      downloadCSV(`report-${from}-to-${to}.csv`, [
        ['Fund', 'Income', 'Expense', 'Balance'],
        ...byFund.map((f) => [f.name, f.income, f.expense, f.balance]),
        ['Total', totalIn, totalOut, totalIn - totalOut],
      ]);
    }
    toast('success', 'Report CSV downloaded.');
  }

  const pillCls = (active: boolean) =>
    `whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
      active ? 'bg-brand-700 text-white shadow-sm' : 'border border-ivory-200 text-slate-600 hover:bg-ivory-100'
    }`;

  return (
    <div className="space-y-4">
      <div className="card space-y-3 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {REPORT_TYPE_PILLS.map(({ key, label }) => (
              <button key={key} onClick={() => setReportType(key)} className={pillCls(reportType === key)}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PRESET_PILLS.map(({ key, label }) => (
              <button key={key} onClick={() => setPreset(key)} className={pillCls(preset === key)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:flex-wrap">
          {preset === 'daily' && (
            <div>
              <label className="label">Date</label>
              <input type="date" className="input sm:w-44" value={from} readOnly disabled />
            </div>
          )}
          {preset === 'weekly' && (
            <p className="pb-2 text-sm text-slate-500">
              Week of <span className="font-semibold text-slate-700">{from}</span> to{' '}
              <span className="font-semibold text-slate-700">{to}</span>
            </p>
          )}
          {(preset === 'monthly' || preset === 'yearly') && (
            <>
              {preset === 'monthly' && (
                <div>
                  <label className="label">Month</label>
                  <select
                    className="input sm:w-44"
                    value={month}
                    onChange={(e) => setMonth(Number(e.target.value))}
                  >
                    {MONTHS.map((m, i) => (
                      <option key={m} value={i + 1}>{m}</option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="label">Year</label>
                <select className="input sm:w-28" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                  {years.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
            </>
          )}
          {preset === 'custom' && (
            <>
              <div>
                <label className="label">From</label>
                <input type="date" className="input sm:w-44" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} />
              </div>
              <div>
                <label className="label">To</label>
                <input type="date" className="input sm:w-44" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
              </div>
            </>
          )}
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <button className="btn-secondary" onClick={exportCsv} disabled={busy}>
              <Download className="h-4 w-4" /> CSV
            </button>
            <button className="btn-secondary" onClick={exportPdf} disabled={busy}>
              <Printer className="h-4 w-4" /> {busy ? 'Building...' : 'Download PDF'}
            </button>
            <button className="btn-primary" onClick={sharePdf} disabled={busy}>
              <Share2 className="h-4 w-4" /> Share on WhatsApp
            </button>
          </div>
        </div>
        <p className="text-xs text-slate-400">
          Showing {from} to {to}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {reportType === 'all' ? (
          <>
            <div className="card p-5">
              <p className="text-sm font-medium text-slate-500">Total Income</p>
              <p className="mt-1.5 text-2xl font-bold text-emerald2-700">{formatINR(totalIn)}</p>
            </div>
            <div className="card p-5">
              <p className="text-sm font-medium text-slate-500">Total Expense</p>
              <p className="mt-1.5 text-2xl font-bold text-red-600">{formatINR(totalOut)}</p>
            </div>
            <div className="card p-5">
              <p className="text-sm font-medium text-slate-500">Net Balance</p>
              <p className="mt-1.5 text-2xl font-bold text-slate-800">{formatINR(totalIn - totalOut)}</p>
            </div>
          </>
        ) : reportType === 'chanda' ? (
          <>
            <div className="card p-5">
              <p className="text-sm font-medium text-slate-500">Chanda Payments</p>
              <p className="mt-1.5 text-2xl font-bold text-slate-800">{selChanda.length}</p>
            </div>
            <div className="card p-5">
              <p className="text-sm font-medium text-slate-500">Total Collected</p>
              <p className="mt-1.5 text-2xl font-bold text-emerald2-700">{formatINR(totalIn)}</p>
            </div>
            <div className="card p-5">
              <p className="text-sm font-medium text-slate-500">Period</p>
              <p className="mt-1.5 text-base font-bold text-slate-800">{from} → {to}</p>
            </div>
          </>
        ) : (
          <>
            <div className="card p-5">
              <p className="text-sm font-medium text-slate-500">Expense Entries</p>
              <p className="mt-1.5 text-2xl font-bold text-slate-800">{selExpenses.length}</p>
            </div>
            <div className="card p-5">
              <p className="text-sm font-medium text-slate-500">Total Expense</p>
              <p className="mt-1.5 text-2xl font-bold text-red-600">{formatINR(totalOut)}</p>
            </div>
            <div className="card p-5">
              <p className="text-sm font-medium text-slate-500">Period</p>
              <p className="mt-1.5 text-base font-bold text-slate-800">{from} → {to}</p>
            </div>
          </>
        )}
      </div>

      {reportType === 'all' ? (
        <div className="card overflow-hidden">
          <div className="border-b border-ivory-200 px-5 py-4">
            <h3 className="font-semibold text-slate-800">Fund-wise Summary</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-ivory-50">
                <tr>
                  <th className="table-th">Fund</th>
                  <th className="table-th text-right">Income</th>
                  <th className="table-th text-right">Expense</th>
                  <th className="table-th text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ivory-200">
                {byFund.map((f) => (
                  <tr key={f.name} className="hover:bg-ivory-50">
                    <td className="table-td font-medium text-slate-800">{f.name}</td>
                    <td className="table-td text-right text-emerald2-700">{formatINR(f.income)}</td>
                    <td className="table-td text-right text-red-600">{formatINR(f.expense)}</td>
                    <td className="table-td text-right font-semibold text-slate-800">{formatINR(f.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="border-b border-ivory-200 px-5 py-4">
            <h3 className="font-semibold text-slate-800">
              {reportType === 'chanda' ? 'Chanda Payments' : 'Expense Entries'}
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-ivory-50">
                {reportType === 'chanda' ? (
                  <tr>
                    <th className="table-th">Receipt No</th>
                    <th className="table-th">Date</th>
                    <th className="table-th">Family</th>
                    <th className="table-th hidden sm:table-cell">Mode</th>
                    <th className="table-th text-right">Amount</th>
                  </tr>
                ) : (
                  <tr>
                    <th className="table-th">Date</th>
                    <th className="table-th">Category</th>
                    <th className="table-th">Vendor</th>
                    <th className="table-th hidden sm:table-cell">Mode</th>
                    <th className="table-th text-right">Amount</th>
                  </tr>
                )}
              </thead>
              <tbody className="divide-y divide-ivory-200">
                {reportType === 'chanda'
                  ? [...selChanda]
                      .sort((a, b) => b.donated_at.localeCompare(a.donated_at))
                      .map((d) => (
                        <tr key={d.id} className="hover:bg-ivory-50">
                          <td className="table-td font-mono text-xs text-slate-500">{d.receipt_no}</td>
                          <td className="table-td whitespace-nowrap text-slate-600">{formatDate(d.donated_at)}</td>
                          <td className="table-td font-medium text-slate-800">{d.donor_name}</td>
                          <td className="table-td hidden text-slate-600 sm:table-cell">{d.payment_mode}</td>
                          <td className="table-td text-right font-semibold text-slate-800">{formatINR(d.amount)}</td>
                        </tr>
                      ))
                  : [...selExpenses]
                      .sort((a, b) => b.spent_at.localeCompare(a.spent_at))
                      .map((e) => (
                        <tr key={e.id} className="hover:bg-ivory-50">
                          <td className="table-td whitespace-nowrap text-slate-600">{formatDate(e.spent_at)}</td>
                          <td className="table-td">{e.category}</td>
                          <td className="table-td font-medium text-slate-800">{e.vendor_name}</td>
                          <td className="table-td hidden text-slate-600 sm:table-cell">{e.payment_mode}</td>
                          <td className="table-td text-right font-semibold text-red-600">-{formatINR(e.amount)}</td>
                        </tr>
                      ))}
                {((reportType === 'chanda' && selChanda.length === 0) ||
                  (reportType === 'expenses' && selExpenses.length === 0)) && (
                  <tr>
                    <td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-400">
                      No records in this period.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------- Donation form ----------

function DonationForm({
  families,
  funds,
  nextReceiptNo,
  onClose,
  onSaved,
}: {
  families: Family[];
  funds: FundEntry[];
  nextReceiptNo: string;
  onClose: () => void;
  onSaved: (d: Donation) => void;
}) {
  const toast = useToast();
  const { profile } = useMasjidProfile();
  const [donorName, setDonorName] = useState('');
  const [familyId, setFamilyId] = useState<string>('');
  const [fund, setFund] = useState('General');
  const [mode, setMode] = useState<PaymentMode>('Cash');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const selectedFund = funds.find((f) => f.name === fund);

  async function submit() {
    const amt = Number(amount);
    if (!donorName.trim()) return toast('error', 'Donor name is required.');
    if (!amount || Number.isNaN(amt) || amt <= 0) return toast('error', 'Enter a valid amount.');
    setSaving(true);
    try {
      const prefix = profile?.receipt_prefix ?? 'MZN';
      const receiptNo = `${prefix}-${String(
        Number(nextReceiptNo.replace(/\D/g, '')) || 1,
      ).padStart(4, '0')}`;
      const saved = await insertDonation({
        family_id: familyId || null,
        donor_name: donorName.trim(),
        receipt_no: receiptNo,
        amount: amt,
        fund,
        payment_mode: mode,
        donated_at: date,
        notes: notes.trim() || null,
      });
      onSaved(saved);
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not save the donation.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Add Donation" wide>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Donor Name *</label>
            <input
              className="input"
              list="family-donor-options"
              value={donorName}
              onChange={(e) => {
                setDonorName(e.target.value);
                const match = families.find((f) => f.head_name === e.target.value);
                setFamilyId(match ? match.id : '');
              }}
              placeholder="e.g. Alhaj M. Abdul Rahman"
            />
            <datalist id="family-donor-options">
              {families.map((f) => (
                <option key={f.id} value={f.head_name} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="label">Linked Family (optional)</label>
            <select
              className="input"
              value={familyId}
              onChange={(e) => {
                setFamilyId(e.target.value);
                const match = families.find((f) => f.id === e.target.value);
                if (match) setDonorName(match.head_name);
              }}
            >
              <option value="">Not linked</option>
              {families.map((f) => (
                <option key={f.id} value={f.id}>{f.head_name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Fund *</label>
            <select className="input" value={fund} onChange={(e) => setFund(e.target.value)}>
              {funds.map((f) => (
                <option key={f.base ?? f.name} value={f.name}>{f.name}</option>
              ))}
            </select>
            {selectedFund?.restricted && (
              <p className="mt-1.5 flex items-center gap-1 text-xs font-medium text-amber-700">
                <Lock className="h-3.5 w-3.5" />
                Restricted fund — use only for Shariah-permitted purposes.
              </p>
            )}
          </div>
          <div>
            <label className="label">Payment Mode *</label>
            <select
              className="input"
              value={mode}
              onChange={(e) => setMode(e.target.value as PaymentMode)}
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Amount (₹) *</label>
            <input
              type="number"
              min="0"
              className="input"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
            />
            {amount && !Number.isNaN(Number(amount)) && Number(amount) > 0 && (
              <p className="mt-1 text-xs text-slate-400">{amountToWords(Number(amount))}</p>
            )}
          </div>
          <div>
            <label className="label">Date *</label>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="label">Notes</label>
          <textarea
            className="input min-h-16"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional remarks"
          />
        </div>
        <div className="flex justify-end gap-2 border-t border-ivory-200 pt-4">
          <button className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" onClick={submit} disabled={saving}>
            {saving ? 'Saving...' : 'Save Donation'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ---------- Expense form ----------

function ExpenseForm({
  funds,
  onClose,
  onSaved,
}: {
  funds: string[];
  onClose: () => void;
  onSaved: (e: Expense) => void;
}) {
  const toast = useToast();
  const [category, setCategory] = useState<ExpenseCategory>('Maintenance');
  const [fund, setFund] = useState(funds[0] ?? 'General');
  const [vendor, setVendor] = useState('');
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<PaymentMode>('Cash');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit() {
    const amt = Number(amount);
    if (!vendor.trim()) return toast('error', 'Vendor / payee name is required.');
    if (!amount || Number.isNaN(amt) || amt <= 0) return toast('error', 'Enter a valid amount.');
    setSaving(true);
    try {
      const saved = await insertExpense({
        category,
        fund,
        vendor_name: vendor.trim(),
        amount: amt,
        payment_mode: mode,
        spent_at: date,
        notes: notes.trim() || null,
      });
      onSaved(saved);
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not save the expense.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Record Expense" wide>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Category *</label>
            <select
              className="input"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Paid From Fund *</label>
            <select className="input" value={fund} onChange={(e) => setFund(e.target.value)}>
              {funds.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Vendor / Payee *</label>
            <input
              className="input"
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="e.g. TNEB, Coolfix Services"
            />
          </div>
          <div>
            <label className="label">Amount (₹) *</label>
            <input
              type="number"
              min="0"
              className="input"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
            />
          </div>
          <div>
            <label className="label">Payment Mode *</label>
            <select
              className="input"
              value={mode}
              onChange={(e) => setMode(e.target.value as PaymentMode)}
            >
              {PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Date *</label>
            <input type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
        <div>
          <label className="label">Notes</label>
          <textarea
            className="input min-h-16"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional remarks"
          />
        </div>
        <div className="flex justify-end gap-2 border-t border-ivory-200 pt-4">
          <button className="btn-secondary" onClick={onClose} disabled={saving}>Cancel</button>
          <button className="btn-primary" onClick={submit} disabled={saving}>
            {saving ? 'Saving...' : 'Save Expense'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ---------- Receipt modal ----------

function ReceiptModal({ receipt, onClose }: { receipt: Donation; onClose: () => void }) {
  const toast = useToast();
  const { profile } = useMasjidProfile();
  const [busy, setBusy] = useState(false);

  const header: PdfHeaderInfo = {
    name: profile?.name ?? 'Masjid-e-Noor',
    address: profile?.address ?? null,
    phone: profile?.phone ?? null,
  };
  const data = {
    receiptNo: receipt.receipt_no,
    donorName: receipt.donor_name,
    fund: receipt.fund,
    paymentMode: receipt.payment_mode,
    amount: Number(receipt.amount),
    amountInWords: amountToWords(Number(receipt.amount)),
    date: formatDate(receipt.donated_at),
    notes: receipt.notes,
  };

  function printReceipt() {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);
    const win = iframe.contentWindow;
    if (!win) {
      document.body.removeChild(iframe);
      toast('error', 'Could not open the print preview.');
      return;
    }
    const brand = '#0f5c4d';
    const row = (label: string, value: string) =>
      `<tr><td style="padding:6px 8px; color:#64748b; border-bottom:1px solid #e2e8e6;">${esc(label)}</td>` +
      `<td style="padding:6px 8px; text-align:right; font-weight:bold; border-bottom:1px solid #e2e8e6;">${esc(value)}</td></tr>`;
    win.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(receipt.receipt_no)}</title></head>` +
        `<body style="font-family: Arial, sans-serif; color:#1e293b; margin:32px;">` +
        `<div style="text-align:center; color:${brand};">` +
        `<h1 style="margin:0; font-size:20px;">${esc(header.name)}</h1>` +
        (header.address ? `<p style="margin:4px 0 0; font-size:11px;">${esc(header.address)}</p>` : '') +
        (header.phone ? `<p style="margin:2px 0 0; font-size:11px;">Phone: ${esc(header.phone)}</p>` : '') +
        `</div>` +
        `<h2 style="text-align:center; font-size:14px; margin:18px 0 4px;">Donation Receipt — ${esc(receipt.receipt_no)}</h2>` +
        `<p style="text-align:center; font-size:11px; margin:0;">Date: ${esc(data.date)}</p>` +
        `<table style="width:100%; border-collapse:collapse; margin-top:14px; font-size:12px;">` +
        row('Received from', receipt.donor_name) +
        row('Payment mode', receipt.payment_mode) +
        row('Fund', receipt.fund) +
        (receipt.notes ? row('Notes', receipt.notes) : '') +
        row('Amount (₹)', Number(receipt.amount).toLocaleString('en-IN')) +
        `<tr><td style="padding:8px; background:#eaf0ee; font-weight:bold;">Total Received</td>` +
        `<td style="padding:8px; text-align:right; background:#eaf0ee; font-weight:bold;">₹ ${Number(receipt.amount).toLocaleString('en-IN')}</td></tr>` +
        `</table>` +
        `<p style="text-align:center; font-size:11px; margin-top:14px;">${esc(data.amountInWords)}</p>` +
        `<p style="text-align:center; font-size:9px; color:#8c8c8c; margin-top:28px;">Powered by ZUBKAS</p>` +
        `</body></html>`,
    );
    win.document.close();
    setTimeout(() => {
      win.focus();
      win.print();
      setTimeout(() => document.body.removeChild(iframe), 1000);
    }, 250);
  }

  async function handle(kind: 'share' | 'download') {
    setBusy(true);
    try {
      const blob = await buildReceiptPdfBlob(header, data);
      const file = pdfFileFromBlob(blob, `Receipt-${receipt.receipt_no}.pdf`);
      if (kind === 'download') {
        downloadPdfFile(blob, file.name);
        toast('success', 'Receipt PDF downloaded.');
      } else {
        const result = await sharePdfOnWhatsApp(
          file,
          `Donation receipt ${receipt.receipt_no}: ${formatINR(receipt.amount)} received from ${receipt.donor_name} (${receipt.fund}).`,
        );
        if (result === 'shared') toast('success', 'Receipt shared on WhatsApp.');
        else if (result === 'downloaded') toast('info', 'PDF downloaded! Drag & drop it into the WhatsApp chat to send with the message.');
      }
    } catch (e) {
      toast('error', e instanceof Error ? e.message : 'Could not build the receipt PDF.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Receipt ${receipt.receipt_no}`}>
      <div className="print-area space-y-4">
        <div className="rounded-xl bg-brand-50 p-4 text-center">
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-700">
            Donation Received
          </p>
          <p className="mt-1 font-display text-3xl font-bold text-brand-800">
            {formatINRFull(receipt.amount)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{amountToWords(Number(receipt.amount))}</p>
        </div>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-slate-500">Receipt No</dt>
            <dd className="font-mono font-semibold text-slate-800">{receipt.receipt_no}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Donor</dt>
            <dd className="font-medium text-slate-800">{receipt.donor_name}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Fund</dt>
            <dd className="font-medium text-slate-800">{receipt.fund}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Payment Mode</dt>
            <dd className="font-medium text-slate-800">{receipt.payment_mode}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-slate-500">Date</dt>
            <dd className="font-medium text-slate-800">{formatDate(receipt.donated_at)}</dd>
          </div>
        </dl>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2 border-t border-ivory-200 pt-4 no-print">
        <button className="btn-secondary" onClick={printReceipt}>
          <Printer className="h-4 w-4" /> Print
        </button>
        <button className="btn-secondary" onClick={() => handle('download')} disabled={busy}>
          <Download className="h-4 w-4" /> Download PDF
        </button>
        <button className="btn-primary" onClick={() => handle('share')} disabled={busy}>
          <Share2 className="h-4 w-4" /> Share on WhatsApp
        </button>
      </div>
    </Modal>
  );
}

// ---------- Fund type manager ----------

function FundManagerModal({
  fundList,
  onClose,
}: {
  fundList: ReturnType<typeof useFundList>;
  onClose: () => void;
}) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [restricted, setRestricted] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editRestricted, setEditRestricted] = useState(false);
  const [saving, setSaving] = useState(false);

  function startEdit(f: FundEntry) {
    setEditing(f.name);
    setEditName(f.name);
    setEditRestricted(f.restricted);
  }

  function cancelEdit() {
    setEditing(null);
    setEditName('');
    setEditRestricted(false);
  }

  async function saveEdit() {
    if (!editing) return;
    const trimmed = editName.trim();
    if (!trimmed) {
      toast('error', 'Fund name cannot be empty.');
      return;
    }
    setSaving(true);
    const ok = await fundList.update(editing, trimmed, editRestricted);
    setSaving(false);
    if (!ok) {
      toast('error', `Could not update fund "${trimmed}". It may already exist.`);
      return;
    }
    toast('success', `Fund "${editing}" updated.`);
    cancelEdit();
  }

  async function add() {
    const trimmed = name.trim();
    if (!trimmed) return toast('error', 'Enter a fund name.');
    const ok = await fundList.add(trimmed, restricted);
    if (!ok) return toast('error', `Could not save fund "${trimmed}". It may already exist.`);
    toast('success', `Fund "${trimmed}" added.`);
    setName('');
    setRestricted(false);
  }

  return (
    <Modal open onClose={onClose} title="Manage Fund Types" wide>
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-xl border border-ivory-200 bg-ivory-50 p-4 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="label">New Fund Name</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Library Fund"
              onKeyDown={(e) => e.key === 'Enter' && add()}
            />
          </div>
          <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm text-slate-600">
            <input
              type="checkbox"
              className="h-4 w-4 accent-brand-700"
              checked={restricted}
              onChange={(e) => setRestricted(e.target.checked)}
            />
            Restricted fund
          </label>
          <button className="btn-primary" onClick={add}>
            <Plus className="h-4 w-4" /> Add Fund
          </button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-ivory-200">
          <table className="w-full">
            <thead className="bg-ivory-50">
              <tr>
                <th className="table-th">Fund</th>
                <th className="table-th">Type</th>
                <th className="table-th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ivory-200">
              {fundList.all.map((f) => {
                const isEditing = editing === f.name;
                return (
                <tr key={f.base ?? f.name}>
                  <td className="table-td font-medium text-slate-800">
                    {isEditing ? (
                      <input
                        className="input max-w-xs"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void saveEdit();
                          if (e.key === 'Escape') cancelEdit();
                        }}
                        autoFocus
                      />
                    ) : (
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: fundColor(f.base ?? f.name) }} />
                        {f.name}
                      </span>
                    )}
                  </td>
                  <td className="table-td">
                    {isEditing ? (
                      <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-brand-700"
                          checked={editRestricted}
                          onChange={(e) => setEditRestricted(e.target.checked)}
                        />
                        Restricted fund
                      </label>
                    ) : f.restricted ? (
                      <span className="badge bg-amber-50 text-amber-700 ring-1 ring-amber-200">
                        <Lock className="mr-1 h-3 w-3" /> Restricted
                      </span>
                    ) : (
                      <span className="badge bg-slate-100 text-slate-600 ring-1 ring-slate-200">General</span>
                    )}
                  </td>
                  <td className="table-td text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      {isEditing ? (
                        <>
                          <button
                            onClick={() => void saveEdit()}
                            disabled={saving}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 disabled:opacity-50"
                            title="Save changes"
                          >
                            <Check className="h-4 w-4" /> Save
                          </button>
                          <button
                            onClick={cancelEdit}
                            disabled={saving}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 disabled:opacity-50"
                            title="Cancel editing"
                          >
                            <X className="h-4 w-4" /> Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          {f.name !== CHANDA_FUND && (
                            <button
                              onClick={() => startEdit(f)}
                              className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-brand-50 hover:text-brand-700"
                              title="Edit fund name or type"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                          {f.base === null && f.name !== CHANDA_FUND && (
                            <button
                              onClick={async () => {
                                const ok = await fundList.remove(f.name);
                                if (ok) toast('success', `Fund "${f.name}" removed.`);
                                else toast('error', `Could not remove fund "${f.name}".`);
                              }}
                              className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                              title="Remove custom fund"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-400">
          Built-in funds cannot be removed. Monthly Chanda is always available for dues tracking.
        </p>
      </div>
    </Modal>
  );
}
