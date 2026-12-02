import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, legalMoves, applyAction, wallError, WALLS_PER_PLAYER } from './rules.js';

const sortCells = (cells) =>
  [...cells].sort((a, b) => a.r - b.r || a.c - b.c).map(({ r, c }) => `${r},${c}`);

test('starting positions and first moves', () => {
  const game = createGame();
  assert.deepEqual(game.pawns, { red: { r: 6, c: 3 }, blue: { r: 0, c: 3 } });
  assert.deepEqual(sortCells(legalMoves(game, 'red')), ['5,3', '6,2', '6,4']);
});

test('turns alternate and out-of-turn actions are rejected', () => {
  const game = createGame();
  assert.equal(applyAction(game, 'blue', { type: 'move', r: 1, c: 3 }).error, 'Not your turn');
  const { game: next } = applyAction(game, 'red', { type: 'move', r: 5, c: 3 });
  assert.equal(next.turn, 'blue');
  assert.deepEqual(game.pawns.red, { r: 6, c: 3 }, 'input state is not mutated');
});

test('walls block movement', () => {
  let { game } = applyAction(createGame(), 'red', { type: 'wall', r: 5, c: 2, o: 'h' });
  assert.equal(game.wallsLeft.red, WALLS_PER_PLAYER - 1);
  assert.equal(game.turn, 'blue');
  // Red at (6,3) can no longer step up to (5,3).
  assert.deepEqual(sortCells(legalMoves(game, 'red')), ['6,2', '6,4']);
});

test('jumping over the opponent, or sidestepping when a wall is behind them', () => {
  const game = createGame();
  game.pawns = { red: { r: 3, c: 3 }, blue: { r: 2, c: 3 } };
  assert.ok(sortCells(legalMoves(game, 'red')).includes('1,3'));

  game.walls = [{ r: 1, c: 3, o: 'h', by: 'blue' }];
  const moves = sortCells(legalMoves(game, 'red'));
  assert.ok(!moves.includes('1,3'));
  assert.ok(moves.includes('2,2') && moves.includes('2,4'));
});

test('overlapping and crossing walls are rejected', () => {
  const game = createGame();
  game.walls = [{ r: 2, c: 2, o: 'h', by: 'red' }];
  assert.equal(wallError(game, 'blue', { r: 2, c: 3, o: 'h' }), 'Overlaps another wall');
  assert.equal(wallError(game, 'blue', { r: 2, c: 2, o: 'v' }), 'Crosses another wall');
  assert.equal(wallError(game, 'blue', { r: 2, c: 4, o: 'h' }), null);
  assert.equal(wallError(game, 'blue', { r: 6, c: 0, o: 'h' }), 'Wall is off the board');
});

test('a wall that fully traps a player is rejected', () => {
  const game = createGame();
  // Box blue into (0,2)-(0,3).
  game.walls = [
    { r: 0, c: 1, o: 'v', by: 'red' },
    { r: 0, c: 3, o: 'v', by: 'red' },
  ];
  assert.equal(wallError(game, 'red', { r: 0, c: 2, o: 'h' }), 'A wall can’t fully block a player');
});

test('reaching the far row wins', () => {
  const game = createGame();
  game.pawns.red = { r: 1, c: 0 };
  const { game: next } = applyAction(game, 'red', { type: 'move', r: 0, c: 0 });
  assert.equal(next.winner, 'red');
  assert.equal(applyAction(next, 'blue', { type: 'move', r: 1, c: 3 }).error, 'The game is over');
});

test('running out of walls', () => {
  const game = createGame();
  game.wallsLeft.red = 0;
  assert.equal(applyAction(game, 'red', { type: 'wall', r: 0, c: 0, o: 'h' }).error, 'No walls left');
});
