const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const connectDB = require('./config/db');
const authRoutes = require('./routes/auth');
const sleepRoutes = require('./routes/sleep');
const errorHandler = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 5000;
const FRONTEND_DIR = path.join(__dirname, '../frontend');

// Middleware
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors());
app.use(express.json());

// API Routes & Health check
app.get('/api/health', (req, res) => res.json({ status: 'SleepAI Pro API Running ✅', version: '2.1.0' }));
app.use('/api/auth', authRoutes);
app.use('/api', sleepRoutes);

// Unknown API route fallback
app.use('/api', (req, res) => res.status(404).json({ error: 'API endpoint not found' }));

// Serve Frontend
app.use(express.static(FRONTEND_DIR));
app.get('*', (req, res) => res.sendFile(path.join(FRONTEND_DIR, 'index.html')));

// Error handler
app.use(errorHandler);

function startServer(port = PORT) {
  connectDB();
  return new Promise((resolve, reject) => {
    const server = app.listen(port, () => {
      console.log(`\n🌙 SleepAI Pro running on http://localhost:${port}`);
      console.log(`📊 API ready at http://localhost:${port}/api`);
      resolve(server);
    });
    server.on('error', reject);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
