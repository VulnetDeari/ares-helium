import * as THREE from 'three';
import { ARENA_OBSTACLES, HEAT_TARGET_POS, INITIAL_DEBRIS_POS } from './state.js';

function createIBeam(length, height, width, material) {
  const group = new THREE.Group();
  const web = new THREE.Mesh(new THREE.BoxGeometry(length, height * 0.68, width * 0.22), material);
  const flangeTop = new THREE.Mesh(new THREE.BoxGeometry(length, height * 0.16, width), material);
  flangeTop.position.y = height * 0.42;
  const flangeBot = flangeTop.clone();
  flangeBot.position.y = -height * 0.42;
  for (const part of [web, flangeTop, flangeBot]) {
    part.castShadow = true;
    part.receiveShadow = true;
    group.add(part);
  }
  return group;
}

function createBrokenBlock(w, h, d, material, accentMat) {
  const group = new THREE.Group();
  const core = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  core.position.y = h * 0.5;
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  // Abgebrochenes Oberteil für realistischere Trümmersilhouette
  const shard = new THREE.Mesh(new THREE.BoxGeometry(w * 0.54, h * 0.34, d * 0.62), material);
  shard.position.set(w * 0.14, h * 0.98, -d * 0.08);
  shard.rotation.set(0.11, 0.25, -0.14);
  shard.castShadow = true;
  shard.receiveShadow = true;
  group.add(shard);

  // Sichtbare Armierungsstangen
  const barGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.42, 6);
  for (let i = 0; i < 2; i++) {
    const bar = new THREE.Mesh(barGeo, accentMat);
    bar.position.set(-w * 0.36, h * 0.68 + i * 0.09, -d * 0.18 + i * 0.28);
    bar.rotation.z = Math.PI * 0.42;
    bar.rotation.y = (i === 0 ? 0.2 : -0.15);
    group.add(bar);
  }
  return group;
}

function createTunnelSection(w, h, d, concreteMat, steelMat, hazardMat) {
  const group = new THREE.Group();
  const wallT = 0.42;

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallT, h, d), concreteMat);
  leftWall.position.set(-w * 0.5 + wallT * 0.5, h * 0.5, 0);
  const rightWall = leftWall.clone();
  rightWall.position.x = w * 0.5 - wallT * 0.5;

  const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.44, d + 0.1), concreteMat);
  roof.position.set(0, h + 0.12, 0);
  roof.rotation.z = -0.04;

  // Rückwand mit dunklem Durchbruch
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.36), concreteMat);
  backWall.position.set(0, h * 0.5, d * 0.5 - 0.18);

  // Eingestürzter Stahlrahmen am Eingang
  const portalBar = createIBeam(w + 0.24, 0.22, 0.26, steelMat);
  portalBar.position.set(0, h - 0.14, -d * 0.5 + 0.16);
  portalBar.rotation.z = -0.055;

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(w - 0.2, 0.1, 0.06), hazardMat);
  stripe.position.set(0, h - 0.05, -d * 0.5 + 0.03);
  stripe.rotation.z = -0.055;

  for (const m of [leftWall, rightWall, roof, backWall]) {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  group.add(portalBar, stripe);
  return group;
}

// Abstraktes menschliches Wärmeziel (nicht-grafisch: stilisierte Kapsel-Silhouette)
function createHeatSignatureTarget(baseMat, glowMat) {
  const group = new THREE.Group();
  group.name = 'heatTarget';

  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.42, 6, 12), baseMat);
  body.position.set(0, 0.19, 0);
  body.rotation.z = Math.PI * 0.5;
  body.rotation.y = 0.28;
  body.castShadow = true;
  group.add(body);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 12), baseMat);
  head.position.set(-0.42, 0.2, -0.1);
  head.castShadow = true;
  group.add(head);

  // Pulsierende Thermal-Aura (nur bei Thermal Scan stark sichtbar)
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.68, 18, 14), glowMat);
  halo.position.set(-0.08, 0.24, -0.02);
  halo.scale.set(1.35, 0.72, 0.9);
  halo.name = 'thermalHalo';
  group.add(halo);

  const beaconRing = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.66, 32),
    new THREE.MeshBasicMaterial({
      color: 0xff5a2a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    })
  );
  beaconRing.rotation.x = -Math.PI * 0.5;
  beaconRing.position.y = 0.025;
  group.add(beaconRing);

  return { group, halo, beaconRing, baseMat, glowMat };
}

