'use strict';

const crypto = require('node:crypto');
const { validatePlayerProfile, validateRoomSettings } = require('../validation');

class RaceRoom {
  constructor({ roomCode, config, onDispose }) {
    this.roomId = crypto.randomUUID();
    this.roomCode = roomCode;
    this.config = config;
    this.onDispose = onDispose;

    this.maxClients = config.maxPlayersPerRoom || 8;
    this.status = 'lobby'; // lobby | countdown | racing | finished | disposed
    this.createdAt = Date.now();
    this.hostId = null;
    this.settings = {
      roomName: 'Car Legends Room',
      mode: 'ranked',
      theme: 'road',
      tod: 'day',
      laps: 3,
      isPrivate: false
    };

    // sessionId -> player record
    this.players = new Map();
    // sessionId -> WsClient (only currently connected)
    this.clients = new Map();
    // sessionId -> Timeout
    this.reconnectTimers = new Map();
  }

  onCreate(initialSettings, hostProfileInput) {
    const res = validateRoomSettings(initialSettings, this.settings);
    if (!res.valid) {
      return { ok: false, code: 'INVALID_SETTINGS', error: res.errors.join(', ') };
    }
    this.settings = res.settings;
    return { ok: true, profileInput: hostProfileInput };
  }

  _signReconnectToken(sessionId) {
    const payload = `${this.roomCode}:${sessionId}`;
    const sig = crypto
      .createHmac('sha256', this.config.roomCodeSecret)
      .update(payload)
      .digest('hex');
    return `${sessionId}.${sig}`;
  }

  _verifyReconnectToken(token) {
    if (typeof token !== 'string') return null;
    const dot = token.indexOf('.');
    if (dot <= 0) return null;
    const sessionId = token.slice(0, dot);
    const sig = token.slice(dot + 1);
    const expected = this._signReconnectToken(sessionId);
    const expectedSig = expected.slice(expected.indexOf('.') + 1);
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expectedSig, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    return sessionId;
  }

  onJoin(client, profileInput) {
    if (this.status === 'disposed') {
      return { ok: false, code: 'ROOM_DISPOSED', error: 'Room no longer exists' };
    }
    if (this.status !== 'lobby') {
      return { ok: false, code: 'MATCH_IN_PROGRESS', error: 'Match already started' };
    }
    if (this.players.size >= this.maxClients) {
      return { ok: false, code: 'ROOM_FULL', error: `Room is full (max ${this.maxClients} players)` };
    }

    const profRes = validatePlayerProfile(profileInput);
    if (!profRes.valid) {
      return { ok: false, code: 'INVALID_PROFILE', error: profRes.error };
    }

    const sessionId = crypto.randomUUID();
    const isHost = this.hostId === null || this.players.size === 0;
    if (isHost) this.hostId = sessionId;

    const player = {
      sessionId,
      name: profRes.profile.name,
      carIndex: profRes.profile.carIndex,
      carName: profRes.profile.carName,
      carClass: profRes.profile.carClass,
      rp: profRes.profile.rp,
      rankLabel: profRes.profile.rankLabel,
      ready: false,
      isHost,
      connected: true,
      joinedAt: Date.now(),
      disconnectedAt: null
    };

    this.players.set(sessionId, player);
    this.clients.set(sessionId, client);
    client.roomCode = this.roomCode;
    client.sessionId = sessionId;

    const reconnectToken = this._signReconnectToken(sessionId);

    this.broadcast('player_joined', { player: this._publicPlayer(player) }, sessionId);
    this.broadcastState();

    return {
      ok: true,
      sessionId,
      reconnectToken,
      state: this.getStateSnapshot()
    };
  }

  onReconnect(client, reconnectToken) {
    const sessionId = this._verifyReconnectToken(reconnectToken);
    if (!sessionId || !this.players.has(sessionId)) {
      return { ok: false, code: 'INVALID_RECONNECT_TOKEN', error: 'Invalid or expired reconnect token' };
    }

    const player = this.players.get(sessionId);
    const timer = this.reconnectTimers.get(sessionId);
    if (timer) {
      clearTimeout(timer);
      this.reconnectTimers.delete(sessionId);
    }

    const prevClient = this.clients.get(sessionId);
    if (prevClient && prevClient !== client) {
      prevClient.roomCode = null;
      prevClient.sessionId = null;
      prevClient.close(1000, 'Replaced by reconnected session');
    }

    player.connected = true;
    player.disconnectedAt = null;
    this.clients.set(sessionId, client);
    client.roomCode = this.roomCode;
    client.sessionId = sessionId;

    this.broadcast('player_reconnected', { sessionId, name: player.name }, sessionId);
    this.broadcastState();

    return {
      ok: true,
      sessionId,
      reconnectToken: this._signReconnectToken(sessionId),
      state: this.getStateSnapshot()
    };
  }

