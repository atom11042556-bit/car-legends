# CAR LEGENDS — Phase 3A: Server Foundation

โปรเจกต์เกมแข่งรถ 3 มิติ **CAR LEGENDS** พร้อมระบบเซิร์ฟเวอร์ Multiplayer พื้นฐาน (Phase 3A) สำหรับสร้างห้อง จับคู่ผู้เล่นสูงสุด 8 คน ซิงค์สถานะผู้เล่น จัดการ Host และรองรับการเชื่อมต่อใหม่ (Reconnection) โดยยังคงเล่นแบบออฟไลน์ได้ 100%

## โครงสร้างโปรเจกต์

- `index.html`, `style.css`, `game.js`, `cars.js`, `fsm.js`, `ranked.js`, `three.min.js` — ตัวเกมหลัก (Client)
- `net-client.js` — ตัวเชื่อม WebSocket ฝั่ง Client (`window.CL_NET`) พร้อม Auto-Reconnect
- `music.mp3`, `music/` — เพลงประกอบเกม
- `server/` — Backend Server (Node.js >= 18, Zero-Dependency WebSocket + HTTP Server สถาปัตยกรรมแบบ Room Lifecycle)
  - `server/index.js` — Entry point (HTTP Static + `/health` + `/api/rooms` + WebSocket Upgrade)
  - `server/config.js` — โหลด `.env` และตั้งค่าเซิร์ฟเวอร์
  - `server/ws.js` — WebSocket Server มาตรฐาน RFC 6455 พร้อม Heartbeat
  - `server/validation.js` — ตรวจสอบและทำความสะอาดข้อมูลจาก Client ทั้งหมดฝั่ง Server
  - `server/rooms/RaceRoom.js` — ห้องแข่ง (จำกัด 8 คน, Ready/Unready, Host Management, Reconnect Token)
  - `server/rooms/RoomManager.js` — จัดการห้องทั้งหมดและรายการห้องสาธารณะ
- `tests/` — ชุดทดสอบอัตโนมัติ (`ranked.test.js`, `server.test.js`, `smoke.js`, `ranked-e2e.js`, `music-e2e.js`)
- `render.yaml` — ไฟล์ตั้งค่า Deploy บน Render
- `.env.example` — ตัวอย่างตัวแปรสภาพแวดล้อม

## การรันและทดสอบบนเครื่อง (Local)

ต้องใช้ **Node.js เวอร์ชัน 18 ขึ้นไป**

```bash
# 1. คัดลอกไฟล์ตั้งค่า (ไม่บังคับสำหรับทดสอบในเครื่อง)
cp .env.example .env

# 2. รันเซิร์ฟเวอร์
npm start
# เซิร์ฟเวอร์จะเปิดที่ http://localhost:2567 และ ws://localhost:2567

# 3. ตรวจสอบ Health Check
curl http://localhost:2567/health

# 4. รันชุดทดสอบทั้งหมด (Unit + Backend Integration)
npm test
```

## วิธีอัปโหลดขึ้น GitHub จากมือถือ Android

### วิธีที่ 1: ใช้ Git บน Termux (แนะนำ — เร็วและอัปโหลดครบทุกโฟลเดอร์)
1. แตกไฟล์ ZIP นี้ลงในเครื่อง Android (เช่น `/sdcard/Download/CarLegends_Phase3A`)
2. เปิดแอป **Termux** แล้วรันคำสั่ง:
   ```bash
   pkg update && pkg install -y git
   termux-setup-storage
   cd /sdcard/Download/CarLegends_Phase3A
   git init
   git add .
   git commit -m "CAR LEGENDS Phase 3A: Server Foundation"
   git branch -M main
   git remote add origin https://github.com/<USERNAME>/<REPO_NAME>.git
   git push -u origin main
   ```
   *(เมื่อระบบถามรหัสผ่าน GitHub ให้ใช้ Personal Access Token แทนรหัสผ่านบัญชี)*

### วิธีที่ 2: อัปโหลดผ่านเบราว์เซอร์บน Android (ไม่ต้องใช้คำสั่ง)
1. แตกไฟล์ ZIP ไว้ในโฟลเดอร์เครื่อง
2. เปิด Chrome / เบราว์เซอร์ ไปที่ `https://github.com` → กด **New repository** (ตั้งชื่อเช่น `car-legends`)
3. ในหน้า Repository กด **uploading an existing file** (หรือเมนู **Add file → Upload files**)
4. เปิดโหมด **Desktop site** ใน Chrome เพื่อให้เลือกไฟล์/โฟลเดอร์ง่ายขึ้น แล้วลากหรือเลือกไฟล์ทั้งหมดจากโฟลเดอร์ที่แตกไว้ (ตรวจให้แน่ใจว่าไม่รวม `node_modules` และ `.env`)
5. กด **Commit changes**

## วิธี Deploy ขึ้น Render

1. สมัครและเข้าสู่ระบบ [Render](https://render.com) แล้วเชื่อมบัญชี GitHub
2. กด **New + → Blueprint** (แนะนำ) แล้วเลือก Repository ของคุณ:
   - Render จะอ่านไฟล์ `render.yaml` ให้อัตโนมัติ (`npm install` และ `npm start`, Health Check `/health`, และสร้าง `ROOM_CODE_SECRET` อัตโนมัติ)
3. หรือถ้าสร้างแบบ **New + → Web Service** ด้วยตนเอง:
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`
   - **Environment Variables:**
     - `NODE_ENV` = `production`
     - `MAX_PLAYERS_PER_ROOM` = `8`
     - `RECONNECT_GRACE_MS` = `30000`
     - `ROOM_CODE_SECRET` = (สุ่มค่าลับยาว ๆ ไว้ที่ Environment ของ Render)
4. เมื่อ Deploy เสร็จ สามารถเปิดลิงก์ `https://<your-app>.onrender.com` เพื่อเล่นเกมและเชื่อมต่อห้องออนไลน์ได้ทันที (Client จะใช้ `wss://<your-app>.onrender.com` อัตโนมัติ)
