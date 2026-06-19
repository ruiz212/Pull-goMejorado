import { getReservations, loginAdmin } from './api.js';

const loginContainer = document.getElementById('login-container');
const adminDashboard = document.getElementById('admin-dashboard');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const btnLogout = document.getElementById('btn-logout');

function checkAuth() {
  const token = localStorage.getItem('pullngo_admin_token');
  if (token) {
    loginContainer.classList.add('hidden');
    adminDashboard.classList.remove('hidden');
    loadReservations(token);
  } else {
    loginContainer.classList.remove('hidden');
    adminDashboard.classList.add('hidden');
  }
}

loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const password = document.getElementById('admin-password').value;
  const result = await loginAdmin(password);
  
  if (result.success && result.token) {
    localStorage.setItem('pullngo_admin_token', result.token);
    loginError.style.display = 'none';
    checkAuth();
  } else {
    loginError.style.display = 'block';
  }
});

btnLogout.addEventListener('click', () => {
  localStorage.removeItem('pullngo_admin_token');
  checkAuth();
});

async function loadReservations(token) {
  const tbody = document.getElementById('reservations-body');
  
  const result = await getReservations(token);
  
  if (!result.success || !result.data || result.data.length === 0) {
    if (result.message === 'No autorizado') {
      // Token inválido o expirado
      localStorage.removeItem('pullngo_admin_token');
      checkAuth();
      return;
    }
    tbody.innerHTML = `<tr><td colspan="7" class="empty-state">No hay reservas todavía.</td></tr>`;
    return;
  }

  tbody.innerHTML = '';
  
  result.data.forEach(res => {
    const config = res.configuracion || {};
    const date = new Date(res.fecha).toLocaleString('es-MX', { 
      year: 'numeric', month: 'short', day: 'numeric', 
      hour: '2-digit', minute: '2-digit' 
    });
    
    let exterior = config.tipoExterior === 'solid' ? 'Sólido' : 'Estampado Limitado';
    let designColor = config.tipoExterior === 'solid' ? 
      `<span style="display:inline-block;width:15px;height:15px;border-radius:50%;background:${config.colorSolido};vertical-align:middle;margin-right:5px;"></span> ${config.colorSolido}` 
      : config.estampado;
    
    let correa = config.tipoCorrea === 'nylon_estandar' ? 'Nylon Táctico' : 'Cuero Premium';

    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${date}</td>
      <td><strong>${res.nombre}</strong></td>
      <td>
        <a href="mailto:${res.correo}" style="color:var(--text-secondary);">${res.correo}</a><br>
        <span style="font-size:0.85em;color:var(--accent);">${res.telefono}</span>
      </td>
      <td><strong>${res.cantidad || 1}</strong></td>
      <td><span class="badge">${exterior}</span></td>
      <td>${designColor}</td>
      <td>${correa}</td>
    `;
    tbody.appendChild(tr);
  });
}

document.addEventListener('DOMContentLoaded', checkAuth);
