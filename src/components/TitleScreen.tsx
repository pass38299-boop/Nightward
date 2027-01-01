import { useState } from 'react';
import { SlidersHorizontal, Users, Play, Volume2, VolumeX, ShoppingBag, Pencil, Check } from 'lucide-react';
import { MAP_ART_URLS } from '../client/mapAssets';
import { MAP_DEFINITIONS, MAP_ORDER } from '../shared/maps';
import type { MapId } from '../shared/types';
import { CREATOR_PHOTO_URL } from './SplashScreen';

interface TitleScreenProps {
  selectedMapId: MapId;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  level: number;
  credits: number;
  onSelectMap: (id: MapId) => void;
  onQuickPlay: () => void;
  onOpenLobby: () => void;
  onOpenStore: () => void;
  onOpenSettings: () => void;
  muted: boolean;
  onToggleMute: () => void;
}

export function TitleScreen({
  selectedMapId,
  playerName,
  onPlayerNameChange,
  level,
  credits,
  onSelectMap,
  onQuickPlay,
  onOpenLobby,
  onOpenStore,
  onOpenSettings,
  muted,
  onToggleMute,
}: TitleScreenProps) {
  const map = MAP_DEFINITIONS[selectedMapId];
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(playerName);

  const commitName = () => {
    const clean = draftName.trim().slice(0, 18);
    if (clean) onPlayerNameChange(clean);
    else setDraftName(playerName);
    setEditingName(false);
  };

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8 pointer-events-none">
      {/* Subtle dark atmospheric scrim so title stays razor-legible over live 3D corridor */}
      <div
        className="absolute inset-0 -z-10"
        style={{
          background:
            'linear-gradient(90deg, rgba(5,8,10,0.88) 0%, rgba(5,8,10,0.48) 46%, rgba(5,8,10,0.22) 100%)',
        }}
      />

      {/* Top row: Creator credit + subtle audio/settings Liquid Glass triggers */}
      <div className="flex items-center justify-between pointer-events-auto">
        <div className="liquid-glass-hud flex items-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-4 text-xs text-[#d6e0e7]">
          <img
            src={CREATOR_PHOTO_URL}
            alt="VAMSI G"
            referrerPolicy="no-referrer"
            className="h-7 w-7 rounded-full object-cover object-top border border-white/35"
          />
          <span>
            Created by <strong className="font-semibold text-white">VAMSI G</strong>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onOpenStore}
            className="liquid-glass-btn flex h-10 items-center gap-2 rounded-full px-3.5 text-xs font-medium text-[#edf3f7] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="h-3.5 w-3.5 text-[#f5c86b]" />
            <span>Store</span>
            <span className="font-mono-tabular text-[11px] text-[#f5c86b]">{credits}</span>
          </button>
          <button
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="liquid-glass-btn flex h-10 w-10 items-center justify-center rounded-full text-[#e8f0f5] transition-all cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={onOpenSettings}
            className="liquid-glass-btn flex h-10 items-center gap-2 rounded-full px-4 text-xs font-medium text-[#edf3f7] transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Graphics & Controls</span>
          </button>
        </div>
      </div>

      {/* Center-Left Lockup over negative space */}
      <div className="max-w-xl pointer-events-auto my-auto py-2 sm:py-4">
        {/* Bespoke inline SVG Title Lockup */}
        <svg
          viewBox="0 0 420 96"
          className="w-64 sm:w-[400px] max-w-full h-auto mb-2 sm:mb-3"
          role="img"
          aria-label="NIGHTWARD"
        >
          <defs>
            <linearGradient id="nw-metal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f4f8fa" />
              <stop offset="62%" stopColor="#b8c8cf" />
              <stop offset="100%" stopColor="#586a73" />
            </linearGradient>
          </defs>
          {/* Minimal architectural slit crosshair mark */}
          <rect x="0" y="18" width="4" height="58" fill="#d93b3f" />
          <line x1="0" y1="86" x2="178" y2="86" stroke="#3c4c54" strokeWidth="1" />
          <text
            x="18"
            y="68"
            fill="url(#nw-metal)"
            fontFamily="Barlow Condensed, sans-serif"
            fontWeight="700"
            fontSize="68"
            letterSpacing="8"
          >
            NIGHTWARD
          </text>
        </svg>

        <p className="text-xs sm:text-base text-[#b8c4cc] max-w-md leading-relaxed mb-3 sm:mb-5">
          Enter <strong className="text-white font-semibold">{map.name}</strong> —{' '}
          {map.objectiveLabel.toLowerCase()}, stun{' '}
          <span className="text-[#f08b8e]">{map.entity.name}</span> with your UV flash, and
          extract alive with your squad.
        </p>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          {editingName ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                commitName();
              }}
              className="liquid-glass-hud flex items-center gap-1.5 rounded-full py-1 pl-3 pr-1.5"
            >
              <input
                type="text"
                autoFocus
                maxLength={18}
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                onBlur={commitName}
                placeholder="Enter player name"
                aria-label="Edit player name"
                className="w-36 bg-transparent text-xs font-semibold text-white outline-none placeholder:text-white/40"
              />
              <button
                type="submit"
                aria-label="Save name"
                onMouseDown={(e) => e.preventDefault()}
                className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/80 text-white cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
              </button>
            </form>
          ) : (
            <button
              onClick={() => {
                setDraftName(playerName);
                setEditingName(true);
              }}
              aria-label="Edit player name"
              className="liquid-glass-hud group flex items-center gap-2 rounded-full py-1.5 pl-3 pr-2.5 text-xs text-[#d6e0e7] hover:border-white/40 cursor-pointer"
            >
              <span className="font-semibold text-white">{playerName}</span>
              <span className="font-mono-tabular font-semibold text-[#f5c86b]">LV {level}</span>
              <Pencil className="h-3 w-3 text-[#9fb0bc] group-hover:text-white transition-colors" />
            </button>
          )}
          <span className="font-mono-tabular text-[10px] tracking-wider uppercase text-[#7f929f]">
            UE5-Style Volumetric PBR
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 mb-2 sm:mb-4">
          <button
            onClick={onQuickPlay}
            className="liquid-glass-primary glass-sheen flex h-12 sm:h-13 items-center gap-2.5 rounded-full px-8 text-sm sm:text-base font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            <span>Play Solo</span>
          </button>

          <button
            onClick={onOpenLobby}
            className="liquid-glass-btn flex h-12 sm:h-13 items-center gap-2.5 rounded-full px-7 text-sm sm:text-base font-medium text-[#f2f7fa] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Users className="h-4 w-4" />
            <span>Multiplayer Lobby</span>
          </button>
        </div>

        <p className="hidden md:block text-xs text-[#8a98a1] tracking-wide">
          WASD Move · Mouse Look · Shift Sprint · C Crouch · F Light · Q UV Flash · E Interact · Esc Pause
        </p>
      </div>

      {/* Bottom: compact 6-map selector strip with generated photorealistic key art */}
      <div className="pointer-events-auto">
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 max-w-4xl">
          {MAP_ORDER.map((id) => {
            const def = MAP_DEFINITIONS[id];
            const active = id === selectedMapId;
            return (
              <button
                key={id}
                onClick={() => onSelectMap(id)}
                className={`group relative overflow-hidden rounded-2xl border text-left transition-all cursor-pointer ${
                  active
                    ? 'border-white/60 ring-1 ring-[#e04c50]/80 shadow-[0_8px_24px_rgba(201,52,56,0.3)]'
                    : 'border-white/18 opacity-85 hover:opacity-100 hover:border-white/40'
                }`}
              >
                <div className="relative h-14 sm:h-16 w-full overflow-hidden bg-[#10161c]">
                  <img
                    src={MAP_ART_URLS[id]}
                    alt={`${def.name} — ${def.location}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
                  <div className="absolute bottom-1 left-2 right-1">
                    <div className="truncate text-[11px] font-semibold text-white leading-tight">
                      {def.name}
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
