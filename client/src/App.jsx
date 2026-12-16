import { useCallback, useEffect, useMemo, useState } from 'react';
// The same generator code the Express API uses, so the static GitHub
// Pages demo can make puzzles in the browser with no backend.
import { generatePuzzle } from '../../shared/generator.mjs';

const API_BASE = import.meta.env.VITE_API_URL || '';

const THEME_OPTIONS = [
  { key: 'garden', label: 'Garden' },
  { key: 'faith', label: 'Faith' },
  { key: 'nostalgia', label: '1950s Nostalgia' },
  { key: 'travel', label: 'Travel' },
  { key: 'kitchen', label: 'Kitchen' },
  { key: 'custom', label: 'My Own Words' }
];

const DIFFICULTY_OPTIONS = [
  { key: 'easy', label: 'Easy', detail: '12 x 12, 10 words, across and down only' },
  { key: 'medium', label: 'Medium', detail: '14 x 14, 14 words, diagonals too' },
  { key: 'hard', label: 'Hard', detail: '16 x 16, 18 words, backwards too' }
];

async function api(path, options = {}, token) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {})
    }
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || 'Something went wrong. Please try again.');
  return body;
}

function cellsForWord(placement) {
  return placement.word.split('').map((_, i) => ({
    row: placement.row + placement.dr * i,
    col: placement.col + placement.dc * i
  }));
}

