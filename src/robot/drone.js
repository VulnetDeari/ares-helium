import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, damp, getObstacleTopAt, pushLog } from '../state.js';

const _dockWorldPos = new THREE.Vector3();
const _dockWorldQuat = new THREE.Quaternion();
const _targetPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _lookMat = new THREE.Matrix4();
const _targetQuat = new THREE.Quaternion();
const _mastWorldPos = new THREE.Vector3();

function enableShadows(obj) {
  obj.traverse((c) => {
    if (c.isMesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
}

export function createDrone(materials, droneDockSlot, scene, droneCamera) {
  // === Rücken-Landeplattform (droneDock) ===
  const pad = new THREE.Mesh(
    new RoundedBoxGeometry(0.56, 0.055, 0.56, 2, 0.014),
    materials.armorDark
  );
  droneDockSlot.add(pad);

  const dockRim = new THREE.Mesh(
    new THREE.RingGeometry(0.18, 0.23, 24),
    materials.rescueYellow
  );
  dockRim.rotation.x = -Math.PI * 0.5;
  dockRim.position.y = 0.03;
  droneDockSlot.add(dockRim);

  // Landehilfen in den Ecken
  for (const sx of [-0.22, 0.22]) {
    for (const sz of [-0.22, 0.22]) {
      const bumper = new THREE.Mesh(
        new THREE.BoxGeometry(0.06, 0.045, 0.06),
        materials.rescueYellow
      );
      bumper.position.set(sx, 0.04, sz);
      droneDockSlot.add(bumper);
    }
  }
  enableShadows(droneDockSlot);

  // === Scout-Drohne (in Szene platziert, damit Orbit unabhängig vom Chassis läuft) ===
  const scoutDrone = new THREE.Group();
  scoutDrone.name = 'scoutDrone';

  const core = new THREE.Mesh(
    new RoundedBoxGeometry(0.24, 0.075, 0.28, 2, 0.018),
    materials.armor
  );
  scoutDrone.add(core);

  const topStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.018, 0.1),
    materials.rescueYellow
  );
  topStripe.position.set(0, 0.042, 0.02);
  scoutDrone.add(topStripe);

  // Bordkamera-Modul vorn
  const camPod = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 12, 10),
    materials.opticGlass
  );
  camPod.position.set(0, -0.025, 0.14);
  scoutDrone.add(camPod);

  // Landekufen
  for (const side of [-0.1, 0.1]) {
    const skid = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.018, 0.26),
      materials.armorDark
    );
    skid.position.set(side, -0.065, 0);
    scoutDrone.add(skid);
  }

  // 4 Ausleger + Rotoren
  const rotors = [];
  const rotorDiscMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.26,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const navLedMat = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.5,
  });

  const armOffsets = [
    [0.19, 0.19],
    [-0.19, 0.19],
    [0.19, -0.19],
    [-0.19, -0.19],
  ];
  for (const [ax, az] of armOffsets) {
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.032, 0.022, 0.26),
      materials.armorLight
    );
    arm.position.set(ax * 0.52, 0.01, az * 0.52);
    arm.rotation.y = Math.atan2(ax, az);
    scoutDrone.add(arm);

    const guard = new THREE.Mesh(
      new THREE.TorusGeometry(0.115, 0.01, 6, 20),
      materials.rescueYellow
    );
    guard.rotation.x = Math.PI * 0.5;
    guard.position.set(ax, 0.03, az);
    scoutDrone.add(guard);

    const rotorHub = new THREE.Group();
    rotorHub.position.set(ax, 0.04, az);

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.008, 0.022),
      materials.steel
    );
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.105, 16), rotorDiscMat);
    disc.rotation.x = -Math.PI * 0.5;
    rotorHub.add(blade, disc);
    scoutDrone.add(rotorHub);
    rotors.push(rotorHub);

    const led = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), navLedMat);
    led.position.set(ax, -0.005, az);
    scoutDrone.add(led);
  }

  enableShadows(scoutDrone);
  scene.add(scoutDrone);

  function launchDrone(state) {
    if (state.powerState !== 'online') return;
    if (state.drone.status === 'DOCKED' || state.drone.status === 'RECALLING') {
      state.drone.status = 'LAUNCHING';
      state.drone.phaseTime = 0;
      pushLog(state, 'Drone launched — ascending to hover altitude', 'ok');
    }
  }

  function recallDrone(state) {
    if (state.drone.status !== 'DOCKED') {
      state.drone.status = 'RECALLING';
      state.drone.phaseTime = 0;
      pushLog(state, 'Drone recall initiated — returning to dock', 'info');
    }
  }

  function update(state, dt, mastTopObj) {
    droneDockSlot.updateWorldMatrix(true, false);
    droneDockSlot.getWorldPosition(_dockWorldPos);
    droneDockSlot.getWorldQuaternion(_dockWorldQuat);
    const dockRestY = _dockWorldPos.y + 0.105;

    // Sichere Mindesthöhe über der ausgefahrenen Mastspitze (inkl. Beacon + Kufen-Abstand)
    let mastClearY = state.drone.hoverAltitude;
    if (mastTopObj) {
      mastTopObj.updateWorldMatrix(true, false);
      mastTopObj.getWorldPosition(_mastWorldPos);
      mastClearY = Math.max(mastClearY, _mastWorldPos.y + 0.9);
    }

    const status = state.drone.status;
    const flying = status !== 'DOCKED';
    state.drone.phaseTime += dt;

    if (status === 'DOCKED') {
      scoutDrone.position.set(_dockWorldPos.x, dockRestY, _dockWorldPos.z);
      scoutDrone.quaternion.copy(_dockWorldQuat);
      state.drone.pos.x = _dockWorldPos.x;
      state.drone.pos.y = dockRestY;
      state.drone.pos.z = _dockWorldPos.z;
      rotorDiscMat.opacity = 0.0;
    } else if (status === 'LAUNCHING') {
      const targetY = Math.max(dockRestY + 1.35, state.drone.hoverAltitude);
      state.drone.pos.x = damp(state.drone.pos.x, _dockWorldPos.x, 4.0, dt);
      state.drone.pos.z = damp(state.drone.pos.z, _dockWorldPos.z, 4.0, dt);
      state.drone.pos.y = damp(state.drone.pos.y, targetY, 2.8, dt);
      scoutDrone.position.set(state.drone.pos.x, state.drone.pos.y, state.drone.pos.z);
      rotorDiscMat.opacity = 0.34;
      if (Math.abs(state.drone.pos.y - targetY) < 0.08) {
        state.drone.status = 'HOVERING';
        state.drone.phaseTime = 0;
      }
    } else if (status === 'HOVERING') {
      const bob = Math.sin(state.simTime * 3.8) * 0.05;
      state.drone.pos.y = damp(state.drone.pos.y, state.drone.hoverAltitude + bob, 4.0, dt);
      scoutDrone.position.set(state.drone.pos.x, state.drone.pos.y, state.drone.pos.z);
      rotorDiscMat.opacity = 0.36;
      if (state.drone.phaseTime > 0.7) {
        state.drone.status = 'ORBITING';
        state.drone.phaseTime = 0;
        pushLog(state, 'Scout drone hovering — entering perimeter orbit', 'info');
      }
    } else if (status === 'ORBITING') {
      const radius = clamp(state.drone.orbitRadius, 1.5, 6.0);
      state.drone.orbitAngle += dt * (0.72 * (3.2 / Math.max(2.0, radius)));
      const tx = state.position.x + Math.cos(state.drone.orbitAngle) * radius;
      const tz = state.position.z + Math.sin(state.drone.orbitAngle) * radius;
      const obsTop = Math.max(
        getObstacleTopAt(state.drone.pos.x, state.drone.pos.z, 0.55),
        getObstacleTopAt(tx, tz, 0.55)
      );
      const ty = Math.max(
        state.drone.hoverAltitude + Math.sin(state.simTime * 2.5) * 0.14,
        obsTop > 0 ? obsTop + 0.55 : 0
      );

      state.drone.pos.x = damp(state.drone.pos.x, tx, 3.8, dt);
      state.drone.pos.y = damp(state.drone.pos.y, ty, obsTop > 0 ? 5.5 : 3.5, dt);
      state.drone.pos.z = damp(state.drone.pos.z, tz, 3.8, dt);

      scoutDrone.position.set(state.drone.pos.x, state.drone.pos.y, state.drone.pos.z);
      // Nase weich nach innen zur Arena/Roboter drehen (kein 92°-Sprung beim Orbit-Eintritt)
      _lookTarget.set(state.position.x, 0.75, state.position.z);
      _lookMat.lookAt(_lookTarget, scoutDrone.position, THREE.Object3D.DEFAULT_UP);
      _targetQuat.setFromRotationMatrix(_lookMat);
      scoutDrone.quaternion.slerp(_targetQuat, Math.min(1, dt * 4.5));
      state.drone.yaw = scoutDrone.rotation.y;
      rotorDiscMat.opacity = 0.38;
    } else if (status === 'RECALLING') {
      _targetPos.set(_dockWorldPos.x, dockRestY, _dockWorldPos.z);
      const horizDist = Math.hypot(
        state.drone.pos.x - _targetPos.x,
        state.drone.pos.z - _targetPos.z
      );
      const obsTop = Math.max(
        getObstacleTopAt(state.drone.pos.x, state.drone.pos.z, 0.55),
        getObstacleTopAt(_targetPos.x, _targetPos.z, 0.55)
      );
      const cruiseY = Math.max(mastClearY, obsTop > 0 ? obsTop + 0.55 : 0);
      // Erst ab <= 0.03 m Versatz absinken -> Rotorschutz (r = 0.305 m) bleibt immer weit frei vom Mast!
      const targetY = horizDist > 0.03 ? cruiseY : _targetPos.y;
      const clearForApproach = horizDist <= 0.03 || state.drone.pos.y >= cruiseY - 0.1;
      if (clearForApproach) {
        state.drone.pos.x = damp(state.drone.pos.x, _targetPos.x, 4.2, dt);
        state.drone.pos.z = damp(state.drone.pos.z, _targetPos.z, 4.2, dt);
      }
      state.drone.pos.y = damp(state.drone.pos.y, targetY, 4.2, dt);

      scoutDrone.position.set(state.drone.pos.x, state.drone.pos.y, state.drone.pos.z);
      scoutDrone.quaternion.slerp(_dockWorldQuat, Math.min(1, dt * 4.5));
      rotorDiscMat.opacity = 0.28;

      if (horizDist < 0.09 && Math.abs(state.drone.pos.y - dockRestY) < 0.07) {
        state.drone.status = 'DOCKED';
        state.drone.phaseTime = 0;
        pushLog(state, 'Drone docked and recharging', 'ok');
      }
    }

    // Rotoren drehen
    if (flying) {
      const spin = dt * 36.0;
      for (let i = 0; i < rotors.length; i++) {
        rotors[i].rotation.y += i % 2 === 0 ? spin : -spin;
      }
    }

    // Navigations-LEDs
    const navCol = status === 'ORBITING' ? 0x38bdf8 : status === 'RECALLING' ? 0xf5b942 : 0x22c55e;
    navLedMat.color.setHex(navCol);
    navLedMat.emissive.setHex(navCol);

    // Drohnen-Bordkamera vor die Nase/unterhalb des Gehäuses setzen (freie Sicht ohne Eigenverdeckung)
    if (droneCamera) {
      if (flying) {
        _lookTarget.set(state.position.x, 0.58, state.position.z + 0.3);
      } else {
        _lookTarget.set(state.position.x, 0.65, state.position.z + 3.4);
      }
      _targetPos.subVectors(_lookTarget, scoutDrone.position).normalize();
      droneCamera.position.set(
        state.drone.pos.x + _targetPos.x * 0.28,
        state.drone.pos.y - 0.08 + _targetPos.y * 0.14,
        state.drone.pos.z + _targetPos.z * 0.28
      );
      droneCamera.lookAt(_lookTarget);
    }
  }

  return {
    scoutDrone,
    launchDrone,
    recallDrone,
    update,
  };
}
