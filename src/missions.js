import {
  MISSION_LABELS,
  POSE_PRESETS,
  clamp,
  groundDebris,
  pushLog,
  resetAllLegs,
  setBodyTarget,
} from './state.js';

export function startSurvivorScan(state) {
  if (state.powerState !== 'online') return;
  state.sensors.lidar = true;
  state.sensors.thermal = true;
  state.sensors.survivorScanActive = true;
  state.sensors.survivorScanProgress = 0;
  state.sensors.survivorProbability = 14;
  pushLog(state, 'Lidar & thermal sweep started — scanning for survivors', 'info');
}

export function triggerEmergencyShutdown(state) {
  state.powerState = 'shutdown';
  state.autonomous = false;
  state.locomotion.mode = 'idle';
  if (state.arm.debrisAttached) {
    groundDebris(state, state.arm.debrisPos.x, state.arm.debrisPos.z);
  }
  state.arm.demoActive = false;
  state.arm.demoStage = 'idle';
  state.sensors.survivorScanActive = false;
  state.failure.active = false;
  state.failure.severity = 0;
  if (state.drone.status !== 'DOCKED') {
    state.drone.status = 'RECALLING';
    state.drone.phaseTime = 0;
  }
  state.drone.cameraFeed = false;
  state.missionModeText = 'EMERGENCY SHUTDOWN';
  resetAllLegs(state);
  pushLog(state, 'EMERGENCY SHUTDOWN engaged — actuators powered down', 'error');
}

export function triggerRebootSystems(state) {
  if (state.powerState === 'online') {
    pushLog(state, 'Systems already online — self-check nominal', 'ok');
    return;
  }
  state.powerState = 'rebooting';
  state.rebootProgress = 0;
  state.missionModeText = 'REBOOTING SYSTEMS…';
  pushLog(state, 'Reboot sequence initiated…', 'warn');
}

export function triggerSystemFailure(state) {
  if (state.powerState !== 'online') {
    state.powerState = 'online';
  }
  state.mission = 'failure';
  state.missionModeText = MISSION_LABELS.failure;
  state.failure.active = true;
  state.failure.severity = 1.0;
  state.failure.affectedLeg = 'ML';
  state.failure.stabilizing = false;
  state.legs.ML.status = 'error';
  state.locomotion.mode = 'walk';
  state.locomotion.walkSpeed = 48;
  state.body.targetHeight = 0.61;
  state.body.targetRoll = 7;
  state.body.targetPitch = -4;
  pushLog(state, 'Warning: left middle leg torque spike', 'error');
  pushLog(state, 'Alert: motor temperature rising — stabilization required', 'warn');
}

export function triggerAutoStabilize(state) {
  state.failure.active = false;
  state.failure.severity = 0;
  state.failure.stabilizing = true;
  state.locomotion.mode = 'idle';
  state.mission = 'standby';
  state.missionModeText = 'Stabilized — Normal Operation';
  setBodyTarget(state, POSE_PRESETS.stableRescue);
  resetAllLegs(state);
  state.telemetry.damageLevel = Math.max(0, state.telemetry.damageLevel * 0.25);
  pushLog(state, 'Auto Stabilize complete — body level, ML torque nominal', 'ok');
}

