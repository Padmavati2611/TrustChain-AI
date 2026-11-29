import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'http';

let wss: WebSocketServer | null = null;

export function initRealtimeWebSocket(server: Server) {
  if (wss) return wss;
  wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (socket) => {
    socket.send(
      JSON.stringify({
        event: 'system:connected',
        timestamp: new Date().toISOString(),
      })
    );
  });

  return wss;
}

export function broadcastRealtimeEvent(event: string, payload: Record<string, unknown>) {
  if (!wss) return;
  const message = JSON.stringify({
    event,
    payload,
    timestamp: new Date().toISOString(),
  });
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}
