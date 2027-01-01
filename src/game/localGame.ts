import {
  MAP_DEFINITIONS,
  extractMapMarkers,
  gridToWorld,
  isWallCell,
  worldToGrid,
} from '../shared/maps';
import type { OutfitId } from '../shared/outfits';
import type {
  DoorNetState,
  MapDefinition,
  MapId,
  ObjectiveNetState,
  PlayerNetState,
  RoomState,
  Vec3,
} from '../shared/types';

export interface LocalGameEvent {
  kind:
    | 'objective_picked'
    | 'objective_delivered'
    | 'exit_unlocked'
    | 'entity_telegraph'
    | 'entity_hunt'
    | 'entity_stunned'
    | 'player_hit'
    | 'player_downed'
    | 'player_escaped'
    | 'jumpscare';
  actorName?: string;
  targetId?: string;
}

export interface LocalGameCallbacks {
  onState: (room: RoomState, youId: string) => void;
  onEvent: (ev: LocalGameEvent) => void;
}

function findPath(map: MapDefinition, from: Vec3, to: Vec3): Vec3[] {
  const start = worldToGrid(map, from.x, from.z);
  const goal = worldToGrid(map, to.x, to.z);
  if (start.gx === goal.gx && start.gz === goal.gz) return [to];

  const rows = map.grid.length;
  const cols = map.grid[0].length;
  const key = (x: number, z: number) => z * cols + x;
  const visited = new Uint8Array(rows * cols);
  const parent = new Int32Array(rows * cols).fill(-1);
  const queue: number[] = [];

  const startK = key(start.gx, start.gz);
  const goalK = key(goal.gx, goal.gz);
  visited[startK] = 1;
  queue.push(startK);

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  let found = false;
  let head = 0;
  while (head < queue.length) {
    const curr = queue[head++];
    if (curr === goalK) {
      found = true;
      break;
    }
    const cx = curr % cols;
    const cz = Math.floor(curr / cols);
    for (const [dx, dz] of dirs) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (isWallCell(map, nx, nz)) continue;
      const nk = key(nx, nz);
      if (visited[nk]) continue;
      visited[nk] = 1;
      parent[nk] = curr;
      queue.push(nk);
    }
  }

  if (!found) return [];
  const pathNodes: Vec3[] = [];
  let trace = goalK;
  while (trace !== startK && trace !== -1) {
    const gx = trace % cols;
    const gz = Math.floor(trace / cols);
    pathNodes.push(gridToWorld(map, gx, gz));
    trace = parent[trace];
  }
  pathNodes.reverse();
  return pathNodes;
}

function hasLineOfSight(map: MapDefinition, a: Vec3, b: Vec3): boolean {
  const dist = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.ceil(dist / (map.cellSize * 0.25));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    const g = worldToGrid(map, x, z);
    if (isWallCell(map, g.gx, g.gz)) return false;
  }
  return true;
}

function createObjectives(map: MapDefinition): ObjectiveNetState[] {
  const { objectiveSpots } = extractMapMarkers(map);
  const shuffled = [...objectiveSpots].sort(() => Math.random() - 0.5);
  return shuffled.slice(0, map.objectivesRequired).map((spot, idx) => ({
    id: `obj-${idx + 1}`,
    x: spot.x,
    z: spot.z,
    collectedBy: null,
    delivered: false,
  }));
}

function createDoors(map: MapDefinition): Record<string, DoorNetState> {
  const doors: Record<string, DoorNetState> = {};
  for (const d of map.doors) {
    doors[d.id] = { id: d.id, open: false };
  }
  return doors;
}

export class LocalSoloGame {
  readonly youId = 'local-player';
  private map: MapDefinition;
  private spawn: Vec3;
  private exit: Vec3;
  private waypoints: Vec3[];
  private state: RoomState;
  private callbacks: LocalGameCallbacks;
  private timer: number | null = null;
  private lastTime = 0;
  private emitAccum = 0;
  private currentPath: Vec3[] = [];
  private pathCooldown = 0;
  private patrolTargetIdx = 0;
  private attackCooldown = 0;
  private stopped = false;

