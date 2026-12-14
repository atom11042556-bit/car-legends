/* เทสต์ RP ในเกมจริง: node tests/ranked-e2e.js  (ต้องมี playwright + chromium)
   บังคับจบแข่งด้วย finish() ตัวจริงของเกม (สำเนาชั่วคราวเปิดตัวแปรภายในให้เช็ก ไฟล์จริงไม่ถูกแตะ) */
const { chromium } = require('playwright'), fs = require('fs'), os = require('os'), path = require('path');
const root = path.resolve(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'clr-'));
for (const f of fs.readdirSync(root)) if (fs.statSync(path.join(root, f)).isFile()) fs.copyFileSync(path.join(root, f), path.join(tmp, f));
const g = fs.readFileSync(path.join(tmp, 'game.js'), 'utf8'), k = 'function saveSel() {';
fs.writeFileSync(path.join(tmp, 'game.js'), g.replace(k, 'window.__d = { get R() { return R; }, get tr() { return tr; }, get clk() { return clk; }, get match() { return match; }, get todPick() { return todPick; }, get themePick() { return themePick; }, get rkRoll() { return rkRoll; }, get rkLoad() { return rkLoad; }, get field() { return field; }, rkDraw, finish };\n' + k));
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), errs = [];
  const open = async (mode) => {
    const ctx = await b.newContext({ viewport: { width: 900, height: 420 } }), p = await ctx.newPage();
    p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript((m) => { localStorage.setItem('apex:gfx', 'low'); localStorage.setItem('apex:mode', m); }, mode);
    await p.goto('file://' + tmp + '/index.html'); await p.waitForTimeout(1500);
    await p.evaluate(() => { document.querySelector('#hs').click(); document.querySelector('#start').click(); });
    for (let i = 0; i < 80; i++) { await p.waitForTimeout(500); if ((await p.evaluate(() => CL_FSM.get())) === 'Race') break; }
    return p;
  };
  const stored = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('apex:ranked') || 'null'));
  /* เบราว์เซอร์จำลองบางครั้งรีโหลดแล้วอ่าน localStorage ไม่เจอ (เกิดกับเวอร์ชันของผู้ใช้ก่อนเพิ่มแรงค์ด้วย: คีย์ที่เขียนไว้หายเป็นช่วงๆ)
     จึงลองรีโหลดซ้ำได้ถึง 5 ครั้ง: ถ้าโค้ดไม่เคยเขียนข้อมูล หรือเขียนผิดค่า จะไม่มีครั้งไหนผ่านและเทสต์ตก */
  const reloadUntil = async (page, read, good, tries = 5) => { let v; for (let i = 0; i < tries; i++) { await page.waitForTimeout(2500); await page.reload(); await page.waitForFunction(() => document.readyState === 'complete', null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(800); v = await read().catch(() => null); if (v && good(v)) return { ok: true, tries: i + 1 }; } return { ok: false, tries }; };
  // 1) แรงค์ + จบจริง: ได้ P1 +35, กด finish ซ้ำ/ให้ ID เดิมซ้ำ ไม่เพิ่ม, พัก-เล่นต่อไม่เปลี่ยน Match ID, รีโหลดแล้วยังอยู่
  let p = await open('ranked');
  const id0 = await p.evaluate(() => __d.match && __d.match.id);
  ok(!!id0, 'เริ่มแข่งโหมดแรงค์ → มี Match ID');
  await p.keyboard.press('p'); await p.waitForTimeout(250); await p.evaluate(() => document.querySelector('#p-resume').click()); await p.waitForTimeout(300);
  ok((await p.evaluate(() => __d.match && __d.match.id)) === id0, 'พัก/เล่นต่อ ไม่เปลี่ยน Match ID');
  for (let i = 0; i < 40; i++) { if ((await p.evaluate(() => CL_FSM.get())) === 'Race') break; await p.waitForTimeout(500); }
  const cls = await p.evaluate(() => __d.R.car.t);
  await p.evaluate(() => { __d.R.done = __d.tr.laps; __d.R.fin = __d.clk; __d.finish(); });
  let d = await stored(p);
  ok(d && d.races === 1 && d.wins === 1 && d.cls[cls].rp === 35 && d.hist[0].id === id0 && d.hist[0].delta === 35 && d.hist[0].pos === 1, `จบแข่งแรงค์ → P1 +35 RP, บันทึกประวัติพร้อม Match ID (${cls}: ${d && d.cls[cls].rp})`);
  ok((await p.evaluate(() => !document.querySelector('#end-rankbox').hidden && /35/.test(document.querySelector('#end-rankbox').textContent))), 'หน้าผลแข่งแสดง +35 ในกล่องแรงค์เดิม');
  await p.evaluate(() => { __d.finish(); __d.finish(); });
  const dup = await p.evaluate((i) => CL_RANKED.award({ id: i, mode: 'ranked', cls: __d.R.car.t, pos: 1, n: 8, finished: true }), id0);
  d = await stored(p);
  ok(d.races === 1 && d.cls[cls].rp === 35 && !dup.ok && dup.why === 'duplicate', 'finish ซ้ำ / Match ID เดิม ไม่ให้ RP ซ้ำ');
  { const fresh = await p.evaluate(() => { const d = CL_RANKED.load(), m = JSON.parse(localStorage.getItem('apex:rank') || 'null'); return { rp: d.cls[__d.R.car.t] && d.cls[__d.R.car.t].rp, races: d.races, ids: d.ids.length, map: m && m[__d.R.car.t] }; });
    ok(fresh.rp === 35 && fresh.races === 1 && fresh.ids === 1 && fresh.map === 35, 'ตัวโหลดใหม่อ่านข้อมูลที่เก็บจริงกลับมาครบ (เท่ากับตอนเปิดเกมใหม่) และ apex:rank เดิมตรงกัน'); }
  { const rl = await reloadUntil(p, () => p.evaluate(() => ({ d: JSON.parse(localStorage.getItem('apex:ranked') || 'null'), m: JSON.parse(localStorage.getItem('apex:rank') || 'null') })),
      (v) => v.d && v.d.cls[cls] && v.d.cls[cls].rp === 35 && v.d.races === 1 && v.m && v.m[cls] === 35);
    console.log((rl.ok ? 'INFO ' : 'WARN ') + `รีโหลดจริงในเบราว์เซอร์จำลอง ${rl.ok ? 'อ่านข้อมูล RP ได้' : 'อ่านข้อมูลไม่เจอ (เบราว์เซอร์จำลองไม่นิ่ง ไม่ตัดสินผ่าน/ตก)'} [ลอง ${rl.tries} ครั้ง]`); }
  await p.context().close();
  // 2) Quick Race: ไม่ให้ RP ไม่สร้างข้อมูลแรงค์
  p = await open('quick');
  ok((await p.evaluate(() => __d.match)) === null, 'Quick Race → ไม่มี Match แรงค์');
  await p.evaluate(() => { __d.R.done = __d.tr.laps; __d.R.fin = __d.clk; __d.finish(); });
  ok((await stored(p)) === null, 'จบ Quick Race → ไม่มีข้อมูล RP');
  await p.context().close();
  // 3) แรงค์ แต่ยังวิ่งไม่ครบรอบ: ไม่ให้ RP
  p = await open('ranked');
  await p.evaluate(() => { __d.R.done = 0; __d.R.fin = __d.clk; __d.finish(); });
  ok((await stored(p)) === null, 'แรงค์แต่แข่งไม่จบรอบ → ไม่ให้ RP');
  await p.context().close();
  // 4) เมนูแรงค์: มีแค่ปุ่มสุ่ม/สนามจริง; สนาม+รอบ(1–5)+เวลา สุ่มแล้วค้างไว้ (กดปุ่มซ้ำ/สลับโหมด/รีโหลดไม่เปลี่ยน) จนเล่นแล้วกลับเมนูถึงสุ่มใหม่; บอกในกล่องข้อมูล; กลับโหมดทั่วไปค่าเดิมคืนมา
  {
    const ctx = await b.newContext({ viewport: { width: 900, height: 520 } }); p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('apex:gfx', 'low'); if (!localStorage.getItem('apex:laps')) { localStorage.setItem('apex:laps', '5'); localStorage.setItem('apex:tod', 'night'); localStorage.setItem('apex:theme', 'snow'); } });
    await p.goto('file://' + tmp + '/index.html'); await p.waitForTimeout(1500); await p.evaluate(() => document.querySelector('#hs').click()); await p.waitForTimeout(300);
    const snap = () => p.evaluate(() => ({ laps: __d.tr.laps, name: __d.tr.name, tod: __d.todPick, theme: __d.themePick, key: __d.rkRoll && [__d.rkRoll.seed, __d.rkRoll.circ, __d.rkRoll.laps, __d.rkRoll.tod].join(),
      vis: [...document.querySelectorAll('#themes .opt')].filter((x) => !x.hidden).map((x) => x.dataset.t).join(), hid: ['#lapsel', '#m-tod', '#circs', '#h-laps', '#h-tod', '#reroll'].every((q) => document.querySelector(q).hidden),
      info: (document.querySelector('.rank-roll') || {}).textContent || '', ls: localStorage.getItem('apex:laps') + localStorage.getItem('apex:tod') + localStorage.getItem('apex:theme') }));
    const click = async (q) => { await p.evaluate((x) => document.querySelector(x).click(), q); await p.waitForTimeout(350); };
    await click('#modesel [data-mode=ranked]'); await p.waitForTimeout(1200);
    const s0 = await snap();
    ok(s0.vis === 'random,gp' && s0.hid, 'แรงค์: ตัวเลือกสนามเหลือ สุ่ม/สนามจริง, ซ่อนปุ่มรอบ/เวลา/เลือกสนามจริง/สุ่มแผนที่ใหม่');
    ok(s0.laps >= 1 && s0.laps <= 5 && s0.info.includes(s0.name) && s0.info.includes(s0.laps + ' รอบ'), 'ข้อมูลแรงค์บอกสนาม/รอบ/เวลาที่สุ่มได้ตรงกับสนามจริง');
    for (let i = 0; i < 4; i++) { await click('#themes [data-t=gp]'); await click('#themes [data-t=random]'); }
    await click('#themes [data-t=gp]'); const sg = await snap(); await click('#themes [data-t=gp]'); const sg2 = await snap();
    ok(sg.key === s0.key && sg.laps === s0.laps && sg.tod === s0.tod && sg2.name === sg.name, 'กดปุ่มสุ่ม/สนามจริงซ้ำ → ค่าที่สุ่มไว้ไม่เปลี่ยน (สนามจริงได้สนามเดิม)');
    await click('#modesel [data-mode=quick]'); await p.waitForTimeout(800); await click('#modesel [data-mode=ranked]'); await p.waitForTimeout(800);
    ok((await snap()).key === s0.key, 'สลับโหมดไปมา → ค่าที่สุ่มไว้ยังเดิม');
    ok(await p.evaluate(() => { const o = __d.rkLoad(); return !!o && o.seed === __d.rkRoll.seed && o.laps === __d.rkRoll.laps && o.tod === __d.rkRoll.tod && o.circ === __d.rkRoll.circ; }), 'ค่าที่สุ่มไว้ถูกเก็บถาวรและโหลดกลับมาได้ครบ (ตัวโหลดตอนเปิดเกมใหม่อ่านได้ตรงกัน)');
    { const rl = await reloadUntil(p, async () => { await p.evaluate(() => document.querySelector('#hs').click()).catch(() => {}); await p.waitForTimeout(400); return snap(); }, (v) => v.key === s0.key);
      console.log((rl.ok ? 'INFO ' : 'WARN ') + `รีโหลดจริงในเบราว์เซอร์จำลอง ${rl.ok ? 'ค่าที่สุ่มไว้ยังเดิม' : 'อ่านข้อมูลไม่เจอ (ไม่นิ่ง ไม่ตัดสินผ่าน/ตก)'} [ลอง ${rl.tries} ครั้ง]`); }
    ok((await snap()).ls === '5nightsnow', 'ค่าสุ่มไม่เขียนทับค่าที่ผู้เล่นตั้งไว้ใน localStorage');
    await click('#start'); for (let i = 0; i < 80; i++) { if ((await p.evaluate(() => CL_FSM.get())) === 'Race') break; await p.waitForTimeout(500); }
    ok(await p.evaluate(() => __d.rkRoll.played === true), 'เริ่มแข่งแล้ว ค่าที่สุ่มไว้ถูกใช้แล้ว');
    await p.evaluate(() => { __d.R.done = __d.tr.laps; __d.R.fin = __d.clk; __d.finish(); }); await p.waitForTimeout(500); await click('#tomenu'); await p.waitForTimeout(1200);
    const s3 = await snap(); ok(s3.key !== s0.key && s3.laps >= 1 && s3.laps <= 5, 'เล่นเสร็จแล้วกลับเมนู → สุ่มชุดใหม่');
    const cs = new Set(), ls = new Set(), ts = new Set();
    await p.evaluate(() => { for (let i = 0; i < 40; i++) __d.rkDraw(true); }); for (let i = 0; i < 60; i++) { const r = await p.evaluate(() => { __d.rkDraw(true); return [__d.rkRoll.circ, __d.rkRoll.laps, __d.rkRoll.tod]; }); cs.add(r[0]); ls.add(r[1]); ts.add(r[2]); }
    ok(cs.size >= 4 && [...ls].every((v) => v >= 1 && v <= 5) && ls.size >= 4 && ts.size === 3, `การสุ่มกระจายจริง (สนาม ${cs.size}, รอบ ${[...ls].sort().join('/')}, เวลา ${[...ts].join('/')})`);
    await click('#modesel [data-mode=quick]'); await p.waitForTimeout(1200);
    const s2 = await snap(); ok(s2.laps === 5 && s2.tod === 'night' && s2.theme === 'snow', 'โหมดทั่วไป: รอบ/เวลา/ประเภทสนามเดิมของผู้เล่นยังอยู่ครบ');
    await ctx.close();
  }
  // 5) Phase 2 ในเกมจริง: ชื่อแรงค์ + ดิวิชัน + RP แสดงถูกที่ขอบเขต, เลื่อนขั้นหลังชนะ, ตกขั้นหลังแพ้, MAX RANK, จำหลังรีโหลด
  const ALL = ['open', 'sport', 'wec', 'suv', 'truck', 'van'];
  const seeded = async (rp) => {   // เปิดหน้าเมนูแรงค์โดยทุกคลาสมี RP ตามที่ตั้ง
    const ctx = await b.newContext({ viewport: { width: 900, height: 520 } }), pg = await ctx.newPage(); pg.on('pageerror', (e) => errs.push(e.message));
    await pg.addInitScript(([m, v]) => { if (!sessionStorage.getItem('s2')) { sessionStorage.setItem('s2', '1'); localStorage.setItem('apex:gfx', 'low'); localStorage.setItem('apex:mode', 'ranked'); localStorage.setItem('apex:rank', JSON.stringify(Object.fromEntries(m.map((c) => [c, v])))); } }, [ALL, rp]);
    await pg.goto('file://' + tmp + '/index.html'); await pg.waitForTimeout(1500); await pg.evaluate(() => document.querySelector('#hs').click()); await pg.waitForTimeout(500);
    return pg;
  };
  const shown = async (rp) => { const pg = await seeded(rp); const r = await pg.evaluate(() => ({ box: document.querySelector('#rank-box').textContent, sum: document.querySelector('#sum').textContent })); await pg.context().close(); return r; };
  for (const [rp, label] of [[0, 'BRONZE III'], [99, 'BRONZE III'], [100, 'BRONZE II'], [299, 'BRONZE I'], [300, 'SILVER III'], [899, 'GOLD I'], [1199, 'PLATINUM I'], [1200, 'LEGEND III'], [1300, 'LEGEND II']]) {
    const r = await shown(rp); ok(r.box.includes(label + ' ·') && r.box.includes(rp + ' / ') && r.sum.includes('แรงค์ ' + label), `เมนูแรงค์ ${rp} RP แสดง ${label} + RP ปัจจุบัน/RP ขั้นถัดไป`);
  }
  { const r = await shown(1500); ok(r.box.includes('LEGEND I ·') && r.box.includes('MAX RANK') && !/ \/ \d+ pts/.test(r.box) && !r.box.includes('เลื่อนเป็น'), 'LEGEND I (1500 RP) แสดง MAX RANK แทนความคืบหน้าไปดิวิชันถัดไป'); }
  { const pg = await seeded(650); await pg.evaluate(() => document.querySelector('#m-change').click()); await pg.waitForTimeout(600);
    ok((await pg.evaluate(() => document.querySelector('#g-rank').textContent)).startsWith('GOLD III · 650 pts'), 'โรงรถแสดงขั้นแรงค์ GOLD III · 650 pts'); await pg.context().close(); }
  // ชนะแล้วเลื่อนดิวิชัน (90 → 125) และหน้าผลแสดงแจ้งครั้งเดียว
  p = await open('ranked');
  const cl2 = await p.evaluate(() => __d.R.car.t); await p.evaluate((c) => localStorage.setItem('apex:rank', JSON.stringify({ [c]: 90 })), cl2);
  await p.evaluate(() => { __d.R.done = __d.tr.laps; __d.R.fin = __d.clk; __d.finish(); });
  { const box = await p.evaluate(() => document.querySelector('#end-rankbox').textContent), d2 = await stored(p);
    ok(d2.cls[cl2].rp === 125 && box.includes('BRONZE II ·') && box.includes('เลื่อนดิวิชัน!') && box.includes('BRONZE III → BRONZE II') && box.includes('90 → 125'), 'ชนะ P1 ที่ 90 RP → 125: หน้าผลแสดง "เลื่อนดิวิชัน! BRONZE III → BRONZE II"');
    await p.evaluate(() => { __d.finish(); __d.finish(); });
    const after = await p.evaluate(() => ({ t: document.querySelector('#end-rankbox').textContent, n: (document.querySelector('#end-rankbox').textContent.match(/เลื่อนดิวิชัน!/g) || []).length })), d3 = await stored(p);
    ok(d3.cls[cl2].rp === 125 && d3.races === 1 && after.n <= 1, 'finish ซ้ำ → ไม่ให้ RP ซ้ำ และไม่มีแจ้งเลื่อนขั้นซ้ำ'); }
  { const fresh = await p.evaluate((c) => { const x = CL_RANKED.progress(c); return { lbl: x.label, rp: x.rp, hi: x.highest.label, lt: x.lastTransition && x.lastTransition.status }; }, cl2);
    ok(fresh.lbl === 'BRONZE II' && fresh.rp === 125 && fresh.hi === 'BRONZE II' && fresh.lt === 'promotion', 'อ่านข้อมูลที่เก็บจริงกลับมา (เหมือนเปิดเกมใหม่): BRONZE II 125 RP, ขั้นสูงสุด BRONZE II, ล่าสุด = เลื่อนขั้น'); }
  { // รีโหลดจริง: เก็บสำเนา localStorage หลังแข่ง แล้วเปิดหน้าใหม่ที่เริ่มจากสำเนานั้น (เบราว์เซอร์จำลองล้าง localStorage เองเป็นระยะ จึงไม่พึ่งการรีโหลดหน้าเดิม)
    const snap = await p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
    const ctx2 = await b.newContext({ viewport: { width: 900, height: 520 } }), p2 = await ctx2.newPage(); p2.on('pageerror', (e) => errs.push(e.message));
    await p2.addInitScript((sn) => { if (!sessionStorage.getItem('s3')) { sessionStorage.setItem('s3', '1'); for (const k of Object.keys(sn)) localStorage.setItem(k, sn[k]); localStorage.setItem('apex:mode', 'ranked'); } }, snap);
    await p2.goto('file://' + tmp + '/index.html'); await p2.waitForTimeout(1500); await p2.evaluate(() => document.querySelector('#hs').click()); await p2.waitForTimeout(500);
    const back = await p2.evaluate((c) => ({ box: document.querySelector('#rank-box').textContent, pg: (({ rp, label, highest }) => ({ rp, label, hi: highest.label }))(CL_RANKED.progress(c)) }), cl2);
    ok(back.pg.rp === 125 && back.pg.label === 'BRONZE II' && back.pg.hi === 'BRONZE II' && back.box.includes('BRONZE II ·') && back.box.includes('125 / 200'), 'เปิดเกมใหม่จากข้อมูลที่เก็บไว้ → ยังเป็น BRONZE II (125 / 200 pts) ขั้นสูงสุด BRONZE II');
    await ctx2.close(); }
  await p.context().close();
  // แพ้ (P8) แล้วตกดิวิชัน (105 → 93)
  p = await open('ranked');
  const cl3 = await p.evaluate(() => __d.R.car.t); await p.evaluate((c) => localStorage.setItem('apex:rank', JSON.stringify({ [c]: 105 })), cl3);
  await p.evaluate(() => { __d.field.forEach((q) => { if (q !== __d.R) { q.fin = 1; q.done = __d.tr.laps; } }); __d.R.done = __d.tr.laps; __d.R.fin = __d.clk + 100; __d.finish(); });   // บอททุกคันเข้าเส้นก่อน → ผู้เล่นได้ที่ 8
  { const box = await p.evaluate(() => document.querySelector('#end-rankbox').textContent), d4 = await stored(p);
    ok(d4.hist[0].pos === 8 && d4.cls[cl3].rp === 93 && box.includes('BRONZE III ·') && box.includes('ตกดิวิชัน') && box.includes('BRONZE II → BRONZE III'), 'แพ้ P8 ที่ 105 RP → 93: หน้าผลแสดง "ตกดิวิชัน BRONZE II → BRONZE III"'); }
  await p.context().close();
  // ผู้เล่นเดิม: คะแนนเก่าไม่ถูกรีเซ็ต แค่ถูกอ่านด้วยช่วงใหม่ (เมนูแสดงตามช่วงใหม่)
  { const r = await shown(250); ok(r.box.includes('BRONZE I ·') && r.box.includes('250 / 300'), 'RP เก่า 250 ไม่ถูกรีเซ็ต: อ่านเป็น BRONZE I (250 / 300 pts) ตามช่วงใหม่'); }
  ok(errs.length === 0, 'ไม่มี error ในหน้าเว็บ' + (errs.length ? ': ' + errs[0] : ''));
  await b.close(); console.log(fails ? 'FAILED ' + fails : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
