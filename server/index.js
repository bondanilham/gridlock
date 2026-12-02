import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { applyAction } from '../shared/rules.js';
import {
  createRoom,
  getRoom,
  claimSeat,
  connectSeat,
  disconnectSeat,
  requestRematch,
  publicState,
  listPublicRooms,
} from './rooms.js';

// In dev (`--dev`), the port must match Vite's proxy, so PORT (which hosts and
// tools often set for the web app) is ignored in favour of SERVER_PORT.
const DEV = process.argv.includes('--dev');
const PORT = (DEV ? process.env.SERVER_PORT : process.env.PORT) || 3001;
const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client/dist');

const app = express();
const httpServer = createServer(app);
// Same origin in production; in development Vite proxies /socket.io here.
const io = new Server(httpServer);

if (fs.existsSync(distDir)) app.use(express.static(distDir));
app.get('/health', (_req, res) => res.send('ok'));

const isPlayerId = (id) => typeof id === 'string' && id.length > 0 && id.length <= 64;
const replyFn = (ack) => (typeof ack === 'function' ? ack : () => {});
const broadcast = (room) => io.to(room.code).emit('room:state', publicState(room));

// Sockets on the homepage join the 'lobby' channel to get the open public games.
const LOBBY = 'lobby';
const broadcastLobby = () => io.to(LOBBY).emit('lobby:list', listPublicRooms());

io.on('connection', (socket) => {
  // socket.data = { room, color } once the socket has a seat.

  function leaveCurrentRoom() {
    const { room, color } = socket.data;
    if (!room) return;
    socket.leave(room.code);
    disconnectSeat(room, color, socket.id);
    socket.data = {};
    broadcast(room);
    broadcastLobby();
  }

  function sit(room, color, reply) {
    if (socket.data.room !== room) leaveCurrentRoom();
    socket.leave(LOBBY);
    socket.data = { room, color };
    socket.join(room.code);
    connectSeat(room, color, socket.id);
    reply({ code: room.code, color });
    broadcast(room);
    broadcastLobby();
  }

  socket.on('lobby:subscribe', (_payload, ack) => {
    socket.join(LOBBY);
    replyFn(ack)(listPublicRooms());
  });

  socket.on('lobby:unsubscribe', () => socket.leave(LOBBY));

  socket.on('room:create', ({ playerId, visibility } = {}, ack) => {
    const reply = replyFn(ack);
    if (!isPlayerId(playerId)) return reply({ error: 'Invalid player id' });
    sit(createRoom(playerId, visibility), 'red', reply);
  });

  socket.on('room:join', ({ code, playerId } = {}, ack) => {
    const reply = replyFn(ack);
    if (!isPlayerId(playerId)) return reply({ error: 'Invalid player id' });
    const room = getRoom(code);
    if (!room) return reply({ error: 'Room not found' });
    const seat = claimSeat(room, playerId);
    if (seat.error) return reply({ error: seat.error });
    sit(room, seat.color, reply);
  });

  socket.on('room:leave', leaveCurrentRoom);

  socket.on('game:action', (action, ack) => {
    const reply = replyFn(ack);
    const { room, color } = socket.data;
    if (!room) return reply({ error: 'You are not in a room' });
    if (!room.seats.blue) return reply({ error: 'Waiting for an opponent' });

    const result = applyAction(room.game, color, action);
    if (result.error) return reply({ error: result.error });
    room.game = result.game;
    reply({ ok: true });
    broadcast(room);
  });

  socket.on('game:rematch', () => {
    const { room, color } = socket.data;
    if (!room) return;
    requestRematch(room, color);
    broadcast(room);
  });

  socket.on('disconnect', leaveCurrentRoom);
});

httpServer.listen(PORT, () => {
  console.log(`Gridlock server listening on http://localhost:${PORT}`);
});
