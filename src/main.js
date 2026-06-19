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

  // Lógica de SCROLL Storytelling (Optimizado con Ticking)
  let isScrolling = false;

  window.addEventListener('scroll', () => {
    if (!isScrolling) {
      window.requestAnimationFrame(() => {
        if (document.body.classList.contains('design-mode')) {
          isScrolling = false;
          return;
        }

        const scrollY = window.scrollY;
        const maxScroll = document.body.scrollHeight - window.innerHeight;
        
        if (maxScroll > 0) {
          const progress = Math.max(0, Math.min(1, scrollY / maxScroll));
          updateScrollAnimation(progress);
          updateSceneScroll(progress);
          
          // Mostrar Botón Flotante si se pasa de la primera sección (10% del scroll)
          const stickyCta = document.getElementById('sticky-cta');
          if (stickyCta) {
            if (progress > 0.1) {
              stickyCta.classList.add('visible');
            } else {
              stickyCta.classList.remove('visible');
            }
          }
        }
        isScrolling = false;
      });
      isScrolling = true;
    }
  });

  // PASO 5: Loop de renderizado
  animate();
}

window.addEventListener('DOMContentLoaded', init);
