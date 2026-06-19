import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getEnvMap } from './scene.js';

const MODEL_PATH = '/models/bolso_final.glb';

let loadedModel = null;
let bodyMeshes = [];
let strapMeshes = [];
let allMeshes = [];
let basePositionY = 0;

const loadingManager = new THREE.LoadingManager();
loadingManager.onProgress = (url, itemsLoaded, itemsTotal) => {
  const percent = Math.round((itemsLoaded / itemsTotal) * 100);
  const textEl = document.getElementById('loading-text');
  if (textEl) {
    textEl.innerText = `${percent}%`;
  }
};

const gltfLoader = new GLTFLoader(loadingManager);
const textureLoader = new THREE.TextureLoader(loadingManager);

// Mapas procedurales
let bumpMap = null;
let normalMap = null;

function createNylonBumpTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const px = (i/4)%size, py = Math.floor((i/4)/size);
    const weave = Math.sin(px*0.8+py*0.8)*8 + Math.sin(px*1.6-py*1.6)*4;
    const val = 128 + weave + (Math.random()-0.5)*12;
    data[i] = data[i+1] = data[i+2] = Math.max(0, Math.min(255, val));
  }
  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function createSeamNormalTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'rgb(128, 128, 255)';
  ctx.fillRect(0, 0, size, size);
  const imgData = ctx.getImageData(0, 0, size, size);
  const data = imgData.data;
  for (let i = 0; i < data.length; i += 4) {
    const px = (i/4)%size, py = Math.floor((i/4)/size);
    const wX = Math.sin(px*Math.PI*2/4)*6, wY = Math.sin(py*Math.PI*2/4)*6;
    const ns = (Math.random()-0.5)*8;
    data[i] = Math.max(0, Math.min(255, 128 + wX + ns));
    data[i+1] = Math.max(0, Math.min(255, 128 + wY + ns));
  }
  ctx.putImageData(imgData, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 12);
  return tex;
}

