'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createConfig } = require('./config');
const { attachWebSocketServer } = require('./ws');
const { RoomManager } = require('./rooms/RoomManager');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

// Allowlist of client-side paths served statically (never expose .env, server/, tests/, src-fsm/)
const ALLOWED_STATIC_FILES = new Set([
  '/index.html',
  '/style.css',
  '/game.js',
  '/cars.js',
  '/fsm.js',
  '/ranked.js',
  '/net-client.js',
  '/three.min.js',
  '/music.mp3',
  '/music/car-legends.mp3',
  '/music/redline-dreams.mp3'
]);

function sendJson(res, status, data, corsOrigin) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': corsOrigin,
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function serveStatic(req, res, config) {
  const urlPath = (req.url || '/').split('?')[0];
  const reqPath = urlPath === '/' ? '/index.html' : urlPath;
  if (!ALLOWED_STATIC_FILES.has(reqPath)) {
    sendJson(res, 404, { ok: false, error: 'Not found' }, config.corsOrigin);
    return;
  }

  const safeRel = reqPath.replace(/^\/+/, '');
  const fullPath = path.resolve(config.rootDir, safeRel);
  if (!fullPath.startsWith(path.resolve(config.rootDir))) {
    sendJson(res, 403, { ok: false, error: 'Forbidden' }, config.corsOrigin);
    return;
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      sendJson(res, 404, { ok: false, error: 'File not found' }, config.corsOrigin);
      return;
    }

    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    // Support HTTP Range requests for MP3 streaming
    const range = req.headers.range;
    if (range && ext === '.mp3') {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (match) {
        const start = Number.parseInt(match[1], 10);
        const end = match[2] ? Math.min(Number.parseInt(match[2], 10), stat.size - 1) : stat.size - 1;
        if (start <= end && start < stat.size) {
          res.writeHead(206, {
            'Content-Type': contentType,
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1
          });
          fs.createReadStream(fullPath, { start, end }).pipe(res);
          return;
        }
      }
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes'
    });
    fs.createReadStream(fullPath).pipe(res);
  });
}

