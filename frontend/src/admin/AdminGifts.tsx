import { useEffect, useState } from 'react';
import { PackageCheck } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../components/Toast';

interface GiftRow {
  participantId: string;
  participantName: string;
  assignedToName: string | null;
  scratchStatus: string;
  giftStatus: 'pending' | 'submitted' | 'received';
  giftSubmittedAt: string | null;
  giftReceivedAt: string | null;
}

export function AdminGifts() {
  const [gifts, setGifts] = useState<GiftRow[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'submitted' | 'received'>('all');
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  const fetchGifts = async () => {
    try {
      const res = await api.get('/admin/gifts');
      setGifts(res.data.gifts);
    } catch {
      showToast('Failed to load gift statuses', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGifts();
  }, []);

  const updateStatus = async (
    participantId: string,
    status: 'pending' | 'submitted' | 'received'
  ) => {
    try {
      await api.patch(`/admin/gifts/${participantId}/status`, { status });
      showToast(`Gift status updated to ${status}`, 'success');
      await fetchGifts();
    } catch {
      showToast('Failed to update gift status', 'error');
    }
  };

  const filtered = gifts.filter((g) => filter === 'all' || g.giftStatus === filter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Gift Submission Tracking</h1>
        <div className="flex gap-2">
          {(['all', 'pending', 'submitted', 'received'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize cursor-pointer ${
                filter === f
                  ? 'bg-red-700 text-white'
                  : 'bg-white border border-slate-300 text-slate-700'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Participant</th>
              <th className="px-4 py-3">Assigned To</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Submitted At</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  Loading...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                  No records found.
                </td>
              </tr>
            ) : (
              filtered.map((g) => (
                <tr key={g.participantId} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{g.participantName}</td>
                  <td className="px-4 py-3 text-slate-700">{g.assignedToName || '—'}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold capitalize ${
                        g.giftStatus === 'received'
                          ? 'bg-emerald-100 text-emerald-800'
                          : g.giftStatus === 'submitted'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {g.giftStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {g.giftSubmittedAt ? new Date(g.giftSubmittedAt).toLocaleString() : '—'}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex gap-1.5">
                      {g.giftStatus !== 'received' && (
                        <button
                          onClick={() => updateStatus(g.participantId, 'received')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          Mark Received
                        </button>
                      )}
                      {g.giftStatus !== 'pending' && (
                        <button
                          onClick={() => updateStatus(g.participantId, 'pending')}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          Reset to Pending
                        </button>
                      )}
                    </div>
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