  onLeave(sessionId, { permanent = false } = {}) {
    const player = this.players.get(sessionId);
    if (!player) return;

    this.clients.delete(sessionId);

    if (permanent) {
      this._removePlayerPermanently(sessionId, 'left');
      return;
    }

    // Soft disconnect -> allow reconnection within grace window
    player.connected = false;
    player.disconnectedAt = Date.now();
    this.broadcast('player_disconnected', {
      sessionId,
      name: player.name,
      graceMs: this.config.reconnectGraceMs
    });
    this.broadcastState();

    const existingTimer = this.reconnectTimers.get(sessionId);
    if (existingTimer) clearTimeout(existingTimer);

    const timer = setTimeout(() => {
      this.reconnectTimers.delete(sessionId);
      const current = this.players.get(sessionId);
      if (current && !current.connected) {
        this._removePlayerPermanently(sessionId, 'timeout');
      }
    }, this.config.reconnectGraceMs);

    if (typeof timer.unref === 'function') timer.unref();
    this.reconnectTimers.set(sessionId, timer);
  }

  _removePlayerPermanently(sessionId, reason) {
    const timer = this.reconnectTimers.get(sessionId);
    if (timer) {
      clearTimeout(timer);
      this.reconnectTimers.delete(sessionId);
    }

    const player = this.players.get(sessionId);
    if (!player) return;

    this.players.delete(sessionId);
    this.clients.delete(sessionId);

    if (this.players.size === 0) {
      this.dispose();
      return;
    }

    if (this.hostId === sessionId) {
      this._transferHost();
    }

    this.broadcast('player_left', { sessionId, name: player.name, reason });
    this.broadcastState();
  }

  _transferHost() {
    let nextHost = null;
    for (const p of this.players.values()) {
      p.isHost = false;
      if (p.connected && (!nextHost || p.joinedAt < nextHost.joinedAt)) {
        nextHost = p;
      }
    }
    if (!nextHost) {
      for (const p of this.players.values()) {
        if (!nextHost || p.joinedAt < nextHost.joinedAt) {
          nextHost = p;
        }
      }
    }
    if (nextHost) {
      nextHost.isHost = true;
      this.hostId = nextHost.sessionId;
      this.broadcast('host_changed', { hostId: nextHost.sessionId, hostName: nextHost.name });
    } else {
      this.hostId = null;
    }
  }

  setReady(sessionId, ready) {
    const player = this.players.get(sessionId);
    if (!player) return { ok: false, code: 'NOT_IN_ROOM', error: 'Player not in room' };
    if (this.status !== 'lobby') {
      return { ok: false, code: 'INVALID_ROOM_STATE', error: 'Can only toggle ready in lobby' };
    }
    if (typeof ready !== 'boolean') {
      return { ok: false, code: 'INVALID_READY', error: 'ready must be a boolean' };
    }

    player.ready = ready;
    this.broadcastState();
    return { ok: true, ready: player.ready };
  }

  updatePlayerState(sessionId, payload) {
    const player = this.players.get(sessionId);
    if (!player) return { ok: false, code: 'NOT_IN_ROOM', error: 'Player not in room' };
    if (this.status !== 'lobby') {
      return { ok: false, code: 'INVALID_ROOM_STATE', error: 'Cannot change car/profile after match starts' };
    }

    // Never allow client to overwrite authoritative fields (isHost, ready, sessionId, connected)
    const profRes = validatePlayerProfile({
      name: payload.name !== undefined ? payload.name : player.name,
      carIndex: payload.carIndex !== undefined ? payload.carIndex : player.carIndex,
      carName: payload.carName !== undefined ? payload.carName : player.carName,
      carClass: payload.carClass !== undefined ? payload.carClass : player.carClass,
      rp: payload.rp !== undefined ? payload.rp : player.rp,
      rankLabel: payload.rankLabel !== undefined ? payload.rankLabel : player.rankLabel
    });

    if (!profRes.valid) {
      return { ok: false, code: 'INVALID_PROFILE', error: profRes.error };
    }

    Object.assign(player, profRes.profile);
    this.broadcastState();
    return { ok: true, player: this._publicPlayer(player) };
  }

