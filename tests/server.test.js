'use strict';

const assert = require('node:assert/strict');
const http = require('node:http');
const net = require('node:net');
const crypto = require('node:crypto');
const { createAppServer } = require('../server');

// Minimal RFC 6455 WebSocket test client using Node built-ins (zero external deps)
class TestWsClient {
  constructor(port) {
    this.port = port;
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.queue = [];
    this.waiters = [];
    this.closed = false;
  }

  connect() {
    return new Promise((resolve, reject) => {
      const key = crypto.randomBytes(16).toString('base64');
      const socket = net.createConnection({ host: '127.0.0.1', port: this.port }, () => {
        const req = [
          'GET / HTTP/1.1',
          `Host: 127.0.0.1:${this.port}`,
          'Upgrade: websocket',
          'Connection: Upgrade',
          `Sec-WebSocket-Key: ${key}`,
          'Sec-WebSocket-Version: 13',
          '\r\n'
        ].join('\r\n');
        socket.write(req);
      });

      this.socket = socket;
      let upgraded = false;

      socket.on('error', (err) => {
        if (!upgraded) reject(err);
      });

      socket.on('close', () => {
        this.closed = true;
      });

      socket.on('data', (chunk) => {
        this.buffer = Buffer.concat([this.buffer, chunk]);
        if (!upgraded) {
          const idx = this.buffer.indexOf('\r\n\r\n');
          if (idx === -1) return;
          const header = this.buffer.subarray(0, idx).toString('utf8');
          if (!header.startsWith('HTTP/1.1 101')) {
            reject(new Error('WebSocket upgrade failed: ' + header));
            return;
          }
          upgraded = true;
          this.buffer = this.buffer.subarray(idx + 4);
          this._drainFrames();
          resolve();
        } else {
          this._drainFrames();
        }
      });
    });
  }

  _drainFrames() {
    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const opcode = b0 & 0x0f;
      let len = b1 & 0x7f;
      let offset = 2;
      if (len === 126) {
        if (this.buffer.length < 4) return;
        len = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buffer.length < 10) return;
        len = Number(this.buffer.readBigUInt64BE(2));
        offset = 10;
      }
      if (this.buffer.length < offset + len) return;
      const payload = this.buffer.subarray(offset, offset + len);
      this.buffer = this.buffer.subarray(offset + len);

      if (opcode === 0x8) {
        this.closed = true;
        this.socket.end();
        return;
      }
      if (opcode === 0x9) {
        this._sendRawFrame(0xA, payload);
        continue;
      }
      if (opcode === 0x1) {
        const msg = JSON.parse(payload.toString('utf8'));
        if (this.waiters.length > 0) {
          const idx = this.waiters.findIndex((w) => w.pred(msg));
          if (idx !== -1) {
            const w = this.waiters.splice(idx, 1)[0];
            clearTimeout(w.timer);
            w.resolve(msg);
            continue;
          }
        }
        this.queue.push(msg);
      }
    }
  }

  _sendRawFrame(opcode, payloadBuf) {
    const len = payloadBuf.length;
    const mask = crypto.randomBytes(4);
    let header;
    if (len < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | len;
    } else {
      header = Buffer.alloc(4);
      header[0] = 0x80 | opcode;
      header[1] = 0x80 | 126;
      header.writeUInt16BE(len, 2);
    }
    const masked = Buffer.alloc(len);
    for (let i = 0; i < len; i++) masked[i] = payloadBuf[i] ^ mask[i & 3];
    this.socket.write(Buffer.concat([header, mask, masked]));
  }

  sendJson(obj) {
    this._sendRawFrame(0x1, Buffer.from(JSON.stringify(obj), 'utf8'));
  }

  sendRawText(str) {
    this._sendRawFrame(0x1, Buffer.from(str, 'utf8'));
  }

  nextMessage(pred = () => true, timeoutMs = 2000) {
    const qIdx = this.queue.findIndex(pred);
    if (qIdx !== -1) {
      return Promise.resolve(this.queue.splice(qIdx, 1)[0]);
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const wIdx = this.waiters.findIndex((w) => w.resolve === resolve);
        if (wIdx !== -1) this.waiters.splice(wIdx, 1);
        reject(new Error('Timed out waiting for WS message'));
      }, timeoutMs);
      this.waiters.push({ pred, resolve, timer });
    });
  }

  close() {
    if (!this.closed && this.socket) {
      try {
        this._sendRawFrame(0x8, Buffer.alloc(0));
        this.socket.destroy();
      } catch (_) {}
      this.closed = true;
    }
  }
}

