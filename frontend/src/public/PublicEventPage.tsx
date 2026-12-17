import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Gift, Search, KeyRound, CheckCircle2, LogOut, Sparkles } from 'lucide-react';
import { api } from '../services/api';
import { useToast } from '../components/Toast';
import { ScratchCard } from '../components/ScratchCard';

interface PublicEvent {
  slug: string;
  name: string;
  welcomeMessage: string;
  isActive: boolean;
  assignmentsGenerated: boolean;
}

interface NameMatch {
  id: string;
  name: string;
}

interface MyAssignmentState {
  id: string;
  name: string;
  scratchStatus: 'pending' | 'completed';
  revealedAt: string | null;
  giftStatus: 'pending' | 'submitted' | 'received';
  giftSubmittedAt: string | null;
  assignedToName: string | null;
}

export function PublicEventPage() {
  const { slug = 'christmas2026' } = useParams();
  const { showToast } = useToast();

  const [event, setEvent] = useState<PublicEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Search & Verify state
  const [query, setQuery] = useState('');
  const [matches, setMatches] = useState<NameMatch[]>([]);
  const [suggestions, setSuggestions] = useState<NameMatch[]>([]);
  const [searchMessage, setSearchMessage] = useState('');
  const [selectedParticipant, setSelectedParticipant] = useState<NameMatch | null>(null);
  const [pin, setPin] = useState('');
  const [verifying, setVerifying] = useState(false);

  // Authenticated participant state
  const [myData, setMyData] = useState<MyAssignmentState | null>(null);

  const loadMyAssignment = async () => {
    try {
      const res = await api.get('/public/my-assignment');
      setMyData(res.data.participant);
    } catch {
      setMyData(null);
    }
  };

  useEffect(() => {
    let active = true;
    api
      .get(`/public/events/${slug}`)
      .then((res) => {
        if (!active) return;
        setEvent(res.data.event);
        return loadMyAssignment();
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setMatches([]);
      setSuggestions([]);
      setSearchMessage('');
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.get(`/public/events/${slug}/participants/search`, {
          params: { q: trimmed },
        });
        setMatches(res.data.matches || []);
        setSuggestions(res.data.suggestions || []);
        setSearchMessage(res.data.message || '');
      } catch {
        // Ignore transient search errors
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [query, slug]);

  const handleVerifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedParticipant) return;
    setVerifying(true);
    try {
      await api.post(`/public/events/${slug}/verify`, {
        participantId: selectedParticipant.id,
        pin,
      });
      setPin('');
      await loadMyAssignment();
      showToast('Verified! Welcome to Secret Santa!', 'success');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Verification failed';
      showToast(msg, 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleReveal = async () => {
    try {
      const res = await api.post('/public/my-assignment/reveal');
      setMyData((prev) =>
        prev
          ? {
              ...prev,
              scratchStatus: 'completed',
              revealedAt: res.data.revealedAt,
              assignedToName: res.data.assignedToName,
            }
          : prev
      );
      showToast('Your Secret Santa match is revealed!', 'success');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Could not reveal assignment';
      showToast(msg, 'error');
    }
  };

  const handleSubmitGift = async () => {
    if (!window.confirm('Confirm that you have submitted your Secret Santa gift?')) {
      return;
    }
    try {
      const res = await api.post('/public/my-gift/submit');
      setMyData((prev) =>
        prev
          ? {
              ...prev,
              giftStatus: res.data.giftStatus,
              giftSubmittedAt: res.data.giftSubmittedAt,
            }
          : prev
      );
      showToast('Gift marked as submitted! Thank you!', 'success');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        'Failed to submit gift';
      showToast(msg, 'error');
    }
  };

  const handleLogout = async () => {
    await api.post('/public/logout');
    setMyData(null);
    setSelectedParticipant(null);
    setQuery('');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#14532d] flex items-center justify-center text-amber-200 font-semibold">
        Loading Secret Santa...
      </div>
    );
  }

  if (notFound || !event) {
    return (
      <div className="min-h-screen bg-[#14532d] flex items-center justify-center p-4 text-center text-white">
        <div className="max-w-md bg-white/10 backdrop-blur rounded-2xl p-8 border border-white/20">
          <h1 className="text-2xl font-bold mb-2">Event Not Found</h1>
          <p className="text-emerald-100 text-sm">
            Please check your Secret Santa invitation link or contact your event administrator.
          </p>
        </div>
      </div>
    );
  }

  if (!event.isActive) {
    return (
      <div className="min-h-screen bg-[#14532d] flex items-center justify-center p-4 text-center text-white">
        <div className="max-w-md bg-white/10 backdrop-blur rounded-2xl p-8 border border-white/20">
          <h1 className="text-2xl font-bold mb-2">{event.name}</h1>
          <p className="text-amber-200 text-sm">This Secret Santa event is currently closed.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#7f1d1d] via-[#14532d] to-[#0f291e] py-10 px-4">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Header */}
        <div className="text-center text-white space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-400 text-red-900 shadow-lg animate-float-slow">
            <Gift className="w-7 h-7" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">{event.name}</h1>
          <p className="text-sm text-emerald-100 max-w-md mx-auto">{event.welcomeMessage}</p>
        </div>

        {/* Main Card */}
        <div className="bg-[#fdfaf5] rounded-3xl shadow-2xl border border-amber-200/70 p-6 sm:p-8">
          {!myData ? (
            <div className="space-y-6">
              {!selectedParticipant ? (
                <div className="space-y-4">
                  <label className="block text-sm font-bold text-slate-800">
                    Find Your Name
                  </label>
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Type your name..."
                      className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                  </div>

                  {matches.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-500 uppercase">
                        Select your name
                      </div>
                      <div className="grid gap-2">
                        {matches.map((m) => (
                          <button
                            key={m.id}
                            onClick={() => setSelectedParticipant(m)}
                            className="w-full text-left px-4 py-3 rounded-xl border border-slate-200 hover:border-red-500 hover:bg-red-50/50 font-semibold text-slate-800 transition cursor-pointer"
                          >
                            {m.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {query.trim() && matches.length === 0 && (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900 space-y-2">
                      <p className="font-semibold">{searchMessage}</p>
                      {suggestions.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {suggestions.map((s) => (
                            <button
                              key={s.id}
                              onClick={() => setSelectedParticipant(s)}
                              className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-xs font-semibold cursor-pointer"
                            >
                              {s.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleVerifyPin} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs text-slate-500">Selected Participant</div>
                      <div className="text-lg font-bold text-slate-900">
                        {selectedParticipant.name}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedParticipant(null);
                        setPin('');
                      }}
                      className="text-xs text-red-700 font-semibold hover:underline cursor-pointer"
                    >
                      Change Name
                    </button>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">
                      Enter Your 6-Digit Private PIN
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      required
                      value={pin}
                      onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="••••••"
                      className="w-full px-4 py-3 rounded-xl border border-slate-300 bg-white text-center text-xl tracking-[0.4em] font-mono focus:outline-none focus:ring-2 focus:ring-red-600"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={verifying || pin.length !== 6}
                    className="w-full py-3 rounded-xl bg-red-700 hover:bg-red-800 text-white font-semibold shadow-md transition flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    {verifying ? 'Verifying...' : 'Verify PIN & Continue'}
                  </button>
                </form>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div>
                  <div className="text-xs text-slate-500">Welcome,</div>
                  <div className="font-bold text-slate-900">{myData.name}</div>
                </div>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-700 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Switch User
                </button>
              </div>

              {!event.assignmentsGenerated ? (
                <div className="text-center py-8 space-y-2">
                  <Sparkles className="w-8 h-8 text-amber-500 mx-auto" />
                  <p className="font-semibold text-slate-800">
                    Assignments have not been generated yet!
                  </p>
                  <p className="text-xs text-slate-500">
                    Please check back once the event organizer generates the Secret Santa matches.
                  </p>
                </div>
              ) : (
                <>
                  {myData.scratchStatus === 'completed' && (
                    <div className="text-center text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl py-2 px-3">
                      You have already opened your Secret Santa chit!
                    </div>
                  )}

                  <ScratchCard
                    assignedName={myData.assignedToName}
                    alreadyRevealed={myData.scratchStatus === 'completed'}
                    onScratchComplete={handleReveal}
                  />

                  {myData.scratchStatus === 'completed' && (
                    <div className="pt-4 border-t border-slate-200 text-center space-y-3">
                      <p className="text-sm font-semibold text-slate-800">
                        Your assigned person is:{' '}
                        <span className="text-red-700 font-bold">{myData.assignedToName}</span>
                      </p>

                      {myData.giftStatus === 'pending' ? (
                        <div className="space-y-2">
                          <p className="text-xs text-slate-600">Have you submitted your gift?</p>
                          <button
                            onClick={handleSubmitGift}
                            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold shadow cursor-pointer"
                          >
                            <Gift className="w-4 h-4" />
                            MARK GIFT AS SUBMITTED
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-100 text-emerald-800 text-sm font-semibold">
                          <CheckCircle2 className="w-4 h-4" />
                          Gift Status: {myData.giftStatus.toUpperCase()}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
