import * as THREE from 'three';
import { getOutfit, type OutfitId } from '../shared/outfits';
import type { EntityProfile, EntityState } from '../shared/types';

export interface EntityRig {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  eyeLight: THREE.PointLight;
  eyeMat: THREE.MeshBasicMaterial;
  auraRing: THREE.Mesh;
  update: (dt: number, elapsed: number, state: EntityState, speedRatio: number) => void;
  dispose: () => void;
}

function makeGhostTexture(primary: string, accent: string, isCloth: boolean): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = primary;
  ctx.fillRect(0, 0, size, size);

  if (isCloth) {
    // Tattered vertical shroud stains and frayed bottom
    for (let i = 0; i < 48; i++) {
      const x = (i / 48) * size + (Math.random() - 0.5) * 6;
      const g = ctx.createLinearGradient(x, 0, x, size);
      g.addColorStop(0, 'rgba(0,0,0,0.4)');
      g.addColorStop(0.55, accent);
      g.addColorStop(1, 'rgba(0,0,0,0.88)');
      ctx.fillStyle = g;
      ctx.fillRect(x, Math.random() * 40, 4 + Math.random() * 6, size);
    }
    ctx.globalAlpha = 0.25;
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#000' : '#4a1b1b';
      ctx.fillRect(Math.random() * size, Math.random() * size, 2 + Math.random() * 14, 1 + Math.random() * 6);
    }
    ctx.globalAlpha = 1;
  } else {
    // Gaunt pale veined skin / cracked porcelain texture
    for (let i = 0; i < 180; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(30,22,20,0.18)' : 'rgba(90,42,40,0.1)';
      ctx.beginPath();
      ctx.arc(Math.random() * size, Math.random() * size, 2 + Math.random() * 10, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(20,16,16,0.34)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 20; i++) {
      let px = Math.random() * size;
      let py = Math.random() * size;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let s = 0; s < 5; s++) {
        px += (Math.random() - 0.5) * 28;
        py += (Math.random() - 0.5) * 28;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildEntityRig(profile: EntityProfile): EntityRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const skinTex = makeGhostTexture(profile.primaryColor, profile.accentColor, false);
  const clothTex = makeGhostTexture(profile.accentColor, '#0d0d10', true);
  textures.push(skinTex, clothTex);

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: skinTex,
      roughness: profile.archetype === 'drowned' ? 0.24 : 0.78,
      metalness: profile.archetype === 'subject' ? 0.35 : 0.06,
    }),
  );
  const clothMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: clothTex,
      roughness: 0.9,
      metalness: 0.05,
      side: THREE.DoubleSide,
    }),
  );
  const wispMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#101215',
      roughness: 0.95,
      transparent: true,
      opacity: 0.76,
      side: THREE.DoubleSide,
    }),
  );
  const boneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#cec6b9',
      roughness: 0.62,
      metalness: 0.06,
    }),
  );
  const eyeSocketMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#040404',
      roughness: 0.95,
    }),
  );
  const eyeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: profile.eyeColor,
    }),
  );

  // Contact shadow disc
  const shadowDisc = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.75, 24)),
    trackMat(
      new THREE.MeshBasicMaterial({
        color: '#000000',
        transparent: true,
        opacity: 0.62,
        depthWrite: false,
      }),
    ),
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  // Subtle floor danger ring
  const auraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: profile.eyeColor,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const auraRing = new THREE.Mesh(trackGeo(new THREE.RingGeometry(0.78, 0.96, 28)), auraMat);
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.04;
  root.add(auraRing);

  // 1. Gaunt Upper Torso + Emaciated Waist
  const torso = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.25, 0.19, 0.85, 10)),
    skinMat,
  );
  torso.position.y = 1.62;
  torso.scale.set(1.18, 1, 0.68);
  torso.castShadow = true;
  body.add(torso);

  // Visible ribcage contours
  for (let i = 0; i < 5; i++) {
    const rib = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.18 + (i === 4 ? -0.02 : 0), 0.019, 6, 14, Math.PI * 1.18)),
      profile.archetype === 'subject' ? eyeMat : boneMat,
    );
    rib.position.set(0, 1.38 + i * 0.115, 0.06);
    rib.rotation.x = Math.PI / 2;
    rib.rotation.z = -0.08;
    body.add(rib);
  }

  // Spine vertebrae crest
  for (let i = 0; i < 5; i++) {
    const spine = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.036, 6, 6)), boneMat);
    spine.position.set(0, 1.32 + i * 0.13, -0.14);
    body.add(spine);
  }

  // 2. Multi-layered tattered shroud & hanging cloth strips
  const shroud = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.26, 0.56, 1.24, 14, 1, true)),
    clothMat,
  );
  shroud.position.y = 0.84;
  body.add(shroud);

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const strip = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.18, 0.92)), wispMat);
    strip.position.set(Math.sin(ang) * 0.36, 0.66, Math.cos(ang) * 0.32);
    strip.rotation.y = ang;
    strip.rotation.x = 0.14;
    body.add(strip);
  }

  // 3. Hunched clavicles & neck
  const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.082, 0.11, 0.32, 8)), skinMat);
  neck.position.set(0, 2.1, 0.05);
  neck.rotation.x = 0.25;
  body.add(neck);

  const shoulders = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.11, 0.56, 6, 10)),
    clothMat,
  );
  shoulders.rotation.z = Math.PI / 2;
  shoulders.position.set(0, 1.98, 0.02);
  body.add(shoulders);

  // 4. Sculpted Terrifying Head
  const head = new THREE.Group();
  head.position.set(0, 2.28, 0.14);
  body.add(head);

  const skull = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.205, 16, 14)), skinMat);
  skull.scale.set(0.84, 1.22, 0.98);
  skull.castShadow = true;
  head.add(skull);

  // Sunken dark eye sockets with tiny piercing pupils
  const socketGeo = trackGeo(new THREE.SphereGeometry(0.06, 10, 8));
  const pupilGeo = trackGeo(new THREE.SphereGeometry(0.022, 8, 8));
  for (const sx of [-0.072, 0.072]) {
    const sock = new THREE.Mesh(socketGeo, eyeSocketMat);
    sock.scale.set(1, 0.8, 0.55);
    sock.position.set(sx, 0.03, 0.165);
    const pupil = new THREE.Mesh(pupilGeo, eyeMat);
    pupil.position.set(sx, 0.03, 0.195);
    head.add(sock, pupil);
  }

  // Unhinged screaming jaw with subtle tooth line
  const jaw = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.14, 0.24, 0.13)), eyeSocketMat);
  jaw.position.set(0, -0.17, 0.125);
  head.add(jaw);

  const toothGeo = trackGeo(new THREE.BoxGeometry(0.018, 0.035, 0.018));
  for (let t = -2; t <= 2; t++) {
    const tooth = new THREE.Mesh(toothGeo, boneMat);
    tooth.position.set(t * 0.024, -0.075, 0.185);
    head.add(tooth);
  }

  // Hanging wet/stringy hair strands across shoulders
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 1.4 - Math.PI * 0.7;
    const strand = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.09, 0.62)), wispMat);
    strand.position.set(Math.sin(a) * 0.18, -0.04, -Math.cos(a) * 0.16);
    strand.rotation.y = a;
    strand.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.08;
    head.add(strand);
  }

  // Archetype accents
  if (profile.archetype === 'matron') {
    const cap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.32, 0.11, 0.22)), boneMat);
    cap.position.set(0, 0.24, -0.02);
    head.add(cap);
  } else if (profile.archetype === 'widow') {
    const veil = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.38, 1.05, 10, 1, true)), wispMat);
    veil.position.set(0, -0.14, -0.05);
    head.add(veil);
  } else if (profile.archetype === 'proctor') {
    const brim = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.33, 0.35, 0.045, 12)), clothMat);
    brim.position.set(0, 0.21, 0);
    head.add(brim);
  } else if (profile.archetype === 'subject') {
    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.045, 0.38, 7)), boneMat);
      horn.position.set(sx * 0.14, 0.3, -0.02);
      horn.rotation.z = -sx * 0.42;
      head.add(horn);
    }
  }

  const eyeLight = new THREE.PointLight(profile.eyeColor, 3.0, 9.0, 1.7);
  eyeLight.position.set(0, 0.04, 0.38);
  head.add(eyeLight);

  // 5. Elongated Jointed Arms + Curved Claws
  const buildArm = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.38, 1.98, 0.03);
    const upper = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.068, 0.048, 0.66, 8)), skinMat);
    upper.position.y = -0.33;
    g.add(upper);

    const elbow = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.056, 7, 7)), boneMat);
    elbow.position.y = -0.66;
    g.add(elbow);

    const forearm = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.046, 0.03, 0.72, 8)), skinMat);
    forearm.position.set(0, -0.96, 0.12);
    forearm.rotation.x = -0.36;
    g.add(forearm);

    for (let c = -1.5; c <= 1.5; c += 1) {
      const claw = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.014, 0.25, 5)), boneMat);
      claw.position.set(c * 0.026, -1.32, 0.29);
      claw.rotation.x = Math.PI + 0.48;
      g.add(claw);
    }
    return g;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  body.add(leftArm, rightArm);

  // 6. Legs
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.15, 0.96, 0);
    const leg = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.072, 0.048, 0.96, 8)), clothMat);
    leg.position.y = -0.48;
    g.add(leg);
    return g;
  };
  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  body.add(leftLeg, rightLeg);

  // 7. Spectral Dark-Ember Mist Motes orbiting entity
  const emberCount = 26;
  const emberPos = new Float32Array(emberCount * 3);
  for (let i = 0; i < emberCount; i++) {
    const ang = (i / emberCount) * Math.PI * 2;
    const rad = 0.55 + Math.random() * 0.55;
    emberPos[i * 3] = Math.cos(ang) * rad;
    emberPos[i * 3 + 1] = 0.35 + Math.random() * 2.2;
    emberPos[i * 3 + 2] = Math.sin(ang) * rad;
  }
  const emberGeo = trackGeo(new THREE.BufferGeometry());
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const emberPoints = new THREE.Points(
    emberGeo,
    trackMat(
      new THREE.PointsMaterial({
        color: profile.eyeColor,
        size: 0.065,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
      }),
    ),
  );
  root.add(emberPoints);

  const update = (_dt: number, elapsed: number, state: EntityState, speedRatio: number) => {
    const strideFreq = state === 'hunt' ? 10.2 : state === 'investigate' ? 5.8 : 3.1;
    const strideAmp =
      state === 'stunned' ? 0.06 : (state === 'hunt' ? 0.62 : 0.32) * Math.min(1, 0.35 + speedRatio);

    leftLeg.rotation.x = Math.sin(elapsed * strideFreq) * strideAmp;
    rightLeg.rotation.x = -Math.sin(elapsed * strideFreq) * strideAmp;
    emberPoints.rotation.y = elapsed * (state === 'hunt' ? 2.4 : 0.7);
    shroud.rotation.y = Math.sin(elapsed * 1.4) * 0.1;

    if (state === 'telegraph') {
      body.position.y = Math.sin(elapsed * 24) * 0.07;
      leftArm.rotation.x = -1.45 + Math.sin(elapsed * 20) * 0.24;
      rightArm.rotation.x = -1.45 - Math.sin(elapsed * 20) * 0.24;
      head.rotation.z = Math.sin(elapsed * 26) * 0.34;
      eyeLight.intensity = 7.2;
      auraMat.opacity = 0.72;
      auraRing.scale.setScalar(1.15 + Math.sin(elapsed * 16) * 0.24);
    } else if (state === 'hunt') {
      body.position.y = Math.abs(Math.sin(elapsed * strideFreq)) * 0.13;
      body.rotation.x = 0.26;
      leftArm.rotation.x = -1.05 + Math.sin(elapsed * strideFreq) * 0.45;
      rightArm.rotation.x = -1.05 - Math.sin(elapsed * strideFreq) * 0.45;
      head.rotation.z = 0.24 + Math.sin(elapsed * 13) * 0.14;
      eyeLight.intensity = 5.4;
      auraMat.opacity = 0.56;
      auraRing.scale.setScalar(1.0 + Math.sin(elapsed * 9) * 0.16);
    } else if (state === 'stunned') {
      body.position.y = -0.22;
      body.rotation.x = -0.28;
      leftArm.rotation.x = -0.35;
      rightArm.rotation.x = -0.35;
      head.rotation.z = Math.sin(elapsed * 30) * 0.38;
      eyeLight.intensity = 0.4 + Math.random() * 1.6;
      auraMat.opacity = 0.12;
      auraRing.scale.setScalar(0.8);
    } else {
      body.position.y = Math.sin(elapsed * 2.1) * 0.06;
      body.rotation.x = 0.1;
      leftArm.rotation.x = -0.15 + Math.sin(elapsed * strideFreq) * 0.22;
      rightArm.rotation.x = -0.15 - Math.sin(elapsed * strideFreq) * 0.22;
      head.rotation.z = 0.18 + Math.sin(elapsed * 1.9) * 0.11;
      eyeLight.intensity = 2.4 + Math.sin(elapsed * 5) * 0.6;
      auraMat.opacity = 0.24;
      auraRing.scale.setScalar(0.95);
    }
  };

  return {
    root,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    eyeLight,
    eyeMat,
    auraRing,
    update,
    dispose() {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

function makeNameTagTexture(name: string, level: number, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 72;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);

  // Translucent dark glass capsule
  ctx.fillStyle = 'rgba(8, 12, 16, 0.78)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(12, 10, c.width - 24, c.height - 20, 26);
  ctx.fill();
  ctx.stroke();

  // Level badge circle
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(22, 19, 64, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#081014';
  ctx.font = 'bold 20px "DM Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`LV ${level}`, 54, 36);

  // Player name
  ctx.fillStyle = '#f2f7fa';
  ctx.font = '600 24px "DM Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(name.slice(0, 14), 100, 36);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildTeammateRig(outfitId: OutfitId, name: string, level: number): {
  root: THREE.Group;
  body: THREE.Group;
  flashlight: THREE.SpotLight;
  updateProfile: (nextOutfit: OutfitId, nextName: string, nextLevel: number) => void;
  dispose: () => void;
} {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const outfit = getOutfit(outfitId);
  const jacketMat = new THREE.MeshStandardMaterial({
    color: outfit.jacketColor,
    roughness: outfit.roughness,
    metalness: outfit.metalness,
  });
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: outfit.sleeveColor,
    roughness: outfit.roughness,
    metalness: outfit.metalness,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: outfit.accentColor,
    roughness: 0.45,
    metalness: 0.35,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: outfit.pantsColor,
    roughness: 0.85,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: outfit.gloveColor,
    roughness: 0.65,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: outfit.skinColor,
    roughness: 0.72,
  });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#14181d', roughness: 0.88 });
  mats.push(jacketMat, sleeveMat, accentMat, pantsMat, gloveMat, skinMat, darkMat);

  const torsoGeo = new THREE.BoxGeometry(0.48, 0.64, 0.28);
  const collarGeo = new THREE.BoxGeometry(0.32, 0.08, 0.3);
  const packGeo = new THREE.BoxGeometry(0.34, 0.44, 0.16);
  const armGeo = new THREE.CylinderGeometry(0.068, 0.056, 0.56, 8);
  const handGeo = new THREE.SphereGeometry(0.062, 8, 8);
  const legGeo = new THREE.CylinderGeometry(0.088, 0.072, 0.78, 8);
  const headGeo = new THREE.SphereGeometry(0.175, 12, 10);
  geos.push(torsoGeo, collarGeo, packGeo, armGeo, handGeo, legGeo, headGeo);

  const torso = new THREE.Mesh(torsoGeo, jacketMat);
  torso.position.y = 1.18;
  body.add(torso);

  const collar = new THREE.Mesh(collarGeo, accentMat);
  collar.position.y = 1.5;
  body.add(collar);

  const pack = new THREE.Mesh(packGeo, darkMat);
  pack.position.set(0, 1.2, -0.2);
  body.add(pack);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(armGeo, sleeveMat);
    arm.position.set(side * 0.3, 1.15, 0.04);
    arm.rotation.x = side === 1 ? -0.55 : -0.15;
    const hand = new THREE.Mesh(handGeo, gloveMat);
    hand.position.set(side * 0.3, 0.9, side === 1 ? 0.22 : 0.08);
    const leg = new THREE.Mesh(legGeo, pantsMat);
    leg.position.set(side * 0.13, 0.42, 0);
    body.add(arm, hand, leg);
  }

  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.set(0, 1.69, 0);
  body.add(head);

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), darkMat);
  hair.position.set(0, 1.72, -0.01);
  geos.push(hair.geometry);
  body.add(hair);

  // Overhead 3D Name + Level Sprite Billboard
  let currentTagKey = `${name}|${level}|${outfit.trimHex}`;
  let tagTex = makeNameTagTexture(name, level, outfit.trimHex);
  const tagMat = new THREE.SpriteMaterial({ map: tagTex, transparent: true, depthTest: false });
  const tagSprite = new THREE.Sprite(tagMat);
  tagSprite.position.set(0, 2.24, 0);
  tagSprite.scale.set(1.55, 0.36, 1);
  root.add(tagSprite);
  mats.push(tagMat);

  const flashlight = new THREE.SpotLight('#fff4d8', 2.8, 14, Math.PI / 6, 0.55, 1.5);
  flashlight.position.set(0.28, 1.24, 0.28);
  flashlight.target.position.set(0.28, 1.15, 6);
  body.add(flashlight, flashlight.target);

  const updateProfile = (nextOutfit: OutfitId, nextName: string, nextLevel: number) => {
    const o = getOutfit(nextOutfit);
    jacketMat.color.set(o.jacketColor);
    jacketMat.roughness = o.roughness;
    jacketMat.metalness = o.metalness;
    sleeveMat.color.set(o.sleeveColor);
    accentMat.color.set(o.accentColor);
    pantsMat.color.set(o.pantsColor);
    gloveMat.color.set(o.gloveColor);
    skinMat.color.set(o.skinColor);
    const key = `${nextName}|${nextLevel}|${o.trimHex}`;
    if (key !== currentTagKey) {
      currentTagKey = key;
      tagTex.dispose();
      tagTex = makeNameTagTexture(nextName, nextLevel, o.trimHex);
      tagMat.map = tagTex;
      tagMat.needsUpdate = true;
    }
  };

  return {
    root,
    body,
    flashlight,
    updateProfile,
    dispose() {
      tagTex.dispose();
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
