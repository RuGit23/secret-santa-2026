import React, { useEffect, useState } from 'react';
import { RotateCcw, RefreshCw, Trash2, Save, KeyRound } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../components/Toast';

export function AdminSettings() {
  const [eventName, setEventName] = useState('');
  const [slug, setSlug] = useState('');
  const [welcomeMessage, setWelcomeMessage] = useState('');
  const [adminWhatsappNumber, setAdminWhatsappNumber] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [clearPassword, setClearPassword] = useState('');

  const { showToast } = useToast();

  useEffect(() => {
    api.get('/admin/dashboard').then((res) => {
      const ev = res.data.event;
      setEventName(ev.name);
      setSlug(ev.slug);
      setWelcomeMessage(ev.welcomeMessage);
      setAdminWhatsappNumber(ev.adminWhatsappNumber || '');
      setIsActive(ev.isActive);
    });
  }, []);

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.put('/admin/event', {
        name: eventName,
        slug,
        welcomeMessage,
        adminWhatsappNumber,
        isActive,
      });
      showToast('Event settings saved', 'success');
    } catch {
      showToast('Failed to save event settings', 'error');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/admin/change-password', { currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      showToast('Admin password updated', 'success');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to change password';
      showToast(msg, 'error');
    }
  };

  const handleResetAllScratch = async () => {
    if (
      !window.confirm(
        'Reset scratch status for ALL participants? Assignments, PINs, and gift statuses will be preserved.'
      )
    ) {
      return;
    }
    try {
      await api.post('/admin/scratch/reset-all');
      showToast('All scratch statuses reset', 'success');
    } catch {
      showToast('Failed to reset scratch statuses', 'error');
    }
  };

  const handleRegenerateAll = async () => {
    if (
      !window.confirm(
        'Regenerate ALL Secret Santa assignments? This will reset all scratch and gift statuses.'
      )
    ) {
      return;
    }
    try {
      await api.post('/admin/assignments/regenerate');
      showToast('All assignments regenerated', 'success');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to regenerate';
      showToast(msg, 'error');
    }
  };

  const handleClearAllData = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !window.confirm(
        'DANGER: This will permanently delete ALL participants, assignments, scratch records, and gift records (admin account is preserved). Continue?'
      )
    ) {
      return;
    }
    try {
      await api.post('/admin/data/clear', { password: clearPassword });
      setClearPassword('');
      showToast('All event data cleared (backup created)', 'success');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to clear data';
      showToast(msg, 'error');
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <h1 className="text-2xl font-bold text-slate-900">Reset & Settings</h1>

      {/* Event Settings */}
      <form
        onSubmit={handleSaveEvent}
        className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4"
      >
        <h2 className="text-lg font-bold text-slate-900">Event Configuration</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Event Name</label>
            <input
              type="text"
              value={eventName}
              onChange={(e) => setEventName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Public Slug</label>
            <input
              type="text"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Welcome Message</label>
          <textarea
            rows={2}
            value={welcomeMessage}
            onChange={(e) => setWelcomeMessage(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Your Admin WhatsApp Number (Sender)
          </label>
          <input
            type="text"
            value={adminWhatsappNumber}
            onChange={(e) => setAdminWhatsappNumber(e.target.value)}
            placeholder="e.g. +919876543210"
            className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <p className="text-xs text-slate-500 mt-1">
            Note: WhatsApp Click-to-Chat opens your logged-in WhatsApp Web/App, so all invitations are sent from your own number.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(e) => setIsActive(e.target.checked)}
          />
          Event is Active (public link open)
        </label>
        <div>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            Save Event Settings
          </button>
        </div>
      </form>

      {/* Change Password */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm space-y-4"
      >
        <h2 className="text-lg font-bold text-slate-900">Change Admin Password</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <input
            type="password"
            required
            placeholder="Current Password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="New Password (min 8 chars)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
          />
        </div>
        <button
          type="submit"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-sm font-semibold cursor-pointer"
        >
          <KeyRound className="w-4 h-4" />
          Update Password
        </button>
      </form>

      {/* Reset & Data Management */}
      <div className="bg-white p-6 rounded-2xl border border-red-200 shadow-sm space-y-4">
        <h2 className="text-lg font-bold text-red-800">Reset & Data Management</h2>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={handleResetAllScratch}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 text-sm font-semibold cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset All Scratch
          </button>
          <button
            onClick={handleRegenerateAll}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-semibold cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Regenerate All Assignments
          </button>
        </div>

        <form onSubmit={handleClearAllData} className="pt-4 border-t border-red-100 space-y-3">
          <div className="text-sm font-semibold text-red-700">
            Clear All Event Data (requires admin password)
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="password"
              required
              placeholder="Enter admin password to confirm"
              value={clearPassword}
              onChange={(e) => setClearPassword(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-red-300 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-semibold cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Clear All Event Data
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