  constructor(
    mapId: MapId,
    playerName: string,
    level: number,
    outfitId: OutfitId,
    callbacks: LocalGameCallbacks,
  ) {
    this.callbacks = callbacks;
    this.map = MAP_DEFINITIONS[mapId] || MAP_DEFINITIONS.hospital;
    const markers = extractMapMarkers(this.map);
    this.spawn = markers.spawn;
    this.exit = markers.exit;
    this.waypoints = markers.waypoints;

    const entitySpot = this.waypoints[this.waypoints.length - 1] || { x: 0, y: 0, z: 0 };
    const player: PlayerNetState = {
      id: this.youId,
      name: playerName.trim().slice(0, 18) || 'Survivor',
      color: '#6ee7b7',
      level: Math.max(1, Math.min(99, Math.round(level) || 1)),
      outfitId,
      x: this.spawn.x,
      y: 0,
      z: this.spawn.z,
      yaw: -Math.PI / 2,
      pitch: 0,
      health: 100,
      stamina: 100,
      battery: 100,
      uvCharge: 100,
      flashlightOn: true,
      crouched: false,
      sprinting: false,
      hidingLockerId: null,
      downed: false,
      alive: true,
      escaped: false,
      holdingItem: false,
      speaking: false,
      voiceLevel: 0,
      reviveProgress: 0,
      isHost: true,
      ready: true,
      connected: true,
    };

    this.state = {
      code: 'SOLO',
      mapId: this.map.id,
      status: 'playing',
      hostId: this.youId,
      players: { [this.youId]: player },
      objectives: createObjectives(this.map),
      objectivesDelivered: 0,
      objectivesRequired: this.map.objectivesRequired,
      exitUnlocked: false,
      doors: createDoors(this.map),
      entity: {
        x: entitySpot.x,
        y: 0,
        z: entitySpot.z,
        yaw: 0,
        state: 'patrol',
        targetPlayerId: null,
        telegraphTimer: 0,
        huntTimer: 0,
        stunTimer: 0,
      },
      elapsedTime: 0,
      maxPlayers: 1,
      isPublic: false,
    };

    this.lastTime = performance.now();
    this.emit();
    this.timer = window.setInterval(() => this.tick(), 50);
  }

  private emit() {
    if (this.stopped) return;
    this.callbacks.onState(
      {
        ...this.state,
        players: { ...this.state.players, [this.youId]: { ...this.state.players[this.youId] } },
        entity: { ...this.state.entity },
        objectives: this.state.objectives.map((o) => ({ ...o })),
        doors: { ...this.state.doors },
      },
      this.youId,
    );
  }

  updateProfile(playerName: string, level: number, outfitId: OutfitId) {
    const p = this.state.players[this.youId];
    if (!p) return;
    if (playerName.trim()) p.name = playerName.trim().slice(0, 18);
    p.level = Math.max(1, Math.min(99, Math.round(level) || 1));
    p.outfitId = outfitId;
  }

  updatePlayerState(payload: {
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
  }) {
    const p = this.state.players[this.youId];
    if (!p) return;
    p.x = payload.x;
    p.y = payload.y;
    p.z = payload.z;
    p.yaw = payload.yaw;
    p.pitch = payload.pitch;
    p.flashlightOn = payload.flashlightOn;
    p.crouched = payload.crouched;
    p.sprinting = payload.sprinting;
    p.stamina = payload.stamina;
    p.battery = payload.battery;
    p.uvCharge = payload.uvCharge;
    p.hidingLockerId = payload.hidingLockerId;
  }

  interactObjective(objectiveId: string) {
    const p = this.state.players[this.youId];
    if (!p || p.downed || p.escaped || p.holdingItem) return;
    const obj = this.state.objectives.find((o) => o.id === objectiveId);
    if (!obj || obj.collectedBy || obj.delivered) return;
    if (Math.hypot(p.x - obj.x, p.z - obj.z) > 3.8) return;
    obj.collectedBy = this.youId;
    p.holdingItem = true;
    this.callbacks.onEvent({ kind: 'objective_picked', actorName: p.name, targetId: obj.id });
    this.emit();
  }

  deliverObjective() {
    const p = this.state.players[this.youId];
    if (!p || p.downed || p.escaped || !p.holdingItem) return;
    if (Math.hypot(p.x - this.exit.x, p.z - this.exit.z) > 4.4) return;
    const obj = this.state.objectives.find((o) => o.collectedBy === this.youId && !o.delivered);
    if (!obj) return;
    obj.delivered = true;
    p.holdingItem = false;
    this.state.objectivesDelivered += 1;
    this.callbacks.onEvent({ kind: 'objective_delivered', actorName: p.name });
    if (this.state.objectivesDelivered >= this.state.objectivesRequired) {
      this.state.exitUnlocked = true;
      this.callbacks.onEvent({ kind: 'exit_unlocked' });
    }
    this.emit();
  }

  toggleDoor(doorId: string) {
    const d = this.state.doors[doorId];
    if (!d) return;
    d.open = !d.open;
    this.emit();
  }

  escape() {
    const p = this.state.players[this.youId];
    if (!p || !this.state.exitUnlocked || p.downed || p.escaped) return;
    if (Math.hypot(p.x - this.exit.x, p.z - this.exit.z) > 4.6) return;
    p.escaped = true;
    this.state.status = 'victory';
    this.callbacks.onEvent({ kind: 'player_escaped', actorName: p.name });
    this.emit();
  }