export function createEnvironment(scene, initialTheme = 'dark') {
  const group = new THREE.Group();
  group.name = 'disasterEnvironment';

  // Bodenplatte + technisches Messraster
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    roughness: 0.9,
    metalness: 0.12,
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(24, 64), floorMat);
  floor.rotation.x = -Math.PI * 0.5;
  floor.receiveShadow = true;
  group.add(floor);

  const gridDark = new THREE.GridHelper(32, 32, 0x3b82f6, 0x243041);
  gridDark.position.y = 0.004;
  group.add(gridDark);

  const gridLight = new THREE.GridHelper(32, 32, 0x2563eb, 0x9aa6b5);
  gridLight.position.y = 0.004;
  group.add(gridLight);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xf5b942,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.24,
  });
  const testZoneRing = new THREE.Mesh(new THREE.RingGeometry(2.15, 2.21, 64), ringMat);
  testZoneRing.rotation.x = -Math.PI * 0.5;
  testZoneRing.position.y = 0.008;
  group.add(testZoneRing);

  // Arena-Materialien
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x454d59,
    roughness: 0.94,
    metalness: 0.06,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x363e4a,
    roughness: 0.48,
    metalness: 0.72,
  });
  const rebarMat = new THREE.MeshStandardMaterial({
    color: 0x6b4f3d,
    roughness: 0.65,
    metalness: 0.6,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    color: 0xf5b942,
    roughness: 0.5,
    metalness: 0.18,
  });

  // Hindernisse aus gemeinsamer Konstante (Single Source of Truth mit Minimap)
  const obstacleMeshes = {};
  for (const obs of ARENA_OBSTACLES) {
    let mesh;
    if (obs.kind === 'concrete') {
      mesh = createBrokenBlock(obs.w, obs.h, obs.d, concreteMat, rebarMat);
    } else if (obs.kind === 'beam') {
      mesh = createIBeam(obs.w, obs.h, obs.d, steelMat);
      mesh.position.y = obs.h * 0.5;
      mesh.rotation.z = 0.06;
    } else {
      mesh = createTunnelSection(obs.w, obs.h, obs.d, concreteMat, steelMat, hazardMat);
    }
    mesh.position.x = obs.x;
    mesh.position.z = obs.z;
    mesh.rotation.y = obs.rotY;
    group.add(mesh);
    obstacleMeshes[obs.id] = mesh;
  }

  // Greifbares Trümmerobjekt vor dem Roboter (Grab Debris Demo)
  const debrisMat = new THREE.MeshStandardMaterial({
    color: 0x8f98a6,
    roughness: 0.85,
    metalness: 0.15,
    emissive: 0x3b2a08,
    emissiveIntensity: 0.25,
  });
  const grabbableDebris = new THREE.Group();
  grabbableDebris.name = 'grabbableDebris';
  const debrisCore = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.24), debrisMat);
  debrisCore.castShadow = true;
  debrisCore.receiveShadow = true;
  grabbableDebris.add(debrisCore);
  const debrisStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.33, 0.05, 0.25),
    hazardMat
  );
  debrisStripe.position.y = 0.06;
  grabbableDebris.add(debrisStripe);
  grabbableDebris.position.set(INITIAL_DEBRIS_POS.x, INITIAL_DEBRIS_POS.y, INITIAL_DEBRIS_POS.z);
  group.add(grabbableDebris);

  // Abstraktes Wärmeziel
  const heatBaseMat = new THREE.MeshStandardMaterial({
    color: 0x6c7584,
    roughness: 0.65,
    metalness: 0.1,
    emissive: 0xff4500,
    emissiveIntensity: 0.08,
  });
  const heatGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff4e1f,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const heatTarget = createHeatSignatureTarget(heatBaseMat, heatGlowMat);
  heatTarget.group.position.set(HEAT_TARGET_POS.x, HEAT_TARGET_POS.y, HEAT_TARGET_POS.z);
  group.add(heatTarget.group);

  // Zielmarkierung (Mark Target)
  const targetMarkerMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const targetMarker = new THREE.Group();
  targetMarker.visible = false;
  const markerRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.84, 32), targetMarkerMat);
  markerRing.rotation.x = -Math.PI * 0.5;
  markerRing.position.y = 0.04;
  const markerBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.025, 0.025, 2.6, 8),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.55 })
  );
  markerBeam.position.y = 1.3;
  const markerDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: 0x22d3ee })
  );
  markerDiamond.position.y = 2.68;
  targetMarker.add(markerRing, markerBeam, markerDiamond);
  targetMarker.position.set(HEAT_TARGET_POS.x, 0, HEAT_TARGET_POS.z);
  group.add(targetMarker);

  // Missions-Zonen-Highlight-Ring
  const missionRingMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const missionHighlight = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.38, 40), missionRingMat);
  missionHighlight.rotation.x = -Math.PI * 0.5;
  missionHighlight.position.set(0, 0.02, 0);
  group.add(missionHighlight);

  // Dezente schwebende Staubpartikel
  const dustCount = 140;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const r = 1.2 + ((i * 73) % 100) * 0.095;
    const ang = i * 2.39996;
    dustPos[i * 3] = Math.cos(ang) * r;
    dustPos[i * 3 + 1] = 0.25 + ((i * 37) % 100) * 0.042;
    dustPos[i * 3 + 2] = Math.sin(ang) * r;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xcbd5e1,
    size: 0.032,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  group.add(dustPoints);

  scene.add(group);

  function applyTheme(theme) {
    if (theme === 'light') {
      floorMat.color.setHex(0xc5ced9);
      concreteMat.color.setHex(0x88929f);
      steelMat.color.setHex(0x4b5563);
      gridDark.visible = false;
      gridLight.visible = true;
      dustMat.color.setHex(0x64748b);
      dustMat.opacity = 0.22;
      ringMat.color.setHex(0xb45309);
      ringMat.opacity = 0.4;
    } else {
      floorMat.color.setHex(0x161b24);
      concreteMat.color.setHex(0x454d59);
      steelMat.color.setHex(0x363e4a);
      gridDark.visible = true;
      gridLight.visible = false;
      dustMat.color.setHex(0xcbd5e1);
      dustMat.opacity = 0.34;
      ringMat.color.setHex(0xf5b942);
      ringMat.opacity = 0.24;
    }
  }

  function update(state, dt) {
    // Staub ruhig zirkulieren lassen
    dustPoints.rotation.y += dt * 0.035;

    // Wärmeziel-Visualisierung
    const thermalOn = state.powerState === 'online' && state.sensors.thermal;
    const pulse = 0.5 + 0.5 * Math.sin(state.simTime * 4.2);
    heatTarget.baseMat.emissiveIntensity = thermalOn ? 0.9 + pulse * 0.7 : 0.06;
    heatTarget.glowMat.opacity = thermalOn ? 0.16 + pulse * 0.16 : 0.0;
    heatTarget.beaconRing.material.opacity = thermalOn ? 0.35 + pulse * 0.4 : 0.0;
    const s = thermalOn ? 1.0 + pulse * 0.08 : 1.0;
    heatTarget.halo.scale.set(1.35 * s, 0.72 * s, 0.9 * s);

    // Zielmarkierung
    targetMarker.visible = state.sensors.targetMarked;
    if (targetMarker.visible) {
      targetMarker.position.set(state.sensors.targetPos.x, 0, state.sensors.targetPos.z);
      markerDiamond.rotation.y += dt * 2.2;
      markerDiamond.position.y = 2.68 + Math.sin(state.simTime * 3.0) * 0.08;
    }

    // Trümmerstück (wenn nicht am Greifer befestigt, aus state übernehmen)
    if (!state.arm.debrisAttached) {
      grabbableDebris.position.set(
        state.arm.debrisPos.x,
        state.arm.debrisPos.y,
        state.arm.debrisPos.z
      );
      grabbableDebris.rotation.set(0, state.arm.debrisRotY, 0);
    }

    // Missions-Zonen-Highlight
    let hlColor = 0x38bdf8;
    let hlOpacity = 0.0;
    let hlPos = [0, 0];
    let hlScale = 1.0;
    if (state.mission === 'tunnel' || state.mission === 'survivor') {
      hlColor = state.mission === 'survivor' ? 0xff5a2a : 0x38bdf8;
      hlOpacity = 0.35 + 0.2 * Math.sin(state.simTime * 3.2);
      hlPos = [HEAT_TARGET_POS.x, HEAT_TARGET_POS.z];
      hlScale = 1.3;
    } else if (state.mission === 'warehouse') {
      hlColor = 0xf5b942;
      hlOpacity = 0.28 + 0.14 * Math.sin(state.simTime * 2.4);
      hlPos = [-2.2, 1.9];
      hlScale = 1.8;
    } else if (state.mission === 'debris') {
      hlColor = 0xf5b942;
      hlOpacity = 0.34 + 0.18 * Math.sin(state.simTime * 3.8);
      hlPos = [state.arm.debrisPos.x, state.arm.debrisPos.z];
      hlScale = 0.72;
    } else if (state.mission === 'failure' && state.failure.active) {
      hlColor = 0xef4444;
      hlOpacity = 0.22 + 0.28 * (0.5 + 0.5 * Math.sin(state.simTime * 9.0));
      hlPos = [state.position.x, state.position.z];
      hlScale = 1.65;
    }
    missionRingMat.color.setHex(hlColor);
    missionRingMat.opacity = hlOpacity;
    missionHighlight.position.set(hlPos[0], 0.022, hlPos[1]);
    missionHighlight.scale.setScalar(hlScale);
  }

  applyTheme(initialTheme);

  return {
    group,
    grabbableDebris,
    heatTarget,
    targetMarker,
    obstacleMeshes,
    applyTheme,
    update,
  };
}
