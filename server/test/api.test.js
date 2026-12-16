const test = require('node:test');
const assert = require('node:assert/strict');
const { createStore } = require('../src/store');
const { createApp } = require('../src/app');

async function startTestServer(t) {
  const store = createStore({ DATA_FILE: ':memory:' });
  await store.init();
  const app = createApp(store, { jwtSecret: 'test-secret' });
  const server = app.listen(0);
  t.after(() => server.close());
  return `http://127.0.0.1:${server.address().port}`;
}

async function jsonFetch(base, path, options = {}) {
  const res = await fetch(base + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  return { status: res.status, body: await res.json() };
}

test('health, themes, and generate endpoints work', async (t) => {
  const base = await startTestServer(t);

  const health = await jsonFetch(base, '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);

  const themes = await jsonFetch(base, '/api/themes');
  assert.equal(themes.body.themes.length, 5);

  const generated = await jsonFetch(base, '/api/puzzles/generate', {
    method: 'POST',
    body: JSON.stringify({ theme: 'garden', difficulty: 'easy', seed: 11 })
  });
  assert.equal(generated.status, 200);
  assert.equal(generated.body.puzzle.words.length, 10);

  const bad = await jsonFetch(base, '/api/puzzles/generate', {
    method: 'POST',
    body: JSON.stringify({ customWords: ['ab'], difficulty: 'easy' })
  });
  assert.equal(bad.status, 400);
});

test('register, login, save, list, and delete a puzzle', async (t) => {
  const base = await startTestServer(t);

  const registered = await jsonFetch(base, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Test User', email: 'test@example.com', password: 'password123' })
  });
  assert.equal(registered.status, 201);
  const token = registered.body.token;
  assert.ok(token);

  const duplicate = await jsonFetch(base, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ name: 'Test User', email: 'test@example.com', password: 'password123' })
  });
  assert.equal(duplicate.status, 409);

  const wrongLogin = await jsonFetch(base, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'test@example.com', password: 'wrong-password' })
  });
  assert.equal(wrongLogin.status, 401);

  const login = await jsonFetch(base, '/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'test@example.com', password: 'password123' })
  });
  assert.equal(login.status, 200);

  const generated = await jsonFetch(base, '/api/puzzles/generate', {
    method: 'POST',
    body: JSON.stringify({ theme: 'faith', difficulty: 'easy', seed: 5 })
  });

  const unauthenticated = await jsonFetch(base, '/api/puzzles', {
    method: 'POST',
    body: JSON.stringify({ puzzle: generated.body.puzzle })
  });
  assert.equal(unauthenticated.status, 401);

  const auth = { Authorization: `Bearer ${token}` };
  const saved = await jsonFetch(base, '/api/puzzles', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ puzzle: generated.body.puzzle })
  });
  assert.equal(saved.status, 201);

  const listed = await jsonFetch(base, '/api/puzzles', { headers: auth });
  assert.equal(listed.body.puzzles.length, 1);
  assert.equal(listed.body.puzzles[0].id, saved.body.puzzle.id);

  const deleted = await jsonFetch(base, `/api/puzzles/${saved.body.puzzle.id}`, {
    method: 'DELETE',
    headers: auth
  });
  assert.equal(deleted.status, 200);

  const empty = await jsonFetch(base, '/api/puzzles', { headers: auth });
  assert.equal(empty.body.puzzles.length, 0);
});
