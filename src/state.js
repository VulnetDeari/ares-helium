// Zentrale Zustandsquelle (Single Source of Truth) für ARES HELIUM

export const LEG_IDS = ['FL', 'ML', 'RL', 'FR', 'MR', 'RR'];

export const LEG_LABELS = {
  FL: 'Front Left',
  ML: 'Middle Left',
  RL: 'Rear Left',
  FR: 'Front Right',
  MR: 'Middle Right',
  RR: 'Rear Right',
};

export const TRIPOD_GROUP_A = new Set(['FL', 'MR', 'RL']);

export const MISSION_LABELS = {
  standby: 'Standby / Lab Ready',
  tunnel: 'Tunnel Inspection',
  warehouse: 'Collapsed Warehouse',
  survivor: 'Survivor Search',
  debris: 'Debris Removal',
  failure: 'System Failure Test',
};

// Greifbares Trümmerstück (Startposition in Reichweite des Front-Arms)
export const INITIAL_DEBRIS_POS = { x: 0.0, y: 0.13, z: 1.88 };
export const DROPPED_DEBRIS_POS = { x: -1.18, y: 0.13, z: 1.56 };

// Begehbarer Arena-Radius (freie Fläche zwischen Zentrum und Außenhindernissen)
export const ARENA_WALK_RADIUS = 4.6;

// Prüft Eindringtiefe (> 0 = Kollision) eines Weltpunkts in ein rotiertes Arena-Hindernis
function obstaclePenetration(obs, x, z, pad = 0) {
  const dx = x - obs.x;
  const dz = z - obs.z;
  const c = Math.cos(obs.rotY);
  const s = Math.sin(obs.rotY);
  // Inverse der Three.js Y-Rotation: wx = lx*c + lz*s, wz = -lx*s + lz*c
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const penX = obs.w * 0.5 + pad - Math.abs(lx);
  const penZ = obs.d * 0.5 + pad - Math.abs(lz);
  return penX > 0 && penZ > 0 ? Math.min(penX, penZ) : 0;
}

function obstacleTop(obs) {
  return obs.kind === 'tunnel' ? obs.h + 0.36 : obs.h * (obs.kind === 'concrete' ? 1.25 : 1.0);
}

export function getObstacleTopAt(x, z, pad = 0.45) {
  let maxTop = 0;
  for (const obs of ARENA_OBSTACLES) {
    if (obstaclePenetration(obs, x, z, pad) > 0) {
      const top = obstacleTop(obs);
      if (top > maxTop) maxTop = top;
    }
  }
  return maxTop;
}

// Berechnet maximale Eindringtiefe von Chassis, Beinen und Greifarm an Kandidatenpose (x, z, heading)
// Flaches/kleines Trümmerstück (h = 0.24 m) wird nur gegen den Rumpf geprüft (mit Greifarm-Stoppabstand).
export function getRobotPosePenetration(state, x, z, heading, probes = [], padShrink = 0) {
  let maxPen = Math.max(0, Math.hypot(x, z) - ARENA_WALK_RADIUS);
  let blocker = maxPen > 0 ? 'arena boundary' : null;
  const ch = Math.cos(heading);
  const sh = Math.sin(heading);

  if (!state.arm.debrisAttached) {
    // 1.24 + 0.14 = 1.38 m: Rotation bei (0,0) bleibt frei (1.88 m), Vorwärtslauf stoppt bei z = 0.50 m (in Armreichweite!)
    const d = Math.hypot(x - state.arm.debrisPos.x, z - state.arm.debrisPos.z);
    const pen = 1.24 + 0.14 - d;
    if (pen > maxPen) {
      maxPen = pen;
      blocker = 'debris';
    }
  }

  for (const p of probes) {
    const wx = x + p.lx * ch + p.lz * sh;
    const wz = z - p.lx * sh + p.lz * ch;
    const y = p.y ?? 0;
    const pad = padShrink > 0 ? Math.max(0.02, p.pad - padShrink) : p.pad;

    for (const obs of ARENA_OBSTACLES) {
      if (y > obstacleTop(obs) + 0.08) continue;
      const pen = obstaclePenetration(obs, wx, wz, pad);
      if (pen > maxPen) {
        maxPen = pen;
        blocker = obs.id;
      }
    }
  }
  return { maxPen, blocker };
}

export function groundDebris(state, x, z, rotY) {
  state.arm.debrisAttached = false;
  state.arm.debrisPos.x = x;
  state.arm.debrisPos.y = INITIAL_DEBRIS_POS.y;
  state.arm.debrisPos.z = z;
  if (rotY !== undefined) state.arm.debrisRotY = rotY;
}

