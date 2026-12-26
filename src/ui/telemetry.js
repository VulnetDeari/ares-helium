import { LEG_IDS, formatSimTimestamp } from '../state.js';

export function createTelemetryView(minimap) {
  // Vorab gecachte DOM-Knoten (0 querySelector im Animationsloop)
  const els = {
    modeDot: document.getElementById('mode-dot'),
    modeText: document.getElementById('mode-text'),
    powerState: document.getElementById('tel-power-state'),
    power: document.getElementById('tel-power'),
    temp: document.getElementById('tel-temp'),
    pressure: document.getElementById('tel-pressure'),
    cpu: document.getElementById('tel-cpu'),
    signal: document.getElementById('tel-signal'),
    damage: document.getElementById('tel-damage'),
    mode: document.getElementById('tel-mode'),
    lidar: document.getElementById('tel-lidar'),
    thermal: document.getElementById('tel-thermal'),
    light: document.getElementById('tel-light'),
    survivor: document.getElementById('tel-survivor'),
    distance: document.getElementById('tel-distance'),
    density: document.getElementById('tel-density'),
    logList: document.getElementById('mission-log'),
    bottomFeedback: document.getElementById('bottom-feedback-text'),
    bottomDrone: document.getElementById('bottom-drone-badge'),
    bottomArm: document.getElementById('bottom-arm-badge'),
    bottomClock: document.getElementById('bottom-clock'),
    failureBanner: document.getElementById('failure-banner'),
    scanOverlay: document.getElementById('scan-overlay'),
    scanTitle: document.getElementById('scan-title'),
    scanPct: document.getElementById('scan-pct'),
    scanFill: document.getElementById('scan-fill'),
    dronePip: document.getElementById('drone-pip'),
    pipStatus: document.getElementById('pip-status'),
    quickStabilize: document.getElementById('quick-stabilize'),
    autoStabilize: document.getElementById('btn-auto-stabilize'),
  };

  const legRows = {};
  for (const id of LEG_IDS) {
    const li = document.querySelector(`[data-leg-row="${id}"]`);
    if (li) {
      legRows[id] = {
        li,
        txt: li.querySelector('.leg-state-txt'),
      };
    }
  }

  let renderedLogVersion = -1;
  let lastUpdateTime = 0;

  function setStatusClass(el, level) {
    el.classList.remove('is-ok', 'is-warn', 'is-error');
    if (level) el.classList.add(level);
  }

  function renderLog(state) {
    if (state.logVersion === renderedLogVersion) return;
    renderedLogVersion = state.logVersion;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < Math.min(state.log.length, 32); i++) {
      const entry = state.log[i];
      const li = document.createElement('li');
      li.className = `lvl-${entry.level}`;
      const timeSpan = document.createElement('span');
      timeSpan.className = 'log-time';
      timeSpan.textContent = entry.time;
      const msgSpan = document.createElement('span');
      msgSpan.className = 'log-msg';
      msgSpan.textContent = entry.message;
      li.append(timeSpan, msgSpan);
      frag.appendChild(li);
    }
    els.logList.replaceChildren(frag);
  }

  function resolveModeText(state) {
    if (state.powerState !== 'online' || state.mission !== 'standby') {
      return state.missionModeText;
    }
    if (state.autonomous) return 'Autonomous Mode';
    if (state.sensors.survivorScanActive) return 'Survivor Scan';
    if (state.arm.demoActive) return 'Grab Debris Demo';
    if (state.locomotion.mode === 'walk') return 'Walk Cycle';
    if (state.locomotion.mode === 'crawl') return 'Crawl Forward';
    if (state.locomotion.mode === 'rotate') return 'Rotate In Place';
    if (state.locomotion.mode === 'climb') return 'Obstacle Climb';
    if (state.drone.status !== 'DOCKED') return `Drone ${state.drone.status}`;
    return state.missionModeText;
  }

  function update(state, nowMs, force = false) {
    // Auf ~12 Hz drosseln, um DOM-Thrashing zu vermeiden
    if (!force && nowMs - lastUpdateTime < 82) return;
    lastUpdateTime = nowMs;

    const t = state.telemetry;
    const powered = state.powerState === 'online';
    const modeLabel = resolveModeText(state);

    // Top-Bar Modus & Status-Punkt
    els.modeText.textContent = modeLabel;
    els.modeDot.className = 'status-dot';
    if (state.failure.active || state.powerState === 'shutdown') {
      els.modeDot.classList.add('is-error');
    } else if (state.powerState === 'rebooting' || state.sensors.survivorScanActive) {
      els.modeDot.classList.add('is-warn');
    }

    els.powerState.textContent = state.powerState.toUpperCase();
    els.power.textContent = `${t.powerLevel.toFixed(1)}%`;
    setStatusClass(els.power, t.powerLevel < 30 ? 'is-error' : t.powerLevel < 55 ? 'is-warn' : 'is-ok');

    els.temp.textContent = `${t.motorTemp.toFixed(1)} °C`;
    setStatusClass(els.temp, t.motorTemp >= 70 ? 'is-error' : t.motorTemp >= 55 ? 'is-warn' : '');

    els.pressure.textContent = `${Math.round(t.hydraulicPressure)} bar`;
    els.cpu.textContent = `${Math.round(t.cpuLoad)}%`;
    els.signal.textContent = `${Math.round(t.signalStrength)}%`;
    setStatusClass(els.signal, t.signalStrength < 35 ? 'is-error' : t.signalStrength < 70 ? 'is-warn' : '');

    els.damage.textContent = `${Math.round(t.damageLevel)}%`;
    setStatusClass(els.damage, t.damageLevel >= 20 ? 'is-error' : t.damageLevel >= 5 ? 'is-warn' : 'is-ok');

    els.mode.textContent = modeLabel;

    // Sensoren
    const lidarActive = powered && state.sensors.lidar;
    const thermalActive = powered && state.sensors.thermal;
    const lightActive = powered && state.sensors.searchLight;
    els.lidar.textContent = lidarActive ? 'active' : 'inactive';
    setStatusClass(els.lidar, lidarActive ? 'is-ok' : '');
    els.thermal.textContent = thermalActive ? 'active' : 'inactive';
    setStatusClass(els.thermal, thermalActive ? 'is-warn' : '');
    els.light.textContent = lightActive ? 'active' : 'inactive';
    setStatusClass(els.light, lightActive ? 'is-ok' : '');

    els.survivor.textContent = `${t.survivorProbability}%`;
    setStatusClass(els.survivor, t.survivorProbability >= 70 ? 'is-ok' : '');
    els.distance.textContent = `${t.distanceToTarget.toFixed(2)} m`;
    els.density.textContent = `${t.obstacleDensity}%`;

    // 6 Beinstatus
    for (const id of LEG_IDS) {
      const row = legRows[id];
      if (!row) continue;
      const st = state.legs[id].status;
      if (row.li.dataset.status !== st) row.li.dataset.status = st;
      if (row.txt.textContent !== st) row.txt.textContent = st;
    }

    // Warnbanner & Auto-Stabilize hervorheben
    els.failureBanner.hidden = !state.failure.active;
    els.quickStabilize.classList.toggle('is-urgent', state.failure.active);
    els.autoStabilize.classList.toggle('is-urgent', state.failure.active);

    // Survivor-Scan-Fortschrittsbalken
    const showScan = state.sensors.survivorScanActive || state.powerState === 'rebooting';
    els.scanOverlay.hidden = !showScan;
    if (state.sensors.survivorScanActive) {
      const p = Math.round(state.sensors.survivorScanProgress);
      els.scanTitle.textContent = 'SURVIVOR SCAN ACTIVE';
      els.scanPct.textContent = `${p}%`;
      els.scanFill.style.width = `${p}%`;
    } else if (state.powerState === 'rebooting') {
      const p = Math.round(state.rebootProgress);
      els.scanTitle.textContent = 'SYSTEM REBOOTING';
      els.scanPct.textContent = `${p}%`;
      els.scanFill.style.width = `${p}%`;
    }

    // Drone PiP
    els.dronePip.hidden = !state.drone.cameraFeed;
    if (state.drone.cameraFeed) {
      els.pipStatus.textContent = state.drone.status;
    }

    // Bottom-Bar
    els.bottomFeedback.textContent = state.commandFeedback;
    els.bottomDrone.textContent = `DRONE: ${state.drone.status}`;
    els.bottomArm.textContent = `ARM: ${state.arm.demoActive ? state.arm.demoStage.toUpperCase() : 'IDLE'}`;
    els.bottomClock.textContent = `T+${formatSimTimestamp(state.simTime)}`;

    renderLog(state);
    minimap.render(state);
  }

  return { update };
}
