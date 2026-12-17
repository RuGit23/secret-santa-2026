import { useEffect, useState } from 'react';
import {
  Users,
  Shuffle,
  Sparkles,
  Clock,
  Gift,
  CheckCircle2,
  PackageCheck,
  MessageCircle,
  Loader2,
} from 'lucide-react';
import { api, type DashboardStats, type EventConfig } from '../services/api';
import { useToast } from '../components/Toast';

interface AuditItem {
  id: string;
  action: string;
  actor: string;
  timestamp: string;
}

export function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [event, setEvent] = useState<EventConfig | null>(null);
  const [activity, setActivity] = useState<AuditItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const { showToast } = useToast();

  const fetchDashboard = async () => {
    try {
      const res = await api.get('/admin/dashboard');
      setStats(res.data.stats);
      setEvent(res.data.event);
      setActivity(res.data.recentActivity || []);
    } catch {
      showToast('Failed to load dashboard', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const handleGenerateAssignments = async () => {
    if (!window.confirm('Generate random Secret Santa assignments for all active participants?')) {
      return;
    }
    setGenerating(true);
    try {
      const res = await api.post('/admin/assignments/generate');
      showToast(`Generated ${res.data.count} Secret Santa assignments!`, 'success');
      await fetchDashboard();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to generate assignments';
      showToast(msg, 'error');
    } finally {
      setGenerating(false);
    }
  };

  if (loading || !stats) {
    return <div className="text-slate-600">Loading dashboard...</div>;
  }

  const cards = [
    { label: 'Total Participants', value: stats.totalParticipants, icon: Users, color: 'bg-red-50 text-red-700 border-red-200' },
    { label: 'Total Assignments', value: stats.totalAssignments, icon: Shuffle, color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { label: 'Scratched Cards', value: stats.scratchedCards, icon: Sparkles, color: 'bg-amber-50 text-amber-700 border-amber-200' },
    { label: 'Pending Scratches', value: stats.pendingScratches, icon: Clock, color: 'bg-slate-50 text-slate-700 border-slate-200' },
    { label: 'Gifts Submitted', value: stats.giftsSubmitted, icon: Gift, color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
    { label: 'Gifts Pending', value: stats.giftsPending, icon: Clock, color: 'bg-amber-50 text-amber-700 border-amber-200' },
    { label: 'Gifts Received', value: stats.giftsReceived, icon: PackageCheck, color: 'bg-green-50 text-green-800 border-green-200' },
    { label: 'WhatsApp Sent', value: stats.invitationsSent, icon: MessageCircle, color: 'bg-teal-50 text-teal-700 border-teal-200' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{event?.name || 'Secret Santa 2026'}</h1>
          <p className="text-sm text-slate-600">
            Event status:{' '}
            <span className={event?.isActive ? 'text-emerald-700 font-semibold' : 'text-red-700 font-semibold'}>
              {event?.isActive ? 'Active' : 'Closed'}
            </span>
          </p>
        </div>

        {!event?.assignmentsGenerated ? (
          <button
            onClick={handleGenerateAssignments}
            disabled={generating || stats.activeParticipants < 3}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white font-semibold shadow-md transition disabled:opacity-50 cursor-pointer"
          >
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Shuffle className="w-4 h-4" />}
            GENERATE RANDOM ASSIGNMENTS
          </button>
        ) : (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-100 text-emerald-800 border border-emerald-300 text-sm font-semibold">
            <CheckCircle2 className="w-4 h-4" />
            Assignments Generated
          </div>
        )}
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((c) => (
          <div key={c.label} className={`p-5 rounded-2xl border shadow-sm bg-white`}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600">{c.label}</span>
              <div className={`p-2 rounded-xl border ${c.color}`}>
                <c.icon className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-3 text-3xl font-bold text-slate-900">{c.value}</div>
          </div>
        ))}
      </div>

      {/* Recent Activity */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
        <h2 className="text-lg font-bold text-slate-900 mb-4">Recent Admin Activity</h2>
        {activity.length === 0 ? (
          <p className="text-sm text-slate-500">No activity recorded yet.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {activity.map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between text-sm">
                <span className="font-medium text-slate-800">{item.action}</span>
                <span className="text-xs text-slate-500">
                  {new Date(item.timestamp).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
