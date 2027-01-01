import * as THREE from 'three';
import type { GraphicsPreset, MapAtmosphere } from '../shared/types';

export interface ProceduralTextureSet {
  wallMap: THREE.CanvasTexture;
  wallRoughness: THREE.CanvasTexture;
  wallBump: THREE.CanvasTexture;
  floorMap: THREE.CanvasTexture;
  floorRoughness: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  ceilingMap: THREE.CanvasTexture;
  lockerMap: THREE.CanvasTexture;
  doorMap: THREE.CanvasTexture;
  dispose: () => void;
}

function getTexSize(preset: GraphicsPreset): number {
  switch (preset) {
    case 'low':
      return 128;
    case 'medium':
      return 256;
    case 'high':
    case 'ultra':
    default:
      return 512;
  }
}

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function createCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}

function buildWallTextures(
  size: number,
  atmo: MapAtmosphere,
  maxAniso: number,
): { map: THREE.CanvasTexture; rough: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const [c, ctx] = createCanvas(size);
  const [rc, rctx] = createCanvas(size);
  const [bc, bctx] = createCanvas(size);

  // Base plaster / concrete
  ctx.fillStyle = atmo.wallColor;
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = '#cfcfcf';
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  // Lower dado / grime wainscot band
  const dadoY = Math.floor(size * 0.62);
  ctx.fillStyle = atmo.wallAccentColor;
  ctx.fillRect(0, dadoY, size, size - dadoY);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, dadoY - Math.max(2, size * 0.015), size, Math.max(4, size * 0.028));
  bctx.fillStyle = '#d4d4d4';
  bctx.fillRect(0, dadoY - Math.max(2, size * 0.015), size, Math.max(4, size * 0.028));

  // Pattern-specific architectural detailing
  if (atmo.wallPattern === 'hospital' || atmo.wallPattern === 'asylum') {
    const tiles = 8;
    const step = size / tiles;
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    bctx.strokeStyle = '#383838';
    ctx.lineWidth = Math.max(1, size / 256);
    bctx.lineWidth = Math.max(1, size / 192);
    for (let y = dadoY; y < size; y += step * 0.65) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.lineTo(size, y);
      bctx.stroke();
    }
    for (let x = 0; x < size; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, dadoY);
      ctx.lineTo(x, size);
      ctx.stroke();
      bctx.beginPath();
      bctx.moveTo(x, dadoY);
      bctx.lineTo(x, size);
      bctx.stroke();
    }
    rctx.fillStyle = '#6c6c6c';
    rctx.fillRect(0, dadoY, size, size - dadoY);
  } else if (atmo.wallPattern === 'sewers') {
    const rows = 10;
    const rowH = size / rows;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    bctx.strokeStyle = '#252525';
    ctx.lineWidth = Math.max(1, size / 140);
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
      bctx.beginPath();
      bctx.moveTo(0, y);
      bctx.lineTo(size, y);
      bctx.stroke();
      const offset = r % 2 === 0 ? 0 : size / 12;
      for (let x = offset; x < size; x += size / 6) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + rowH);
        ctx.stroke();
      }
    }
    // Wet moss streaks
    for (let i = 0; i < 16; i++) {
      const gx = hash2d(i, 4) * size;
      const gw = size * (0.04 + hash2d(i, 8) * 0.08);
      const grad = ctx.createLinearGradient(0, size * 0.25, 0, size);
      grad.addColorStop(0, 'rgba(32, 54, 24, 0)');
      grad.addColorStop(1, 'rgba(26, 46, 20, 0.65)');
      ctx.fillStyle = grad;
      ctx.fillRect(gx, size * 0.25, gw, size * 0.75);
      rctx.fillStyle = 'rgba(60,60,60,0.5)';
      rctx.fillRect(gx, size * 0.35, gw, size * 0.65);
    }
  } else if (atmo.wallPattern === 'manor') {
    const panels = 4;
    const pw = size / panels;
    ctx.strokeStyle = 'rgba(18,12,8,0.65)';
    ctx.lineWidth = Math.max(2, size / 128);
    for (let i = 0; i < panels; i++) {
      const px = i * pw + pw * 0.1;
      const py = dadoY + size * 0.04;
      const w = pw * 0.8;
      const h = size - py - size * 0.05;
      ctx.strokeRect(px, py, w, h);
      bctx.strokeStyle = '#d0d0d0';
      bctx.strokeRect(px, py, w, h);
      // subtle damask vertical stripes on upper wall
      ctx.fillStyle = 'rgba(255,215,155,0.045)';
      ctx.fillRect(i * pw, 0, pw * 0.35, dadoY);
    }
  } else if (atmo.wallPattern === 'lab') {
    // Brushed steel panels with hazard band
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = Math.max(2, size / 128);
    ctx.strokeRect(size * 0.02, size * 0.02, size * 0.46, size * 0.56);
    ctx.strokeRect(size * 0.52, size * 0.02, size * 0.46, size * 0.56);
    ctx.fillStyle = 'rgba(245,165,36,0.55)';
    ctx.fillRect(0, dadoY, size, Math.max(4, size * 0.024));
    rctx.fillStyle = '#585858';
    rctx.fillRect(0, 0, size, size);
  } else {
    // School brick & scuffed lower paint
    const rows = 14;
    const rowH = dadoY / rows;
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    for (let r = 0; r < rows; r++) {
      const y = r * rowH;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      ctx.stroke();
    }
  }

  // Organic peeling paint / water stain speckles
  const speckCount = Math.floor(size * 1.4);
  for (let i = 0; i < speckCount; i++) {
    const x = hash2d(i, 1.3) * size;
    const y = hash2d(i, 7.9) * size;
    const r = 1 + hash2d(i, 3.7) * (size * 0.032);
    const dark = hash2d(i, 5.1) > 0.3;
    ctx.fillStyle = dark ? 'rgba(0,0,0,0.12)' : 'rgba(220,225,215,0.06)';
    ctx.fillRect(x, y, r, r * (1.2 + hash2d(i, 9.2)));
    bctx.fillStyle = dark ? 'rgba(70,70,70,0.28)' : 'rgba(180,180,180,0.2)';
    bctx.fillRect(x, y, r, r);
  }

  // Heavy top & bottom ambient-occlusion grime gradients
  const topAO = ctx.createLinearGradient(0, 0, 0, size * 0.22);
  topAO.addColorStop(0, 'rgba(0,0,0,0.58)');
  topAO.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(0, 0, size, size * 0.22);

  const botAO = ctx.createLinearGradient(0, size * 0.72, 0, size);
  botAO.addColorStop(0, 'rgba(0,0,0,0)');
  botAO.addColorStop(1, 'rgba(0,0,0,0.72)');
  ctx.fillStyle = botAO;
  ctx.fillRect(0, size * 0.72, size, size * 0.28);

  return {
    map: finalizeTexture(c, true, maxAniso),
    rough: finalizeTexture(rc, false, maxAniso),
    bump: finalizeTexture(bc, false, maxAniso),
  };
}

