const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const multer = require('multer');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const fs = require('fs');
const cloudinary = require('cloudinary').v2;

const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'semillas_de_oro_super_secret'; // En producción debería estar en .env
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb+srv://SamuelDani:2003@cluster0.o0c70at.mongodb.net/semillas_de_oro?retryWrites=true&w=majority&appName=Cluster0';

app.use(cors());
app.use(express.json());
// Servir archivos estáticos de la carpeta uploads
app.use('/img/uploads', express.static(path.join(__dirname, 'img/uploads')));

// Configuración de Mongoose (MongoDB)
mongoose.connect(MONGODB_URI)
  .then(() => console.log('Conectado a MongoDB Atlas'))
  .catch(err => console.error('Error al conectar a MongoDB:', err));

// Esquemas y Modelos
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true }
});
const User = mongoose.model('User', userSchema);

const imageSchema = new mongoose.Schema({
  titulo: { type: String, required: true },
  ruta_imagen: { type: String, required: true },
  fecha: { type: Date, default: Date.now }
});
const Image = mongoose.model('Image', imageSchema);

const predicacionSchema = new mongoose.Schema({
  titulo: { type: String, required: true },
  descripcion: { type: String, required: true },
  horario: { type: String, required: true },
  ruta_imagen: { type: String }, // Opcional
  enlace_video: { type: String }, // Opcional
  fecha: { type: Date, default: Date.now }
});
const Predicacion = mongoose.model('Predicacion', predicacionSchema);

// Inicializar usuario admin por defecto si no existe
const initAdmin = async () => {
  try {
    const adminExists = await User.findOne({ username: 'admin' });
    if (!adminExists) {
      const hashedPassword = await bcrypt.hash('admin123', 10);
      await User.create({ username: 'admin', password: hashedPassword });
      console.log('Usuario administrador creado (admin / admin123)');
    }
  } catch (error) {
    console.error('Error inicializando admin:', error);
  }
};
initAdmin();

// Middleware de Autenticación
const authenticate = (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'Acceso denegado. No hay token.' });
  try {
    const verified = jwt.verify(token, JWT_SECRET);
    req.user = verified;
    next();
  } catch (error) {
    res.status(400).json({ error: 'Token inválido.' });
  }
};

// Configuración de Multer para subida de imágenes (usamos memoria y subimos a Cloudinary si está configurado)
const storage = multer.memoryStorage();
const upload = multer({ 
  storage,
  fileFilter: (req, file, cb) => {
    const allowed = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowed.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Formato de imagen no permitido'));
    }
  }
});

// Rutas API

// Login
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const user = await User.findOne({ username });
    if (!user) return res.status(400).json({ error: 'Usuario o contraseña incorrectos' });
    
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) return res.status(400).json({ error: 'Usuario o contraseña incorrectos' });
    
    const token = jwt.sign({ id: user._id, username: user.username }, JWT_SECRET, { expiresIn: '24h' });
    res.json({ token, message: 'Login exitoso' });
  } catch (error) {
    res.status(500).json({ error: 'Error en el servidor' });
  }
});

// Subir Imagen (Protegido)
app.post('/api/upload', authenticate, upload.single('imagen'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No se subió ninguna imagen' });
  
  try {
    const titulo = req.body.titulo;
    let ruta_imagen = '';

    if (process.env.CLOUDINARY_URL) {
      // Subir a Cloudinary desde buffer
      const dataUri = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
      const result = await cloudinary.uploader.upload(dataUri, { folder: 'semillas_de_oro' });
      ruta_imagen = result.secure_url;
    } else {
      // Guardar en disco local (fallback)
      const uploadDir = path.join(__dirname, 'img', 'uploads');
      if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
      const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
      const ext = path.extname(req.file.originalname).toLowerCase();
      const filename = uniqueSuffix + ext;
      const filepath = path.join(uploadDir, filename);
      fs.writeFileSync(filepath, req.file.buffer);
      ruta_imagen = 'img/uploads/' + filename;
    }

    const newImage = new Image({ titulo, ruta_imagen });
    await newImage.save();

    res.json({ message: 'Imagen subida y guardada en MongoDB correctamente', image: newImage });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al guardar en la base de datos' });
  }
});

// Obtener Imágenes
app.get('/api/images', async (req, res) => {
  try {
    const images = await Image.find().sort({ fecha: -1 });
    res.json(images);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener imágenes' });
  }
});

// Eliminar Imagen
app.delete('/api/images/:id', authenticate, async (req, res) => {
  try {
    const image = await Image.findById(req.params.id);
    if (!image) return res.status(404).json({ error: 'Imagen no encontrada' });
    
    // Si la ruta es una URL remota (Cloudinary u otra) no intentamos borrar del disco
    if (!image.ruta_imagen || !image.ruta_imagen.startsWith('http')) {
      const filePath = path.join(__dirname, image.ruta_imagen);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    
    await Image.findByIdAndDelete(req.params.id);
    res.json({ message: 'Imagen eliminada correctamente' });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar la imagen' });
  }
});

// Obtener Predicaciones
app.get('/api/predicaciones', async (req, res) => {
  try {
    const predicaciones = await Predicacion.find().sort({ fecha: -1 });
    res.json(predicaciones);
  } catch (error) {
    res.status(500).json({ error: 'Error al obtener predicaciones' });
  }
});

// Subir Predicacion
app.post('/api/predicaciones', authenticate, upload.single('imagen'), async (req, res) => {
  try {
    const { titulo, descripcion, horario, enlace_video } = req.body;
    let ruta_imagen = '';
    if (req.file) {
      if (process.env.CLOUDINARY_URL) {
        const dataUri = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
        const result = await cloudinary.uploader.upload(dataUri, { folder: 'semillas_de_oro' });
        ruta_imagen = result.secure_url;
      } else {
        const uploadDir = path.join(__dirname, 'img', 'uploads');
        if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(req.file.originalname).toLowerCase();
        const filename = uniqueSuffix + ext;
        const filepath = path.join(uploadDir, filename);
        fs.writeFileSync(filepath, req.file.buffer);
        ruta_imagen = 'img/uploads/' + filename;
      }
    }
    
    const newPredicacion = new Predicacion({ titulo, descripcion, horario, enlace_video, ruta_imagen });
    await newPredicacion.save();
    
    res.json({ message: 'Predicación guardada correctamente', predicacion: newPredicacion });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Error al guardar la predicación' });
  }
});

// Eliminar Predicacion
app.delete('/api/predicaciones/:id', authenticate, async (req, res) => {
  try {
    const pred = await Predicacion.findById(req.params.id);
    if (!pred) return res.status(404).json({ error: 'Predicación no encontrada' });
    
    if (pred.ruta_imagen && !pred.ruta_imagen.startsWith('http')) {
      const filePath = path.join(__dirname, pred.ruta_imagen);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    
    await Predicacion.findByIdAndDelete(req.params.id);
    res.json({ message: 'Predicación eliminada correctamente' });
  } catch (error) {
    res.status(500).json({ error: 'Error al eliminar la predicación' });
  }
});

// Cuando se ejecuta directamente con `node server.js` iniciamos el servidor.
// Si el archivo se requiere desde una plataforma serverless (por ejemplo Vercel),
// no arrancamos el listener aquí: exportamos `app` y la plataforma se encarga.
if (require.main === module) {
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor API Node.js corriendo en http://localhost:${PORT}`);
  });

  server.on('error', (e) => {
    console.error('Error al iniciar el servidor:', e);
  });
}

module.exports = app;
