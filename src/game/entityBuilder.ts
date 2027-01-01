import * as THREE from 'three';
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

export function buildEntityRig(profile: EntityProfile): EntityRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const primaryMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: profile.primaryColor,
      roughness: profile.archetype === 'drowned' ? 0.28 : 0.84,
      metalness: profile.archetype === 'subject' ? 0.45 : 0.08,
    }),
  );

  const accentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: profile.accentColor,
      roughness: 0.65,
      metalness: profile.archetype === 'subject' ? 0.65 : 0.15,
    }),
  );

  const boneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#c9c4ba',
      roughness: 0.72,
      metalness: 0.05,
    }),
  );

  const eyeMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: profile.eyeColor,
    }),
  );

  // Soft contact grounding shadow directly under entity
  const shadowGeo = trackGeo(new THREE.CircleGeometry(0.68, 20));
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  const shadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.02;
  root.add(shadowDisc);

  // Subtle floor aura ring for danger telegraph readability
  const auraGeo = trackGeo(new THREE.RingGeometry(0.75, 0.92, 24));
  const auraMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: profile.eyeColor,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const auraRing = new THREE.Mesh(auraGeo, auraMat);
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.04;
  root.add(auraRing);

  // 1. Torso / Shroud (elongated silhouette)
  const torso = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.24, 0.34, 1.05, 8)),
    primaryMat,
  );
  torso.position.y = 1.48;
  torso.scale.set(1.15, 1, 0.72);
  torso.castShadow = true;
  body.add(torso);

  // 2. Tattered lower cloak / skirt / tattered coat
  const cloak = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.29, 0.52, 1.08, 10, 1, true)),
    accentMat,
  );
  cloak.material.side = THREE.DoubleSide;
  cloak.position.y = 0.85;
  body.add(cloak);

  // 3. Exposed dorsal ribs / spine accent
  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.2, 0.022, 6, 12, Math.PI * 1.1)),
      profile.archetype === 'subject' ? eyeMat : boneMat,
    );
    rib.position.set(0, 1.24 + i * 0.14, 0.05);
    rib.rotation.x = Math.PI / 2;
    rib.rotation.z = -0.05;
    body.add(rib);
  }

  // 4. Hunched shoulders & collar
  const shoulders = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.72, 0.22, 0.32)),
    accentMat,
  );
  shoulders.position.set(0, 1.98, 0.04);
  body.add(shoulders);

  // 5. Head group (tilted unsettlingly)
  const head = new THREE.Group();
  head.position.set(0, 2.22, 0.1);
  body.add(head);

  const skull = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.2, 12, 10)),
    primaryMat,
  );
  skull.scale.set(0.86, 1.18, 0.96);
  skull.castShadow = true;
  head.add(skull);

  // Dark jaw cavity
  const jaw = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.16, 0.18, 0.14)),
    trackMat(new THREE.MeshStandardMaterial({ color: '#050505', roughness: 0.95 })),
  );
  jaw.position.set(0, -0.15, 0.12);
  head.add(jaw);

  // Glowing recessed eyes
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.036, 8, 8));
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.072, 0.02, 0.175);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.072, 0.02, 0.175);
  head.add(leftEye, rightEye);

  // Archetype headgear silhouette accents
  if (profile.archetype === 'matron') {
    const cap = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.32, 0.12, 0.22)),
      boneMat,
    );
    cap.position.set(0, 0.24, -0.02);
    head.add(cap);
  } else if (profile.archetype === 'widow') {
    const veil = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.36, 0.95, 8, 1, true)),
      accentMat,
    );
    veil.position.set(0, -0.12, -0.06);
    head.add(veil);
  } else if (profile.archetype === 'proctor') {
    const brim = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.32, 0.34, 0.05, 10)),
      accentMat,
    );
    brim.position.set(0, 0.2, 0);
    head.add(brim);
  } else if (profile.archetype === 'subject') {
    const hornL = new THREE.Mesh(
      trackGeo(new THREE.ConeGeometry(0.05, 0.34, 6)),
      boneMat,
    );
    hornL.position.set(-0.14, 0.28, 0);
    hornL.rotation.z = 0.4;
    const hornR = hornL.clone();
    hornR.position.x = 0.14;
    hornR.rotation.z = -0.4;
    head.add(hornL, hornR);
  } else {
    // Tattered hair / tendrils
    const hair = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.19, 0.27, 0.56, 8, 1, true)),
      accentMat,
    );
    hair.position.set(0, -0.12, -0.05);
    head.add(hair);
  }

  // Eye light for terrifying wall reflections
  const eyeLight = new THREE.PointLight(profile.eyeColor, 2.2, 7.5, 2);
  eyeLight.position.set(0, 0.02, 0.35);
  head.add(eyeLight);

  // 6. Elongated Arms with claws
  const buildArm = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.4, 1.94, 0.04);
    const upper = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.075, 0.058, 0.62, 6)),
      primaryMat,
    );
    upper.position.y = -0.31;
    g.add(upper);

    const forearm = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.055, 0.036, 0.68, 6)),
      accentMat,
    );
    forearm.position.set(0, -0.84, 0.1);
    forearm.rotation.x = -0.32;
    g.add(forearm);

    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(
        trackGeo(new THREE.ConeGeometry(0.018, 0.22, 4)),
        boneMat,
      );
      claw.position.set(c * 0.038, -1.2, 0.24);
      claw.rotation.x = Math.PI + 0.4;
      g.add(claw);
    }
    return g;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  body.add(leftArm, rightArm);

  // 7. Legs
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.16, 0.95, 0);
    const leg = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.085, 0.06, 0.95, 6)),
      accentMat,
    );
    leg.position.y = -0.47;
    g.add(leg);
    return g;
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);
  body.add(leftLeg, rightLeg);

  const update = (_dt: number, elapsed: number, state: EntityState, speedRatio: number) => {
    const strideFreq = state === 'hunt' ? 9.5 : state === 'investigate' ? 5.6 : 3.2;
    const strideAmp = state === 'stunned' ? 0.08 : (state === 'hunt' ? 0.58 : 0.34) * Math.min(1, 0.35 + speedRatio);

    leftLeg.rotation.x = Math.sin(elapsed * strideFreq) * strideAmp;
    rightLeg.rotation.x = -Math.sin(elapsed * strideFreq) * strideAmp;

    if (state === 'telegraph') {
      body.position.y = Math.sin(elapsed * 22) * 0.06;
      leftArm.rotation.x = -1.35 + Math.sin(elapsed * 18) * 0.2;
      rightArm.rotation.x = -1.35 - Math.sin(elapsed * 18) * 0.2;
      head.rotation.z = Math.sin(elapsed * 24) * 0.28;
      eyeLight.intensity = 6.5;
      auraMat.opacity = 0.7;
      auraRing.scale.setScalar(1.1 + Math.sin(elapsed * 14) * 0.25);
    } else if (state === 'hunt') {
      body.position.y = Math.abs(Math.sin(elapsed * strideFreq)) * 0.11;
      body.rotation.x = 0.22;
      leftArm.rotation.x = -0.95 + Math.sin(elapsed * strideFreq) * 0.4;
      rightArm.rotation.x = -0.95 - Math.sin(elapsed * strideFreq) * 0.4;
      head.rotation.z = 0.22 + Math.sin(elapsed * 11) * 0.12;
      eyeLight.intensity = 4.6;
      auraMat.opacity = 0.52;
      auraRing.scale.setScalar(1.0 + Math.sin(elapsed * 8) * 0.14);
    } else if (state === 'stunned') {
      body.position.y = -0.18;
      body.rotation.x = -0.25;
      leftArm.rotation.x = -0.4;
      rightArm.rotation.x = -0.4;
      head.rotation.z = Math.sin(elapsed * 28) * 0.35;
      eyeLight.intensity = 0.5 + Math.random() * 1.4;
      auraMat.opacity = 0.1;
      auraRing.scale.setScalar(0.8);
    } else {
      body.position.y = Math.sin(elapsed * 2.2) * 0.05;
      body.rotation.x = 0.08;
      leftArm.rotation.x = -0.12 + Math.sin(elapsed * strideFreq) * 0.24;
      rightArm.rotation.x = -0.12 - Math.sin(elapsed * strideFreq) * 0.24;
      head.rotation.z = 0.16 + Math.sin(elapsed * 1.8) * 0.09;
      eyeLight.intensity = 2.0 + Math.sin(elapsed * 5) * 0.45;
      auraMat.opacity = 0.22;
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
    },
  };
}

