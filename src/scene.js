import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

let scene, camera, renderer, controls, envMap;

/**
 * Genera un HDRI de estudio fotográfico procedural.
 * Iluminación basada 100% en environment map — NO luces directas visibles.
 * Produce reflejos suaves, satinados, realistas en materiales PBR.
 */
function generateStudioHDRI(renderer) {
  const pmremGenerator = new THREE.PMREMGenerator(renderer);

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#0d0d0d');

  // Softboxes de estudio (emisivos grandes = luz difusa suave)
  const softboxGeo = new THREE.PlaneGeometry(4, 3);

  // Key light softbox (grande, arriba-derecha) — cálido
  const key = new THREE.Mesh(softboxGeo, new THREE.MeshBasicMaterial({ color: 0xfff5e0, side: THREE.DoubleSide }));
  key.position.set(3, 5, 2);
  key.lookAt(0, 0, 0);
  envScene.add(key);

  // Fill softbox (izquierda) — frío
  const fill = new THREE.Mesh(softboxGeo, new THREE.MeshBasicMaterial({ color: 0xd8e8ff, side: THREE.DoubleSide }));
  fill.position.set(-4, 3, -1);
  fill.lookAt(0, 0, 0);
  envScene.add(fill);

  // Rim softbox (detrás) — blanco puro, contorno
  const rim = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })
  );
  rim.position.set(0, 3, -5);
  rim.lookAt(0, 0, 0);
  envScene.add(rim);

  // Floor bounce (reflejo del suelo)
  const bounce = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 8),
    new THREE.MeshBasicMaterial({ color: 0x222222, side: THREE.DoubleSide })
  );
  bounce.position.set(0, -1, 0);
  bounce.rotation.x = -Math.PI / 2;
  envScene.add(bounce);

  // Overhead fill (cenital suave)
  const overhead = new THREE.Mesh(
    new THREE.PlaneGeometry(3, 3),
    new THREE.MeshBasicMaterial({ color: 0xf0ece4, side: THREE.DoubleSide })
  );
  overhead.position.set(0, 7, 0);
  overhead.rotation.x = Math.PI / 2;
  envScene.add(overhead);

  const renderTarget = pmremGenerator.fromScene(envScene, 0.04);
  envMap = renderTarget.texture;
  pmremGenerator.dispose();

  return envMap;
}

export function initScene(canvas) {
  scene = new THREE.Scene();
  scene.background = new THREE.Color('#111111');

  camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 1.2, 3.5);

  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  // ─── HDRI de estudio como fuente PRINCIPAL de iluminación ───
  const studioEnv = generateStudioHDRI(renderer);
  scene.environment = studioEnv;

  // ─── Una sola luz direccional SOLO para proyectar sombras ───
  // (No contribuye significativamente al color, solo genera la sombra de contacto)
  const shadowLight = new THREE.DirectionalLight(0xffffff, 0.4);
  shadowLight.position.set(2, 6, 3);
  shadowLight.castShadow = true;
  shadowLight.shadow.mapSize.width = 2048;
  shadowLight.shadow.mapSize.height = 2048;
  shadowLight.shadow.camera.near = 0.5;
  shadowLight.shadow.camera.far = 15;
  shadowLight.shadow.camera.left = -3;
  shadowLight.shadow.camera.right = 3;
  shadowLight.shadow.camera.top = 3;
  shadowLight.shadow.camera.bottom = -3;
  shadowLight.shadow.bias = -0.0001;
  shadowLight.shadow.radius = 6; // Sombras suaves
  scene.add(shadowLight);

  // ─── Plano invisible que recibe sombras suaves ───
  const groundGeo = new THREE.PlaneGeometry(20, 20);
  const groundMat = new THREE.ShadowMaterial({ opacity: 0.4 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  scene.add(ground);

  // ─── Pedestal de exhibición sutil ───
  const pedestalGeo = new THREE.CylinderGeometry(1.4, 1.5, 0.04, 64);
  const pedestalMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1a,
    roughness: 0.2,
    metalness: 0.9,
    envMap: studioEnv
  });
  const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
  pedestal.position.y = 0.02;
  pedestal.receiveShadow = true;
  scene.add(pedestal);

  // ─── OrbitControls con inercia ───
  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.enableZoom = false; // DESACTIVAR ZOOM para no robar el scroll del ratón
  controls.enablePan = false;  // DESACTIVAR PAN
  controls.minDistance = 1.5;
  controls.maxDistance = 6;
  controls.maxPolarAngle = Math.PI / 2 + 0.05;
  controls.target.set(0, 0.5, 0);
  controls.update();

  window.addEventListener('resize', onResize);

  return { scene, camera, renderer, controls };
}

function onResize() {
  if (!camera || !renderer) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

export function animate() {
  requestAnimationFrame(animate);
  if (controls) controls.update();
  if (renderer && scene && camera) renderer.render(scene, camera);
}

export function getEnvMap() {
  return envMap;
}
