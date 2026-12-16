const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/**
 * Storage layer with two backends behind one small interface:
 *
 * 1. MongoDB (via Mongoose) when MONGO_URI is set - the production path,
 *    for example a free MongoDB Atlas cluster.
 * 2. A local JSON file (server/data/store.json) when MONGO_URI is unset,
 *    so the demo runs anywhere with zero setup. Set DATA_FILE=:memory:
 *    for an ephemeral in-memory store (used by the tests).
 *
 * Interface (all async):
 *   init(), createUser(user), findUserByEmail(email),
 *   createPuzzle(userId, puzzle), listPuzzles(userId),
 *   deletePuzzle(userId, puzzleId)
 */

function newId() {
  return crypto.randomUUID();
}

function createJsonStore(filePath) {
  let data = { users: [], puzzles: [] };

  function load() {
    if (filePath === ':memory:') return;
    try {
      data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
      data = { users: [], puzzles: [] };
    }
  }

  function save() {
    if (filePath === ':memory:') return;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  }

  return {
    kind: filePath === ':memory:' ? 'memory' : 'json-file',
    async init() {
      load();
    },
    async createUser(user) {
      const record = { id: newId(), createdAt: new Date().toISOString(), ...user };
      data.users.push(record);
      save();
      return record;
    },
    async findUserByEmail(email) {
      return data.users.find((u) => u.email === email) || null;
    },
    async createPuzzle(userId, puzzle) {
      const record = { id: newId(), userId, savedAt: new Date().toISOString(), ...puzzle };
      data.puzzles.push(record);
      save();
      return record;
    },
    async listPuzzles(userId) {
      return data.puzzles
        .filter((p) => p.userId === userId)
        .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
    },
    async deletePuzzle(userId, puzzleId) {
      const before = data.puzzles.length;
      data.puzzles = data.puzzles.filter((p) => !(p.id === puzzleId && p.userId === userId));
      save();
      return data.puzzles.length < before;
    }
  };
}

function createMongoStore(uri) {
  const mongoose = require('mongoose');

  const userSchema = new mongoose.Schema({
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, index: true },
    passwordHash: { type: String, required: true }
  }, { timestamps: true });

  const puzzleSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: String,
    theme: String,
    themeLabel: String,
    difficulty: String,
    size: Number,
    grid: [String],
    words: [mongoose.Schema.Types.Mixed],
    createdAt: String
  }, { timestamps: { createdAt: 'savedAt', updatedAt: false } });

  const User = mongoose.models.User || mongoose.model('User', userSchema);
  const Puzzle = mongoose.models.Puzzle || mongoose.model('Puzzle', puzzleSchema);

  const toUser = (doc) => (doc ? {
    id: String(doc._id), name: doc.name, email: doc.email, passwordHash: doc.passwordHash
  } : null);
  const toPuzzle = (doc) => ({
    id: String(doc._id),
    userId: String(doc.userId),
    title: doc.title,
    theme: doc.theme,
    themeLabel: doc.themeLabel,
    difficulty: doc.difficulty,
    size: doc.size,
    grid: doc.grid,
    words: doc.words,
    createdAt: doc.createdAt,
    savedAt: doc.savedAt ? doc.savedAt.toISOString() : null
  });

  return {
    kind: 'mongodb',
    async init() {
      await mongoose.connect(uri);
    },
    async createUser(user) {
      return toUser(await User.create(user));
    },
    async findUserByEmail(email) {
      return toUser(await User.findOne({ email }));
    },
    async createPuzzle(userId, puzzle) {
      return toPuzzle(await Puzzle.create({ ...puzzle, userId }));
    },
    async listPuzzles(userId) {
      const docs = await Puzzle.find({ userId }).sort({ savedAt: -1 });
      return docs.map(toPuzzle);
    },
    async deletePuzzle(userId, puzzleId) {
      if (!mongoose.isValidObjectId(puzzleId)) return false;
      const result = await Puzzle.deleteOne({ _id: puzzleId, userId });
      return result.deletedCount > 0;
    }
  };
}

function createStore(env = process.env) {
  if (env.MONGO_URI) return createMongoStore(env.MONGO_URI);
  const file = env.DATA_FILE || path.join(__dirname, '..', 'data', 'store.json');
  return createJsonStore(file);
}

module.exports = { createStore };
