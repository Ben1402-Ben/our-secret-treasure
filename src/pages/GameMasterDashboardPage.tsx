import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import {
  Check,
  Copy,
  Database,
  Edit3,
  Eye,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Pause,
  Play,
  Radio,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/auth-context';
import { useGameRealtime } from '../hooks/useGameRealtime';
import { supabase } from '../lib/supabase';
import { BrassCompassBadge } from '../components/vintage/BrassCompassBadge';
import { OrnamentalDivider } from '../components/vintage/OrnamentalDivider';
import { GmContentManager } from '../components/gm/GmContentManager';
import { ContentStudio } from '../components/gm/ContentStudio';
import type { DispatchType, SessionStatus } from '../types/database';

export function GameMasterDashboardPage() {
  const { profile, signOut } = useAuth();
  const {
    session,
    secrets,
    treasureLocations,
    chapters,
    puzzles,
    fragments,
    dispatches,
    finalInvitation,
    loading,
    error,
    realtimeStatus,
    refresh,
  } = useGameRealtime('game_master');

  const [activeTab, setActiveTab] = useState<'studio' | 'live' | 'content'>('studio');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const [dispatchTitle, setDispatchTitle] = useState('');
  const [dispatchMessage, setDispatchMessage] = useState('');
  const [dispatchType, setDispatchType] = useState<DispatchType>('whisper');

  const privateUrl = secrets?.private_slug
    ? `${window.location.origin}/hunt/${secrets.private_slug}`
    : '';

  async function handleCopyPrivateUrl() {
    if (!privateUrl) return;
    try {
      await navigator.clipboard.writeText(privateUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      setActionFeedback(`Private URL: ${privateUrl}`);
    }
  }

  async function handleSessionStatus(nextStatus: SessionStatus) {
    if (!session) return;
    setBusyAction(nextStatus);
    setActionFeedback(null);

    const { error: rpcError } = await supabase.rpc('gm_update_session_status', {
      p_session_id: session.id,
      p_new_status: nextStatus,
    });

    setBusyAction(null);
    if (rpcError) {
      setActionFeedback(`Error updating status: ${rpcError.message}`);
      return;
    }

    setActionFeedback(`Expedition status transitioned to "${nextStatus}" and broadcast live.`);
    await refresh();
  }

  async function handleToggleHints() {
    if (!session) return;
    setBusyAction('hints');
    const { error: updateErr } = await supabase
      .from('game_sessions')
      .update({ hints_enabled: !session.hints_enabled })
      .eq('id', session.id);

    setBusyAction(null);
    if (updateErr) {
      setActionFeedback(`Failed to toggle hints: ${updateErr.message}`);
    } else {
      setActionFeedback(
        `Three-tier hints ${!session.hints_enabled ? 'enabled' : 'paused'} for Mie.`
      );
      await refresh();
    }
  }

  async function handleSendDispatch(e: FormEvent) {
    e.preventDefault();
    if (!session || !dispatchTitle.trim() || !dispatchMessage.trim()) return;

    setBusyAction('dispatch');
    setActionFeedback(null);

    const { error: rpcError } = await supabase.rpc('gm_send_dispatch', {
      p_session_id: session.id,
      p_title: dispatchTitle.trim(),
      p_message: dispatchMessage.trim(),
      p_type: dispatchType,
    });

    setBusyAction(null);
    if (rpcError) {
      setActionFeedback(`Failed to send dispatch: ${rpcError.message}`);
      return;
    }

    setDispatchTitle('');
    setDispatchMessage('');
    setActionFeedback('Live whisper dispatched to Mie via Supabase Realtime.');
    await refresh();
  }

  if (loading) {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center px-6">
        <BrassCompassBadge size="md" bearing={280} />
        <p className="mt-5 font-display text-2xl text-[#e2c27a]">
          Loading Cartographer&apos;s Command Ledger…
        </p>
      </div>
    );
  }

  if (error || !session) {
    return (
      <div className="min-h-dvh flex items-center justify-center px-4">
        <div className="velvet-panel rounded-xl p-6 max-w-md w-full text-center">
          <h1 className="text-2xl font-semibold text-[#f4ebda]">
            Ledger Connection Error
          </h1>
          <p className="mt-2 text-sm text-[#f4ebda]/75">
            {error ?? 'No expedition session found in database.'}
          </p>
        </div>
      </div>
    );
  }

  const solvedPuzzles = puzzles.filter((p) => p.status === 'solved').length;
  const collectedFragments = fragments.filter((f) => f.is_collected).length;
  const activeLocation = treasureLocations.find(
    (loc) => loc.id === secrets?.active_treasure_location_id
  );

  return (
    <div className="min-h-dvh pb-14">
      {/* Top Desktop & Mobile GM Command Bar */}
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#0c1913]/92 border-b border-[#c7a052]/25 px-4 sm:px-6 py-3.5">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <BrassCompassBadge
              size="sm"
              bearing={315}
              live={realtimeStatus === 'connected'}
            />
            <div>
              <p className="text-[10px] uppercase tracking-[0.28em] text-[#d4ae60]">
                Game Master Command Ledger • {profile?.display_name}
              </p>
              <h1 className="text-xl sm:text-2xl font-semibold text-[#f4ebda] leading-tight">
                {session.title} — Live Control
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              id="gm-realtime-badge"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#c7a052]/30 bg-[#183226]/80 px-3 py-1.5 text-xs text-[#e2c27a]"
            >
              <Radio
                className={`w-3.5 h-3.5 ${
                  realtimeStatus === 'connected'
                    ? 'text-[#52c784]'
                    : 'text-[#d4ae60]/60'
                }`}
              />
              Realtime: {realtimeStatus}
            </span>

            <button
              onClick={() => void refresh()}
              className="rounded-lg border border-[#c7a052]/30 bg-[#183226]/80 p-2 text-[#e2c27a] hover:border-[#e2c27a]/60 cursor-pointer"
              title="Refresh from PostgreSQL"
              aria-label="Refresh from PostgreSQL"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              id="gm-signout-btn"
              onClick={() => void signOut()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c7a052]/30 bg-[#183226]/80 px-3 py-2 text-xs uppercase tracking-[0.14em] text-[#f4ebda]/90 hover:text-[#f1dfa9] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {actionFeedback && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            role="status"
            className="rounded-lg border border-[#c7a052]/45 bg-[#183226]/90 px-4 py-3 text-sm text-[#f1dfa9] flex items-center justify-between gap-3"
          >
            <span>{actionFeedback}</span>
            <button
              onClick={() => setActionFeedback(null)}
              className="text-xs uppercase tracking-wider text-[#d4ae60] hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </motion.div>
        )}

        {/* Top Telemetry Strip */}
        <section className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {[
            {
              label: 'Session State',
              value: session.status.toUpperCase(),
              accent: true,
              id: 'gm-telemetry-status',
            },
            {
              label: 'Active Chapter',
              value: `Chapter ${session.current_chapter_number} / 3`,
            },
            {
              label: 'Trials Solved',
              value: `${solvedPuzzles} / ${puzzles.length}`,
            },
            {
              label: 'Wrong Attempts',
              value: String(session.total_wrong_attempts),
            },
            {
              label: 'Relocations',
              value: `${session.relocation_count} shifts`,
            },
            {
              label: 'Map Fragments',
              value: `${collectedFragments} / 3`,
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="velvet-panel rounded-xl p-4 border border-[#c7a052]/20"
            >
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#d4ae60]/80">
                {stat.label}
              </p>
              <p
                id={stat.id}
                className={`mt-1.5 font-mono text-lg font-medium ${
                  stat.accent ? 'text-[#f1dfa9]' : 'text-[#f4ebda]'
                }`}
              >
                {stat.value}
              </p>
            </div>
          ))}
        </section>

        {/* GM Workspace Switcher */}
        <nav
          className="flex flex-wrap items-center gap-2 border-b border-[#c7a052]/20 pb-3"
          aria-label="Game Master Sections"
        >
          <button
            id="gm-tab-studio"
            type="button"
            onClick={() => setActiveTab('studio')}
            className={`rounded-lg px-4 py-2 text-xs uppercase tracking-[0.16em] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              activeTab === 'studio'
                ? 'btn-brass'
                : 'border border-[#c7a052]/30 bg-[#0c1913]/80 text-[#e2c27a] hover:border-[#e2c27a]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Content Studio
          </button>
          <button
            id="gm-tab-live"
            type="button"
            onClick={() => setActiveTab('live')}
            className={`rounded-lg px-4 py-2 text-xs uppercase tracking-[0.16em] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              activeTab === 'live'
                ? 'btn-brass'
                : 'border border-[#c7a052]/30 bg-[#0c1913]/80 text-[#e2c27a] hover:border-[#e2c27a]'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            Session &amp; Progress
          </button>
          <button
            id="gm-tab-content"
            type="button"
            onClick={() => setActiveTab('content')}
            className={`rounded-lg px-4 py-2 text-xs uppercase tracking-[0.16em] font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              activeTab === 'content'
                ? 'btn-brass'
                : 'border border-[#c7a052]/30 bg-[#0c1913]/80 text-[#e2c27a] hover:border-[#e2c27a]'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5" />
            Legacy Text Editor
          </button>
        </nav>

        {activeTab === 'studio' ? (
          <ContentStudio
            sessionId={session.id}
            sessionStatus={session.status}
            onPublished={async () => {
              await refresh();
            }}
          />
        ) : activeTab === 'content' ? (
          <GmContentManager
            chapters={chapters}
            puzzles={puzzles}
            onSaved={async (msg) => {
              setActionFeedback(msg);
              await refresh();
            }}
          />
        ) : (
        /* Primary 2-Column Command Grid */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column (7 cols): Session Controls + Live Dispatch */}
          <div className="lg:col-span-7 space-y-6">
            {/* Session Lifecycle & Private URL Card */}
            <section className="velvet-panel rounded-xl p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.24em] text-[#d4ae60]">
                    Real-Time Expedition Controls
                  </p>
                  <h2 className="text-2xl font-semibold text-[#f4ebda]">
                    Session State &amp; Private Access
                  </h2>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#3ea66b]/40 bg-[#224435]/70 px-3 py-1 text-xs text-[#a9e4c3]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Role: game_master
                </span>
              </div>

              <OrnamentalDivider tone="gold" />

              {/* Control Buttons */}
              <div className="flex flex-wrap gap-2.5">
                {session.status !== 'active' && (
                  <button
                    id="gm-start-btn"
                    onClick={() => void handleSessionStatus('active')}
                    disabled={busyAction !== null}
                    className="btn-brass rounded-lg px-4 py-2.5 font-display text-base font-bold uppercase tracking-[0.1em] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <Play className="w-4 h-4" />
                    {session.status === 'paused'
                      ? 'Resume Expedition'
                      : 'Break Seal & Start'}
                  </button>
                )}

                {session.status === 'active' && (
                  <button
                    id="gm-pause-btn"
                    onClick={() => void handleSessionStatus('paused')}
                    disabled={busyAction !== null}
                    className="rounded-lg border border-[#c7a052]/50 bg-[#8f6d2e]/25 hover:bg-[#8f6d2e]/40 px-4 py-2.5 font-display text-base font-semibold uppercase tracking-[0.1em] text-[#f1dfa9] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <Pause className="w-4 h-4" />
                    Pause Expedition
                  </button>
                )}

                <button
                  id="gm-toggle-hints-btn"
                  onClick={() => void handleToggleHints()}
                  disabled={busyAction !== null}
                  className="rounded-lg border border-[#c7a052]/35 bg-[#183226]/90 hover:border-[#e2c27a]/65 px-4 py-2.5 text-sm text-[#f4ebda] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4 text-[#d4ae60]" />
                  Hints: {session.hints_enabled ? 'Enabled' : 'Paused'}
                </button>

                <button
                  id="gm-reset-btn"
                  onClick={() => void handleSessionStatus('sealed')}
                  disabled={busyAction !== null}
                  className="rounded-lg border border-[#b2343d]/45 bg-[#761a21]/25 hover:bg-[#761a21]/45 px-4 py-2.5 text-sm text-[#f7d2d5] inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <RotateCcw className="w-4 h-4" />
                  Reset to Sealed
                </button>
              </div>

              {/* Private Player URL Box (GM-only secret slug) */}
              {privateUrl && (
                <div className="mt-5 rounded-lg border border-[#c7a052]/30 bg-[#0c1913]/75 p-4">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] uppercase tracking-[0.2em] text-[#d4ae60] inline-flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5" />
                      Mie&apos;s Private Invitation URL
                    </span>
                    <button
                      onClick={() => void handleCopyPrivateUrl()}
                      className="inline-flex items-center gap-1 text-xs text-[#e2c27a] hover:text-[#faf5ea] cursor-pointer"
                    >
                      {copiedUrl ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#52c784]" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" /> Copy Link
                        </>
                      )}
                    </button>
                  </div>
                  <p className="font-mono text-xs sm:text-sm text-[#f4ebda]/90 break-all">
                    {privateUrl}
                  </p>
                </div>
              )}
            </section>

            {/* Live Whisper Broadcaster */}
            <section className="velvet-panel rounded-xl p-5 sm:p-6">
              <p className="text-[11px] uppercase tracking-[0.24em] text-[#d4ae60]">
                Supabase Realtime Channel
              </p>
              <h2 className="text-2xl font-semibold text-[#f4ebda]">
                Send Live Whisper to Mie
              </h2>

              <form onSubmit={handleSendDispatch} className="mt-4 space-y-3.5">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="gm-dispatch-title"
                      className="block text-xs uppercase tracking-[0.18em] text-[#e2c27a] mb-1"
                    >
                      Dispatch Title
                    </label>
                    <input
                      id="gm-dispatch-title"
                      type="text"
                      value={dispatchTitle}
                      onChange={(e) => setDispatchTitle(e.target.value)}
                      placeholder="e.g., A Subtle Note from the Study"
                      className="input-velvet w-full rounded-lg px-3.5 py-2.5 placeholder:text-[#f4ebda]/35"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="gm-dispatch-type"
                      className="block text-xs uppercase tracking-[0.18em] text-[#e2c27a] mb-1"
                    >
                      Type
                    </label>
                    <select
                      id="gm-dispatch-type"
                      value={dispatchType}
                      onChange={(e) =>
                        setDispatchType(e.target.value as DispatchType)
                      }
                      className="input-velvet w-full rounded-lg px-3 py-2.5"
                    >
                      <option value="whisper">Whisper</option>
                      <option value="hint_grant">Hint Grant</option>
                      <option value="relocation_alert">Relocation Alert</option>
                      <option value="milestone">Milestone</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="gm-dispatch-message"
                    className="block text-xs uppercase tracking-[0.18em] text-[#e2c27a] mb-1"
                  >
                    Message
                  </label>
                  <textarea
                    id="gm-dispatch-message"
                    rows={3}
                    value={dispatchMessage}
                    onChange={(e) => setDispatchMessage(e.target.value)}
                    placeholder="Write an atmospheric clue or encouraging romantic note…"
                    className="input-velvet w-full rounded-lg px-3.5 py-2.5 placeholder:text-[#f4ebda]/35 resize-none"
                  />
                </div>

                <button
                  id="gm-send-dispatch-btn"
                  type="submit"
                  disabled={
                    busyAction === 'dispatch' ||
                    !dispatchTitle.trim() ||
                    !dispatchMessage.trim()
                  }
                  className="btn-wax rounded-lg px-5 py-2.5 font-display text-base font-semibold uppercase tracking-[0.12em] inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  {busyAction === 'dispatch'
                    ? 'Sending…'
                    : 'Broadcast Live Whisper'}
                </button>
              </form>

              {/* Recent Dispatches Log */}
              <div className="mt-5 pt-4 border-t border-[#c7a052]/20 space-y-2.5">
                <p className="text-xs uppercase tracking-[0.2em] text-[#d4ae60]/80">
                  Recent Dispatches ({dispatches.length})
                </p>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {dispatches.slice(0, 6).map((d) => (
                    <div
                      key={d.id}
                      className="rounded-lg bg-[#0c1913]/65 border border-[#c7a052]/18 px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#f4ebda]">
                          {d.title}
                        </span>
                        <span
                          className={`font-mono text-[10px] uppercase ${
                            d.is_read ? 'text-[#52c784]' : 'text-[#d4ae60]'
                          }`}
                        >
                          {d.is_read ? 'Read by Mie' : 'Unread'}
                        </span>
                      </div>
                      <p className="text-[#f4ebda]/75 text-xs mt-1">
                        {d.message}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* Right Column (5 cols): GM-Only Secret Vaults + Chapters Overview */}
          <div className="lg:col-span-5 space-y-6">
            {/* GM-Only Secret Vault (Treasure Relocation & Final Invitation) */}
            <section className="velvet-panel rounded-xl p-5 sm:p-6 border border-[#c7a052]/30">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#e2c27a]" />
                  <h2 className="text-2xl font-semibold text-[#f4ebda]">
                    GM Secret Vault
                  </h2>
                </div>
                <span className="rounded-full bg-[#761a21]/45 border border-[#b2343d]/55 px-2.5 py-0.5 text-[10px] uppercase tracking-[0.16em] text-[#f7d2d5]">
                  RLS Protected
                </span>
              </div>
              <p className="mt-1 text-xs text-[#f4ebda]/65">
                Database Row Level Security blocks Mie from reading these rows until explicitly unlocked.
              </p>

              <OrnamentalDivider tone="gold" />

              {/* Active Treasure Location */}
              <div className="rounded-lg bg-[#0c1913]/75 border border-[#c7a052]/25 p-4">
                <p className="text-[10px] uppercase tracking-[0.22em] text-[#d4ae60] flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5" />
                  Active Treasure Resting Vault ({treasureLocations.length} Configured)
                </p>
                {activeLocation ? (
                  <div className="mt-2 space-y-1">
                    <p className="font-display text-lg font-semibold text-[#f4ebda]">
                      {activeLocation.codename}
                    </p>
                    <p className="font-mono text-xs text-[#e2c27a]">
                      {activeLocation.coordinates_label}
                    </p>
                    <p className="text-xs text-[#f4ebda]/75 pt-1">
                      {activeLocation.secret_location_details}
                    </p>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-[#f4ebda]/60">
                    No active location assigned.
                  </p>
                )}
              </div>

              {/* Secret Final Invitation Preview */}
              <div className="mt-3.5 rounded-lg bg-[#0c1913]/75 border border-[#c7a052]/25 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] uppercase tracking-[0.22em] text-[#d4ae60] flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5" />
                    Secret Date Invitation
                  </p>
                  <span className="font-mono text-[10px] uppercase text-[#f3c9cc]">
                    {session.invitation_unlocked ? 'UNLOCKED' : 'SEALED FROM MIE'}
                  </span>
                </div>
                {finalInvitation && (
                  <div className="mt-2 space-y-1">
                    <p className="font-display text-lg font-semibold text-[#f4ebda]">
                      {finalInvitation.headline}
                    </p>
                    <p className="text-xs text-[#e2c27a]">
                      {finalInvitation.date_time_label} • {finalInvitation.venue_name}
                    </p>
                    <p className="text-xs text-[#f4ebda]/70">
                      {finalInvitation.venue_address}
                    </p>
                  </div>
                )}
              </div>
            </section>

            {/* Database Schema Live Inventory */}
            <section className="velvet-panel rounded-xl p-5 sm:p-6">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#d4ae60]" />
                <h2 className="text-xl font-semibold text-[#f4ebda]">
                  Chapters &amp; Trials Ledger
                </h2>
              </div>

              <div className="mt-4 space-y-3">
                {chapters.map((ch) => {
                  const chPuzzles = puzzles.filter((p) => p.chapter_id === ch.id);
                  return (
                    <div
                      key={ch.id}
                      className="rounded-lg bg-[#0c1913]/65 border border-[#c7a052]/20 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-display text-lg font-semibold text-[#f4ebda]">
                          {ch.roman_numeral}. {ch.title}
                        </p>
                        <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-[#183226] text-[#e2c27a] border border-[#c7a052]/25">
                          {ch.status}
                        </span>
                      </div>
                      <ul className="mt-2 space-y-1">
                        {chPuzzles.map((p) => (
                          <li
                            key={p.id}
                            className="flex items-center justify-between text-xs text-[#f4ebda]/78"
                          >
                            <span className="truncate pr-2">
                              #{p.puzzle_number} {p.title}
                            </span>
                            <span className="font-mono text-[10px] uppercase text-[#c7a052]/80 shrink-0">
                              {p.puzzle_type} • {p.status}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
        )}
      </main>
    </div>
  );
}
