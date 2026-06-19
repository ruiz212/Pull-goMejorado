import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

let scene, camera, renderer, composer, controls, envMap;
let rainParticles, rainGeo;
let energyParticles, energyGeo;
let holoGrid, mouseLight;
let mouseX = 0, mouseY = 0;
let globalProgress = 0;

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
  scene.background = new THREE.Color('#050505');

  camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, 1.2, 3.5);

  const isMobile = window.innerWidth <= 768;

  renderer = new THREE.WebGLRenderer({ 
    canvas, 
    antialias: !isMobile, // Desactivar en móvil para ganar FPS con EffectComposer
    powerPreference: "high-performance",
    alpha: false // Usamos el color de fondo de la escena directamente
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(isMobile ? 1 : Math.min(window.devicePixelRatio, 2)); // Evitar pintar 4x pixeles en móvil
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2; // Ligeramente más oscuro para que resalte el Bloom
  renderer.outputColorSpace = THREE.SRGBColorSpace; // Corrección de color precisa
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap; // Sombras cinematográficas ultra suaves

  // ─── Post-Processing (Cine / Efectos de Luz) ───
  const renderScene = new RenderPass(scene, camera);
  // UnrealBloomPass(resolution, strength, radius, threshold)
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight), 
    0.6, // Fuerza del brillo
    0.8, // Radio del brillo
    0.5  // Threshold (solo brilla lo que sea más brillante que 0.5)
  );
  
  composer = new EffectComposer(renderer);
  composer.addPass(renderScene);
  composer.addPass(bloomPass);

  // ─── HDRI de estudio como fuente PRINCIPAL de iluminación ───
  const studioEnv = generateStudioHDRI(renderer);
  scene.environment = studioEnv;

  // ─── Luces Direccionales (Sombras y Contorno) ───
  const shadowLight = new THREE.DirectionalLight(0xffffff, 0.8); // Luz principal más fuerte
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
  shadowLight.shadow.radius = 6;
  scene.add(shadowLight);

  // Rim Light (Luz trasera de contorno cyan/blanca para que el bolso negro destaque sobre fondo negro)
  const rimLight = new THREE.DirectionalLight(0x00d4ff, 2.5); // Intensidad muy alta para perfilar
  rimLight.position.set(-3, 2, -5);
  scene.add(rimLight);
  
  // Fill Light suave desde la izquierda
  const fillLight = new THREE.DirectionalLight(0xaaaaaa, 0.5);
  fillLight.position.set(-5, 0, 3);
  scene.add(fillLight);

  // ─── Plano invisible que recibe sombras suaves ───
  const groundGeo = new THREE.PlaneGeometry(20, 20);
  const groundMat = new THREE.ShadowMaterial({ opacity: 0.4 });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.01;
  ground.receiveShadow = true;
  scene.add(ground);

  // ─── Lluvia 3D (Sistema de Partículas) ───
  const rainCount = 1500;
  rainGeo = new THREE.BufferGeometry();
  const rainPositions = new Float32Array(rainCount * 3);
  for(let i=0; i<rainCount*3; i+=3) {
    rainPositions[i] = (Math.random() - 0.5) * 10;     // X: -5 a 5
    rainPositions[i+1] = Math.random() * 12;           // Y: 0 a 12 (Cielo)
    rainPositions[i+2] = (Math.random() - 0.5) * 10;   // Z: -5 a 5
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
  const rainMat = new THREE.PointsMaterial({
    color: 0xaaaaaa,
    size: 0.03,
    transparent: true,
    opacity: 0.5
  });
  rainParticles = new THREE.Points(rainGeo, rainMat);
  rainParticles.visible = false; // Oculta por defecto
  scene.add(rainParticles);

  // ─── Túnel de Energía (Simulación de Carga) ───
  const energyCount = 300;
  energyGeo = new THREE.BufferGeometry();
  const energyPos = new Float32Array(energyCount * 3);
  for(let i=0; i<energyCount*3; i+=3) {
    energyPos[i] = (Math.random() - 0.5) * 1.5;   // Base ancha
    energyPos[i+1] = Math.random() * -1.0;        // Empieza abajo
    energyPos[i+2] = (Math.random() - 0.5) * 1.5; 
  }
  energyGeo.setAttribute('position', new THREE.BufferAttribute(energyPos, 3));
  const energyMat = new THREE.PointsMaterial({
    color: 0x00d4ff,
    size: 0.05,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending
  });
  energyParticles = new THREE.Points(energyGeo, energyMat);
  energyParticles.visible = false;
  scene.add(energyParticles);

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

  // ─── Rejilla Holográfica (102cm mode) ───
  holoGrid = new THREE.PolarGridHelper(1.8, 16, 8, 64, 0xd4af37, 0x555555);
  holoGrid.position.y = 0.05;
  holoGrid.material.transparent = true;
  holoGrid.material.opacity = 0;
  scene.add(holoGrid);

  // ─── Luz Interactiva del Mouse ───
  mouseLight = new THREE.PointLight(0xffdf00, 0, 5); // Dorado, arranca apagada
  scene.add(mouseLight);
  
  window.addEventListener('mousemove', (event) => {
    // Normalizar mouse de -1 a 1
    mouseX = (event.clientX / window.innerWidth) * 2 - 1;
    mouseY = -(event.clientY / window.innerHeight) * 2 + 1;
  });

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

  return { scene, camera, renderer, composer, controls };
}

function onResize() {
  if (!camera || !renderer) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (composer) composer.setSize(window.innerWidth, window.innerHeight);
}

