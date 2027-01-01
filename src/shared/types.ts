import type { OutfitId } from './outfits';

export type MapId =
  | 'hospital'
  | 'school'
  | 'sewers'
  | 'asylum'
  | 'manor'
  | 'lab';

export type EntityArchetype =
  | 'matron'
  | 'proctor'
  | 'drowned'
  | 'patient'
  | 'widow'
  | 'subject';

export type GamePhase =
  | 'title'
  | 'lobby'
  | 'playing'
  | 'paused'
  | 'victory'
  | 'defeat';

export type RoomStatus = 'lobby' | 'playing' | 'victory' | 'defeat';

export type EntityState = 'patrol' | 'investigate' | 'telegraph' | 'hunt' | 'stunned';

export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';

export type FpsCap = 30 | 60 | 90 | 120;

export interface GraphicsSettings {
  preset: GraphicsPreset;
  fpsCap: FpsCap;
  renderScale: number; // 0.5 to 1.25
  dynamicResolution: boolean;
  shadows: boolean;
  filmGrain: boolean;
  showFps: boolean;
  sensitivity: number; // 0.4 to 2.5
  masterVolume: number; // 0 to 1
  voiceEnabled: boolean;
  pushToTalk: boolean;
  autoMobileControls: 'auto' | 'always' | 'off';
}

export interface MobileControlLayout {
  joystickSize: number;
  buttonScale: number;
  opacity: number;
  offsets: Record<
    'joystick' | 'interact' | 'sprint' | 'crouch' | 'flashlight' | 'voice' | 'uv',
    { x: number; y: number }
  >;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface LockerDef {
  id: string;
  gx: number;
  gz: number;
  facing: number; // radians
}

export interface DoorDef {
  id: string;
  gx: number;
  gz: number;
  axis: 'x' | 'z';
}

export interface LightDef {
  gx: number;
  gz: number;
  color: string;
  intensity: number;
  distance: number;
  flicker: number; // 0 to 1
}

export interface PropDef {
  kind: 'gurney' | 'desk' | 'pipe' | 'crate' | 'bed' | 'console' | 'pillar' | 'chair' | 'cabinet' | 'barrel';
  gx: number;
  gz: number;
  rotY: number;
  scale?: number;
}

export interface MapAtmosphere {
  bgColor: string;
  fogColor: string;
  fogDensity: number;
  ambientSky: string;
  ambientGround: string;
  ambientIntensity: number;
  wallColor: string;
  wallAccentColor: string;
  floorColor: string;
  ceilingColor: string;
  accentLightColor: string;
  wallPattern: 'hospital' | 'school' | 'sewers' | 'asylum' | 'manor' | 'lab';
  floorPattern: 'tile' | 'linoleum' | 'water' | 'concrete' | 'wood' | 'metal';
}

export interface EntityProfile {
  archetype: EntityArchetype;
  name: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  eyeColor: string;
  patrolSpeed: number;
  huntSpeed: number;
  detectRadius: number;
  hearingRadius: number;
  attackRadius: number;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  location: string;
  difficulty: 'Standard' | 'Hard' | 'Nightmare';
  objectiveLabel: string;
  objectiveItemName: string;
  objectivesRequired: number;
  cellSize: number;
  wallHeight: number;
  grid: string[]; // '#' wall, '.' floor, 'S' spawn, 'E' exit, 'O' objective candidate, 'W' patrol waypoint
  doors: DoorDef[];
  lockers: LockerDef[];
  lights: LightDef[];
  props: PropDef[];
  atmosphere: MapAtmosphere;
  entity: EntityProfile;
}

export interface PlayerNetState {
  id: string;
  name: string;
  color: string;
  level: number;
  outfitId: OutfitId;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  health: number;
  stamina: number;
  battery: number;
  uvCharge: number;
  flashlightOn: boolean;
  crouched: boolean;
  sprinting: boolean;
  hidingLockerId: string | null;
  downed: boolean;
  alive: boolean;
  escaped: boolean;
  holdingItem: boolean;
  speaking: boolean;
  voiceLevel: number;
  reviveProgress: number;
  isHost: boolean;
  ready: boolean;
  connected: boolean;
}

export interface ObjectiveNetState {
  id: string;
  x: number;
  z: number;
  collectedBy: string | null;
  delivered: boolean;
}

export interface DoorNetState {
  id: string;
  open: boolean;
}

export interface EntityNetState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  state: EntityState;
  targetPlayerId: string | null;
  telegraphTimer: number;
  huntTimer: number;
  stunTimer: number;
}