  updateSettings(sessionId, newSettings) {
    if (sessionId !== this.hostId) {
      return { ok: false, code: 'UNAUTHORIZED', error: 'Only the room host can update settings' };
    }
    if (this.status !== 'lobby') {
      return { ok: false, code: 'INVALID_ROOM_STATE', error: 'Settings can only be changed in lobby' };
    }
    const res = validateRoomSettings(newSettings, this.settings);
    if (!res.valid) {
      return { ok: false, code: 'INVALID_SETTINGS', error: res.errors.join(', ') };
    }
    this.settings = res.settings;
    this.broadcastState();
    return { ok: true, settings: { ...this.settings } };
  }

  kickPlayer(sessionId, targetSessionId) {
    if (sessionId !== this.hostId) {
      return { ok: false, code: 'UNAUTHORIZED', error: 'Only the room host can kick players' };
    }
    if (typeof targetSessionId !== 'string' || targetSessionId === sessionId) {
      return { ok: false, code: 'INVALID_TARGET', error: 'Invalid target player' };
    }
    if (!this.players.has(targetSessionId)) {
      return { ok: false, code: 'PLAYER_NOT_FOUND', error: 'Target player not found' };
    }

    const targetClient = this.clients.get(targetSessionId);
    if (targetClient) {
      targetClient.sendJson({ type: 'kicked', roomCode: this.roomCode, reason: 'Removed by host' });
      targetClient.roomCode = null;
      targetClient.sessionId = null;
    }
    this._removePlayerPermanently(targetSessionId, 'kicked');
    return { ok: true };
  }

  startMatch(sessionId) {
    if (sessionId !== this.hostId) {
      return { ok: false, code: 'UNAUTHORIZED', error: 'Only the room host can start the match' };
    }
    if (this.status !== 'lobby') {
      return { ok: false, code: 'INVALID_ROOM_STATE', error: 'Match already started' };
    }

    const connectedPlayers = Array.from(this.players.values()).filter((p) => p.connected);
    if (connectedPlayers.length === 0) {
      return { ok: false, code: 'NO_PLAYERS', error: 'No connected players' };
    }

    const unready = connectedPlayers.filter((p) => !p.ready);
    if (unready.length > 0) {
      return {
        ok: false,
        code: 'PLAYERS_NOT_READY',
        error: `Waiting for ${unready.length} player(s) to be ready`
      };
    }

    this.status = 'racing';
    this.broadcastState();
    this.broadcast('match_started', {
      roomCode: this.roomCode,
      settings: { ...this.settings },
      players: connectedPlayers.map((p) => this._publicPlayer(p)),
      startedAt: Date.now()
    });
    return { ok: true };
  }

  _publicPlayer(p) {
    return {
      sessionId: p.sessionId,
      name: p.name,
      carIndex: p.carIndex,
      carName: p.carName,
      carClass: p.carClass,
      rp: p.rp,
      rankLabel: p.rankLabel,
      ready: p.ready,
      isHost: p.isHost,
      connected: p.connected
    };
  }

  getStateSnapshot() {
    return {
      roomId: this.roomId,
      roomCode: this.roomCode,
      status: this.status,
      maxPlayers: this.maxClients,
      playerCount: this.players.size,
      hostId: this.hostId,
      settings: { ...this.settings },
      players: Array.from(this.players.values())
        .sort((a, b) => a.joinedAt - b.joinedAt)
        .map((p) => this._publicPlayer(p))
    };
  }

  getSummary() {
    const host = this.hostId ? this.players.get(this.hostId) : null;
    return {
      roomCode: this.roomCode,
      roomName: this.settings.roomName,
      status: this.status,
      mode: this.settings.mode,
      theme: this.settings.theme,
      laps: this.settings.laps,
      playerCount: this.players.size,
      maxPlayers: this.maxClients,
      hostName: host ? host.name : 'Host'
    };
  }

  broadcast(type, payload = {}, excludeSessionId = null) {
    const msg = { type, ...payload };
    for (const [sid, client] of this.clients.entries()) {
      if (excludeSessionId && sid === excludeSessionId) continue;
      client.sendJson(msg);
    }
  }

  broadcastState() {
    this.broadcast('room_state', { state: this.getStateSnapshot() });
  }

  dispose() {
    if (this.status === 'disposed') return;
    this.status = 'disposed';
    for (const timer of this.reconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.reconnectTimers.clear();
    this.clients.clear();
    this.players.clear();
    if (typeof this.onDispose === 'function') {
      this.onDispose(this.roomCode);
    }
  }
}

module.exports = { RaceRoom };
