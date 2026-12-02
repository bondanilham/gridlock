import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const serverPort = process.env.SERVER_PORT || 3001;

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      // Forward Socket.io (polling + WebSocket) to the game server.
      '/socket.io': { target: `http://localhost:${serverPort}`, ws: true },
    },
  },
});
