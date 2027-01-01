import { useState } from 'react';
import { X, Plus, RefreshCw, Play, Users, Mic, MicOff, Copy, Check, Share2, Globe } from 'lucide-react';
import { MAP_ART_URLS } from '../client/mapAssets';
import { MAP_DEFINITIONS, MAP_ORDER } from '../shared/maps';
import type { MapId, RoomState, RoomSummary } from '../shared/types';
import type { NetworkStatus } from '../game/network';

interface LobbyModalProps {
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  selectedMapId: MapId;
  onSelectMap: (mapId: MapId) => void;
  publicRooms: RoomSummary[];
  currentRoom: RoomState | null;
  youId: string;
  errorMsg: string | null;
  netStatus: NetworkStatus;
  serverUrl: string;
  onSaveServerUrl: (url: string) => void;
  onRetryConnection: () => void;
  onPlaySoloOffline: () => void;
  voiceStatus: 'off' | 'active' | 'denied';
  onToggleVoice: () => void;
  onRefreshRooms: () => void;
  onCreateRoom: (isPublic: boolean) => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onStartMatch: () => void;
  onClose: () => void;
}

export function LobbyModal({
  playerName,
  onPlayerNameChange,
  selectedMapId,
  onSelectMap,
  publicRooms,
  currentRoom,
  youId,
  errorMsg,
  netStatus,
  serverUrl,
  onSaveServerUrl,
  onRetryConnection,
  onPlaySoloOffline,
  voiceStatus,
  onToggleVoice,
  onRefreshRooms,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onStartMatch,
  onClose,
}: LobbyModalProps) {
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [draftServer, setDraftServer] = useState(serverUrl);

  const isHost = currentRoom ? currentRoom.hostId === youId : false;
  const activeMap = MAP_DEFINITIONS[currentRoom ? currentRoom.mapId : selectedMapId];

  const handleCopy = () => {
    if (!currentRoom) return;
    navigator.clipboard?.writeText(currentRoom.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleCopyInviteLink = () => {
    if (!currentRoom) return;
    const base = `${window.location.origin}${window.location.pathname}`;
    const url = `${base}?room=${currentRoom.code}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/68 p-4">
      <div className="liquid-glass flex w-full max-w-4xl max-h-[90vh] flex-col overflow-hidden rounded-[30px] text-[#e6eaee]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-white leading-none">
              {currentRoom ? `Squad Room · ${currentRoom.code}` : 'Multiplayer Lobby'}
            </h2>
            <p className="mt-1 text-xs text-[#8e9ca6]">
              {currentRoom
                ? `${Object.keys(currentRoom.players).length}/${currentRoom.maxPlayers} survivors connected · ${activeMap.name}`
                : 'Create a private or public co-op room with proximity voice chat'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onRetryConnection}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium cursor-pointer ${
                netStatus === 'connected'
                  ? 'border-emerald-400/50 bg-emerald-950/45 text-emerald-200'
                  : netStatus === 'connecting'
                    ? 'border-amber-400/45 bg-amber-950/40 text-amber-200'
                    : 'border-red-400/50 bg-red-950/45 text-red-200'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  netStatus === 'connected'
                    ? 'bg-emerald-400'
                    : netStatus === 'connecting'
                      ? 'bg-amber-300 animate-pulse'
                      : 'bg-red-400'
                }`}
              />
              <span>
                {netStatus === 'connected'
                  ? 'Server Online'
                  : netStatus === 'connecting'
                    ? 'Connecting...'
                    : 'Offline · Retry'}
              </span>
            </button>
            <button
              onClick={currentRoom ? onLeaveRoom : onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-[#d4dfe6] hover:border-white/35 hover:text-white cursor-pointer"
              aria-label="Close lobby"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="modal-scroll flex-1 overflow-y-auto p-4 sm:p-5">
          {netStatus !== 'connected' && !currentRoom && (
            <div className="mb-4 rounded-2xl border border-amber-400/35 bg-amber-950/35 px-4 py-2.5 text-xs text-amber-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {netStatus === 'connecting'
                    ? 'Connecting to online game server... You can play Solo instantly offline.'
                    : 'Online server unreachable. Tap Retry, set Server URL, or play Solo offline.'}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => {
                      setDraftServer(serverUrl);
                      setShowServerConfig((v) => !v);
                    }}
                    className="flex h-8 items-center gap-1 rounded-full border border-white/25 bg-black/30 px-3 text-[11px] font-medium text-white cursor-pointer"
                  >
                    <Globe className="h-3 w-3" />
                    <span>Server URL</span>
                  </button>
                  <button
                    onClick={onPlaySoloOffline}
                    className="liquid-glass-primary h-8 rounded-full px-4 text-xs font-semibold text-white cursor-pointer"
                  >
                    Play Solo Now
                  </button>
                </div>
              </div>
              {showServerConfig && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onSaveServerUrl(draftServer);
                    setShowServerConfig(false);
                  }}
                  className="mt-2.5 flex gap-2 border-t border-white/10 pt-2.5"
                >
                  <input
                    type="text"
                    value={draftServer}
                    onChange={(e) => setDraftServer(e.target.value)}
                    placeholder="wss://your-server.example.com/ws"
                    className="flex-1 h-8 rounded-lg border border-white/20 bg-black/40 px-2.5 font-mono-tabular text-[11px] text-white outline-none"
                  />
                  <button
                    type="submit"
                    className="h-8 rounded-lg bg-emerald-600 px-3 text-[11px] font-semibold text-white cursor-pointer"
                  >
                    Connect
                  </button>
                </form>
              )}
            </div>
          )}
          {errorMsg && (
            <div className="mb-4 rounded-xl border border-red-500/40 bg-red-950/50 px-3.5 py-2 text-xs text-red-200">
              {errorMsg}
            </div>
          )}

          {!currentRoom ? (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              {/* Left: player profile + create/join */}
              <div className="lg:col-span-2 flex flex-col gap-5">
                <div>
                  <label className="block text-xs font-medium text-[#9aa8b2] mb-1.5">
                    Callsign
                  </label>
                  <input
                    type="text"
                    value={playerName}
                    maxLength={16}
                    onChange={(e) => onPlayerNameChange(e.target.value)}
                    placeholder="Survivor"
                    className="w-full h-10 rounded-md border border-white/15 bg-[#121921] px-3 text-sm text-white outline-none focus:border-[#d93b3f]"
                  />
                </div>

                <div className="flex flex-col gap-2.5">
                  <button
                    onClick={() => onCreateRoom(true)}
                    className="flex h-11 items-center justify-center gap-2 rounded-md bg-[#c93438] text-sm font-semibold text-white hover:bg-[#e03e42] transition-colors cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Create Public Room</span>
                  </button>
                  <button
                    onClick={() => onCreateRoom(false)}
                    className="flex h-10 items-center justify-center gap-2 rounded-md border border-white/18 bg-[#121921] text-sm font-medium text-[#e4ecf1] hover:border-white/35 cursor-pointer"
                  >
                    <span>Create Private Room</span>
                  </button>
                </div>

                <div className="border-t border-white/10 pt-4">
                  <label className="block text-xs font-medium text-[#9aa8b2] mb-1.5">
                    Join by room code
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={joinCode}
                      maxLength={4}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="ABCD"
                      className="flex-1 h-10 rounded-md border border-white/15 bg-[#121921] px-3 font-mono-tabular text-sm tracking-widest text-white uppercase outline-none focus:border-[#d93b3f]"
                    />
                    <button
                      onClick={() => joinCode.trim().length >= 3 && onJoinRoom(joinCode)}
                      className="h-10 rounded-md border border-white/20 bg-[#18222c] px-4 text-sm font-medium text-white hover:bg-[#22303e] cursor-pointer"
                    >
                      Join
                    </button>
                  </div>
                </div>

                <div className="border-t border-white/10 pt-4">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-[#9aa8b2]">Active public rooms</span>
                    <button
                      onClick={onRefreshRooms}
                      className="flex items-center gap-1 text-xs text-[#b8c4cc] hover:text-white cursor-pointer"
                    >
                      <RefreshCw className="h-3 w-3" />
                      <span>Refresh</span>
                    </button>
                  </div>
                  <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
                    {publicRooms.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[#6f7d87]">
                        No public rooms open yet. Create one to begin.
                      </p>
                    ) : (
                      publicRooms.map((r) => (
                        <button
                          key={r.code}
                          onClick={() => onJoinRoom(r.code)}
                          className="flex items-center justify-between rounded-md border border-white/10 bg-[#121921] px-3 py-2 text-left hover:border-white/30 cursor-pointer"
                        >
                          <div>
                            <div className="text-xs font-semibold text-white">
                              {MAP_DEFINITIONS[r.mapId]?.name || r.mapId}
                            </div>
                            <div className="text-[11px] text-[#8a98a2]">
                              Host: {r.hostName} · {r.code}
                            </div>
                          </div>
                          <div className="font-mono-tabular text-xs text-[#c7d3db]">
                            {r.playerCount}/{r.maxPlayers}
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Right: 6-Map selector gallery */}
              <div className="lg:col-span-3">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-xs font-medium text-[#9aa8b2]">Select Map</span>
                  <span className="text-xs text-[#d67376]">{activeMap.entity.name}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {MAP_ORDER.map((id) => {
                    const def = MAP_DEFINITIONS[id];
                    const active = selectedMapId === id;
                    return (
                      <button
                        key={id}
                        onClick={() => onSelectMap(id)}
                        className={`overflow-hidden rounded-md border text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#e04c50] bg-[#161c22]'
                            : 'border-white/10 bg-[#10161c] hover:border-white/30'
                        }`}
                      >
                        <div className="relative h-24 w-full bg-[#090d11]">
                          <img
                            src={MAP_ART_URLS[id]}
                            alt={def.name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
                          <div className="absolute bottom-1.5 left-2 right-2">
                            <div className="text-xs font-semibold text-white leading-tight truncate">
                              {def.name}
                            </div>
                            <div className="text-[10px] text-[#b4c0c9] truncate">
                              {def.location}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center justify-between px-2 py-1.5 text-[10px] text-[#98a6b0]">
                          <span>{def.difficulty}</span>
                          <span className="font-mono-tabular">{def.objectivesRequired} objs</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            /* Active Room Waiting Screen */
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
              <div className="lg:col-span-2 flex flex-col gap-4">
                <div className="rounded-xl border border-white/12 bg-[#121921] p-3.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[11px] text-[#8a98a2]">Invite friends with room code</div>
                      <div className="font-mono-tabular text-2xl font-bold tracking-[0.2em] text-white">
                        {currentRoom.code}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={handleCopy}
                        className="flex h-9 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs text-[#dce5eb] hover:bg-white/10 cursor-pointer"
                      >
                        {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                        <span>{copied ? 'Copied' : 'Code'}</span>
                      </button>
                      <button
                        onClick={handleCopyInviteLink}
                        className="flex h-9 items-center gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-950/40 px-3 text-xs font-medium text-emerald-200 hover:bg-emerald-900/50 cursor-pointer"
                      >
                        {copiedLink ? <Check className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
                        <span>{copiedLink ? 'Link Copied' : 'Invite'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#0d141b] p-3 text-xs">
                  <div className="font-mono-tabular text-[10px] uppercase tracking-wider text-[#f5c86b] mb-1.5">
                    Escape Mission · {activeMap.name}
                  </div>
                  <ol className="space-y-1 text-[#c2cfd8] leading-snug">
                    <li>1. Find <strong className="text-white">{activeMap.objectivesRequired} {activeMap.objectiveItemName}</strong> inside the building</li>
                    <li>2. Follow the compass arrow and install them at the Exit Gate</li>
                    <li>3. Outrun <span className="text-[#f08b8e]">{activeMap.entity.name}</span> & escape together</li>
                  </ol>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-medium text-[#9aa8b2] flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5" />
                      Squad Roster
                    </span>
                    <button
                      onClick={onToggleVoice}
                      className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs cursor-pointer ${
                        voiceStatus === 'active'
                          ? 'border-emerald-500/45 bg-emerald-950/40 text-emerald-300'
                          : 'border-white/15 bg-[#121921] text-[#b4c2cb]'
                      }`}
                    >
                      {voiceStatus === 'active' ? <Mic className="h-3 w-3" /> : <MicOff className="h-3 w-3" />}
                      <span>{voiceStatus === 'active' ? 'Voice On' : 'Enable Voice'}</span>
                    </button>
                  </div>
                  <div className="flex flex-col gap-2">
                    {Object.values(currentRoom.players).map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-md border border-white/10 bg-[#121921] px-3 py-2"
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: p.color }}
                          />
                          <span className="text-sm font-medium text-white">
                            {p.name}
                            {p.id === youId ? ' (You)' : ''}
                          </span>
                          <span className="font-mono-tabular text-[11px] text-[#f5c86b]">
                            LV {p.level || 1}
                          </span>
                        </div>
                        <span className="text-xs text-[#8fa0aa]">
                          {p.isHost ? 'Host' : 'Ready'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-auto flex flex-col gap-2 pt-2">
                  {isHost ? (
                    <button
                      onClick={onStartMatch}
                      className="flex h-12 items-center justify-center gap-2 rounded-md bg-[#c93438] text-sm font-semibold text-white hover:bg-[#e03e42] cursor-pointer"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Start Match</span>
                    </button>
                  ) : (
                    <div className="rounded-md border border-white/12 bg-[#121921] py-3 text-center text-xs text-[#9aa8b2]">
                      Waiting for host to start the match...
                    </div>
                  )}
                  <button
                    onClick={onLeaveRoom}
                    className="h-10 rounded-md border border-white/12 text-xs text-[#9aa8b2] hover:border-white/30 hover:text-white cursor-pointer"
                  >
                    Leave Room
                  </button>
                </div>
              </div>

              <div className="lg:col-span-3">
                <div className="overflow-hidden rounded-md border border-white/12 bg-[#10161c] mb-3">
                  <div className="relative h-44 w-full">
                    <img
                      src={MAP_ART_URLS[activeMap.id]}
                      alt={activeMap.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b0f14] via-black/35 to-transparent" />
                    <div className="absolute bottom-3 left-4 right-4">
                      <div className="font-display text-3xl font-bold text-white leading-none">
                        {activeMap.name}
                      </div>
                      <div className="mt-1 text-xs text-[#c2cfd7]">
                        {activeMap.location} · {activeMap.entity.name} — {activeMap.entity.tagline}
                      </div>
                    </div>
                  </div>
                </div>

                {isHost && (
                  <div className="grid grid-cols-3 gap-2">
                    {MAP_ORDER.map((id) => {
                      const def = MAP_DEFINITIONS[id];
                      const active = currentRoom.mapId === id;
                      return (
                        <button
                          key={id}
                          onClick={() => onSelectMap(id)}
                          className={`rounded-md border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                            active
                              ? 'border-[#e04c50] bg-[#1a1315] text-white'
                              : 'border-white/10 bg-[#121921] text-[#9aa8b2] hover:border-white/30 hover:text-white'
                          }`}
                        >
                          <div className="font-semibold truncate">{def.name}</div>
                          <div className="text-[10px] opacity-75 truncate">{def.difficulty}</div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