export interface RoomState {
  code: string;
  mapId: MapId;
  status: RoomStatus;
  hostId: string;
  players: Record<string, PlayerNetState>;
  objectives: ObjectiveNetState[];
  objectivesDelivered: number;
  objectivesRequired: number;
  exitUnlocked: boolean;
  doors: Record<string, DoorNetState>;
  entity: EntityNetState;
  elapsedTime: number;
  maxPlayers: number;
  isPublic: boolean;
}

export interface RoomSummary {
  code: string;
  mapId: MapId;
  hostName: string;
  playerCount: number;
  maxPlayers: number;
  status: RoomStatus;
}

export type ClientMessage =
  | { type: 'room:list' }
  | { type: 'room:create'; mapId: MapId; playerName: string; isPublic: boolean; level?: number; outfitId?: OutfitId }
  | { type: 'room:join'; code: string; playerName: string; level?: number; outfitId?: OutfitId }
  | { type: 'room:leave' }
  | { type: 'room:select_map'; mapId: MapId }
  | { type: 'room:ready'; ready: boolean }
  | { type: 'player:profile'; playerName?: string; level?: number; outfitId?: OutfitId }
  | { type: 'game:start' }
  | { type: 'game:restart' }
  | {
      type: 'player:state';
      x: number;
      y: number;
      z: number;
      yaw: number;
      pitch: number;
      flashlightOn: boolean;
      crouched: boolean;
      sprinting: boolean;
      stamina: number;
      battery: number;
      uvCharge: number;
      hidingLockerId: string | null;
      speaking: boolean;
      voiceLevel: number;
    }
  | { type: 'player:interact_objective'; objectiveId: string }
  | { type: 'player:deliver_objective' }
  | { type: 'player:toggle_door'; doorId: string }
  | { type: 'player:escape' }
  | { type: 'player:revive'; targetId: string; progress: number }
  | { type: 'player:uv_flash'; x: number; z: number; yaw: number }
  | { type: 'chat:ping'; text: string }
  | { type: 'rtc:offer'; targetId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:answer'; targetId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:ice'; targetId: string; candidate: RTCIceCandidateInit };

export type ServerMessage =
  | { type: 'connected'; clientId: string }
  | { type: 'room:list_result'; rooms: RoomSummary[] }
  | { type: 'room:joined'; room: RoomState; youId: string }
  | { type: 'room:state'; room: RoomState }
  | { type: 'room:error'; message: string }
  | { type: 'player:joined'; player: PlayerNetState }
  | { type: 'player:left'; playerId: string }
  | { type: 'game:event'; kind: 'objective_picked' | 'objective_delivered' | 'exit_unlocked' | 'entity_telegraph' | 'entity_hunt' | 'entity_stunned' | 'player_hit' | 'player_downed' | 'player_revived' | 'player_escaped' | 'jumpscare' | 'chat'; actorName?: string; targetId?: string; message?: string }
  | { type: 'rtc:offer'; fromId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:answer'; fromId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'rtc:ice'; fromId: string; candidate: RTCIceCandidateInit };

export const GRAPHICS_PRESET_DEFAULTS: Record<GraphicsPreset, Partial<GraphicsSettings>> = {
  low: {
    renderScale: 0.65,
    shadows: false,
    filmGrain: false,
    dynamicResolution: true,
  },
  medium: {
    renderScale: 0.85,
    shadows: false,
    filmGrain: true,
    dynamicResolution: true,
  },
  high: {
    renderScale: 1.0,
    shadows: true,
    filmGrain: true,
    dynamicResolution: false,
  },
  ultra: {
    renderScale: 1.15,
    shadows: true,
    filmGrain: true,
    dynamicResolution: false,
  },
};

export const DEFAULT_SETTINGS: GraphicsSettings = {
  preset: 'medium',
  fpsCap: 60,
  renderScale: 0.95,
  dynamicResolution: true,
  shadows: false,
  filmGrain: true,
  showFps: true,
  sensitivity: 1.0,
  masterVolume: 0.8,
  voiceEnabled: false,
  pushToTalk: true,
  autoMobileControls: 'auto',
};

export const DEFAULT_MOBILE_LAYOUT: MobileControlLayout = {
  joystickSize: 132,
  buttonScale: 1.08,
  opacity: 0.88,
  offsets: {
    joystick: { x: 0, y: 0 },
    interact: { x: 0, y: 0 },
    sprint: { x: 0, y: 0 },
    crouch: { x: 0, y: 0 },
    flashlight: { x: 0, y: 0 },
    voice: { x: 0, y: 0 },
    uv: { x: 0, y: 0 },
  },
};
