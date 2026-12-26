import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { LEG_IDS, TRIPOD_GROUP_A, clamp, damp } from '../state.js';

// Geometrische Konstanten des sechsbeinigen Hexapods (+X = links, +Z = vorne, +Y = oben)
export const COXA_LEN = 0.24;
export const FEMUR_LEN = 0.84;
export const TIBIA_LEN = 1.06;
export const FOOT_PAD_HEIGHT = 0.065;

export const LEG_CONFIGS = {
  FL: { mount: [0.52, -0.02, 0.56], restFoot: [1.18, 0, 1.14], phase: 0 },
  ML: { mount: [0.58, -0.02, 0.0], restFoot: [1.46, 0, 0.0], phase: Math.PI },
  RL: { mount: [0.52, -0.02, -0.56], restFoot: [1.18, 0, -1.14], phase: 0 },
  FR: { mount: [-0.52, -0.02, 0.56], restFoot: [-1.18, 0, 1.14], phase: Math.PI },
  MR: { mount: [-0.58, -0.02, 0.0], restFoot: [-1.46, 0, 0.0], phase: 0 },
  RR: { mount: [-0.52, -0.02, -0.56], restFoot: [-1.18, 0, -1.14], phase: Math.PI },
};

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vTarget = new THREE.Vector3();
const _vHip = new THREE.Vector3();
const _qYawInv = new THREE.Quaternion();
const _yAxis = new THREE.Vector3(0, 1, 0);

function enableShadows(obj) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

// Erstellt einen einzelnen hydraulischen Dämpfer (Zylinder + Chromstange)
function createHydraulicPiston(length, materials) {
  const group = new THREE.Group();
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.028, 0.028, length * 0.58, 10),
    materials.armorDark
  );
  barrel.rotation.z = Math.PI * 0.5;
  barrel.position.x = length * 0.29;
  const rod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, length * 0.56, 10),
    materials.hydraulic
  );
  rod.rotation.z = Math.PI * 0.5;
  rod.position.x = length * 0.68;
  group.add(barrel, rod);
  return group;
}

