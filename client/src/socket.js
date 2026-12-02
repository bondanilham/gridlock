import { io } from 'socket.io-client';

// Same origin: in dev, Vite proxies /socket.io to the game server.
export const socket = io();

const ID_KEY = 'gridlock:playerId';
let memoryId = null;

/**
 * A random id for this browser tab. The server uses it to give a player their
 * seat back after a refresh. sessionStorage keeps two tabs as two players.
 */
export function getPlayerId() {
  const make = () => Math.random().toString(36).slice(2) + Date.now().toString(36);
  try {
    let id = sessionStorage.getItem(ID_KEY);
    if (!id) {
      id = make();
      sessionStorage.setItem(ID_KEY, id);
    }
    return id;
  } catch {
    return (memoryId ??= make());
  }
}

/** emit() with an acknowledgement, as a promise. */
export function request(event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}