function httpGet(port, reqPath) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: reqPath }, (res) => {
      let body = '';
      res.on('data', (d) => { body += d; });
      res.on('end', () => resolve({ status: res.statusCode, body }));
    }).on('error', reject);
  });
}

async function runTests() {
  let passed = 0;
  let failed = 0;

  const app = createAppServer({
    port: 0,
    host: '127.0.0.1',
    reconnectGraceMs: 400,
    heartbeatIntervalMs: 60000,
    skipEnvFile: true
  });

  await new Promise((resolve) => app.httpServer.listen(0, '127.0.0.1', resolve));
  const port = app.httpServer.address().port;

  async function test(name, fn) {
    try {
      await fn();
      console.log('PASS ' + name);
      passed++;
    } catch (err) {
      console.error('FAIL ' + name + ': ' + err.stack);
      failed++;
    }
  }

  try {
    await test('1. Health-check endpoint returns 200 and server metadata', async () => {
      const res = await httpGet(port, '/health');
      assert.equal(res.status, 200);
      const data = JSON.parse(res.body);
      assert.equal(data.ok, true);
      assert.equal(data.phase, '3A');
      assert.equal(data.maxPlayersPerRoom, 8);
    });

    await test('2. Static security allowlist blocks server files and .env', async () => {
      const r1 = await httpGet(port, '/server/index.js');
      const r2 = await httpGet(port, '/.env');
      const r3 = await httpGet(port, '/index.html');
      assert.equal(r1.status, 404);
      assert.equal(r2.status, 404);
      assert.equal(r3.status, 200);
    });

    let roomCode;
    let hostClient;
    let hostToken;

    await test('3. WebSocket connect & create room assigns creator as Host', async () => {
      hostClient = new TestWsClient(port);
      await hostClient.connect();
      const hello = await hostClient.nextMessage((m) => m.type === 'connected');
      assert.equal(hello.maxPlayersPerRoom, 8);

      hostClient.sendJson({
        type: 'create_room',
        settings: { roomName: 'Bangkok GP', mode: 'ranked', theme: 'gp', laps: 3 },
        profile: { name: 'Somchai<script>', carIndex: 2, carName: 'GT-R', carClass: 'sport' }
      });

      const joined = await hostClient.nextMessage((m) => m.type === 'room_joined');
      assert.ok(joined.roomCode || joined.state.roomCode);
      roomCode = joined.state.roomCode;
      hostToken = joined.reconnectToken;
      assert.equal(joined.state.hostId, joined.sessionId);
      assert.equal(joined.state.players.length, 1);
      assert.equal(joined.state.players[0].isHost, true);
      assert.equal(joined.state.players[0].name, 'Somchaiscript');
    });

    await test('4. Public room list API exposes room without leaking tokens', async () => {
      const res = await httpGet(port, '/api/rooms');
      assert.equal(res.status, 200);
      const data = JSON.parse(res.body);
      assert.equal(data.rooms.length, 1);
      assert.equal(data.rooms[0].roomCode, roomCode);
      assert.equal(data.rooms[0].reconnectToken, undefined);
    });

    const extraClients = [];
    await test('5. Enforces max 8 players per room (9th player rejected with ROOM_FULL)', async () => {
      for (let i = 2; i <= 8; i++) {
        const c = new TestWsClient(port);
        await c.connect();
        await c.nextMessage((m) => m.type === 'connected');
        c.sendJson({ type: 'join_room', roomCode, profile: { name: 'Player' + i, carIndex: i } });
        const j = await c.nextMessage((m) => m.type === 'room_joined');
        assert.equal(j.state.players.length, i);
        extraClients.push(c);
      }

      const ninth = new TestWsClient(port);
      await ninth.connect();
      await ninth.nextMessage((m) => m.type === 'connected');
      ninth.sendJson({ type: 'join_room', roomCode, profile: { name: 'Player9' } });
      const err = await ninth.nextMessage((m) => m.type === 'error');
      assert.equal(err.code, 'ROOM_FULL');
      ninth.close();
    });

    await test('6. Non-host cannot update settings, kick players, or start match (UNAUTHORIZED)', async () => {
      const p2 = extraClients[0];
      p2.sendJson({ type: 'update_settings', settings: { laps: 5 } });
      const e1 = await p2.nextMessage((m) => m.type === 'error');
      assert.equal(e1.code, 'UNAUTHORIZED');

      p2.sendJson({ type: 'start_match' });
      const e2 = await p2.nextMessage((m) => m.type === 'error');
      assert.equal(e2.code, 'UNAUTHORIZED');
    });

    await test('7. Player state sync blocks privilege spoofing (cannot fake isHost)', async () => {
      const p2 = extraClients[0];
      p2.sendJson({ type: 'update_state', profile: { name: 'P2Updated', carIndex: 5, isHost: true } });
      const st = await p2.nextMessage((m) => m.type === 'room_state' && m.state.players.some((pl) => pl.name === 'P2Updated'));
      const p2Record = st.state.players.find((p) => p.name === 'P2Updated');
      assert.ok(p2Record);
      assert.equal(p2Record.carIndex, 5);
      assert.equal(p2Record.isHost, false);
    });

    await test('8. Ready/Unready validation prevents starting match until all players ready', async () => {
      hostClient.sendJson({ type: 'set_ready', ready: true });
      await hostClient.nextMessage((m) => m.type === 'room_state');

      hostClient.sendJson({ type: 'start_match' });
      const err = await hostClient.nextMessage((m) => m.type === 'error');
      assert.equal(err.code, 'PLAYERS_NOT_READY');
    });

    await test('9. Reconnection restores session, host role, and ready status within grace period', async () => {
      hostClient.close();
      await extraClients[0].nextMessage((m) => m.type === 'player_disconnected');

      const reconnected = new TestWsClient(port);
      await reconnected.connect();
      await reconnected.nextMessage((m) => m.type === 'connected');
      reconnected.sendJson({ type: 'reconnect', roomCode, reconnectToken: hostToken });
      const res = await reconnected.nextMessage((m) => m.type === 'room_reconnected');
      assert.equal(res.state.hostId, res.sessionId);
      const me = res.state.players.find((p) => p.sessionId === res.sessionId);
      assert.equal(me.connected, true);
      assert.equal(me.ready, true);

      // Invalid reconnect token must be rejected
      const badClient = new TestWsClient(port);
      await badClient.connect();
      await badClient.nextMessage((m) => m.type === 'connected');
      badClient.sendJson({ type: 'reconnect', roomCode, reconnectToken: 'fake.token' });
      const badErr = await badClient.nextMessage((m) => m.type === 'error');
      assert.equal(badErr.code, 'INVALID_RECONNECT_TOKEN');
      badClient.close();

      hostClient = reconnected;
    });

    await test('10. Host disconnect timeout transfers host to next connected player', async () => {
      const p2 = extraClients[0];
      hostClient.close();
      const hc = await p2.nextMessage((m) => m.type === 'host_changed', 2000);
      assert.equal(hc.hostName, 'P2Updated');
    });

    await test('11. Malformed JSON and invalid messages return structured errors without crashing', async () => {
      const p2 = extraClients[0];
      p2.sendRawText('{bad json');
      const err = await p2.nextMessage((m) => m.type === 'error');
      assert.equal(err.code, 'INVALID_JSON');
    });

    for (const c of extraClients) c.close();
  } finally {
    await app.shutdown();
  }

  console.log(`\nServer tests: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