// NUEVO: Textura procedural para simular gotas de agua (Normal Map de clearcoat)
function createWaterNormalTexture() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  
  // Fondo plano (128, 128, 255) normal map neutral
  ctx.fillStyle = 'rgb(128, 128, 255)';
  ctx.fillRect(0, 0, size, size);
  
  // Dibujar "gotas" o "estrías" de agua mucho más marcadas
  for (let i = 0; i < 300; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 2 + Math.random() * 4;
    const h = 30 + Math.random() * 100; // Estrías largas hacia abajo
    
    // Crear un gradiente lineal horizontal para simular la curvatura 3D de la gota (X normal)
    const grad = ctx.createLinearGradient(x - w, y, x + w, y);
    grad.addColorStop(0, 'rgb(255, 128, 255)'); // Borde iluminado
    grad.addColorStop(1, 'rgb(0, 128, 255)');   // Borde ensombrecido
    
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y + h/2, w, h/2, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

let waterMap = null;
export let isWetMode = false;

const materials = {
  patterns: {},
  solid: null,
  strapNylon: null,
  strapLeather: null
};

function createPatternMaterial(envMap, tex) {
  return new THREE.MeshPhysicalMaterial({
    map: tex, color: 0xffffff, roughness: 0.5, metalness: 0.0, side: THREE.DoubleSide,
    clearcoat: 0.06, clearcoatRoughness: 0.8, bumpMap, bumpScale: 0.15,
    normalMap, normalScale: new THREE.Vector2(0.3, 0.3), envMap, envMapIntensity: 1.4
  });
}

function initMaterials() {
  const envMap = getEnvMap();
  bumpMap = createNylonBumpTexture();
  normalMap = createSeamNormalTexture();
  waterMap = createWaterNormalTexture();

  // Solid Color Material
  const solidNormal = normalMap.clone();
  solidNormal.repeat.set(16, 16);
  materials.solid = new THREE.MeshPhysicalMaterial({
    color: 0x1a1e2e, roughness: 0.55, metalness: 0.0, side: THREE.DoubleSide,
    clearcoat: 0.04, clearcoatRoughness: 0.85, normalMap: solidNormal,
    normalScale: new THREE.Vector2(0.5, 0.5), envMap, envMapIntensity: 1.1,
    clearcoatNormalMap: waterMap, clearcoatNormalScale: new THREE.Vector2(0,0)
  });

  // Strap Materials
  const strapBump = createNylonBumpTexture();
  strapBump.repeat.set(2, 20);
  materials.strapNylon = new THREE.MeshPhysicalMaterial({
    color: 0x1a1a1a, roughness: 1.0, metalness: 0.0, side: THREE.DoubleSide,
    bumpMap: strapBump, bumpScale: 0.3, envMap, envMapIntensity: 0.15
  });
  materials.strapLeather = new THREE.MeshPhysicalMaterial({
    color: 0x3e2723, roughness: 0.6, metalness: 0.0, side: THREE.DoubleSide,
    clearcoat: 0.2, clearcoatRoughness: 0.4, envMap, envMapIntensity: 0.9
  });
}

export function loadModel(scene) {
  const statusEl = document.getElementById('model-status');
  initMaterials();

  console.log('[DEBUG] initMaterials finished, starting loadGLB');
  loadGLB(scene, statusEl);

  // Load all textures asynchronously without blocking the model
  const envMap = getEnvMap();
  const texturesToLoad = [
    { id: 'camuflaje', path: '/textures/camo_albedo.png' },
    { id: 'bonsai', path: '/textures/bonsai_albedo.png' },
    { id: 'racing', path: '/textures/racing_albedo.png' },
    { id: 'tokyo', path: '/textures/tokyo_albedo.png' }
  ];

  texturesToLoad.forEach(item => {
    textureLoader.load(item.path, (tex) => {
      console.log(`[DEBUG] Texture loaded: ${item.id}`);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      
      const mat = createPatternMaterial(envMap, tex);
      // Añadir soporte para lluvia a los estampados
      mat.clearcoatNormalMap = waterMap;
      mat.clearcoatNormalScale = new THREE.Vector2(0,0);
      materials.patterns[item.id] = mat;
      
      // If this texture is currently selected, trigger a state update
      import('./state.js').then(module => {
        const state = module.state;
        if (state.tipoExterior === 'pattern' && state.estampado === item.id) {
          updateModelFromState(state);
        }
      });
    }, undefined, (e) => {
      console.error(`[DEBUG] Failed to load texture: ${item.path}`, e);
    });
  });
}

function loadGLB(scene, statusEl) {
  console.log('[DEBUG] Starting GLB load...');
  const t0 = performance.now();
  gltfLoader.load(MODEL_PATH, (gltf) => {
    console.log(`[DEBUG] GLB loaded in ${performance.now() - t0}ms`);
    loadedModel = gltf.scene;
    loadedModel.traverse((child) => {
      if (!child.isMesh) return;
      child.castShadow = true;
      child.receiveShadow = true;
      allMeshes.push(child);
      const name = child.name.toLowerCase();
      if (name.includes('cuerpo') || name.includes('tela')) {
        bodyMeshes.push(child);
        child.material = materials.patterns['camuflaje'] || materials.solid;
      } else {
        strapMeshes.push(child);
        child.material = materials.strapNylon;
      }
    });

    const box = new THREE.Box3().setFromObject(loadedModel);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const scale = 2.2 / Math.max(size.x, size.y, size.z);
    loadedModel.scale.setScalar(scale);
    basePositionY = -box.min.y * scale + 0.04;
    loadedModel.position.set(-center.x * scale, basePositionY, -center.z * scale);
    scene.add(loadedModel);
    console.log('[DEBUG] GLB added to scene.');
    
    // Disparar un evento global o simplemente quitar el loader
    if (statusEl) {
      statusEl.style.opacity = '0';
      setTimeout(() => statusEl.remove(), 1000);
      console.log('[DEBUG] Removed loader element.');
    }
  }, undefined, (e) => {
    console.error('[DEBUG] Failed to load GLB!', e);
  });
}

export function updateModelFromState(state) {
  if (!loadedModel) return;

  // Transformación manual desde el slider del configurador final
  // Solo aplicamos esto si el usuario está interactuando con él,
  // pero el scroll de la página también afectará a esto.
  allMeshes.forEach(m => {
    if (m.morphTargetInfluences?.length > 0) {
      m.morphTargetInfluences[0] = parseFloat(state.estadoGeometria);
    }
  });

  // Diseño Exterior
  let bodyMat;
  if (state.tipoExterior === 'pattern' && materials.patterns[state.estampado]) {
    bodyMat = materials.patterns[state.estampado];
  } else {
    bodyMat = materials.solid;
    bodyMat.color.set(state.colorSolido);
  }
  bodyMeshes.forEach(m => { m.material = bodyMat; });

  // Correas
  const strapMat = state.tipoCorrea === 'nylon_estandar' ? materials.strapNylon : materials.strapLeather;
  strapMeshes.forEach(m => { m.material = strapMat; });
}

export function updateScrollAnimation(progress) {
  if (!loadedModel) return;

  // Rotación del modelo: 1 vuelta completa a lo largo del scroll
  loadedModel.rotation.y = progress * Math.PI * 2;

  // El bolso comienza como Tapete (0) y se cierra a Bolso (1) progresivamente
  const morphProgress = Math.min(1.0, progress * 2.5);
  
  allMeshes.forEach(m => {
    if (m.morphTargetInfluences?.length > 0) {
      m.morphTargetInfluences[0] = morphProgress;
    }
  });

  // Efecto "Wet Look" en la sección de Protección Total (aprox scroll progress entre 0.4 y 0.6)
  if (progress > 0.3 && progress < 0.65) {
    isWetMode = true;
    
    // Aplicar lluvia al material sólido
    materials.solid.clearcoat = 1.0;
    materials.solid.clearcoatRoughness = 0.1;
    materials.solid.roughness = 0.2;
    materials.solid.clearcoatNormalScale.set(5.0, 5.0);

    // Aplicar lluvia a TODOS los materiales estampados (Camuflaje, etc)
    Object.values(materials.patterns).forEach(mat => {
      mat.clearcoat = 1.0;
      mat.clearcoatRoughness = 0.1;
      mat.roughness = 0.2;
      if(mat.clearcoatNormalScale) mat.clearcoatNormalScale.set(5.0, 5.0);
    });

  } else {
    isWetMode = false;
    
    materials.solid.clearcoat = 0.04;
    materials.solid.clearcoatRoughness = 0.85;
    materials.solid.roughness = 0.55;
    materials.solid.clearcoatNormalScale.set(0, 0);

    Object.values(materials.patterns).forEach(mat => {
      mat.clearcoat = 0.06;
      mat.clearcoatRoughness = 0.8;
      mat.roughness = 0.5;
      if(mat.clearcoatNormalScale) mat.clearcoatNormalScale.set(0, 0);
    });
  }

  // Efecto "Rayos-X" (Esqueleto Táctico) en la sección de Ficha Técnica (aprox 0.65 a 0.85)
  const isXray = (progress > 0.65 && progress < 0.85);
  const emissiveColor = isXray ? 0x00d4ff : 0x000000;
  
  materials.solid.wireframe = isXray;
  materials.solid.emissive.setHex(emissiveColor);

  Object.values(materials.patterns).forEach(mat => {
    mat.wireframe = isXray;
    mat.emissive.setHex(emissiveColor);
  });

  materials.strapNylon.wireframe = isXray;
  materials.strapNylon.emissive.setHex(emissiveColor);
  materials.strapLeather.wireframe = isXray;
  materials.strapLeather.emissive.setHex(emissiveColor);

  // Update slider UI
  const slider = document.getElementById('geometria-slider');
  if (slider) {
    slider.value = morphProgress;
  }
}

// Función para animar el agua (llamada desde scene.js render loop)
export function animateWaterDrops() {
  if (isWetMode && waterMap) {
    waterMap.offset.y += 0.015; // Dirección invertida (para que bajen visualmente) y más rápidas
    waterMap.offset.x -= 0.001; // Ligero viento cruzado
  }
}

// NUEVO: Función de levitación magnética para el héroe
export function animateModelLevitation() {
  if (loadedModel && !document.body.classList.contains('design-mode')) {
    const time = performance.now() * 0.0015;
    // Levitación suave en el eje Y
    loadedModel.position.y = basePositionY + Math.sin(time) * 0.06;
  }
}
