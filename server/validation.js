'use strict';

const VALID_MODES = new Set(['ranked', 'quick']);
const VALID_THEMES = new Set(['random', 'road', 'rain', 'snow', 'xmas', 'rally', 'ice', 'gp']);
const VALID_TODS = new Set(['day', 'sunset', 'night']);
const CLASS_RE = /^[a-z][a-z0-9_-]{0,15}$/i;
const ROOM_CODE_RE = /^[A-Z0-9]{4,8}$/;
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f<>]/g;

function sanitizeText(value, fallback, maxLen) {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.replace(CONTROL_CHARS_RE, '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, maxLen);
}

function sanitizePlayerName(name) {
  return sanitizeText(name, 'Racer', 20);
}

function sanitizeRoomName(name) {
  return sanitizeText(name, 'Car Legends Room', 32);
}

function validateCarIndex(carIndex) {
  if (carIndex === undefined || carIndex === null) return 0;
  const n = Number(carIndex);
  if (!Number.isInteger(n) || n < 0 || n > 99) return null;
  return n;
}

function validateCarClass(cls) {
  if (cls === undefined || cls === null || cls === '') return 'sport';
  if (typeof cls !== 'string' || !CLASS_RE.test(cls.trim())) return null;
  return cls.trim().toLowerCase();
}

function validateCarName(name) {
  return sanitizeText(name, 'Stock Car', 32);
}

function validateRankLabel(label) {
  return sanitizeText(label, 'BRONZE III', 20);
}

function validateRp(rp) {
  if (rp === undefined || rp === null) return 0;
  const n = Number(rp);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(Math.floor(n), 999999);
}

function validateRoomCode(code) {
  if (typeof code !== 'string') return null;
  const norm = code.trim().toUpperCase();
  return ROOM_CODE_RE.test(norm) ? norm : null;
}

function validateRoomSettings(input, current = {}) {
  const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const errors = [];

  const next = {
    roomName: src.roomName !== undefined ? sanitizeRoomName(src.roomName) : (current.roomName || 'Car Legends Room'),
    mode: current.mode || 'ranked',
    theme: current.theme || 'road',
    tod: current.tod || 'day',
    laps: current.laps || 3,
    isPrivate: current.isPrivate !== undefined ? Boolean(current.isPrivate) : false
  };

  if (src.mode !== undefined) {
    if (typeof src.mode !== 'string' || !VALID_MODES.has(src.mode)) errors.push('Invalid mode');
    else next.mode = src.mode;
  }

  if (src.theme !== undefined) {
    if (typeof src.theme !== 'string' || !VALID_THEMES.has(src.theme)) errors.push('Invalid track theme');
    else next.theme = src.theme;
  }

  if (src.tod !== undefined) {
    if (typeof src.tod !== 'string' || !VALID_TODS.has(src.tod)) errors.push('Invalid time of day');
    else next.tod = src.tod;
  }

  if (src.laps !== undefined) {
    const laps = Number(src.laps);
    if (!Number.isInteger(laps) || laps < 1 || laps > 10) errors.push('Invalid laps (1-10)');
    else next.laps = laps;
  }

  if (src.isPrivate !== undefined) {
    if (typeof src.isPrivate !== 'boolean') errors.push('Invalid isPrivate flag');
    else next.isPrivate = src.isPrivate;
  }

  return { valid: errors.length === 0, errors, settings: next };
}

function validatePlayerProfile(input) {
  const src = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const carIndex = validateCarIndex(src.carIndex);
  const carClass = validateCarClass(src.carClass);
  if (carIndex === null) {
    return { valid: false, error: 'Invalid carIndex' };
  }
  if (carClass === null) {
    return { valid: false, error: 'Invalid carClass' };
  }
  return {
    valid: true,
    profile: {
      name: sanitizePlayerName(src.name),
      carIndex,
      carName: validateCarName(src.carName),
      carClass,
      rp: validateRp(src.rp),
      rankLabel: validateRankLabel(src.rankLabel)
    }
  };
}

module.exports = {
  VALID_MODES,
  VALID_THEMES,
  VALID_TODS,
  sanitizePlayerName,
  sanitizeRoomName,
  validateCarIndex,
  validateCarClass,
  validateRoomCode,
  validateRoomSettings,
  validatePlayerProfile
};
