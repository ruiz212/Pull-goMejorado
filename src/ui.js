import { updateState, state } from './state.js';
import { saveReservation } from './api.js';
import { setMobileDesignModeOffset } from './scene.js';

export function setupUI(initialState) {
  // --- MODO DISEÑO INTERACTIVO ---
  const btnEnter = document.getElementById('btn-enter-design');
  const btnExit = document.getElementById('btn-exit-design');
  
  if (btnEnter) {
    btnEnter.addEventListener('click', () => {
      document.body.classList.add('design-mode');
      setMobileDesignModeOffset(true);
      const geoSlider = document.getElementById('geometria-slider');
      if (geoSlider) {
        updateState({ estadoGeometria: parseFloat(geoSlider.value) });
      }
    });
  }

  const stickyCta = document.getElementById('sticky-cta');
  if (stickyCta) {
    stickyCta.addEventListener('click', () => {
      // Hacer clic en el sticky actúa igual que el botón principal
      if (btnEnter) btnEnter.click();
      stickyCta.classList.remove('visible'); // ocultar al entrar al diseño
    });
  }
  
  if (btnExit) {
    btnExit.addEventListener('click', () => {
      document.body.classList.remove('design-mode');
      setMobileDesignModeOffset(false);
    });
  }

  // --- MODAL DE PRE-ORDEN (RESERVA) ---
  const btnOpenCheckout = document.getElementById('btn-open-checkout');
  const btnCloseModal = document.getElementById('btn-close-modal');
  const checkoutModal = document.getElementById('checkout-modal');
  const reservationForm = document.getElementById('reservation-form');
  const successMsg = document.getElementById('res-success-msg');
  const errorMsg = document.getElementById('res-error-msg');

  if (btnOpenCheckout && checkoutModal) {
    btnOpenCheckout.addEventListener('click', () => {
      checkoutModal.classList.remove('hidden');
      successMsg.classList.add('hidden');
      errorMsg.classList.add('hidden');
      reservationForm.reset();
    });
  }

  if (btnCloseModal && checkoutModal) {
    btnCloseModal.addEventListener('click', () => {
      checkoutModal.classList.add('hidden');
    });
  }

  if (reservationForm) {
    reservationForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      
      const nombre = document.getElementById('res-nombre').value;
      const correo = document.getElementById('res-correo').value;
      const telefono = document.getElementById('res-telefono').value;
      const cantidad = parseInt(document.getElementById('res-cantidad').value, 10);

      // Desactivar botón mientras carga
      const submitBtn = reservationForm.querySelector('button[type="submit"]');
      const originalText = submitBtn.innerText;
      submitBtn.innerText = 'PROCESANDO...';
      submitBtn.disabled = true;

      const result = await saveReservation({
        nombre,
        correo,
        telefono,
        cantidad,
        configuracion: state // Enviamos el estado actual del bolso
      });

      submitBtn.innerText = originalText;
      submitBtn.disabled = false;

      if (result.success) {
        successMsg.classList.remove('hidden');
        errorMsg.classList.add('hidden');
        reservationForm.reset();
        // Opcional: Cerrar el modal después de 3 segundos
        setTimeout(() => {
          checkoutModal.classList.add('hidden');
        }, 3000);
      } else {
        errorMsg.innerText = '❌ ' + (result.message || 'Hubo un error al procesar tu reserva.');
        errorMsg.classList.remove('hidden');
        successMsg.classList.add('hidden');
      }
    });
  }

  // --- CONTROLES DEL CONFIGURADOR ---
  // 1. Slider de Geometría
  const geoSlider = document.getElementById('geometria-slider');
  geoSlider.value = initialState.estadoGeometria;
  geoSlider.addEventListener('input', (e) => {
    updateState({ estadoGeometria: parseFloat(e.target.value) });
  });

  // 2. Tabs (Estampados vs Color Sólido)
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');

  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      // Update UI active state
      tabBtns.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.target).classList.add('active');

      // Update App State
      const isPattern = btn.dataset.target === 'tab-pattern';
      updateState({ tipoExterior: isPattern ? 'pattern' : 'solid' });
    });
  });

  // 3. Estampados (Patrones)
  const patternBtns = document.querySelectorAll('.pattern-btn');
  
  // Set initial active pattern
  patternBtns.forEach(btn => {
    if(btn.dataset.pattern === initialState.estampado) btn.classList.add('active');
  });

  patternBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      patternBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      updateState({ estampado: btn.dataset.pattern, tipoExterior: 'pattern' });
      // Ensure tab state matches
      if (!document.querySelector('.tab-btn[data-target="tab-pattern"]').classList.contains('active')) {
        document.querySelector('.tab-btn[data-target="tab-pattern"]').click();
      }
    });
  });

  // 4. Color Sólido (Custom Picker + Swatches)
  const colorPicker = document.getElementById('custom-color-picker');
  const colorPreview = document.getElementById('color-preview');
  const swatchBtns = document.querySelectorAll('.swatch-btn');

  // Func helper para activar color
  const setColor = (hex) => {
    colorPicker.value = hex;
    colorPreview.style.backgroundColor = hex;
    swatchBtns.forEach(b => {
      if(b.dataset.color.toLowerCase() === hex.toLowerCase()) b.classList.add('active');
      else b.classList.remove('active');
    });
    updateState({ colorSolido: hex, tipoExterior: 'solid' });
  };

  colorPicker.addEventListener('input', (e) => {
    setColor(e.target.value);
    // Ensure tab state matches
    if (!document.querySelector('.tab-btn[data-target="tab-solid"]').classList.contains('active')) {
      document.querySelector('.tab-btn[data-target="tab-solid"]').click();
    }
  });

  swatchBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      setColor(btn.dataset.color);
      if (!document.querySelector('.tab-btn[data-target="tab-solid"]').classList.contains('active')) {
        document.querySelector('.tab-btn[data-target="tab-solid"]').click();
      }
    });
  });

  // 5. Correas
  const correaBtns = [document.getElementById('btn-nylon'), document.getElementById('btn-cuero')];
  correaBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      correaBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      updateState({ tipoCorrea: btn.dataset.correa });
    });
  });
}
