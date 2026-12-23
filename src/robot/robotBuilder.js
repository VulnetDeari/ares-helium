import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LEG_IDS, clamp, damp } from '../state.js';
import { createRobotMaterials } from './materials.js';
import { LEG_CONFIGS, createLeg } from './leg.js';

const _bodyPos = new THREE.Vector3();
const _bodyQuat = new THREE.Quaternion();
const _yawQuat = new THREE.Quaternion();
const _bodyEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _yAxis = new THREE.Vector3(0, 1, 0);

function enableShadows(obj) {
  obj.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
}

function buildBody(materials) {
  const body = new THREE.Group();
  body.name = 'body';

  // Haupt-Panzerchassis (tief, kompakt, technisch)
  const core = new THREE.Mesh(
    new RoundedBoxGeometry(1.06, 0.34, 1.48, 3, 0.045),
    materials.armor
  );
  body.add(core);

  // Obere abgeschrägte Panzerplatte
  const topDeck = new THREE.Mesh(
    new RoundedBoxGeometry(0.86, 0.14, 1.18, 3, 0.03),
    materials.armorLight
  );
  topDeck.position.set(0, 0.2, -0.02);
  body.add(topDeck);

  // Gelbe Notfall- & Rettungsstreifen links/rechts/vorne
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.03, 0.085, 1.18),
      materials.rescueYellow
    );
    stripe.position.set(side * 0.525, 0.045, 0.02);
    body.add(stripe);

    // Typenschild „ARES HELIUM“ auf beiden Flanken
    const badgePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.17), materials.badge);
    badgePlate.position.set(side * 0.538, -0.04, 0.0);
    badgePlate.rotation.y = side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    body.add(badgePlate);

    // Hüft-Montageflansche auf dem Chassis (tilten sauber mit body)
    for (const zOff of [0.56, 0.0, -0.56]) {
      const flange = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.13, 0.12, 12),
        materials.armorDark
      );
      flange.position.set(side * (zOff === 0 ? 0.54 : 0.48), -0.02, zOff);
      flange.rotation.z = side * Math.PI * 0.5;
      body.add(flange);
    }
  }

  // Heck-Batterie- & Energieeinheit
  const batteryPack = new THREE.Mesh(
    new RoundedBoxGeometry(0.72, 0.28, 0.36, 2, 0.03),
    materials.armorDark
  );
  batteryPack.position.set(0, 0.06, -0.82);
  body.add(batteryPack);

  const batteryHandle = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.045, 0.06),
    materials.rescueYellow
  );
  batteryHandle.position.set(0, 0.23, -0.82);
  body.add(batteryHandle);

  // Heck-Ladebalken-LEDs
  for (let i = -1; i <= 1; i++) {
    const cell = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.035, 0.025),
      materials.statusLed
    );
    cell.position.set(i * 0.17, 0.07, -1.005);
    body.add(cell);
  }

  // Status-LED-Leisten vorn und an der Oberseite
  const frontLed = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.032, 0.028), materials.statusLed);
  frontLed.position.set(0, 0.09, 0.742);
  body.add(frontLed);

  const warnLightL = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.065, 12), materials.warnLed);
  warnLightL.position.set(0.36, 0.3, -0.44);
  const warnLightR = warnLightL.clone();
  warnLightR.position.x = -0.36;
  body.add(warnLightL, warnLightR);

  // Unterboden-Schutzwanne
  const belly = new THREE.Mesh(
    new RoundedBoxGeometry(0.78, 0.09, 1.12, 2, 0.02),
    materials.armorDark
  );
  belly.position.set(0, -0.17, 0);
  body.add(belly);

  enableShadows(body);
  return { body, warnLightL, warnLightR };
}

