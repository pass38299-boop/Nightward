/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { LobbyModal } from './components/LobbyModal';
import { MobileControls } from './components/MobileControls';
import { SettingsModal } from './components/SettingsModal';
import { SplashScreen } from './components/SplashScreen';
import { TitleScreen } from './components/TitleScreen';
import { HorrorAudioEngine } from './game/audio';
import { HorrorEngine, type HudSnapshot } from './game/HorrorEngine';
import { MultiplayerClient } from './game/network';
import { ProximityVoiceManager } from './game/voiceChat';
import { MAP_DEFINITIONS } from './shared/maps';
import {
  DEFAULT_MOBILE_LAYOUT,
  DEFAULT_SETTINGS,
  type GamePhase,
  type GraphicsSettings,
  type MapId,
  type MobileControlLayout,
  type RoomState,
  type RoomSummary,
  type ServerMessage,
} from './shared/types';

const SETTINGS_KEY = 'nightward_settings_v1';
const LAYOUT_KEY = 'nightward_mobile_layout_v1';
const NAME_KEY = 'nightward_player_name_v1';

const INITIAL_HUD: HudSnapshot = {
  health: 100,
  stamina: 100,
  battery: 100,
  uvCharge: 100,
  flashlightOn: true,
  crouched: false,
  hiding: false,
  holdingItem: false,
  downed: false,
  escaped: false,
  threatLevel: 0,
  emfReading: 1,
  entityState: 'patrol',
  promptText: null,
  promptKind: null,
  fps: 60,
  renderScale: 0.85,
  jumpscareAlpha: 0,
  uvFlashAlpha: 0,
  damageFlashAlpha: 0,
  pointerLocked: false,
  nearPlayers: [],
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export default function App() {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HorrorEngine | null>(null);
  const audioRef = useRef<HorrorAudioEngine | null>(null);
  const netRef = useRef<MultiplayerClient | null>(null);
  const voiceRef = useRef<ProximityVoiceManager | null>(null);

  const [phase, setPhase] = useState<GamePhase>('title');
  const [showSplash, setShowSplash] = useState(true);
  const [selectedMapId, setSelectedMapId] = useState<MapId>('hospital');
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem(NAME_KEY) || `Agent${Math.floor(10 + Math.random() * 89)}`;
    } catch {
      return 'Survivor';
    }
  });
  const [settings, setSettings] = useState<GraphicsSettings>(() =>
    loadJson(SETTINGS_KEY, DEFAULT_SETTINGS),
  );
  const [mobileLayout, setMobileLayout] = useState<MobileControlLayout>(() =>
    loadJson(LAYOUT_KEY, DEFAULT_MOBILE_LAYOUT),
  );

  const [showSettings, setShowSettings] = useState(false);
  const [editingControls, setEditingControls] = useState(false);
  const [muted, setMuted] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<'off' | 'active' | 'denied'>('off');
  const [pttHeld, setPttHeld] = useState(false);
  const [publicRooms, setPublicRooms] = useState<RoomSummary[]>([]);
  const [room, setRoom] = useState<RoomState | null>(null);
  const [youId, setYouId] = useState('');
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [bannerText, setBannerText] = useState<string | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const pendingSoloStart = useRef(false);
  const bannerTimer = useRef<number | null>(null);
  const youIdRef = useRef('');
  const roomRef = useRef<RoomState | null>(null);

  const showBanner = useCallback((msg: string) => {
    setBannerText(msg);
    if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
    bannerTimer.current = window.setTimeout(() => setBannerText(null), 2800);
  }, []);

  const isTouchDevice =
    typeof window !== 'undefined' &&
    ('ontouchstart' in window || navigator.maxTouchPoints > 0);
  const showMobileControls =
    editingControls ||
    (phase === 'playing' &&
      (settings.autoMobileControls === 'always' ||
        (settings.autoMobileControls === 'auto' && isTouchDevice)));

  // Persist user preferences
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
    engineRef.current?.updateSettings(settings);
    audioRef.current?.setVolume(settings.masterVolume);
    voiceRef.current?.setPushToTalk(settings.pushToTalk);
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(LAYOUT_KEY, JSON.stringify(mobileLayout));
    } catch {
      // ignore
    }
  }, [mobileLayout]);

  useEffect(() => {
    try {
      localStorage.setItem(NAME_KEY, playerName);
    } catch {
      // ignore
    }
  }, [playerName]);

  // Initialize Audio, Network, Voice, and isolated Three.js Engine once
  useEffect(() => {
    const audio = new HorrorAudioEngine();
    audioRef.current = audio;

    const net = new MultiplayerClient();
    netRef.current = net;

    const voice = new ProximityVoiceManager({
      sendSignal: (msg) => net.send(msg),
      onStatusChange: (status) => setVoiceStatus(status),
    });
    voiceRef.current = voice;

    let engine: HorrorEngine | null = null;
    if (canvasHostRef.current) {
      engine = new HorrorEngine(canvasHostRef.current, settings, audio, {
        onHudUpdate: (snap) => {
          setHud(snap);
          // Update WebRTC spatial proximity audio attenuation
          for (const np of snap.nearPlayers) {
            voice.updateSpatialVolume(np.id, np.distance);
          }
        },
        onLocalStateSend: (payload) => {
          const mic = voice.sampleMicLevel();
          net.send({
            type: 'player:state',
            ...payload,
            speaking: mic.speaking,
            voiceLevel: mic.level,
          });
        },
        onInteractObjective: (objectiveId) => {
          net.send({ type: 'player:interact_objective', objectiveId });
        },
        onDeliverObjective: () => {
          net.send({ type: 'player:deliver_objective' });
        },
        onToggleDoor: (doorId) => {
          net.send({ type: 'player:toggle_door', doorId });
        },
        onEscape: () => {
          net.send({ type: 'player:escape' });
        },
        onReviveTick: (targetId, progress) => {
          net.send({ type: 'player:revive', targetId, progress });
        },
        onUvFlash: (x, z, yaw) => {
          net.send({ type: 'player:uv_flash', x, z, yaw });
        },
        onPauseRequest: () => {
          setPhase((prev) => (prev === 'playing' ? 'paused' : prev));
        },
      });
      engineRef.current = engine;
    }

    const unsubMsg = net.onMessage((msg: ServerMessage) => {
      switch (msg.type) {
        case 'connected':
          net.send({ type: 'room:list' });
          break;
        case 'room:list_result':
          setPublicRooms(msg.rooms);
          break;
        case 'room:error':
          setLobbyError(msg.message);
          break;
        case 'room:joined':
          setLobbyError(null);
          setRoom(msg.room);
          roomRef.current = msg.room;
          setYouId(msg.youId);
          youIdRef.current = msg.youId;
          engineRef.current?.syncRoomState(msg.room, msg.youId);
          if (pendingSoloStart.current) {
            pendingSoloStart.current = false;
            net.send({ type: 'game:start' });
          } else {
            // Connect WebRTC voice peers already in room
            for (const pid of Object.keys(msg.room.players)) {
              if (pid !== msg.youId) {
                voice.connectToPeer(pid);
              }
            }
          }
          break;
        case 'room:state':
          setRoom(msg.room);
          roomRef.current = msg.room;
          engineRef.current?.syncRoomState(msg.room, youIdRef.current);
          if (msg.room.status === 'playing') {
            setPhase((prev) => (prev === 'paused' ? 'paused' : 'playing'));
          } else if (msg.room.status === 'victory') {
            setPhase('victory');
            audio.playVictory();
          } else if (msg.room.status === 'defeat') {
            setPhase('defeat');
          }
          break;
        case 'player:joined':
          setRoom((prev) => {
            if (!prev) return prev;
            const next = {
              ...prev,
              players: { ...prev.players, [msg.player.id]: msg.player },
            };
            roomRef.current = next;
            return next;
          });
          showBanner(`${msg.player.name} joined the squad`);
          voice.connectToPeer(msg.player.id);
          break;
        case 'player:left':
          voice.removePeer(msg.playerId);
          setRoom((prev) => {
            if (!prev) return prev;
            const copy = { ...prev.players };
            const leaving = copy[msg.playerId];
            delete copy[msg.playerId];
            if (leaving) showBanner(`${leaving.name} left`);
            const next = { ...prev, players: copy };
            roomRef.current = next;
            return next;
          });
          break;
        case 'game:event':
          if (msg.kind === 'entity_telegraph') {
            audio.playTelegraph();
            showBanner('The entity has spotted someone!');
          } else if (msg.kind === 'entity_stunned') {
            showBanner(`${msg.actorName || 'Survivor'} stunned the entity!`);
          } else if (msg.kind === 'objective_picked') {
            showBanner(`${msg.actorName || 'Survivor'} found an objective item`);
          } else if (msg.kind === 'objective_delivered') {
            showBanner(`${msg.actorName || 'Survivor'} installed an objective item`);
          } else if (msg.kind === 'exit_unlocked') {
            showBanner('EXIT GATE UNLOCKED — Escape now!');
            audio.playVictory();
          } else if (msg.kind === 'player_hit' && msg.targetId === youIdRef.current) {
            engineRef.current?.triggerDamageFlash();
          } else if (msg.kind === 'jumpscare' && msg.targetId === youIdRef.current) {
            engineRef.current?.triggerJumpscare();
          } else if (msg.kind === 'player_revived') {
            showBanner(`${msg.actorName || 'Teammate'} revived a survivor`);
          } else if (msg.kind === 'player_escaped') {
            showBanner(`${msg.actorName || 'Survivor'} escaped!`);
          }
          break;
        case 'rtc:offer':
        case 'rtc:answer':
        case 'rtc:ice':
          voice.handleSignal(msg);
          break;
      }
    });

    net.connect();

    // Push-to-talk keyboard shortcut V
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyV' && !e.repeat) {
        setPttHeld(true);
        voice.setPttHeld(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'KeyV') {
        setPttHeld(false);
        voice.setPttHeld(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    return () => {
      unsubMsg();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      if (bannerTimer.current) window.clearTimeout(bannerTimer.current);
      voice.dispose();
      net.dispose();
      engine?.dispose();
      audio.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync phase into engine
  useEffect(() => {
    engineRef.current?.setPhase(phase);
  }, [phase]);

  const handleSelectMap = (id: MapId) => {
    setSelectedMapId(id);
    if (room && room.hostId === youId && room.status === 'lobby') {
      netRef.current?.send({ type: 'room:select_map', mapId: id });
    } else {
      engineRef.current?.loadMap(id);
    }
  };

  const handleQuickPlay = () => {
    audioRef.current?.unlock();
    pendingSoloStart.current = true;
    netRef.current?.send({
      type: 'room:create',
      mapId: selectedMapId,
      playerName,
      isPublic: false,
    });
  };

  const handleOpenLobby = () => {
    audioRef.current?.unlock();
    setLobbyError(null);
    netRef.current?.send({ type: 'room:list' });
    setPhase('lobby');
  };

  const handleToggleMute = () => {
    audioRef.current?.unlock();
    const next = !muted;
    setMuted(next);
    audioRef.current?.setMuted(next);
  };

  const handleToggleVoice = async () => {
    audioRef.current?.unlock();
    if (voiceStatus === 'active') {
      voiceRef.current?.disable();
    } else {
      const ok = await voiceRef.current?.enable();
      if (ok && roomRef.current) {
        for (const pid of Object.keys(roomRef.current.players)) {
          if (pid !== youIdRef.current) {
            voiceRef.current?.connectToPeer(pid);
          }
        }
      } else if (!ok) {
        showBanner('Microphone permission denied');
      }
    }
  };

  const handleReturnToTitle = () => {
    netRef.current?.send({ type: 'room:leave' });
    setRoom(null);
    roomRef.current = null;
    setPhase('title');
    engineRef.current?.loadMap(selectedMapId);
  };

  const handleRestart = () => {
    netRef.current?.send({ type: 'game:restart' });
    setPhase('playing');
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#06080a]">
      {/* Isolated Full-Viewport WebGL Canvas Container */}
      <div
        ref={canvasHostRef}
        onClick={() => {
          if (phase === 'playing' && !editingControls && !showSettings) {
            audioRef.current?.unlock();
            engineRef.current?.requestPointerLock();
          }
        }}
        className="absolute inset-0 h-full w-full"
      />

      {/* Title Screen */}
      {phase === 'title' && (
        <TitleScreen
          selectedMapId={selectedMapId}
          onSelectMap={handleSelectMap}
          onQuickPlay={handleQuickPlay}
          onOpenLobby={handleOpenLobby}
          onOpenSettings={() => setShowSettings(true)}
          muted={muted}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Multiplayer Lobby */}
      {phase === 'lobby' && (
        <LobbyModal
          playerName={playerName}
          onPlayerNameChange={setPlayerName}
          selectedMapId={selectedMapId}
          onSelectMap={handleSelectMap}
          publicRooms={publicRooms}
          currentRoom={room}
          youId={youId}
          errorMsg={lobbyError}
          voiceStatus={voiceStatus}
          onToggleVoice={handleToggleVoice}
          onRefreshRooms={() => netRef.current?.send({ type: 'room:list' })}
          onCreateRoom={(isPublic) =>
            netRef.current?.send({
              type: 'room:create',
              mapId: selectedMapId,
              playerName,
              isPublic,
            })
          }
          onJoinRoom={(code) =>
            netRef.current?.send({ type: 'room:join', code, playerName })
          }
          onLeaveRoom={() => {
            netRef.current?.send({ type: 'room:leave' });
            setRoom(null);
            roomRef.current = null;
          }}
          onStartMatch={() => netRef.current?.send({ type: 'game:start' })}
          onClose={() => setPhase('title')}
        />
      )}

      {/* Active Gameplay HUD */}
      {phase === 'playing' && room && !editingControls && (
        <GameHud
          room={room}
          youId={youId}
          hud={hud}
          settings={settings}
          voiceStatus={voiceStatus}
          muted={muted}
          bannerText={bannerText}
          onToggleMute={handleToggleMute}
          onToggleVoice={handleToggleVoice}
          onOpenSettings={() => setShowSettings(true)}
          onPause={() => setPhase('paused')}
          onRequestPointerLock={() => engineRef.current?.requestPointerLock()}
        />
      )}

      {/* Mobile Touch Controls & Layout Customizer */}
      {showMobileControls && (
        <MobileControls
          layout={mobileLayout}
          editing={editingControls}
          onLayoutChange={setMobileLayout}
          onCloseEditor={() => setEditingControls(false)}
          flashlightOn={hud.flashlightOn}
          crouched={hud.crouched}
          hiding={hud.hiding}
          voiceActive={voiceStatus === 'active'}
          pttHeld={pttHeld}
          canInteract={Boolean(hud.promptText)}
          interactLabel={hud.promptText}
          uvReady={hud.uvCharge >= 35}
          onMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
          onLookDelta={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
          onSprintChange={(held) => engineRef.current?.setTouchSprint(held)}
          onCrouchToggle={() => engineRef.current?.toggleCrouch()}
          onFlashlightToggle={() => engineRef.current?.toggleFlashlight()}
          onInteract={() => engineRef.current?.triggerInteract()}
          onUvFlash={() => engineRef.current?.triggerUvFlash()}
          onPttChange={(held) => {
            setPttHeld(held);
            voiceRef.current?.setPttHeld(held);
          }}
        />
      )}

      {/* Pause Modal */}
      {phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/68 p-4">
          <div className="liquid-glass w-full max-w-sm rounded-[28px] p-6 text-center">
            <h2 className="font-display text-3xl font-bold tracking-wider text-white mb-1">
              PAUSED
            </h2>
            <p className="text-xs text-[#a5b5c0] mb-5">
              {room ? `${MAP_DEFINITIONS[room.mapId].name} · Room ${room.code}` : 'NIGHTWARD'}
            </p>
            <div className="flex flex-col gap-2.5">
              <button
                onClick={() => setPhase('playing')}
                className="liquid-glass-primary h-11 rounded-2xl text-sm font-semibold text-white cursor-pointer"
              >
                Resume
              </button>
              <button
                onClick={() => setShowSettings(true)}
                className="liquid-glass-btn h-10 rounded-2xl text-sm text-[#e4ecf1] cursor-pointer"
              >
                Graphics & Controls
              </button>
              <button
                onClick={handleReturnToTitle}
                className="h-10 rounded-2xl border border-white/14 bg-white/5 text-sm text-[#b4c2cb] hover:bg-white/10 hover:text-white cursor-pointer"
              >
                Leave Match
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Modal */}
      {(phase === 'victory' || phase === 'defeat') && room && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/74 p-4">
          <div className="liquid-glass w-full max-w-md rounded-[30px] p-7 text-center">
            <h2
              className={`font-display text-4xl font-bold tracking-wider mb-2 ${
                phase === 'victory' ? 'text-emerald-300' : 'text-[#ff7b7f]'
              }`}
            >
              {phase === 'victory' ? 'ESCAPED ALIVE' : 'CLAIM OF THE DARK'}
            </h2>
            <p className="text-sm text-[#a7b6c0] mb-5">
              {MAP_DEFINITIONS[room.mapId].name} · Survived{' '}
              <span className="font-mono-tabular text-white">
                {Math.floor(room.elapsedTime)}s
              </span>{' '}
              · Objectives{' '}
              <span className="font-mono-tabular text-white">
                {room.objectivesDelivered}/{room.objectivesRequired}
              </span>
            </p>
            <div className="flex flex-col gap-2.5">
              {room.hostId === youId && (
                <button
                  onClick={handleRestart}
                  className="liquid-glass-primary h-11 rounded-2xl text-sm font-semibold text-white cursor-pointer"
                >
                  Play Again
                </button>
              )}
              <button
                onClick={handleReturnToTitle}
                className="liquid-glass-btn h-10 rounded-2xl text-sm text-[#e4ecf1] cursor-pointer"
              >
                Back to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Graphics / FPS / Voice / Mobile Controls Settings */}
      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          onOpenControlEditor={() => {
            setShowSettings(false);
            setEditingControls(true);
          }}
          onClose={() => setShowSettings(false)}
        />
      )}

      {/* Opening Creator Splash Screen */}
      {showSplash && (
        <SplashScreen
          onComplete={() => {
            setShowSplash(false);
          }}
        />
      )}
    </div>
  );
}
