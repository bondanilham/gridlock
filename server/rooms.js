import { createGame, opponent } from '../shared/rules.js';

// In-memory rooms. Each room has two seats (red, blue). A seat belongs to a
// playerId (a random id the browser keeps per tab), so a player who refreshes
// or briefly loses connection gets their seat back.

const rooms = new Map();
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
const EMPTY_ROOM_TTL_MS = 60_000;

function newCode() {
  let code;
  do {
    code = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join('');
  } while (rooms.has(code));
  return code;
}

export function createRoom(playerId, visibility = 'private') {
  const room = {
    code: newCode(),
    visibility: visibility === 'public' ? 'public' : 'private',
    createdAt: Date.now(),
    seats: { red: { playerId, socketId: null, connected: false }, blue: null },
    starter: 'red',
    game: createGame('red'),
    rematch: new Set(),
    cleanupTimer: null,
  };
  rooms.set(room.code, room);
  return room;
}

export function getRoom(code) {
  return rooms.get(String(code ?? '').trim().toUpperCase());
}

/** Find this player's seat, or give them the free blue seat. */
export function claimSeat(room, playerId) {
  if (room.seats.red?.playerId === playerId) return { color: 'red' };
  if (room.seats.blue?.playerId === playerId) return { color: 'blue' };
  if (room.seats.blue) return { error: 'Room is full' };
  room.seats.blue = { playerId, socketId: null, connected: false };
  return { color: 'blue' };
}

export function connectSeat(room, color, socketId) {
  Object.assign(room.seats[color], { socketId, connected: true });
  clearTimeout(room.cleanupTimer);
  room.cleanupTimer = null;
}

export function disconnectSeat(room, color, socketId) {
  const seat = room.seats[color];
  if (!seat || seat.socketId !== socketId) return; // a newer tab already took the seat
  Object.assign(seat, { socketId: null, connected: false });

  const anyoneHere = Object.values(room.seats).some((s) => s?.connected);
  if (!anyoneHere) {
    room.cleanupTimer = setTimeout(() => rooms.delete(room.code), EMPTY_ROOM_TTL_MS);
    room.cleanupTimer.unref?.(); // don't keep the process alive just for cleanup
  }
}

/** Public rooms whose host is here and still waiting for an opponent, newest first. */
export function listPublicRooms(limit = 50) {
  return [...rooms.values()]
    .filter((room) => room.visibility === 'public' && !room.seats.blue && room.seats.red.connected)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, limit)
    .map(({ code, createdAt }) => ({ code, createdAt }));
}

/** Both players must ask for a rematch; the other color starts the next game. */
export function requestRematch(room, color) {
  if (!room.game.winner) return;
  room.rematch.add(color);
  if (room.rematch.size === 2) {
    room.starter = opponent(room.starter);
    room.game = createGame(room.starter);
    room.rematch.clear();
  }
}

/** What both players get to see. */
export function publicState(room) {
  const seat = (s) => (s ? { connected: s.connected } : null);
  return {
    code: room.code,
    visibility: room.visibility,
    seats: { red: seat(room.seats.red), blue: seat(room.seats.blue) },
    game: room.game,
    rematch: [...room.rematch],
  };
}
