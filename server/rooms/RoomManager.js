'use strict';

const crypto = require('node:crypto');
const { RaceRoom } = require('./RaceRoom');
const { validateRoomCode } = require('../validation');

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

class RoomManager {
  constructor(config) {
    this.config = config;
    this.rooms = new Map();
  }

  _generateRoomCode() {
    for (let attempt = 0; attempt < 20; attempt++) {
      let code = '';
      const bytes = crypto.randomBytes(6);
      for (let i = 0; i < 6; i++) {
        code += CODE_CHARS[bytes[i] % CODE_CHARS.length];
      }
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  createRoom(client, { settings, profile }) {
    if (client.roomCode) {
      this.leaveRoom(client, { permanent: true });
    }

    const roomCode = this._generateRoomCode();
    const room = new RaceRoom({
      roomCode,
      config: this.config,
      onDispose: (code) => {
        this.rooms.delete(code);
      }
    });

    const createRes = room.onCreate(settings, profile);
    if (!createRes.ok) {
      room.dispose();
      return createRes;
    }

    this.rooms.set(roomCode, room);
    const joinRes = room.onJoin(client, profile);
    if (!joinRes.ok) {
      room.dispose();
      return joinRes;
    }

    return joinRes;
  }

  joinRoom(client, { roomCode, profile }) {
    const code = validateRoomCode(roomCode);
    if (!code) {
      return { ok: false, code: 'INVALID_ROOM_CODE', error: 'Invalid room code format' };
    }
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: `Room ${code} not found` };
    }

    if (client.roomCode && client.roomCode !== code) {
      this.leaveRoom(client, { permanent: true });
    }

    return room.onJoin(client, profile);
  }

  reconnectRoom(client, { roomCode, reconnectToken }) {
    const code = validateRoomCode(roomCode);
    if (!code) {
      return { ok: false, code: 'INVALID_ROOM_CODE', error: 'Invalid room code format' };
    }
    const room = this.rooms.get(code);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', error: `Room ${code} not found or expired` };
    }
    return room.onReconnect(client, reconnectToken);
  }

  leaveRoom(client, { permanent = true } = {}) {
    if (!client.roomCode || !client.sessionId) return { ok: false, code: 'NOT_IN_ROOM', error: 'Not in a room' };
    const room = this.rooms.get(client.roomCode);
    const sid = client.sessionId;
    if (permanent) {
      client.roomCode = null;
      client.sessionId = null;
    }
    if (room) {
      room.onLeave(sid, { permanent });
    }
    return { ok: true };
  }

  getRoomForClient(client) {
    if (!client.roomCode || !client.sessionId) return null;
    return this.rooms.get(client.roomCode) || null;
  }

  listPublicRooms() {
    const list = [];
    for (const room of this.rooms.values()) {
      if (room.status === 'lobby' && !room.settings.isPrivate && room.players.size > 0) {
        list.push(room.getSummary());
      }
    }
    return list;
  }

  getStats() {
    let connectedPlayers = 0;
    for (const room of this.rooms.values()) {
      connectedPlayers += room.clients.size;
    }
    return {
      activeRooms: this.rooms.size,
      connectedPlayers
    };
  }

  disposeAll() {
    for (const room of Array.from(this.rooms.values())) {
      room.dispose();
    }
    this.rooms.clear();
  }
}

module.exports = { RoomManager };
