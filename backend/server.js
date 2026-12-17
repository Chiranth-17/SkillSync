// server.js
require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const passport = require('passport');
const cookieParser = require('cookie-parser');
const http = require('http');
const mongoose = require('mongoose');
const { Server } = require('socket.io');

// Database and Models
const connectDB = require('./config/db');
const Session = require('./models/Session');
const User = require('./models/User');

// Configuration
const setupPassport = require('./config/passport');

// Routes
const authRoutes = require('./routes/auth');
const oauthRoutes = require('./routes/oauth');
const skillRoutes = require('./routes/skills');
const categoryRoutes = require('./routes/categories');
const userSkillRoutes = require('./routes/userSkills');
const sessionRoutes = require('./routes/sessions');
const mentorRoutes = require('./routes/mentors');
const uploadRoutes = require('./routes/upload');
const videoRoutes = require('./routes/videoRoutes');
const userRoutes = require('./routes/userRoutes');
const mlRoutes = require('./routes/mlRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const bietVerificationRoutes = require('./routes/bietVerificationRoutes');
const app = express();

// Trust reverse proxy (Render, Nginx, etc.) for secure cookies and client IP
app.set('trust proxy', 1);

// ----------------------------------------------
// CONNECT TO DATABASE
// ----------------------------------------------
let initializationComplete = false;
connectDB(process.env.MONGO_URI).then(async () => {
  if (process.env.SEED_DEMO_DATA === 'true') {
    await require('./services/seedData').seedDatabase();
  }
  if (process.env.SMTP_PROBE_ON_START === 'true') {
    // This checks the TCP/STARTTLS connection only. It sends no email and
    // does not claim that SMTP credentials or sender verification are valid.
    const result = await require('./services/emailProviders/nodemailerProvider')
      .verifyConnection({ authenticate: false });
    console.log('SMTP connection probe:', JSON.stringify(result));
  }
  initializationComplete = true;
}).catch((err) => {
  console.error('Database initialization error:', err.message);
  console.error('⚠️ Backend running without database - some features unavailable');
  console.warn('Frontend will work but database features disabled');
});

// ----------------------------------------------
// MIDDLEWARE
// ----------------------------------------------
app.use(express.json());
app.use(cookieParser());

// CORS for frontend - supports dev, explicit FRONTEND_URL, and Render's RENDER_EXTERNAL_URL
const rawCorsOrigins = [
  ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(',').map(o => o.trim()) : []),
  ...(process.env.RENDER_EXTERNAL_URL ? [process.env.RENDER_EXTERNAL_URL.trim()] : []),
  ...(process.env.NODE_ENV !== 'production' ? ['http://localhost:5173', 'http://localhost:5174'] : [])
].filter(Boolean);
const corsOrigins = [...new Set(rawCorsOrigins)];

app.use(
  cors({
    origin: corsOrigins.length > 0 ? corsOrigins : true,
    credentials: true,
  })
);

// Passport OAuth
setupPassport();
app.use(passport.initialize());

// ----------------------------------------------
// HEALTH CHECK
// ----------------------------------------------
app.get('/api/health', (req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;
  const ready = databaseConnected && initializationComplete;
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ok' : 'unavailable',
    service: 'SkillSwap API',
    database: databaseConnected ? 'connected' : 'disconnected'
  });
});

// ----------------------------------------------
// ROUTES
// ----------------------------------------------
app.use('/api/auth', authRoutes);
app.use('/api/oauth', oauthRoutes);
app.use('/api/skills', skillRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/user-skills', userSkillRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/mentors', mentorRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/videos', videoRoutes); // For POST /api/videos/upload
app.use('/api/user/demo-videos', videoRoutes); // For GET/DELETE /api/user/demo-videos
app.use('/api/user', userRoutes); // For /api/user/profile
app.use('/api/ml', mlRoutes); // ML-powered skill recommendations
app.use('/api/ml', analyticsRoutes); // ML analytics and predictions
app.use('/api/biet-verification', bietVerificationRoutes); // BIET USN verification
app.use('/api/roadmaps', require('./routes/roadmapRoutes')); // Dynamic Roadmaps

// ----------------------------------------------
// SOCKET.IO (authenticated real-time chat)
// ----------------------------------------------
const server = http.createServer(app);
const rawSocketOrigins = [
  ...(process.env.SOCKET_IO_CORS_ORIGIN ? process.env.SOCKET_IO_CORS_ORIGIN.split(',').map(o => o.trim()) : []),
  ...corsOrigins
].filter(Boolean);
const socketCorsOrigins = [...new Set(rawSocketOrigins)];

const io = new Server(server, {
  cors: {
    origin: socketCorsOrigins.length > 0 ? socketCorsOrigins : true,
    methods: ['GET', 'POST'],
    credentials: true
  }
});

const authenticateSocket = require('./utils/socketAuth');
const setupChatHandlers = require('./sockets/chatHandler');
io.use(authenticateSocket);

io.on('connection', (socket) => {
  console.log(`Socket.io: User ${socket.userId} connected (${socket.id})`);
  setupChatHandlers(io, socket);
});

// ----------------------------------------------
// FULL-STACK FRONTEND SERVING (Render / Production)
// ----------------------------------------------
const frontendDistPath = path.join(__dirname, '../frontend/dist');
const frontendIndexPath = path.join(frontendDistPath, 'index.html');
const shouldServeFrontend = process.env.SERVE_FRONTEND !== 'false' &&
  (process.env.NODE_ENV === 'production' || process.env.SERVE_FRONTEND === 'true') &&
  fs.existsSync(frontendIndexPath);

if (shouldServeFrontend) {
  app.use('/assets', express.static(path.join(frontendDistPath, 'assets'), {
    maxAge: '1y',
    immutable: true
  }));
  app.use(express.static(frontendDistPath, {
    index: false
  }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) {
      return next();
    }
    return res.sendFile(frontendIndexPath);
  });
} else {
  app.get('/', (req, res) => {
    res.send('SkillSwap API is running...');
  });
}

// ----------------------------------------------
// ERROR HANDLER
// ----------------------------------------------
const errorHandler = require('./middleware/errorHandler');
app.use(errorHandler);

// ----------------------------------------------
// START SERVER
// ----------------------------------------------
const PORT = process.env.PORT || 5000;
const HOST = process.env.NODE_ENV === 'production' ? '0.0.0.0' : undefined;

const onListen = () => {
  const url = process.env.NODE_ENV === 'production'
    ? (process.env.RENDER_EXTERNAL_URL || `https://${process.env.RENDER_EXTERNAL_HOSTNAME || `localhost:${PORT}`}`)
    : `http://localhost:${PORT}`;
  console.log(`Server (with sockets and ${shouldServeFrontend ? 'frontend' : 'API-only'}) running at ${url}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`CORS Origins: ${corsOrigins.join(', ') || 'same-origin/any'}`);
  console.log(`Socket CORS Origins: ${socketCorsOrigins.join(', ') || 'same-origin/any'}`);
};

if (HOST) {
  server.listen(PORT, HOST, onListen);
} else {
  server.listen(PORT, onListen);
}
