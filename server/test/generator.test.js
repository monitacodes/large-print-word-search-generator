const test = require('node:test');
const assert = require('node:assert/strict');
const { generatePuzzle, validateCustomWords, DIFFICULTIES } = require('../src/generator');
const { THEMES } = require('../src/themes');

function assertPuzzleIsValid(puzzle) {
  assert.equal(puzzle.grid.length, puzzle.size);
  for (const row of puzzle.grid) {
    assert.equal(row.length, puzzle.size);
    assert.match(row, /^[A-Z]+$/);
  }
  assert.ok(puzzle.words.length > 0);
  for (const placement of puzzle.words) {
    // Every word is placed, and its solution coordinates spell the word
    // in the finished grid, letter by letter.
    for (let i = 0; i < placement.word.length; i += 1) {
      const r = placement.row + placement.dr * i;
      const c = placement.col + placement.dc * i;
      assert.ok(r >= 0 && r < puzzle.size && c >= 0 && c < puzzle.size,
        `${placement.word} runs off the grid`);
      assert.equal(puzzle.grid[r][c], placement.word[i],
        `${placement.word} letter ${i} does not match the grid`);
    }
  }
}

test('every theme and difficulty generates a valid puzzle', () => {
  for (const theme of Object.keys(THEMES)) {
    for (const difficulty of Object.keys(DIFFICULTIES)) {
      const puzzle = generatePuzzle({ theme, difficulty, seed: 42 });
      assertPuzzleIsValid(puzzle);
      assert.equal(puzzle.size, DIFFICULTIES[difficulty].size);
      assert.equal(puzzle.words.length, DIFFICULTIES[difficulty].wordCount);
    }
  }
});

test('easy mode: across and down only, never backwards or diagonal', () => {
  for (let seed = 1; seed <= 25; seed += 1) {
    const puzzle = generatePuzzle({ theme: 'garden', difficulty: 'easy', seed });
    assertPuzzleIsValid(puzzle);
    for (const placement of puzzle.words) {
      assert.ok(
        (placement.dr === 0 && placement.dc === 1) ||
        (placement.dr === 1 && placement.dc === 0),
        `${placement.word} runs ${placement.direction} in easy mode`
      );
    }
  }
});

test('medium mode never runs backwards or up', () => {
  for (let seed = 1; seed <= 15; seed += 1) {
    const puzzle = generatePuzzle({ theme: 'travel', difficulty: 'medium', seed });
    assertPuzzleIsValid(puzzle);
    for (const placement of puzzle.words) {
      assert.ok(placement.dr >= 0, `${placement.word} runs up in medium mode`);
      assert.ok(!(placement.dr === 0 && placement.dc < 0),
        `${placement.word} runs backwards in medium mode`);
    }
  }
});

test('same seed reproduces the same puzzle', () => {
  const a = generatePuzzle({ theme: 'kitchen', difficulty: 'medium', seed: 7 });
  const b = generatePuzzle({ theme: 'kitchen', difficulty: 'medium', seed: 7 });
  assert.deepEqual(a.grid, b.grid);
  assert.deepEqual(a.words, b.words);
});

test('custom words are all hidden and normalized', () => {
  const puzzle = generatePuzzle({
    customWords: ['apple', 'Banana', 'pear', 'GRAPE'],
    difficulty: 'easy',
    seed: 3
  });
  assertPuzzleIsValid(puzzle);
  assert.deepEqual(
    puzzle.words.map((w) => w.word).sort(),
    ['APPLE', 'BANANA', 'GRAPE', 'PEAR']
  );
});

test('custom word validation rejects bad input with friendly errors', () => {
  assert.throws(() => validateCustomWords([], 12), /at least one/);
  assert.throws(() => validateCustomWords(['ab'], 12), /too short/);
  assert.throws(() => validateCustomWords(['extraordinarily'], 12), /longer than/);
  assert.throws(
    () => validateCustomWords(Array.from({ length: 31 }, (_, i) => `word${i}xyz`), 16),
    /30 words or fewer/
  );
  // Duplicates and punctuation are cleaned up, not errors.
  assert.deepEqual(validateCustomWords(['apple', 'APPLE', "o'clock"], 12), ['APPLE', 'OCLOCK']);
});

test('unknown theme or difficulty is rejected', () => {
  assert.throws(() => generatePuzzle({ theme: 'nope' }), /Unknown theme/);
  assert.throws(() => generatePuzzle({ difficulty: 'impossible' }), /Unknown difficulty/);
});
