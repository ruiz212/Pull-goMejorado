import './style.css';
import { initScene, animate, updateSceneScroll } from './scene.js';
import { loadModel, updateModelFromState, updateScrollAnimation } from './modelLoader.js';
import { setupUI } from './ui.js';
import { subscribe, state } from './state.js';

function init() {
  const canvas = document.getElementById('webgl-canvas');

  // PASO 1: Inicializar Escena
  const { scene } = initScene(canvas);

  // PASO 2: Cargar Modelo .glb
  loadModel(scene);

  // PASO 3: Inicializar UI y Efectos
  setupUI(state);

  // PASO 4: Suscribir el modelo a cambios de estado
  subscribe((newState) => {
    updateModelFromState(newState);
  });

  // Estado inicial
  updateModelFromState(state);

  // Lógica de SCROLL Storytelling
  window.addEventListener('scroll', () => {
    if (document.body.classList.contains('design-mode')) return;

    const scrollY = window.scrollY;
    // maxScroll = total height minus viewport height
    const maxScroll = document.body.scrollHeight - window.innerHeight;
    
    // Safety check to avoid division by zero
    if (maxScroll <= 0) return;
    
    const progress = Math.max(0, Math.min(1, scrollY / maxScroll));
    updateScrollAnimation(progress);
    updateSceneScroll(progress); // NUEVA LLAMADA PARA CÁMARA Y HOLOGRAMA
  });

  // PASO 5: Loop de renderizado
  animate();
}

window.addEventListener('DOMContentLoaded', init);
