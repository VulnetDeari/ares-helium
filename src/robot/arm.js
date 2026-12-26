import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, damp, groundDebris, pushLog } from '../state.js';

const _gripWorldPos = new THREE.Vector3();
const _gripWorldQuat = new THREE.Quaternion();
const _tmpTarget = new THREE.Vector3();
const _slotInv = new THREE.Matrix4();

function enableShadows(obj) {
  obj.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
}

// Front-Greifarm: armRoot -> shoulderBase (yaw) -> shoulderJoint -> upperArm -> elbowJoint -> forearm -> wristJoint -> two-finger claw
export function createArm(materials, armRoot) {
  const UPPER_LEN = 0.62;
  const FORE_LEN = 0.56;

  // Feste Montagekonsole am Chassis-Bug
  const mountFlange = new THREE.Mesh(
    new RoundedBoxGeometry(0.28, 0.22, 0.14, 2, 0.02),
    materials.armorDark
  );
  mountFlange.position.set(0, 0, 0.02);
  armRoot.add(mountFlange);

  const shoulderBase = new THREE.Group();
  shoulderBase.name = 'armTurret';
  shoulderBase.position.set(0, 0.02, 0.11);
  armRoot.add(shoulderBase);

  const baseCyl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.11, 0.16, 16),
    materials.armorLight
  );
  shoulderBase.add(baseCyl);

  const shoulderJoint = new THREE.Group();
  shoulderJoint.name = 'shoulderJoint';
  shoulderJoint.position.set(0, 0.04, 0.05);
  shoulderBase.add(shoulderJoint);

  const shoulderDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.072, 0.072, 0.22, 16),
    materials.rescueYellow
  );
  shoulderDrum.rotation.z = Math.PI * 0.5;
  shoulderJoint.add(shoulderDrum);

  const upperArm = new THREE.Mesh(
    new RoundedBoxGeometry(0.11, 0.115, UPPER_LEN, 2, 0.018),
    materials.armor
  );
  upperArm.position.set(0, 0, UPPER_LEN * 0.5);
  shoulderJoint.add(upperArm);

  const upperStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.118, 0.03, UPPER_LEN * 0.55),
    materials.rescueYellow
  );
  upperStripe.position.set(0, 0.048, UPPER_LEN * 0.5);
  shoulderJoint.add(upperStripe);

  // Hydraulik-Detail am Oberarm
  const armPiston = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.44, 10),
    materials.hydraulic
  );
  armPiston.rotation.x = Math.PI * 0.5;
  armPiston.position.set(0, -0.08, UPPER_LEN * 0.45);
  shoulderJoint.add(armPiston);

  const elbowJoint = new THREE.Group();
  elbowJoint.name = 'elbowJoint';
  elbowJoint.position.set(0, 0, UPPER_LEN);
  shoulderJoint.add(elbowJoint);

  const elbowPin = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.18, 14),
    materials.steel
  );
  elbowPin.rotation.z = Math.PI * 0.5;
  elbowJoint.add(elbowPin);

  const forearm = new THREE.Mesh(
    new RoundedBoxGeometry(0.09, 0.092, FORE_LEN, 2, 0.015),
    materials.armorLight
  );
  forearm.position.set(0, 0, FORE_LEN * 0.5);
  elbowJoint.add(forearm);

  const wristJoint = new THREE.Group();
  wristJoint.name = 'wristJoint';
  wristJoint.position.set(0, 0, FORE_LEN);
  elbowJoint.add(wristJoint);

  const wristRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.058, 0.058, 0.1, 16),
    materials.rescueYellow
  );
  wristRing.rotation.x = Math.PI * 0.5;
  wristRing.position.z = 0.04;
  wristJoint.add(wristRing);

  // Zwei-Finger-Klaue
  const clawBase = new THREE.Mesh(
    new RoundedBoxGeometry(0.18, 0.085, 0.075, 2, 0.012),
    materials.armorDark
  );
  clawBase.position.z = 0.1;
  wristJoint.add(clawBase);

  function createFinger(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.065, 0, 0.13);

    const prox = new THREE.Mesh(
      new RoundedBoxGeometry(0.036, 0.064, 0.16, 2, 0.008),
      materials.steel
    );
    prox.position.set(side * 0.025, 0, 0.075);
    prox.rotation.y = side * -0.18;
    pivot.add(prox);

    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.072, 0.11),
      materials.rubber
    );
    pad.position.set(side * 0.012, 0, 0.175);
    pad.rotation.y = side * 0.24;
    pivot.add(pad);

    const tip = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.024, 0.06),
      materials.rescueYellow
    );
    tip.position.set(side * 0.006, 0.03, 0.19);
    pivot.add(tip);

    return pivot;
  }

  const leftFinger = createFinger(1);
  const rightFinger = createFinger(-1);
  wristJoint.add(leftFinger, rightFinger);

  // Greifpunkt zwischen beiden Klauenfingern
  const gripPoint = new THREE.Object3D();
  gripPoint.position.set(0, 0, 0.28);
  wristJoint.add(gripPoint);

  const debugAxis = new THREE.AxesHelper(0.32);
  debugAxis.visible = false;
  shoulderJoint.add(debugAxis);

  enableShadows(armRoot);

  let turretYaw = 0; // rad (internes Schwenken während Grab-Debris-Demo)
  let targetTurretYaw = 0;

  // Berechnet analytische Schulter-/Ellbogenwinkel in armRoot-Koordinaten, um ein Weltziel zu greifen
  function solveArmToWorld(worldTarget) {
    armRoot.updateWorldMatrix(true, false);
    _slotInv.copy(armRoot.matrixWorld).invert();
    _tmpTarget.copy(worldTarget).applyMatrix4(_slotInv);

    // Ziel relativ zu shoulderBase
    const lx = _tmpTarget.x;
    const ly = _tmpTarget.y - 0.06;
    const lz = _tmpTarget.z - 0.16;

    const yaw = clamp(Math.atan2(lx, Math.max(0.08, lz)), -1.05, 1.05);
    const rHoriz = Math.hypot(lx, lz);
    // Greifpunkt-Offset 0.28 m mit einrechnen
    const effFore = FORE_LEN + 0.24;
    const reach = clamp(Math.hypot(rHoriz, ly), 0.28, UPPER_LEN + effFore - 0.04);
    const elev = Math.atan2(ly, rHoriz); // + = oben, - = unten

    const cosA = clamp(
      (UPPER_LEN * UPPER_LEN + reach * reach - effFore * effFore) / (2 * UPPER_LEN * reach),
      -1,
      1
    );
    const a = Math.acos(cosA);
    const cosB = clamp(
      (UPPER_LEN * UPPER_LEN + effFore * effFore - reach * reach) / (2 * UPPER_LEN * effFore),
      -1,
      1
    );
    const b = Math.acos(cosB);

    // Positive rotation.x senkt den Arm (daher Negation der Elevation)
    const shoulderDeg = clamp(-THREE.MathUtils.radToDeg(elev + a), -85, 75);
    const elbowDeg = clamp(THREE.MathUtils.radToDeg(Math.PI - b), -10, 130);
    return { yaw, shoulderDeg, elbowDeg };
  }

  function startGrabDemo(state) {
    if (state.powerState !== 'online') return false;
    state.locomotion.mode = 'idle';

    // Echte Reichweite von aktueller Roboter-Position prüfen — niemals teleportieren!
    armRoot.updateWorldMatrix(true, false);
    _slotInv.copy(armRoot.matrixWorld).invert();
    _tmpTarget.set(state.arm.debrisPos.x, state.arm.debrisPos.y, state.arm.debrisPos.z).applyMatrix4(_slotInv);
    const lx = _tmpTarget.x;
    const lz = _tmpTarget.z - 0.16;
    const horizDist = Math.hypot(lx, lz);
    const relAngle = Math.abs(Math.atan2(lx, lz));

    if (!state.arm.debrisAttached && (horizDist < 0.4 || horizDist > 1.32 || relAngle > 1.0)) {
      pushLog(state, 'Debris out of arm reach — reposition robot or Reset Simulation', 'warn');
      return false;
    }

    state.body.targetHeight = 0.56;
    state.body.targetPitch = 5;
    state.body.targetRoll = 0;
    state.arm.demoActive = true;
    state.arm.demoTime = 0;
    state.arm.demoStage = 'approach';
    state.arm.debrisAttached = false;
    pushLog(state, 'Debris removal sequence started', 'info');
    return true;
  }

  function releaseDebris(state) {
    state.arm.targetClawOpen = 1.0;
    state.arm.demoActive = false;
    state.arm.demoStage = 'idle';
    if (state.arm.debrisAttached) {
      gripPoint.getWorldPosition(_gripWorldPos);
      groundDebris(state, _gripWorldPos.x, _gripWorldPos.z);
      pushLog(state, 'Debris released to test floor', 'ok');
    } else {
      pushLog(state, 'Claw opened — no debris latched', 'info');
    }
  }

  function update(state, dt, env) {
    const powered = state.powerState === 'online';
    debugAxis.visible = state.debugFrames;

    // Mehrstufige Grab-Debris-Choreografie
    if (powered && state.arm.demoActive) {
      state.arm.demoTime += dt;
      const t = state.arm.demoTime;

      if (t < 1.15) {
        if (state.arm.demoStage !== 'approach') state.arm.demoStage = 'approach';
        const preLift = t < 0.7 ? 0.14 : 0.03;
        const sol = solveArmToWorld(
          _tmpTarget.set(state.arm.debrisPos.x, state.arm.debrisPos.y + preLift, state.arm.debrisPos.z)
        );
        targetTurretYaw = sol.yaw;
        state.arm.targetShoulder = sol.shoulderDeg;
        state.arm.targetElbow = sol.elbowDeg;
        state.arm.targetWrist = 0;
        state.arm.targetClawOpen = 1.0;
      } else if (t < 1.75) {
        if (state.arm.demoStage !== 'close') {
          state.arm.demoStage = 'close';
          state.arm.targetClawOpen = 0.14;
        }
        if (t > 1.48 && !state.arm.debrisAttached) {
          state.arm.debrisAttached = true;
          pushLog(state, 'Debris acquired by two-finger claw', 'ok');
        }
      } else if (t < 2.65) {
        if (state.arm.demoStage !== 'lift') state.arm.demoStage = 'lift';
        state.arm.targetShoulder = -32;
        state.arm.targetElbow = 24;
        state.arm.targetWrist = 10;
      } else if (t < 3.8) {
        if (state.arm.demoStage !== 'move') state.arm.demoStage = 'move';
        targetTurretYaw = -0.82;
        state.arm.targetShoulder = t < 3.3 ? -14 : 0;
        state.arm.targetElbow = t < 3.3 ? 28 : 34;
        state.arm.targetWrist = -12;
      } else if (t < 4.45) {
        if (state.arm.demoStage !== 'release') {
          state.arm.demoStage = 'release';
          state.arm.targetClawOpen = 0.96;
          if (state.arm.debrisAttached) {
            gripPoint.getWorldPosition(_gripWorldPos);
            groundDebris(state, _gripWorldPos.x, _gripWorldPos.z, -0.45);
            pushLog(state, 'Debris lifted aside and released', 'ok');
          }
        }
      } else if (t < 5.4) {
        if (state.arm.demoStage !== 'return') state.arm.demoStage = 'return';
        targetTurretYaw = 0;
        state.arm.targetShoulder = -18;
        state.arm.targetElbow = 34;
        state.arm.targetWrist = 0;
        state.arm.targetClawOpen = 0.72;
        state.body.targetHeight = 0.68;
        state.body.targetPitch = 0;
      } else {
        state.arm.demoActive = false;
        state.arm.demoStage = 'idle';
        targetTurretYaw = 0;
      }
    } else if (!state.arm.demoActive) {
      targetTurretYaw = 0;
    }

    // Gelenke weich nachführen
    if (powered) {
      state.arm.shoulder = damp(state.arm.shoulder, state.arm.targetShoulder, 7.0, dt);
      state.arm.elbow = damp(state.arm.elbow, state.arm.targetElbow, 7.0, dt);
      state.arm.wrist = damp(state.arm.wrist, state.arm.targetWrist, 8.0, dt);
      state.arm.clawOpen = damp(state.arm.clawOpen, state.arm.targetClawOpen, 9.0, dt);
      turretYaw = damp(turretYaw, targetTurretYaw, 5.5, dt);
    }

    shoulderBase.rotation.y = turretYaw;
    shoulderJoint.rotation.x = THREE.MathUtils.degToRad(state.arm.shoulder);
    elbowJoint.rotation.x = THREE.MathUtils.degToRad(state.arm.elbow);
    wristJoint.rotation.z = THREE.MathUtils.degToRad(state.arm.wrist);

    // Bodenschutz: Arm und gegriffenes Trümmerstück dürfen y = 0 nicht unterschreiten (inkl. Chassis-Neigung)
    const minTipY = state.arm.debrisAttached ? 0.19 : 0.115;
    for (let pass = 0; pass < 4; pass++) {
      armRoot.updateWorldMatrix(true, true);
      shoulderJoint.getWorldPosition(_tmpTarget);
      const sx = _tmpTarget.x, sy = _tmpTarget.y, sz = _tmpTarget.z;
      let maxLift = 0;
      for (const [obj, minY] of [[elbowJoint, 0.095], [wristJoint, 0.115], [gripPoint, minTipY]]) {
        obj.getWorldPosition(_gripWorldPos);
        if (_gripWorldPos.y < minY) {
          const dist = Math.hypot(_gripWorldPos.x - sx, _gripWorldPos.y - sy, _gripWorldPos.z - sz) || 1;
          const liftRad = Math.asin(clamp((minY - _gripWorldPos.y) / dist, 0, 1)) * 1.25 + 0.02;
          if (liftRad > maxLift) maxLift = liftRad;
        }
      }
      if (maxLift <= 0.001) break;
      shoulderJoint.rotation.x = Math.max(THREE.MathUtils.degToRad(-115), shoulderJoint.rotation.x - maxLift);
    }

    const openAngle = 0.05 + state.arm.clawOpen * 0.44;
    leftFinger.rotation.y = openAngle;
    rightFinger.rotation.y = -openAngle;

    // Gegriffenes Trümmerstück direkt in Weltkoordinaten am Greifpunkt halten
    if (state.arm.debrisAttached && env?.grabbableDebris) {
      armRoot.updateWorldMatrix(true, true);
      gripPoint.getWorldPosition(_gripWorldPos);
      gripPoint.getWorldQuaternion(_gripWorldQuat);
      env.grabbableDebris.position.copy(_gripWorldPos);
      env.grabbableDebris.quaternion.copy(_gripWorldQuat);
      state.arm.debrisPos.x = _gripWorldPos.x;
      state.arm.debrisPos.y = Math.max(0.13, _gripWorldPos.y);
      state.arm.debrisPos.z = _gripWorldPos.z;
    }
  }

  return {
    armRoot,
    shoulderJoint,
    elbowJoint,
    wristJoint,
    gripPoint,
    startGrabDemo,
    releaseDebris,
    update,
  };
}