// Wärmeziel-Position (abstrakter menschlicher Umriss im eingestürzten Tunnelbereich)
export const HEAT_TARGET_POS = { x: 3.15, y: 0.0, z: 3.75 };

// Feste Arena-Hindernisse für 3D-Szene und 2D-Minimap (eine gemeinsame Quelle)
export const ARENA_OBSTACLES = [
  { id: 'block_1', x: -4.2, z: 1.15, w: 1.35, h: 0.85, d: 1.1, rotY: 0.32, kind: 'concrete' },
  { id: 'block_2', x: 3.1, z: -2.5, w: 1.65, h: 0.72, d: 1.1, rotY: -0.35, kind: 'concrete' },
  { id: 'block_3', x: -2.6, z: -3.4, w: 1.25, h: 1.1, d: 1.15, rotY: 0.18, kind: 'concrete' },
  { id: 'block_4', x: 4.0, z: 0.9, w: 1.05, h: 0.6, d: 1.4, rotY: 0.52, kind: 'concrete' },
  { id: 'block_5', x: 0.85, z: 3.45, w: 0.95, h: 0.44, d: 0.7, rotY: -0.22, kind: 'concrete' },
  { id: 'block_6', x: -1.9, z: 4.35, w: 1.1, h: 0.68, d: 0.85, rotY: 0.4, kind: 'concrete' },
  { id: 'beam_1', x: -3.25, z: -1.15, w: 2.5, h: 0.18, d: 0.22, rotY: 0.78, kind: 'beam' },
  { id: 'beam_2', x: 2.4, z: -1.8, w: 2.4, h: 0.18, d: 0.22, rotY: -0.48, kind: 'beam' },
  { id: 'tunnel', x: 3.15, z: 4.65, w: 3.6, h: 2.55, d: 2.4, rotY: -0.32, kind: 'tunnel' },
];

export const POSE_PRESETS = {
  lowCrawl: { height: 0.34, pitch: 4, roll: 0, yaw: 0 },
  highClearance: { height: 1.02, pitch: -2, roll: 0, yaw: 0 },
  stableRescue: { height: 0.68, pitch: 0, roll: 0, yaw: 0 },
  zero: { height: 0.62, pitch: 0, roll: 0, yaw: 0 },
};

function createLegState(id) {
  return {
    id,
    status: 'grounded', // grounded | lifting | moving | error | idle
    manualHip: 0,       // deg (-45..45)
    manualKnee: 0,      // deg (-60..60)
    manualAnkle: 0,     // deg (-45..45)
    manualActive: false,
    footLifted: false,
    liftAmount: 0,      // 0..1 animiert
    footOffset: { x: 0, y: 0, z: 0 },
    footWorld: { x: 0, y: 0, z: 0 },
    anchor: null,       // gepflanzte Fußposition (robotRoot XZ) für rutschfreies Body-Yaw
    yawStepActive: false,
    yawStepT: 0,
    yawStepFrom: { x: 0, z: 0 },
    yawStepTo: { x: 0, z: 0 },
  };
}

