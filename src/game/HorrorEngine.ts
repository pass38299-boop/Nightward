import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MAP_DEFINITIONS, isWallCell, worldToGrid } from '../shared/maps';
import type {
  EntityNetState,
  GamePhase,
  GraphicsSettings,
  MapDefinition,
  MapId,
  RoomState,
} from '../shared/types';
import { HorrorAudioEngine } from './audio';
import { buildEntityRig, buildTeammateRig, type EntityRig } from './entityBuilder';
import { buildMapScene, type BuiltMapScene } from './mapBuilder';
import { buildFirstPersonViewModel, type FirstPersonViewModel } from './viewmodelBuilder';
import type { OutfitId } from '../shared/outfits';

export interface HudSnapshot {
  health: number;
  stamina: number;
  battery: number;
  uvCharge: number;
  flashlightOn: boolean;
  crouched: boolean;
  hiding: boolean;
  holdingItem: boolean;
  downed: boolean;
  escaped: boolean;
  threatLevel: number;
  emfReading: number; // 1 to 5
  entityState: EntityNetState['state'];
  promptText: string | null;
  promptKind: 'objective' | 'deliver' | 'escape' | 'locker' | 'door' | 'revive' | null;
  fps: number;
  renderScale: number;
  jumpscareAlpha: number;
  uvFlashAlpha: number;
  damageFlashAlpha: number;
  dreadPulse: number;
  pointerLocked: boolean;
  missionLabel: string;
  missionDistance: number;
  missionAngle: number; // degrees relative to look direction
  missionKind: 'collect' | 'deliver' | 'escape';
  nearPlayers: { id: string; distance: number }[];
}

export interface EngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onLocalStateSend: (payload: {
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
  }) => void;
  onInteractObjective: (objectiveId: string) => void;
  onDeliverObjective: () => void;
  onToggleDoor: (doorId: string) => void;
  onEscape: () => void;
  onReviveTick: (targetId: string, progress: number) => void;
  onUvFlash: (x: number, z: number, yaw: number) => void;
  onPauseRequest: () => void;
}

