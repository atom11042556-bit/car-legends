'use strict';

const crypto = require('node:crypto');
const EventEmitter = require('node:events');

const WS_MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function encodeFrame(opcode, payloadBuffer) {
  const payload = payloadBuffer || Buffer.alloc(0);
  const len = payload.length;
  let header;

  if (len < 126) {
    header = Buffer.alloc(2);
    header[0] = 0x80 | opcode;
    header[1] = len;
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }

  return Buffer.concat([header, payload]);
}

class WsClient extends EventEmitter {
  constructor(socket, maxPayloadBytes) {
    super();
    this.id = crypto.randomUUID();
    this.socket = socket;
    this.maxPayloadBytes = maxPayloadBytes;
    this.closed = false;
    this.isAlive = true;
    this.buffer = Buffer.alloc(0);
    this.roomCode = null;
    this.sessionId = null;

    socket.setNoDelay(true);
    socket.on('data', (chunk) => this._onData(chunk));
    socket.on('close', () => this._handleClose(1006, 'Connection closed'));
    socket.on('error', () => this._handleClose(1006, 'Socket error'));
  }

  sendJson(obj) {
    if (this.closed || this.socket.destroyed) return false;
    const text = JSON.stringify(obj);
    const frame = encodeFrame(0x1, Buffer.from(text, 'utf8'));
    try {
      this.socket.write(frame);
      return true;
    } catch (_) {
      return false;
    }
  }

  ping() {
    if (this.closed || this.socket.destroyed) return;
    try {
      this.socket.write(encodeFrame(0x9, Buffer.alloc(0)));
    } catch (_) {}
  }

  close(code = 1000, reason = '') {
    if (this.closed) return;
    this.closed = true;
    try {
      const reasonBuf = Buffer.from(String(reason).slice(0, 120), 'utf8');
      const payload = Buffer.alloc(2 + reasonBuf.length);
      payload.writeUInt16BE(code, 0);
      reasonBuf.copy(payload, 2);
      this.socket.write(encodeFrame(0x8, payload));
    } catch (_) {}
    try {
      this.socket.end();
    } catch (_) {}
    this.emit('close', code, reason);
  }

  _handleClose(code, reason) {
    if (this.closed) return;
    this.closed = true;
    this.emit('close', code, reason);
  }

  _onData(chunk) {
    if (this.closed) return;
    this.buffer = Buffer.concat([this.buffer, chunk]);
    if (this.buffer.length > this.maxPayloadBytes * 2) {
      this.close(1009, 'Message too large');
      return;
    }

    while (this.buffer.length >= 2) {
      const b0 = this.buffer[0];
      const b1 = this.buffer[1];
      const fin = (b0 & 0x80) !== 0;
      const opcode = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let offset = 2;

      if (!fin) {
        this.close(1003, 'Fragmented frames unsupported');
        return;
      }
      if (!masked) {
        this.close(1002, 'Client frames must be masked');
        return;
      }

      if (len === 126) {
        if (this.buffer.length < 4) return;
        len = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (len === 127) {
        if (this.buffer.length < 10) return;
        const bigLen = this.buffer.readBigUInt64BE(2);
        if (bigLen > BigInt(this.maxPayloadBytes)) {
          this.close(1009, 'Payload too large');
          return;
        }
        len = Number(bigLen);
        offset = 10;
      }

      if (len > this.maxPayloadBytes) {
        this.close(1009, 'Payload too large');
        return;
      }

      const totalLen = offset + 4 + len;
      if (this.buffer.length < totalLen) return;

      const maskKey = this.buffer.subarray(offset, offset + 4);
      const payload = Buffer.alloc(len);
      for (let i = 0; i < len; i++) {
        payload[i] = this.buffer[offset + 4 + i] ^ maskKey[i & 3];
      }
      this.buffer = this.buffer.subarray(totalLen);
      this.isAlive = true;

      if (opcode === 0x8) {
        const closeCode = payload.length >= 2 ? payload.readUInt16BE(0) : 1000;
        this._handleClose(closeCode, 'Client closed');
        return;
      }
      if (opcode === 0x9) {
        try {
          this.socket.write(encodeFrame(0xA, payload));
        } catch (_) {}
        continue;
      }
      if (opcode === 0xA) {
        this.isAlive = true;
        continue;
      }
      if (opcode === 0x1) {
        this.emit('message', payload.toString('utf8'));
      }
    }
  }
}

function attachWebSocketServer(httpServer, { maxPayloadBytes = 65536, onConnection }) {
  httpServer.on('upgrade', (req, socket, head) => {
    const upgradeHeader = String(req.headers.upgrade || '').toLowerCase();
    const wsKey = req.headers['sec-websocket-key'];
    if (upgradeHeader !== 'websocket' || !wsKey) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    const accept = crypto
      .createHash('sha1')
      .update(String(wsKey) + WS_MAGIC)
      .digest('base64');

    const headers = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '\r\n'
    ];
    socket.write(headers.join('\r\n'));

    const client = new WsClient(socket, maxPayloadBytes);
    if (head && head.length > 0) {
      client._onData(head);
    }
    onConnection(client, req);
  });
}

module.exports = { attachWebSocketServer, WsClient };