// Variables para la cámara dinámica adaptables a móvil
const isMobile = window.innerWidth <= 1000;
// Ajustamos la cámara un poco más alta y centrada en móvil para evitar que se corte el modelo
const baseCameraPos = new THREE.Vector3(0, isMobile ? 1.8 : 1.2, isMobile ? 5.0 : 3.5); 
const zoomCameraPos = new THREE.Vector3(0, 1.5, 1.8);
const baseTarget = new THREE.Vector3(0, isMobile ? 0.2 : 0.5, 0); // Un valor más cercano a 0.5 para que quede visible
const zoomTarget = new THREE.Vector3(0, 1.3, 0);

let currentZoomFactor = 0;

export function updateSceneScroll(progress) {
  globalProgress = progress;

  // 1. Mostrar cuadrícula holográfica solo al principio (modo tapete)
  if (holoGrid) {
    if (progress < 0.15) {
      holoGrid.material.opacity = (0.15 - progress) * 6; // Fade out al cerrar
    } else {
      holoGrid.material.opacity = 0;
    }
  }

  // 2. Zoom dramático al cierre en la sección 3 (progress ~0.5)
  if (progress > 0.45 && progress < 0.65) {
    const localProgress = (progress - 0.45) / 0.2; 
    const ease = Math.sin(localProgress * Math.PI); 
    currentZoomFactor = ease;
  } else {
    currentZoomFactor *= 0.9;
  }
}

function updateHUD() {
  const line = document.getElementById('hud-line-cierre');
  const dot = document.getElementById('hud-dot-cierre');
  const targetHTML = document.getElementById('title-mecanismo');
  
  if (!line || !dot || !targetHTML || !camera) return;

  // Mostrar HUD solo en la sección del mecanismo de cierre
  if (globalProgress > 0.45 && globalProgress < 0.65) {
    // Proyectar punto 3D del bolso (ej: donde están las correas y=1.0)
    const vec3 = new THREE.Vector3(0, 1.0, 0);
    vec3.project(camera);
    
    // Convertir de espacio normalizado (-1 a 1) a pixeles de pantalla
    const x1 = (vec3.x * 0.5 + 0.5) * window.innerWidth;
    const y1 = (-(vec3.y * 0.5) + 0.5) * window.innerHeight;
    
    // Obtener posición del texto HTML
    const rect = targetHTML.getBoundingClientRect();
    const x2 = rect.left - 20;
    const y2 = rect.top + rect.height / 2;

    // Actualizar SVG
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    
    dot.setAttribute('cx', x1);
    dot.setAttribute('cy', y1);

    line.setAttribute('opacity', '1');
    dot.setAttribute('opacity', '1');
  } else {
    line.setAttribute('opacity', '0');
    dot.setAttribute('opacity', '0');
  }
}

function animateEnergyFlow() {
  if (!energyParticles || !energyGeo) return;
  // Activo en "Alta Capacidad" (sección 2)
  if (globalProgress > 0.15 && globalProgress < 0.35) {
    energyParticles.visible = true;
    const pos = energyGeo.attributes.position.array;
    for (let i = 1; i < pos.length; i += 3) {
      pos[i] += 0.05; // Partículas suben por el bolso
      // Efecto "embudo" hacia las correas
      pos[i-1] *= 0.95; 
      pos[i+1] *= 0.95;

      if (pos[i] > 1.2) {
        pos[i] = -0.5; // Reset abajo
        pos[i-1] = (Math.random() - 0.5) * 1.5;
        pos[i+1] = (Math.random() - 0.5) * 1.5;
      }
    }
    energyGeo.attributes.position.needsUpdate = true;
  } else {
    energyParticles.visible = false;
  }
}

import { animateWaterDrops, isWetMode, animateModelLevitation } from './modelLoader.js';

export function animate() {
  requestAnimationFrame(animate);
  if (controls) {
    if (!document.body.classList.contains('design-mode')) {
      camera.position.lerpVectors(baseCameraPos, zoomCameraPos, currentZoomFactor);
      controls.target.lerpVectors(baseTarget, zoomTarget, currentZoomFactor);
    }
    controls.update();
  }
  
  if (mouseLight) {
    mouseLight.position.x += (mouseX * 3 - mouseLight.position.x) * 0.1;
    mouseLight.position.y += ((mouseY * 2 + 1) - mouseLight.position.y) * 0.1;
    mouseLight.intensity = document.body.classList.contains('design-mode') ? 0 : 2.5;
  }

  animateModelLevitation();
  animateWaterDrops();
  animateEnergyFlow();
  updateHUD();

  // Animar la lluvia del cielo
  if (rainParticles && rainGeo) {
    if (isWetMode) {
      rainParticles.visible = true;
      const positions = rainGeo.attributes.position.array;
      for (let i = 1; i < positions.length; i += 3) {
        positions[i] -= 0.1; // Velocidad de caída reducida (más realista)
        if (positions[i] < -1) {
          positions[i] = 10; // Volver arriba
        }
      }
      rainGeo.attributes.position.needsUpdate = true;
    } else {
      rainParticles.visible = false;
    }
  }
  
  if (composer) {
    composer.render();
  } else if (renderer && scene && camera) {
    renderer.render(scene, camera);
  }
}

// NUEVO: Función para acomodar el modelo en dispositivos móviles
export function setMobileDesignModeOffset(isActive) {
  if (window.innerWidth <= 1000 && controls) {
    if (isActive) {
      // Sube visualmente el bolso bajando el objetivo de la cámara
      controls.target.set(0, -0.6, 0); // Empuja el bolso arriba (para dejar 50vh al panel)
    } else {
      // Regresa al offset normal de móvil
      controls.target.set(0, baseTarget.y, 0); 
    }
  }
}

export function getEnvMap() {
  return envMap;
}