export function createInitialState(theme = 'dark') {
  const legs = {};
  for (const id of LEG_IDS) legs[id] = createLegState(id);

  return {
    theme,
    powerState: 'online', // online | shutdown | rebooting
    rebootProgress: 0,
    autonomous: false,
    debugFrames: false,
    wireframe: false,
    sensorCones: true,
    mission: 'standby',
    missionModeText: MISSION_LABELS.standby,
    commandFeedback: 'System ready — awaiting operator command',

    // Chassis-Position im Weltkoordinatensystem (+Z = vorne, +X = links)
    position: { x: 0, y: 0, z: 0 },
    heading: 0, // rad (durch Rotate In Place / Crawl / Auto)

    // Körper-Zustand (Ziel- & geglättete Ist-Werte)
    body: {
      height: 0.68,
      targetHeight: 0.68,
      yaw: 0,
      targetYaw: 0,
      pitch: 0,
      targetPitch: 0,
      roll: 0,
      targetRoll: 0,
    },

    // Fortbewegung
    locomotion: {
      mode: 'idle', // idle | walk | crawl | rotate | climb
      walkSpeed: 62, // %
      stepHeight: 55, // %
      phase: 0,
      walkBlend: 0,
      rotBlend: 0,
      lastBlockedKey: '',
      demoTime: 0,
      climbPhase: 0,
    },

    // Einzelbein-Steuerung
    selectedLeg: 'FL',
    legs,

    // Front-Greifarm & Trümmerstück
    arm: {
      shoulder: -18,
      targetShoulder: -18,
      elbow: 34,
      targetElbow: 34,
      wrist: 0,
      targetWrist: 0,
      clawOpen: 0.72, // 0 = geschlossen, 1 = voll offen
      targetClawOpen: 0.72,
      demoActive: false,
      demoTime: 0,
      demoStage: 'idle', // idle | approach | close | lift | move | release | return
      debrisAttached: false,
      debrisPos: { ...INITIAL_DEBRIS_POS },
      debrisRotY: 0.16,
    },

    // Sensoren & Teleskopmast
    sensors: {
      headYaw: 0,
      targetHeadYaw: 0,
      headPitch: -6,
      targetHeadPitch: -6,
      mastHeight: 0.25, // 0..1 (0 = eingezogen, 1 = voll ausgefahren)
      targetMastHeight: 0.25,
      lidar: true,
      thermal: false,
      searchLight: true,
      lidarAngle: 0,
      survivorScanActive: false,
      survivorScanProgress: 0, // 0..100
      survivorProbability: 12,
      targetMarked: false,
      targetPos: { ...HEAT_TARGET_POS },
      obstacleDensity: 44,
    },

    // Scout-Drohne
    drone: {
      status: 'DOCKED', // DOCKED | LAUNCHING | HOVERING | ORBITING | RECALLING
      cameraFeed: false,
      orbitRadius: 2.8, // m (1.5..6.0)
      orbitAngle: 0.4,
      pos: { x: 0, y: 1.05, z: -0.22 },
      yaw: 0,
      hoverAltitude: 2.35,
      phaseTime: 0,
    },

    // Systemfehler & Stabilisierung
    failure: {
      active: false,
      severity: 0, // 0..1
      affectedLeg: 'ML',
      blinkPhase: 0,
      stabilizing: false,
    },

    // Live-Telemetrie
    telemetry: {
      powerLevel: 96.4,
      motorTemp: 41.2,
      hydraulicPressure: 184,
      cpuLoad: 27,
      signalStrength: 94,
      damageLevel: 0,
      distanceToTarget: 4.9,
      obstacleDensity: 44,
      survivorProbability: 12,
    },

    // Zeitgestempeltes Mission-Log (neueste Einträge oben oder unten gerendert)
    simTime: 0,
    log: [],
    logVersion: 0,
  };
}

