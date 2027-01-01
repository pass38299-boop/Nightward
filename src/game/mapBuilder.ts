import * as THREE from 'three';
import { extractMapMarkers, gridToWorld } from '../shared/maps';
import type { GraphicsPreset, MapDefinition, PropDef, Vec3 } from '../shared/types';
import { createProceduralTextureSet, type ProceduralTextureSet } from './textures';

export interface DoorVisual {
  id: string;
  pivot: THREE.Group;
  open: boolean;
  targetAngle: number;
}

export interface FlickerLight {
  light: THREE.PointLight;
  bulbMat: THREE.MeshBasicMaterial;
  baseIntensity: number;
  flicker: number;
  phase: number;
}

export interface ObjectiveVisual {
  id: string;
  group: THREE.Group;
  glow: THREE.PointLight;
}

export interface BuiltMapScene {
  group: THREE.Group;
  textures: ProceduralTextureSet;
  doors: Record<string, DoorVisual>;
  lockers: { id: string; pos: Vec3; facing: number }[];
  flickerLights: FlickerLight[];
  exitPos: Vec3;
  exitBeacon: THREE.PointLight;
  exitGateMesh: THREE.Mesh;
  exitGateMat: THREE.MeshStandardMaterial;
  dustPoints: THREE.Points;
  objectiveMeshes: Map<string, ObjectiveVisual>;
  spawnPos: Vec3;
  dispose: () => void;
}

function buildPropMesh(kind: PropDef['kind'], accentColor: string): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#454e52', roughness: 0.45, metalness: 0.72 });
  const wood = new THREE.MeshStandardMaterial({ color: '#3b2c20', roughness: 0.88, metalness: 0.04 });
  const rust = new THREE.MeshStandardMaterial({ color: '#4d3124', roughness: 0.82, metalness: 0.35 });
  const pad = new THREE.MeshStandardMaterial({ color: '#6b7570', roughness: 0.9, metalness: 0.02 });
  const screen = new THREE.MeshBasicMaterial({ color: accentColor });

  if (kind === 'gurney' || kind === 'bed') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.14, 2.0), pad);
    top.position.y = 0.72;
    g.add(top);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 2.08), metal);
    frame.position.y = 0.63;
    g.add(frame);
    const legGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.62, 6);
    for (const lx of [-0.42, 0.42]) {
      for (const lz of [-0.88, 0.88]) {
        const leg = new THREE.Mesh(legGeo, metal);
        leg.position.set(lx, 0.31, lz);
        g.add(leg);
      }
    }
  } else if (kind === 'desk') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.72), wood);
    top.position.y = 0.76;
    g.add(top);
    const legGeo = new THREE.BoxGeometry(0.07, 0.74, 0.07);
    for (const lx of [-0.62, 0.62]) {
      for (const lz of [-0.28, 0.28]) {
        const leg = new THREE.Mesh(legGeo, metal);
        leg.position.set(lx, 0.37, lz);
        g.add(leg);
      }
    }
  } else if (kind === 'cabinet') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.85, 0.56), metal);
    body.position.y = 0.925;
    g.add(body);
    const doorLine = new THREE.Mesh(new THREE.BoxGeometry(0.82, 1.72, 0.04), rust);
    doorLine.position.set(0, 0.925, 0.28);
    g.add(doorLine);
  } else if (kind === 'console') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.05, 0.75), metal);
    base.position.y = 0.525;
    g.add(base);
    const mon = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.42, 0.08), screen);
    mon.position.set(0, 1.24, -0.1);
    mon.rotation.x = -0.25;
    g.add(mon);
  } else if (kind === 'pipe') {
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 2.8, 10), rust);
    pipe.rotation.z = Math.PI / 2;
    pipe.position.y = 0.32;
    g.add(pipe);
  } else if (kind === 'barrel') {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.95, 10), rust);
    drum.position.y = 0.475;
    g.add(drum);
  } else if (kind === 'pillar') {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 3.6, 10), wood);
    col.position.y = 1.8;
    g.add(col);
  } else if (kind === 'chair') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.46), wood);
    seat.position.y = 0.46;
    g.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.06), wood);
    back.position.set(0, 0.7, -0.2);
    g.add(back);
  } else {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), wood);
    crate.position.y = 0.425;
    g.add(crate);
  }

  return g;
}

