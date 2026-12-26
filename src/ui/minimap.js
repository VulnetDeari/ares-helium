import { ARENA_OBSTACLES } from '../state.js';

const WORLD_SPAN = 12.0; // -6..+6 m Sichtbereich auf Minimap

export function createMinimap(canvas) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { render() {} };

  const w = canvas.width;
  const h = canvas.height;
  const scale = Math.min(w, h) / WORLD_SPAN;
  const cx = w * 0.5;
  const cy = h * 0.5;

  // Welt (+X = links, +Z = oben/vorne auf Top-Down-Karte) -> Canvas
  function toMap(wx, wz) {
    return [cx - wx * scale, cy - wz * scale];
  }

  function render(state) {
    const isLight = state.theme === 'light';
    ctx.clearRect(0, 0, w, h);

    // Hintergrund & Raster
    ctx.fillStyle = isLight ? '#edf2f7' : '#0b111a';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = isLight ? '#cbd5e1' : '#1f2b3d';
    ctx.lineWidth = 1;
    const halfSpanX = Math.ceil(w / (2 * scale));
    const halfSpanZ = Math.ceil(h / (2 * scale));
    for (let m = -halfSpanX; m <= halfSpanX; m += 2) {
      const [gx] = toMap(m, 0);
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.stroke();
    }
    for (let m = -halfSpanZ; m <= halfSpanZ; m += 2) {
      const [, gy] = toMap(0, m);
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
      ctx.stroke();
    }

    // Sicherheits-Testzone (2.2 m Radius)
    ctx.strokeStyle = isLight ? 'rgba(180, 83, 9, 0.35)' : 'rgba(245, 185, 66, 0.25)';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.2 * scale, 0, Math.PI * 2);
    ctx.stroke();

    // Feste Arena-Hindernisse (Canvas +Y zeigt nach unten -> -rotY entspricht Three.js +rotY)
    for (const obs of ARENA_OBSTACLES) {
      const [ox, oy] = toMap(obs.x, obs.z);
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(-obs.rotY);
      const ow = obs.w * scale;
      const od = obs.d * scale;
      if (obs.kind === 'tunnel') {
        ctx.fillStyle = isLight ? '#94a3b8' : '#334155';
        ctx.strokeStyle = isLight ? '#334155' : '#64748b';
      } else if (obs.kind === 'beam') {
        ctx.fillStyle = isLight ? '#64748b' : '#475569';
        ctx.strokeStyle = isLight ? '#334155' : '#94a3b8';
      } else {
        ctx.fillStyle = isLight ? '#9aa6b5' : '#2f3b4d';
        ctx.strokeStyle = isLight ? '#475569' : '#4c5e78';
      }
      ctx.fillRect(-ow * 0.5, -od * 0.5, ow, od);
      ctx.strokeRect(-ow * 0.5, -od * 0.5, ow, od);
      ctx.restore();
    }

    // Wärmeziel-Marker
    const [tx, ty] = toMap(state.sensors.targetPos.x, state.sensors.targetPos.z);
    if (state.sensors.thermal || state.sensors.targetMarked) {
      ctx.fillStyle = 'rgba(255, 90, 42, 0.28)';
      ctx.beginPath();
      ctx.arc(tx, ty, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = state.sensors.targetMarked ? '#06b6d4' : '#ff5a2a';
    ctx.beginPath();
    ctx.arc(tx, ty, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Bewegliches Trümmerstück
    const [dx, dy] = toMap(state.arm.debrisPos.x, state.arm.debrisPos.z);
    ctx.fillStyle = '#f5b942';
    ctx.strokeStyle = '#11151c';
    ctx.lineWidth = 1;
    ctx.fillRect(dx - 3.5, dy - 3.5, 7, 7);
    ctx.strokeRect(dx - 3.5, dy - 3.5, 7, 7);

    // Drohne + Orbitring (wenn gestartet)
    const [rx, ry] = toMap(state.position.x, state.position.z);
    if (state.drone.status !== 'DOCKED') {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = isLight ? 'rgba(29, 78, 216, 0.45)' : 'rgba(56, 189, 248, 0.42)';
      ctx.beginPath();
      ctx.arc(rx, ry, state.drone.orbitRadius * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const [drx, dry] = toMap(state.drone.pos.x, state.drone.pos.z);
    ctx.fillStyle = state.drone.status === 'DOCKED' ? '#64748b' : '#22d3ee';
    ctx.beginPath();
    ctx.moveTo(drx, dry - 5);
    ctx.lineTo(drx + 4.5, dry);
    ctx.lineTo(drx, dry + 5);
    ctx.lineTo(drx - 4.5, dry);
    ctx.closePath();
    ctx.fill();

    // Roboter-Symbol + Blickrichtung
    const headAngle = -(state.heading + (state.body.yaw * Math.PI) / 180);
    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate(headAngle);
    // Lidar-Kegel-Andeutung
    if (state.powerState === 'online' && state.sensors.lidar) {
      ctx.fillStyle = isLight ? 'rgba(29, 78, 216, 0.14)' : 'rgba(56, 189, 248, 0.16)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 26, -Math.PI * 0.5 - 0.55, -Math.PI * 0.5 + 0.55);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = state.failure.active ? '#ef4444' : isLight ? '#b45309' : '#f5b942';
    ctx.strokeStyle = isLight ? '#0f172a' : '#eef3f9';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6.5, 6);
    ctx.lineTo(-6.5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  return { render };
}
