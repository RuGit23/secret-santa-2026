import React, { useEffect, useState } from 'react';
import {
  UserPlus,
  Search,
  Send,
  Copy,
  KeyRound,
  RotateCcw,
  Trash2,
  Edit2,
  Upload,
  CheckCircle2,
} from 'lucide-react';
import { api, type ParticipantItem } from '../services/api';
import { useToast } from '../components/Toast';

export function AdminParticipants() {
  const [participants, setParticipants] = useState<ParticipantItem[]>([]);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [editing, setEditing] = useState<ParticipantItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editMobile, setEditMobile] = useState('');

  const [showCsv, setShowCsv] = useState(false);
  const [csvText, setCsvText] = useState('');

  const { showToast } = useToast();

  const fetchParticipants = async () => {
    try {
      const res = await api.get('/admin/participants');
      setParticipants(res.data.participants);
    } catch {
      showToast('Failed to load participants', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchParticipants();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post('/admin/participants', { name, mobile });
      setName('');
      setMobile('');
      showToast('Participant added with unique 6-digit PIN', 'success');
      await fetchParticipants();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to add participant';
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCsvImport = async () => {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    const rows: Array<{ name: string; mobile: string }> = [];
    for (const line of lines) {
      const [rawName, rawMobile] = line.split(',').map((s) => s?.trim() ?? '');
      if (!rawName || !rawMobile || rawName.toLowerCase() === 'name') continue;
      rows.push({ name: rawName, mobile: rawMobile });
    }
    if (rows.length === 0) {
      showToast('No valid rows found (expected: Name,Mobile)', 'error');
      return;
    }
    try {
      const res = await api.post('/admin/participants/import-csv', { rows });
      showToast(
        `Imported ${res.data.addedCount} participants (${res.data.skipped.length} skipped)`,
        'success'
      );
      setCsvText('');
      setShowCsv(false);
      await fetchParticipants();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'CSV import failed';
      showToast(msg, 'error');
    }
  };

  const handleSendWhatsApp = async (p: ParticipantItem) => {
    try {
      const res = await api.post(`/admin/participants/${p.id}/get-invitation`);
      window.open(res.data.whatsappUrl, '_blank', 'noopener,noreferrer');
      if (p.invitationStatus === 'not_sent') {
        await api.patch(`/admin/participants/${p.id}/invitation-status`, {
          status: 'whatsapp_opened',
        });
        await fetchParticipants();
      }
    } catch {
      showToast('Failed to prepare WhatsApp invitation', 'error');
    }
  };

  const handleCopyPin = async (p: ParticipantItem) => {
    try {
      const res = await api.post(`/admin/participants/${p.id}/get-invitation`);
      await navigator.clipboard.writeText(res.data.pin);
      showToast('PIN copied successfully!', 'success');
    } catch {
      showToast('Failed to copy PIN', 'error');
    }
  };

  const handleCopyInvitation = async (p: ParticipantItem) => {
    try {
      const res = await api.post(`/admin/participants/${p.id}/get-invitation`);
      await navigator.clipboard.writeText(res.data.message);
      showToast('Invitation copied successfully!', 'success');
    } catch {
      showToast('Failed to copy invitation', 'error');
    }
  };

  const handleMarkSent = async (p: ParticipantItem) => {
    const next = p.invitationStatus === 'marked_as_sent' ? 'not_sent' : 'marked_as_sent';
    try {
      await api.patch(`/admin/participants/${p.id}/invitation-status`, { status: next });
      showToast(
        next === 'marked_as_sent' ? 'Marked as sent' : 'Reset to not sent',
        'success'
      );
      await fetchParticipants();
    } catch {
      showToast('Failed to update invitation status', 'error');
    }
  };

  const handleResetPin = async (p: ParticipantItem) => {
    if (!window.confirm(`Reset PIN for ${p.name}? Their old PIN will stop working immediately.`)) {
      return;
    }
    try {
      await api.post(`/admin/participants/${p.id}/reset-pin`);
      showToast(`New PIN generated for ${p.name}`, 'success');
    } catch {
      showToast('Failed to reset PIN', 'error');
    }
  };

  const handleResetScratch = async (p: ParticipantItem) => {
    if (!window.confirm(`Allow ${p.name} to scratch their card again?`)) return;
    try {
      await api.post(`/admin/scratch/reset-participant/${p.id}`);
      showToast(`Scratch reset for ${p.name}`, 'success');
      await fetchParticipants();
    } catch {
      showToast('Failed to reset scratch', 'error');
    }
  };

  const handleDelete = async (p: ParticipantItem) => {
    if (!window.confirm(`Delete ${p.name}? This cannot be undone.`)) return;
    try {
      await api.delete(`/admin/participants/${p.id}`);
      showToast('Participant deleted', 'success');
      await fetchParticipants();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Cannot delete participant';
      showToast(msg, 'error');
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    try {
      await api.put(`/admin/participants/${editing.id}`, {
        name: editName,
        mobile: editMobile,
      });
      showToast('Participant updated', 'success');
      setEditing(null);
      await fetchParticipants();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to update participant';
      showToast(msg, 'error');
    }
  };

  const filtered = participants.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.mobile.includes(search)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Participants & WhatsApp Invitations</h1>
        <button
          onClick={() => setShowCsv(!showCsv)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-700 text-emerald-800 hover:bg-emerald-50 text-sm font-semibold cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          Import CSV
        </button>
      </div>

      {/* Add Participant Form */}
      <form
        onSubmit={handleAdd}
        className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Full Name</label>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Rahul Sharma"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Mobile (with country code)
          </label>
          <input
            type="text"
            required
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            placeholder="e.g. +919876543210"
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-semibold shadow cursor-pointer disabled:opacity-60"
        >
          <UserPlus className="w-4 h-4" />
          Add Participant
        </button>
      </form>

      {showCsv && (
        <div className="bg-white p-5 rounded-2xl border border-emerald-200 shadow-sm space-y-3">
          <div className="text-sm font-semibold text-slate-800">
            Bulk Import CSV (one per line: <code>Name,MobileWithCountryCode</code>)
          </div>
          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder={'Rahul Sharma,+919876543210\nPriya Nair,+919811112222'}
            className="w-full p-3 rounded-xl border border-slate-300 text-sm font-mono"
          />
          <div className="flex gap-2">
            <button
              onClick={handleCsvImport}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
            >
              Import Rows
            </button>
            <button
              onClick={() => setShowCsv(false)}
              className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search participants by name or mobile..."
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm"
        />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Participant</th>
              <th className="px-4 py-3">Scratch</th>
              <th className="px-4 py-3">Gift</th>
              <th className="px-4 py-3">Invitation</th>
              <th className="px-4 py-3">WhatsApp Actions</th>
              <th className="px-4 py-3 text-right">Manage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  Loading...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                  No participants found.
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-500">+{p.mobile}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                        p.scratchStatus === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {p.scratchStatus === 'completed' ? 'Revealed' : 'Pending'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="capitalize text-xs font-medium text-slate-700">
                      {p.giftStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => handleMarkSent(p)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                        p.invitationStatus === 'marked_as_sent'
                          ? 'bg-emerald-100 text-emerald-800'
                          : p.invitationStatus === 'whatsapp_opened'
                          ? 'bg-blue-100 text-blue-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                      title="Click to toggle Marked as Sent"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      {p.invitationStatus === 'marked_as_sent'
                        ? 'Marked as Sent'
                        : p.invitationStatus === 'whatsapp_opened'
                        ? 'WhatsApp Opened'
                        : 'Not Sent'}
                    </button>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        onClick={() => handleSendWhatsApp(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Send className="w-3 h-3" />
                        SEND WHATSAPP
                      </button>
                      <button
                        onClick={() => handleCopyPin(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        COPY PIN
                      </button>
                      <button
                        onClick={() => handleCopyInvitation(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        COPY INVITATION
                      </button>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditing(p);
                          setEditName(p.name);
                          setEditMobile(p.mobile);
                        }}
                        title="Edit"
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleResetPin(p)}
                        title="Reset PIN"
                        className="p-1.5 rounded-lg hover:bg-amber-50 text-amber-700 cursor-pointer"
                      >
                        <KeyRound className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleResetScratch(p)}
                        title="Reset Scratch"
                        className="p-1.5 rounded-lg hover:bg-blue-50 text-blue-700 cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(p)}
                        title="Delete"
                        className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl p-6 max-w-md w-full space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Edit Participant</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Mobile</label>
              <input
                type="text"
                value={editMobile}
                onChange={(e) => setEditMobile(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveEdit}
                className="px-4 py-2 rounded-xl bg-red-700 text-white text-sm font-semibold cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