  uvFlash(x: number, z: number, yaw: number) {
    const p = this.state.players[this.youId];
    if (!p || p.downed || p.escaped || this.state.status !== 'playing') return;
    const entity = this.state.entity;
    const dx = entity.x - x;
    const dz = entity.z - z;
    const dist = Math.hypot(dx, dz);
    if (dist < 12 && hasLineOfSight(this.map, { x, y: 0, z }, entity)) {
      const fx = -Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const dot = (dx * fx + dz * fz) / Math.max(0.01, dist);
      if (dot > 0.6) {
        entity.state = 'stunned';
        entity.stunTimer = 4.4;
        this.callbacks.onEvent({ kind: 'entity_stunned', actorName: p.name });
        this.emit();
      }
    }
  }

  private tick() {
    if (this.stopped || this.state.status !== 'playing') return;
    const now = performance.now();
    const dt = Math.min(0.08, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    this.state.elapsedTime += dt;
    this.pathCooldown = Math.max(0, this.pathCooldown - dt);
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);

    const p = this.state.players[this.youId];
    const entity = this.state.entity;
    const profile = this.map.entity;

    if (entity.state === 'stunned') {
      entity.stunTimer -= dt;
      if (entity.stunTimer <= 0) {
        entity.state = 'patrol';
        entity.stunTimer = 0;
      }
      this.emitAccum += dt;
      if (this.emitAccum >= 0.08) {
        this.emitAccum = 0;
        this.emit();
      }
      return;
    }

    const canSee =
      p &&
      !p.hidingLockerId &&
      !p.downed &&
      !p.escaped &&
      Math.hypot(p.x - entity.x, p.z - entity.z) < profile.detectRadius * (p.flashlightOn ? 1.15 : 0.8) &&
      hasLineOfSight(this.map, entity, p);

    const canHear =
      p &&
      !p.hidingLockerId &&
      !p.downed &&
      !p.escaped &&
      p.sprinting &&
      Math.hypot(p.x - entity.x, p.z - entity.z) < profile.hearingRadius;

    if (entity.state === 'telegraph') {
      entity.telegraphTimer -= dt;
      if (entity.telegraphTimer <= 0) {
        entity.state = 'hunt';
        entity.huntTimer = 9;
        this.callbacks.onEvent({ kind: 'entity_hunt' });
      }
    } else if (entity.state === 'hunt') {
      entity.huntTimer -= dt;
      if (p && !p.downed && !p.escaped && !p.hidingLockerId) {
        const dist = Math.hypot(p.x - entity.x, p.z - entity.z);
        if (this.pathCooldown <= 0) {
          this.pathCooldown = 0.45;
          this.currentPath = findPath(this.map, entity, p);
        }
        if (dist < profile.attackRadius && this.attackCooldown <= 0) {
          this.attackCooldown = 1.65;
          p.health = Math.max(0, p.health - 36);
          if (p.health <= 0) {
            p.downed = true;
            p.alive = false;
            this.state.status = 'defeat';
            this.callbacks.onEvent({ kind: 'player_downed', targetId: p.id });
          } else {
            this.callbacks.onEvent({ kind: 'player_hit', targetId: p.id });
            this.callbacks.onEvent({ kind: 'jumpscare', targetId: p.id });
          }
          this.emit();
        }
      } else {
        entity.huntTimer -= dt * 1.6;
      }
      if (entity.huntTimer <= 0 && !canSee) {
        entity.state = 'patrol';
      }
    } else {
      if (canSee) {
        entity.state = 'telegraph';
        entity.telegraphTimer = 1.05;
        this.callbacks.onEvent({ kind: 'entity_telegraph' });
      } else if (canHear && p) {
        entity.state = 'investigate';
        if (this.pathCooldown <= 0) {
          this.pathCooldown = 0.55;
          this.currentPath = findPath(this.map, entity, p);
        }
      }
      if (this.currentPath.length === 0) {
        if (entity.state === 'investigate') entity.state = 'patrol';
        if (this.waypoints.length > 0) {
          this.patrolTargetIdx = (this.patrolTargetIdx + 1 + Math.floor(Math.random() * 2)) % this.waypoints.length;
          const wp = this.waypoints[this.patrolTargetIdx];
          this.currentPath = findPath(this.map, entity, wp);
        }
      }
    }

    if (entity.state !== 'telegraph' && this.currentPath.length > 0) {
      const next = this.currentPath[0];
      const dx = next.x - entity.x;
      const dz = next.z - entity.z;
      const dist = Math.hypot(dx, dz);
      const ramp = 1 + Math.min(0.28, this.state.elapsedTime / 420);
      const speed =
        (entity.state === 'hunt'
          ? profile.huntSpeed * 0.92
          : entity.state === 'investigate'
            ? profile.patrolSpeed * 1.22
            : profile.patrolSpeed) * ramp;

      if (dist < 0.35) {
        this.currentPath.shift();
      } else {
        const step = Math.min(dist, speed * dt);
        entity.x += (dx / dist) * step;
        entity.z += (dz / dist) * step;
        entity.yaw = Math.atan2(dx, dz);
      }
    }

    this.emitAccum += dt;
    if (this.emitAccum >= 0.08) {
      this.emitAccum = 0;
      this.emit();
    }
  }

  dispose() {
    this.stopped = true;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
  }
}