const isSoftwareGl = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _tmpVec = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export class HorrorEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private flashlight: THREE.SpotLight;
  private flashlightTarget: THREE.Object3D;
  private fillLight: THREE.HemisphereLight;
  private playerLight: THREE.PointLight;
  private mapScene: BuiltMapScene | null = null;
  private entityRig: EntityRig | null = null;
  private viewModel: FirstPersonViewModel;
  private localDustPoints: THREE.Points | null = null;
  private equippedOutfitId: OutfitId = 'operative';
  private teammates = new Map<
    string,
    {
      rig: ReturnType<typeof buildTeammateRig>;
      targetPos: THREE.Vector3;
      targetYaw: number;
    }
  >();

  private currentMap: MapDefinition = MAP_DEFINITIONS.hospital;
  private phase: GamePhase = 'title';
  private settings: GraphicsSettings;
  private callbacks: EngineCallbacks;
  private audio: HorrorAudioEngine;

  // Player state
  private playerX = 0;
  private playerY = 1.68;
  private playerZ = 0;
  private yaw = Math.PI / 2;
  private pitch = 0;
  private health = 100;
  private stamina = 100;
  private battery = 100;
  private uvCharge = 100;
  private flashlightOn = true;
  private crouched = false;
  private sprinting = false;
  private hidingLockerId: string | null = null;
  private holdingItem = false;
  private downed = false;
  private escaped = false;
  private bobTime = 0;
  private shakeIntensity = 0;
  private ghostCryCooldown = 2.4;
  private dreadPulse = 0;
  private cameraRoll = 0;
  private jumpscareTimer = 0;
  private uvFlashAlpha = 0;
  private damageFlashAlpha = 0;
  private reviveTargetId: string | null = null;
  private reviveProgress = 0;

  // Room state mirror
  private roomState: RoomState | null = null;
  private youId = '';
  private entityRenderPos = new THREE.Vector3();
  private entityTargetPos = new THREE.Vector3();
  private entityYaw = 0;
  private entityTargetYaw = 0;

  // Controls
  private keys = new Set<string>();
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprintHeld = false;
  private pointerLocked = false;
  private isTouchDevice = false;

  // Loop & performance
  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsed = 0;
  private netSendAccum = 0;
  private hudSendAccum = 0;
  private fpsSamples: number[] = [];
  private currentFps = 60;
  private dynamicScale = 1.0;
  private activeContextTarget: {
    kind: HudSnapshot['promptKind'];
    text: string;
    id?: string;
    pos?: { x: number; z: number };
    facing?: number;
  } | null = null;

  constructor(
    container: HTMLElement,
    settings: GraphicsSettings,
    audio: HorrorAudioEngine,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.settings = { ...settings };
    this.dynamicScale = settings.renderScale;
    this.audio = audio;
    this.callbacks = callbacks;
    this.isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      72,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.08,
      90,
    );

    this.renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && settings.preset !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.38;
    this.renderer.shadowMap.enabled = !isSoftwareGl && settings.shadows;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.applyPixelRatio();
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    // Zero-dependency PMREM RoomEnvironment for Unreal-style metallic & wet floor reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Base warm/cool hemisphere fill (Lumen-inspired bounce tint)
    this.fillLight = new THREE.HemisphereLight('#54747a', '#121818', 0.82);
    this.scene.add(this.fillLight);

    // Attach realistic FPP hands + flashlight viewmodel to camera
    this.scene.add(this.camera);
    this.viewModel = buildFirstPersonViewModel(this.equippedOutfitId);
    this.camera.add(this.viewModel.root);

    // Volumetric floating dust motes catching the player's flashlight beam
    const moteCount = 90;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      motePositions[i * 3] = (Math.random() - 0.5) * 4.5;
      motePositions[i * 3 + 1] = (Math.random() - 0.5) * 2.8;
      motePositions[i * 3 + 2] = -0.6 - Math.random() * 7.5;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: '#dce8ed',
      size: 0.022,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.localDustPoints = new THREE.Points(moteGeo, moteMat);
    this.camera.add(this.localDustPoints);

    // Player flashlight & subtle personal bounce light
    this.flashlight = new THREE.SpotLight('#fff6e2', 14.5, 28, Math.PI / 4.9, 0.52, 1.24);
    this.flashlight.castShadow = !isSoftwareGl && settings.shadows;
    const shadowRes = settings.preset === 'ultra' ? 1024 : 512;
    this.flashlight.shadow.mapSize.set(shadowRes, shadowRes);
    this.flashlight.shadow.bias = -0.0004;
    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight, this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    this.playerLight = new THREE.PointLight('#bad6dc', 1.28, 7.8, 1.45);
    this.scene.add(this.playerLight);

    this.loadMap('hospital');
    this.bindEvents();

    if (!isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTimestamp = performance.now();
    this.loop();
  }

  private applyPixelRatio() {
    const base = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    const ratio = isSoftwareGl
      ? Math.max(0.75, Math.min(1, this.settings.renderScale))
      : Math.max(0.5, Math.min(2, base * this.dynamicScale));
    this.renderer.setPixelRatio(ratio);
  }

  updateSettings(next: GraphicsSettings) {
    const presetChanged = next.preset !== this.settings.preset;
    const shadowChanged = next.shadows !== this.settings.shadows;
    this.settings = { ...next };
    this.dynamicScale = next.renderScale;
    this.renderer.shadowMap.enabled = !isSoftwareGl && next.shadows;
    this.flashlight.castShadow = !isSoftwareGl && next.shadows;
    const shadowRes = next.preset === 'ultra' ? 1024 : 512;
    this.flashlight.shadow.mapSize.set(shadowRes, shadowRes);
    this.applyPixelRatio();
    if (presetChanged || shadowChanged) {
      this.loadMap(this.currentMap.id);
    }
  }

  setOutfit(outfitId: OutfitId) {
    this.equippedOutfitId = outfitId;
    this.viewModel.setOutfit(outfitId);
  }

  clearTeammates() {
    for (const tm of this.teammates.values()) {
      this.scene.remove(tm.rig.root);
      tm.rig.dispose();
    }
    this.teammates.clear();
  }

  resetMatchState() {
    this.health = 100;
    this.stamina = 100;
    this.battery = 100;
    this.uvCharge = 100;
    this.flashlightOn = true;
    this.crouched = false;
    this.sprinting = false;
    this.hidingLockerId = null;
    this.holdingItem = false;
    this.downed = false;
    this.escaped = false;
    this.bobTime = 0;
    this.shakeIntensity = 0;
    this.ghostCryCooldown = 2.4;
    this.dreadPulse = 0;
    this.cameraRoll = 0;
    this.jumpscareTimer = 0;
    this.uvFlashAlpha = 0;
    this.damageFlashAlpha = 0;
    this.reviveTargetId = null;
    this.reviveProgress = 0;
    this.activeContextTarget = null;
    this.keys.clear();
    this.touchMoveX = 0;
    this.touchMoveY = 0;
    this.touchSprintHeld = false;
  }

  setPhase(phase: GamePhase) {
    this.phase = phase;
    this.viewModel.root.visible = phase === 'playing';
    if (phase !== 'playing') {
      this.keys.clear();
      this.touchMoveX = 0;
      this.touchMoveY = 0;
      this.touchSprintHeld = false;
      this.sprinting = false;
      if (document.pointerLockElement === this.renderer.domElement) {
        document.exitPointerLock?.();
      }
    }
  }

  loadMap(mapId: MapId) {
    const map = MAP_DEFINITIONS[mapId] || MAP_DEFINITIONS.hospital;
    this.currentMap = map;

    if (this.mapScene) {
      this.scene.remove(this.mapScene.group);
      this.mapScene.dispose();
    }
    if (this.entityRig) {
      this.scene.remove(this.entityRig.root);
      this.entityRig.dispose();
    }

    const atmo = map.atmosphere;
    this.scene.background = new THREE.Color(atmo.bgColor);
    this.scene.fog = new THREE.FogExp2(atmo.fogColor, atmo.fogDensity);
    this.fillLight.color.set(atmo.ambientSky);
    this.fillLight.groundColor.set(atmo.ambientGround);
    this.fillLight.intensity = atmo.ambientIntensity;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.mapScene = buildMapScene(
      map,
      this.settings.preset,
      maxAniso,
      !isSoftwareGl && this.settings.shadows,
    );
    this.scene.add(this.mapScene.group);

    this.entityRig = buildEntityRig(map.entity);
    this.scene.add(this.entityRig.root);

    // Place player at spawn
    this.playerX = this.mapScene.spawnPos.x;
    this.playerZ = this.mapScene.spawnPos.z;
    this.playerY = 1.68;
    this.yaw = -Math.PI / 2;
    this.pitch = 0;
    this.resetMatchState();
    this.roomState = null;

    // Place entity down the corridor for atmospheric title shot
    this.entityRenderPos.set(
      this.mapScene.spawnPos.x + 11,
      0,
      this.mapScene.spawnPos.z + 3.6,
    );
    this.entityTargetPos.copy(this.entityRenderPos);
    this.entityRig.root.position.copy(this.entityRenderPos);
  }

  syncRoomState(room: RoomState, youId: string) {
    const mapChanged = room.mapId !== this.currentMap.id;
    this.roomState = room;
    this.youId = youId;
    if (mapChanged) {
      this.loadMap(room.mapId);
    }

    const me = room.players[youId];
    if (me) {
      this.health = me.health;
      this.holdingItem = me.holdingItem;
      this.downed = me.downed;
      this.escaped = me.escaped;
      // Snap on match start if far away from spawn
      if (room.elapsedTime < 0.5 && Math.hypot(this.playerX - me.x, this.playerZ - me.z) > 4) {
        this.playerX = me.x;
        this.playerZ = me.z;
        this.hidingLockerId = null;
        this.stamina = 100;
        this.battery = 100;
        this.uvCharge = 100;
        this.flashlightOn = true;
      }
    }

    // Sync entity target
    this.entityTargetPos.set(room.entity.x, 0, room.entity.z);
    this.entityTargetYaw = room.entity.yaw;

    // Sync doors
    if (this.mapScene) {
      for (const [id, dState] of Object.entries(room.doors)) {
        const dv = this.mapScene.doors[id];
        if (dv) {
          dv.open = dState.open;
          dv.targetAngle = dState.open ? Math.PI * 0.48 : 0;
        }
      }

      // Exit unlock state
      if (room.exitUnlocked) {
        this.mapScene.exitGateMat.emissive.set('#22c55e');
        this.mapScene.exitGateMat.emissiveIntensity = 1.1;
        this.mapScene.exitBeacon.color.set('#22c55e');
      } else {
        this.mapScene.exitGateMat.emissive.set('#ef4444');
        this.mapScene.exitGateMat.emissiveIntensity = 0.7;
        this.mapScene.exitBeacon.color.set('#ef4444');
      }

      // Sync objective pickups
      const activeIds = new Set<string>();
      for (const obj of room.objectives) {
        if (obj.collectedBy || obj.delivered) continue;
        activeIds.add(obj.id);
        let vis = this.mapScene.objectiveMeshes.get(obj.id);
        if (!vis) {
          const g = new THREE.Group();
          const core = new THREE.Mesh(
            new THREE.OctahedronGeometry(0.24, 0),
            new THREE.MeshStandardMaterial({
              color: this.currentMap.atmosphere.accentLightColor,
              emissive: this.currentMap.atmosphere.accentLightColor,
              emissiveIntensity: 1.4,
              roughness: 0.25,
              metalness: 0.65,
            }),
          );
          core.position.y = 0.95;
          g.add(core);
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.36, 0.025, 6, 18),
            new THREE.MeshBasicMaterial({ color: this.currentMap.atmosphere.accentLightColor }),
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.y = 0.95;
          g.add(ring);
          const beam = new THREE.Mesh(
            new THREE.CylinderGeometry(0.035, 0.14, 3.1, 8, 1, true),
            new THREE.MeshBasicMaterial({
              color: this.currentMap.atmosphere.accentLightColor,
              transparent: true,
              opacity: 0.22,
              depthWrite: false,
              side: THREE.DoubleSide,
              blending: THREE.AdditiveBlending,
            }),
          );
          beam.position.y = 1.65;
          g.add(beam);
          const glow = new THREE.PointLight(this.currentMap.atmosphere.accentLightColor, 3.2, 6.5, 1.5);
          glow.position.y = 1.05;
          g.add(glow);
          this.mapScene.group.add(g);
          vis = { id: obj.id, group: g, glow };
          this.mapScene.objectiveMeshes.set(obj.id, vis);
        }
        vis.group.position.set(obj.x, 0, obj.z);
        vis.group.visible = true;
      }

      for (const [id, vis] of this.mapScene.objectiveMeshes.entries()) {
        if (!activeIds.has(id)) {
          vis.group.visible = false;
        }
      }
    }

    // Sync remote teammates with matching Store outfits & 3D Name + Level tags
    const presentIds = new Set<string>();
    for (const p of Object.values(room.players)) {
      if (p.id === youId) continue;
      presentIds.add(p.id);
      let tm = this.teammates.get(p.id);
      if (!tm) {
        const rig = buildTeammateRig(p.outfitId || 'operative', p.name, p.level || 1);
        this.scene.add(rig.root);
        tm = {
          rig,
          targetPos: new THREE.Vector3(p.x, 0, p.z),
          targetYaw: p.yaw,
        };
        tm.rig.root.position.copy(tm.targetPos);
        this.teammates.set(p.id, tm);
      } else {
        tm.rig.updateProfile(p.outfitId || 'operative', p.name, p.level || 1);
      }
      tm.targetPos.set(p.x, 0, p.z);
      tm.targetYaw = p.yaw;
      tm.rig.flashlight.visible = p.flashlightOn && !p.hidingLockerId && !p.escaped;
      tm.rig.root.visible = !p.hidingLockerId && !p.escaped;
      tm.rig.body.rotation.x = p.downed ? -Math.PI / 2.2 : p.crouched ? 0.25 : 0;
      tm.rig.body.position.y = p.downed ? 0.3 : p.crouched ? -0.35 : 0;
    }

    for (const [id, tm] of this.teammates.entries()) {
      if (!presentIds.has(id)) {
        this.scene.remove(tm.rig.root);
        tm.rig.dispose();
        this.teammates.delete(id);
      }
    }
  }

  triggerJumpscare() {
    this.jumpscareTimer = 0.95;
    this.shakeIntensity = 0.35;
    this.damageFlashAlpha = 0.95;
    this.audio.playJumpscare();
  }

  triggerDeathScream() {
    this.jumpscareTimer = 1.25;
    this.shakeIntensity = 0.44;
    this.damageFlashAlpha = 1.0;
    this.audio.playDeathScream();
  }

  triggerDamageFlash() {
    this.damageFlashAlpha = 0.85;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.22);
  }

  // Mobile control API
  setTouchMove(x: number, y: number) {
    this.touchMoveX = Math.max(-1, Math.min(1, x));
    this.touchMoveY = Math.max(-1, Math.min(1, y));
  }

  addLookDelta(dx: number, dy: number) {
    if (this.phase !== 'playing' || this.escaped) return;
    const sens = 0.0028 * this.settings.sensitivity;
    this.yaw -= dx * sens;
    this.pitch = Math.max(-1.25, Math.min(1.25, this.pitch - dy * sens));
  }

  setTouchSprint(held: boolean) {
    this.touchSprintHeld = held;
  }

  toggleFlashlight() {
    if (this.battery <= 1) return;
    this.flashlightOn = !this.flashlightOn;
    this.viewModel.triggerFlashlightClick();
    this.audio.playClick();
  }

  toggleCrouch() {
    if (this.hidingLockerId) return;
    this.crouched = !this.crouched;
  }

  triggerUvFlash() {
    if (this.uvCharge < 35 || this.downed || this.escaped || this.hidingLockerId) return;
    this.uvCharge = Math.max(0, this.uvCharge - 65);
    this.uvFlashAlpha = 0.92;
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.14);
    this.viewModel.triggerUvSurge();
    this.audio.playUvFlash();
    this.callbacks.onUvFlash(this.playerX, this.playerZ, this.yaw);
  }

  triggerInteract() {
    if (this.phase !== 'playing' || this.downed || this.escaped) return;
    if (this.hidingLockerId) {
      this.hidingLockerId = null;
      this.viewModel.triggerInteractReach();
      this.audio.playDoor();
      return;
    }
    const target = this.activeContextTarget;
    if (!target) return;
    this.viewModel.triggerInteractReach();
    if (target.kind === 'objective' && target.id) {
      this.callbacks.onInteractObjective(target.id);
      this.audio.playPickup();
    } else if (target.kind === 'deliver') {
      this.callbacks.onDeliverObjective();
      this.audio.playPickup();
    } else if (target.kind === 'escape') {
      this.callbacks.onEscape();
    } else if (target.kind === 'door' && target.id) {
      this.callbacks.onToggleDoor(target.id);
      this.audio.playDoor();
    } else if (target.kind === 'locker' && target.id && target.pos) {
      this.hidingLockerId = target.id;
      this.playerX = target.pos.x;
      this.playerZ = target.pos.z;
      if (typeof target.facing === 'number') {
        this.yaw = target.facing;
      }
      this.audio.playDoor();
    } else if (target.kind === 'revive' && target.id) {
      if (this.reviveTargetId !== target.id) {
        this.reviveTargetId = target.id;
        this.reviveProgress = 0;
      }
      this.reviveProgress = Math.min(1, this.reviveProgress + 0.34);
      this.callbacks.onReviveTick(target.id, this.reviveProgress);
      if (this.reviveProgress >= 1) {
        this.reviveTargetId = null;
        this.reviveProgress = 0;
      }
    }
  }

  requestPointerLock() {
    if (this.isTouchDevice || this.phase !== 'playing') return;
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // ignore
    }
  }

  private bindEvents() {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
  }

  private onResize = () => {
    const w = Math.max(1, this.container.clientWidth || window.innerWidth);
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.applyPixelRatio();
  };

  private onBlur = () => {
    this.keys.clear();
    this.touchSprintHeld = false;
  };

  private onPointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
  };

  private onMouseMove = (ev: MouseEvent) => {
    if (!this.pointerLocked || this.phase !== 'playing') return;
    this.addLookDelta(ev.movementX, ev.movementY);
  };

  private onKeyDown = (ev: KeyboardEvent) => {
    if (this.phase !== 'playing') return;
    if (ev.repeat) return;
    this.keys.add(ev.code);
    if (ev.code === 'KeyF') this.toggleFlashlight();
    else if (ev.code === 'KeyC') this.toggleCrouch();
    else if (ev.code === 'KeyE') this.triggerInteract();
    else if (ev.code === 'KeyQ' || ev.code === 'Space') this.triggerUvFlash();
    else if (ev.code === 'Escape') this.callbacks.onPauseRequest();
  };

  private onKeyUp = (ev: KeyboardEvent) => {
    this.keys.delete(ev.code);
  };

  private resolveCollision(x: number, z: number, radius = 0.42): { x: number; z: number } {
    const map = this.currentMap;
    let outX = x;
    let outZ = z;
    const cell = map.cellSize;
    const halfW = (map.grid[0].length * cell) / 2;
    const halfH = (map.grid.length * cell) / 2;

    const g = worldToGrid(map, outX, outZ);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = g.gx + dx;
        const nz = g.gz + dz;
        if (!isWallCell(map, nx, nz)) continue;
        const minX = nx * cell - halfW;
        const maxX = minX + cell;
        const minZ = nz * cell - halfH;
        const maxZ = minZ + cell;

        const closestX = Math.max(minX, Math.min(outX, maxX));
        const closestZ = Math.max(minZ, Math.min(outZ, maxZ));
        const distX = outX - closestX;
        const distZ = outZ - closestZ;
        const distSq = distX * distX + distZ * distZ;
        if (distSq < radius * radius) {
          const dist = Math.sqrt(distSq) || 0.0001;
          const overlap = radius - dist;
          outX += (distX / dist) * overlap;
          outZ += (distZ / dist) * overlap;
        }
      }
    }
    return { x: outX, z: outZ };
  }

  private computeContextTarget() {
    if (!this.roomState || !this.mapScene || this.downed || this.escaped) {
      this.activeContextTarget = null;
      return;
    }
    if (this.hidingLockerId) {
      this.activeContextTarget = { kind: 'locker', text: 'Exit Locker' };
      return;
    }

    // 1. Revive downed teammate
    for (const p of Object.values(this.roomState.players)) {
      if (p.id === this.youId || !p.downed || p.escaped) continue;
      if (Math.hypot(p.x - this.playerX, p.z - this.playerZ) < 2.6) {
        this.activeContextTarget = {
          kind: 'revive',
          text: `Revive ${p.name}`,
          id: p.id,
        };
        return;
      }
    }

    // 2. Exit / deliver objective
    const exitDist = Math.hypot(
      this.mapScene.exitPos.x - this.playerX,
      this.mapScene.exitPos.z - this.playerZ,
    );
    if (exitDist < 3.4) {
      if (this.roomState.exitUnlocked) {
        this.activeContextTarget = { kind: 'escape', text: 'Escape Now' };
        return;
      }
      if (this.holdingItem) {
        this.activeContextTarget = {
          kind: 'deliver',
          text: `Install ${this.currentMap.objectiveItemName}`,
        };
        return;
      }
    }

    // 3. Pick up objective
    if (!this.holdingItem) {
      for (const obj of this.roomState.objectives) {
        if (obj.collectedBy || obj.delivered) continue;
        if (Math.hypot(obj.x - this.playerX, obj.z - this.playerZ) < 2.7) {
          this.activeContextTarget = {
            kind: 'objective',
            text: `Take ${this.currentMap.objectiveItemName}`,
            id: obj.id,
          };
          return;
        }
      }
    }

    // 4. Hiding Locker
    for (const l of this.mapScene.lockers) {
      if (Math.hypot(l.pos.x - this.playerX, l.pos.z - this.playerZ) < 2.2) {
        this.activeContextTarget = {
          kind: 'locker',
          text: 'Hide in Locker',
          id: l.id,
          pos: l.pos,
          facing: l.facing,
        };
        return;
      }
    }

    // 5. Doors
    for (const d of this.currentMap.doors) {
      const dv = this.mapScene.doors[d.id];
      if (!dv) continue;
      if (Math.hypot(dv.pivot.position.x - this.playerX, dv.pivot.position.z - this.playerZ) < 2.8) {
        this.activeContextTarget = {
          kind: 'door',
          text: dv.open ? 'Close Door' : 'Open Door',
          id: d.id,
        };
        return;
      }
    }

    this.activeContextTarget = null;
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTimestamp) / 1000;

    // Optional FPS cap pacing on real GPUs
    if (!isSoftwareGl && this.settings.fpsCap < 120) {
      const minInterval = 1 / this.settings.fpsCap - 0.002;
      if (rawDt < minInterval) {
        this.frameId = requestAnimationFrame(this.loop);
        return;
      }
    }

    this.lastTimestamp = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.elapsed += dt;

    // Rolling FPS meter
    const instFps = Math.min(240, 1 / Math.max(0.004, rawDt));
    this.fpsSamples.push(instFps);
    if (this.fpsSamples.length > 24) this.fpsSamples.shift();
    this.currentFps = Math.round(
      this.fpsSamples.reduce((a, b) => a + b, 0) / this.fpsSamples.length,
    );

    // Dynamic Resolution Optimizer for smooth low-end mobile FPS
    if (!isSoftwareGl && this.settings.dynamicResolution && this.fpsSamples.length >= 20) {
      const target = Math.min(60, this.settings.fpsCap);
      if (this.currentFps < target * 0.78 && this.dynamicScale > 0.55) {
        this.dynamicScale = Math.max(0.55, this.dynamicScale - 0.003);
        this.applyPixelRatio();
      } else if (this.currentFps > target * 0.96 && this.dynamicScale < this.settings.renderScale) {
        this.dynamicScale = Math.min(this.settings.renderScale, this.dynamicScale + 0.0015);
        this.applyPixelRatio();
      }
    }

    this.stepScene(dt);
    this.renderer.render(this.scene, this.camera);

    if (isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private stepScene(dt: number) {
    // Animate flickering overhead lights & dust motes
    if (this.mapScene) {
      for (const fl of this.mapScene.flickerLights) {
        const wave = Math.sin(this.elapsed * (6 + fl.flicker * 10) + fl.phase);
        const snap = fl.flicker > 0.4 && Math.sin(this.elapsed * 21 + fl.phase) > 0.94 ? 0.18 : 1;
        fl.light.intensity = fl.baseIntensity * (0.86 + wave * 0.14 * fl.flicker) * snap;
        fl.bulbMat.opacity = 0.65 + 0.35 * snap;
      }

      // Smooth door pivots
      for (const dv of Object.values(this.mapScene.doors)) {
        dv.pivot.rotation.y = THREE.MathUtils.damp(dv.pivot.rotation.y, dv.targetAngle, 7, dt);
      }

      // Objective bob & spin
      for (const vis of this.mapScene.objectiveMeshes.values()) {
        if (!vis.group.visible) continue;
        vis.group.rotation.y += dt * 1.4;
        vis.group.position.y = Math.sin(this.elapsed * 2.6) * 0.1;
      }

      // Gentle dust drift
      this.mapScene.dustPoints.rotation.y = this.elapsed * 0.015;
    }

    // Update flashes & shake decay
    this.uvFlashAlpha = Math.max(0, this.uvFlashAlpha - dt * 2.6);
    this.damageFlashAlpha = Math.max(0, this.damageFlashAlpha - dt * 1.8);
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 0.9);
    if (this.jumpscareTimer > 0) this.jumpscareTimer = Math.max(0, this.jumpscareTimer - dt);

    if (this.phase === 'title' || this.phase === 'lobby') {
      // Atmospheric slow corridor pan on Title & Lobby screens
      const base = this.mapScene?.spawnPos || { x: 0, z: 0 };
      const pan = Math.sin(this.elapsed * 0.28) * 1.4;
      this.camera.position.set(base.x + 1.2 + pan * 0.4, 1.55 + Math.sin(this.elapsed * 0.6) * 0.08, base.z + 3.2);
      this.camera.lookAt(base.x + 8.5, 1.45, base.z + 3.2 + pan * 0.5);
      this.flashlight.position.copy(this.camera.position);
      this.flashlightTarget.position.set(base.x + 14, 1.35, base.z + 3.2 + pan * 0.3);
      this.flashlight.intensity = 10.5;
      if (this.entityRig && this.mapScene) {
        this.entityRig.root.position.set(base.x + 10.5 + Math.sin(this.elapsed * 0.45) * 1.2, 0, base.z + 3.2);
        this.entityRig.root.rotation.y = -Math.PI / 2;
        this.entityRig.update(dt, this.elapsed, 'patrol', 0.4);
      }
      return;
    }

    // Player movement during gameplay
    let moving = false;
    if (this.phase === 'playing' && !this.downed && !this.escaped && !this.hidingLockerId) {
      let inputF = 0;
      let inputR = 0;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputF += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputF -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputR += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputR -= 1;

      inputF -= this.touchMoveY;
      inputR += this.touchMoveX;

      const mag = Math.hypot(inputF, inputR);
      if (mag > 0.08) {
        const clamped = Math.min(1, mag);
        inputF = (inputF / mag) * clamped;
        inputR = (inputR / mag) * clamped;
        moving = true;
      } else {
        inputF = 0;
        inputR = 0;
      }

      const wantsSprint = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprintHeld) && moving && !this.crouched;
      if (wantsSprint && this.stamina > 2) {
        this.sprinting = true;
        this.stamina = Math.max(0, this.stamina - dt * 24);
      } else {
        this.sprinting = false;
        this.stamina = Math.min(100, this.stamina + dt * (moving ? 9 : 16));
      }

      const speed = this.sprinting ? 5.9 : this.crouched ? 2.15 : 3.65;
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _right.crossVectors(_forward, _up).normalize();

      const nx = this.playerX + (_forward.x * inputF + _right.x * inputR) * speed * dt;
      const nz = this.playerZ + (_forward.z * inputF + _right.z * inputR) * speed * dt;
      const col = this.resolveCollision(nx, nz, 0.44);
      this.playerX = col.x;
      this.playerZ = col.z;

      if (moving) {
        this.bobTime += dt * (this.sprinting ? 11.5 : this.crouched ? 5.2 : 7.8);
      }
    } else {
      this.sprinting = false;
    }

    // Battery & UV recharge
    if (this.flashlightOn && this.phase === 'playing') {
      this.battery = Math.max(0, this.battery - dt * 0.72);
      if (this.battery <= 0) this.flashlightOn = false;
    } else if (this.phase === 'playing') {
      this.battery = Math.min(100, this.battery + dt * 2.1);
    }
    this.uvCharge = Math.min(100, this.uvCharge + dt * 7.5);

    // Animate floating flashlight volumetric dust motes
    if (this.localDustPoints) {
      this.localDustPoints.visible = this.flashlightOn && this.phase === 'playing' && !this.hidingLockerId;
      this.localDustPoints.rotation.z = Math.sin(this.elapsed * 0.22) * 0.14;
      this.localDustPoints.position.y = Math.sin(this.elapsed * 0.45) * 0.08;
    }

    // Calculate ghost proximity threat first so camera shake, FOV breath, and ghost cry sound react realistically
    let threatLevel = 0;
    let entityDist = 999;
    let entityState: EntityNetState['state'] = 'patrol';
    if (this.entityRig) {
      this.entityRenderPos.lerp(this.entityTargetPos, 1 - Math.exp(-10 * dt));
      const dYaw = Math.atan2(
        Math.sin(this.entityTargetYaw - this.entityYaw),
        Math.cos(this.entityTargetYaw - this.entityYaw),
      );
      this.entityYaw += dYaw * (1 - Math.exp(-10 * dt));

      entityState = this.roomState?.entity.state || 'patrol';
      entityDist = Math.hypot(
        this.entityRenderPos.x - this.playerX,
        this.entityRenderPos.z - this.playerZ,
      );
      threatLevel = Math.max(0, Math.min(1, 1 - entityDist / 18));
      if (entityState === 'hunt') threatLevel = Math.max(threatLevel, 0.72);
      if (entityState === 'telegraph') threatLevel = Math.max(threatLevel, 0.58);
      this.entityRig.update(dt, this.elapsed, entityState, entityState === 'hunt' ? 1 : 0.45);
    }

    // Ghost cry sound + subtle impulse micro-shake when ghost is nearby
    this.dreadPulse = Math.max(0, this.dreadPulse - dt * 0.85);
    if (this.phase === 'playing' && !this.escaped && entityDist < 17 && entityState !== 'stunned') {
      this.ghostCryCooldown -= dt;
      if (this.ghostCryCooldown <= 0) {
        const proximity = Math.max(0.18, Math.min(1, 1 - entityDist / 17));
        this.audio.playGhostCry(proximity);
        this.dreadPulse = Math.min(1, 0.35 + proximity * 0.65);
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.032 + proximity * 0.058);
        this.ghostCryCooldown = (entityState === 'hunt' ? 3.2 : 5.4) + Math.random() * 3.4;
      }
    } else if (this.ghostCryCooldown > 1.8) {
      this.ghostCryCooldown = 1.8;
    }

    // Subtle organic breathing + strafe roll + continuous proximity dread micro-shake
    const strafeInput =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) +
      this.touchMoveX;
    const targetRoll = -strafeInput * 0.018 + (this.shakeIntensity > 0.01 ? Math.sin(this.elapsed * 32) * this.shakeIntensity * 0.14 : 0);
    this.cameraRoll = THREE.MathUtils.damp(this.cameraRoll, targetRoll, 9, dt);

    const breatheOffset = !moving ? Math.sin(this.elapsed * 1.9) * 0.009 : 0;
    const targetHeight = this.downed ? 0.55 : this.crouched ? 1.08 : 1.66;
    const bobOffset = moving ? Math.sin(this.bobTime) * (this.sprinting ? 0.068 : 0.038) : 0;
    this.playerY = THREE.MathUtils.damp(this.playerY, targetHeight + bobOffset + breatheOffset, 12, dt);

    // Subtle continuous camera micro-shake when ghost lurks close (scales smoothly, never jarring)
    const proximityShake =
      this.phase === 'playing' && threatLevel > 0.28
        ? Math.pow((threatLevel - 0.28) / 0.72, 1.7) * 0.028
        : 0;
    const totalShake = this.shakeIntensity + proximityShake;
    const shakeX = (Math.sin(this.elapsed * 43.1) * 0.65 + (Math.random() - 0.5) * 0.7) * totalShake;
    const shakeY = (Math.cos(this.elapsed * 37.7) * 0.65 + (Math.random() - 0.5) * 0.7) * totalShake;
    this.camera.position.set(this.playerX + shakeX, this.playerY + shakeY, this.playerZ);

    const euler = new THREE.Euler(this.pitch, this.yaw, this.cameraRoll, 'YXZ');
    this.camera.quaternion.setFromEuler(euler);

    // Jumpscare lunge zoom & subtle dread breathing FOV (wider base FOV on landscape phones)
    const baseFov = this.camera.aspect > 1.35 ? 76 : 72;
    const dreadFov = this.phase === 'playing' && threatLevel > 0.5 ? -3.2 * ((threatLevel - 0.5) * 2) : 0;
    const targetFov = this.jumpscareTimer > 0 ? 54 : (this.sprinting ? baseFov + 6 : baseFov) + dreadFov;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
    this.camera.updateProjectionMatrix();

    // Smoothly damped flashlight rig
    _tmpVec.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.flashlight.position.set(this.playerX, this.playerY - 0.14, this.playerZ);
    this.flashlightTarget.position.set(
      this.playerX + _tmpVec.x * 12,
      this.playerY + _tmpVec.y * 12,
      this.playerZ + _tmpVec.z * 12,
    );
    const flickerNearGhost = this.phase === 'playing' && entityDist < 7.5 && Math.sin(this.elapsed * 31) > 0.76 ? 0.42 : 1;
    const flickerLow = this.battery < 18 && Math.sin(this.elapsed * 26) > 0.65 ? 0.25 : 1;
    this.flashlight.intensity = this.flashlightOn
      ? (this.uvFlashAlpha > 0.2 ? 34 : 14.5) * flickerLow * flickerNearGhost
      : 0;
    this.flashlight.color.set(this.uvFlashAlpha > 0.2 ? '#7dd3fc' : '#fff5e0');
    this.playerLight.position.copy(this.camera.position);

    // Apply entity transform (including jumpscare pull-in)
    if (this.entityRig) {
      if (this.jumpscareTimer > 0) {
        this.entityRig.root.position.set(
          this.playerX + _tmpVec.x * 1.45,
          0,
          this.playerZ + _tmpVec.z * 1.45,
        );
        this.entityRig.root.rotation.y = this.yaw;
      } else {
        this.entityRig.root.position.copy(this.entityRenderPos);
        this.entityRig.root.rotation.y = this.entityYaw;
      }
    }

    // Remote teammate interpolation + spatial voice distances
    const nearPlayers: { id: string; distance: number }[] = [];
    for (const [id, tm] of this.teammates.entries()) {
      tm.rig.root.position.lerp(tm.targetPos, 1 - Math.exp(-12 * dt));
      tm.rig.root.rotation.y = tm.targetYaw;
      nearPlayers.push({
        id,
        distance: Math.hypot(tm.rig.root.position.x - this.playerX, tm.rig.root.position.z - this.playerZ),
      });
    }

    // Ambient audio update
    this.audio.updateAmbient(dt, this.phase === 'playing' ? threatLevel : 0, moving, this.sprinting);

    // Update realistic FPP hands viewmodel
    const emfReadingNow = Math.min(5, Math.max(1, Math.round(1 + threatLevel * 4)));
    this.viewModel.update(
      dt,
      this.elapsed,
      moving,
      this.sprinting,
      this.crouched,
      this.flashlightOn,
      this.downed,
      Boolean(this.hidingLockerId),
      emfReadingNow,
    );

    // Context interact target
    this.computeContextTarget();

    // Network position send at ~14Hz
    this.netSendAccum += dt;
    if (this.phase === 'playing' && this.netSendAccum >= 0.07) {
      this.netSendAccum = 0;
      this.callbacks.onLocalStateSend({
        x: this.playerX,
        y: 0,
        z: this.playerZ,
        yaw: this.yaw,
        pitch: this.pitch,
        flashlightOn: this.flashlightOn,
        crouched: this.crouched,
        sprinting: this.sprinting,
        stamina: this.stamina,
        battery: this.battery,
        uvCharge: this.uvCharge,
        hidingLockerId: this.hidingLockerId,
      });
    }

    // Throttled HUD snapshot emit at ~16Hz (React never re-renders at 60fps!)
    this.hudSendAccum += dt;
    if (this.hudSendAccum >= 0.06) {
      this.hudSendAccum = 0;
      const emfReading = Math.min(5, Math.max(1, Math.round(1 + threatLevel * 4)));

      // Compute active Mission target (nearest objective, or Exit Gate when carrying / unlocked)
      let missionLabel = `Find ${this.currentMap.objectiveItemName}`;
      let missionKind: HudSnapshot['missionKind'] = 'collect';
      let targetX = this.mapScene?.exitPos.x ?? 0;
      let targetZ = this.mapScene?.exitPos.z ?? 0;

      if (this.roomState?.exitUnlocked) {
        missionLabel = `Escape ${this.currentMap.name}`;
        missionKind = 'escape';
      } else if (this.holdingItem) {
        missionLabel = `Install at Exit Gate`;
        missionKind = 'deliver';
      } else if (this.roomState) {
        let bestDist = Infinity;
        for (const obj of this.roomState.objectives) {
          if (obj.collectedBy || obj.delivered) continue;
          const d = Math.hypot(obj.x - this.playerX, obj.z - this.playerZ);
          if (d < bestDist) {
            bestDist = d;
            targetX = obj.x;
            targetZ = obj.z;
          }
        }
        if (bestDist === Infinity) {
          missionLabel = 'Deliver to Exit Gate';
          missionKind = 'deliver';
        }
      }

      const mdx = targetX - this.playerX;
      const mdz = targetZ - this.playerZ;
      const missionDistance = Math.round(Math.hypot(mdx, mdz));
      // Angle relative to player forward (-sin(yaw), -cos(yaw))
      const fwdX = -Math.sin(this.yaw);
      const fwdZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = -Math.sin(this.yaw);
      const dotFwd = mdx * fwdX + mdz * fwdZ;
      const dotRight = mdx * rightX + mdz * rightZ;
      const missionAngle = Math.round((Math.atan2(dotRight, dotFwd) * 180) / Math.PI);

      this.callbacks.onHudUpdate({
        health: Math.round(this.health),
        stamina: Math.round(this.stamina),
        battery: Math.round(this.battery),
        uvCharge: Math.round(this.uvCharge),
        flashlightOn: this.flashlightOn,
        crouched: this.crouched,
        hiding: Boolean(this.hidingLockerId),
        holdingItem: this.holdingItem,
        downed: this.downed,
        escaped: this.escaped,
        threatLevel,
        emfReading,
        entityState,
        promptText: this.activeContextTarget?.text ?? null,
        promptKind: this.activeContextTarget?.kind ?? null,
        fps: this.currentFps,
        renderScale: this.dynamicScale,
        jumpscareAlpha: this.jumpscareTimer > 0 ? Math.min(1, this.jumpscareTimer * 1.6) : 0,
        uvFlashAlpha: this.uvFlashAlpha,
        damageFlashAlpha: this.damageFlashAlpha,
        dreadPulse: this.dreadPulse,
        pointerLocked: this.pointerLocked,
        missionLabel,
        missionDistance,
        missionAngle,
        missionKind,
        nearPlayers,
      });
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);

    this.mapScene?.dispose();
    this.entityRig?.dispose();
    this.viewModel.dispose();
    if (this.localDustPoints) {
      this.localDustPoints.geometry.dispose();
      (this.localDustPoints.material as THREE.Material).dispose();
    }
    for (const tm of this.teammates.values()) tm.rig.dispose();
    this.teammates.clear();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
