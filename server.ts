import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  MAP_DEFINITIONS,
  extractMapMarkers,
  gridToWorld,
  isWallCell,
  worldToGrid,
} from './src/shared/maps.ts';
import type { OutfitId } from './src/shared/outfits.ts';
import type {
  ClientMessage,
  DoorNetState,
  EntityNetState,
  MapDefinition,
  MapId,
  ObjectiveNetState,
  PlayerNetState,
  RoomState,
  RoomSummary,
  ServerMessage,
  Vec3,
} from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS = 4;
const PLAYER_COLORS = ['#6ee7b7', '#93c5fd', '#fcd34d', '#f9a8d4'];

interface ClientConn {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
}

interface RoomInternal {
  state: RoomState;
  map: MapDefinition;
  spawn: Vec3;
  exit: Vec3;
  waypoints: Vec3[];
  currentPath: Vec3[];
  pathCooldown: number;
  patrolTargetIdx: number;
  investigateTarget: Vec3 | null;
  attackCooldown: number;
  broadcastAccum: number;
  clients: Set<string>;
  emptySince: number | null;
}

const clients = new Map<string, ClientConn>();
const rooms = new Map<string, RoomInternal>();

function makeId(len = 8): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function makeRoomCode(): string {
  let code = makeId(4);
  while (rooms.has(code)) code = makeId(4);
  return code;
}

function send(ws: WebSocket, msg: ServerMessage) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
  }
}

