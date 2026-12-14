'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

function intEnv(name, fallback, min, max) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number.parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function createConfig(overrides = {}) {
  const rootDir = overrides.rootDir || path.resolve(__dirname, '..');
  if (!overrides.skipEnvFile) {
    loadEnvFile(path.join(rootDir, '.env'));
  }

  const secret =
    overrides.roomCodeSecret ||
    process.env.ROOM_CODE_SECRET ||
    crypto.randomBytes(32).toString('hex');

  return {
    rootDir,
    nodeEnv: overrides.nodeEnv || process.env.NODE_ENV || 'development',
    port: overrides.port !== undefined ? overrides.port : intEnv('PORT', 2567, 0, 65535),
    host: overrides.host || process.env.HOST || '0.0.0.0',
    corsOrigin: overrides.corsOrigin || process.env.CORS_ORIGIN || '*',
    maxPlayersPerRoom: overrides.maxPlayersPerRoom || intEnv('MAX_PLAYERS_PER_ROOM', 8, 2, 8),
    reconnectGraceMs: overrides.reconnectGraceMs !== undefined
      ? overrides.reconnectGraceMs
      : intEnv('RECONNECT_GRACE_MS', 30000, 1000, 120000),
    heartbeatIntervalMs: overrides.heartbeatIntervalMs !== undefined
      ? overrides.heartbeatIntervalMs
      : intEnv('HEARTBEAT_INTERVAL_MS', 15000, 1000, 60000),
    heartbeatTimeoutMs: overrides.heartbeatTimeoutMs !== undefined
      ? overrides.heartbeatTimeoutMs
      : intEnv('HEARTBEAT_TIMEOUT_MS', 35000, 2000, 180000),
    maxWsPayloadBytes: 64 * 1024,
    roomCodeSecret: secret
  };
}

module.exports = { createConfig, loadEnvFile };