// Ein parametrisches Bein-Modul mit exakter Hierarchie:
// leg_<ID> -> hipJoint -> upperLeg -> kneeJoint -> lowerLeg -> ankleJoint -> foot
export function createLeg(id, materials) {
  const config = LEG_CONFIGS[id];
  const legRoot = new THREE.Group();
  legRoot.name = `leg_${id}`;

  const hipJoint = new THREE.Group();
  hipJoint.name = `hipJoint_${id}`;
  legRoot.add(hipJoint);

  // Hüftzylinder + Coxa-Arm (waagrecht nach +X bis zum Femur-Gelenk)
  const hipHub = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.12, 0.22, 16),
    materials.armorDark
  );
  hipJoint.add(hipHub);

  const hipCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.068, 0.24, 14),
    materials.rescueYellow
  );
  hipJoint.add(hipCap);

  const coxaArm = new THREE.Mesh(
    new RoundedBoxGeometry(COXA_LEN + 0.06, 0.13, 0.15, 2, 0.02),
    materials.armorLight
  );
  coxaArm.position.x = COXA_LEN * 0.5;
  hipJoint.add(coxaArm);

  // Oberbein-Gelenk am Ende der Coxa
  const upperLeg = new THREE.Group();
  upperLeg.name = `upperLeg_${id}`;
  upperLeg.position.set(COXA_LEN, 0, 0);
  hipJoint.add(upperLeg);

  const femurPin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.068, 0.19, 14),
    materials.steel
  );
  femurPin.rotation.x = Math.PI * 0.5;
  upperLeg.add(femurPin);

  const femurBody = new THREE.Mesh(
    new RoundedBoxGeometry(FEMUR_LEN, 0.115, 0.125, 2, 0.018),
    materials.armor
  );
  femurBody.position.x = FEMUR_LEN * 0.5;
  upperLeg.add(femurBody);

  const femurStripe = new THREE.Mesh(
    new THREE.BoxGeometry(FEMUR_LEN * 0.52, 0.036, 0.132),
    materials.rescueYellow
  );
  femurStripe.position.set(FEMUR_LEN * 0.45, 0.032, 0);
  upperLeg.add(femurStripe);

  // Hydraulikkolben entlang des Oberbeins
  const upperPiston = createHydraulicPiston(0.58, materials);
  upperPiston.position.set(0.08, -0.095, 0.0);
  upperPiston.rotation.z = 0.06;
  upperLeg.add(upperPiston);

  // Warn-LED am Knie (blinkt bei System Failure Test auf dem betroffenen Bein)
  const legLedMat = materials.statusLed.clone();
  const kneeJoint = new THREE.Group();
  kneeJoint.name = `kneeJoint_${id}`;
  kneeJoint.position.set(FEMUR_LEN, 0, 0);
  upperLeg.add(kneeJoint);

  const kneeCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.075, 0.18, 16),
    materials.armorDark
  );
  kneeCyl.rotation.x = Math.PI * 0.5;
  kneeJoint.add(kneeCyl);

  const kneeCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.044, 0.195, 14),
    materials.rescueYellow
  );
  kneeCap.rotation.x = Math.PI * 0.5;
  kneeJoint.add(kneeCap);

  const kneeLed = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.21), legLedMat);
  kneeJoint.add(kneeLed);

  // Unterbein (Tibia)
  const lowerLeg = new THREE.Group();
  lowerLeg.name = `lowerLeg_${id}`;
  kneeJoint.add(lowerLeg);

  const tibiaTop = new THREE.Mesh(
    new RoundedBoxGeometry(TIBIA_LEN * 0.62, 0.092, 0.098, 2, 0.015),
    materials.armorLight
  );
  tibiaTop.position.x = TIBIA_LEN * 0.31;
  lowerLeg.add(tibiaTop);

  const tibiaRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.025, TIBIA_LEN * 0.55, 12),
    materials.hydraulic
  );
  tibiaRod.rotation.z = Math.PI * 0.5;
  tibiaRod.position.x = TIBIA_LEN * 0.72;
  lowerLeg.add(tibiaRod);

  const lowerPiston = createHydraulicPiston(0.54, materials);
  lowerPiston.position.set(0.06, -0.072, 0);
  lowerPiston.rotation.z = 0.04;
  lowerLeg.add(lowerPiston);

  // Knöchel & Fußpad
  const ankleJoint = new THREE.Group();
  ankleJoint.name = `ankleJoint_${id}`;
  ankleJoint.position.set(TIBIA_LEN, 0, 0);
  lowerLeg.add(ankleJoint);

  const ankleBall = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), materials.steel);
  ankleJoint.add(ankleBall);

  const foot = new THREE.Group();
  foot.name = `foot_${id}`;
  ankleJoint.add(foot);

  const footPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.125, FOOT_PAD_HEIGHT, 16),
    materials.rubber
  );
  footPlate.position.y = -FOOT_PAD_HEIGHT * 0.5;
  foot.add(footPlate);

  const footRim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.105, 0.105, 0.022, 16),
    materials.rescueYellow
  );
  footRim.position.y = -0.015;
  foot.add(footRim);

  // Debug-Koordinatenachsen (nur bei Show Debug Frames sichtbar)
  const debugAxis = new THREE.AxesHelper(0.32);
  debugAxis.visible = false;
  hipJoint.add(debugAxis);

  enableShadows(legRoot);

  // Löst die 2-Glied-IK im yaw-ausgerichteten Beinrahmen und setzt exakte Gelenkwinkel
  function solveIK(hipPosRoot, footTargetRoot, yawQuat, legState, isError, blinkOn) {
    legRoot.position.copy(hipPosRoot);
    legRoot.quaternion.copy(yawQuat);

    // Zielvektor von Hüfte zum Fuß in den horizontalen yaw-Rahmen zurückdrehen
    _qYawInv.copy(yawQuat).invert();
    _vTarget.subVectors(footTargetRoot, hipPosRoot).applyQuaternion(_qYawInv);

    const dx = _vTarget.x;
    const dy = _vTarget.y;
    const dz = _vTarget.z;

    let hipYaw = Math.atan2(-dz, dx);
    if (legState.manualActive) {
      hipYaw += THREE.MathUtils.degToRad(legState.manualHip);
    }

    const rHoriz = Math.hypot(dx, dz);
    const xPlan = Math.max(0.12, rHoriz - COXA_LEN);
    const yPlan = dy;

    const minReach = Math.abs(TIBIA_LEN - FEMUR_LEN) + 0.08;
    const maxReach = FEMUR_LEN + TIBIA_LEN - 0.04;
    const dist = clamp(Math.hypot(xPlan, yPlan), minReach, maxReach);

    const phi = Math.atan2(yPlan, xPlan);
    const cosAlpha = clamp(
      (FEMUR_LEN * FEMUR_LEN + dist * dist - TIBIA_LEN * TIBIA_LEN) / (2 * FEMUR_LEN * dist),
      -1,
      1
    );
    const alpha = Math.acos(cosAlpha);

    const cosKnee = clamp(
      (FEMUR_LEN * FEMUR_LEN + TIBIA_LEN * TIBIA_LEN - dist * dist) / (2 * FEMUR_LEN * TIBIA_LEN),
      -1,
      1
    );
    const kneeInterior = Math.acos(cosKnee);

    // Knie-OBEN-Spinnenkonfiguration
    let theta1 = phi + alpha;
    let theta2 = -(Math.PI - kneeInterior);

    if (legState.manualActive) {
      theta2 = clamp(theta2 + THREE.MathUtils.degToRad(legState.manualKnee), -2.55, -0.25);
      // Manuelle Knie-Beugung darf Fuß nicht unter den Boden (y = 0) drücken
      const minLocalY = FOOT_PAD_HEIGHT - hipPosRoot.y;
      const footLocalY = FEMUR_LEN * Math.sin(theta1) + TIBIA_LEN * Math.sin(theta1 + theta2);
      if (footLocalY < minLocalY) {
        const sinTarget = clamp((minLocalY - FEMUR_LEN * Math.sin(theta1)) / TIBIA_LEN, -1, 1);
        theta2 = clamp(Math.asin(sinTarget) - theta1, -2.55, -0.25);
      }
    }

    let ankleAngle = -(theta1 + theta2);
    if (legState.manualActive) {
      ankleAngle += THREE.MathUtils.degToRad(legState.manualAnkle);
    }

    hipJoint.rotation.set(0, hipYaw, 0);
    upperLeg.rotation.set(0, 0, theta1);
    kneeJoint.rotation.set(0, 0, theta2);
    ankleJoint.rotation.set(0, 0, ankleAngle);
  }

  function updateLed(status, isError, blinkOn) {
    if (isError) {
      const col = blinkOn ? 0xef4444 : 0x7f1d1d;
      legLedMat.color.setHex(col);
      legLedMat.emissive.setHex(0xef4444);
      legLedMat.emissiveIntensity = blinkOn ? 2.4 : 0.4;
    } else if (status === 'lifting' || status === 'moving') {
      legLedMat.color.setHex(0x38bdf8);
      legLedMat.emissive.setHex(0x38bdf8);
      legLedMat.emissiveIntensity = 1.6;
    } else if (status === 'idle') {
      legLedMat.color.setHex(0x64748b);
      legLedMat.emissive.setHex(0x334155);
      legLedMat.emissiveIntensity = 0.25;
    } else {
      legLedMat.color.setHex(0x22c55e);
      legLedMat.emissive.setHex(0x22c55e);
      legLedMat.emissiveIntensity = 1.4;
    }
  }

  function gaitProfile(phase) {
    const twoPi = Math.PI * 2;
    const p = ((phase % twoPi) + twoPi) % twoPi;
    if (p < Math.PI) {
      // Swing (Luft): glatt von -1 nach +1 (vorwärts!)
      return { s: -Math.cos(p), liftFrac: Math.sin(p) };
    }
    // Stance (Bodenkontakt): exakt linear von +1 nach -1 für 0 m Rutschen
    return { s: 1 - (2 * (p - Math.PI)) / Math.PI, liftFrac: 0 };
  }

  // Blend-Faktoren (nur im An-/Auslauf, im Dauerlauf = 1.0 -> 0 m Stance-Slip & 0% Schweben)
  let lastWalkStride = 0;
  let lastWalkLift = 0;
  let lastRotOffset = 0;
  let lastRotLift = 0;
  let anchorOffX = 0;
  let anchorOffZ = 0;
  let anchorOffLift = 0;
  let curYawErrX = 0;
  let lastFootX = null;
  let lastFootZ = null;
  let lastTotalLift = 0;
  let wasGaitActive = false;
  let wasPowered = true;

  function updateFromState(state, bodyPos, bodyQuat, yawQuat, dt, gait = {}) {
    const legState = state.legs[id];
    const powered = state.powerState === 'online';
    const fwdSpeed = gait.fwdSpeed ?? 0;
    const rotSpeed = gait.rotSpeed ?? 0;
    const omega = gait.omega ?? 0;
    const walkBlend = state.locomotion.walkBlend ?? 0;
    const rotBlend = state.locomotion.rotBlend ?? 0;

    // Hüft-Montagepunkt auf dem (geneigten + gedrehten) Chassis
    _vHip.set(config.mount[0], config.mount[1], config.mount[2]).applyQuaternion(bodyQuat).add(bodyPos);
    if (_vHip.y < 0.14) _vHip.y = 0.14;

    // Idealer Ruhe-Fußpunkt im gedrehten yaw-Rahmen
    _vA.set(config.restFoot[0], 0, config.restFoot[2]).applyQuaternion(yawQuat);
    const idealX = _vA.x;
    const idealZ = _vA.z;

    if (!legState.anchor) {
      legState.anchor = { x: idealX, z: idealZ };
      legState.yawStepActive = false;
      legState.yawStepT = 0;
      lastFootX = idealX;
      lastFootZ = idealZ;
      lastTotalLift = 0;
      anchorOffX = 0;
      anchorOffZ = 0;
      anchorOffLift = 0;
    }

    const mode = powered ? state.locomotion.mode : 'idle';
    const gaitActive = mode !== 'idle' && omega > 0.001;
    const stepAmp = 0.08 + (state.locomotion.stepHeight / 100) * 0.26;
    const isGroupA = TRIPOD_GROUP_A.has(id);
    let targetYawErrX = 0;

    // Bei frischem Reset auf 0 alles sauber zurücksetzen
    if (!gaitActive && walkBlend === 0 && rotBlend === 0 && state.locomotion.phase === 0) {
      lastWalkStride = 0;
      lastWalkLift = 0;
      lastRotOffset = 0;
      lastRotLift = 0;
    }

    if (gaitActive) {
      const legPhase = state.locomotion.phase + (isGroupA ? 0 : Math.PI);
      const { s, liftFrac } = gaitProfile(legPhase);
      const halfStanceTime = Math.PI / omega;

      if (mode === 'walk' || mode === 'crawl' || mode === 'climb' || gait.backingOut) {
        const halfStride = clamp((fwdSpeed * halfStanceTime) * 0.5, -0.32, 0.32);
        lastWalkStride = s * halfStride;
        const modeLift =
          mode === 'crawl'
            ? Math.min(stepAmp * 0.72, 0.2)
            : mode === 'climb'
              ? stepAmp + (config.mount[2] > 0.2 ? 0.18 : config.mount[2] < -0.2 ? 0.04 : 0.09)
              : stepAmp;
        lastWalkLift = liftFrac * modeLift;
      } else if (mode === 'rotate') {
        const halfYaw = clamp((rotSpeed * halfStanceTime) * 0.5, 0, 0.28);
        lastRotOffset = s * halfYaw;
        lastRotLift = liftFrac * stepAmp * 0.85;
      }

      if (state.failure.active && state.failure.affectedLeg === id) {
        lastWalkLift *= 0.55;
        lastRotLift *= 0.55;
        targetYawErrX = Math.sin(state.simTime * 16.0) * 0.025 * state.failure.severity;
      }
    }

    // Bei Übergang Stand/Body-Yaw -> Gang aktuellen Fußort weich überführen (kein Sprung!)
    if (gaitActive && !wasGaitActive) {
      anchorOffX = (lastFootX ?? idealX) - idealX;
      anchorOffZ = (lastFootZ ?? idealZ) - idealZ;
      anchorOffLift = lastTotalLift;
      legState.yawStepActive = false;
      legState.yawStepT = 0;
    }

    // Bei Stromausfall mitten im Schritt aktuelle Fußposition einfrieren & sanft absenken
    if (wasPowered && !powered) {
      legState.anchor.x = lastFootX ?? idealX;
      legState.anchor.z = lastFootZ ?? idealZ;
      anchorOffLift = lastTotalLift;
      anchorOffX = 0;
      anchorOffZ = 0;
      legState.yawStepActive = false;
      legState.yawStepT = 0;
    }

    curYawErrX = damp(curYawErrX, targetYawErrX, 8.0, dt);

    const strideZ = lastWalkStride * walkBlend;
    const rotOffset = lastRotOffset * rotBlend;
    const gaitLift = lastWalkLift * walkBlend + lastRotLift * rotBlend;
    const fadingGait = walkBlend > 0.005 || rotBlend > 0.005;

    let footX = idealX;
    let footZ = idealZ;
    let yawStepLift = 0;

    if (gaitActive || fadingGait) {
      anchorOffX = damp(anchorOffX, 0, 6.0, dt);
      anchorOffZ = damp(anchorOffZ, 0, 6.0, dt);
      anchorOffLift = damp(anchorOffLift, 0, 6.0, dt);
      legState.anchor.x = idealX;
      legState.anchor.z = idealZ;
      legState.yawStepActive = false;
      legState.yawStepT = 0;
      footX = idealX + anchorOffX;
      footZ = idealZ + anchorOffZ;
    } else if (powered) {
      anchorOffX = 0;
      anchorOffZ = 0;
      anchorOffLift = damp(anchorOffLift, 0, 6.0, dt);
      const dist = Math.hypot(idealX - legState.anchor.x, idealZ - legState.anchor.z);
      const myGroup = isGroupA ? 'A' : 'B';
      const otherGroup = isGroupA ? 'B' : 'A';
      if (legState.yawStepActive) {
        legState.yawStepT += dt / 0.16;
        if (legState.yawStepT >= 1) {
          legState.anchor.x = legState.yawStepTo.x;
          legState.anchor.z = legState.yawStepTo.z;
          legState.yawStepActive = false;
          legState.yawStepT = 0;
          state.body.yawStepGroup = otherGroup;
        }
      } else {
        // Strikt abwechselndes Tripod-Nachsetzen ohne Aushungern der Gegengruppe
        const otherGroupStepping = LEG_IDS.some(
          (oid) => TRIPOD_GROUP_A.has(oid) !== isGroupA && state.legs[oid].yawStepActive
        );
        const turnGroup = state.body.yawStepGroup || 'A';
        if (dist > 0.16 && !otherGroupStepping && turnGroup === myGroup) {
          legState.yawStepActive = true;
          legState.yawStepT = 0;
          legState.yawStepFrom = { x: legState.anchor.x, z: legState.anchor.z };
          legState.yawStepTo = { x: idealX, z: idealZ };
        }
      }

      if (legState.yawStepActive) {
        const u = legState.yawStepT;
        // Erst senkrecht abheben (u < 0.12), dann schwingen, zuletzt senkrecht absetzen (u > 0.88)
        const hu = clamp((u - 0.12) / 0.76, 0, 1);
        const ease = hu * hu * (3 - 2 * hu);
        footX = legState.yawStepFrom.x + (legState.yawStepTo.x - legState.yawStepFrom.x) * ease;
        footZ = legState.yawStepFrom.z + (legState.yawStepTo.z - legState.yawStepFrom.z) * ease;
        yawStepLift = Math.sin(u * Math.PI) * 0.16;
      } else {
        footX = legState.anchor.x;
        footZ = legState.anchor.z;
      }
    } else {
      // Ohne Strom: am letzten Ort sanft zu Boden sinken (kein 0.54 m Sprung!)
      anchorOffLift = damp(anchorOffLift, 0, 5.0, dt);
      footX = legState.anchor.x;
      footZ = legState.anchor.z;
    }

    // Manuelles Lift/Plant animieren
    const targetLift = legState.footLifted ? 1 : 0;
    legState.liftAmount = damp(legState.liftAmount, targetLift, 8.0, dt);
    const totalLift = gaitLift + yawStepLift + anchorOffLift + legState.liftAmount * 0.34;

    lastFootX = footX;
    lastFootZ = footZ;
    lastTotalLift = totalLift;
    wasGaitActive = gaitActive;
    wasPowered = powered;

    // Stride in robotRoot-Koordinaten anwenden (richtige Schrittachse auch bei Body Yaw != 0°)
    _vA.set(footX + curYawErrX, 0, footZ);
    if (Math.abs(rotOffset) > 1e-5) _vA.applyAxisAngle(_yAxis, rotOffset);
    _vA.z += strideZ;
    _vA.y = FOOT_PAD_HEIGHT + totalLift;

    const isError = state.failure.active && state.failure.affectedLeg === id;
    const blinkOn = Math.sin(state.simTime * 11.0) > 0;
    solveIK(_vHip, _vA, yawQuat, legState, isError, blinkOn);
  }

  function syncTelemetry(state, modeActive) {
    const legState = state.legs[id];
    const powered = state.powerState === 'online';
    const isError = state.failure.active && state.failure.affectedLeg === id;
    foot.getWorldPosition(_vB);
    const footBottomY = Math.max(0, _vB.y - FOOT_PAD_HEIGHT);
    legState.footWorld.x = _vB.x;
    legState.footWorld.y = _vB.y - FOOT_PAD_HEIGHT;
    legState.footWorld.z = _vB.z;

    let nextStatus = 'grounded';
    if (!powered) {
      nextStatus = 'idle';
    } else if (isError) {
      nextStatus = 'error';
    } else if (footBottomY > 0.035) {
      nextStatus = 'lifting';
    } else if (modeActive) {
      nextStatus = 'moving';
    }
    legState.status = nextStatus;
    updateLed(nextStatus, isError, Math.sin(state.simTime * 11.0) > 0);
  }

  return {
    id,
    legRoot,
    hipJoint,
    upperLeg,
    kneeJoint,
    lowerLeg,
    ankleJoint,
    foot,
    debugAxis,
    updateFromState,
    syncTelemetry,
  };
}