export default function App() {
  const [theme, setTheme] = useState('garden');
  const [difficulty, setDifficulty] = useState('easy');
  const [customWords, setCustomWords] = useState('apple\nbanana\npear\ngrape\npeach\nmelon');
  const [puzzle, setPuzzle] = useState(null);
  const [found, setFound] = useState(() => new Set());
  const [selected, setSelected] = useState(null); // first clicked cell {row, col}
  const [showSolution, setShowSolution] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [token, setToken] = useState(() => localStorage.getItem('ws-token') || '');
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('ws-user') || 'null'); } catch { return null; }
  });
  const [authMode, setAuthMode] = useState('login');
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' });
  const [savedPuzzles, setSavedPuzzles] = useState([]);
  // 'api' = Express backend reachable (accounts + server saves).
  // 'standalone' = static hosting such as GitHub Pages: puzzles are
  // generated here in the browser and saved on this device.
  const [mode, setMode] = useState(API_BASE ? 'api' : 'checking');

  const generate = useCallback(async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const payload = { difficulty };
      if (theme === 'custom') {
        payload.customWords = customWords.split(/[\n,]+/).map((w) => w.trim()).filter(Boolean);
      } else {
        payload.theme = theme;
      }
      let next;
      if (mode === 'standalone') {
        next = generatePuzzle(payload);
      } else {
        try {
          ({ puzzle: next } = await api('/api/puzzles/generate', {
            method: 'POST',
            body: JSON.stringify(payload)
          }));
          setMode('api');
        } catch (apiError) {
          // No backend (for example the static GitHub Pages demo):
          // make the puzzle right here instead of failing.
          if (API_BASE) throw apiError;
          setMode('standalone');
          next = generatePuzzle(payload);
        }
      }
      setPuzzle(next);
      setFound(new Set());
      setSelected(null);
      setShowSolution(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, [theme, difficulty, customWords, mode]);

  useEffect(() => { generate(); }, []); // first puzzle on load

  const loadSaved = useCallback(async () => {
    if (mode === 'standalone') {
      try {
        setSavedPuzzles(JSON.parse(localStorage.getItem('ws-saved-puzzles') || '[]'));
      } catch {
        setSavedPuzzles([]);
      }
      return;
    }
    if (!token) return;
    try {
      const { puzzles } = await api('/api/puzzles', {}, token);
      setSavedPuzzles(puzzles);
    } catch {
      setSavedPuzzles([]);
    }
  }, [token, mode]);

  useEffect(() => { loadSaved(); }, [loadSaved]);

  const solutionCells = useMemo(() => {
    const cells = new Set();
    if (puzzle) {
      for (const placement of puzzle.words) {
        for (const cell of cellsForWord(placement)) cells.add(`${cell.row},${cell.col}`);
      }
    }
    return cells;
  }, [puzzle]);

  const foundCells = useMemo(() => {
    const cells = new Set();
    if (puzzle) {
      for (const placement of puzzle.words) {
        if (found.has(placement.word)) {
          for (const cell of cellsForWord(placement)) cells.add(`${cell.row},${cell.col}`);
        }
      }
    }
    return cells;
  }, [puzzle, found]);

  function handleCellClick(row, col) {
    if (!puzzle) return;
    setMessage('');
    if (!selected) {
      setSelected({ row, col });
      return;
    }
    if (selected.row === row && selected.col === col) {
      setSelected(null);
      return;
    }
    // Second click: does the line between the two clicks match a hidden word?
    const dr = Math.sign(row - selected.row);
    const dc = Math.sign(col - selected.col);
    const length = Math.max(Math.abs(row - selected.row), Math.abs(col - selected.col)) + 1;
    const straight = selected.row === row || selected.col === col ||
      Math.abs(row - selected.row) === Math.abs(col - selected.col);
    let matched = null;
    if (straight) {
      matched = puzzle.words.find((placement) => {
        if (placement.word.length !== length) return false;
        const endRow = placement.row + placement.dr * (length - 1);
        const endCol = placement.col + placement.dc * (length - 1);
        return (placement.row === selected.row && placement.col === selected.col &&
                endRow === row && endCol === col) ||
               (placement.row === row && placement.col === col &&
                endRow === selected.row && endCol === selected.col);
      });
    }
    setSelected(null);
    if (matched && !found.has(matched.word)) {
      const nextFound = new Set(found);
      nextFound.add(matched.word);
      setFound(nextFound);
      setMessage(nextFound.size === puzzle.words.length
        ? 'You found every word. Well done!'
        : `You found ${matched.word}. ${puzzle.words.length - nextFound.size} to go.`);
    } else if (matched) {
      setMessage(`You already found ${matched.word}.`);
    } else {
      setMessage('That is not one of the hidden words. Try clicking the first and last letter of a word.');
    }
  }

  async function handleAuth(event) {
    event.preventDefault();
    setError('');
    try {
      const path = authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const body = authMode === 'register' ? authForm : { email: authForm.email, password: authForm.password };
      const result = await api(path, { method: 'POST', body: JSON.stringify(body) });
      setToken(result.token);
      setUser(result.user);
      localStorage.setItem('ws-token', result.token);
      localStorage.setItem('ws-user', JSON.stringify(result.user));
      setMessage(`Welcome, ${result.user.name}. You can now save puzzles.`);
    } catch (err) {
      setError(err.message);
    }
  }

  function logOut() {
    setToken('');
    setUser(null);
    setSavedPuzzles([]);
    localStorage.removeItem('ws-token');
    localStorage.removeItem('ws-user');
  }

  async function savePuzzle() {
    if (!puzzle) return;
    setError('');
    if (mode === 'standalone') {
      const saved = { ...puzzle, id: `local-${Date.now()}`, savedAt: new Date().toISOString() };
      const next = [saved, ...savedPuzzles];
      localStorage.setItem('ws-saved-puzzles', JSON.stringify(next));
      setSavedPuzzles(next);
      setMessage('Puzzle saved on this device.');
      return;
    }
    try {
      await api('/api/puzzles', { method: 'POST', body: JSON.stringify({ puzzle }) }, token);
      setMessage('Puzzle saved to your account.');
      loadSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  async function deleteSaved(id) {
    if (mode === 'standalone') {
      const next = savedPuzzles.filter((saved) => saved.id !== id);
      localStorage.setItem('ws-saved-puzzles', JSON.stringify(next));
      setSavedPuzzles(next);
      return;
    }
    try {
      await api(`/api/puzzles/${id}`, { method: 'DELETE' }, token);
      loadSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  function openSaved(saved) {
    setPuzzle(saved);
    setFound(new Set());
    setSelected(null);
    setShowSolution(false);
    setMessage(`Opened "${saved.title}".`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="page">
      <header className="site-header no-print">
        <p className="eyebrow">Large print, easy on the eyes</p>
        <h1>Word Search Generator</h1>
        <p className="subtitle">
          Pick a theme or add your own words. Play on screen, or print the
          puzzle and solution to enjoy on paper.
        </p>
      </header>

      <main className="layout no-print">
        <section className="panel controls" aria-label="Puzzle choices">
          <h2>1. Choose a theme</h2>
          <div className="choice-grid" role="radiogroup" aria-label="Theme">
            {THEME_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                role="radio"
                aria-checked={theme === option.key}
                className={theme === option.key ? 'choice selected' : 'choice'}
                onClick={() => setTheme(option.key)}
              >
                {option.label}
              </button>
            ))}
          </div>

          {theme === 'custom' && (
            <label className="field">
              Your words, one per line
              <textarea
                rows={6}
                value={customWords}
                onChange={(e) => setCustomWords(e.target.value)}
              />
              <span className="hint">3 letters or more. Up to 30 words.</span>
            </label>
          )}

          <h2>2. Choose a level</h2>
          <div className="choice-grid" role="radiogroup" aria-label="Difficulty">
            {DIFFICULTY_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                role="radio"
                aria-checked={difficulty === option.key}
                className={difficulty === option.key ? 'choice selected' : 'choice'}
                onClick={() => setDifficulty(option.key)}
              >
                <span className="choice-title">{option.label}</span>
                <span className="choice-detail">{option.detail}</span>
              </button>
            ))}
          </div>

          <button type="button" className="primary big" onClick={generate} disabled={busy}>
            {busy ? 'Making your puzzle...' : 'Make a New Puzzle'}
          </button>

          {error && <p className="alert error" role="alert">{error}</p>}
          {message && <p className="alert ok" role="status">{message}</p>}

          <hr />

          {mode === 'standalone' ? (
            <div className="account">
              <h2>Your puzzles</h2>
              <p className="hint">Saved puzzles stay on this device, no account needed.</p>
              <div className="button-row">
                <button type="button" className="primary" onClick={savePuzzle} disabled={!puzzle}>
                  Save This Puzzle
                </button>
              </div>
              {savedPuzzles.length === 0 ? (
                <p className="hint">No saved puzzles yet.</p>
              ) : (
                <ul className="saved-list">
                  {savedPuzzles.map((saved) => (
                    <li key={saved.id}>
                      <button type="button" className="saved-title" onClick={() => openSaved(saved)}>
                        {saved.title}
                        <span className="hint"> {saved.difficulty}, {saved.words.length} words</span>
                      </button>
                      <button
                        type="button"
                        className="danger"
                        aria-label={`Delete ${saved.title}`}
                        onClick={() => deleteSaved(saved.id)}
                      >
                        Delete
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : user ? (
            <div className="account">
              <h2>Your puzzles</h2>
              <p>Signed in as <strong>{user.name}</strong></p>
              <div className="button-row">
                <button type="button" className="primary" onClick={savePuzzle} disabled={!puzzle}>
                  Save This Puzzle
                </button>
                <button type="button" onClick={logOut}>Log Out</button>
              </div>
              {savedPuzzles.length === 0 ? (
                <p className="hint">No saved puzzles yet.</p>
              ) : (
                <ul className="saved-list">
                  {savedPuzzles.map((saved) => (
                    <li key={saved.id}>
                      <button type="button" className="saved-title" onClick={() => openSaved(saved)}>
                        {saved.title}
                        <span className="hint"> {saved.difficulty}, {saved.words.length} words</span>
                      </button>
                      <button
                        type="button"
                        className="danger"
                        aria-label={`Delete ${saved.title}`}
                        onClick={() => deleteSaved(saved.id)}
                      >
                        Delete
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <form className="account" onSubmit={handleAuth}>
              <h2>{authMode === 'register' ? 'Create a free account' : 'Log in'}</h2>
              <p className="hint">An account lets you save puzzles and come back to them later.</p>
              {authMode === 'register' && (
                <label className="field">
                  Your name
                  <input
                    autoComplete="name"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                  />
                </label>
              )}
              <label className="field">
                Email
                <input
                  type="email"
                  autoComplete="email"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                />
              </label>
              <label className="field">
                Password
                <input
                  type="password"
                  autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                />
              </label>
              <button type="submit" className="primary big">
                {authMode === 'register' ? 'Create Account' : 'Log In'}
              </button>
              <button
                type="button"
                className="link-button"
                onClick={() => setAuthMode(authMode === 'register' ? 'login' : 'register')}
              >
                {authMode === 'register' ? 'Already have an account? Log in' : 'New here? Create a free account'}
              </button>
            </form>
          )}
        </section>

        <section className="panel puzzle-panel" aria-label="Puzzle">
          {puzzle ? (
            <>
              <div className="puzzle-heading">
                <h2>{puzzle.title}</h2>
                <p className="hint">
                  {puzzle.difficulty[0].toUpperCase() + puzzle.difficulty.slice(1)} level. Found {found.size} of {puzzle.words.length} words.
                  Click the first and last letter of a word to mark it found.
                </p>
              </div>

              <div
                className="grid"
                style={{ '--size': puzzle.size }}
                role="grid"
                aria-label={`${puzzle.title} letter grid`}
              >
                {puzzle.grid.map((row, r) => row.split('').map((letter, c) => {
                  const key = `${r},${c}`;
                  const classes = ['cell'];
                  if (foundCells.has(key)) classes.push('found');
                  if (showSolution && solutionCells.has(key)) classes.push('solution');
                  if (selected && selected.row === r && selected.col === c) classes.push('selected');
                  return (
                    <button
                      key={key}
                      type="button"
                      role="gridcell"
                      aria-label={`Row ${r + 1}, column ${c + 1}, letter ${letter}`}
                      className={classes.join(' ')}
                      onClick={() => handleCellClick(r, c)}
                    >
                      {letter}
                    </button>
                  );
                }))}
              </div>

              <h3>Words to find</h3>
              <ul className="word-list">
                {puzzle.words.map((placement) => (
                  <li key={placement.word} className={found.has(placement.word) ? 'word found' : 'word'}>
                    {placement.word}
                  </li>
                ))}
              </ul>

              <div className="button-row">
                <button type="button" onClick={() => setShowSolution(!showSolution)}>
                  {showSolution ? 'Hide Solution' : 'Show Solution'}
                </button>
                <button type="button" className="primary" onClick={() => window.print()}>
                  Print Puzzle + Solution
                </button>
              </div>
              <p className="hint">Printing gives you two large-print pages: the puzzle, then the solution. You can also save as PDF in the print window.</p>
            </>
          ) : (
            <p className="hint">Making your first puzzle...</p>
          )}
        </section>
      </main>

      <footer className="site-footer no-print">
        <p>Built with React, Node.js, Express, and MongoDB. Large print, high contrast, no squinting.</p>
      </footer>

      {/* Print-only pages: puzzle first, solution second. */}
      {puzzle && (
        <div className="print-area" aria-hidden="true">
          <section className="print-page">
            <h1>{puzzle.title}</h1>
            <p className="print-meta">{puzzle.difficulty[0].toUpperCase() + puzzle.difficulty.slice(1)} level. Find the {puzzle.words.length} hidden words.</p>
            <div className="print-grid" style={{ '--size': puzzle.size }}>
              {puzzle.grid.map((row, r) => row.split('').map((letter, c) => (
                <span key={`${r},${c}`} className="print-cell">{letter}</span>
              )))}
            </div>
            <ul className="print-words">
              {puzzle.words.map((placement) => <li key={placement.word}>{placement.word}</li>)}
            </ul>
          </section>
          <section className="print-page">
            <h1>{puzzle.title} - Solution</h1>
            <p className="print-meta">The hidden words are highlighted.</p>
            <div className="print-grid" style={{ '--size': puzzle.size }}>
              {puzzle.grid.map((row, r) => row.split('').map((letter, c) => (
                <span
                  key={`${r},${c}`}
                  className={solutionCells.has(`${r},${c}`) ? 'print-cell solution' : 'print-cell'}
                >
                  {letter}
                </span>
              )))}
            </div>
            <ul className="print-words">
              {puzzle.words.map((placement) => <li key={placement.word}>{placement.word}</li>)}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
