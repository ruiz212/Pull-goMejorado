import { spawn } from 'child_process';
import path from 'path';

console.log('Iniciando Backend (server.js) y Frontend (Vite)...');

// Iniciar Backend sin shell para evitar el bug del & en Windows
const backend = spawn('node', ['server.js'], { stdio: 'inherit' });

// Iniciar Frontend directamente con node sin shell
const frontend = spawn('node', ['./node_modules/vite/bin/vite.js'], { stdio: 'inherit' });

process.on('SIGINT', () => {
  backend.kill('SIGINT');
  frontend.kill('SIGINT');
  process.exit();
});
