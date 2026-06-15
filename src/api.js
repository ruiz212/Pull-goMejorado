// Funciones para comunicarse con el Backend (API)

const API_URL = '/api';

export async function saveReservation(reservationData) {
  try {
    const response = await fetch(`${API_URL}/reservations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(reservationData),
    });

    const result = await response.json();
    return result;
  } catch (error) {
    console.error('Error enviando reserva:', error);
    return { success: false, message: 'Error de red.' };
  }
}

export async function loginAdmin(password) {
  try {
    const response = await fetch(`${API_URL}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    return await response.json();
  } catch (error) {
    console.error('Error en login:', error);
    return { success: false, message: 'Error de red.' };
  }
}

export async function getReservations(token) {
  try {
    const response = await fetch(`${API_URL}/reservations`, {
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    const result = await response.json();
    return result;
  } catch (error) {
    console.error('Error obteniendo reservas:', error);
    return { success: false, data: [] };
  }
}
