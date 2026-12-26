import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LEG_IDS, clamp, damp, getRobotPosePenetration, pushLog } from '../state.js';
import { createRobotMaterials } from './materials.js';
import { LEG_CONFIGS, createLeg } from './leg.js';

const _bodyPos = new THREE.Vector3();
const _bodyQuat = new THREE.Quaternion();
const _yawQuat = new THREE.Quaternion();
const _bodyEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _corner = new THREE.Vector3();
const BODY_LOCAL_CORNERS = [
  [-0.54, -0.215, -1.0],
  [0.54, -0.215, -1.0],
  [-0.54, -0.215, 0.76],
  [0.54, -0.215, 0.76],
  [-0.54, 0.3, -1.0],
  [0.54, 0.3, -1.0],
  [-0.54, 0.3, 0.76],
  [0.54, 0.3, 0.76],
];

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

    // Typenschild „ARES HELIUM“ frei sichtbar an beiden Flanken der oberen Panzerplatte (oberhalb der Hüftflansche)
    const badgePlate = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.115), materials.badge);
    badgePlate.position.set(side * 0.434, 0.2, 0.04);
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

  // Feste Montage-Offsets relativ zum Chassis (Mast klar hinter Drohnen-Rotorschutz)
  const ARM_MOUNT = new THREE.Vector3(0.0, -0.02, 0.72);
  const SENSOR_MOUNT = new THREE.Vector3(0.0, 0.31, 0.50);
  const MAST_MOUNT = new THREE.Vector3(-0.31, 0.2, -0.66);
  const DOCK_MOUNT = new THREE.Vector3(0.0, 0.29, -0.22);

  scene.add(robotRoot);

  const _probeV = new THREE.Vector3();
  const _probeInvRoot = new THREE.Matrix4();
  const _probeTmp = new THREE.Vector3();
  let curBob = 0;

  // Sammelt reale Kollisionspunkte in robotRoot-Koordinaten: Chassis, 6 Beine/Füße und Greifarm inkl. Klauenspitzen
  function collectCollisionProbes(yawQuat) {
    const probes = [
      { lx: 0, lz: 0, pad: 0.72, y: 0.3 },
      { lx: 0, lz: 0.76, pad: 0.22, y: 0.3 },
      { lx: 0, lz: -0.96, pad: 0.22, y: 0.3 },
    ];
    for (const [cx, , cz] of BODY_LOCAL_CORNERS.slice(0, 4)) {
      _probeV.set(cx, 0, cz).applyQuaternion(yawQuat);
      probes.push({ lx: _probeV.x, lz: _probeV.z, pad: 0.1, y: 0.3 });
    }
    robotRoot.updateMatrixWorld(true);
    _probeInvRoot.copy(robotRoot.matrixWorld).invert();
    for (const id of LEG_IDS) {
      const cfg = LEG_CONFIGS[id];
      _probeV.set(cfg.restFoot[0], 0, cfg.restFoot[2]).applyQuaternion(yawQuat);
      probes.push({ lx: _probeV.x, lz: _probeV.z, pad: 0.2, y: 0.1 });
      legs[id].foot.getWorldPosition(_probeTmp).applyMatrix4(_probeInvRoot);
      probes.push({ lx: _probeTmp.x, lz: _probeTmp.z, pad: 0.18, y: 0.1 });
      legs[id].kneeJoint.getWorldPosition(_probeTmp).applyMatrix4(_probeInvRoot);
      probes.push({ lx: _probeTmp.x, lz: _probeTmp.z, pad: 0.11, y: _probeTmp.y });
    }
    if (armModule) {
      for (const part of [armModule.shoulderJoint, armModule.elbowJoint, armModule.wristJoint, armModule.gripPoint]) {
        part.getWorldPosition(_probeTmp).applyMatrix4(_probeInvRoot);
        probes.push({ lx: _probeTmp.x, lz: _probeTmp.z, pad: 0.16, y: _probeTmp.y });
      }
      // Oberarm- und Unterarm-Mitten + beide Klauenspitzen gegen schmale Blöcke/Ecken prüfen
      armModule.elbowJoint.getWorldPosition(_probeV).applyMatrix4(_probeInvRoot);
      armModule.wristJoint.getWorldPosition(_probeTmp).applyMatrix4(_probeInvRoot);
      probes.push({
        lx: (_probeV.x + _probeTmp.x) * 0.5,
        lz: (_probeV.z + _probeTmp.z) * 0.5,
        pad: 0.14,
        y: (_probeV.y + _probeTmp.y) * 0.5,
      });
      armModule.shoulderJoint.getWorldPosition(_probeTmp).applyMatrix4(_probeInvRoot);
      probes.push({
        lx: (_probeV.x + _probeTmp.x) * 0.5,
        lz: (_probeV.z + _probeTmp.z) * 0.5,
        pad: 0.12,
        y: (_probeV.y + _probeTmp.y) * 0.5,
      });
      for (const sx of [-0.14, 0.14]) {
        _probeTmp.set(sx, 0, 0.36).applyMatrix4(armModule.wristJoint.matrixWorld).applyMatrix4(_probeInvRoot);
        probes.push({ lx: _probeTmp.x, lz: _probeTmp.z, pad: 0.1, y: _probeTmp.y });
      }
    }
    return probes;
  }

  function logBlockedOnce(state, key, message) {
    if (state.locomotion.lastBlockedKey !== key) {
      state.locomotion.lastBlockedKey = key;
      pushLog(state, message, 'warn');
    }
  }

  function syncMount(slot, localOffset) {
    slot.position.copy(localOffset).applyQuaternion(_bodyQuat).add(_bodyPos);
    slot.quaternion.copy(_bodyQuat);
  }

  function update(state, dt, env) {
    const powered = state.powerState === 'online';

    // Chassis-Werte weich interpolieren (max. 75°/s Body-Yaw im Stand -> streng <= 3 Beine in der Luft)
    if (powered) {
      state.body.height = damp(state.body.height, state.body.targetHeight, 6.0, dt);
      if (state.locomotion.mode === 'idle') {
        const nextYaw = damp(state.body.yaw, state.body.targetYaw, 4.5, dt);
        const maxYawStep = 75 * dt;
        state.body.yaw += clamp(nextYaw - state.body.yaw, -maxYawStep, maxYawStep);
      } else {
        state.body.yaw = damp(state.body.yaw, state.body.targetYaw, 6.5, dt);
      }
      state.body.pitch = damp(state.body.pitch, state.body.targetPitch, 6.5, dt);
      state.body.roll = damp(state.body.roll, state.body.targetRoll, 6.5, dt);
    } else if (state.powerState === 'shutdown') {
      // Im Not-Aus sanft absinken
      state.body.height = damp(state.body.height, 0.29, 3.0, dt);
    }

    const yawRad = THREE.MathUtils.degToRad(state.body.yaw);
    _yawQuat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, yawRad);

    // Gang-Fortschritt und Bewegung über die Arena (freies Ausweichen, einmaliges Loggen, synchroner Blend)
    let gaitFwdSpeed = 0;
    let gaitRotSpeed = 0;
    let gaitOmega = 0;
    let blocked = false;
    let backingOut = false;
    const mode = powered ? state.locomotion.mode : 'idle';
    const speedNorm = clamp(state.locomotion.walkSpeed / 100, 0, 1);
    const isTranslating = powered && speedNorm > 0.001 && (mode === 'walk' || mode === 'climb' || mode === 'crawl');
    const isRotating = powered && speedNorm > 0.001 && mode === 'rotate';

    if ((isTranslating || isRotating) && dt > 1e-6) {
      const failureWobble = state.failure.active ? 0.55 : 1.0;
      gaitOmega = (0.9 + speedNorm * 4.2) * failureWobble;
      const probes = collectCollisionProbes(_yawQuat);
      const curPen = getRobotPosePenetration(state, state.position.x, state.position.z, state.heading, probes);

      if (isTranslating) {
        const base = mode === 'crawl' ? 0.42 : 0.85;
        gaitFwdSpeed = speedNorm * base * failureWobble;
        const stepBlend = Math.max(state.locomotion.walkBlend, 0.06);
        const appliedSpeed = gaitFwdSpeed * stepBlend;
        const nextX = state.position.x + Math.sin(state.heading) * appliedSpeed * dt;
        const nextZ = state.position.z + Math.cos(state.heading) * appliedSpeed * dt;
        const nextPen = getRobotPosePenetration(state, nextX, nextZ, state.heading, probes);
        if (nextPen.maxPen <= 0 || nextPen.maxPen < curPen.maxPen - 1e-6) {
          state.position.x = nextX;
          state.position.z = nextZ;
          state.locomotion.phase += dt * gaitOmega;
          state.locomotion.lastBlockedKey = '';
        } else {
          blocked = true;
          gaitFwdSpeed = 0;
          gaitOmega = 0;
          state.locomotion.mode = 'idle';
          logBlockedOnce(
            state,
            `walk:${nextPen.blocker}`,
            `Path blocked (${nextPen.blocker}) — locomotion paused`
          );
        }
      } else if (isRotating) {
        const mag = speedNorm * 0.85 * failureWobble;
        const stepBlend = Math.max(state.locomotion.rotBlend, 0.06);
        const dAng = mag * stepBlend * dt;
        const penPrimary = getRobotPosePenetration(state, state.position.x, state.position.z, state.heading + dAng, probes);

        if (penPrimary.maxPen <= 0 || penPrimary.maxPen < curPen.maxPen - 1e-6) {
          state.heading += dAng;
          gaitRotSpeed = mag;
          state.locomotion.phase += dt * gaitOmega;
          state.locomotion.lastBlockedKey = '';
        } else {
          // Blockiert -> bevorzugt zur offenen Arena-Mitte ausweichen (kein Ping-Pong, nie tiefer eindringen)
          const stepDist = 0.42 * failureWobble * dt;
          const ctrDist = Math.hypot(state.position.x, state.position.z);
          const toCX = ctrDist > 0.15 ? -state.position.x / ctrDist : -Math.sin(state.heading);
          const toCZ = ctrDist > 0.15 ? -state.position.z / ctrDist : -Math.cos(state.heading);
          const candidates = [];
          if (ctrDist > 0.15) candidates.push([toCX, toCZ]);
          candidates.push([-Math.sin(state.heading), -Math.cos(state.heading)]);
          const compass = [];
          for (let k = 0; k < 8; k++) {
            const ang = (k * Math.PI) / 4;
            compass.push([Math.cos(ang), Math.sin(ang)]);
          }
          compass.sort((a, b) => (b[0] * toCX + b[1] * toCZ) - (a[0] * toCX + a[1] * toCZ));
          candidates.push(...compass);
          let best = null;
          for (const [ux, uz] of candidates) {
            const ex = state.position.x + ux * stepDist;
            const ez = state.position.z + uz * stepDist;
            const penEsc = getRobotPosePenetration(state, ex, ez, state.heading, probes);
            if (penEsc.maxPen <= 0 || penEsc.maxPen < curPen.maxPen - 1e-6) {
              if (!best || penEsc.maxPen < best.pen) {
                best = { ex, ez, ux, uz, pen: penEsc.maxPen };
                if (penEsc.maxPen === 0) break;
              }
            }
          }
          // In engen V-Ecken nur innerhalb der Sicherheitspolster (noch >= 16.5 cm Fuß-/11.5 cm Knie-Abstand) zur Mitte freigeben
          if (!best && curPen.maxPen < 0.015) {
            const curTight = getRobotPosePenetration(state, state.position.x, state.position.z, state.heading, probes, 0.015);
            for (const [ux, uz] of candidates) {
              const ex = state.position.x + ux * stepDist;
              const ez = state.position.z + uz * stepDist;
              const penTight = getRobotPosePenetration(state, ex, ez, state.heading, probes, 0.015);
              if (penTight.maxPen <= 0 || penTight.maxPen < curTight.maxPen - 1e-6) {
                best = { ex, ez, ux, uz, pen: penTight.maxPen };
                break;
              }
            }
          }
          if (best) {
            state.position.x = best.ex;
            state.position.z = best.ez;
            const dotFwd = best.ux * Math.sin(state.heading) + best.uz * Math.cos(state.heading);
            gaitFwdSpeed = dotFwd * 0.42 * failureWobble;
            backingOut = true;
            state.locomotion.phase += dt * gaitOmega;
            state.locomotion.lastBlockedKey = '';
          } else {
            blocked = true;
            gaitRotSpeed = 0;
            gaitOmega = 0;
            state.locomotion.mode = 'idle';
            logBlockedOnce(
              state,
              `rot:${penPrimary.blocker}`,
              `Rotation blocked (${penPrimary.blocker}) — locomotion paused`
            );
          }
        }
      }
    }

    // Gemeinsame Blend-Faktoren (1.0 im Dauerlauf -> 0 m Slip & 0% Schweben; sanft bei Start/Stopp)
    state.locomotion.walkBlend = damp(
      state.locomotion.walkBlend,
      (isTranslating && !blocked) || backingOut ? 1 : 0,
      4.5,
      dt
    );
    state.locomotion.rotBlend = damp(
      state.locomotion.rotBlend,
      isRotating && !blocked && !backingOut ? 1 : 0,
      4.5,
      dt
    );
    if (!isTranslating && !backingOut && state.locomotion.walkBlend < 0.002) state.locomotion.walkBlend = 0;
    if ((!isRotating || backingOut) && state.locomotion.rotBlend < 0.002) state.locomotion.rotBlend = 0;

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

    // Dezente Körper-Atmung im Gangzyklus (weich gedämpft gegen Höhen-Sprung bei Stopp)
    const targetBob =
      gaitOmega > 0
        ? Math.abs(Math.sin(state.locomotion.phase)) * 0.025
        : 0;
    curBob = damp(curBob, targetBob, 6.0, dt);

    robotRoot.position.set(state.position.x, 0, state.position.z);
    robotRoot.rotation.set(0, state.heading, 0);

    const pitchRad = THREE.MathUtils.degToRad(state.body.pitch) + shakePitch;
    const rollRad = THREE.MathUtils.degToRad(state.body.roll) + shakeRoll;

    _bodyEuler.set(pitchRad, yawRad, rollRad, 'YXZ');
    _bodyQuat.setFromEuler(_bodyEuler);

    // Dynamische Mindest-Bodenfreiheit über alle Chassis-Ecken (kein Eintauchen bei Pitch/Roll)
    let minCornerY = Infinity;
    for (const [cx, cy, cz] of BODY_LOCAL_CORNERS) {
      _corner.set(cx, cy, cz).applyQuaternion(_bodyQuat);
      if (_corner.y < minCornerY) minCornerY = _corner.y;
    }
    const minSafeBodyY = Math.max(0.23, 0.04 - minCornerY);
    _bodyPos.set(0, clamp(state.body.height + curBob + shakeY, minSafeBodyY, 1.25), 0);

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
    const gaitParams = { fwdSpeed: gaitFwdSpeed, rotSpeed: gaitRotSpeed, omega: gaitOmega, backingOut };
    for (const id of LEG_IDS) {
      legs[id].debugAxis.visible = state.debugFrames;
      legs[id].updateFromState(state, _bodyPos, _bodyQuat, _yawQuat, dt, gaitParams);
    }

    // Montagepunkte für Arm, Sensorkopf, Mast & Drohne exakt an Chassis ausrichten
    syncMount(armSlot, ARM_MOUNT);
    syncMount(sensorSlot, SENSOR_MOUNT);
    syncMount(mastSlot, MAST_MOUNT);
    syncMount(droneDockSlot, DOCK_MOUNT);

    if (armModule) armModule.update(state, dt, env, robotRoot);
    if (sensorsModule) sensorsModule.update(state, dt, env);
    if (droneModule) droneModule.update(state, dt, sensorsModule?.mastTop);

    // Reale 3D-Weltkoordinaten & Bodenstatus für Telemetrie abgleichen
    robotRoot.updateMatrixWorld(true);
    const modeActive = gaitOmega > 0.001;
    for (const id of LEG_IDS) {
      legs[id].syncTelemetry(state, modeActive);
    }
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