export function formatSimTimestamp(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const h = String(Math.floor(total / 3600)).padStart(2, '0');
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

export function pushLog(state, message, level = 'info') {
  const entry = {
    time: formatSimTimestamp(state.simTime),
    message,
    level, // info | ok | warn | error
  };
  state.log.unshift(entry);
  if (state.log.length > 60) state.log.length = 60;
  state.logVersion += 1;
  state.commandFeedback = message;
}

export function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function lerp(current, target, alpha) {
  return current + (target - current) * alpha;
}

export function damp(current, target, speed, dt) {
  return lerp(current, target, 1 - Math.exp(-speed * dt));
}

export function setBodyTarget(state, { height, yaw, pitch, roll }) {
  if (height !== undefined) state.body.targetHeight = clamp(height, 0.25, 1.1);
  if (yaw !== undefined) state.body.targetYaw = clamp(yaw, -180, 180);
  if (pitch !== undefined) state.body.targetPitch = clamp(pitch, -30, 30);
  if (roll !== undefined) state.body.targetRoll = clamp(roll, -30, 30);
}

export function resetAllLegs(state) {
  for (const id of LEG_IDS) {
    const leg = state.legs[id];
    leg.manualHip = 0;
    leg.manualKnee = 0;
    leg.manualAnkle = 0;
    leg.manualActive = false;
    leg.footLifted = false;
    leg.liftAmount = 0;
    leg.footOffset.x = 0;
    leg.footOffset.y = 0;
    leg.footOffset.z = 0;
    leg.status = state.powerState === 'shutdown' ? 'idle' : 'grounded';
  }
}

export function resetSimulationState(state, preserveTheme = true) {
  const theme = preserveTheme ? state.theme : 'dark';
  const fresh = createInitialState(theme);
  Object.assign(state, fresh);
  pushLog(state, 'ARES HELIUM initialized', 'ok');
  pushLog(state, 'Telemetry link nominal — 6 legs grounded', 'info');
}

export function applyZeroPose(state) {
  state.locomotion.mode = 'idle';
  state.locomotion.phase = 0;
  setBodyTarget(state, POSE_PRESETS.zero);
  resetAllLegs(state);
  if (state.arm.debrisAttached) {
    groundDebris(state, state.arm.debrisPos.x, state.arm.debrisPos.z);
  }
  state.arm.demoActive = false;
  state.arm.demoStage = 'idle';
  state.arm.targetShoulder = 0;
  state.arm.targetElbow = 0;
  state.arm.targetWrist = 0;
  state.arm.targetClawOpen = 0.5;
  state.sensors.targetHeadYaw = 0;
  state.sensors.targetHeadPitch = 0;
  state.sensors.targetMastHeight = 0;
  pushLog(state, 'Zero pose command executed', 'info');
}

export function updateTelemetry(state, dt) {
  const t = state.telemetry;
  const powered = state.powerState === 'online';
  const moving = powered && state.locomotion.mode !== 'idle';
  const sensorLoad =
    (state.sensors.lidar ? 7 : 0) +
    (state.sensors.thermal ? 6 : 0) +
    (state.sensors.searchLight ? 4 : 0) +
    (state.drone.status !== 'DOCKED' ? 11 : 0) +
    (state.arm.demoActive ? 9 : 0) +
    (state.sensors.survivorScanActive ? 14 : 0);

  const wobble = Math.sin(state.simTime * 1.9) * 0.6;
  const targetTemp = !powered
    ? 26.0
    : 38.5 + (moving ? 9.5 + (state.locomotion.walkSpeed / 100) * 6.5 : 0) +
      (state.failure.active ? 38.0 * state.failure.severity + 9.0 : 0) +
      (state.arm.demoActive ? 4.5 : 0) +
      wobble;

  const targetPressure = !powered
    ? 12
    : 168 + (moving ? 28 + (state.locomotion.stepHeight / 100) * 18 : 0) +
      (state.failure.active ? 44 * state.failure.severity : 0) +
      Math.cos(state.simTime * 2.4) * 3.5;

  const targetCpu = !powered
    ? 4
    : clamp(
        18 +
          sensorLoad +
          (moving ? 19 : 0) +
          (state.autonomous ? 14 : 0) +
          (state.failure.active ? 22 * state.failure.severity : 0) +
          Math.sin(state.simTime * 3.1) * 2.5,
        0,
        99
      );

  const targetSignal = !powered
    ? 0
    : clamp(
        94 -
          (state.mission === 'tunnel' ? 18 : 0) -
          (state.failure.active ? 16 * state.failure.severity : 0) +
          Math.sin(state.simTime * 1.4) * 1.8,
        0,
        100
      );

  const targetDamage = state.failure.active
    ? clamp(Math.round(32 * state.failure.severity + 6), 0, 100)
    : Math.max(0, t.damageLevel - dt * 18);

  if (powered) {
    const drainRate = 0.008 + (moving ? 0.024 : 0) + sensorLoad * 0.0008 + (state.failure.active ? 0.03 : 0);
    t.powerLevel = clamp(t.powerLevel - drainRate * dt, 18, 100);
  }

  t.motorTemp = damp(t.motorTemp, targetTemp, state.failure.active ? 1.8 : 2.2, dt);
  t.hydraulicPressure = damp(t.hydraulicPressure, targetPressure, 3.0, dt);
  t.cpuLoad = damp(t.cpuLoad, targetCpu, 3.5, dt);
  t.signalStrength = damp(t.signalStrength, targetSignal, 2.5, dt);
  t.damageLevel = damp(t.damageLevel, targetDamage, 2.5, dt);

  // Distanz zum Wärmeziel
  const dx = state.sensors.targetPos.x - state.position.x;
  const dz = state.sensors.targetPos.z - state.position.z;
  t.distanceToTarget = Math.hypot(dx, dz);

  // Hindernisdichte abhängig von Arena & Mission
  const baseDensity =
    state.mission === 'warehouse' ? 68 :
    state.mission === 'tunnel' ? 62 :
    state.mission === 'debris' ? 58 :
    state.mission === 'survivor' ? 51 : 44;
  t.obstacleDensity = Math.round(clamp(baseDensity + Math.sin(state.simTime * 0.7) * 2, 0, 100));
  state.sensors.obstacleDensity = t.obstacleDensity;
  t.survivorProbability = Math.round(state.sensors.survivorProbability);
}