export function buildMapScene(
  map: MapDefinition,
  preset: GraphicsPreset,
  maxAniso: number,
  enableShadows: boolean,
): BuiltMapScene {
  const group = new THREE.Group();
  const textures = createProceduralTextureSet(map.atmosphere, preset, maxAniso);
  const markers = extractMapMarkers(map);

  const cell = map.cellSize;
  const wallH = map.wallHeight;
  const rows = map.grid.length;
  const cols = map.grid[0].length;
  const worldW = cols * cell;
  const worldD = rows * cell;

  // Floor (single large repeated plane for ultra low draw calls)
  textures.floorMap.repeat.set(cols * 0.9, rows * 0.9);
  textures.floorRoughness.repeat.set(cols * 0.9, rows * 0.9);
  textures.floorBump.repeat.set(cols * 0.9, rows * 0.9);

  const floorGeo = new THREE.PlaneGeometry(worldW, worldD);
  const floorMat = new THREE.MeshStandardMaterial({
    map: textures.floorMap,
    roughnessMap: textures.floorRoughness,
    bumpMap: textures.floorBump,
    bumpScale: map.atmosphere.floorPattern === 'water' ? 0.06 : 0.04,
    roughness: map.atmosphere.floorPattern === 'water' ? 0.25 : 0.82,
    metalness: map.atmosphere.floorPattern === 'metal' ? 0.48 : 0.12,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = enableShadows;
  group.add(floor);

  // Ceiling
  textures.ceilingMap.repeat.set(cols * 0.6, rows * 0.6);
  const ceilGeo = new THREE.PlaneGeometry(worldW, worldD);
  const ceilMat = new THREE.MeshStandardMaterial({
    map: textures.ceilingMap,
    roughness: 0.92,
    metalness: 0.05,
  });
  const ceiling = new THREE.Mesh(ceilGeo, ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = wallH;
  group.add(ceiling);

  // Walls using InstancedMesh (1 draw call for the entire map!)
  const wallCoords: { x: number; z: number }[] = [];
  for (let gz = 0; gz < rows; gz++) {
    for (let gx = 0; gx < cols; gx++) {
      if (map.grid[gz][gx] === '#') {
        const p = gridToWorld(map, gx, gz);
        wallCoords.push({ x: p.x, z: p.z });
      }
    }
  }

  const wallGeo = new THREE.BoxGeometry(cell, wallH, cell);
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wallMap,
    roughnessMap: textures.wallRoughness,
    bumpMap: textures.wallBump,
    bumpScale: 0.05,
    roughness: 0.88,
    metalness: map.atmosphere.wallPattern === 'lab' ? 0.45 : 0.06,
  });

  const wallInstanced = new THREE.InstancedMesh(wallGeo, wallMat, wallCoords.length);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < wallCoords.length; i++) {
    dummy.position.set(wallCoords[i].x, wallH / 2, wallCoords[i].z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    wallInstanced.setMatrixAt(i, dummy.matrix);
  }
  wallInstanced.instanceMatrix.needsUpdate = true;
  wallInstanced.receiveShadow = enableShadows;
  wallInstanced.castShadow = false;
  wallInstanced.computeBoundingSphere();
  group.add(wallInstanced);

  // Doors
  const doors: Record<string, DoorVisual> = {};
  const doorGeo = new THREE.BoxGeometry(cell * 0.72, wallH * 0.84, 0.14);
  const doorMat = new THREE.MeshStandardMaterial({
    map: textures.doorMap,
    roughness: 0.7,
    metalness: 0.25,
  });
  for (const d of map.doors) {
    const pos = gridToWorld(map, d.gx, d.gz);
    const pivot = new THREE.Group();
    pivot.position.set(
      d.axis === 'x' ? pos.x - cell * 0.36 : pos.x,
      0,
      d.axis === 'z' ? pos.z - cell * 0.36 : pos.z,
    );
    if (d.axis === 'z') pivot.rotation.y = Math.PI / 2;
    const panel = new THREE.Mesh(doorGeo, doorMat);
    panel.position.set(cell * 0.36, wallH * 0.42, 0);
    pivot.add(panel);
    group.add(pivot);
    doors[d.id] = { id: d.id, pivot, open: false, targetAngle: 0 };
  }

  // Hiding Lockers
  const lockers: { id: string; pos: Vec3; facing: number }[] = [];
  const lockerGeo = new THREE.BoxGeometry(0.95, 2.25, 0.85);
  const lockerMat = new THREE.MeshStandardMaterial({
    map: textures.lockerMap,
    roughness: 0.56,
    metalness: 0.55,
  });
  for (const l of map.lockers) {
    const pos = gridToWorld(map, l.gx, l.gz);
    const mesh = new THREE.Mesh(lockerGeo, lockerMat);
    mesh.position.set(pos.x, 1.125, pos.z);
    mesh.rotation.y = l.facing;
    group.add(mesh);
    lockers.push({ id: l.id, pos, facing: l.facing });
  }

  // Atmospheric Overhead Lights with soft radial bloom halos (skip excess PointLights on Low preset for mobile speed)
  const flickerLights: FlickerLight[] = [];
  const maxLights = preset === 'low' ? 4 : preset === 'medium' ? 6 : map.lights.length;
  const fixtureGeo = new THREE.BoxGeometry(1.1, 0.08, 0.24);
  const haloCanvas = document.createElement('canvas');
  haloCanvas.width = 64;
  haloCanvas.height = 64;
  const hctx = haloCanvas.getContext('2d')!;
  const hGrad = hctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  hGrad.addColorStop(0, 'rgba(255,255,255,0.65)');
  hGrad.addColorStop(0.4, 'rgba(255,255,255,0.18)');
  hGrad.addColorStop(1, 'rgba(255,255,255,0)');
  hctx.fillStyle = hGrad;
  hctx.fillRect(0, 0, 64, 64);
  const haloTex = new THREE.CanvasTexture(haloCanvas);
  haloTex.colorSpace = THREE.SRGBColorSpace;

  for (let i = 0; i < map.lights.length; i++) {
    const def = map.lights[i];
    const pos = gridToWorld(map, def.gx, def.gz);
    const bulbMat = new THREE.MeshBasicMaterial({ color: def.color });
    const fixture = new THREE.Mesh(fixtureGeo, bulbMat);
    fixture.position.set(pos.x, wallH - 0.08, pos.z);
    group.add(fixture);

    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      color: def.color,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(pos.x, wallH - 0.26, pos.z);
    halo.scale.set(3.2, 2.2, 1);
    group.add(halo);

    if (i < maxLights) {
      const light = new THREE.PointLight(def.color, def.intensity * 1.15, def.distance + 1.5, 1.55);
      light.position.set(pos.x, wallH - 0.35, pos.z);
      group.add(light);
      flickerLights.push({
        light,
        bulbMat,
        baseIntensity: def.intensity * 1.15,
        flicker: def.flicker,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  // Exit Gate Beacon
  const exitPos = markers.exit;
  const exitGateMat = new THREE.MeshStandardMaterial({
    color: '#2c1414',
    emissive: '#ef4444',
    emissiveIntensity: 0.7,
    roughness: 0.45,
    metalness: 0.72,
  });
  const exitGateMesh = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.6, 0.22), exitGateMat);
  exitGateMesh.position.set(exitPos.x, 1.3, exitPos.z - cell * 0.38);
  group.add(exitGateMesh);

  const exitBeacon = new THREE.PointLight('#ef4444', 5.2, 10, 1.5);
  exitBeacon.position.set(exitPos.x, 2.4, exitPos.z);
  group.add(exitBeacon);

  // Environmental Props
  for (const p of map.props) {
    const pos = gridToWorld(map, p.gx, p.gz);
    const prop = buildPropMesh(p.kind, map.atmosphere.accentLightColor);
    prop.position.set(pos.x, 0, pos.z);
    prop.rotation.y = p.rotY;
    if (p.scale) prop.scale.setScalar(p.scale);
    group.add(prop);
  }

  // Ambient floating dust motes (lightweight pooled Points)
  const dustCount = preset === 'low' ? 120 : preset === 'medium' ? 240 : 420;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * worldW * 0.9;
    dustPos[i * 3 + 1] = 0.25 + Math.random() * (wallH - 0.5);
    dustPos[i * 3 + 2] = (Math.random() - 0.5) * worldD * 0.9;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: map.atmosphere.accentLightColor,
    size: 0.055,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  const objectiveMeshes = new Map<string, ObjectiveVisual>();

  return {
    group,
    textures,
    doors,
    lockers,
    flickerLights,
    exitPos,
    exitBeacon,
    exitGateMesh,
    exitGateMat,
    dustPoints,
    objectiveMeshes,
    spawnPos: markers.spawn,
    dispose() {
      textures.dispose();
      group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material.dispose();
          }
        }
      });
      dustGeo.dispose();
      dustMat.dispose();
      haloTex.dispose();
    },
  };
}
