# Gridlock

A two-player, turn-based board game played in the browser over Socket.io.

Red and blue start on opposite edges of a 7×7 board. On your turn you either
**move your pawn** one square or **place a wall** to slow your opponent down.
First to reach the far edge wins.

## Rules

- Move one square up, down, left or right. Walls block movement.
- Walls are two squares long. Each player has 7.
- Walls can't overlap or cross, and a wall can never completely cut a player
  off from their goal.
- If the pawns are face to face you can jump over your opponent. If a wall or
  the edge is behind them, step diagonally instead.

## Stack

- **Client:** React + Vite (`client/`)
- **Server:** Node.js + Express + Socket.io (`server/`)
- **Rules:** `shared/rules.js`, used by the server to validate every action and
  by the client to highlight legal moves and preview walls.

The server is the authority: clients only send what they want to do, and the
server checks it and sends the new state to both players.

## Getting started

Requires Node.js 20+.

```bash
npm install
npm run dev
```

Open http://localhost:5173, click **Create a game**, and share the invite link
(or the room code) with the other player. To play against yourself, open the
link in a second browser tab.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Runs the server (port 3001) and the Vite dev server (port 5173) together |
| `npm test` | Runs the rules tests |
| `npm run build` | Builds the client into `client/dist` |
| `npm start` | Runs the server, which also serves `client/dist` |

## Deploying

Socket.io needs a long-running Node process, so use a host like Render,
Railway or Fly.io (not serverless). Build with `npm install && npm run build`
and start with `npm start`. The server reads `PORT` from the environment.

## Project layout

```
client/   React app: lobby, board, socket connection
server/   Express + Socket.io: rooms, seats, reconnects
shared/   Game rules and their tests
```