function createAppServer(configOverrides = {}) {
  const config = createConfig(configOverrides);
  const roomManager = new RoomManager(config);
  const startedAt = Date.now();
  const wsClients = new Set();

  const httpServer = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': config.corsOrigin,
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type'
      });
      res.end();
      return;
    }

    const urlPath = (req.url || '/').split('?')[0];
    if (req.method === 'GET' && urlPath === '/health') {
      const stats = roomManager.getStats();
      sendJson(res, 200, {
        ok: true,
        service: 'car-legends-server',
        phase: '3A',
        status: 'healthy',
        uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
        activeRooms: stats.activeRooms,
        connectedPlayers: stats.connectedPlayers,
        maxPlayersPerRoom: config.maxPlayersPerRoom,
        timestamp: new Date().toISOString()
      }, config.corsOrigin);
      return;
    }

    if (req.method === 'GET' && urlPath === '/api/rooms') {
      sendJson(res, 200, {
        ok: true,
        rooms: roomManager.listPublicRooms()
      }, config.corsOrigin);
      return;
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      serveStatic(req, res, config);
      return;
    }

    sendJson(res, 405, { ok: false, error: 'Method not allowed' }, config.corsOrigin);
  });

  function sendError(client, code, error) {
    client.sendJson({ type: 'error', code, error });
  }

  function handleWsMessage(client, rawText) {
    let msg;
    try {
      msg = JSON.parse(rawText);
    } catch (_) {
      sendError(client, 'INVALID_JSON', 'Malformed JSON message');
      return;
    }

    if (!msg || typeof msg !== 'object' || Array.isArray(msg) || typeof msg.type !== 'string') {
      sendError(client, 'INVALID_MESSAGE', 'Message must be an object with a string type');
      return;
    }

    switch (msg.type) {
      case 'ping': {
        client.sendJson({ type: 'pong', ts: Date.now() });
        break;
      }

      case 'list_rooms': {
        client.sendJson({ type: 'rooms_list', rooms: roomManager.listPublicRooms() });
        break;
      }

      case 'create_room': {
        const res = roomManager.createRoom(client, {
          settings: msg.settings,
          profile: msg.profile
        });
        if (!res.ok) {
          sendError(client, res.code, res.error);
          return;
        }
        client.sendJson({
          type: 'room_joined',
          sessionId: res.sessionId,
          reconnectToken: res.reconnectToken,
          state: res.state
        });
        break;
      }

      case 'join_room': {
        const res = roomManager.joinRoom(client, {
          roomCode: msg.roomCode,
          profile: msg.profile
        });
        if (!res.ok) {
          sendError(client, res.code, res.error);
          return;
        }
        client.sendJson({
          type: 'room_joined',
          sessionId: res.sessionId,
          reconnectToken: res.reconnectToken,
          state: res.state
        });
        break;
      }

      case 'reconnect': {
        const res = roomManager.reconnectRoom(client, {
          roomCode: msg.roomCode,
          reconnectToken: msg.reconnectToken
        });
        if (!res.ok) {
          sendError(client, res.code, res.error);
          return;
        }
        client.sendJson({
          type: 'room_reconnected',
          sessionId: res.sessionId,
          reconnectToken: res.reconnectToken,
          state: res.state
        });
        break;
      }

      case 'leave_room': {
        const res = roomManager.leaveRoom(client, { permanent: true });
        if (!res.ok) {
          sendError(client, res.code, res.error);
          return;
        }
        client.sendJson({ type: 'room_left' });
        break;
      }

      case 'set_ready': {
        const room = roomManager.getRoomForClient(client);
        if (!room) {
          sendError(client, 'NOT_IN_ROOM', 'You are not in a room');
          return;
        }
        const res = room.setReady(client.sessionId, msg.ready);
        if (!res.ok) sendError(client, res.code, res.error);
        break;
      }

      case 'update_state': {
        const room = roomManager.getRoomForClient(client);
        if (!room) {
          sendError(client, 'NOT_IN_ROOM', 'You are not in a room');
          return;
        }
        const res = room.updatePlayerState(client.sessionId, msg.profile || msg);
        if (!res.ok) sendError(client, res.code, res.error);
        break;
      }

      case 'update_settings': {
        const room = roomManager.getRoomForClient(client);
        if (!room) {
          sendError(client, 'NOT_IN_ROOM', 'You are not in a room');
          return;
        }
        const res = room.updateSettings(client.sessionId, msg.settings);
        if (!res.ok) sendError(client, res.code, res.error);
        break;
      }

      case 'kick_player': {
        const room = roomManager.getRoomForClient(client);
        if (!room) {
          sendError(client, 'NOT_IN_ROOM', 'You are not in a room');
          return;
        }
        const res = room.kickPlayer(client.sessionId, msg.targetSessionId);
        if (!res.ok) sendError(client, res.code, res.error);
        break;
      }

      case 'start_match': {
        const room = roomManager.getRoomForClient(client);
        if (!room) {
          sendError(client, 'NOT_IN_ROOM', 'You are not in a room');
          return;
        }
        const res = room.startMatch(client.sessionId);
        if (!res.ok) sendError(client, res.code, res.error);
        break;
      }

      default:
        sendError(client, 'UNKNOWN_TYPE', `Unsupported message type: ${msg.type}`);
    }
  }

  attachWebSocketServer(httpServer, {
    maxPayloadBytes: config.maxWsPayloadBytes,
    onConnection: (client) => {
      wsClients.add(client);
      client.sendJson({
        type: 'connected',
        clientId: client.id,
        maxPlayersPerRoom: config.maxPlayersPerRoom,
        reconnectGraceMs: config.reconnectGraceMs
      });

      client.on('message', (text) => handleWsMessage(client, text));
      client.on('close', () => {
        wsClients.delete(client);
        if (client.roomCode && client.sessionId) {
          roomManager.leaveRoom(client, { permanent: false });
        }
      });
    }
  });

  const heartbeatTimer = setInterval(() => {
    for (const client of wsClients) {
      if (!client.isAlive) {
        client.close(1001, 'Heartbeat timeout');
        continue;
      }
      client.isAlive = false;
      client.ping();
    }
  }, config.heartbeatIntervalMs);
  if (typeof heartbeatTimer.unref === 'function') heartbeatTimer.unref();

  function shutdown() {
    clearInterval(heartbeatTimer);
    for (const client of wsClients) {
      client.close(1001, 'Server shutting down');
    }
    wsClients.clear();
    roomManager.disposeAll();
    return new Promise((resolve) => {
      httpServer.close(() => resolve());
    });
  }

  return {
    config,
    httpServer,
    roomManager,
    shutdown
  };
}

if (require.main === module) {
  const app = createAppServer();
  app.httpServer.listen(app.config.port, app.config.host, () => {
    console.log(
      `[CAR LEGENDS Phase 3A] Server listening on http://${app.config.host}:${app.config.port} (env=${app.config.nodeEnv})`
    );
  });

  const onSignal = () => {
    app.shutdown().then(() => process.exit(0));
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);
}

module.exports = { createAppServer };