function buildFloorTextures(
  size: number,
  atmo: MapAtmosphere,
  maxAniso: number,
): { map: THREE.CanvasTexture; rough: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const [c, ctx] = createCanvas(size);
  const [rc, rctx] = createCanvas(size);
  const [bc, bctx] = createCanvas(size);

  ctx.fillStyle = atmo.floorColor;
  ctx.fillRect(0, 0, size, size);
  rctx.fillStyle = atmo.floorPattern === 'water' ? '#2e2e2e' : '#8a8a8a';
  rctx.fillRect(0, 0, size, size);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);

  if (atmo.floorPattern === 'tile' || atmo.floorPattern === 'linoleum') {
    const tiles = 4;
    const step = size / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const shade = ((x + y) % 2 === 0 ? 0.06 : -0.05) + (hash2d(x, y) - 0.5) * 0.05;
        ctx.fillStyle = shade >= 0 ? `rgba(255,255,255,${shade})` : `rgba(0,0,0,${-shade})`;
        ctx.fillRect(x * step, y * step, step, step);
        ctx.strokeStyle = 'rgba(0,0,0,0.42)';
        ctx.lineWidth = Math.max(1, size / 180);
        ctx.strokeRect(x * step, y * step, step, step);
        bctx.strokeStyle = '#333333';
        bctx.strokeRect(x * step, y * step, step, step);
        rctx.fillStyle = hash2d(x * 3, y * 5) > 0.6 ? '#464646' : '#a8a8a8';
        rctx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
      }
    }
  } else if (atmo.floorPattern === 'wood') {
    const planks = 8;
    const ph = size / planks;
    for (let i = 0; i < planks; i++) {
      const shade = (hash2d(i, 2) - 0.5) * 0.16;
      ctx.fillStyle = shade > 0 ? `rgba(210,160,110,${shade})` : `rgba(0,0,0,${-shade})`;
      ctx.fillRect(0, i * ph, size, ph);
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.lineWidth = Math.max(1, size / 180);
      ctx.beginPath();
      ctx.moveTo(0, i * ph);
      ctx.lineTo(size, i * ph);
      ctx.stroke();
      bctx.beginPath();
      bctx.moveTo(0, i * ph);
      bctx.lineTo(size, i * ph);
      bctx.stroke();
    }
  } else if (atmo.floorPattern === 'metal') {
    const step = size / 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.48)';
    ctx.lineWidth = Math.max(2, size / 160);
    for (let i = 0; i < 4; i++) {
      ctx.strokeRect(i * step, 0, step, size);
      ctx.strokeRect(0, i * step, size, step);
    }
    ctx.fillStyle = 'rgba(180,220,210,0.08)';
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        ctx.fillRect(x * (size / 8) + 4, y * (size / 8) + 4, 4, 4);
      }
    }
  } else if (atmo.floorPattern === 'water') {
    // Dark murky standing water ripples
    for (let i = 0; i < 48; i++) {
      const cx = hash2d(i, 2.2) * size;
      const cy = hash2d(i, 9.1) * size;
      const rad = size * (0.04 + hash2d(i, 4.4) * 0.14);
      ctx.strokeStyle = 'rgba(140, 175, 165, 0.14)';
      ctx.lineWidth = Math.max(1, size / 220);
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();
      bctx.strokeStyle = 'rgba(190,190,190,0.3)';
      bctx.beginPath();
      bctx.arc(cx, cy, rad, 0, Math.PI * 2);
      bctx.stroke();
    }
  }

  // Wet puddle gloss patches + debris grit
  for (let i = 0; i < 12; i++) {
    const px = hash2d(i, 11) * size;
    const py = hash2d(i, 19) * size;
    const rad = size * (0.08 + hash2d(i, 23) * 0.14);
    const rg = rctx.createRadialGradient(px, py, 1, px, py, rad);
    rg.addColorStop(0, 'rgba(28,28,28,0.85)');
    rg.addColorStop(1, 'rgba(130,130,130,0)');
    rctx.fillStyle = rg;
    rctx.beginPath();
    rctx.arc(px, py, rad, 0, Math.PI * 2);
    rctx.fill();

    const dg = ctx.createRadialGradient(px, py, 1, px, py, rad);
    dg.addColorStop(0, 'rgba(0,0,0,0.22)');
    dg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  return {
    map: finalizeTexture(c, true, maxAniso),
    rough: finalizeTexture(rc, false, maxAniso),
    bump: finalizeTexture(bc, false, maxAniso),
  };
}

