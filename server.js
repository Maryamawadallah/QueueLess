// QueueLess – Smart Queue Management System
// Express server: serves the Bootstrap frontend and the JSON API.
// Database + authentication: Supabase (PostgreSQL + Supabase Auth).
require('dotenv').config();
const path = require('path');
const express = require('express');
const apiRoutes = require('./routes/api');
const store = require('./services/store');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/api', apiRoutes);

// Friendly page routes
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public/pages/auth/login.html')));
app.get('/register', (req, res) => res.sendFile(path.join(__dirname, 'public/pages/auth/register.html')));
app.get('/dashboard', (req, res) => res.sendFile(path.join(__dirname, 'public/dashboard.html')));

// Central error handler: controllers throw errors with a .status.
app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) app.listen(PORT, '0.0.0.0', () => {
  console.log(`QueueLess running at http://localhost:${PORT}  (mode: ${store.mode})`);
  // Print LAN addresses so the site can be opened from a phone on the same Wi-Fi.
  const os = require('os');
  for (const ifaces of Object.values(os.networkInterfaces())) {
    for (const iface of ifaces || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        console.log(`On your phone (same Wi-Fi): http://${iface.address}:${PORT}`);
      }
    }
  }
  if (store.mode === 'demo') {
    console.log('Demo mode: add Supabase keys to .env to use the real database.');
  }
});

module.exports = app;
