import {
  POSE_PRESETS,
  pushLog,
  resetSimulationState,
  applyZeroPose,
  setBodyTarget,
} from '../state.js';
import {
  applyMissionPreset,
  startSurvivorScan,
  triggerAutoStabilize,
  triggerEmergencyShutdown,
  triggerRebootSystems,
} from '../missions.js';

function bindClick(id, handler) {
  const el = document.getElementById(id);
  if (el) el.addEventListener('click', handler);
  return el;
}

function setToggleVisual(el, active) {
  if (!el) return;
  el.classList.toggle('is-active', Boolean(active));
  el.setAttribute('aria-pressed', active ? 'true' : 'false');
}

export function createControls(state, { robot, sceneRig, applyTheme }) {
  // Mobile Tabs (Controls / Telemetry / Log)
  document.body.dataset.mobileTab = 'controls';
  const mobileTabs = document.querySelectorAll('.mobile-tab');
  mobileTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      document.body.dataset.mobileTab = target;
      mobileTabs.forEach((t) => t.classList.toggle('is-active', t === tab));
    });
  });

  // Slider- & Output-Referenzen
  const ui = {
    bodyHeight: document.getElementById('sld-body-height'),
    bodyHeightOut: document.getElementById('val-body-height'),
    bodyYaw: document.getElementById('sld-body-yaw'),
    bodyYawOut: document.getElementById('val-body-yaw'),
    bodyPitch: document.getElementById('sld-body-pitch'),
    bodyPitchOut: document.getElementById('val-body-pitch'),
    bodyRoll: document.getElementById('sld-body-roll'),
    bodyRollOut: document.getElementById('val-body-roll'),

    walkSpeed: document.getElementById('sld-walk-speed'),
    walkSpeedOut: document.getElementById('val-walk-speed'),
    stepHeight: document.getElementById('sld-step-height'),
    stepHeightOut: document.getElementById('val-step-height'),

    legHip: document.getElementById('sld-leg-hip'),
    legHipOut: document.getElementById('val-leg-hip'),
    legKnee: document.getElementById('sld-leg-knee'),
    legKneeOut: document.getElementById('val-leg-knee'),
    legAnkle: document.getElementById('sld-leg-ankle'),
    legAnkleOut: document.getElementById('val-leg-ankle'),

    armShoulder: document.getElementById('sld-arm-shoulder'),
    armShoulderOut: document.getElementById('val-arm-shoulder'),
    armElbow: document.getElementById('sld-arm-elbow'),
    armElbowOut: document.getElementById('val-arm-elbow'),
    armWrist: document.getElementById('sld-arm-wrist'),
    armWristOut: document.getElementById('val-arm-wrist'),

    headYaw: document.getElementById('sld-head-yaw'),
    headYawOut: document.getElementById('val-head-yaw'),
    headPitch: document.getElementById('sld-head-pitch'),
    headPitchOut: document.getElementById('val-head-pitch'),
    mastHeight: document.getElementById('sld-mast-height'),
    mastHeightOut: document.getElementById('val-mast-height'),

    droneRadius: document.getElementById('sld-drone-radius'),
    droneRadiusOut: document.getElementById('val-drone-radius'),

    togAuto: document.getElementById('tog-autonomous'),
    togDebug: document.getElementById('tog-debug'),
    togWire: document.getElementById('tog-wireframe'),
    togCones: document.getElementById('tog-cones'),
    togLidar: document.getElementById('tog-lidar'),
    togThermal: document.getElementById('tog-thermal'),
    togLight: document.getElementById('tog-light'),
    togDroneFeed: document.getElementById('tog-drone-feed'),

    themeLabel: document.getElementById('theme-label'),
    legButtons: Array.from(document.querySelectorAll('.leg-btn')),
    missionButtons: Array.from(document.querySelectorAll('.btn-mission')),

    btnWalkStart: document.getElementById('btn-walk-start'),
    btnCrawl: document.getElementById('btn-crawl-fwd'),
    btnRotate: document.getElementById('btn-rotate'),
    btnClimb: document.getElementById('btn-climb-demo'),
  };

  function syncFromState() {
    ui.bodyHeight.value = state.body.targetHeight.toFixed(2);
    ui.bodyHeightOut.textContent = `${state.body.targetHeight.toFixed(2)} m`;
    ui.bodyYaw.value = Math.round(state.body.targetYaw);
    ui.bodyYawOut.textContent = `${Math.round(state.body.targetYaw)}°`;
    ui.bodyPitch.value = Math.round(state.body.targetPitch);
    ui.bodyPitchOut.textContent = `${Math.round(state.body.targetPitch)}°`;
    ui.bodyRoll.value = Math.round(state.body.targetRoll);
    ui.bodyRollOut.textContent = `${Math.round(state.body.targetRoll)}°`;

    ui.walkSpeed.value = Math.round(state.locomotion.walkSpeed);
    ui.walkSpeedOut.textContent = `${Math.round(state.locomotion.walkSpeed)}%`;
    ui.stepHeight.value = Math.round(state.locomotion.stepHeight);
    ui.stepHeightOut.textContent = `${Math.round(state.locomotion.stepHeight)}%`;

    const selLeg = state.legs[state.selectedLeg];
    ui.legHip.value = selLeg.manualHip;
    ui.legHipOut.textContent = `${selLeg.manualHip}°`;
    ui.legKnee.value = selLeg.manualKnee;
    ui.legKneeOut.textContent = `${selLeg.manualKnee}°`;
    ui.legAnkle.value = selLeg.manualAnkle;
    ui.legAnkleOut.textContent = `${selLeg.manualAnkle}°`;
    ui.legButtons.forEach((b) =>
      b.classList.toggle('is-active', b.dataset.leg === state.selectedLeg)
    );

    ui.armShoulder.value = Math.round(state.arm.targetShoulder);
    ui.armShoulderOut.textContent = `${Math.round(state.arm.targetShoulder)}°`;
    ui.armElbow.value = Math.round(state.arm.targetElbow);
    ui.armElbowOut.textContent = `${Math.round(state.arm.targetElbow)}°`;
    ui.armWrist.value = Math.round(state.arm.targetWrist);
    ui.armWristOut.textContent = `${Math.round(state.arm.targetWrist)}°`;

    ui.headYaw.value = Math.round(state.sensors.targetHeadYaw);
    ui.headYawOut.textContent = `${Math.round(state.sensors.targetHeadYaw)}°`;
    ui.headPitch.value = Math.round(state.sensors.targetHeadPitch);
    ui.headPitchOut.textContent = `${Math.round(state.sensors.targetHeadPitch)}°`;
    const mastPct = Math.round(state.sensors.targetMastHeight * 100);
    ui.mastHeight.value = mastPct;
    ui.mastHeightOut.textContent = `${mastPct}%`;

    ui.droneRadius.value = state.drone.orbitRadius.toFixed(1);
    ui.droneRadiusOut.textContent = `${state.drone.orbitRadius.toFixed(1)} m`;

    setToggleVisual(ui.togAuto, state.autonomous);
    setToggleVisual(ui.togDebug, state.debugFrames);
    setToggleVisual(ui.togWire, state.wireframe);
    setToggleVisual(ui.togCones, state.sensorCones);
    setToggleVisual(ui.togLidar, state.sensors.lidar);
    setToggleVisual(ui.togThermal, state.sensors.thermal);
    setToggleVisual(ui.togLight, state.sensors.searchLight);
    setToggleVisual(ui.togDroneFeed, state.drone.cameraFeed);

    ui.missionButtons.forEach((b) =>
      b.classList.toggle('is-active', b.dataset.mission === state.mission)
    );

    ui.btnWalkStart.classList.toggle('btn-accent', state.locomotion.mode === 'walk');
    ui.btnWalkStart.classList.toggle('btn-primary', state.locomotion.mode !== 'walk');
    ui.btnCrawl.classList.toggle('btn-accent', state.locomotion.mode === 'crawl');
    ui.btnRotate.classList.toggle('btn-accent', state.locomotion.mode === 'rotate');
    ui.btnClimb.classList.toggle('btn-accent', state.locomotion.mode === 'climb');

    ui.themeLabel.textContent = state.theme === 'dark' ? 'LIGHT' : 'DARK';
  }

  // === Top-Bar Schnell-Demos & Theme ===
  bindClick('btn-theme-toggle', () => {
    const next = state.theme === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    syncFromState();
  });
  bindClick('btn-reset-camera', () => sceneRig.resetCamera());

  bindClick('quick-walk', () => {
    if (state.powerState !== 'online') state.powerState = 'online';
    state.locomotion.mode = state.locomotion.mode === 'walk' ? 'idle' : 'walk';
    pushLog(state, state.locomotion.mode === 'walk' ? 'Tripod walk cycle started' : 'Walk cycle stopped', 'info');
    syncFromState();
  });
  bindClick('quick-scan', () => {
    if (state.powerState !== 'online') state.powerState = 'online';
    state.sensors.lidar = true;
    state.sensors.thermal = true;
    startSurvivorScan(state);
    syncFromState();
  });
  bindClick('quick-grab', () => {
    robot.getArm()?.startGrabDemo(state);
    syncFromState();
  });
  bindClick('quick-drone', () => {
    if (state.drone.status === 'DOCKED') {
      robot.getDrone()?.launchDrone(state);
      state.drone.cameraFeed = true;
    } else {
      robot.getDrone()?.recallDrone(state);
    }
    syncFromState();
  });
  bindClick('quick-failure', () => {
    applyMissionPreset(state, 'failure', robot);
    syncFromState();
  });
  bindClick('quick-stabilize', () => {
    triggerAutoStabilize(state);
    syncFromState();
  });
  bindClick('banner-stabilize', () => {
    triggerAutoStabilize(state);
    syncFromState();
  });

  // === Sektion 1: Robot State ===
  bindClick('btn-reset-sim', () => {
    resetSimulationState(state, true);
    sceneRig.resetCamera();
    syncFromState();
  });
  bindClick('btn-zero-pose', () => {
    applyZeroPose(state);
    syncFromState();
  });
  bindClick('btn-shutdown', () => {
    triggerEmergencyShutdown(state);
    syncFromState();
  });
  bindClick('btn-reboot', () => {
    triggerRebootSystems(state);
    syncFromState();
  });
  bindClick('tog-autonomous', () => {
    if (state.powerState !== 'online') return;
    state.autonomous = !state.autonomous;
    if (state.autonomous) state.locomotion.lastBlockedKey = '';
    pushLog(state, state.autonomous ? 'Autonomous mode enabled' : 'Autonomous mode disabled', 'info');
    syncFromState();
  });
  bindClick('tog-debug', () => {
    state.debugFrames = !state.debugFrames;
    pushLog(state, `Debug frames ${state.debugFrames ? 'visible' : 'hidden'}`, 'info');
    syncFromState();
  });
  bindClick('tog-wireframe', () => {
    state.wireframe = !state.wireframe;
    pushLog(state, `Wireframe view ${state.wireframe ? 'enabled' : 'disabled'}`, 'info');
    syncFromState();
  });
  bindClick('tog-cones', () => {
    state.sensorCones = !state.sensorCones;
    pushLog(state, `Sensor cones ${state.sensorCones ? 'visible' : 'hidden'}`, 'info');
    syncFromState();
  });

  // === Sektion 2: Body Controls ===
  ui.bodyHeight.addEventListener('input', () => {
    setBodyTarget(state, { height: parseFloat(ui.bodyHeight.value) });
    syncFromState();
  });
  ui.bodyYaw.addEventListener('input', () => {
    setBodyTarget(state, { yaw: parseFloat(ui.bodyYaw.value) });
    syncFromState();
  });
  ui.bodyPitch.addEventListener('input', () => {
    setBodyTarget(state, { pitch: parseFloat(ui.bodyPitch.value) });
    syncFromState();
  });
  ui.bodyRoll.addEventListener('input', () => {
    setBodyTarget(state, { roll: parseFloat(ui.bodyRoll.value) });
    syncFromState();
  });
  bindClick('btn-pose-low', () => {
    setBodyTarget(state, POSE_PRESETS.lowCrawl);
    pushLog(state, 'Low Crawl pose applied', 'info');
    syncFromState();
  });
  bindClick('btn-pose-high', () => {
    setBodyTarget(state, POSE_PRESETS.highClearance);
    pushLog(state, 'High Clearance pose applied', 'info');
    syncFromState();
  });
  bindClick('btn-pose-stable', () => {
    setBodyTarget(state, POSE_PRESETS.stableRescue);
    pushLog(state, 'Stable Rescue pose applied', 'info');
    syncFromState();
  });

  // === Sektion 3: Locomotion ===
  bindClick('btn-walk-start', () => {
    if (state.powerState !== 'online') return;
    state.locomotion.mode = 'walk';
    pushLog(state, 'Alternating tripod walk cycle started', 'ok');
    syncFromState();
  });
  bindClick('btn-walk-stop', () => {
    state.locomotion.mode = 'idle';
    pushLog(state, 'Walk cycle stopped — stance held', 'info');
    syncFromState();
  });
  bindClick('btn-crawl-fwd', () => {
    if (state.powerState !== 'online') return;
    state.locomotion.mode = 'crawl';
    setBodyTarget(state, { height: 0.42 });
    pushLog(state, 'Low crawl forward engaged', 'info');
    syncFromState();
  });
  bindClick('btn-rotate', () => {
    if (state.powerState !== 'online') return;
    state.locomotion.mode = 'rotate';
    pushLog(state, 'Rotate in place engaged', 'info');
    syncFromState();
  });
  bindClick('btn-climb-demo', () => {
    if (state.powerState !== 'online') return;
    state.locomotion.mode = 'climb';
    state.locomotion.stepHeight = 90;
    setBodyTarget(state, { height: 0.88, pitch: -8 });
    pushLog(state, 'Obstacle climb demo started — high step clearance', 'ok');
    syncFromState();
  });
  ui.walkSpeed.addEventListener('input', () => {
    state.locomotion.walkSpeed = parseFloat(ui.walkSpeed.value);
    syncFromState();
  });
  ui.stepHeight.addEventListener('input', () => {
    state.locomotion.stepHeight = parseFloat(ui.stepHeight.value);
    syncFromState();
  });

  // === Sektion 4: Individual Leg Control ===
  ui.legButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedLeg = btn.dataset.leg;
      syncFromState();
    });
  });
  const updateLegSlider = (field, val) => {
    const leg = state.legs[state.selectedLeg];
    leg[field] = val;
    leg.manualActive = true;
    syncFromState();
  };
  ui.legHip.addEventListener('input', () => updateLegSlider('manualHip', parseFloat(ui.legHip.value)));
  ui.legKnee.addEventListener('input', () => updateLegSlider('manualKnee', parseFloat(ui.legKnee.value)));
  ui.legAnkle.addEventListener('input', () => updateLegSlider('manualAnkle', parseFloat(ui.legAnkle.value)));
  bindClick('btn-leg-lift', () => {
    const leg = state.legs[state.selectedLeg];
    leg.footLifted = true;
    pushLog(state, `Leg ${leg.id} foot lifted`, 'info');
    syncFromState();
  });
  bindClick('btn-leg-plant', () => {
    const leg = state.legs[state.selectedLeg];
    leg.footLifted = false;
    pushLog(state, `Leg ${leg.id} foot planted`, 'info');
    syncFromState();
  });
  bindClick('btn-leg-reset', () => {
    const leg = state.legs[state.selectedLeg];
    leg.manualHip = 0;
    leg.manualKnee = 0;
    leg.manualAnkle = 0;
    leg.manualActive = false;
    leg.footLifted = false;
    pushLog(state, `Leg ${leg.id} reset to IK stance`, 'info');
    syncFromState();
  });

  // === Sektion 5: Robotic Arm ===
  ui.armShoulder.addEventListener('input', () => {
    state.arm.demoActive = false;
    state.arm.targetShoulder = parseFloat(ui.armShoulder.value);
    syncFromState();
  });
  ui.armElbow.addEventListener('input', () => {
    state.arm.demoActive = false;
    state.arm.targetElbow = parseFloat(ui.armElbow.value);
    syncFromState();
  });
  ui.armWrist.addEventListener('input', () => {
    state.arm.demoActive = false;
    state.arm.targetWrist = parseFloat(ui.armWrist.value);
    syncFromState();
  });
  bindClick('btn-claw-open', () => {
    state.arm.targetClawOpen = 1.0;
    pushLog(state, 'Robotic claw opened', 'info');
    syncFromState();
  });
  bindClick('btn-claw-close', () => {
    state.arm.targetClawOpen = 0.08;
    pushLog(state, 'Robotic claw closed', 'info');
    syncFromState();
  });
  bindClick('btn-grab-demo', () => {
    robot.getArm()?.startGrabDemo(state);
    syncFromState();
  });
  bindClick('btn-release-debris', () => {
    robot.getArm()?.releaseDebris(state);
    syncFromState();
  });

  // === Sektion 6: Sensors ===
  ui.headYaw.addEventListener('input', () => {
    state.sensors.targetHeadYaw = parseFloat(ui.headYaw.value);
    syncFromState();
  });
  ui.headPitch.addEventListener('input', () => {
    state.sensors.targetHeadPitch = parseFloat(ui.headPitch.value);
    syncFromState();
  });
  ui.mastHeight.addEventListener('input', () => {
    state.sensors.targetMastHeight = parseFloat(ui.mastHeight.value) / 100;
    syncFromState();
  });
  bindClick('tog-lidar', () => {
    state.sensors.lidar = !state.sensors.lidar;
    pushLog(state, state.sensors.lidar ? 'Lidar sweep started' : 'Lidar scan paused', 'info');
    syncFromState();
  });
  bindClick('tog-thermal', () => {
    state.sensors.thermal = !state.sensors.thermal;
    pushLog(state, state.sensors.thermal ? 'Thermal camera active' : 'Thermal camera standby', 'info');
    syncFromState();
  });
  bindClick('tog-light', () => {
    state.sensors.searchLight = !state.sensors.searchLight;
    pushLog(state, `Search light ${state.sensors.searchLight ? 'ON' : 'OFF'}`, 'info');
    syncFromState();
  });
  bindClick('btn-survivor-scan', () => {
    startSurvivorScan(state);
    syncFromState();
  });
  bindClick('btn-mark-target', () => {
    state.sensors.targetMarked = !state.sensors.targetMarked;
    pushLog(
      state,
      state.sensors.targetMarked ? 'Target marker locked on heat signature' : 'Target marker cleared',
      state.sensors.targetMarked ? 'ok' : 'info'
    );
    syncFromState();
  });

  // === Sektion 7: Scout Drone ===
  bindClick('btn-drone-launch', () => {
    robot.getDrone()?.launchDrone(state);
    syncFromState();
  });
  bindClick('btn-drone-recall', () => {
    robot.getDrone()?.recallDrone(state);
    syncFromState();
  });
  bindClick('tog-drone-feed', () => {
    state.drone.cameraFeed = !state.drone.cameraFeed;
    pushLog(state, `Drone camera feed ${state.drone.cameraFeed ? 'connected' : 'closed'}`, 'info');
    syncFromState();
  });
  ui.droneRadius.addEventListener('input', () => {
    state.drone.orbitRadius = parseFloat(ui.droneRadius.value);
    syncFromState();
  });

  // === Sektion 8: Mission Presets ===
  ui.missionButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      applyMissionPreset(state, btn.dataset.mission, robot);
      syncFromState();
    });
  });
  bindClick('btn-auto-stabilize', () => {
    triggerAutoStabilize(state);
    syncFromState();
  });

  syncFromState();
  return { syncFromState };
}