export function buildTeammateRig(colorHex: string): {
  root: THREE.Group;
  body: THREE.Group;
  flashlight: THREE.SpotLight;
  dispose: () => void;
} {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];

  const jacketMat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.72,
    metalness: 0.12,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: '#1b2026',
    roughness: 0.85,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: '#c9a68b',
    roughness: 0.76,
  });
  mats.push(jacketMat, darkMat, skinMat);

  const torsoGeo = new THREE.BoxGeometry(0.48, 0.68, 0.28);
  const packGeo = new THREE.BoxGeometry(0.36, 0.46, 0.18);
  const headGeo = new THREE.SphereGeometry(0.18, 12, 10);
  const legsGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.82, 8);
  geos.push(torsoGeo, packGeo, headGeo, legsGeo);

  const torso = new THREE.Mesh(torsoGeo, jacketMat);
  torso.position.y = 1.18;
  body.add(torso);

  const pack = new THREE.Mesh(packGeo, darkMat);
  pack.position.set(0, 1.2, -0.2);
  body.add(pack);

  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.set(0, 1.68, 0);
  body.add(head);

  const legs = new THREE.Mesh(legsGeo, darkMat);
  legs.position.y = 0.42;
  body.add(legs);

  const flashlight = new THREE.SpotLight('#fff4d8', 2.4, 14, Math.PI / 6, 0.55, 1.6);
  flashlight.position.set(0.22, 1.38, 0.2);
  flashlight.target.position.set(0.22, 1.2, 6);
  body.add(flashlight, flashlight.target);

  return {
    root,
    body,
    flashlight,
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