export function createRobot(scene, subsystems = {}) {
  const materials = createRobotMaterials();
  const robotRoot = new THREE.Group();
  robotRoot.name = 'robotRoot';

  const { body, warnLightL, warnLightR } = buildBody(materials);
  robotRoot.add(body);

  // 6 hierarchische Beine direkt unter robotRoot
  const legs = {};
  for (const id of LEG_IDS) {
    const leg = createLeg(id, materials);
    legs[id] = leg;
    robotRoot.add(leg.legRoot);
  }

  // Debug-Achsen für Chassis & Root
  const rootAxes = new THREE.AxesHelper(0.95);
  rootAxes.visible = false;
  robotRoot.add(rootAxes);
  const bodyAxes = new THREE.AxesHelper(0.65);
  bodyAxes.visible = false;
  body.add(bodyAxes);

  // Platzhalter-/Anbindungs-Gruppen für Arm, Sensorkopf, Mast & Drohnen-Dock
  const armSlot = new THREE.Group();
  armSlot.name = 'armRoot';
  robotRoot.add(armSlot);

  const sensorSlot = new THREE.Group();
  sensorSlot.name = 'sensorHead';
  robotRoot.add(sensorSlot);

  const mastSlot = new THREE.Group();
  mastSlot.name = 'mast';
  robotRoot.add(mastSlot);

  const droneDockSlot = new THREE.Group();
  droneDockSlot.name = 'droneDock';
  robotRoot.add(droneDockSlot);

  // Optionale Subsysteme direkt einhängen (Etappe 3)
  let armModule = subsystems.createArm ? subsystems.createArm(materials, armSlot) : null;
  let sensorsModule = subsystems.createSensors
    ? subsystems.createSensors(materials, sensorSlot, mastSlot, scene)
    : null;
  let droneModule = subsystems.createDrone
    ? subsystems.createDrone(materials, droneDockSlot, scene)
    : null;

  // Feste Montage-Offsets relativ zum Chassis
  const ARM_MOUNT = new THREE.Vector3(0.0, -0.02, 0.72);
  const SENSOR_MOUNT = new THREE.Vector3(0.0, 0.31, 0.50);
  const MAST_MOUNT = new THREE.Vector3(-0.27, 0.27, -0.34);
  const DOCK_MOUNT = new THREE.Vector3(0.0, 0.29, -0.22);

  scene.add(robotRoot);

  function syncMount(slot, localOffset) {
    slot.position.copy(localOffset).applyQuaternion(_bodyQuat).add(_bodyPos);
    slot.quaternion.copy(_bodyQuat);
  }

  function update(state, dt, env) {
    const powered = state.powerState === 'online';

    // Chassis-Werte weich interpolieren
    if (powered) {
      state.body.height = damp(state.body.height, state.body.targetHeight, 6.0, dt);
      state.body.yaw = damp(state.body.yaw, state.body.targetYaw, 6.5, dt);
      state.body.pitch = damp(state.body.pitch, state.body.targetPitch, 6.5, dt);
      state.body.roll = damp(state.body.roll, state.body.targetRoll, 6.5, dt);
    } else if (state.powerState === 'shutdown') {
      // Im Not-Aus sanft absinken
      state.body.height = damp(state.body.height, 0.29, 3.0, dt);
    }

    // Gang-Fortschritt und Bewegung über die Arena
    if (powered && state.locomotion.mode !== 'idle') {
      const speedNorm = clamp(state.locomotion.walkSpeed / 100, 0, 1);
      const omega = 0.6 + speedNorm * 6.4;
      state.locomotion.phase += dt * omega;

      const failureWobble = state.failure.active ? 0.55 : 1.0;
      if (state.locomotion.mode === 'walk' || state.locomotion.mode === 'climb') {
        const fwdSpeed = (0.15 + speedNorm * 0.65) * failureWobble;
        const dirX = Math.sin(state.heading);
        const dirZ = Math.cos(state.heading);
        const nextX = state.position.x + dirX * fwdSpeed * dt;
        const nextZ = state.position.z + dirZ * fwdSpeed * dt;
        // Im Arena-Kreis halten
        if (Math.hypot(nextX, nextZ) < 2.2) {
          state.position.x = nextX;
          state.position.z = nextZ;
        }
      } else if (state.locomotion.mode === 'crawl') {
        const crawlSpeed = (0.08 + speedNorm * 0.34) * failureWobble;
        const nextX = state.position.x + Math.sin(state.heading) * crawlSpeed * dt;
        const nextZ = state.position.z + Math.cos(state.heading) * crawlSpeed * dt;
        if (Math.hypot(nextX, nextZ) < 2.2) {
          state.position.x = nextX;
          state.position.z = nextZ;
        }
      } else if (state.locomotion.mode === 'rotate') {
        state.heading += (0.28 + speedNorm * 0.9) * dt * failureWobble;
      }
    }

    // Leichte Instabilität im System-Failure-Test
    let shakePitch = 0;
    let shakeRoll = 0;
    let shakeY = 0;
    if (state.failure.active && powered) {
      const sev = state.failure.severity;
      shakePitch = Math.sin(state.simTime * 7.4) * 0.045 * sev;
      shakeRoll = Math.sin(state.simTime * 5.6 + 1.1) * 0.085 * sev + 0.075 * sev;
      shakeY = Math.sin(state.simTime * 9.2) * 0.018 * sev;
    }

    // Dezente Körper-Atmung im Gangzyklus
    const bob =
      powered && state.locomotion.mode !== 'idle'
        ? Math.abs(Math.sin(state.locomotion.phase)) * 0.025
        : 0;

    robotRoot.position.set(state.position.x, 0, state.position.z);
    robotRoot.rotation.set(0, state.heading, 0);

    const yawRad = THREE.MathUtils.degToRad(state.body.yaw);
    const pitchRad = THREE.MathUtils.degToRad(state.body.pitch) + shakePitch;
    const rollRad = THREE.MathUtils.degToRad(state.body.roll) + shakeRoll;

    _bodyPos.set(0, clamp(state.body.height + bob + shakeY, 0.23, 1.14), 0);
    _bodyEuler.set(pitchRad, yawRad, rollRad, 'YXZ');
    _bodyQuat.setFromEuler(_bodyEuler);
    _yawQuat.setFromAxisAngle(_yAxis, yawRad);

    body.position.copy(_bodyPos);
    body.quaternion.copy(_bodyQuat);

    // Status- und Warn-LEDs aktualisieren
    if (!powered) {
      materials.statusLed.color.setHex(0x475569);
      materials.statusLed.emissive.setHex(0xef4444);
      materials.statusLed.emissiveIntensity = state.powerState === 'rebooting' ? 1.1 : 0.2;
      materials.warnLed.emissiveIntensity = 0.2;
    } else if (state.failure.active) {
      const blink = Math.sin(state.simTime * 11.5) > 0;
      materials.statusLed.color.setHex(0xf59e0b);
      materials.statusLed.emissive.setHex(0xf59e0b);
      materials.statusLed.emissiveIntensity = blink ? 1.8 : 0.4;
      materials.warnLed.color.setHex(blink ? 0xef4444 : 0x7f1d1d);
      materials.warnLed.emissive.setHex(0xef4444);
      materials.warnLed.emissiveIntensity = blink ? 2.6 : 0.2;
    } else {
      materials.statusLed.color.setHex(0x22c55e);
      materials.statusLed.emissive.setHex(0x22c55e);
      materials.statusLed.emissiveIntensity = 1.45;
      materials.warnLed.color.setHex(0xf59e0b);
      materials.warnLed.emissive.setHex(0xf59e0b);
      materials.warnLed.emissiveIntensity = 0.25;
    }

    // Wireframe & Debug Frames
    materials.setWireframe(state.wireframe);
    rootAxes.visible = state.debugFrames;
    bodyAxes.visible = state.debugFrames;

    // Alle 6 Beine über IK aktualisieren
    for (const id of LEG_IDS) {
      legs[id].debugAxis.visible = state.debugFrames;
      legs[id].updateFromState(state, _bodyPos, _bodyQuat, _yawQuat, dt);
    }

    // Montagepunkte für Arm, Sensorkopf, Mast & Drohne exakt an Chassis ausrichten
    syncMount(armSlot, ARM_MOUNT);
    syncMount(sensorSlot, SENSOR_MOUNT);
    syncMount(mastSlot, MAST_MOUNT);
    syncMount(droneDockSlot, DOCK_MOUNT);

    if (armModule) armModule.update(state, dt, env, robotRoot);
    if (sensorsModule) sensorsModule.update(state, dt, env);
    if (droneModule) droneModule.update(state, dt, robotRoot);
  }

  return {
    robotRoot,
    body,
    legs,
    materials,
    armSlot,
    sensorSlot,
    mastSlot,
    droneDockSlot,
    getArm: () => armModule,
    getSensors: () => sensorsModule,
    getDrone: () => droneModule,
    attachSubsystems(mods) {
      armModule = mods.arm ?? armModule;
      sensorsModule = mods.sensors ?? sensorsModule;
      droneModule = mods.drone ?? droneModule;
    },
    update,
    legConfigs: LEG_CONFIGS,
  };
}
