import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export function createModelStage(el: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.style.display = 'block';
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene(),
    camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 85);
  camera.position.set(0, 4, 24);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minZoom = 0.6;
  controls.maxZoom = 4.5;
  controls.minPolarAngle = 0.27;
  controls.maxPolarAngle = 1.54;
  const sun = new THREE.DirectionalLight(0xffe3b7, 2.95);
  sun.position.set(5, 10, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.009;
  sun.shadow.bias = -0.00018;
  const rim = new THREE.DirectionalLight(0xffdfa9, 3.4);
  rim.position.set(-3, 4, -5);
  const fill = new THREE.DirectionalLight(0xc6e5fa, 1.28);
  fill.position.set(-4, 3, 3);
  scene.add(new THREE.HemisphereLight(0xfff8ed, 0xb5ad96, 2), sun, rim, fill);
  const plinth = new THREE.Group();
  const slab = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1.035, 0.105, 112),
    new THREE.MeshStandardMaterial({ color: 0x4e6355, roughness: 0.97 }),
  );
  slab.position.y = -0.054;
  slab.receiveShadow = true;
  const edge = new THREE.Mesh(
    new THREE.CylinderGeometry(1.035, 1.022, 0.014, 112),
    new THREE.MeshStandardMaterial({ color: 0xcfae6b, roughness: 0.45, metalness: 0.28 }),
  );
  edge.position.y = -0.112;
  const inlay = new THREE.Mesh(
    new THREE.RingGeometry(0.936, 0.942, 128),
    new THREE.MeshBasicMaterial({ color: 0xdbbf87, opacity: 0.52, transparent: true }),
  );
  inlay.rotation.x = -Math.PI / 2;
  inlay.position.y = 0.002;
  plinth.add(slab, edge, inlay);
  scene.add(plinth);
  return { camera, renderer, scene, controls, sun, plinth };
}
