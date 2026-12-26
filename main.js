import { createInitialState, pushLog, updateTelemetry } from './src/state.js';
import { createSceneRig } from './src/scene.js';
import { createEnvironment } from './src/environment.js';
import { createRobot } from './src/robot/robotBuilder.js';
import { createArm } from './src/robot/arm.js';
import { createSensors } from './src/robot/sensors.js';
import { createDrone } from './src/robot/drone.js';
import { updateMissions } from './src/missions.js';
import { createMinimap } from './src/ui/minimap.js';
import { createTelemetryView } from './src/ui/telemetry.js';
import { createControls } from './src/ui/controls.js';

const initialTheme = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
const state = createInitialState(initialTheme);

pushLog(state, 'ARES HELIUM initialized', 'ok');
pushLog(state, 'Lidar sweep started', 'info');

const viewportEl = document.getElementById('viewport-wrap');
const minimapCanvas = document.getElementById('minimap-canvas');
const droneFeedCanvas = document.getElementById('drone-feed-canvas');

const sceneRig = createSceneRig(viewportEl, initialTheme);
sceneRig.attachDroneFeedCanvas(droneFeedCanvas);

const env = createEnvironment(sceneRig.scene, initialTheme);
const robot = createRobot(sceneRig.scene, {
  createArm: (materials, armSlot) => createArm(materials, armSlot),
  createSensors: (materials, sensorSlot, mastSlot, scene) =>
    createSensors(materials, sensorSlot, mastSlot, scene),
  createDrone: (materials, dockSlot, scene) =>
    createDrone(materials, dockSlot, scene, sceneRig.droneCamera),
});

const minimap = createMinimap(minimapCanvas);
const telemetry = createTelemetryView(minimap);

function applyTheme(nextTheme) {
  const clean = nextTheme === 'light' ? 'light' : 'dark';
  state.theme = clean;
  document.documentElement.setAttribute('data-theme', clean);
  sceneRig.applyTheme(clean);
  env.applyTheme(clean);
  minimap.render(state);
}

const controls = createControls(state, { robot, sceneRig, applyTheme });

// Auf System-Farbwechsel reagieren, falls kein explizites ?theme=... gesetzt wurde
const params = new URLSearchParams(location.search);
if (!params.get('theme') && window.matchMedia) {
  const mq = window.matchMedia('(prefers-color-scheme: light)');
  mq.addEventListener?.('change', (ev) => {
    applyTheme(ev.matches ? 'light' : 'dark');
    controls.syncFromState();
  });
}

// Initiale Aktualisierung vor erstem Frame
robot.update(state, 0.016, env);
env.update(state, 0.016);
updateTelemetry(state, 0.016);
telemetry.update(state, performance.now(), true);

// Haupt-Animationsschleife (geklemmtes dt gegen Tab-Wechsel-Sprünge)
let lastTs = performance.now();
let lastSyncTs = lastTs;
let running = true;
let prevDynamicState = false;
let prevLocoMode = state.locomotion.mode;

function stepSimulation(dt) {
  state.simTime += dt;
  updateMissions(state, dt, robot);
  robot.update(state, dt, env);
  env.update(state, dt);
  updateTelemetry(state, dt);
}

function animate(ts) {
  if (!running) return;
  const rawDt = (ts - lastTs) / 1000;
  lastTs = ts;
  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

  stepSimulation(dt);
  sceneRig.render(state.drone.cameraFeed);
  telemetry.update(state, ts);

  // Laufende Choreografien/Missionen sowie deren Ende/Hindernisstopp sofort mit der UI abgleichen
  const dynamicActive = state.arm.demoActive || state.sensors.survivorScanActive || state.autonomous;
  const modeChanged = state.locomotion.mode !== prevLocoMode;
  if (modeChanged || (prevDynamicState && !dynamicActive) || (ts - lastSyncTs > 140 && dynamicActive)) {
    lastSyncTs = ts;
    controls.syncFromState();
  }
  prevDynamicState = dynamicActive;
  prevLocoMode = state.locomotion.mode;

  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);

// Debug- & Prüf-Hook für deterministische lokale Playwright-Prüfungen
window.__ARES_HELIUM__ = {
  state,
  robot,
  env,
  sceneRig,
  applyTheme(theme) {
    applyTheme(theme);
    controls.syncFromState();
    telemetry.update(state, performance.now(), true);
  },
  syncUI() {
    controls.syncFromState();
    telemetry.update(state, performance.now(), true);
  },
  advance(seconds, step = 0.05) {
    let rem = seconds;
    while (rem > 1e-9) {
      const dt = Math.min(step, rem);
      stepSimulation(dt);
      rem -= dt;
    }
    sceneRig.render(state.drone.cameraFeed);
    controls.syncFromState();
    telemetry.update(state, performance.now(), true);
  },
  stop() {
    running = false;
  },
};
