import * as THREE from 'three';
import { getOutfit, type OutfitId } from '../shared/outfits';

export interface FirstPersonViewModel {
  root: THREE.Group;
  setOutfit: (outfitId: OutfitId) => void;
  triggerInteractReach: () => void;
  triggerFlashlightClick: () => void;
  triggerUvSurge: () => void;
  update: (
    dt: number,
    elapsed: number,
    moving: boolean,
    sprinting: boolean,
    crouched: boolean,
    flashlightOn: boolean,
    downed: boolean,
    hiding: boolean,
    emfLevel: number,
  ) => void;
  dispose: () => void;
}

export function buildFirstPersonViewModel(initialOutfitId: OutfitId): FirstPersonViewModel {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  root.add(rig);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    mats.push(m);
    return m;
  };

  const outfit = getOutfit(initialOutfitId);

  const sleeveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: outfit.sleeveColor,
      roughness: outfit.roughness,
      metalness: outfit.metalness,
    }),
  );
  const trimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: outfit.accentColor,
      roughness: 0.48,
      metalness: 0.35,
    }),
  );
  const gloveMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: outfit.gloveColor,
      roughness: 0.62,
      metalness: 0.22,
    }),
  );
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: outfit.skinColor,
      roughness: 0.72,
      metalness: 0.04,
    }),
  );
  const gunmetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2d343b',
      roughness: 0.28,
      metalness: 0.88,
    }),
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#9aa4ad',
      roughness: 0.18,
      metalness: 0.94,
    }),
  );
  const lensMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#fff6db',
    }),
  );
  const beamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#e8f1e6',
      transparent: true,
      opacity: 0.06,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    }),
  );

  // Subtle volumetric dust cone extending from flashlight bezel
  const beamGeo = trackGeo(new THREE.ConeGeometry(1.15, 7.2, 20, 1, true));
  beamGeo.translate(0, -3.6, 0);
  beamGeo.rotateX(Math.PI / 2);
  const beamMesh = new THREE.Mesh(beamGeo, beamMat);

  // ----- RIGHT ARM + TACTICAL FLASHLIGHT -----
  const rightArm = new THREE.Group();
  rightArm.position.set(0.32, -0.29, -0.44);
  rightArm.rotation.set(0.14, 0.16, -0.08);
  rig.add(rightArm);

  // Jacket forearm sleeve
  const rSleeve = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.056, 0.072, 0.48, 12)),
    sleeveMat,
  );
  rSleeve.rotation.x = Math.PI / 2;
  rSleeve.position.set(0.04, -0.04, 0.24);
  rightArm.add(rSleeve);

  // Tactical cuff band
  const rCuff = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.058, 0.06, 0.045, 12)),
    trimMat,
  );
  rCuff.rotation.x = Math.PI / 2;
  rCuff.position.set(0.025, -0.025, 0.04);
  rightArm.add(rCuff);

  // Exposed wrist + watch
  const rWrist = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.042, 0.046, 0.065, 10)),
    skinMat,
  );
  rWrist.rotation.x = Math.PI / 2;
  rWrist.position.set(0.012, -0.015, 0.0);
  rightArm.add(rWrist);

  const watchBand = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.046, 0.009, 6, 14)),
    gunmetalMat,
  );
  watchBand.position.set(0.012, -0.015, 0.01);
  rightArm.add(watchBand);

  // Gloved palm
  const rHand = new THREE.Group();
  rHand.position.set(0, -0.008, -0.05);
  rightArm.add(rHand);

  const rPalm = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.088, 0.072, 0.095)),
    gloveMat,
  );
  rHand.add(rPalm);

  // Curled fingers gripping flashlight barrel
  const fingerGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.01, 0.068, 7));
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(fingerGeo, gloveMat);
    f.rotation.z = Math.PI / 2 - 0.12;
    f.position.set(-0.028, 0.018 - i * 0.017, -0.028);
    rHand.add(f);
  }
  // Thumb on top switch
  const rThumb = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.012, 0.011, 0.065, 7)),
    skinMat,
  );
  rThumb.rotation.set(0.95, 0, -0.38);
  rThumb.position.set(-0.028, 0.046, 0.005);
  rHand.add(rThumb);

  // Detailed Tactical Flashlight
  const flashlightGroup = new THREE.Group();
  flashlightGroup.position.set(-0.01, 0.006, -0.06);
  rHand.add(flashlightGroup);

  const flBody = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.028, 0.24, 14)),
    gunmetalMat,
  );
  flBody.rotation.x = Math.PI / 2;
  flashlightGroup.add(flBody);

  const flGrip = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.029, 0.029, 0.09, 12)),
    gloveMat,
  );
  flGrip.rotation.x = Math.PI / 2;
  flGrip.position.z = 0.02;
  flashlightGroup.add(flGrip);

  const flBezel = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.044, 0.03, 0.075, 16)),
    chromeMat,
  );
  flBezel.rotation.x = Math.PI / 2;
  flBezel.position.z = -0.14;
  flashlightGroup.add(flBezel);

  const flLens = new THREE.Mesh(
    trackGeo(new THREE.CircleGeometry(0.037, 16)),
    lensMat,
  );
  flLens.position.z = -0.179;
  flLens.rotation.y = Math.PI;
  flashlightGroup.add(flLens);

  beamMesh.position.z = -0.18;
  flashlightGroup.add(beamMesh);

  // ----- LEFT ARM + COMPACT EMF / UV SCANNER -----
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.34, -0.32, -0.45);
  leftArm.rotation.set(0.18, -0.22, 0.14);
  rig.add(leftArm);

  const lSleeve = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.054, 0.07, 0.48, 12)),
    sleeveMat,
  );
  lSleeve.rotation.x = Math.PI / 2;
  lSleeve.position.set(-0.04, -0.04, 0.24);
  leftArm.add(lSleeve);

  const lCuff = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.057, 0.059, 0.045, 12)),
    trimMat,
  );
  lCuff.rotation.x = Math.PI / 2;
  lCuff.position.set(-0.025, -0.025, 0.04);
  leftArm.add(lCuff);

  const lWrist = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.041, 0.045, 0.06, 10)),
    skinMat,
  );
  lWrist.rotation.x = Math.PI / 2;
  lWrist.position.set(-0.012, -0.015, 0);
  leftArm.add(lWrist);

  const lHand = new THREE.Group();
  lHand.position.set(0, -0.005, -0.05);
  leftArm.add(lHand);

  const lPalm = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.086, 0.068, 0.092)),
    gloveMat,
  );
  lHand.add(lPalm);

  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(fingerGeo, gloveMat);
    f.rotation.z = -Math.PI / 2 + 0.12;
    f.position.set(0.028, 0.016 - i * 0.016, -0.026);
    lHand.add(f);
  }

  // Handheld EMF Reader
  const emfBody = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.078, 0.145, 0.032)),
    gunmetalMat,
  );
  emfBody.position.set(0.018, 0.068, -0.042);
  emfBody.rotation.x = -0.35;
  lHand.add(emfBody);

  const emfBars: THREE.MeshBasicMaterial[] = [];
  const barColors = ['#22c55e', '#4ade80', '#facc15', '#fb923c', '#ef4444'];
  for (let i = 0; i < 5; i++) {
    const bMat = trackMat(new THREE.MeshBasicMaterial({ color: '#1b2228' }));
    emfBars.push(bMat);
    const bar = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.042, 0.012)), bMat);
    bar.position.set(0.018, 0.032 + i * 0.019, -0.024);
    bar.rotation.x = -0.35;
    lHand.add(bar);
  }

  // Animation state
  let reachTimer = 0;
  let clickTimer = 0;
  let uvTimer = 0;
  let bobPhase = 0;

  const setOutfit = (outfitId: OutfitId) => {
    const next = getOutfit(outfitId);
    sleeveMat.color.set(next.sleeveColor);
    sleeveMat.roughness = next.roughness;
    sleeveMat.metalness = next.metalness;
    trimMat.color.set(next.accentColor);
    gloveMat.color.set(next.gloveColor);
    skinMat.color.set(next.skinColor);
  };

  const triggerInteractReach = () => {
    reachTimer = 0.34;
  };

  const triggerFlashlightClick = () => {
    clickTimer = 0.18;
  };

  const triggerUvSurge = () => {
    uvTimer = 0.45;
  };

  const update = (
    dt: number,
    elapsed: number,
    moving: boolean,
    sprinting: boolean,
    crouched: boolean,
    flashlightOn: boolean,
    downed: boolean,
    hiding: boolean,
    emfLevel: number,
  ) => {
    root.visible = !hiding;
    if (hiding) return;

    if (reachTimer > 0) reachTimer = Math.max(0, reachTimer - dt);
    if (clickTimer > 0) clickTimer = Math.max(0, clickTimer - dt);
    if (uvTimer > 0) uvTimer = Math.max(0, uvTimer - dt);

    bobPhase += dt * (sprinting ? 11.2 : moving ? 7.6 : 1.7);
    const swayX = Math.cos(bobPhase * 0.5) * (sprinting ? 0.026 : moving ? 0.014 : 0.005);
    const swayY = Math.abs(Math.sin(bobPhase)) * (sprinting ? 0.028 : moving ? 0.014 : 0.005);

    const targetY = downed ? -0.34 : crouched ? -0.04 : 0;
    const reachAmt = reachTimer > 0 ? Math.sin((reachTimer / 0.34) * Math.PI) : 0;
    const clickAmt = clickTimer > 0 ? Math.sin((clickTimer / 0.18) * Math.PI) : 0;

    rig.position.set(
      THREE.MathUtils.damp(rig.position.x, swayX, 12, dt),
      THREE.MathUtils.damp(rig.position.y, targetY - swayY, 12, dt),
      0,
    );

    // Right arm responds to sprint tilt & flashlight click recoil
    rightArm.position.set(0.32, -0.29 + clickAmt * 0.016, -0.44 + clickAmt * 0.028);
    rightArm.rotation.x = THREE.MathUtils.damp(
      rightArm.rotation.x,
      sprinting ? -0.18 : 0.14 + clickAmt * 0.12,
      10,
      dt,
    );

    // Left arm reaches forward on interact & lifts slightly when EMF spikes
    leftArm.position.set(-0.34 + reachAmt * 0.08, -0.32 + reachAmt * 0.08, -0.45 - reachAmt * 0.18);
    leftArm.rotation.x = THREE.MathUtils.damp(
      leftArm.rotation.x,
      0.18 + reachAmt * 0.45 + (emfLevel >= 4 ? 0.08 : 0),
      10,
      dt,
    );

    // Beam cone & lens update
    const uvActive = uvTimer > 0.04;
    lensMat.color.set(uvActive ? '#7dd3fc' : flashlightOn ? '#fff6db' : '#2a2e33');
    beamMesh.visible = flashlightOn || uvActive;
    beamMat.color.set(uvActive ? '#7dd3fc' : '#e8f1e6');
    beamMat.opacity = uvActive ? 0.22 : flashlightOn ? 0.06 + Math.sin(elapsed * 2.5) * 0.008 : 0;

    // Live EMF meter bars on left hand device
    for (let i = 0; i < 5; i++) {
      emfBars[i].color.set(emfLevel >= i + 1 ? barColors[i] : '#1b2228');
    }
  };

  return {
    root,
    setOutfit,
    triggerInteractReach,
    triggerFlashlightClick,
    triggerUvSurge,
    update,
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
