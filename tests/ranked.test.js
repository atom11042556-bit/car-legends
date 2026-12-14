/* หน่วยทดสอบ RP (ไม่ต้องใช้เบราว์เซอร์): node tests/ranked.test.js */
const { create, points, RP_TABLE, rankInfo, transition, TIERS } = require('../ranked.js');
let bad = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) bad++; };
const mem = () => { const o = {}; return { getItem: (k) => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = String(v); }, o }; };
const win = (ls, id, pos, extra) => create(ls).award(Object.assign({ id, mode: 'ranked', cls: 'sport', pos, n: 8, finished: true }, extra));
// ตั้งต้น 100 RP เพื่อให้ค่าติดลบมองเห็นได้ (RP ไม่ต่ำกว่า 0)
const fresh = () => { const ls = mem(); ls.setItem('apex:rank', JSON.stringify({ sport: 100 })); return ls; };
[[1, 35], [2, 25], [5, 6], [6, 0], [8, -12]].forEach(([p, d], i) => {
  const ls = fresh(), r = win(ls, 'id' + p, p);
  ok(r.ok && r.delta === d && r.next === 100 + d, `${i + 1}. P${p} ได้ ${d >= 0 ? '+' : ''}${d} RP (100 → ${r.next})`);
});
{ const ls = fresh(), r = create(ls).award({ id: 'q1', mode: 'quick', cls: 'sport', pos: 1, n: 8, finished: true });
  ok(!r.ok && r.why === 'not-ranked' && ls.getItem('apex:ranked') === null, '6. Quick Race ไม่ให้ RP และไม่เขียนข้อมูล'); }
{ const ls = fresh(), r = win(ls, 'u1', 1, { finished: false });
  ok(!r.ok && r.why === 'unfinished' && JSON.parse(ls.getItem('apex:rank')).sport === 100, '7. แข่งไม่จบ ไม่ให้ RP'); }
{ const ls = fresh(), a = win(ls, 'dup', 1), b = win(ls, 'dup', 1), c = win(ls, 'dup', 1);
  const d = JSON.parse(ls.getItem('apex:ranked'));
  ok(a.ok && !b.ok && b.why === 'duplicate' && !c.ok && d.cls.sport.rp === 135 && d.races === 1, '8. Match ID เดิมให้ RP ซ้ำไม่ได้ (135 RP, 1 แมตช์)'); }
{ const ls = fresh(); win(ls, 'a', 1); win(ls, 'b', 3); win(ls, 'c', 8);
  const d = create(ls).load();   // 9. "รีโหลด" = สร้างอินสแตนซ์ใหม่จาก localStorage เดิม
  ok(d.cls.sport.rp === 100 + 35 + 18 - 12 && d.races === 3 && d.wins === 1 && d.podiums === 2 && d.cls.sport.best === 153 && d.hist.length === 3 && d.ids.length === 3,
    `9. หลังรีโหลดข้อมูลยังอยู่ (RP ${d.cls.sport.rp}, สูงสุด ${d.cls.sport.best}, แข่ง ${d.races}, ชนะ ${d.wins}, โพเดียม ${d.podiums})`);
  ok(JSON.parse(ls.getItem('apex:rank')).sport === 141, '9b. คีย์ apex:rank เดิมถูกเขียนตาม (ขั้นแรงค์/AI เดิมใช้ต่อได้)'); }
