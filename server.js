import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

// Configuración de entorno
dotenv.config();

// Fix para rutas absolutas en módulos ES
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(cors());
app.use(express.json());

// Conexión a MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ Conectado a MongoDB Atlas'))
  .catch((err) => console.error('❌ Error conectando a MongoDB:', err));

// Esquema y Modelo de Reservas
const reservationSchema = new mongoose.Schema({
  nombre: { type: String, required: true },
  correo: { type: String, required: true },
  telefono: { type: String, required: true },
  configuracion: {
    estadoGeometria: Number,
    tipoExterior: String,
    estampado: String,
    colorSolido: String,
    tipoCorrea: String
  },
  cantidad: { type: Number, default: 1, min: 1 },
  fecha: { type: Date, default: Date.now }
});

const Reservation = mongoose.model('Reservation', reservationSchema);

// Rutas API
app.post('/api/reservations', async (req, res) => {
  try {
    const { nombre, correo, telefono, configuracion, cantidad } = req.body;
    
    // Validación: No permitir correos duplicados
    const existingReservation = await Reservation.findOne({ correo });
    if (existingReservation) {
      return res.status(400).json({ success: false, message: 'Ya existe una reserva registrada con este correo.' });
    }

    const newReservation = new Reservation({
      nombre,
      correo,
      telefono,
      configuracion,
      cantidad: cantidad || 1
    });

    await newReservation.save();
    res.status(201).json({ success: true, message: 'Reserva guardada correctamente.', data: newReservation });
  } catch (error) {
    console.error('Error al guardar reserva:', error);
    res.status(500).json({ success: false, message: 'Error interno del servidor.' });
  }
});

// Endpoint de Login para el Admin
app.post('/api/login', (req, res) => {
  const { password } = req.body;
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123'; // fallback

  if (password === adminPassword) {
    // Generamos un token simple (en producción usar JWT)
    res.json({ success: true, token: 'auth_token_pull_and_go_123' });
  } else {
    res.status(401).json({ success: false, message: 'Contraseña incorrecta' });
  }
});

// Middleware de protección simple
const requireAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader === 'Bearer auth_token_pull_and_go_123') {
    next();
  } else {
    res.status(401).json({ success: false, message: 'No autorizado' });
  }
};

app.get('/api/reservations', requireAuth, async (req, res) => {
  try {
    const reservations = await Reservation.find().sort({ fecha: -1 });
    res.status(200).json({ success: true, data: reservations });
  } catch (error) {
    console.error('Error al obtener reservas:', error);
    res.status(500).json({ success: false, message: 'Error interno del servidor.' });
  }
});

// Sirviendo Frontend estático (Vite Build) en Producción
// Cuando se suba a Render, la carpeta dist/ servirá el frontend.
const distPath = path.join(__dirname, 'dist');
app.use(express.static(distPath));

app.use((req, res) => {
  // Las peticiones al API no deben devolver index.html
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ success: false, message: 'API Route not found' });
  }
  res.sendFile(path.join(distPath, 'index.html'));
});

// Arrancar el servidor
app.listen(PORT, () => {
  console.log(`🚀 Servidor Backend corriendo en http://localhost:${PORT}`);
});
