export const state = {
  // Mecánica
  estadoGeometria: 0.0, // 0 = tapete, 1 = bolso

  // Estética Exterior
  tipoExterior: 'pattern', // 'pattern' o 'solid'
  estampado: 'camuflaje', // 'camuflaje', 'bonsai', 'racing', 'tokyo'
  colorSolido: '#1a1a1a',

  // Material Correas
  tipoCorrea: 'nylon_estandar' // 'nylon_estandar' o 'cuero_premium'
};

const listeners = [];

export function subscribe(listener) {
  listeners.push(listener);
}

export function updateState(newState) {
  Object.assign(state, newState);
  listeners.forEach(listener => listener(state));
}
