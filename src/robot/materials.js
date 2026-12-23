import * as THREE from 'three';

// Erzeugt ein klares Typenschild auf einem Canvas (offline, 0 externe Assets)
export function createChassisBadgeTexture(title = 'ARES HELIUM', subtitle = 'RESCUE UNIT · H-01') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1b2029';
  ctx.fillRect(0, 0, 512, 128);

  // Diagonaler Warnstreifen links
  ctx.save();
  ctx.fillStyle = '#f5b942';
  ctx.fillRect(0, 0, 74, 128);
  ctx.fillStyle = '#11151c';
  for (let y = -40; y < 180; y += 34) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(74, y - 34);
    ctx.lineTo(74, y - 16);
    ctx.lineTo(0, y + 18);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = '#f5b942';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 504, 120);

  ctx.fillStyle = '#f8fafc';
  ctx.font = '700 44px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 96, 52);

  ctx.fillStyle = '#f5b942';
  ctx.font = '600 20px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(subtitle, 96, 94);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createRobotMaterials() {
  const armor = new THREE.MeshStandardMaterial({
    color: 0x262d38,
    roughness: 0.42,
    metalness: 0.68,
  });

  const armorLight = new THREE.MeshStandardMaterial({
    color: 0x3b4554,
    roughness: 0.48,
    metalness: 0.52,
  });

  const armorDark = new THREE.MeshStandardMaterial({
    color: 0x151921,
    roughness: 0.56,
    metalness: 0.55,
  });

  const rescueYellow = new THREE.MeshStandardMaterial({
    color: 0xf5b942,
    roughness: 0.36,
    metalness: 0.18,
  });

  const steel = new THREE.MeshStandardMaterial({
    color: 0x8f99a8,
    roughness: 0.28,
    metalness: 0.88,
  });

  const hydraulic = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.18,
    metalness: 0.94,
  });

  const rubber = new THREE.MeshStandardMaterial({
    color: 0x111318,
    roughness: 0.92,
    metalness: 0.08,
  });

  const statusLed = new THREE.MeshStandardMaterial({
    color: 0x22c55e,
    emissive: 0x22c55e,
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });

  const warnLed = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.3,
    roughness: 0.2,
  });

  const opticGlass = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    emissive: 0x0284c7,
    emissiveIntensity: 0.8,
    roughness: 0.1,
    metalness: 0.9,
  });

  const badge = new THREE.MeshStandardMaterial({
    map: createChassisBadgeTexture(),
    roughness: 0.4,
    metalness: 0.35,
  });

  const allSolid = [
    armor,
    armorLight,
    armorDark,
    rescueYellow,
    steel,
    hydraulic,
    rubber,
    opticGlass,
    badge,
  ];

  function setWireframe(enabled) {
    for (const mat of allSolid) {
      mat.wireframe = enabled;
    }
  }

  return {
    armor,
    armorLight,
    armorDark,
    rescueYellow,
    steel,
    hydraulic,
    rubber,
    statusLed,
    warnLed,
    opticGlass,
    badge,
    setWireframe,
  };
}