function broadcastToRoom(room: RoomInternal, msg: ServerMessage, excludeId?: string) {
  const payload = JSON.stringify(msg);
  for (const cid of room.clients) {
    if (cid === excludeId) continue;
    const conn = clients.get(cid);
    if (conn && conn.ws.readyState === WebSocket.OPEN) {
      conn.ws.send(payload);
    }
  }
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
  const picked = shuffled.slice(0, map.objectivesRequired);
  return picked.map((spot, idx) => ({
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

function createInitialEntity(map: MapDefinition, waypoints: Vec3[]): EntityNetState {
  const spawnSpot = waypoints[waypoints.length - 1] || { x: 0, y: 0, z: 0 };
  return {
    x: spawnSpot.x,
    y: 0,
    z: spawnSpot.z,
    yaw: 0,
    state: 'patrol',
    targetPlayerId: null,
    telegraphTimer: 0,
    huntTimer: 0,
    stunTimer: 0,
  };
}

function createRoom(
  mapId: MapId,
  hostId: string,
  hostName: string,
  isPublic: boolean,
  hostLevel = 1,
  hostOutfit: OutfitId = 'operative',
): RoomInternal {
  const map = MAP_DEFINITIONS[mapId] || MAP_DEFINITIONS.hospital;
  const markers = extractMapMarkers(map);
  const code = makeRoomCode();

  const hostPlayer: PlayerNetState = {
    id: hostId,
    name: hostName.trim().slice(0, 16) || 'Survivor',
    color: PLAYER_COLORS[0],
    level: Math.max(1, Math.min(99, Number(hostLevel) || 1)),
    outfitId: hostOutfit,
    x: markers.spawn.x,
    y: 0,
    z: markers.spawn.z,
    yaw: Math.PI / 2,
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

  const room: RoomInternal = {
    state: {
      code,
      mapId: map.id,
      status: 'lobby',
      hostId,
      players: { [hostId]: hostPlayer },
      objectives: createObjectives(map),
      objectivesDelivered: 0,
      objectivesRequired: map.objectivesRequired,
      exitUnlocked: false,
      doors: createDoors(map),
      entity: createInitialEntity(map, markers.waypoints),
      elapsedTime: 0,
      maxPlayers: MAX_PLAYERS,
      isPublic,
    },
    map,
    spawn: markers.spawn,
    exit: markers.exit,
    waypoints: markers.waypoints,
    currentPath: [],
    pathCooldown: 0,
    patrolTargetIdx: 0,
    investigateTarget: null,
    attackCooldown: 0,
    broadcastAccum: 0,
    clients: new Set([hostId]),
    emptySince: null,
  };

  rooms.set(code, room);
  return room;
}

function resetMatch(room: RoomInternal, newMapId?: MapId) {
  if (newMapId && MAP_DEFINITIONS[newMapId]) {
    room.map = MAP_DEFINITIONS[newMapId];
    room.state.mapId = room.map.id;
  }
  const markers = extractMapMarkers(room.map);
  room.spawn = markers.spawn;
  room.exit = markers.exit;
  room.waypoints = markers.waypoints;
  room.currentPath = [];
  room.pathCooldown = 0;
  room.patrolTargetIdx = 0;
  room.investigateTarget = null;
  room.attackCooldown = 0;

  room.state.objectives = createObjectives(room.map);
  room.state.objectivesDelivered = 0;
  room.state.objectivesRequired = room.map.objectivesRequired;
  room.state.exitUnlocked = false;
  room.state.doors = createDoors(room.map);
  room.state.entity = createInitialEntity(room.map, markers.waypoints);
  room.state.elapsedTime = 0;

  let idx = 0;
  for (const p of Object.values(room.state.players)) {
    const offsetX = ((idx % 2) - 0.5) * 0.9;
    const offsetZ = (Math.floor(idx / 2) - 0.5) * 0.9;
    p.x = markers.spawn.x + offsetX;
    p.y = 0;
    p.z = markers.spawn.z + offsetZ;
    p.yaw = Math.PI / 2;
    p.pitch = 0;
    p.health = 100;
    p.stamina = 100;
    p.battery = 100;
    p.uvCharge = 100;
    p.flashlightOn = true;
    p.crouched = false;
    p.sprinting = false;
    p.hidingLockerId = null;
    p.downed = false;
    p.alive = true;
    p.escaped = false;
    p.holdingItem = false;
    p.reviveProgress = 0;
    idx++;
  }
}

function getRoomList(): RoomSummary[] {
  const list: RoomSummary[] = [];
  for (const room of rooms.values()) {
    if (!room.state.isPublic) continue;
    const playerCount = room.clients.size;
    if (playerCount === 0) continue;
    const host = room.state.players[room.state.hostId];
    list.push({
      code: room.state.code,
      mapId: room.state.mapId,
      hostName: host?.name || 'Host',
      playerCount,
      maxPlayers: room.state.maxPlayers,
      status: room.state.status,
    });
  }
  return list.slice(0, 16);
}

function leaveCurrentRoom(conn: ClientConn) {
  if (!conn.roomCode) return;
  const room = rooms.get(conn.roomCode);
  conn.roomCode = null;
  if (!room) return;

  room.clients.delete(conn.id);
  delete room.state.players[conn.id];

  // Drop held objective if any
  for (const obj of room.state.objectives) {
    if (obj.collectedBy === conn.id && !obj.delivered) {
      obj.collectedBy = null;
    }
  }

  broadcastToRoom(room, { type: 'player:left', playerId: conn.id });

  if (room.clients.size === 0) {
    room.emptySince = Date.now();
    return;
  }

  // Reassign host if needed
  if (room.state.hostId === conn.id) {
    const nextHostId = Array.from(room.clients)[0];
    room.state.hostId = nextHostId;
    if (room.state.players[nextHostId]) {
      room.state.players[nextHostId].isHost = true;
    }
  }
}

function checkMatchEnd(room: RoomInternal) {
  if (room.state.status !== 'playing') return;
  const players = Object.values(room.state.players);
  if (players.length === 0) return;

  const escapedCount = players.filter((p) => p.escaped).length;
  const activeRemaining = players.filter((p) => p.alive && !p.downed && !p.escaped).length;
  const downedCount = players.filter((p) => p.downed && !p.escaped).length;

  if (escapedCount > 0 && activeRemaining === 0 && downedCount === 0) {
    room.state.status = 'victory';
    broadcastToRoom(room, { type: 'room:state', room: room.state });
  } else if (activeRemaining === 0 && escapedCount === 0) {
    room.state.status = 'defeat';
    broadcastToRoom(room, { type: 'room:state', room: room.state });
  }
}

function tickRoom(room: RoomInternal, dt: number) {
  if (room.state.status !== 'playing') return;

  room.state.elapsedTime += dt;
  const entity = room.state.entity;
  const profile = room.map.entity;

  if (room.attackCooldown > 0) room.attackCooldown = Math.max(0, room.attackCooldown - dt);
  if (room.pathCooldown > 0) room.pathCooldown = Math.max(0, room.pathCooldown - dt);

  // Subtle difficulty ramp over time
  const ramp = Math.min(1.32, 1 + room.state.elapsedTime / 240);

  if (entity.state === 'stunned') {
    entity.stunTimer -= dt;
    if (entity.stunTimer <= 0) {
      entity.state = 'patrol';
      entity.targetPlayerId = null;
      room.currentPath = [];
    }
    return;
  }

  // Find closest visible or loud player
  let bestTarget: PlayerNetState | null = null;
  let bestScore = Infinity;
  let heardSpot: Vec3 | null = null;

  for (const p of Object.values(room.state.players)) {
    if (!p.alive || p.downed || p.escaped) continue;
    const dist = Math.hypot(p.x - entity.x, p.z - entity.z);

    if (p.hidingLockerId) {
      // Safe unless making voice noise right next to entity
      if (p.speaking && p.voiceLevel > 0.35 && dist < 5.5) {
        heardSpot = { x: p.x, y: 0, z: p.z };
      }
      continue;
    }

    const effectiveDetect = profile.detectRadius * (p.flashlightOn ? 1.15 : 0.72) * (p.crouched ? 0.75 : 1);
    const los = dist <= effectiveDetect && hasLineOfSight(room.map, entity, p);

    if (los && dist < bestScore) {
      bestScore = dist;
      bestTarget = p;
    } else if (!bestTarget) {
      const noiseFactor =
        (p.sprinting ? 1.0 : 0) +
        (p.speaking && p.voiceLevel > 0.12 ? 0.95 * p.voiceLevel + 0.35 : 0);
      if (noiseFactor > 0.25 && dist < profile.hearingRadius * Math.min(1.3, noiseFactor)) {
        heardSpot = { x: p.x, y: 0, z: p.z };
      }
    }
  }

  if (entity.state === 'telegraph') {
    entity.telegraphTimer -= dt;
    if (bestTarget) {
      entity.yaw = Math.atan2(bestTarget.x - entity.x, bestTarget.z - entity.z);
    }
    if (entity.telegraphTimer <= 0) {
      entity.state = 'hunt';
      entity.huntTimer = 9.0;
      broadcastToRoom(room, {
        type: 'game:event',
        kind: 'entity_hunt',
        targetId: entity.targetPlayerId ?? undefined,
      });
    }
    return;
  }

  if (entity.state === 'hunt') {
    entity.huntTimer -= dt;
    const target = entity.targetPlayerId ? room.state.players[entity.targetPlayerId] : null;
    if (bestTarget) {
      entity.targetPlayerId = bestTarget.id;
      entity.huntTimer = Math.max(entity.huntTimer, 5.5);
    } else if (!target || target.hidingLockerId || target.downed || target.escaped || !target.alive) {
      if (entity.huntTimer <= 0) {
        entity.state = 'patrol';
        entity.targetPlayerId = null;
        room.currentPath = [];
      }
    }

    const activeTarget = entity.targetPlayerId ? room.state.players[entity.targetPlayerId] : null;
    if (activeTarget && !activeTarget.hidingLockerId && !activeTarget.downed && !activeTarget.escaped && activeTarget.alive) {
      const dist = Math.hypot(activeTarget.x - entity.x, activeTarget.z - entity.z);
      if (dist <= profile.attackRadius && room.attackCooldown <= 0) {
        room.attackCooldown = 2.6;
        activeTarget.health = Math.max(0, activeTarget.health - 55);
        broadcastToRoom(room, {
          type: 'game:event',
          kind: activeTarget.health <= 0 ? 'player_downed' : 'player_hit',
          targetId: activeTarget.id,
        });
        broadcastToRoom(room, {
          type: 'game:event',
          kind: 'jumpscare',
          targetId: activeTarget.id,
        });
        if (activeTarget.health <= 0) {
          activeTarget.downed = true;
          activeTarget.sprinting = false;
          // Drop carried objective
          if (activeTarget.holdingItem) {
            activeTarget.holdingItem = false;
            for (const obj of room.state.objectives) {
              if (obj.collectedBy === activeTarget.id && !obj.delivered) {
                obj.collectedBy = null;
                obj.x = activeTarget.x;
                obj.z = activeTarget.z;
              }
            }
          }
          checkMatchEnd(room);
        }
        // Brief retreat pause after striking
        entity.state = 'stunned';
        entity.stunTimer = 2.1;
        return;
      }

      if (room.pathCooldown <= 0) {
        room.pathCooldown = 0.35;
        room.currentPath = findPath(room.map, entity, activeTarget);
      }
    } else if (entity.huntTimer <= 0) {
      entity.state = 'patrol';
      entity.targetPlayerId = null;
      room.currentPath = [];
    }
  } else {
    // Patrol or Investigate
    if (bestTarget) {
      entity.state = 'telegraph';
      entity.targetPlayerId = bestTarget.id;
      entity.telegraphTimer = 0.9;
      broadcastToRoom(room, {
        type: 'game:event',
        kind: 'entity_telegraph',
        targetId: bestTarget.id,
      });
      return;
    }

    if (heardSpot) {
      entity.state = 'investigate';
      room.investigateTarget = heardSpot;
      if (room.pathCooldown <= 0) {
        room.pathCooldown = 0.55;
        room.currentPath = findPath(room.map, entity, heardSpot);
      }
    }

    if (room.currentPath.length === 0) {
      if (entity.state === 'investigate') {
        entity.state = 'patrol';
        room.investigateTarget = null;
      }
      if (room.waypoints.length > 0) {
        room.patrolTargetIdx = (room.patrolTargetIdx + 1 + Math.floor(Math.random() * 2)) % room.waypoints.length;
        const wp = room.waypoints[room.patrolTargetIdx];
        room.currentPath = findPath(room.map, entity, wp);
      }
    }
  }

  // Move entity along currentPath
  if (room.currentPath.length > 0) {
    const next = room.currentPath[0];
    const dx = next.x - entity.x;
    const dz = next.z - entity.z;
    const dist = Math.hypot(dx, dz);
    const speed =
      (entity.state === 'hunt'
        ? profile.huntSpeed
        : entity.state === 'investigate'
          ? profile.patrolSpeed * 1.28
          : profile.patrolSpeed) * ramp;

    if (dist < 0.35) {
      room.currentPath.shift();
    } else {
      const step = Math.min(dist, speed * dt);
      entity.x += (dx / dist) * step;
      entity.z += (dz / dist) * step;
      entity.yaw = Math.atan2(dx, dz);
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size, clients: clients.size });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomList() });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = makeId(10);
    const conn: ClientConn = { id: clientId, ws, roomCode: null };
    clients.set(clientId, conn);
    send(ws, { type: 'connected', clientId });

    ws.on('message', (raw) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(String(raw)) as ClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'room:list') {
        send(ws, { type: 'room:list_result', rooms: getRoomList() });
        return;
      }

      if (msg.type === 'room:create') {
        leaveCurrentRoom(conn);
        const room = createRoom(
          msg.mapId,
          clientId,
          msg.playerName,
          msg.isPublic,
          msg.level,
          msg.outfitId,
        );
        conn.roomCode = room.state.code;
        send(ws, { type: 'room:joined', room: room.state, youId: clientId });
        return;
      }

      if (msg.type === 'room:join') {
        const code = msg.code.trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          send(ws, { type: 'room:error', message: `Room ${code} not found.` });
          return;
        }
        if (room.clients.size >= room.state.maxPlayers) {
          send(ws, { type: 'room:error', message: `Room ${code} is full.` });
          return;
        }
        leaveCurrentRoom(conn);
        conn.roomCode = code;
        room.emptySince = null;
        room.clients.add(clientId);

        const idx = Object.keys(room.state.players).length;
        const player: PlayerNetState = {
          id: clientId,
          name: msg.playerName.trim().slice(0, 16) || 'Survivor',
          color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
          level: Math.max(1, Math.min(99, Number(msg.level) || 1)),
          outfitId: msg.outfitId || 'operative',
          x: room.spawn.x + (Math.random() - 0.5) * 1.2,
          y: 0,
          z: room.spawn.z + (Math.random() - 0.5) * 1.2,
          yaw: Math.PI / 2,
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
          isHost: false,
          ready: true,
          connected: true,
        };
        room.state.players[clientId] = player;
        send(ws, { type: 'room:joined', room: room.state, youId: clientId });
        broadcastToRoom(room, { type: 'player:joined', player }, clientId);
        return;
      }

      if (msg.type === 'room:leave') {
        leaveCurrentRoom(conn);
        return;
      }

      if (!conn.roomCode) return;
      const room = rooms.get(conn.roomCode);
      if (!room) return;
      const player = room.state.players[clientId];
      if (!player) return;

      switch (msg.type) {
        case 'room:select_map': {
          if (room.state.hostId !== clientId || room.state.status !== 'lobby') return;
          if (!MAP_DEFINITIONS[msg.mapId]) return;
          resetMatch(room, msg.mapId);
          broadcastToRoom(room, { type: 'room:state', room: room.state });
          break;
        }
        case 'room:ready': {
          player.ready = Boolean(msg.ready);
          broadcastToRoom(room, { type: 'room:state', room: room.state });
          break;
        }
        case 'player:profile': {
          if (typeof msg.playerName === 'string' && msg.playerName.trim()) {
            player.name = msg.playerName.trim().slice(0, 16);
          }
          if (typeof msg.level === 'number' && Number.isFinite(msg.level)) {
            player.level = Math.max(1, Math.min(99, Math.round(msg.level)));
          }
          if (typeof msg.outfitId === 'string') {
            player.outfitId = msg.outfitId as OutfitId;
          }
          broadcastToRoom(room, { type: 'room:state', room: room.state });
          break;
        }
        case 'game:start': {
          if (room.state.hostId !== clientId) return;
          resetMatch(room);
          room.state.status = 'playing';
          broadcastToRoom(room, { type: 'room:state', room: room.state });
          break;
        }
        case 'game:restart': {
          if (room.state.hostId !== clientId) return;
          resetMatch(room);
          room.state.status = 'playing';
          broadcastToRoom(room, { type: 'room:state', room: room.state });
          break;
        }
        case 'player:state': {
          if (Number.isFinite(msg.x)) player.x = msg.x;
          if (Number.isFinite(msg.y)) player.y = msg.y;
          if (Number.isFinite(msg.z)) player.z = msg.z;
          if (Number.isFinite(msg.yaw)) player.yaw = msg.yaw;
          if (Number.isFinite(msg.pitch)) player.pitch = msg.pitch;
          player.flashlightOn = Boolean(msg.flashlightOn);
          player.crouched = Boolean(msg.crouched);
          player.sprinting = Boolean(msg.sprinting);
          player.stamina = Math.max(0, Math.min(100, Number(msg.stamina) || 0));
          player.battery = Math.max(0, Math.min(100, Number(msg.battery) || 0));
          player.uvCharge = Math.max(0, Math.min(100, Number(msg.uvCharge) || 0));
          player.hidingLockerId = msg.hidingLockerId;
          player.speaking = Boolean(msg.speaking);
          player.voiceLevel = Math.max(0, Math.min(1, Number(msg.voiceLevel) || 0));
          break;
        }
        case 'player:interact_objective': {
          if (player.downed || player.escaped || player.holdingItem) return;
          const obj = room.state.objectives.find((o) => o.id === msg.objectiveId);
          if (!obj || obj.collectedBy || obj.delivered) return;
          const dist = Math.hypot(player.x - obj.x, player.z - obj.z);
          if (dist > 3.6) return;
          obj.collectedBy = clientId;
          player.holdingItem = true;
          broadcastToRoom(room, {
            type: 'game:event',
            kind: 'objective_picked',
            actorName: player.name,
            targetId: obj.id,
          });
          broadcastToRoom(room, { type: 'room:state', room: room.state });
          break;
        }
        case 'player:deliver_objective': {
          if (player.downed || player.escaped || !player.holdingItem) return;
          const dist = Math.hypot(player.x - room.exit.x, player.z - room.exit.z);
          if (dist > 4.2) return;
          const obj = room.state.objectives.find((o) => o.collectedBy === clientId && !o.delivered);
          if (!obj) return;
          obj.delivered = true;
          player.holdingItem = false;
          room.state.objectivesDelivered += 1;
          broadcastToRoom(room, {
            type: 'game:event',
            kind: 'objective_delivered',
            actorName: player.name,
          });
          if (room.state.objectivesDelivered >= room.state.objectivesRequired) {
            room.state.exitUnlocked = true;
            broadcastToRoom(room, { type: 'game:event', kind: 'exit_unlocked' });
          }
          broadcastToRoom(room, { type: 'room:state', room: room.state });
          break;
        }
        case 'player:toggle_door': {
          const door = room.state.doors[msg.doorId];
          if (!door) return;
          door.open = !door.open;
          broadcastToRoom(room, { type: 'room:state', room: room.state });
          break;
        }
        case 'player:escape': {
          if (!room.state.exitUnlocked || player.downed || player.escaped) return;
          const dist = Math.hypot(player.x - room.exit.x, player.z - room.exit.z);
          if (dist > 4.4) return;
          player.escaped = true;
          broadcastToRoom(room, {
            type: 'game:event',
            kind: 'player_escaped',
            actorName: player.name,
          });
          checkMatchEnd(room);
          broadcastToRoom(room, { type: 'room:state', room: room.state });
          break;
        }
        case 'player:revive': {
          const target = room.state.players[msg.targetId];
          if (!target || !target.downed || target.escaped) return;
          const dist = Math.hypot(player.x - target.x, player.z - target.z);
          if (dist > 3.2) return;
          target.reviveProgress = Math.max(target.reviveProgress, Math.min(1, Number(msg.progress) || 0));
          if (target.reviveProgress >= 1) {
            target.downed = false;
            target.health = 50;
            target.reviveProgress = 0;
            broadcastToRoom(room, {
              type: 'game:event',
              kind: 'player_revived',
              actorName: player.name,
              targetId: target.id,
            });
            broadcastToRoom(room, { type: 'room:state', room: room.state });
          }
          break;
        }
        case 'player:uv_flash': {
          if (player.downed || player.escaped || room.state.status !== 'playing') return;
          const entity = room.state.entity;
          const dx = entity.x - msg.x;
          const dz = entity.z - msg.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 11.5 && hasLineOfSight(room.map, { x: msg.x, y: 0, z: msg.z }, entity)) {
            const forwardX = -Math.sin(msg.yaw);
            const forwardZ = -Math.cos(msg.yaw);
            const dot = (dx * forwardX + dz * forwardZ) / Math.max(0.01, dist);
            if (dot > 0.65) {
              entity.state = 'stunned';
              entity.stunTimer = 4.2;
              broadcastToRoom(room, {
                type: 'game:event',
                kind: 'entity_stunned',
                actorName: player.name,
              });
              broadcastToRoom(room, { type: 'room:state', room: room.state });
            }
          }
          break;
        }
        case 'chat:ping': {
          const text = String(msg.text || '').trim().slice(0, 80);
          if (!text) return;
          broadcastToRoom(room, {
            type: 'game:event',
            kind: 'chat',
            actorName: player.name,
            message: text,
          });
          break;
        }
        case 'rtc:offer': {
          const target = clients.get(msg.targetId);
          if (target && target.roomCode === room.state.code) {
            send(target.ws, { type: 'rtc:offer', fromId: clientId, sdp: msg.sdp });
          }
          break;
        }
        case 'rtc:answer': {
          const target = clients.get(msg.targetId);
          if (target && target.roomCode === room.state.code) {
            send(target.ws, { type: 'rtc:answer', fromId: clientId, sdp: msg.sdp });
          }
          break;
        }
        case 'rtc:ice': {
          const target = clients.get(msg.targetId);
          if (target && target.roomCode === room.state.code) {
            send(target.ws, { type: 'rtc:ice', fromId: clientId, candidate: msg.candidate });
          }
          break;
        }
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom(conn);
      clients.delete(clientId);
    });
  });

  // Authoritative simulation tick at 20Hz, state broadcast at 12.5Hz
  let lastTime = Date.now();
  setInterval(() => {
    const now = Date.now();
    const dt = Math.min(0.08, (now - lastTime) / 1000);
    lastTime = now;

    for (const [code, room] of rooms.entries()) {
      if (room.emptySince && now - room.emptySince > 30_000) {
        rooms.delete(code);
        continue;
      }
      tickRoom(room, dt);
      room.broadcastAccum += dt;
      if (room.state.status === 'playing' && room.broadcastAccum >= 0.08) {
        room.broadcastAccum = 0;
        broadcastToRoom(room, { type: 'room:state', room: room.state });
      }
    }
  }, 50);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`NIGHTWARD server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
