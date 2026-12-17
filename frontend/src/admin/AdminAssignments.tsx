import { useEffect, useState } from 'react';
import { Shuffle, Download, Printer, Search, RefreshCw } from 'lucide-react';
import { api, type AssignmentRow } from '../services/api';
import { useToast } from '../components/Toast';

export function AdminAssignments() {
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [generated, setGenerated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [scratchFilter, setScratchFilter] = useState<'all' | 'pending' | 'completed'>('all');
  const [giftFilter, setGiftFilter] = useState<'all' | 'pending' | 'submitted' | 'received'>('all');
  const { showToast } = useToast();

  const fetchAssignments = async () => {
    try {
      const res = await api.get('/admin/assignments');
      setAssignments(res.data.assignments);
      setGenerated(res.data.assignmentsGenerated);
    } catch {
      showToast('Failed to load assignments', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAssignments();
  }, []);

  const handleGenerate = async () => {
    if (!window.confirm('Generate random Secret Santa assignments for all active participants?')) {
      return;
    }
    try {
      const res = await api.post('/admin/assignments/generate');
      showToast(`Generated ${res.data.count} assignments!`, 'success');
      await fetchAssignments();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to generate assignments';
      showToast(msg, 'error');
    }
  };

  const handleRegenerate = async () => {
    if (
      !window.confirm(
        'WARNING: Regenerating will replace ALL existing assignments and reset all scratch and gift statuses. Continue?'
      )
    ) {
      return;
    }
    try {
      await api.post('/admin/assignments/regenerate');
      showToast('All assignments regenerated!', 'success');
      await fetchAssignments();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to regenerate';
      showToast(msg, 'error');
    }
  };

  const handleExportCsv = () => {
    const header = 'Giver,Assigned Person,Scratch Status,Gift Status\n';
    const body = assignments
      .map((a) => `"${a.giverName}","${a.receiverName}",${a.scratchStatus},${a.giftStatus}`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'secret-santa-assignments-2026.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const filtered = assignments.filter((a) => {
    const matchSearch =
      a.giverName.toLowerCase().includes(search.toLowerCase()) ||
      a.receiverName.toLowerCase().includes(search.toLowerCase());
    const matchScratch = scratchFilter === 'all' || a.scratchStatus === scratchFilter;
    const matchGift = giftFilter === 'all' || a.giftStatus === giftFilter;
    return matchSearch && matchScratch && matchGift;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Assignment Viewer</h1>
        <div className="flex flex-wrap gap-2">
          {!generated ? (
            <button
              onClick={handleGenerate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-semibold cursor-pointer"
            >
              <Shuffle className="w-4 h-4" />
              GENERATE RANDOM ASSIGNMENTS
            </button>
          ) : (
            <button
              onClick={handleRegenerate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Regenerate All
            </button>
          )}
          <button
            onClick={handleExportCsv}
            disabled={assignments.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search giver or recipient..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 bg-white text-sm"
          />
        </div>
        <select
          value={scratchFilter}
          onChange={(e) => setScratchFilter(e.target.value as typeof scratchFilter)}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
        >
          <option value="all">All Scratch Status</option>
          <option value="completed">Revealed</option>
          <option value="pending">Not Revealed</option>
        </select>
        <select
          value={giftFilter}
          onChange={(e) => setGiftFilter(e.target.value as typeof giftFilter)}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
        >
          <option value="all">All Gift Status</option>
          <option value="pending">Pending</option>
          <option value="submitted">Submitted</option>
          <option value="received">Received</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Participant</th>
              <th className="px-4 py-3">Assigned Person</th>
              <th className="px-4 py-3">Scratch Status</th>
              <th className="px-4 py-3">Gift Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                  Loading...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-slate-500">
                  No assignments to display.
                </td>
              </tr>
            ) : (
              filtered.map((a) => (
                <tr key={a.giverId} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{a.giverName}</td>
                  <td className="px-4 py-3 font-semibold text-emerald-800">{a.receiverName}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        a.scratchStatus === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {a.scratchStatus === 'completed' ? 'Revealed' : 'Not Revealed'}
                    </span>
                  </td>
                  <td className="px-4 py-3 capitalize font-medium text-slate-700">
                    {a.giftStatus}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
