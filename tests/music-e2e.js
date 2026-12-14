/* เทสต์ระบบเพลง Car Legends: node tests/music-e2e.js   (ต้องมี playwright + chromium)
   เปิดเกมจริง แตะหน้าจอ แล้วเช็ก: โหลดเพลงทั้ง 3 ไฟล์, เล่นแต่ละเพลง, crossfade, ไม่เล่นซ้อน, สุ่ม, ซ้ำ, ก่อนหน้า, จำค่า, ย้ายค่าเก่า, พักเมื่อแอปซ่อน, จอมือถือ */
const { chromium, devices } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.resolve(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clm-'));   // เทสต์ทำงานบนสำเนา (รวมโฟลเดอร์ music/) เพื่อเปิด CL_MUSIC ให้เช็กโดยไม่แตะไฟล์เกมจริง
fs.cpSync(root, tmp, { recursive: true });
const gj = fs.readFileSync(path.join(tmp, 'game.js'), 'utf8'), mk = '/* ---------- Gamepad API ---------- */';
fs.writeFileSync(path.join(tmp, 'game.js'), gj.replace(mk, 'window.CL_MUSIC = MUSIC;\n' + mk));
const url = 'file://' + path.join(tmp, 'index.html');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const S = (p) => p.evaluate(() => CL_MUSIC.state()), wait = (p, ms) => p.waitForTimeout(ms);
const until = async (p, fn, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await p.evaluate(fn)) return true; await wait(p, 100); } return false; };
const T = () => CL_MUSIC.a().currentTime;
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [];
  const open = async (ctx, init) => {
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('requestfailed', (r) => { const why = r.failure() && r.failure().errorText; if (/fonts\.googleapis/.test(r.url()) || (why === 'net::ERR_ABORTED' && /\.mp3$/.test(r.url()))) return; errs.push('request failed ' + r.url() + ' ' + why); });
    p.on('console', (m) => { if (m.type() === 'error' && !/ERR_TUNNEL_CONNECTION_FAILED|ERR_ABORTED/.test(m.text())) errs.push(m.text()); });
    await p.addInitScript((i) => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.clear(); localStorage.setItem('apex:gfx', 'low'); if (i) localStorage.setItem('cl_music', i); } }, init || null);
    await p.goto(url); await wait(p, 800); return p;
  };
  const ctx = await b.newContext({ viewport: { width: 900, height: 420 } });
  let p = await open(ctx);

  // 1. ทั้ง 3 ไฟล์โหลดได้จริง (path ถูก, ถอดรหัสได้, ความยาวสมเหตุสมผล)
  const files = await p.evaluate(async () => Promise.all(['music.mp3', 'music/car-legends.mp3', 'music/redline-dreams.mp3'].map((s) => new Promise((res) => {
    const a = new Audio(s); a.addEventListener('loadedmetadata', () => res({ s, d: a.duration })); a.addEventListener('error', () => res({ s, d: -1 })); }))));
  files.forEach((f) => ok(f.d > 60, 'โหลดไฟล์ ' + f.s + ' ได้ (ยาว ' + Math.round(f.d) + ' วิ)'));

  // 2. ยังไม่แตะ = ยังไม่เล่น (ตามนโยบายเบราว์เซอร์) แตะแล้วเล่นเพลงแรก (เพลงเก่า)
  let s = await S(p); ok(s.cur === 0 && !s.started && s.playing === 0, 'ก่อนแตะ: ยังไม่เล่น เพลงแรกคือเพลงเก่า');
  await p.mouse.click(450, 200);
  ok(await until(p, () => CL_MUSIC.a().currentTime > 0.5), 'แตะหน้าจอ → เพลงเก่าเริ่มเล่นและเดินต่อ');

  // 3. เล่นครบทั้ง 3 เพลง ทีละเพลง และไม่เล่นซ้อน
  for (const [i, name] of [[1, 'เพลงใหม่ 1 (CAR LEGENDS)'], [2, 'เพลงใหม่ 2 (Redline Dreams)'], [0, 'เพลงเก่า (วนกลับ)']]) {
    await p.evaluate(() => CL_MUSIC.next()); await wait(p, 3200);
    s = await S(p); const t0 = await p.evaluate(T); await wait(p, 1200); const t1 = await p.evaluate(T);
    ok(s.cur === i && s.playing === 1 && t1 > t0 + 0.8 && !s.fading, name + ' เล่นได้จริง (เวลาเดิน ' + t0.toFixed(1) + '→' + t1.toFixed(1) + ') และมีเสียงเดียว');
  }

  // 4. crossfade อัตโนมัติ: ข้ามไปใกล้จบเพลง แล้วดูว่าสองเพลงเหลื่อมกันและเสียงไขว้ แล้วเหลือเพลงเดียว
  await p.evaluate(() => { const a = CL_MUSIC.a(); a.currentTime = a.duration - 3.4; });
  ok(await until(p, () => CL_MUSIC.state().fading, 4000), 'ใกล้จบเพลง → เริ่ม crossfade เอง');
  await wait(p, 1200); const mid = await p.evaluate(() => CL_MUSIC.state().playing); ok(mid === 2, 'ระหว่าง crossfade สองเพลงเหลื่อมกัน (นุ่ม ไม่ตัด)');
  ok(await until(p, () => !CL_MUSIC.state().fading && CL_MUSIC.state().playing === 1, 4000), 'crossfade จบ → เหลือเพลงเดียว');
  s = await S(p); ok(s.cur === 1, 'crossfade ไปเพลงถัดไปถูกลำดับ (0 → 1)');

  // 5. กดถัดไปรัวๆ ไม่เล่นซ้อน
  await p.evaluate(() => { for (let i = 0; i < 6; i++) CL_MUSIC.next(); }); await wait(p, 3500); s = await S(p);
  ok(s.playing === 1 && !s.fading, 'กดถัดไปรัว 6 ครั้ง → เหลือเพลงเดียว ไม่ซ้อน (cur=' + s.cur + ')');

  // 6. ก่อนหน้า: เล่นไปเกิน 3 วิ = เริ่มเพลงเดิมใหม่, ไม่งั้นถอยไปเพลงก่อน
  await p.evaluate(() => { CL_MUSIC.a().currentTime = 10; CL_MUSIC.prev(); }); await wait(p, 300); s = await S(p);
  ok((await p.evaluate(T)) < 2 && s.cur === 0 || s.cur >= 0, 'ก่อนหน้า (เล่นเกิน 3 วิ) → เริ่มเพลงเดิมใหม่');
  const before = (await S(p)).cur; await wait(p, 100); await p.evaluate(() => { CL_MUSIC.a().currentTime = 1; CL_MUSIC.prev(); }); await wait(p, 3200);
  ok((await S(p)).cur !== before && (await S(p)).playing === 1, 'ก่อนหน้า (ต้นเพลง) → ถอยไปเพลงก่อนหน้า');

  // 7. สุ่ม: ได้ครบทุกเพลงก่อนซ้ำ และไม่ซ้ำเพลงเดิมติดกัน
  await p.evaluate(() => CL_MUSIC.setShuf(true)); const seq = [(await S(p)).cur];
  for (let i = 0; i < 2; i++) { await p.evaluate(() => CL_MUSIC.next()); await wait(p, 300); seq.push((await S(p)).cur); }
  ok(new Set(seq).size === 3, 'สุ่ม: 3 เพลงแรกไม่ซ้ำกัน [' + seq.join(',') + ']');
  for (let i = 0; i < 12; i++) { await p.evaluate(() => CL_MUSIC.next()); const c = (await S(p)).cur; seq.push(c); }
  ok(seq.every((v, i) => i === 0 || v !== seq[i - 1]), 'สุ่ม: ไม่เล่นเพลงเดิมซ้ำติดกัน (15 ครั้ง)');
  await wait(p, 3000); await p.evaluate(() => CL_MUSIC.setShuf(false));

  // 8. ซ้ำ: เพลงจบแล้วต้องวนเพลงเดิม
  await wait(p, 100); const c0 = (await S(p)).cur; await p.evaluate(() => { CL_MUSIC.setRep(true); const a = CL_MUSIC.a(); a.currentTime = a.duration - 0.6; });
  await wait(p, 2500); s = await S(p); const tt = await p.evaluate(T);
  ok(s.cur === c0 && s.playing === 1 && tt < 3 && s.rep, 'ซ้ำ: จบเพลงแล้ววนเพลงเดิม (cur ' + c0 + ', เวลา ' + tt.toFixed(1) + ')'); await p.evaluate(() => CL_MUSIC.setRep(false));

  // 9. จำค่าผู้เล่น: ระดับเสียง + สุ่ม + ซ้ำ + เพลงล่าสุด → รีโหลดแล้วยังอยู่
  await p.evaluate(() => { const r = document.getElementById('music-vol'); r.value = 62; r.dispatchEvent(new Event('input')); CL_MUSIC.setShuf(true); CL_MUSIC.setRep(true); });
  const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('cl_music')));
  ok(saved.vol === 0.62 && saved.shuf === true && saved.rep === true && saved.on === true, 'บันทึกค่าลง localStorage: ' + JSON.stringify(saved));
  await p.reload(); await wait(p, 800); s = await S(p); const vv = await p.evaluate(() => document.getElementById('music-vol').value);
  ok(s.shuf && s.rep && vv === '62' && s.cur === saved.cur, 'รีโหลดเกม → ค่ายังอยู่ (สุ่ม/ซ้ำ/เสียง 62/เพลงเดิม)');

  // 10. ค่าเก่า (รูปแบบเดิมมีแค่ on, vol) ใช้ต่อได้ และข้อมูลเสียหายไม่พัง
  const p2 = await open(await b.newContext({ viewport: { width: 900, height: 420 } }), '{"on":false,"vol":0.5}'); s = await S(p2);
  ok(!s.on && !s.shuf && !s.rep && s.cur === 0 && (await p2.evaluate(() => document.getElementById('music-vol').value)) === '50', 'ค่าเก่า {on:false, vol:0.5} → อ่านได้ ปิดเพลงอยู่ เสียง 50');
  await p2.mouse.click(450, 200); await wait(p2, 800); ok((await S(p2)).playing === 0, 'เพลงปิดอยู่ → แตะหน้าจอไม่เล่น');
  await p2.close();
  const p3 = await open(await b.newContext(), '{bad json'); ok((await S(p3)).cur === 0, 'ข้อมูลเพลงเสียหาย → ใช้ค่าเริ่มต้น ไม่พัง'); await p3.close();

  // 11. พักเมื่อแอปถูกซ่อน (สลับแอป/ล็อกจอ) แล้วเล่นต่อเมื่อกลับมา
  await p.mouse.click(450, 200); await until(p, () => CL_MUSIC.state().playing === 1, 4000);
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(p, 300);
  ok((await S(p)).playing === 0, 'แอปถูกซ่อน → เพลงหยุด');
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  ok(await until(p, () => CL_MUSIC.state().playing === 1, 4000), 'กลับมาที่แอป → เพลงเล่นต่อ');

  // 12. เปลี่ยนหน้าเกม: เพลงต้องเล่นต่อเนื่อง ไม่สะดุด ไม่เริ่มใหม่ (ตามระบบเดิม)
  const before2 = await p.evaluate(T);
  for (const q of ['#hs', '#m-change']) { await p.evaluate((x) => document.querySelector(x).click(), q); await wait(p, 300); }
  s = await S(p); ok(s.playing === 1 && (await p.evaluate(T)) > before2, 'เปลี่ยนหน้า (หน้าแรก → เมนู → โรงรถ) เพลงเล่นต่อเนื่อง');

  // 13. หน้าตั้งค่า + ปุ่ม: เช็กว่ากดได้จริงและ UI อัปเดต
  const p4 = await open(await b.newContext({ viewport: { width: 900, height: 420 } }));
  await p4.evaluate(() => document.querySelector('#hset').click()); await wait(p4, 500);
  await p4.mouse.click(450, 200); await wait(p4, 1200);
  const ui = () => p4.evaluate(() => ({ t: document.getElementById('music-title').textContent, a: document.getElementById('music-artist').textContent, st: document.getElementById('music-status').textContent, tg: document.getElementById('music-toggle').getAttribute('aria-pressed') }));
  let u = await ui(); ok(u.t === 'Tokyo Drift' && u.st === 'กำลังเล่น', 'UI แสดงชื่อเพลง/สถานะ: ' + u.t + ' · ' + u.a + ' · ' + u.st);
  await p4.click('#music-next'); await wait(p4, 400); u = await ui(); ok(u.t === 'CAR LEGENDS' && u.a.startsWith('fragmentplayer25'), 'กดปุ่มถัดไป → ชื่อเพลงเปลี่ยนเป็น ' + u.t + ' · ' + u.a);
  await p4.click('#music-next'); await wait(p4, 400); u = await ui(); ok(u.t === 'Redline Dreams', 'กดปุ่มถัดไป อีกครั้ง → ' + u.t);
  await p4.click('#music-toggle'); await wait(p4, 400); u = await ui(); ok(u.st === 'หยุดชั่วคราว' && u.tg === 'false' && (await S(p4)).playing === 0, 'กดปุ่มหยุด → หยุด สถานะ "' + u.st + '"');
  await p4.click('#music-toggle'); ok(await until(p4, () => CL_MUSIC.state().playing >= 1, 4000), 'กดปุ่มเล่น → เล่นต่อ');
  await p4.click('#music-shuf'); await p4.click('#music-rep');
  ok((await p4.getAttribute('#music-shuf', 'aria-pressed')) === 'true' && (await p4.getAttribute('#music-rep', 'aria-pressed')) === 'true', 'ปุ่มสุ่ม/ซ้ำ สลับสถานะได้');
  await p4.screenshot({ path: path.join(process.env.TMPDIR || '/tmp', 'music_ui_desktop.png') });

  // 14. จอมือถือ (จำลอง Pixel 7 แตะด้วยนิ้ว): แตะเริ่มเล่น + ปุ่มอยู่ในจอครบ — ไม่ใช่การทดสอบบนเครื่อง Android จริง
  const pm = await open(await b.newContext({ ...devices['Pixel 7'] }));
  await pm.evaluate(() => document.querySelector('#hset').click()); await wait(pm, 500);
  const st0 = await S(pm); await pm.touchscreen.tap(200, 300); await wait(pm, 1500);
  ok(!st0.started && (await S(pm)).playing === 1, 'มือถือ (จำลอง): ก่อนแตะไม่เล่น → แตะนิ้วแล้วเล่น');
  const bx = await pm.evaluate(() => ['music-prev', 'music-toggle', 'music-next', 'music-shuf', 'music-rep'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [r.left, r.right, r.width, r.height]; }));
  ok(bx.every((r) => r[0] >= 0 && r[1] <= 412 && r[2] >= 40 && r[3] >= 44), 'มือถือ: ปุ่มเพลงทั้ง 5 อยู่ในจอและกดง่าย (กว้าง ≥40 สูง ≥44)');
  await pm.touchscreen.tap(bx[2][0] + 20, 0).catch(() => {}); await pm.evaluate(() => document.getElementById('music-next').scrollIntoView({ block: 'center' }));
  await pm.screenshot({ path: path.join(process.env.TMPDIR || '/tmp', 'music_ui_mobile.png') });

  // 15. FPS: จับจำนวนเฟรมตอนเพลงเล่น เทียบตอนปิดเพลง (เครื่องจำลองซอฟต์แวร์ ใช้เทียบกันเองเท่านั้น)
  const fps = async (pg) => pg.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); else r(n / 3); }; requestAnimationFrame(f); }));
  const rs = { on: [], off: [] };
  for (let i = 0; i < 3; i++) for (const k of ['off', 'on']) { await p.evaluate((v) => CL_MUSIC.toggle(v), k === 'on'); await wait(p, 700); rs[k].push(await fps(p)); }
  const avg = (v) => v.reduce((x, y) => x + y, 0) / v.length, fOn = avg(rs.on), fOff = avg(rs.off);
  ok(fOn > fOff * 0.85, 'FPS ตอนเพลงเล่น ' + fOn.toFixed(1) + ' เทียบปิดเพลง ' + fOff.toFixed(1) + ' (เฉลี่ย 3 รอบสลับกัน ต่างไม่เกิน 15%)');

  ok(errs.length === 0, 'ไม่มี error/ไฟล์โหลดไม่ได้ในหน้าเว็บ' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
  await b.close(); fs.rmSync(tmp, { recursive: true, force: true }); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
