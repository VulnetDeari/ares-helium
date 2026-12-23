import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const THEME_PALETTES = {
  dark: {
    background: 0x0a0e14,
    fog: 0x0a0e14,
    fogDensity: 0.034,
    hemiSky: 0x8ea9cc,
    hemiGround: 0x1b212b,
    hemiIntensity: 0.92,
    keyColor: 0xe6f0ff,
    keyIntensity: 2.35,
    rimColor: 0x38bdf8,
    rimIntensity: 0.85,
    warmColor: 0xf5b942,
    warmIntensity: 0.6,
    exposure: 1.08,
  },
  light: {
    background: 0xdce3ec,
    fog: 0xdce3ec,
    fogDensity: 0.024,
    hemiSky: 0xffffff,
    hemiGround: 0x8b98a8,
    hemiIntensity: 1.35,
    keyColor: 0xfff8eb,
    keyIntensity: 2.65,
    rimColor: 0x64748b,
    rimIntensity: 0.65,
    warmColor: 0xd97706,
    warmIntensity: 0.25,
    exposure: 1.02,
  },
};

export function createSceneRig(viewportEl, initialTheme = 'dark') {
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = THEME_PALETTES[initialTheme]?.exposure ?? 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.className = 'viewport-canvas';
  renderer.domElement.setAttribute('aria-label', 'ARES HELIUM 3D Robotics Simulation');
  viewportEl.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(THEME_PALETTES.dark.background);
  scene.fog = new THREE.FogExp2(THEME_PALETTES.dark.fog, THEME_PALETTES.dark.fogDensity);

  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.08, 85);
  camera.position.set(-3.75, 2.7, 4.5);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0.15, 0.66, 0.35);
  controls.enableDamping = true;
  controls.dampingFactor = 0.07;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.minDistance = 1.6;
  controls.maxDistance = 18.0;
  controls.maxPolarAngle = Math.PI * 0.492;
  controls.update();

  // Beleuchtungs-Setup
  const hemiLight = new THREE.HemisphereLight(0x8ea9cc, 0x1b212b, 0.92);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xe6f0ff, 2.35);
  keyLight.position.set(-5.8, 9.2, 6.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 28;
  const shadowSize = 8.5;
  keyLight.shadow.camera.left = -shadowSize;
  keyLight.shadow.camera.right = shadowSize;
  keyLight.shadow.camera.top = shadowSize;
  keyLight.shadow.camera.bottom = -shadowSize;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.85);
  rimLight.position.set(6.4, 4.4, -5.8);
  scene.add(rimLight);

  const warmAccent = new THREE.PointLight(0xf5b942, 0.6, 11, 1.5);
  warmAccent.position.set(2.4, 2.2, 3.2);
  scene.add(warmAccent);

  // Separater Mini-Renderer-Pass für Drohnen-PiP-Kamera (wird nur bei aktivem Feed gerendert)
  const droneCamera = new THREE.PerspectiveCamera(58, 16 / 10, 0.1, 55);
  let pipCanvas = null;
  let pipCtx = null;

  function attachDroneFeedCanvas(canvasEl) {
    pipCanvas = canvasEl;
    pipCtx = canvasEl ? canvasEl.getContext('2d') : null;
  }

  function applyTheme(theme) {
    const p = THEME_PALETTES[theme] || THEME_PALETTES.dark;
    scene.background.setHex(p.background);
    scene.fog.color.setHex(p.fog);
    scene.fog.density = p.fogDensity;
    hemiLight.color.setHex(p.hemiSky);
    hemiLight.groundColor.setHex(p.hemiGround);
    hemiLight.intensity = p.hemiIntensity;
    keyLight.color.setHex(p.keyColor);
    keyLight.intensity = p.keyIntensity;
    rimLight.color.setHex(p.rimColor);
    rimLight.intensity = p.rimIntensity;
    warmAccent.color.setHex(p.warmColor);
    warmAccent.intensity = p.warmIntensity;
    renderer.toneMappingExposure = p.exposure;
  }

  function resize() {
    const width = Math.max(1, viewportEl.clientWidth);
    const height = Math.max(1, viewportEl.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function renderMainAndOptionalDroneFeed(showDroneFeed) {
    controls.update();
    renderer.render(scene, camera);

    if (showDroneFeed && pipCanvas && pipCtx && pipCanvas.width > 0 && pipCanvas.height > 0) {
      const prevSize = renderer.getSize(_tmpVec2);
      const prevViewport = renderer.getViewport(_tmpVec4);
      const w = Math.min(pipCanvas.width, prevSize.x);
      const h = Math.min(pipCanvas.height, prevSize.y);
      if (w >= 64 && h >= 48) {
        droneCamera.aspect = pipCanvas.width / pipCanvas.height;
        droneCamera.updateProjectionMatrix();
        renderer.setViewport(0, 0, w, h);
        renderer.setScissor(0, 0, w, h);
        renderer.setScissorTest(true);
        renderer.render(scene, droneCamera);
        renderer.setScissorTest(false);
        renderer.setViewport(prevViewport);
        pipCtx.drawImage(
          renderer.domElement,
          0,
          renderer.domElement.height - h * renderer.getPixelRatio(),
          w * renderer.getPixelRatio(),
          h * renderer.getPixelRatio(),
          0,
          0,
          pipCanvas.width,
          pipCanvas.height
        );
        // Hauptbild nach PiP-Pass sauber wiederherstellen
        renderer.render(scene, camera);
      }
    }
  }

  const _tmpVec2 = new THREE.Vector2();
  const _tmpVec4 = new THREE.Vector4();

  function setCameraView(pos, target) {
    camera.position.set(pos[0], pos[1], pos[2]);
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
  }

  function resetCamera() {
    setCameraView([-3.75, 2.7, 4.5], [0.15, 0.66, 0.35]);
  }

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(viewportEl);
  applyTheme(initialTheme);
  resize();

  return {
    renderer,
    scene,
    camera,
    controls,
    droneCamera,
    applyTheme,
    resize,
    attachDroneFeedCanvas,
    render: renderMainAndOptionalDroneFeed,
    setCameraView,
    resetCamera,
    dispose() {
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
    },
  };
}
