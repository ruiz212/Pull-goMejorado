export async function sendPreOrder(state) {
  console.log("Enviando preorden con estado:", state);
  
  // Simulated API Call
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({ success: true, message: 'Preorden guardada en MongoDB (Simulado).' });
    }, 800);
  });
}
