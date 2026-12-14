/* Car Legends — Phase 3A Client Network Adapter (window.CL_NET)
   ใช้ WebSocket มาตรฐานของเบราว์เซอร์ เชื่อมต่อแบบไม่บังคับ (เกมออฟไลน์เล่นได้ปกติ 100%) */
(function (root) {
  'use strict';

  const WS_URL_KEY = 'apex:ws_url';
  const RECONNECT_KEY = 'apex:mp_reconnect';

  function defaultServerUrl() {
    try {
      const saved = localStorage.getItem(WS_URL_KEY);
      if (saved && /^wss?:\/\//i.test(saved)) return saved;
    } catch (_) {}
    if (root.location && (root.location.protocol === 'http:' || root.location.protocol === 'https:')) {
      const proto = root.location.protocol === 'https:' ? 'wss:' : 'ws:';
      return proto + '//' + root.location.host;
    }
    return 'ws://localhost:2567';
  }

  function createNetClient() {
    let ws = null;
    let url = defaultServerUrl();
    let status = 'offline'; // offline | connecting | connected | reconnecting | error
    let sessionId = null;
    let reconnectToken = null;
    let roomState = null;
    let publicRooms = [];
    let lastError = '';
    let manualDisconnect = false;
    let reconnectTimer = null;
    let pingTimer = null;
    const listeners = new Map();

    function emit(ev, data) {
      const set = listeners.get(ev);
      if (!set) return;
      for (const fn of set) {
        try { fn(data); } catch (_) {}
      }
    }

    function on(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, new Set());
      listeners.get(ev).add(fn);
      return () => {
        const set = listeners.get(ev);
        if (set) set.delete(fn);
      };
    }

    function saveReconnect() {
      try {
        if (roomState && roomState.roomCode && reconnectToken) {
          sessionStorage.setItem(RECONNECT_KEY, JSON.stringify({
            roomCode: roomState.roomCode,
            reconnectToken
          }));
        } else {
          sessionStorage.removeItem(RECONNECT_KEY);
        }
      } catch (_) {}
    }

    function loadReconnect() {
      try {
        const raw = sessionStorage.getItem(RECONNECT_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.roomCode && parsed.reconnectToken) return parsed;
      } catch (_) {}
      return null;
    }

    function setStatus(next, errMsg) {
      status = next;
      if (errMsg !== undefined) lastError = errMsg;
      emit('status', getSnapshot());
    }

    function send(obj) {
      if (!ws || ws.readyState !== 1) {
        setStatus(status, 'ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์');
        emit('error', { code: 'NOT_CONNECTED', error: 'ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์' });
        return false;
      }
      try {
        ws.send(JSON.stringify(obj));
        return true;
      } catch (e) {
        emit('error', { code: 'SEND_FAILED', error: e.message || 'ส่งข้อมูลไม่สำเร็จ' });
        return false;
      }
    }

    function clearTimers() {
      if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
      if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
    }

    function connect(targetUrl) {
      if (targetUrl) {
        const trimmed = String(targetUrl).trim();
        if (!/^wss?:\/\//i.test(trimmed)) {
          lastError = 'URL เซิร์ฟเวอร์ต้องขึ้นต้นด้วย ws:// หรือ wss://';
          setStatus('error', lastError);
          return false;
        }
        url = trimmed;
        try { localStorage.setItem(WS_URL_KEY, url); } catch (_) {}
      }

      if (ws && (ws.readyState === 0 || ws.readyState === 1)) {
        return true;
      }

      manualDisconnect = false;
      clearTimers();
      setStatus('connecting', '');

      try {
        ws = new WebSocket(url);
      } catch (e) {
        setStatus('error', e.message || 'ไม่สามารถสร้างการเชื่อมต่อ WebSocket ได้');
        return false;
      }

      ws.onopen = () => {
        lastError = '';
        setStatus('connected', '');
        pingTimer = setInterval(() => {
          if (ws && ws.readyState === 1) send({ type: 'ping' });
        }, 12000);

        const saved = loadReconnect();
        if (saved) {
          send({
            type: 'reconnect',
            roomCode: saved.roomCode,
            reconnectToken: saved.reconnectToken
          });
        } else {
          send({ type: 'list_rooms' });
        }
      };

      ws.onmessage = (event) => {
        let msg;
        try { msg = JSON.parse(event.data); } catch (_) { return; }
        if (!msg || typeof msg.type !== 'string') return;

        switch (msg.type) {
          case 'connected':
            emit('connected', msg);
            break;
          case 'rooms_list':
            publicRooms = Array.isArray(msg.rooms) ? msg.rooms : [];
            emit('rooms', publicRooms);
            break;
          case 'room_joined':
          case 'room_reconnected':
            sessionId = msg.sessionId || null;
            reconnectToken = msg.reconnectToken || null;
            roomState = msg.state || null;
            lastError = '';
            saveReconnect();
            emit('room', roomState);
            emit('status', getSnapshot());
            break;
          case 'room_state':
            roomState = msg.state || null;
            emit('room', roomState);
            emit('status', getSnapshot());
            break;
          case 'room_left':
            sessionId = null;
            reconnectToken = null;
            roomState = null;
            saveReconnect();
            emit('room', null);
            send({ type: 'list_rooms' });
            emit('status', getSnapshot());
            break;
          case 'kicked':
            sessionId = null;
            reconnectToken = null;
            roomState = null;
            saveReconnect();
            lastError = 'คุณถูกหัวหน้าห้องเชิญออกจากห้อง';
            emit('room', null);
            emit('error', { code: 'KICKED', error: lastError });
            emit('status', getSnapshot());
            break;
          case 'match_started':
            emit('match_started', msg);
            break;
          case 'error':
            if (msg.code === 'INVALID_RECONNECT_TOKEN' || msg.code === 'ROOM_NOT_FOUND') {
              reconnectToken = null;
              roomState = null;
              sessionId = null;
              saveReconnect();
            }
            lastError = msg.error || msg.code || 'เกิดข้อผิดพลาด';
            emit('error', msg);
            emit('status', getSnapshot());
            break;
          default:
            emit(msg.type, msg);
        }
      };

      ws.onclose = () => {
        clearTimers();
        ws = null;
        if (manualDisconnect) {
          setStatus('offline', '');
          return;
        }
        const saved = loadReconnect();
        if (saved) {
          setStatus('reconnecting', 'ขาดการเชื่อมต่อ กำลังพยายามเชื่อมต่อใหม่...');
          reconnectTimer = setTimeout(() => connect(url), 2500);
        } else {
          setStatus('offline', lastError || 'การเชื่อมต่อถูกปิด');
        }
      };

      ws.onerror = () => {
        lastError = 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบ URL หรือสถานะเซิร์ฟเวอร์';
        emit('status', getSnapshot());
      };

      return true;
    }

    function disconnect() {
      manualDisconnect = true;
      clearTimers();
      sessionId = null;
      reconnectToken = null;
      roomState = null;
      saveReconnect();
      if (ws) {
        try { ws.close(1000, 'User disconnected'); } catch (_) {}
        ws = null;
      }
      setStatus('offline', '');
      emit('room', null);
    }

    function getSnapshot() {
      return {
        url,
        status,
        sessionId,
        roomState,
        publicRooms,
        lastError
      };
    }

    return {
      connect,
      disconnect,
      on,
      getSnapshot,
      getUrl: () => url,
      listRooms: () => send({ type: 'list_rooms' }),
      createRoom: (settings, profile) => send({ type: 'create_room', settings, profile }),
      joinRoom: (roomCode, profile) => send({ type: 'join_room', roomCode, profile }),
      leaveRoom: () => send({ type: 'leave_room' }),
      setReady: (ready) => send({ type: 'set_ready', ready: Boolean(ready) }),
      updateState: (profile) => send({ type: 'update_state', profile }),
      updateSettings: (settings) => send({ type: 'update_settings', settings }),
      kickPlayer: (targetSessionId) => send({ type: 'kick_player', targetSessionId }),
      startMatch: () => send({ type: 'start_match' })
    };
  }

  root.CL_NET = createNetClient();
})(typeof window !== 'undefined' ? window : globalThis);
