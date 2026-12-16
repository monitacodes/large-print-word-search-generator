const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { generatePuzzle } = require('./generator');
const { THEMES } = require('./themes');

function createApp(store, options = {}) {
  const jwtSecret = options.jwtSecret || process.env.JWT_SECRET || 'dev-only-secret-change-me';
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '256kb' }));

  function signToken(user) {
    return jwt.sign({ sub: user.id, email: user.email, name: user.name }, jwtSecret, { expiresIn: '7d' });
  }

  function requireAuth(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Please log in first.' });
    try {
      const payload = jwt.verify(token, jwtSecret);
      req.user = { id: payload.sub, email: payload.email, name: payload.name };
      return next();
    } catch {
      return res.status(401).json({ error: 'Your login expired. Please log in again.' });
    }
  }

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, service: 'large-print-word-search-generator', store: store.kind });
  });

  app.get('/api/themes', (req, res) => {
    res.json({
      themes: Object.entries(THEMES).map(([key, theme]) => ({
        key,
        label: theme.label,
        wordCount: theme.words.length
      }))
    });
  });

  app.post('/api/puzzles/generate', (req, res) => {
    try {
      const puzzle = generatePuzzle(req.body || {});
      res.json({ puzzle });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/auth/register', async (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    if (!name || !email.includes('@') || password.length < 8) {
      return res.status(400).json({ error: 'Enter your name, a valid email, and a password of at least 8 characters.' });
    }
    const existing = await store.findUserByEmail(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with that email already exists. Try logging in.' });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await store.createUser({ name, email, passwordHash });
    return res.status(201).json({
      token: signToken(user),
      user: { id: user.id, name: user.name, email: user.email }
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const user = await store.findUserByEmail(email);
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }
    return res.json({
      token: signToken(user),
      user: { id: user.id, name: user.name, email: user.email }
    });
  });

  app.get('/api/auth/me', requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  app.post('/api/puzzles', requireAuth, async (req, res) => {
    const puzzle = req.body?.puzzle;
    if (!puzzle || !Array.isArray(puzzle.grid) || !Array.isArray(puzzle.words)) {
      return res.status(400).json({ error: 'Generate a puzzle before saving it.' });
    }
    const saved = await store.createPuzzle(req.user.id, {
      title: String(puzzle.title || 'Word Search').slice(0, 80),
      theme: puzzle.theme || null,
      themeLabel: puzzle.themeLabel || 'Custom Words',
      difficulty: puzzle.difficulty || 'easy',
      size: puzzle.size,
      grid: puzzle.grid,
      words: puzzle.words,
      createdAt: puzzle.createdAt || new Date().toISOString()
    });
    return res.status(201).json({ puzzle: saved });
  });

  app.get('/api/puzzles', requireAuth, async (req, res) => {
    const puzzles = await store.listPuzzles(req.user.id);
    res.json({ puzzles });
  });

  app.delete('/api/puzzles/:id', requireAuth, async (req, res) => {
    const deleted = await store.deletePuzzle(req.user.id, req.params.id);
    if (!deleted) return res.status(404).json({ error: 'That saved puzzle was not found.' });
    return res.json({ ok: true });
  });

  // In production the same server hosts the built React app.
  const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      return res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });

  return app;
}

module.exports = { createApp };
