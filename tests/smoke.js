/* เทสต์อัตโนมัติ Car Legends: node tests/smoke.js   (ต้อง npm i playwright และมี chromium)
   สคริปต์กดปุ่มจริงแล้วเช็กผล: ลำดับหน้าจอ, รถ WEC, แข่งจริงเดินหน้า, รั้วสนามจริงกันรถทะลุ, ไม่มี error */
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.resolve(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cl-'));
for (const f of fs.readdirSync(root)) if (fs.statSync(path.join(root, f)).isFile()) fs.copyFileSync(path.join(root, f), path.join(tmp, f));
const g = fs.readFileSync(path.join(tmp, 'game.js'), 'utf8'), k = 'function saveSel() {';   // สำเนาเทสต์เปิดตัวแปรภายในให้เช็ก (ไฟล์จริงไม่ถูกแตะ)
fs.writeFileSync(path.join(tmp, 'game.js'), g.replace(k, 'window.__d = { get tr() { return tr; }, get R() { return R; }, get field() { return field; } };\n' + k));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 900, height: 420 } }), errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.addInitScript(() => localStorage.setItem('apex:gfx', 'low')); await p.goto('file://' + tmp + '/index.html'); await p.waitForTimeout(1500);
  const click = async (s) => { await p.evaluate((q) => document.querySelector(q).click(), s); await p.waitForTimeout(250); }, st = () => p.evaluate(() => CL_FSM.get()), until = async (name, sec) => { for (let i = 0; i < sec * 2; i++) { if ((await st()) === name) return true; await p.waitForTimeout(500); } return false; };
  ok((await st()) === 'Home', 'เปิดเกมที่หน้าแรก');
  await click('#hs'); ok((await st()) === 'Menu', 'หน้าแรก → เมนู');
  await click('#m-change'); ok((await st()) === 'Garage', 'เมนู → โรงรถ');
  await click('#gback'); ok((await st()) === 'Menu', 'กลับจากโรงรถไปเมนู (ที่ที่เปิดมา)');
  ok((await p.evaluate(() => CL_CARS.filter((c) => c.t === 'wec').length)) === 3, 'มีรถ WEC 3 คัน');
  await click('#start'); ok((await st()) === 'Countdown', 'เริ่มแข่ง → นับถอยหลัง');
  await p.keyboard.press('p'); await p.waitForTimeout(250); ok((await st()) === 'Paused', 'กด P → พัก');
  await click('#p-set'); ok((await st()) === 'PausedSettings', 'พัก → ตั้งค่า');
  await click('#sback'); ok((await st()) === 'Paused', 'กลับจากตั้งค่า → พัก');
  await click('#p-resume'); ok((await st()) === 'Countdown', 'เล่นต่อ');
  ok(await until('Race', 40), 'นับถอยหลังจบ → แข่ง');
  const a = await p.evaluate(() => __d.field.map((q) => q.prog)); await p.waitForTimeout(6000);
  const d = await p.evaluate(() => __d.field.map((q) => q.prog)); ok(d.some((v, i) => v > a[i] + 20), 'รถบอทวิ่งเดินหน้า');
  await p.keyboard.press('p'); await p.waitForTimeout(250); await click('#p-quit'); ok((await st()) === 'Menu', 'ออกจากแข่ง → เมนู');
  await click('.opt[data-t=gp]'); await click('#start'); await until('Race', 40);   // สนามจริง: ปล่อยรถพุ่งเข้ากำแพง ต้องไม่ทะลุ
  const r = await p.evaluate(async () => { const { tr, R } = __d, i = Math.floor(tr.n * .5), q = tr.p[i]; R.x = q.x; R.y = q.y; R.last = i; R.h = Math.atan2(q.ty, q.tx) + .5; R.vx = Math.cos(R.h) * 300; R.vy = Math.sin(R.h) * 300; let m = 0;
    for (let k = 0; k < 30; k++) { await new Promise((r2) => setTimeout(r2, 60)); let bi = 0, bd = 1e18; for (let j = 0; j < tr.n; j++) { const dd = (R.x - tr.p[j].x) ** 2 + (R.y - tr.p[j].y) ** 2; if (dd < bd) { bd = dd; bi = j; } } const pp = tr.p[bi]; m = Math.max(m, Math.abs((R.x - pp.x) * -pp.ty + (R.y - pp.y) * pp.tx) - tr.wd[bi] / 2); }
    return m; });
  ok(r < 34, 'รถชนรั้วสนามจริงแล้วไม่ทะลุ (ห่างขอบถนนสูงสุด ' + Math.round(r) + ' < 34)');
  ok(errs.length === 0, 'ไม่มี error ในหน้าเว็บ' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