export function applyMissionPreset(state, missionId, robot) {
  if (state.powerState !== 'online' && missionId !== 'failure') {
    state.powerState = 'online';
  }

  state.mission = missionId;
  state.missionModeText = MISSION_LABELS[missionId] || MISSION_LABELS.standby;
  state.autonomous = false;

  if (missionId !== 'debris') {
    state.arm.demoActive = false;
    state.arm.demoStage = 'idle';
  }
  if (missionId !== 'survivor') {
    state.sensors.survivorScanActive = false;
  }
  if (missionId !== 'failure') {
    state.failure.active = false;
    state.failure.severity = 0;
    state.failure.stabilizing = false;
  }
  if (missionId !== 'warehouse' && state.drone.status !== 'DOCKED') {
    robot?.getDrone()?.recallDrone(state);
  }

  switch (missionId) {
    case 'tunnel':
      state.locomotion.mode = 'crawl';
      state.locomotion.walkSpeed = 42;
      setBodyTarget(state, { height: 0.44, yaw: 0, pitch: -2, roll: 0 });
      state.sensors.targetHeadYaw = 38;
      state.sensors.targetHeadPitch = -4;
      state.sensors.targetMastHeight = 0.12;
      state.sensors.lidar = true;
      state.sensors.thermal = true;
      state.sensors.searchLight = true;
      state.sensors.targetMarked = false;
      pushLog(state, 'Mission: Tunnel Inspection — low profile active', 'info');
      pushLog(state, 'Lidar sweep started', 'info');
      break;

    case 'warehouse':
      state.locomotion.mode = 'walk';
      state.locomotion.walkSpeed = 58;
      setBodyTarget(state, { height: 0.94, yaw: 0, pitch: 0, roll: 0 });
      state.sensors.targetHeadYaw = 24;
      state.sensors.targetHeadPitch = -10;
      state.sensors.targetMastHeight = 0.88;
      state.sensors.lidar = true;
      state.sensors.thermal = false;
      state.sensors.searchLight = true;
      robot?.getDrone()?.launchDrone(state);
      pushLog(state, 'Mission: Collapsed Warehouse — high clearance & drone scout', 'info');
      break;

    case 'survivor':
      state.locomotion.mode = 'idle';
      setBodyTarget(state, { height: 0.78, yaw: 24, pitch: -3, roll: 0 });
      state.sensors.targetHeadYaw = 20;
      state.sensors.targetHeadPitch = -8;
      state.sensors.targetMastHeight = 0.96;
      state.sensors.searchLight = true;
      startSurvivorScan(state);
      pushLog(state, 'Mission: Survivor Search activated', 'ok');
      break;

    case 'debris':
      state.sensors.lidar = true;
      state.sensors.thermal = false;
      state.sensors.searchLight = true;
      state.sensors.targetMastHeight = 0.42;
      pushLog(state, 'Mission: Debris Removal activated', 'info');
      robot?.getArm()?.startGrabDemo(state);
      break;

    case 'failure':
      triggerSystemFailure(state);
      break;

    default:
      state.locomotion.mode = 'idle';
      setBodyTarget(state, POSE_PRESETS.stableRescue);
      pushLog(state, 'Mission cleared — returning to standby', 'info');
      break;
  }
}

export function updateMissions(state, dt, robot) {
  // Reboot-Sequenz abschließen
  if (state.powerState === 'rebooting') {
    state.rebootProgress = clamp(state.rebootProgress + dt * 62, 0, 100);
    if (state.rebootProgress >= 100) {
      state.powerState = 'online';
      state.mission = 'standby';
      state.missionModeText = MISSION_LABELS.standby;
      setBodyTarget(state, POSE_PRESETS.stableRescue);
      resetAllLegs(state);
      pushLog(state, 'ARES HELIUM reboot complete — all systems online', 'ok');
    }
    return;
  }

  if (state.powerState !== 'online') return;

  // Survivor-Scan-Fortschritt
  if (state.sensors.survivorScanActive) {
    state.sensors.survivorScanProgress = clamp(state.sensors.survivorScanProgress + dt * 32, 0, 100);
    state.sensors.survivorProbability = Math.round(
      14 + (state.sensors.survivorScanProgress / 100) * 80
    );
    state.sensors.targetHeadYaw = 34 + Math.sin(state.simTime * 2.4) * 14;

    if (state.sensors.survivorScanProgress >= 100) {
      state.sensors.survivorScanActive = false;
      state.sensors.targetMarked = true;
      state.sensors.survivorProbability = 94;
      pushLog(state, 'Thermal anomaly detected', 'warn');
      pushLog(state, 'Possible survivor located (94% probability)', 'ok');
    }
  }

  // Autonomer Modus (dezentes Patrouillieren & Scannen; kein Log-Spam bei Blockade)
  if (state.autonomous && !state.failure.active) {
    if (state.locomotion.mode === 'idle' && !state.locomotion.lastBlockedKey) {
      state.locomotion.mode = 'rotate';
      state.locomotion.walkSpeed = 32;
    }
    state.sensors.lidar = true;
    state.sensors.thermal = true;
    state.sensors.targetHeadYaw = Math.sin(state.simTime * 0.9) * 52;
    if (state.drone.status === 'DOCKED' && state.simTime % 20 > 0.2) {
      robot?.getDrone()?.launchDrone(state);
    }
  }
}
