import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, damp } from '../state.js';

function enableShadows(obj) {
  obj.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
}

export function createSensors(materials, sensorSlot, mastSlot, scene) {
  // === Rotierender Sensor-Kopf ===
  const panGroup = new THREE.Group();
  panGroup.name = 'sensorPan';
  sensorSlot.add(panGroup);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.14, 0.14, 16),
    materials.armorDark
  );
  neck.position.y = 0.04;
  panGroup.add(neck);

  const tiltGroup = new THREE.Group();
  tiltGroup.name = 'sensorTilt';
  tiltGroup.position.set(0, 0.15, 0.02);
  panGroup.add(tiltGroup);

  const housing = new THREE.Mesh(
    new RoundedBoxGeometry(0.46, 0.2, 0.28, 3, 0.025),
    materials.armor
  );
  tiltGroup.add(housing);

  const visorBand = new THREE.Mesh(
    new THREE.BoxGeometry(0.47, 0.04, 0.29),
    materials.rescueYellow
  );
  visorBand.position.y = 0.068;
  tiltGroup.add(visorBand);

  // Haupt-Kameralinse
  const camBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.062, 0.06, 18),
    materials.steel
  );
  camBezel.rotation.x = Math.PI * 0.5;
  camBezel.position.set(-0.08, -0.01, 0.15);
  tiltGroup.add(camBezel);

  const camLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.064, 18),
    materials.opticGlass
  );
  camLens.rotation.x = Math.PI * 0.5;
  camLens.position.set(-0.08, -0.01, 0.155);
  tiltGroup.add(camLens);

  // Thermal-Sensor-Optik
  const thermalRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.052, 0.055, 16),
    new THREE.MeshStandardMaterial({
      color: 0xff5a2a,
      emissive: 0xff4500,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.6,
    })
  );
  thermalRing.rotation.x = Math.PI * 0.5;
  thermalRing.position.set(0.11, -0.01, 0.15);
  tiltGroup.add(thermalRing);

  // Suchscheinwerfer-Gehäuse & echtes SpotLight
  const lampBezel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.048, 0.06, 14),
    materials.armorDark
  );
  lampBezel.rotation.x = Math.PI * 0.5;
  lampBezel.position.set(0.02, -0.07, 0.14);
  tiltGroup.add(lampBezel);

  const searchSpot = new THREE.SpotLight(0xfff4d6, 18, 16, Math.PI * 0.18, 0.45, 1.3);
  searchSpot.position.set(0.02, -0.06, 0.18);
  const spotTarget = new THREE.Object3D();
  spotTarget.position.set(0.02, -0.65, 6.0);
  tiltGroup.add(searchSpot, spotTarget);
  searchSpot.target = spotTarget;

  // Sichtbarer Suchlicht-Kegel
  const beamGeo = new THREE.ConeGeometry(1.15, 5.2, 24, 1, true);
  beamGeo.translate(0, -2.6, 0);
  beamGeo.rotateX(-Math.PI * 0.5);
  const searchConeMat = new THREE.MeshBasicMaterial({
    color: 0xffeeb3,
    transparent: true,
    opacity: 0.11,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const searchCone = new THREE.Mesh(beamGeo, searchConeMat);
  searchCone.position.set(0.02, -0.06, 0.18);
  tiltGroup.add(searchCone);

  // Thermal-Scan-Fächer
  const thermGeo = new THREE.ConeGeometry(1.45, 5.6, 20, 1, true);
  thermGeo.translate(0, -2.8, 0);
  thermGeo.rotateX(-Math.PI * 0.5);
  const thermalConeMat = new THREE.MeshBasicMaterial({
    color: 0xff5a2a,
    transparent: true,
    opacity: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const thermalCone = new THREE.Mesh(thermGeo, thermalConeMat);
  thermalCone.position.set(0.11, -0.01, 0.18);
  tiltGroup.add(thermalCone);

  // Lidar-Kuppel auf dem Sensorkopf
  const lidarTurret = new THREE.Group();
  lidarTurret.position.set(0, 0.145, 0);
  tiltGroup.add(lidarTurret);

  const lidarDome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.082, 0.085, 20),
    materials.armorDark
  );
  lidarTurret.add(lidarDome);

  const lidarWindow = new THREE.Mesh(
    new THREE.CylinderGeometry(0.074, 0.074, 0.036, 20),
    new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
      roughness: 0.15,
    })
  );
  lidarTurret.add(lidarWindow);

  // Rotierender Lidar-Fächerkegel + Sweep-Strahl
  const lidarSweepGroup = new THREE.Group();
  lidarTurret.add(lidarSweepGroup);

  const lidarFanGeo = new THREE.CylinderGeometry(0.06, 3.8, 1.5, 28, 1, true, -0.45, 0.9);
  const lidarFanMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lidarFan = new THREE.Mesh(lidarFanGeo, lidarFanMat);
  lidarFan.position.y = -0.35;
  lidarSweepGroup.add(lidarFan);

  const lidarBeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 0.025, 5.2),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    })
  );
  lidarBeam.position.set(0, 0, 2.6);
  lidarSweepGroup.add(lidarBeam);

  // Boden-Lidar-Pulsring in der Arena
  const groundScanRingMat = new THREE.MeshBasicMaterial({
    color: 0x22d3ee,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const groundScanRing = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.0, 64), groundScanRingMat);
  groundScanRing.rotation.x = -Math.PI * 0.5;
  groundScanRing.position.y = 0.03;
  scene.add(groundScanRing);

  // === Teleskopischer Kamera-Mast (überlappende Segmente ohne Lücke über 0..100%) ===
  const mastBase = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.082, 0.28, 14),
    materials.armorDark
  );
  mastBase.position.y = 0.14;
  mastSlot.add(mastBase);

  const mastMid = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.056, 0.62, 14),
    materials.steel
  );
  mastMid.position.y = 0.32;
  mastSlot.add(mastMid);

  const mastTop = new THREE.Group();
  mastTop.position.y = 0.46;
  mastSlot.add(mastTop);

  const mastPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.04, 0.68, 14),
    materials.hydraulic
  );
  mastPole.position.y = -0.08;
  mastTop.add(mastPole);

  const mastCamHead = new THREE.Mesh(
    new RoundedBoxGeometry(0.18, 0.12, 0.14, 2, 0.02),
    materials.armor
  );
  mastCamHead.position.y = 0.26;
  mastTop.add(mastCamHead);

  const mastLens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.032, 0.04, 14),
    materials.opticGlass
  );
  mastLens.rotation.x = Math.PI * 0.5;
  mastLens.position.set(0, 0.26, 0.08);
  mastTop.add(mastLens);

  const mastBeaconMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const mastBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.034, 12, 10), mastBeaconMat);
  mastBeacon.position.set(0, 0.35, 0);
  mastTop.add(mastBeacon);

  const debugAxis = new THREE.AxesHelper(0.32);
  debugAxis.visible = false;
  panGroup.add(debugAxis);

  enableShadows(sensorSlot);
  enableShadows(mastSlot);
  // Transparente Kegel sollen keine Schatten werfen
  searchCone.castShadow = false;
  thermalCone.castShadow = false;
  lidarFan.castShadow = false;
  lidarBeam.castShadow = false;
  groundScanRing.castShadow = false;

  let scanRingProgress = 0;

  function update(state, dt) {
    const powered = state.powerState === 'online';
    debugAxis.visible = state.debugFrames;

    if (powered) {
      state.sensors.headYaw = damp(state.sensors.headYaw, state.sensors.targetHeadYaw, 7.5, dt);
      state.sensors.headPitch = damp(state.sensors.headPitch, state.sensors.targetHeadPitch, 7.5, dt);
      state.sensors.mastHeight = damp(
        state.sensors.mastHeight,
        state.sensors.targetMastHeight,
        5.5,
        dt
      );
    } else {
      state.sensors.mastHeight = damp(state.sensors.mastHeight, 0, 2.5, dt);
    }

    panGroup.rotation.y = THREE.MathUtils.degToRad(state.sensors.headYaw);
    tiltGroup.rotation.x = THREE.MathUtils.degToRad(-state.sensors.headPitch);

    // Mast teleskopisch ausfahren (min. 8 cm Überlappung je Stufe auch bei 100%)
    const ext = clamp(state.sensors.mastHeight, 0, 1);
    mastMid.position.y = 0.32 + ext * 0.19;
    mastTop.position.y = 0.46 + ext * 0.66;

    const conesVisible = state.sensorCones;
    const lidarOn = powered && state.sensors.lidar;
    const thermalOn = powered && state.sensors.thermal;
    const lightOn = powered && state.sensors.searchLight;

    // Lidar-Sweep
    if (lidarOn) {
      state.sensors.lidarAngle += dt * 3.1;
      lidarSweepGroup.rotation.y = state.sensors.lidarAngle;
      scanRingProgress = (scanRingProgress + dt * 0.48) % 1;
      const radius = 0.7 + scanRingProgress * 5.6;
      groundScanRing.visible = true;
      groundScanRing.position.set(state.position.x, 0.032, state.position.z);
      groundScanRing.scale.setScalar(radius);
      groundScanRingMat.opacity = (1 - scanRingProgress) * 0.55;
      lidarWindow.material.emissiveIntensity = 1.6;
    } else {
      groundScanRing.visible = false;
      lidarWindow.material.emissiveIntensity = 0.2;
    }
    lidarFan.visible = lidarOn && conesVisible;
    lidarBeam.visible = lidarOn;

    // Suchscheinwerfer
    searchSpot.visible = lightOn;
    searchCone.visible = lightOn && conesVisible;

    // Thermal-Kegel
    thermalCone.visible = thermalOn && conesVisible;
    thermalRing.material.emissiveIntensity = thermalOn ? 1.5 : 0.2;

    // Mast-Signal-LED
    const beaconColor = state.failure.active ? 0xef4444 : powered ? 0x38bdf8 : 0x475569;
    mastBeaconMat.color.setHex(beaconColor);
    mastBeaconMat.emissive.setHex(beaconColor);
    mastBeaconMat.emissiveIntensity =
      state.failure.active && Math.sin(state.simTime * 11) > 0 ? 2.4 : powered ? 1.3 : 0.15;
  }

  return {
    panGroup,
    tiltGroup,
    mastTop,
    groundScanRing,
    update,
  };
}