// ขอบเขตและความทนทาน
ok([[1, 2, 35], [2, 2, -12], [1, 4, 35], [4, 4, -12], [3, 16, 18]].every(([p, n, d]) => points(p, n) === d || (n === 16 && points(p, n) === 25)), 'สนามขนาดอื่นไม่ล้ม (2/4/16 คัน)');
ok([[0, 8], [9, 8], [1, 1], [1.5, 8], [NaN, 8], ['1', 8], [1, undefined]].every(([p, n]) => points(p, n) === null), 'อันดับ/จำนวนผิดปกติ → ไม่ให้คะแนน');
for (const bad1 of ['{', 'null', '[]', '"x"', '{"cls":{"__proto__":{"rp":9}},"races":"abc","hist":5,"ids":[1,"ok"]}']) {
  const ls = mem(); ls.setItem('apex:ranked', bad1); const d = create(ls).load();
  ok(d.races === 0 && Object.keys(d.cls).length === 0 && d.hist.length === 0 && ({}).rp === undefined, 'ข้อมูลพัง ' + bad1.slice(0, 18) + ' → ค่าเริ่มต้น ไม่พัง');
}
{ const ls = mem(); ls.setItem('apex:rank', JSON.stringify({ wec: 120, junk: 'x' })); ls.setItem('other', 'keep');
  const r = win(ls, 'mg', 2, { cls: 'wec' }); const d = create(ls).load();
  ok(r.prev === 120 && r.next === 145 && d.cls.junk === undefined && ls.getItem('other') === 'keep', 'ย้ายคะแนนจากระบบเดิมครบ ไม่แตะคีย์อื่น (120 → 145)'); }
{ const ls = mem(); let n = 0; for (let i = 0; i < 400; i++) { create(ls).award({ id: 'x' + i, mode: 'ranked', cls: 'open', pos: 1 + (i % 8), n: 8, finished: true }); n++; }
  const d = create(ls).load(); ok(d.ids.length === 300 && d.hist.length === 50 && d.races === 400, 'ประวัติเก็บ 50 แมตช์, Match ID เก็บ 300 (ไม่บวม)'); }
{ const ls = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } }; const r = create(ls).award({ id: 's', mode: 'ranked', cls: 'open', pos: 1, n: 8, finished: true });
  ok(!r.ok && r.why === 'save-failed', 'localStorage ใช้ไม่ได้ → ไม่ให้ RP และไม่ล้ม'); }

/* ===== Phase 2: แรงค์ 5 x ดิวิชัน 3 (คำนวณจาก RP) ===== */
[[0, 'BRONZE III'], [99, 'BRONZE III'], [100, 'BRONZE II'], [199, 'BRONZE II'], [200, 'BRONZE I'], [299, 'BRONZE I'], [300, 'SILVER III'], [400, 'SILVER II'], [500, 'SILVER I'], [599, 'SILVER I'],
 [600, 'GOLD III'], [700, 'GOLD II'], [800, 'GOLD I'], [899, 'GOLD I'], [900, 'PLATINUM III'], [1000, 'PLATINUM II'], [1100, 'PLATINUM I'], [1199, 'PLATINUM I'],
 [1200, 'LEGEND III'], [1299, 'LEGEND III'], [1300, 'LEGEND II'], [1399, 'LEGEND II'], [1400, 'LEGEND I']].forEach(([rp, label]) => ok(rankInfo(rp).label === label, `P2 ขอบเขต ${rp} = ${label}`));
