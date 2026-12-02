// Game rules shared by the server (authority) and the client (previews).
//
// Coordinates: cells are { r, c } with r = 0 at the top row.
// Red starts on the bottom row and races to row 0; blue starts on the top row
// and races to the bottom row.
//
// Walls are 2 cells long and sit on an intersection { r, c } (0..size-2):
//   'h' at (r, c) blocks movement between rows r and r+1, for columns c and c+1.
//   'v' at (r, c) blocks movement between columns c and c+1, for rows r and r+1.

export const SIZE = 7;
export const WALLS_PER_PLAYER = 7;
export const COLORS = ['red', 'blue'];

const DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

export const opponent = (color) => (color === 'red' ? 'blue' : 'red');
export const goalRow = (color, size = SIZE) => (color === 'red' ? 0 : size - 1);

export function createGame(starter = 'red', size = SIZE) {
  const mid = Math.floor(size / 2);
  return {
    size,
    pawns: { red: { r: size - 1, c: mid }, blue: { r: 0, c: mid } },
    wallsLeft: { red: WALLS_PER_PLAYER, blue: WALLS_PER_PLAYER },
    walls: [], // { r, c, o: 'h' | 'v', by: color }
    turn: starter,
    winner: null,
  };
}

const inBounds = ({ r, c }, size) => r >= 0 && r < size && c >= 0 && c < size;
const same = (a, b) => a.r === b.r && a.c === b.c;
const hasWall = (walls, r, c, o) => walls.some((w) => w.r === r && w.c === c && w.o === o);

/** True if a wall sits between two orthogonally adjacent cells. */
export function isBlocked(walls, from, to) {
  if (from.r !== to.r) {
    const r = Math.min(from.r, to.r);
    return hasWall(walls, r, from.c, 'h') || hasWall(walls, r, from.c - 1, 'h');
  }
  const c = Math.min(from.c, to.c);
  return hasWall(walls, from.r, c, 'v') || hasWall(walls, from.r - 1, c, 'v');
}

/** Cells the given player's pawn can move to, including jumps over the opponent. */
export function legalMoves(game, color) {
  const { size, walls, pawns } = game;
  const me = pawns[color];
  const them = pawns[opponent(color)];
  const moves = [];

  for (const [dr, dc] of DIRS) {
    const step = { r: me.r + dr, c: me.c + dc };
    if (!inBounds(step, size) || isBlocked(walls, me, step)) continue;
    if (!same(step, them)) {
      moves.push(step);
      continue;
    }
    // The opponent is adjacent: jump straight over if nothing is behind them...
    const jump = { r: step.r + dr, c: step.c + dc };
    if (inBounds(jump, size) && !isBlocked(walls, step, jump)) {
      moves.push(jump);
      continue;
    }
    // ...otherwise step diagonally around them.
    const sides = dr === 0 ? [[-1, 0], [1, 0]] : [[0, -1], [0, 1]];
    for (const [sr, sc] of sides) {
      const side = { r: step.r + sr, c: step.c + sc };
      if (inBounds(side, size) && !isBlocked(walls, step, side)) moves.push(side);
    }
  }
  return moves;
}

/** Breadth-first search: can this color still reach its goal row? */
export function hasPath(game, color, walls = game.walls) {
  const { size } = game;
  const goal = goalRow(color, size);
  const start = game.pawns[color];
  const seen = new Set([start.r * size + start.c]);
  const queue = [start];

  while (queue.length) {
    const cell = queue.shift();
    if (cell.r === goal) return true;
    for (const [dr, dc] of DIRS) {
      const next = { r: cell.r + dr, c: cell.c + dc };
      const key = next.r * size + next.c;
      if (!inBounds(next, size) || seen.has(key) || isBlocked(walls, cell, next)) continue;
      seen.add(key);
      queue.push(next);
    }
  }
  return false;
}

/** Returns a reason the wall can't be placed, or null if it's legal. */
export function wallError(game, color, wall) {
  const { r, c, o } = wall;
  const max = game.size - 2;
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r > max || c > max) {
    return 'Wall is off the board';
  }
  if (o !== 'h' && o !== 'v') return 'Invalid wall orientation';
  if (game.wallsLeft[color] <= 0) return 'No walls left';

  const { walls } = game;
  const overlaps =
    hasWall(walls, r, c, o) ||
    (o === 'h' ? hasWall(walls, r, c - 1, 'h') || hasWall(walls, r, c + 1, 'h')
               : hasWall(walls, r - 1, c, 'v') || hasWall(walls, r + 1, c, 'v'));
  if (overlaps) return 'Overlaps another wall';
  if (hasWall(walls, r, c, o === 'h' ? 'v' : 'h')) return 'Crosses another wall';

  const next = [...walls, { r, c, o }];
  if (!hasPath(game, 'red', next) || !hasPath(game, 'blue', next)) {
    return 'A wall can’t fully block a player';
  }
  return null;
}

/**
 * Apply an action for a player. Returns { game } with a new state,
 * or { error } if the action isn't allowed. Never mutates the input.
 */
export function applyAction(game, color, action) {
  if (game.winner) return { error: 'The game is over' };
  if (game.turn !== color) return { error: 'Not your turn' };
  if (!action || typeof action !== 'object') return { error: 'Invalid action' };

  if (action.type === 'move') {
    const target = { r: action.r, c: action.c };
    if (!legalMoves(game, color).some((m) => same(m, target))) return { error: 'Illegal move' };
    const winner = target.r === goalRow(color, game.size) ? color : null;
    return {
      game: {
        ...game,
        pawns: { ...game.pawns, [color]: target },
        turn: winner ? game.turn : opponent(color),
        winner,
      },
    };
  }

  if (action.type === 'wall') {
    const wall = { r: action.r, c: action.c, o: action.o };
    const error = wallError(game, color, wall);
    if (error) return { error };
    return {
      game: {
        ...game,
        walls: [...game.walls, { ...wall, by: color }],
        wallsLeft: { ...game.wallsLeft, [color]: game.wallsLeft[color] - 1 },
        turn: opponent(color),
      },
    };
  }

  return { error: 'Unknown action' };
}
