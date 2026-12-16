import { THEMES } from './themes.mjs';

// Difficulty controls grid size, how many words are hidden, and which
// directions words may run in. Easy matches classic large-print books:
// across and down only, never backwards, never diagonal.
export const DIFFICULTIES = {
  easy: {
    label: 'Easy',
    size: 12,
    wordCount: 10,
    directions: [
      { name: 'across', dr: 0, dc: 1 },
      { name: 'down', dr: 1, dc: 0 }
    ]
  },
  medium: {
    label: 'Medium',
    size: 14,
    wordCount: 14,
    directions: [
      { name: 'across', dr: 0, dc: 1 },
      { name: 'down', dr: 1, dc: 0 },
      { name: 'diagonal-down', dr: 1, dc: 1 },
      { name: 'diagonal-down-left', dr: 1, dc: -1 }
    ]
  },
  hard: {
    label: 'Hard',
    size: 16,
    wordCount: 18,
    directions: [
      { name: 'across', dr: 0, dc: 1 },
      { name: 'down', dr: 1, dc: 0 },
      { name: 'diagonal-down', dr: 1, dc: 1 },
      { name: 'diagonal-down-left', dr: 1, dc: -1 },
      { name: 'backwards', dr: 0, dc: -1 },
      { name: 'up', dr: -1, dc: 0 },
      { name: 'diagonal-up', dr: -1, dc: 1 },
      { name: 'diagonal-up-left', dr: -1, dc: -1 }
    ]
  }
};

// Filler letters weighted toward common English letters so the grid
// does not look like random noise.
const FILLER = 'EEEEEEEEAAAAAAAIIIIIIOOOOOONNNNNRRRRRTTTTLLLLSSSSUUUUDDDDGGGBBCCMMPPFFHHVVWWYYKJXQZ';

// Small deterministic RNG so tests (and shared puzzles) can reproduce a grid.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, rand) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Validate and normalize a user-supplied word list.
 * Returns { words } or throws an Error with a friendly message.
 */
export function validateCustomWords(input, size) {
  if (!Array.isArray(input) || input.length === 0) {
    throw new Error('Add at least one custom word.');
  }
  if (input.length > 30) {
    throw new Error('Please use 30 words or fewer.');
  }
  const seen = new Set();
  const words = [];
  for (const raw of input) {
    const word = String(raw).toUpperCase().replace(/[^A-Z]/g, '');
    if (word.length < 3) {
      throw new Error(`"${raw}" is too short. Words need at least 3 letters.`);
    }
    if (word.length > size) {
      throw new Error(`"${word}" is longer than the ${size} x ${size} grid. Pick a harder level or a shorter word.`);
    }
    if (!seen.has(word)) {
      seen.add(word);
      words.push(word);
    }
  }
  return words;
}

function canPlace(grid, word, row, col, dir) {
  const size = grid.length;
  for (let i = 0; i < word.length; i += 1) {
    const r = row + dir.dr * i;
    const c = col + dir.dc * i;
    if (r < 0 || r >= size || c < 0 || c >= size) return false;
    if (grid[r][c] !== '' && grid[r][c] !== word[i]) return false;
  }
  return true;
}

function placeWord(grid, word, row, col, dir) {
  for (let i = 0; i < word.length; i += 1) {
    grid[row + dir.dr * i][col + dir.dc * i] = word[i];
  }
}

/**
 * Generate a word search puzzle.
 *
 * @param {object} options
 * @param {string} [options.theme] key from THEMES (ignored when customWords given)
 * @param {string[]} [options.customWords] user words; all of them are hidden
 * @param {string} [options.difficulty] easy | medium | hard
 * @param {string} [options.title] display title
 * @param {number} [options.seed] optional seed for a reproducible puzzle
 */
export function generatePuzzle(options = {}) {
  const difficultyKey = options.difficulty || 'easy';
  const difficulty = DIFFICULTIES[difficultyKey];
  if (!difficulty) {
    throw new Error(`Unknown difficulty "${difficultyKey}". Use easy, medium, or hard.`);
  }
  const { size } = difficulty;
  const rand = options.seed != null ? mulberry32(Number(options.seed)) : Math.random;

  let themeKey = null;
  let chosen;
  if (options.customWords && options.customWords.length > 0) {
    chosen = validateCustomWords(options.customWords, size);
  } else {
    themeKey = options.theme || 'garden';
    const theme = THEMES[themeKey];
    if (!theme) {
      throw new Error(`Unknown theme "${themeKey}".`);
    }
    const usable = theme.words.filter((w) => w.length <= size);
    chosen = shuffle(usable, rand).slice(0, difficulty.wordCount);
  }

  // Longest words first: they are the hardest to fit.
  const ordered = [...chosen].sort((a, b) => b.length - a.length);

  for (let attempt = 0; attempt < 200; attempt += 1) {
    const grid = Array.from({ length: size }, () => Array(size).fill(''));
    const placements = [];
    let allPlaced = true;

    for (const word of ordered) {
      let placed = false;
      for (let tries = 0; tries < 300 && !placed; tries += 1) {
        const dir = difficulty.directions[Math.floor(rand() * difficulty.directions.length)];
        const row = Math.floor(rand() * size);
        const col = Math.floor(rand() * size);
        if (canPlace(grid, word, row, col, dir)) {
          placeWord(grid, word, row, col, dir);
          placements.push({ word, row, col, direction: dir.name, dr: dir.dr, dc: dir.dc });
          placed = true;
        }
      }
      if (!placed) {
        allPlaced = false;
        break;
      }
    }
    if (!allPlaced) continue;

    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        if (grid[r][c] === '') {
          grid[r][c] = FILLER[Math.floor(rand() * FILLER.length)];
        }
      }
    }

    const themeLabel = themeKey ? THEMES[themeKey].label : 'Custom Words';
    return {
      title: options.title && String(options.title).trim()
        ? String(options.title).trim().slice(0, 80)
        : `${themeLabel} Word Search`,
      theme: themeKey,
      themeLabel,
      difficulty: difficultyKey,
      size,
      grid: grid.map((row) => row.join('')),
      // Present the word list alphabetically, like a printed puzzle.
      words: placements.sort((a, b) => a.word.localeCompare(b.word)),
      createdAt: new Date().toISOString()
    };
  }

  throw new Error('Could not fit those words in the grid. Try fewer or shorter words.');
}