ok(TIERS.length === 15 && TIERS.every((t, i) => t.min === i * 100 && (i === 14 ? t.max === null : t.max === i * 100 + 99)), 'P2 มี 15 ดิวิชัน ช่วงละ 100 RP ตรงตามสเปก (LEGEND I ไม่มีเพดาน)');
ok(rankInfo(-1).rp === 0 && rankInfo(-1).label === 'BRONZE III' && rankInfo(-99999).label === 'BRONZE III', 'P2 RP ติดลบถูกปรับเป็น 0 (BRONZE III)');
ok(rankInfo(1e9).label === 'LEGEND I' && rankInfo(Number.MAX_SAFE_INTEGER).label === 'LEGEND I' && rankInfo(Infinity).isMax && rankInfo(1e9).max === null, 'P2 RP สูงมาก ๆ ยังเป็น LEGEND I ไม่มีเพดาน');
ok([NaN, undefined, null, '', 'abc', {}].every((v) => rankInfo(v).rp === 0 && rankInfo(v).label === 'BRONZE III') && rankInfo('150').label === 'BRONZE II' && rankInfo(99.9).label === 'BRONZE III', 'P2 ค่าผิดปกติไม่ล้ม และทศนิยมไม่ข้ามขอบ (99.9 ยังเป็น BRONZE III)');
{ const a = rankInfo(150), b = rankInfo(99), c = rankInfo(1400), d = rankInfo(1250);
  ok(a.min === 100 && a.max === 199 && a.nextAt === 200 && a.nextLabel === 'BRONZE I' && a.toNext === 50 && a.pct === 50 && a.progressLabel === '50/100', 'P2 ข้อมูลความคืบหน้า 150 RP: ถัดไป BRONZE I ที่ 200, เหลือ 50, 50%');
  ok(b.pct === 99 && b.toNext === 1 && rankInfo(100).pct === 0, 'P2 ขอบเขต 99 → 99% (เหลือ 1) และ 100 → 0% ของดิวิชันใหม่');
  ok(c.isMax && c.nextAt === null && c.nextLabel === null && c.toNext === 0 && c.pct === 100 && c.progressLabel === 'MAX RANK' && !d.isMax && d.nextLabel === 'LEGEND II', 'P2 LEGEND I แสดง MAX RANK ไม่มีดิวิชันถัดไป'); }
{ const t = transition(95, 105), u = transition(105, 95), v = transition(110, 190), w = transition(299, 300), x = transition(1399, 1400), y = transition(1400, 1500), z = transition(0, 0);
  ok(t.status === 'promotion' && t.promoted && !t.rankChanged && t.from.label === 'BRONZE III' && t.to.label === 'BRONZE II' && t.steps === 1, 'P2 95 → 105 = เลื่อนดิวิชัน (BRONZE III → II)');
  ok(u.status === 'demotion' && u.demoted && !u.rankChanged && u.steps === -1, 'P2 105 → 95 = ตกดิวิชัน');
  ok(v.status === 'unchanged' && !v.promoted && !v.demoted && v.steps === 0, 'P2 110 → 190 = ดิวิชันเดิม ไม่แจ้งเลื่อน');
  ok(w.promoted && w.rankChanged && w.to.label === 'SILVER III', 'P2 299 → 300 = เลื่อนข้ามแรงค์หลัก (BRONZE I → SILVER III)');
  ok(x.promoted && x.to.isMax && y.status === 'unchanged' && z.status === 'unchanged', 'P2 ถึง LEGEND I เลื่อนได้ และเกินนั้นไม่เลื่อนอีก'); }
{ // ชนะแล้วเลื่อนขั้น / แพ้แล้วตกขั้น ผ่าน award() จริง
  const ls = mem(); ls.setItem('apex:rank', JSON.stringify({ sport: 90 })); const r = win(ls, 'p1', 1);
  ok(r.ok && r.prev === 90 && r.next === 125 && r.transition.promoted && r.transition.to.label === 'BRONZE II' && r.rank.label === 'BRONZE II', 'P2 ชนะ P1 ที่ 90 RP → 125 เลื่อนเป็น BRONZE II (award ส่ง transition)');
  const l = mem(); l.setItem('apex:rank', JSON.stringify({ sport: 105 })); const d = win(l, 'p8', 8);
  ok(d.ok && d.next === 93 && d.transition.demoted && d.transition.from.label === 'BRONZE II' && d.transition.to.label === 'BRONZE III', 'P2 แพ้ P8 ที่ 105 RP → 93 ตกเป็น BRONZE III');
  const z = mem(); z.setItem('apex:rank', JSON.stringify({ sport: 5 })); const q = win(z, 'p8z', 8);
  ok(q.ok && q.next === 0 && q.delta === -5 && q.rank.label === 'BRONZE III' && !q.transition.demoted, 'P2 แพ้แล้ว RP ไม่ต่ำกว่า 0 (5 → 0) และไม่ตกต่ำกว่า BRONZE III');
  const dup = win(ls, 'p1', 1); ok(!dup.ok && dup.why === 'duplicate' && dup.transition === undefined && create(ls).load().cls.sport.rp === 125, 'P2 Match ID ซ้ำ: ไม่ให้ RP และไม่มี transition (ไม่แจ้งเลื่อนขั้นซ้ำ)');
  const nr = win(ls, 'q1', 1, { mode: 'quick' }); ok(!nr.ok && nr.rank === undefined, 'P2 Quick Race ไม่มีผลเลื่อนขั้น');
  ok(!('rank' in create(ls).load().hist[0]) && !('transition' in create(ls).load().hist[0]) && create(ls).load().v === 1, 'P2 ไม่เก็บขั้นแรงค์ลงข้อมูลถาวร (คำนวณจาก RP) และรูปแบบข้อมูลยังเป็น v1'); }
{ // เลื่อนข้ามแรงค์หลักผ่านการแข่งหลายแมตช์ + จำค่าหลังรีโหลด + ขั้นสูงสุดที่เคยถึง
  const ls = mem(); ls.setItem('apex:rank', JSON.stringify({ wec: 285 })); const a = win(ls, 'w1', 1, { cls: 'wec' }), b = win(ls, 'w2', 8, { cls: 'wec' });
  ok(a.next === 320 && a.transition.rankChanged && a.rank.label === 'SILVER III' && b.next === 308 && b.transition.status === 'unchanged', 'P2 285 → 320 เลื่อน SILVER III แล้วแพ้ → 308 ยังอยู่ SILVER III');
  for (let i = 0; i < 4; i++) win(ls, 'w' + (3 + i), 8, { cls: 'wec' });   // 308 - 48 = 260 → ตกกลับ BRONZE I
  const pg = create(ls).progress('wec');   // "รีโหลด" = อินสแตนซ์ใหม่
  ok(pg.rp === 260 && pg.label === 'BRONZE I' && pg.highest.label === 'SILVER III' && pg.highest.rp === 320, 'P2 ตกกลับ BRONZE I (260) แต่ขั้นสูงสุดที่เคยถึงยังจำเป็น SILVER III (320)');
  ok(pg.lastTransition && pg.lastTransition.matchId === 'w6' && pg.lastTransition.status === 'unchanged', 'P2 progress() ให้ผลแมตช์ล่าสุดพร้อม Match ID ไว้ให้ UI กันแจ้งซ้ำ');
  const e = create(mem()).progress('open'); ok(e.rp === 0 && e.label === 'BRONZE III' && e.highest.label === 'BRONZE III' && e.lastTransition === null, 'P2 คลาสที่ไม่เคยแข่ง → BRONZE III 0 RP');
  const top = mem(); top.setItem('apex:rank', JSON.stringify({ sport: 1350 })); const t1 = win(top, 't1', 1), t2 = win(top, 't2', 1), tp = create(top).progress('sport');
  ok(t1.rank.label === 'LEGEND II' && t2.rank.label === 'LEGEND I' && t2.transition.promoted && tp.isMax && tp.progressLabel === 'MAX RANK' && tp.rp === 1420, 'P2 ไต่ 1350 → 1385 (LEGEND II) → 1420 ถึง LEGEND I แสดง MAX RANK'); }
{ // ย้ายข้อมูลเก่า: คะแนนเดิมไม่ถูกรีเซ็ต แค่ถูกอ่านเป็นขั้นใหม่
  const ls = mem(); ls.setItem('apex:rank', JSON.stringify({ sport: 250, open: 700 })); const p = create(ls).progress('sport'), o = create(ls).progress('open');
  ok(p.rp === 250 && p.label === 'BRONZE I' && o.rp === 700 && o.label === 'GOLD II', 'P2 RP เดิมของผู้เล่นไม่ถูกรีเซ็ต (250 = BRONZE I, 700 = GOLD II ตามช่วงใหม่)'); }
console.log(bad ? 'FAILED ' + bad : 'ALL PASSED'); process.exit(bad ? 1 : 0);
