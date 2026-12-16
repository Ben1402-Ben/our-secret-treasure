import { useState } from 'react';
import {
  Anchor,
  BookOpen,
  Briefcase,
  Compass,
  LogOut,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { isSoundMuted, playBrassClick, setSoundMuted } from '../../lib/sound';
import type { RealtimeStatus } from '../../hooks/useGameRealtime';

export type WorldSceneMode = 'cabin' | 'map';
export type DrawerMode = 'none' | 'journal' | 'satchel';

interface CompassNavDockProps {
  activeScene: WorldSceneMode;
  activeDrawer: DrawerMode;
  unreadWhispers: number;
  collectedFragments: number;
  realtimeStatus: RealtimeStatus;
  onSelectScene: (scene: WorldSceneMode) => void;
  onToggleDrawer: (drawer: Exclude<DrawerMode, 'none'>) => void;
  onSignOut: () => void;
}

export function CompassNavDock({
  activeScene,
  activeDrawer,
  unreadWhispers,
  collectedFragments,
  realtimeStatus,
  onSelectScene,
  onToggleDrawer,
  onSignOut,
}: CompassNavDockProps) {
  const [muted, setMuted] = useState<boolean>(() => isSoundMuted());

  function toggleMute() {
    const next = !muted;
    setSoundMuted(next);
    setMuted(next);
    if (!next) {
      playBrassClick();
    }
  }

  return (
    <>
      {/* Minimal Discreet Top-Right Corner Controls (Does Not Dominate Screen) */}
      <div className="fixed top-3.5 right-3.5 z-40 flex items-center gap-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-full bg-[#061017]/80 border border-[#c49746]/35 px-2.5 py-1.5 text-[11px] text-[#e3c178]"
          title={`Compass link: ${realtimeStatus}`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              realtimeStatus === 'connected' ? 'bg-[#52c784]' : 'bg-[#e59e40]'
            }`}
          />
          <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider">
            {realtimeStatus === 'connected' ? 'Synced' : 'Linking'}
          </span>
        </span>

        <button
          type="button"
          onClick={toggleMute}
          className="rounded-full bg-[#061017]/80 border border-[#c49746]/35 p-2 text-[#e3c178] hover:border-[#f4e2b0] transition-colors cursor-pointer"
          aria-label={muted ? 'Enable discovery sounds' : 'Mute discovery sounds'}
          title={muted ? 'Unmute sounds' : 'Mute sounds'}
        >
          {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>

        <button
          id="player-signout-btn"
          type="button"
          onClick={onSignOut}
          className="rounded-full bg-[#061017]/80 border border-[#c49746]/35 p-2 text-[#e3c178] hover:border-[#f4e2b0] transition-colors cursor-pointer"
          aria-label="Leave cabin and sign out"
          title="Sign out"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>

      {/* Immersive Bottom Floating Compass Navigation Dock */}
      <nav
        aria-label="Voyage Navigation"
        className="fixed bottom-3.5 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-24px)] max-w-sm"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="timber-dock rounded-full px-2.5 py-1.5 flex items-center justify-between gap-1">
          {/* Cabin */}
          <button
            id="nav-cabin-btn"
            type="button"
            onClick={() => {
              playBrassClick();
              onSelectScene('cabin');
            }}
            className={`flex-1 rounded-full py-2 px-2 flex flex-col items-center gap-0.5 text-[10px] uppercase tracking-[0.14em] transition-colors cursor-pointer ${
              activeScene === 'cabin' && activeDrawer === 'none'
                ? 'bg-[#c49746]/25 text-[#f6c46d]'
                : 'text-[#e7d5b5]/75 hover:text-[#faf4e6]'
            }`}
          >
            <Anchor className="w-4 h-4" />
            <span>Cabin</span>
          </button>

          {/* World Map — Primary Compass Medallion */}
          <button
            id="nav-world-map-btn"
            type="button"
            onClick={() => {
              playBrassClick();
              onSelectScene('map');
            }}
            className={`relative -mt-4 rounded-full w-16 h-16 flex flex-col items-center justify-center border-2 transition-transform active:scale-95 cursor-pointer shrink-0 ${
              activeScene === 'map' && activeDrawer === 'none'
                ? 'bg-gradient-to-b from-[#dfb86b] to-[#8c6725] border-[#faf4e6] text-[#1a1109] shadow-[0_0_24px_rgba(246,196,109,0.55)]'
                : 'bg-gradient-to-b from-[#2c1d11] to-[#140d07] border-[#c49746] text-[#f4e2b0] shadow-[0_10px_24px_rgba(0,0,0,0.75)]'
            }`}
          >
            <Compass className="w-6 h-6" />
            <span className="text-[9px] uppercase tracking-[0.14em] font-bold mt-0.5">
              Chart
            </span>
          </button>

          {/* Journal (Memories & Live Whispers) */}
          <button
            id="nav-journal-btn"
            type="button"
            onClick={() => {
              playBrassClick();
              onToggleDrawer('journal');
            }}
            className={`relative flex-1 rounded-full py-2 px-2 flex flex-col items-center gap-0.5 text-[10px] uppercase tracking-[0.14em] transition-colors cursor-pointer ${
              activeDrawer === 'journal'
                ? 'bg-[#c49746]/25 text-[#f6c46d]'
                : 'text-[#e7d5b5]/75 hover:text-[#faf4e6]'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>Journal</span>
            {unreadWhispers > 0 && (
              <span className="absolute top-1 right-3 w-2.5 h-2.5 rounded-full bg-[#b2343d] ring-2 ring-[#24170e]" />
            )}
          </button>

          {/* Satchel (Inventory & Fragments) */}
          <button
            id="nav-satchel-btn"
            type="button"
            onClick={() => {
              playBrassClick();
              onToggleDrawer('satchel');
            }}
            className={`relative flex-1 rounded-full py-2 px-2 flex flex-col items-center gap-0.5 text-[10px] uppercase tracking-[0.14em] transition-colors cursor-pointer ${
              activeDrawer === 'satchel'
                ? 'bg-[#c49746]/25 text-[#f6c46d]'
                : 'text-[#e7d5b5]/75 hover:text-[#faf4e6]'
            }`}
          >
            <Briefcase className="w-4 h-4" />
            <span>Satchel</span>
            <span className="absolute top-0.5 right-2 font-mono text-[9px] px-1 rounded-full bg-[#132d3b] text-[#f4e2b0] border border-[#c49746]/45">
              {collectedFragments}/3
            </span>
          </button>
        </div>
      </nav>
    </>
  );
}
