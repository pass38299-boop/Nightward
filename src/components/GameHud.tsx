import {
  BatteryCharging,
  Flashlight,
  Mic,
  MicOff,
  Navigation,
  Pause,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { MAP_DEFINITIONS } from '../shared/maps';
import type { GraphicsSettings, RoomState } from '../shared/types';
import type { HudSnapshot } from '../game/HorrorEngine';

interface GameHudProps {
  room: RoomState;
  youId: string;
  hud: HudSnapshot;
  settings: GraphicsSettings;
  showMobileControls: boolean;
  voiceStatus: 'off' | 'active' | 'denied';
  muted: boolean;
  bannerText: string | null;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onOpenSettings: () => void;
  onPause: () => void;
  onRequestPointerLock: () => void;
}

export function GameHud({
  room,
  youId,
  hud,
  settings,
  showMobileControls,
  voiceStatus,
  muted,
  bannerText,
  onToggleMute,
  onToggleVoice,
  onOpenSettings,
  onPause,
  onRequestPointerLock,
}: GameHudProps) {
  const map = MAP_DEFINITIONS[room.mapId];
  const players = Object.values(room.players);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Screen-space atmospheric horror overlays */}
      <div className="horror-vignette absolute inset-0" />
      {hud.threatLevel > 0.3 && (
        <div
          className="danger-vignette absolute inset-0"
          style={{ opacity: Math.min(0.85, (hud.threatLevel - 0.3) * 1.25) }}
        />
      )}
      {hud.dreadPulse > 0.03 && (
        <div
          className="ghost-cry-pulse absolute inset-0"
          style={{ opacity: Math.min(0.9, hud.dreadPulse) }}
        />
      )}
      {hud.damageFlashAlpha > 0.02 && (
        <div
          className="absolute inset-0 bg-[#9b1116]"
          style={{ opacity: hud.damageFlashAlpha * 0.62 }}
        />
      )}
      {hud.uvFlashAlpha > 0.02 && (
        <div
          className="absolute inset-0 bg-[#a6e7ff]"
          style={{ opacity: hud.uvFlashAlpha * 0.55 }}
        />
      )}
      {settings.filmGrain && (
        <div className="film-grain absolute inset-0 opacity-65" />
      )}

      {/* Locker slit overlay when hiding */}
      {hud.hiding && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'repeating-linear-gradient(180deg, rgba(2,4,6,0.92) 0px, rgba(2,4,6,0.92) 26px, transparent 26px, transparent 58px)',
          }}
        />
      )}

      {/* Click-to-lock pointer hint on desktop only */}
      {!hud.pointerLocked && !showMobileControls && settings.autoMobileControls !== 'always' && (
        <button
          onClick={onRequestPointerLock}
          className="hidden md:flex fixed top-16 left-1/2 -translate-x-1/2 items-center gap-2 rounded-full border border-white/25 bg-[#080c10]/85 px-4 py-1.5 text-xs text-[#dce5eb] pointer-events-auto cursor-pointer hover:border-white/45 transition-colors"
        >
          Click viewport to lock mouse look
        </button>
      )}

      {/* Top-Left: Live Mission & Escape Tracker + Directional Compass + EMF */}
      <div className="fixed top-4 left-4 flex flex-col gap-1.5">
        <div
          className={`liquid-glass-hud rounded-2xl px-3.5 py-2 border transition-colors ${
            hud.missionKind === 'escape'
              ? 'border-emerald-400/70 shadow-[0_0_24px_rgba(16,185,129,0.28)]'
              : hud.missionKind === 'deliver'
                ? 'border-amber-300/60'
                : 'border-white/22'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                hud.missionKind === 'escape'
                  ? 'border-emerald-400/60 bg-emerald-500/25 text-emerald-200'
                  : hud.missionKind === 'deliver'
                    ? 'border-amber-300/60 bg-amber-500/20 text-amber-200'
                    : 'border-white/25 bg-white/10 text-white'
              }`}
              aria-hidden="true"
            >
              <Navigation
                className="h-3.5 w-3.5 fill-current transition-transform duration-100"
                style={{ transform: `rotate(${hud.missionAngle}deg)` }}
              />
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-[10px] font-mono-tabular uppercase tracking-wider text-[#9db0bd]">
                <span>
                  {hud.missionKind === 'escape'
                    ? 'STEP 3/3 · ESCAPE'
                    : hud.missionKind === 'deliver'
                      ? 'STEP 2/3 · EXIT GATE'
                      : 'STEP 1/3 · MISSION'}
                </span>
                <span aria-hidden="true">·</span>
                <span className={hud.missionKind === 'escape' ? 'text-emerald-300 font-semibold' : 'text-white'}>
                  {hud.missionDistance}m
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs font-semibold text-white leading-tight">
                <span>{hud.missionLabel}</span>
                <span className="font-mono-tabular text-[11px] font-normal text-[#b4c3cd]">
                  ({room.objectivesDelivered}/{room.objectivesRequired})
                </span>
              </div>
            </div>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[#95a7b4]">
            <span>{map.name}</span>
            <span aria-hidden="true">·</span>
            <span>{room.exitUnlocked ? 'Exit Gate is OPEN' : `Follow arrow to ${hud.missionKind === 'deliver' ? 'Exit Gate' : map.objectiveItemName}`}</span>
          </div>
        </div>

        {/* EMF proximity reading bars */}
        <div className="liquid-glass-hud flex items-center gap-2 rounded-full px-3 py-1.5 w-fit">
          <span className="text-[10px] font-mono-tabular text-[#8d9ca6]">EMF</span>
          <div className="flex items-end gap-0.5 h-3">
            {[1, 2, 3, 4, 5].map((lvl) => {
              const active = hud.emfReading >= lvl;
              const col =
                lvl >= 5
                  ? 'bg-red-500'
                  : lvl >= 4
                    ? 'bg-orange-400'
                    : lvl >= 3
                      ? 'bg-amber-300'
                      : 'bg-emerald-400';
              return (
                <span
                  key={lvl}
                  className={`w-1.5 rounded-xs ${active ? col : 'bg-white/15'}`}
                  style={{ height: `${35 + lvl * 13}%` }}
                />
              );
            })}
          </div>
          <span className="font-mono-tabular text-[10px] text-[#c2cfd7]">
            {hud.entityState === 'hunt'
              ? 'HUNT'
              : hud.entityState === 'telegraph'
                ? 'ALERT'
                : hud.entityState === 'stunned'
                  ? 'STUN'
                  : 'CALM'}
          </span>
        </div>

        {/* Compact mobile-safe vitals bar placed under EMF so bottom-left joystick stays 100% unobstructed */}
        {showMobileControls && (
          <div className="liquid-glass-hud flex items-center gap-2.5 rounded-2xl px-3 py-1.5 w-fit">
            <div className="flex items-center gap-1.5">
              <div className="h-2 w-16 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full bg-[#e04246] transition-[width] duration-150"
                  style={{ width: `${hud.health}%` }}
                />
              </div>
              <span className="font-mono-tabular text-[10px] text-white">{hud.health}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="h-2 w-12 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full bg-[#e5e9ed] transition-[width] duration-100"
                  style={{ width: `${hud.stamina}%` }}
                />
              </div>
            </div>
            <span className="flex items-center gap-0.5 font-mono-tabular text-[10px] text-amber-200">
              <Flashlight className="h-3 w-3" />
              {hud.battery}%
            </span>
            <span className="flex items-center gap-0.5 font-mono-tabular text-[10px] text-sky-300">
              <Zap className="h-3 w-3" />
              {hud.uvCharge}%
            </span>
          </div>
        )}
      </div>

      {/* Top-Right: Squad list + FPS readout + compact icons */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          {settings.showFps && (
            <div className="liquid-glass-hud rounded-full px-3 py-1.5 font-mono-tabular text-[11px] text-[#c7f0dd]">
              {hud.fps} FPS · {Math.round(hud.renderScale * 100)}%
            </div>
          )}
          <button
            onClick={onToggleVoice}
            aria-label={voiceStatus === 'active' ? 'Mute microphone' : 'Enable voice chat'}
            className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors cursor-pointer ${
              voiceStatus === 'active'
                ? 'border-emerald-400/60 bg-emerald-600/45 text-emerald-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]'
                : 'liquid-glass-btn text-[#d5e0e7]'
            }`}
          >
            {voiceStatus === 'active' ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
          </button>
          <button
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            className="liquid-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-[#e2ecf2] cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <button
            onClick={onOpenSettings}
            aria-label="Open graphics settings"
            className="liquid-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-[#e2ecf2] cursor-pointer"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button
            onClick={onPause}
            aria-label="Pause game"
            className="liquid-glass-btn flex h-9 w-9 items-center justify-center rounded-full text-[#e2ecf2] cursor-pointer"
          >
            <Pause className="h-4 w-4" />
          </button>
        </div>

        {/* Squad members */}
        {players.length > 1 && (
          <div className="flex flex-col gap-1 items-end">
            {players.map((p) => (
              <div
                key={p.id}
                className="flex items-center gap-2 rounded bg-[#080c10]/72 px-2.5 py-1 text-[11px]"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: p.color }}
                />
                <span className={p.downed ? 'text-red-400' : p.escaped ? 'text-emerald-400' : 'text-[#e0e8ee]'}>
                  {p.name}
                  {p.id === youId ? ' (You)' : ''}
                </span>
                <span className="font-mono-tabular text-[10px] text-[#f5c86b]">
                  LV {p.level || 1}
                </span>
                {p.speaking && <Mic className="h-3 w-3 text-emerald-400" />}
                {p.downed && <span className="text-[10px] text-red-400">DOWN</span>}
                {p.escaped && <span className="text-[10px] text-emerald-400">SAFE</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Transient center-top event banner */}
      {bannerText && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 rounded-md border border-white/20 bg-[#0b1014]/90 px-4 py-1.5 text-xs font-semibold text-white">
          {bannerText}
        </div>
      )}

      {/* Center Reticle & Contextual Interact Prompt */}
      <div className="fixed inset-0 flex flex-col items-center justify-center">
        <div className="h-1.5 w-1.5 rounded-full bg-white/70" />
        {hud.promptText && (
          <div className="mt-4 rounded-md border border-white/25 bg-[#080c10]/88 px-3.5 py-1.5 text-xs font-semibold text-white">
            <span className="mr-1.5 text-[#f2b56b]">[E]</span>
            {hud.promptText}
          </div>
        )}
        {hud.downed && (
          <div className="mt-4 rounded-md border border-red-500/50 bg-red-950/80 px-4 py-2 text-xs font-semibold text-red-200">
            Downed — wait for a teammate to revive you
          </div>
        )}
        {hud.escaped && (
          <div className="mt-4 rounded-md border border-emerald-500/50 bg-emerald-950/80 px-4 py-2 text-xs font-semibold text-emerald-200">
            Extracted safely — watching squad
          </div>
        )}
      </div>

      {/* Bottom-Left Compact Vitals (desktop only — never blocks mobile joystick) */}
      {!showMobileControls && (
        <div className="liquid-glass-hud hidden sm:flex fixed bottom-5 left-5 flex-col gap-2 rounded-2xl p-3.5 w-56">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-[#9aaab4]">Health</span>
            <span className="font-mono-tabular text-white">{hud.health}</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-xs bg-white/10">
            <div
              className="h-full bg-[#d93b3f] transition-[width] duration-150"
              style={{ width: `${hud.health}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-[11px] mt-0.5">
            <span className="text-[#9aaab4]">Stamina</span>
            <span className="font-mono-tabular text-white">{hud.stamina}</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-xs bg-white/10">
            <div
              className="h-full bg-[#e5e9ed] transition-[width] duration-100"
              style={{ width: `${hud.stamina}%` }}
            />
          </div>

          <div className="flex items-center justify-between pt-1 text-[11px] text-[#b4c2cb]">
            <span className="flex items-center gap-1">
              {hud.flashlightOn ? (
                <Flashlight className="h-3 w-3 text-amber-300" />
              ) : (
                <BatteryCharging className="h-3 w-3 text-[#7f8f99]" />
              )}
              <span className="font-mono-tabular">{hud.battery}%</span>
            </span>
            <span className="flex items-center gap-1">
              <Zap className="h-3 w-3 text-sky-400" />
              <span className="font-mono-tabular">UV {hud.uvCharge}%</span>
            </span>
          </div>
        </div>
      )}

      {/* Jumpscare high-tension red silhouette flash */}
      {hud.jumpscareAlpha > 0.05 && (
        <div
          className="fixed inset-0 bg-[#1a0204]/45 mix-blend-multiply"
          style={{ opacity: hud.jumpscareAlpha }}
        />
      )}
    </div>
  );
}