function buildCeilingTexture(size: number, atmo: MapAtmosphere, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(size);
  ctx.fillStyle = atmo.ceilingColor;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = Math.max(1, size / 140);
  const step = size / 4;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();
  }
  return finalizeTexture(c, true, maxAniso);
}

function buildLockerTexture(size: number, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(size);
  ctx.fillStyle = '#2b3b44';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#12191e';
  ctx.lineWidth = Math.max(2, size / 64);
  ctx.strokeRect(4, 4, size - 8, size - 8);
  // Slats
  ctx.fillStyle = '#0d1317';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(size * 0.2, size * (0.16 + i * 0.045), size * 0.6, size * 0.02);
  }
  // Rust streaks
  ctx.fillStyle = 'rgba(110,55,28,0.34)';
  ctx.fillRect(size * 0.08, size * 0.65, size * 0.84, size * 0.28);
  // Handle recess
  ctx.fillStyle = '#6c7a82';
  ctx.fillRect(size * 0.74, size * 0.48, size * 0.09, size * 0.14);
  return finalizeTexture(c, true, maxAniso);
}

function buildDoorTexture(size: number, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = createCanvas(size);
  ctx.fillStyle = '#38302b';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#151210';
  ctx.lineWidth = Math.max(3, size / 48);
  ctx.strokeRect(4, 4, size - 8, size - 8);
  // Small wire-mesh window
  ctx.fillStyle = '#121f22';
  ctx.fillRect(size * 0.3, size * 0.15, size * 0.4, size * 0.26);
  ctx.strokeStyle = '#525b5d';
  ctx.lineWidth = Math.max(2, size / 96);
  ctx.strokeRect(size * 0.3, size * 0.15, size * 0.4, size * 0.26);
  // Kickplate
  ctx.fillStyle = '#474c4e';
  ctx.fillRect(size * 0.06, size * 0.82, size * 0.88, size * 0.14);
  return finalizeTexture(c, true, maxAniso);
}

export function createProceduralTextureSet(
  atmo: MapAtmosphere,
  preset: GraphicsPreset,
  maxAniso: number,
): ProceduralTextureSet {
  const size = getTexSize(preset);
  const wall = buildWallTextures(size, atmo, maxAniso);
  const floor = buildFloorTextures(size, atmo, maxAniso);
  const ceilingMap = buildCeilingTexture(size, atmo, maxAniso);
  const lockerMap = buildLockerTexture(Math.max(128, size / 2), maxAniso);
  const doorMap = buildDoorTexture(Math.max(128, size / 2), maxAniso);

  return {
    wallMap: wall.map,
    wallRoughness: wall.rough,
    wallBump: wall.bump,
    floorMap: floor.map,
    floorRoughness: floor.rough,
    floorBump: floor.bump,
    ceilingMap,
    lockerMap,
    doorMap,
    dispose() {
      wall.map.dispose();
      wall.rough.dispose();
      wall.bump.dispose();
      floor.map.dispose();
      floor.rough.dispose();
      floor.bump.dispose();
      ceilingMap.dispose();
      lockerMap.dispose();
      doorMap.dispose();
    },
  };
}
