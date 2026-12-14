/* =====================================================================
   cars.js  -  ข้อมูลรถ + โมเดล 3 มิติของรถทุกคัน (แยกจาก game.js)
   - window.CL_CARS      รายชื่อรถและสเปก
   - window.CL_makeCar   สร้างโมเดลรถ (ใส่รถคันใหม่ได้ที่ switch (cr.n) ด้านล่าง)
   ต้องโหลดหลัง three.min.js และก่อน game.js
   ===================================================================== */
(function () {
'use strict';
window.CL_CARS = /* Balanced on purpose: every car costs about the same "points", so a car that is strong somewhere is weak somewhere else.
   Tuned with full AI races over road / rain / snow / gravel / ice tracks (median finish time, weighted by how often each
   track type comes up): every car lands within about 2% of the others on average, while each wins on its own terrain.
   off = gravel and grass, ice = snow and ice, mass = how hard it shoves others in a crash. */
[
  { n: 'FORMULA', c: '#e8452c', a: '#ffd23f', t: 'open', L: 44, W: 20, top: 600, acc: 350, grip: 0.97, turn: 2.75, off: 0.10, ice: 0.20, mass: 0.85,
    pro: 'เลี้ยวและเกาะถนนดีที่สุดบนถนนแห้ง', con: 'ลูกรังกับน้ำแข็งคือฝันร้าย ตัวเบาโดนชนกระเด็น' },
  { n: 'PROTO', c: '#eef1f4', a: '#2d6cdf', t: 'sport', L: 44, W: 19, top: 560, acc: 400, grip: 0.93, turn: 2.55, off: 0.22, ice: 0.32, mass: 0.9,
    pro: 'เกาะถนนดี เลี้ยวแม่น ทำเวลาได้สม่ำเสมอ', con: 'ออฟโรดอ่อน ลื่นง่ายบนลูกรัง' },
  { n: 'SUPERCAR', c: '#f2a900', a: '#222831', t: 'sport', L: 43, W: 19, top: 655, acc: 450, grip: 0.88, turn: 2.70, off: 0.20, ice: 0.22, mass: 0.95,
    pro: 'เร่งแรง ความเร็วปลายสูงสุดในโรงรถ เหมาะทางตรงยาว', con: 'ลื่นง่ายบนลูกรังและน้ำแข็ง' },
  { n: 'GT', c: '#2bb3a6', a: '#ffffff', t: 'sport', L: 42, W: 19, top: 560, acc: 370, grip: 0.88, turn: 2.45, off: 0.40, ice: 0.45, mass: 1,
    pro: 'ครบเครื่อง ไม่มีจุดอ่อนชัดเจน', con: 'ไม่เด่นสักด้าน ไม่ชนะใครขาดลอย' },
  { n: 'MUSCLE', c: '#2a3f7a', a: '#ffffff', t: 'sport', L: 45, W: 20, top: 650, acc: 450, grip: 0.84, turn: 2.50, off: 0.35, ice: 0.20, mass: 1.15,
    pro: 'เร่งแรงสุดและความเร็วสูงมาก', con: 'ลื่นมากบนน้ำแข็งและหิมะ ไม่ถนัดลูกรัง' },
  { n: 'RALLY', c: '#2f6fe0', a: '#ffffff', t: 'sport', L: 40, W: 19, top: 455, acc: 360, grip: 0.86, turn: 2.20, off: 1.00, ice: 0.80, mass: 1,
    pro: 'ลูกรังกับน้ำแข็งคือบ้านของมัน', con: 'ความเร็วปลายต่ำ เลี้ยวไม่คมบนถนนแห้ง' },
  { n: 'BUGGY', c: '#a6d12f', a: '#222831', t: 'open', L: 38, W: 23, top: 435, acc: 410, grip: 0.80, turn: 2.65, off: 0.95, ice: 0.50, mass: 0.85,
    pro: 'ปราดเปรียว เลี้ยวเฉียบ เร่งไว เก่งลูกรัง', con: 'ความเร็วปลายต่ำ เกาะถนนน้อย ตัวเบา' },
  { n: 'BAJA', c: '#f08a24', a: '#222831', t: 'suv', L: 42, W: 22, top: 485, acc: 340, grip: 0.80, turn: 2.40, off: 0.95, ice: 0.50, mass: 1.05,
    pro: 'ลุยลูกรังได้ดี ความเร็วปลายพอไหว', con: 'น้ำแข็งลื่น เลี้ยวไม่คม' },
  { n: 'RAID', c: '#a3262c', a: '#e8d9a8', t: 'suv', L: 44, W: 23, top: 475, acc: 330, grip: 0.82, turn: 2.05, off: 0.70, ice: 1.00, mass: 1.15,
    pro: 'เจ้าแห่งหิมะและน้ำแข็ง ตัวหนักมั่นคง', con: 'ถนนแห้งช้า เลี้ยวหนัก' },
  { n: '4X4', c: '#c9a66b', a: '#7a5a2a', t: 'suv', L: 42, W: 22, top: 475, acc: 330, grip: 0.88, turn: 2.10, off: 0.80, ice: 0.80, mass: 1.1,
    pro: 'ลุยได้ทุกพื้นผิว ทรงตัวนิ่ง', con: 'ไม่เร็วบนถนนแห้ง ไม่ถนัดลูกรังเท่ารถแรลลี่' },
  { n: 'MONSTER', c: '#2f9e5b', a: '#111111', t: 'truck', L: 46, W: 30, top: 500, acc: 330, grip: 0.72, turn: 2.30, off: 0.90, ice: 0.65, mass: 1.7,
    pro: 'ตัวหนักมาก ชนแล้วคนอื่นกระเด็น ลุยลูกรังดี', con: 'เกาะถนนต่ำ ความเร็วปลายไม่สูง ตัวใหญ่ชนง่าย' },
  { n: 'PICKUP', c: '#3aa7d9', a: '#e7c76a', t: 'truck', L: 46, W: 22, top: 605, acc: 300, grip: 0.78, turn: 2.30, off: 0.60, ice: 0.55, mass: 1.2,
    pro: 'ความเร็วปลายดี ตัวหนักปานกลาง', con: 'เร่งช้า เกาะถนนไม่ค่อยดี' },
  { n: 'VAN', c: '#efe7cf', a: '#8a8f98', t: 'van', L: 48, W: 23, top: 600, acc: 260, grip: 0.85, turn: 2.50, off: 0.45, ice: 0.45, mass: 1.3,
    pro: 'ความเร็วปลายสูง ตัวใหญ่ชนแล้วไม่เสียเปรียบ', con: 'เร่งช้ามาก ออกตัวหลังเพื่อน' },
  { n: 'CITY', c: '#e86a9a', a: '#ffffff', t: 'sport', L: 34, W: 17, top: 595, acc: 390, grip: 0.84, turn: 2.80, off: 0.30, ice: 0.50, mass: 0.7,
    pro: 'ตัวเล็กคล่องแคล่ว เลี้ยวไวที่สุด', con: 'ไม่ถนัดลูกรังและน้ำแข็ง โดนชนแล้วกระเด็นง่าย' },
  { n: 'INDYCAR', c: '#1e3a8a', a: '#ffd23f', t: 'open', L: 45, W: 20, top: 645, acc: 380, grip: 0.92, turn: 2.40, off: 0.10, ice: 0.20, mass: 0.9,
    pro: 'ความเร็วปลายสูง เกาะถนนดี ทำเวลาต่อรอบได้ดีบนถนนแห้ง', con: 'เลี้ยวไม่คมเท่า FORMULA ลูกรังกับน้ำแข็งแย่ ตัวเบากระเด็นง่าย' },
  { n: 'DRIFT', c: '#6a4c93', a: '#ffca3a', t: 'sport', L: 43, W: 20, top: 560, acc: 420, grip: 0.74, turn: 2.80, off: 0.30, ice: 0.50, mass: 1,
    pro: 'เลี้ยวไวมาก ท้ายปัดง่าย เร่งดี เหมาะโค้งต่อเนื่อง', con: 'เกาะถนนต่ำ ความเร็วปลายกลาง ๆ ไม่ถนัดลูกรัง' },
  { n: 'RALLYCROSS', c: '#e9c46a', a: '#264653', t: 'sport', L: 41, W: 21, top: 490, acc: 410, grip: 0.85, turn: 2.35, off: 0.80, ice: 0.55, mass: 1.05,
    pro: 'เร่งไว ลุยได้ทั้งลูกรังและถนน ครบเครื่องสายออฟโรด', con: 'ความเร็วปลายไม่สูง บนน้ำแข็งสู้ RALLY ไม่ได้' },
  { n: 'KART', c: '#00b4d8', a: '#ffffff', t: 'open', L: 26, W: 15, top: 400, acc: 450, grip: 0.90, turn: 2.90, off: 0.25, ice: 0.30, mass: 0.45,
    pro: 'เลี้ยวไวที่สุด เกาะถนนดี เร่งไว ตัวเล็กสอดแทรกคู่แข่งง่าย', con: 'ความเร็วปลายต่ำสุด ตัวเบามาก โดนชนแล้วกระเด็นไกล ไม่ถนัดลูกรัง' },
  { n: 'HYPERCAR', c: '#d62d20', a: '#f4f4f2', t: 'wec', L: 47, W: 21, top: 610, acc: 395, grip: 0.95, turn: 2.58, off: 0.08, ice: 0.15, mass: 0.95,
    pro: 'ดาวน์ฟอร์ซสูง เกาะถนนแห้งและเข้าโค้งเร็วมาก สมดุลทุกด้าน', con: 'ลูกรังกับน้ำแข็งแทบขับไม่ได้ ท้องเตี้ย เร่งช้ากว่า SUPERCAR' },
  { n: 'LMDH', c: '#1d3f8f', a: '#f2c500', t: 'wec', L: 47, W: 21, top: 635, acc: 365, grip: 0.92, turn: 2.46, off: 0.08, ice: 0.15, mass: 1,
    pro: 'ความเร็วปลายสูง วิ่งทางตรงยาวได้ดี เสถียรที่ความเร็วสูง', con: 'เลี้ยวหนักกว่า HYPERCAR เร่งออกโค้งช้า ไม่ถนัดทางออฟโรด' },
  { n: 'ENDURO', c: '#1f8a5a', a: '#101418', t: 'wec', L: 47, W: 21, top: 575, acc: 420, grip: 0.96, turn: 2.68, off: 0.10, ice: 0.18, mass: 0.95,
    pro: 'เลี้ยวคมและเร่งออกโค้งไว เหมาะสนามโค้งต่อเนื่อง', con: 'ความเร็วปลายต่ำกว่าคลาสเดียวกัน ทางตรงเสียเปรียบ' },
  { n: 'DRAGSTER', c: '#c1121f', a: '#ffffff', t: 'open', L: 58, W: 18, top: 700, acc: 490, grip: 0.70, turn: 2.00, off: 0.05, ice: 0.05, mass: 0.8,
    pro: 'ความเร็วปลายและการเร่งสูงสุดในเกม ทางตรงยาวคือสนามของมัน', con: 'เลี้ยวแทบไม่ได้ เกาะถนนต่ำ ลูกรังกับน้ำแข็งคือหายนะ ต้องเบรกก่อนโค้งเสมอ' }
];

/* ---------- ทำให้รถสวยขึ้น: สีเงาแบบมีแสงสะท้อน, กระจก, โครเมียม, กระจกมองข้าง ---------- */
const glossC = {};
function gloss(THREE, key, opt) {
  return glossC[key] || (glossC[key] = Object.assign(new THREE.MeshPhongMaterial(opt), { userData: { shared: 1 } }));
}
function polish(env, cr, body, W) {
  const THREE = env.THREE, hexOf = (c) => new THREE.Color(c).getHex();
  const hC = hexOf(cr.c), hA = hexOf(cr.a), hGlass = hexOf('#1a2430'), hChrome = hexOf('#c9ced4'), hSteel = hexOf('#9aa3ad');
  const paintM = gloss(THREE, 'p' + cr.c, { color: cr.c, shininess: 90, specular: 0x8a8f96 });
  const accM = gloss(THREE, 'a' + cr.a, { color: cr.a, shininess: 60, specular: 0x444444 });
  const glassM = gloss(THREE, 'glass', { color: '#1d3047', shininess: 150, specular: 0xbcd8ff, emissive: '#04080f' });
  const chromeM = gloss(THREE, 'chrome', { color: '#d6dbe1', shininess: 140, specular: 0xffffff });
  const steelM = gloss(THREE, 'steel', { color: '#a7b0ba', shininess: 110, specular: 0xdde4ec });
  const pb = new THREE.Box3(), gb = new THREE.Box3();
  let hasP = false, hasG = false;
  body.traverse((m) => {
    if (!m.isMesh || !m.material || !m.material.isMeshLambertMaterial) return;
    const h = m.material.color.getHex();
    if (h === hC) { m.material = paintM; if (m.parent === body) { pb.expandByObject(m); hasP = true; } }
    else if (h === hA) m.material = accM;
    else if (h === hGlass) { m.material = glassM; if (m.parent === body) { gb.expandByObject(m); hasG = true; } }
    else if (h === hChrome) m.material = chromeM;
    else if (h === hSteel) m.material = steelM;
  });
  /* กระจกมองข้างสีเดียวกับตัวรถ (เฉพาะรถที่มีหลังคา) */
  if (cr.t !== 'open' && hasP && hasG && (cr.base || cr.n) !== 'MONSTER') {
    const y = gb.min.y + (gb.max.y - gb.min.y) * .28, x = gb.max.x - 1.5, z = Math.min(pb.max.z, W / 2) + 1.1;
    for (const s of [1, -1]) {
      part(env, body, paintM, 1.2, .8, 1.6, x, y - .2, s * (z - .4));
      part(env, body, paintM, 1.7, 2, 2.6, x, y + .5, s * (z + .6));
      part(env, body, glassM, .3, 1.5, 2.1, x + .9, y + .5, s * (z + .6));
    }
  }
}
function part(env, parent, mat, sx, sy, sz, x, y, z) {
  const m = new THREE.Mesh(env.BOXG, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m;
}


/* ---------- ไม่ให้ลอย: (1) ถมใต้ท้องรถระหว่างล้อให้ตัวถังเป็นก้อนตัน (2) ดึงชิ้นส่วนที่หลุดลอยให้ติดตัวรถ ---------- */
function solidify(env, cr, body, sp, W) {
  const THREE = env.THREE;
  const wheels = sp.map((w) => ({ x: w.g.parent.position.x, r: w.r })), pvs = new Set(sp.map((w) => w.g.parent));
  const xf = Math.max(...wheels.map((w) => w.x)), xr = Math.min(...wheels.map((w) => w.x));
  const rf = Math.max(...wheels.filter((w) => w.x === xf).map((w) => w.r)), rr = Math.max(...wheels.filter((w) => w.x === xr).map((w) => w.r));
  /* (1) side sills + nose/tail fill, only for closed-body cars (open-wheel racers keep their open look) */
  if (cr.t !== 'open' && !body.children.some((m) => m.isMesh && m.geometry !== env.BOXG && m.geometry !== env.CYL8)) {   // ตัวถังโค้ง (S) ตันอยู่แล้ว ไม่ต้องถม
    const hC = new THREE.Color(cr.c).getHex();
    let bot = 1e9, bw = 0;
    for (const m of body.children) if (m.isMesh && m.material.color && m.material.color.getHex() === hC && m.scale.z > W * .5) { bot = Math.min(bot, m.position.y - m.scale.y / 2); bw = Math.max(bw, m.scale.z); }
    if (bot < 1e8) {
      const col = '#' + new THREE.Color(cr.c).multiplyScalar(.5).getHexString(), y0 = (cr.base || cr.n) === 'MONSTER' ? rf * .55 : 1.8, h = bot + .4 - y0;
      const fill = (xa, xb, w) => { if (xb - xa > 1.5 && h > 1) env.part(body, env.BOXG, col, xb - xa, h, w, (xa + xb) / 2, y0 + h / 2, 0); };
      fill(xr + rr + .3, xf - rf - .3, bw * .98);
      fill(xf + rf + .2, cr.L / 2 - .4, bw * .9);
      fill(-cr.L / 2 + .4, xr - rr - .2, bw * .9);
    }
  }
  /* (2) any piece that is not touching the main body is slid onto it */
  body.parent.updateMatrixWorld(true);
  const ms = [];
  body.traverse((o) => { if (!o.isMesh) return; let p = o.parent, wh = false; while (p) { if (pvs.has(p)) { wh = true; break; } p = p.parent; } ms.push({ o, b: new THREE.Box3().setFromObject(o), wh }); });
  const eps = .2, n = ms.length, par = ms.map((_, i) => i), f = (i) => par[i] === i ? i : (par[i] = f(par[i]));
  const touch = (a, b) => a.min.x <= b.max.x + eps && a.max.x >= b.min.x - eps && a.min.y <= b.max.y + eps && a.max.y >= b.min.y - eps && a.min.z <= b.max.z + eps && a.max.z >= b.min.z - eps;
  const gap = (a, b) => [Math.max(0, a.min.x - b.max.x, b.min.x - a.max.x), Math.max(0, a.min.y - b.max.y, b.min.y - a.max.y), Math.max(0, a.min.z - b.max.z, b.min.z - a.max.z)];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (touch(ms[i].b, ms[j].b)) par[f(i)] = f(j);
  const main = f(ms.findIndex((m) => m.wh));
  for (let it = 0; it < 12; it++) {
    let best = null;
    for (let i = 0; i < n; i++) { if (f(i) === main || ms[i].wh) continue; for (let j = 0; j < n; j++) { if (f(j) !== main) continue; const g = gap(ms[i].b, ms[j].b), d = g[0] * g[0] + g[1] * g[1] + g[2] * g[2]; if (!best || d < best.d) best = { i, j, g, d }; } }
    if (!best) break;
    const root = f(best.i), mv = [];
    for (let k = 0; k < n; k++) if (f(k) === root) mv.push(k);
    if (mv.some((k) => ms[k].wh)) { for (const k of mv) par[f(k)] = main; continue; }
    const A = ms[best.i].b, B = ms[best.j].b, sh = [0, 0, 0];
    ['x', 'y', 'z'].forEach((ax, a) => { if (best.g[a] > 0) sh[a] = (A.min[ax] > B.max[ax] ? -1 : 1) * (best.g[a] + .1); });
    for (const k of mv) { ms[k].o.position.x += sh[0]; ms[k].o.position.y += sh[1]; ms[k].o.position.z += sh[2]; ms[k].b.translate(new THREE.Vector3(sh[0], sh[1], sh[2])); }
    par[root] = main;
  }
}

/* env = { THREE, part, BOXG, CYL8 } ส่งมาจาก game.js */
window.CL_makeCar = function (env, cr) {
  const THREE = env.THREE, part = env.part, BOXG = env.BOXG, CYL8 = env.CYL8;
  const grp = new THREE.Group(), body = new THREE.Group(); grp.add(body);
  const L = cr.L, W = cr.W, hl = L / 2, hw = W / 2, c = cr.c, a = cr.a, fw = [], sp = [];
  const glass = '#1a2430', dark = '#14181d', steel = '#9aa3ad', chrome = '#c9ced4', HL = '!#fff3b8', TL = '!#ff2a2a';
  const B = (col, sx, sy, sz, x, y, z, rz, ry, rx) => {
    const m = part(body, BOXG, col, sx, sy, sz, x, y, z, rx);
    if (rz || ry) { m.rotation.z = rz || 0; m.rotation.y = ry || 0; }
    return m;
  };
  const Cy = (col, sx, sy, sz, x, y, z, rz) => { const m = part(body, CYL8, col, sx, sy, sz, x, y, z); m.rotation.z = rz || 0; return m; };
  const M = (f) => { f(1); f(-1); };
  const wheel = (x, z, d, ww, lugs, rim) => {
    const r = d / 2, pv = new THREE.Group(), sg = new THREE.Group();
    pv.position.set(x, r, z); pv.add(sg); body.add(pv);
    part(sg, CYL8, '#14181d', d, ww, d, 0, 0, 0, Math.PI / 2);
    part(sg, CYL8, rim || steel, d * .5, ww + .8, d * .5, 0, 0, 0, Math.PI / 2);
    part(sg, BOXG, '#4a525c', d * .78, 1.5, ww + 1.2, 0, 0, 0);
    part(sg, BOXG, '#4a525c', 1.5, d * .78, ww + 1.2, 0, 0, 0);
    for (let k = 0; k < lugs; k++) {
      const an = k / lugs * Math.PI * 2, m = part(sg, BOXG, '#14181d', 2.4, d * .2, ww * 1.04, Math.cos(an) * (r - .4), Math.sin(an) * (r - .4), 0);
      m.rotation.z = an;
    }
    sp.push({ g: sg, r });
    if (x > 0) fw.push(pv);
  };
  const under = (b, w, l) => B(dark, L * (l || .82), b - 2, W * (w || .7), 0, (b + 2) / 2, 0);
  const arch = (x, z, d, ww, col) => B(col || c, d * 1.15, 1.4, ww + 2, x, d + .4, z);
  const head = (y, w, h, k) => M((s) => B(HL, 1, h, w, hl * .99 + .2, y, s * hw * k));
  const tail = (y, w, h, k) => M((s) => B(TL, 1, h, w, -hl * .99 - .2, y, s * hw * k));
  const bumpers = (col, y, h, wid) => { B(col, 2, h, W * wid, hl * .98, y, 0); B(col, 2, h, W * wid, -hl * .98, y, 0); };

  /* ตัวถังโค้งมน: โปรไฟล์ด้านข้าง (x หน้า, y สูง) ดึงเป็นแผ่นหนา w มีขอบเอียง แล้วบีบปลายหัวท้าย (te) และบีบด้านบน (tv) ให้ดูไหล่โค้ง */
  const S = (col, pts, w, o) => {
    o = o || {}; const bv = 1.1, dp = w - 2 * bv;
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((q) => new THREE.Vector2(q[0], q[1]))), { depth: dp, bevelEnabled: true, bevelThickness: bv, bevelSize: bv, bevelOffset: -bv, bevelSegments: 2, curveSegments: 1 });
    g.translate(0, 0, -dp / 2);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i); let k = 1;
      if (o.te) k -= o.te * Math.pow(Math.abs(x) / hl, 3);
      if (o.tv) k -= o.tv * Math.min(1, Math.max(0, (y - o.y0) / (o.y1 - o.y0)));
      P.setZ(i, P.getZ(i) * k);
    }
    g.computeVertexNormals();
    const m = part(body, BOXG, col, 1, 1, 1, 0, 0, 0); m.geometry = g; return m;
  };
  /* บังโคลนโค้งครอบล้อ (แทนแผ่นเรียบของ arch) */
  const fend = (x, z, d, ww, col) => {
    const R = d * .54, pts = [];
    for (let i = 0; i <= 6; i++) { const t = Math.PI * (.93 - .86 * i / 6); pts.push([x + R * 1.12 * Math.cos(t), d / 2 + R * .95 * Math.sin(t)]); }
    const m = S(col || c, pts, ww + 2.4); m.position.z = z; return m;
  };
  /* รถเก๋ง/คูเป้: ตัวถังโค้ง + ห้องโดยสารกระจกลาดเอียง + หลังคา + เสา B  (o: belt/nose/tail = ความสูงขอบตัวถัง, cx/dx = จุดโคนฝากระโปรงหน้า/ท้าย, g = x ของกระจก [หน้าล่าง, หน้าบน, หลังบน, หลังล่าง], roof, gw/bw = ความกว้างห้องโดยสาร/ตัวถัง) */
  const coupe = (o) => {
    const be = o.belt, y0 = o.y0 || 2.4;
    S(c, [[-hl + .6, y0], [hl - .6, y0], [hl, y0 + 2.6], [hl, o.nose], [hl * .62, (o.nose + be) / 2 + (o.hood || 0)], [o.cx, be], [o.dx, be], [-hl * .84, be - .5], [-hl, o.tail], [-hl, y0 + 2.6]], o.bw, { te: o.te || .1, tv: .12, y0: be - 2, y1: be });
    const g = o.g, tv = o.tv || .25;
    S(glass, [[g[0], be - .6], [g[1], o.roof], [g[2], o.roof], [g[3], be - .6]], o.gw, { tv, y0: be - .6, y1: o.roof });
    B(o.rc || c, g[1] - g[2] + 1.6, .9, o.gw * (1 - tv) + .4, (g[1] + g[2]) / 2, o.roof + .1, 0);
    B(c, 1.3, o.roof - be + .6, o.gw * (1 - tv * .55), (g[0] + g[3]) / 2 + (o.bx || 0), (be + o.roof) / 2 - .3, 0);
  };

  switch (cr.base || cr.n) {
    case 'FORMULA': {   // open wheels, nose cone, front and rear wings, airbox, halo
      const df = 12, dr = 14, xf = hl * .6, xr = -hl * .58;
      M((s) => {
        wheel(xf, s * (hw - 2), df, 6, 0, chrome); wheel(xr, s * (hw - 2.5), dr, 8, 0, chrome);
        B(dark, 1.2, .9, 5, xf, df / 2, s * 4.5); B(dark, 1.2, .9, 5, xr, dr / 2, s * 4.5);
        B(a, 5, 3.2, .8, hl * .96, 2.8, s * hw * .98);
        B(c, L * .3, 4.2, W * .22, -hl * .08, 4.2, s * W * .27);
        B(a, 6, 6, .8, -hl * .92, 10.5, s * W * .47);
        B(dark, 1.2, 5, 1.2, -hl * .9, 7, s * W * .16);
      });
      B(dark, L * .7, .8, W * .5, -hl * .02, 1.4, 0);
      B(c, L * .5, 4, W * .3, -hl * .05, 3.8, 0);
      B(c, L * .38, 2.6, W * .2, hl * .6, 3.4, 0, -.06);
      B(a, 4, .9, W, hl * .96, 1.6, 0);
      B(c, L * .14, 6, W * .16, -hl * .22, 8, 0);
      B(c, L * .3, 3.4, W * .18, -hl * .5, 5.2, 0, .12);
      B(glass, L * .14, .6, W * .14, hl * .04, 6.2, 0);
      B(a, 3.4, 3.2, 3.4, hl * .02, 7.6, 0);
      B(dark, 1.2, 3, W * .1, -hl * .08, 8.2, 0);
      B(a, 5, .8, W * .95, -hl * .94, 11.5, 0); B(a, 3.5, .8, W * .95, -hl * .88, 9.8, 0);
      M((s) => B(HL, 1, 1.2, 1.6, hl * .98, 3.4, s * 1.2));
      B(TL, .8, 1.2, 2, -hl * .97, 8.5, 0);
      break;
    }
    case 'PROTO': {     // Le Mans prototype: closed bubble canopy, covered wheels, tail fin
      const d = 13, ww = 7, wx = hl * .6, wz = hw - ww / 2 + .5, b = 6.5;
      M((s) => {
        wheel(wx, s * wz, d, ww, 0, steel); wheel(-wx, s * wz, d + 1, ww + 1, 0, steel);
        fend(wx, s * wz, d, ww); fend(-wx, s * wz, d + 1, ww + 1);
        B(dark, 1.2, 5, 1.2, -hl * .9, b + 6, s * W * .2); B(a, 5, 2.4, .6, -hl * .93, b + 7.6, s * W * .44);
      });
      under(b, .6, .8);
      S(c, [[-hl + 1, 2.4], [hl - 1, 2.4], [hl, 3.8], [hl - 1, 5.6], [hl * .55, 8], [hl * .2, 10], [-hl * .35, 10.4], [-hl * .8, 9.4], [-hl, 8], [-hl, 4]], W * .8, { te: .28, tv: .12, y0: 5, y1: 10 });
      S(glass, [[hl * .34, 9.6], [hl * .06, 14.2], [-hl * .2, 14.2], [-hl * .46, 10]], W * .5, { tv: .35, y0: 9.6, y1: 14.2 });
      B(c, L * .2, .8, W * .32, -hl * .07, 14.5, 0);
      B(a, L * .34, 6.5, 1.2, -hl * .6, b + 7, 0);
      B(a, 3, .6, W * .9, hl * .95, 1.4, 0);
      B(a, 4.5, .8, W * .88, -hl * .93, b + 8.8, 0);
      head(5, W * .2, .9, .56); tail(7.5, W * .6, 1, 0);
      break;
    }
    case 'HYPERCAR': case 'LMDH': case 'ENDURO': {   // WEC Hypercar: low wide body, closed canopy, covered wheels, tall fin, big wing, diffuser
      const d = 13, ww = 8, wx = hl * .62, rx = hl * .6, wz = hw - ww / 2 + .5, b = 5.5, lm = (cr.base || cr.n) === 'LMDH', en = (cr.base || cr.n) === 'ENDURO';
      M((s) => {
        wheel(wx, s * wz, d, ww, 0, steel); wheel(-rx, s * wz, d + 1.5, ww + 1.2, 0, steel);
        fend(wx, s * wz, d, ww); fend(-rx, s * wz, d + 1.5, ww + 1.2);
        B(dark, 5.5, 2.6, 2.2, hl * .02, 6.4, s * hw * .84);            // sidepod air intake
        B(a, L * .3, .9, .6, -hl * .12, 5.2, s * hw * .96);              // side blade in livery colour
        B(dark, 3, .5, 3.4, hl * .82, 2.6, s * hw * .94);                // front dive plane
        B(dark, 1.2, en ? 5 : 8, 1.2, -hl * .9, en ? 9 : 12, s * W * .22);   // wing pylon
        B(c, 7, en ? 3.6 : 5, .6, -hl * .95, en ? 12.4 : 16.4, s * W * .48);   // wing endplate
        B(dark, 8, 2.6, .5, -hl * .96, 3.1, s * W * .2);                // diffuser fin
      });
      under(b, .66, .88);
      S(c, [[-hl + 1, 2.2], [hl - 1, 2.2], [hl, 3.2], [hl - .5, 4.4], [hl * .7, 5.8], [hl * .35, 7.4], [hl * .05, 8.6], [-hl * .4, 9], [-hl * .75, 8.6], [-hl, 7], [-hl, 3.5]], W * .86, { te: .3, tv: .14, y0: 4, y1: 9 });
      S(glass, [[hl * .3, 8.2], [hl * .1, 13.4], [-hl * .14, 13.4], [-hl * .4, 9]], W * .46, { tv: .4, y0: 8.2, y1: 13.4 });
      B(c, L * .14, .8, W * .28, -hl * .02, 13.8, 0);                    // roof
      B(dark, 4, 2, W * .12, -hl * .13, 14.9, 0);                        // roof air scoop
      B(a, L * .34, 7.2, 1.1, -hl * .58, 12.1, 0);                       // tail fin
      B(a, L * .32, .35, W * .16, hl * .45, 7.1, 0);                     // nose livery stripe
      B(a, 4, .9, W * .94, hl * .97, 1.6, 0);                            // front splitter
      B(a, 6.5, .9, W * .95, -hl * .95, en ? 14.6 : (lm ? 17.8 : 18.4), 0);   // rear wing main plane
      B(dark, 8, .7, W * .74, -hl * .97, 3.7, 0, -.35);                  // diffuser
      head(4.3, W * .2, .9, .6); tail(7.6, W * .7, .9, 0);              // LED head and tail bars
      break;
    }
    case 'SUPERCAR': {  // low cab-forward wedge, rear engine deck, big wing
      const d = 11, ww = 7, wz = hw - ww / 2 + .5, b = 6.3;
      M((s) => {
        wheel(hl * .6, s * wz, d, ww, 0, chrome); wheel(-hl * .58, s * wz, d + 1.5, ww + 1.5, 0, chrome);
        fend(hl * .6, s * wz, d, ww); fend(-hl * .58, s * wz, d + 1.5, ww + 1.5);
        B(dark, L * .12, 2.2, .8, -hl * .2, b + 2, s * hw * .9);
        B(dark, L * .5, .9, .6, 0, 1.8, s * hw * .9);
        B(dark, 1.2, 4.2, 1.2, -hl * .92, b + 4.4, s * W * .28);
      });
      under(b, .6, .85);
      coupe({ belt: 9.6, nose: 7.8, tail: 9.6, cx: 11, dx: -6, g: [9.5, 3.5, -3.5, -11], roof: 14.4, gw: 13.6, bw: W * .9, hood: .5, te: .14, tv: .3 });
      B(dark, L * .16, .3, W * .5, -hl * .42, 9.9, 0);
      B(dark, 3, .6, W, hl * .97, 1.6, 0); B(dark, 3, 1.2, W * .7, -hl * .94, 2.4, 0);
      B(a, 4.5, .8, W * .98, -hl * .94, b + 6.7, 0);
      head(7.3, W * .22, .9, .56); tail(8.8, W * .74, 1.2, 0);
      break;
    }
    case 'GT': {        // coupe: long hood, set-back cabin, fastback, small lip spoiler
      const d = 12.5, ww = 6, wz = hw - ww / 2 + .5, b = d / 2 + 1;
      M((s) => {
        wheel(hl * .58, s * wz, d, ww, 0, steel); wheel(-hl * .58, s * wz, d, ww, 0, steel);
        fend(hl * .58, s * wz, d, ww); fend(-hl * .58, s * wz, d, ww);
        B(dark, 1.4, 1.4, 1.4, -hl * .99, 4.6, s * W * .25);
        B(a, L * .5, .3, .9, hl * .02, 6.2, s * (W * .46 + .1));
      });
      under(b, .65, .85);
      coupe({ belt: 12.2, nose: 10.8, tail: 11, cx: 5, dx: -16, g: [5, -.5, -9, -15], roof: 16.6, gw: 14.4, bw: W * .92, rc: a, hood: .3 });
      B(a, 3, .7, W * .66, -hl * .92, 12, 0);
      B(dark, .8, 2, W * .5, hl * .99, 6.4, 0);
      B(dark, 1.5, 1.4, W * .9, hl * .98, 3, 0); B(dark, 1.5, 1.4, W * .9, -hl * .98, 3, 0);
      head(10.2, W * .2, 1.2, .65); tail(10.2, W * .2, 1.2, .65);
      break;
    }
    case 'MUSCLE': {    // boxy, wide: hood scoop, twin stripes, chrome bumpers, ducktail
      const d = 13, ww = 7, wz = hw - ww / 2 + .5, b = d / 2 + 1;
      M((s) => {
        wheel(hl * .58, s * wz, d, ww, 0, chrome); wheel(-hl * .58, s * wz, d + 1, ww + 1.5, 0, chrome);
        fend(hl * .58, s * wz, d, ww); fend(-hl * .58, s * wz, d + 1, ww + 1.5);
        B(chrome, 3, 1.4, 1.4, -hl * .98, 3.2, s * hw * .35);
      });
      under(b, .65, .9);
      coupe({ belt: 13.4, nose: 13.1, tail: 13.2, cx: 7, dx: -15, g: [5, -.5, -9.5, -15], roof: 18.8, gw: 16, bw: W * .94, hood: .1, te: .06 });
      M((s) => { B(a, 15, .3, 2.2, 14.5, 13.7, s * 4.6); B(a, 10, .3, 2.2, -17.5, 13.7, s * 4.6); B(a, 10, .3, 2.2, -4, 19.4, s * 4.6); });
      B(c, 6, 1.8, W * .3, hl * .38, 14.3, 0); B(dark, .6, 1.4, W * .24, hl * .38 + 3.1, 14.3, 0);
      B(a, 2, 1.6, W * .8, -hl * .96, 14.2, 0);
      bumpers(chrome, b + 1.4, 2.2, .98);
      B(dark, .6, 2.4, W * .5, hl * .99, 8.2, 0);
      head(b + 4.4, 2, 2, .74); tail(b + 4.8, W * .22, 2.2, .55);
      break;
    }
    case 'RALLY': {     // raised hatch: roof vent, big rear wing, light pods, mud flaps
      const d = 12.5, ww = 6.5, wz = hw - ww / 2 + .5, b = d / 2 + 2.5;
      M((s) => {
        wheel(hl * .56, s * wz, d, ww, 8, steel); wheel(-hl * .56, s * wz, d, ww, 8, steel);
        fend(hl * .56, s * wz, d, ww, a); fend(-hl * .56, s * wz, d, ww, a);
        B(dark, 1, 4, W * .1, -hl * .56, 4, s * (wz + 2)); B(dark, 1.2, 5, 1.2, -hl * .92, b + 8.5, s * W * .3);
      });
      under(b, .65, .85);
      coupe({ belt: 14.2, nose: 12.6, tail: 14, cx: 7, dx: -9, g: [5, -1.5, -12, -15], roof: 20.4, gw: 14.6, bw: W * .92, rc: a, te: .08, tv: .22, hood: .3 });
      B(a, 4, 1.6, 5, hl * .02, 21.4, 0);
      B(c, 4, .9, W * .9, -hl * .92, b + 13, 0);
      [-6, -2, 2, 6].forEach((z) => B(HL, 2, 2.2, 2.2, hl * .66, 13.6, z * W / 23));
      head(b + 3.4, 3, 2, .66); tail(b + 3.8, 3, 2, .7);
      bumpers(dark, b + .8, 1.8, .92);
      break;
    }
    case 'BUGGY': {     // open tube-frame buggy: roll cage, seats, rear engine, long-travel shocks
      const d = 16, ww = 8, wz = hw - ww / 2 + .5, b = d / 2 + 3;
      M((s) => {
        wheel(hl * .56, s * wz, d, ww, 8, '#d8dde2'); wheel(-hl * .56, s * wz, d + 1, ww, 8, '#d8dde2');
        B(steel, 1.4, 8, 1.4, hl * .56, d / 2 + 4, s * 6.3, 0, 0, s * .3); B(steel, 1.4, 8, 1.4, -hl * .56, d / 2 + 4, s * 6.3, 0, 0, s * .3);
        B(a, 1.4, 13, 1.4, hl * .2, b + 6.5, s * hw * .55); B(a, 1.4, 13, 1.4, -hl * .26, b + 6.5, s * hw * .55);
        B(a, hl * .46 + 1.4, 1.4, 1.4, -hl * .03, b + 13, s * hw * .55);
        B(a, 1.2, 9, 1.2, -hl * .03, b + 6.5, s * hw * .55, .5);
        B('#3a3f48', 4, 5, 4, -hl * .04, b + 3.5, s * 3.2); B('#3a3f48', 1.2, 6, 3.6, -hl * .14, b + 5.5, s * 3.2);
        B(HL, 1, 3, 3, hl * .9, b + 2, s * hw * .4); B(TL, 1, 1.4, 2, -hl * .76, b + 3, s * hw * .4);
      });
      B(dark, L * .7, 2, W * .42, 0, b - 1, 0);
      B(c, L * .26, 3.2, W * .5, hl * .6, b + .6, 0, -.1);
      B(c, L * .22, 5, W * .4, -hl * .52, b + 2.5, 0); B(dark, L * .14, 3, W * .3, -hl * .6, b + 6, 0);
      B(a, 1.4, 1.4, hw * 1.1, hl * .2, b + 13, 0); B(a, 1.4, 1.4, hw * 1.1, -hl * .26, b + 13, 0);
      B(dark, 1.4, 1.4, W * .7, hl * .9, b + .5, 0);
      break;
    }
    case 'BAJA': {      // trophy truck: tall suspension, big flares, roof light bar, spare, bed
      const d = 15, ww = 7, wz = hw - ww / 2 + .5, b = d / 2 + 4;
      M((s) => {
        wheel(hl * .6, s * wz, d, ww, 8, '#b0b6bd'); wheel(-hl * .56, s * wz, d, ww, 8, '#b0b6bd');
        fend(hl * .6, s * wz, d, ww); fend(-hl * .56, s * wz, d, ww);
        B(steel, 1.4, 8, 1.4, hl * .6, d / 2 + 5, s * (wz - 3.8)); B(steel, 1.4, 8, 1.4, -hl * .56, d / 2 + 5, s * (wz - 3.8));
        B(HL, 1, 2.4, 3, hl * .9, 13, s * hw * .5); B(TL, 1, 2, 2.5, -hl * .84 - .2, 13, s * hw * .55);
        B(dark, 1.2, 10, 1.2, -hl * .3, b + 9, s * W * .3);
      });
      under(b, .6, .85);
      coupe({ y0: 6.5, belt: 15, nose: 13.4, tail: 14, cx: 11, dx: -2, g: [6, .5, -8.5, -12], roof: 22, gw: 15.4, bw: W * .84, te: .08, tv: .26, hood: .2 });
      Cy('#14181d', 10, 3, 10, -hl * .72, b + 7, 0, Math.PI / 2); Cy(steel, 5, 3.4, 5, -hl * .72, b + 7, 0, Math.PI / 2);
      B(HL, 1.4, 1.6, W * .55, hl * .02, 23.2, 0);
      B(dark, 3, 2, W * .8, hl * .92, 10, 0);
      B(a, L * .3, .3, 4, hl * .5, 14.3, 0);
      break;
    }
    case 'RAID': {      // tall expedition SUV: roof rack with cans, winch bumper, snorkel, spare
      const d = 15, ww = 7, wz = hw - ww / 2 + .5, b = d / 2 + 3.5;
      M((s) => {
        wheel(hl * .58, s * wz, d, ww, 8, steel); wheel(-hl * .58, s * wz, d, ww, 8, steel);
        B(dark, d * 1.1, 1.2, ww + 3, hl * .58, d + 1, s * wz); B(dark, d * 1.1, 1.2, ww + 3, -hl * .58, d + 1, s * wz);
        B(dark, L * .5, .8, .8, -hl * .14, b + 14.4, s * hw * .7);
        B('#6b7a3a', 4, 4.6, 3, -hl * .4, b + 16.2, s * 3.5);
      });
      under(b, .65, .9);
      B(c, L * .98, 7, W, 0, b + 3.5, 0);
      B(c, L * .3, 1, W * .92, hl * .62, b + 7.5, 0);
      B(glass, L * .58, 6.4, W * .92, -hl * .14, b + 10.2, 0); B(a, L * .54, 1, W * .9, -hl * .14, b + 13.4, 0);
      [-hl * .5, -hl * .14, hl * .2].forEach((x) => B(dark, .8, .8, W * .8, x, b + 14.4, 0));
      Cy('#14181d', 10, 3, 10, -hl - 1.6, b + 7.5, 0, Math.PI / 2); Cy(steel, 5, 3.4, 5, -hl - 1.6, b + 7.5, 0, Math.PI / 2);
      B('#3a3f48', 3.4, 3, W * 1.02, hl * .98, b + 1, 0); B(steel, 2, 2, 5, hl + 1, b + 1, 0);
      B(HL, 1.2, 1.6, W * .5, hl * .38, b + 14.3, 0);
      B(dark, 1.6, 10, 1.6, hl * .32, b + 11.5, hw * .98);
      head(b + 4.5, 3, 2.6, .7); tail(b + 4.5, 2.4, 2.8, .8);
      break;
    }
    case '4X4': {       // classic upright 4x4: flat hood, brush guard, rear spare, side steps
      const d = 15, ww = 7, wz = hw - ww / 2 + .5, b = d / 2 + 3;
      M((s) => {
        wheel(hl * .58, s * wz, d, ww, 8, steel); wheel(-hl * .58, s * wz, d, ww, 8, steel);
        arch(hl * .58, s * wz, d, ww); arch(-hl * .58, s * wz, d, ww);
        B(dark, L * .4, .8, 2, 0, b - .2, s * (hw + .6));
        B(a, L * .4, .8, .8, -hl * .12, b + 13.6, s * hw * .6);
        B(a, 1.2, 6, 1.2, hl + 1, b + 3.5, s * hw * .55);
      });
      under(b, .65, .9);
      B(c, L * .98, 6, W, 0, b + 3, 0);
      B(c, L * .34, .8, W * .9, hl * .6, b + 6.4, 0);
      B(glass, L * .5, 6.4, W * .92, -hl * .12, b + 9.2, 0); B(a, L * .46, .9, W * .88, -hl * .12, b + 12.4, 0);
      [-hl * .5, -hl * .12, hl * .26].forEach((x) => B(a, .8, .8, W * .7, x, b + 13.6, 0));
      Cy('#14181d', 10, 3, 10, -hl - 1.6, b + 6, 0, Math.PI / 2); Cy(a, 5, 3.4, 5, -hl - 1.6, b + 6, 0, Math.PI / 2);
      B(a, 1.2, 1.2, W * .9, hl + 1, b + 1, 0); B(a, 1.2, 1.2, W * .9, hl + 1, b + 6.4, 0);
      head(b + 4.8, 3.4, 3.4, .65); tail(b + 3.5, 2.6, 2.6, .75);
      break;
    }
    case 'MONSTER': {   // giant tyres on axles with coil-over shocks, truck shell, exhaust stacks
      const d = 32, ww = 11, wz = hw - ww / 2 + 1, b = d / 2 + 5, wx = hl * .55;
      M((s) => {
        wheel(wx, s * wz, d, ww, 10, '#b0b6bd'); wheel(-wx, s * wz, d, ww, 10, '#b0b6bd');
        B(steel, 2, 11, 2, wx, d / 2 + 6, s * 3.5); B('#e7c34a', 3, 4, 3, wx, d / 2 + 8, s * 3.5);
        B(steel, 2, 11, 2, -wx, d / 2 + 6, s * 3.5); B('#e7c34a', 3, 4, 3, -wx, d / 2 + 8, s * 3.5);
        B(c, L * .3, 3.6, 1.2, -hl * .6, b + 8.8, s * W * .34);
        Cy(chrome, 2.6, 13, 2.6, -hl * .2, b + 13, s * W * .36);
        B(HL, 1, 2.4, 3, hl * .96 + .2, b + 7, s * hw * .5); B(TL, 1, 2.4, 3, -hl * .98 - .2, b + 8.5, s * hw * .4);
      });
      B(dark, 3, 3, W * .74, wx, d / 2, 0); B(dark, 3, 3, W * .74, -wx, d / 2, 0);
      B(dark, L * .84, 3, W * .4, 0, b - 2.5, 0);
      B(c, L * .9, 7, W * .76, 0, b + 3.5, 0);
      B(glass, L * .3, 7, W * .7, hl * .12, b + 10.5, 0); B(c, L * .28, 1, W * .66, hl * .12, b + 14.5, 0);
      B(c, L * .24, 2, W * .7, hl * .7, b + 8, 0);
      B(c, 1.2, 3.6, W * .7, -hl * .97, b + 8.8, 0);
      B(HL, 1.4, 1.8, W * .6, hl * .2, b + 15.6, 0);
      B(a, L * .24, .3, 5, hl * .7, b + 9.1, 0);
      B(dark, .8, 5, W * .6, hl * .95, b + 5.8, 0);
      B(chrome, 2, 2, W * .7, hl * .99, b + 1.2, 0);
      break;
    }
    case 'PICKUP': {    // double-row cab + real open bed: floor, side walls, tailgate, wheel arches, roll bar
      const d = 16, ww = 7, wz = hw - ww / 2 + .5, b = d / 2 + 2;
      M((s) => {
        wheel(hl * .58, s * wz, d, ww, 0, steel); wheel(-hl * .58, s * wz, d, ww, 0, steel);
        arch(hl * .58, s * wz, d, ww);
        B(c, L * .4, 4.4, 1.4, -hl * .6, b + 4.2, s * (hw - .7));
        B(c, 10, 3.2, 4, -hl * .58, b + 3.6, s * (hw - 3.4));
        B(a, 1.2, 6, 1.2, -hl * .24, b + 9.5, s * (hw - 2.5));
      });
      under(b, .65, .9);
      B(c, L * .62, 5, W * .96, hl * .38, b + 2.5, 0);
      B(c, L * .3, 1, W * .88, hl * .7, b + 5.5, 0);
      B(glass, L * .26, 5, W * .86, hl * .1, b + 7.5, 0); B(c, L * .22, .9, W * .82, hl * .1, b + 10.4, 0);
      B(c, 1.4, 5, W * .84, -hl * .17, b + 7.5, 0);
      B('#2a2f36', L * .4, 1, W * .94, -hl * .6, b + 2, 0);
      B(c, 1.4, 4.4, W * .96, -hl * .98, b + 4.2, 0);
      B(a, 1.2, 1.2, W * .78, -hl * .24, b + 12.5, 0);
      bumpers(chrome, b + 1.6, 2.2, .98);
      B(dark, .8, 3, W * .5, hl * .98, b + 4.2, 0);
      B(a, L * .3, .3, W * .5, hl * .7, b + 6.1, 0);
      head(b + 4.6, 3.4, 2.2, .7); M((s) => B(TL, 1, 2, 2.4, -hl - .3, b + 4.4, s * hw * .8));
      break;
    }
    case 'VAN': {       // tall box van: short nose, steep windshield, side stripe, roof vent, big mirrors
      const d = 13.5, ww = 6, wz = hw - ww / 2 + .5, b = d / 2 + 1.5;
      M((s) => {
        wheel(hl * .6, s * wz, d, ww, 0, steel); wheel(-hl * .55, s * wz, d, ww, 0, steel);
        B(dark, 1.4, 3.2, 1.6, hl * .46, b + 10, s * (hw + 1.4));
        B(TL, 1, 6, 2.4, -hl - .3, b + 7, s * hw * .8);
        B(HL, 1, 3, 4, hl + .2, b + 4, s * hw * .65);
      });
      under(b, .65, .9);
      S(c, [[-hl + .6, 2.4], [hl - .6, 2.4], [hl, 5], [hl, 13.4], [hl * .76, 14.4], [hl * .46, 23.2], [-hl * .96, 23.2], [-hl, 21.6], [-hl, 5]], W * .98, { te: .06, tv: .05, y0: 18, y1: 23.2 });
      S(glass, [[hl * .8, 14.9], [hl * .5, 23], [hl * .5 - 1.6, 23], [hl * .8 - 1.6, 14.9]], W * .88);
      B(glass, L * .46, 3.6, W * 1, -hl * .16, b + 11.5, 0);
      B(c, 1.2, 3.8, W * 1.01, hl * .12, b + 11.5, 0);
      B(a, L * .72, 1, W * .9, -hl * .2, 23.7, 0); B(a, 5, 1.4, 6, -hl * .1, 24.6, 0);
      B(a, L * .9, 1.6, W * 1.01, 0, b + 6, 0);
      B(dark, .4, 10, W * 1.02, -hl * .1, b + 7, 0);
      B(glass, .6, 5, W * .8, -hl - .1, b + 11, 0);
      bumpers(a, b + 1.2, 2, 1);
      B(dark, .6, 2.6, W * .5, hl + .05, b + 3.8, 0);
      break;
    }
    case 'CITY': {      // small hatchback: round headlights, sloped hatch, roof spoiler, white bumpers
      const d = 12, ww = 5, wz = hw - ww / 2 + .5, b = d / 2 + 1.2;
      M((s) => {
        wheel(hl * .58, s * wz, d, ww, 0, steel); wheel(-hl * .58, s * wz, d, ww, 0, steel);
        fend(hl * .58, s * wz, d, ww);
        B(HL, 1, 3, 3, hl * .99 + .2, 10.8, s * hw * .62); B(TL, 1, 2.4, 2, -hl * .99 - .2, 11, s * hw * .7);
      });
      under(b, .65, .85);
      coupe({ belt: 12.4, nose: 11.4, tail: 12.2, cx: 8, dx: -11, g: [7, 1.5, -12.5, -15], roof: 17.6, gw: 14, bw: W * .94, rc: a, te: .16, tv: .22, hood: .2 });
      B(c, 3, .7, W * .6, -hl * .8, 18.4, 0);
      bumpers(a, b + .8, 1.6, .9);
      break;
    }
    case 'INDYCAR': {   // open wheel with wheel pods, aeroscreen, shark fin and flat wings
      const df = 12.5, dr = 14, xf = hl * .58, xr = -hl * .55;
      M((s) => {
        wheel(xf, s * (hw - 2.5), df, 6.5, 0, steel); wheel(xr, s * (hw - 3), dr, 8, 0, steel);
        B(a, 5, 2.8, .8, hl * .95, 2.6, s * hw * .95);
        S(c, [[xf - 8, 2.4], [xr + 6, 2.4], [xr + 4, 6], [-hl * .05, 6.4], [hl * .2, 4.6]], W * .22, { te: .1 }).position.z = s * W * .27;
        B(a, 6, 6, .8, -hl * .9, 10, s * W * .47); B(dark, 1.2, 5, 1.2, -hl * .88, 6.5, s * W * .16);
      });
      S(c, [[-hl * .8, 2.4], [hl * .9, 2.4], [hl, 3.2], [hl * .9, 4.2], [hl * .45, 5.8], [hl * .15, 7.6], [-hl * .3, 8.6], [-hl * .6, 7.8], [-hl * .92, 6], [-hl * .92, 3]], W * .36, { te: .4 });
      B(dark, L * .6, .8, W * .5, 0, 1.4, 0);
      B(a, 4, .9, W, hl * .95, 1.6, 0);
      B(dark, L * .14, 1.6, W * .2, hl * .06, 8.2, 0);
      B(glass, L * .1, 3, W * .16, hl * .12, 9, 0, -.45);
      B(a, 3, 2, 3, -hl * .02, 9, 0);
      B(c, L * .3, 5, .9, -hl * .48, 10.6, 0, .06);
      B(a, 5, .8, W * .95, -hl * .94, 11.2, 0); B(a, 3.5, .8, W * .95, -hl * .88, 9.5, 0);
      M((s) => B(HL, 1, 1.2, 1.6, hl * .98, 3.4, s * 1.2));
      B(TL, .8, 1.2, 2, -hl * .97, 8.5, 0);
      break;
    }
    case 'DRIFT': {     // low coupe with wide flared arches, tall wing, accent stripes
      const d = 12.5, ww = 7.5, wz = hw - ww / 2 + .8, b = d / 2 + .8;
      M((s) => {
        wheel(hl * .58, s * wz, d, ww, 0, chrome); wheel(-hl * .58, s * wz, d + .5, ww + 1, 0, chrome);
        fend(hl * .58, s * wz, d, ww, a); fend(-hl * .58, s * wz, d + .5, ww + 1, a);
        B(dark, 1.2, 5, 1.2, -hl * .9, b + 8, s * W * .3);
        B(a, L * .5, .3, .9, 0, 6.4, s * (W * .45 + .2));
      });
      under(b, .65, .88);
      coupe({ belt: 11.8, nose: 10.6, tail: 11.2, cx: 6, dx: -14.5, g: [5, -.5, -8, -13.5], roof: 15.8, gw: 14.4, bw: W * .9, rc: a, hood: .2 });
      B(a, 4.5, .8, W * .98, -hl * .95, b + 8.4, 0);
      B(dark, 1.5, 1.4, W * .9, hl * .98, 3, 0); B(dark, 1.5, 1.4, W * .9, -hl * .98, 3, 0);
      head(9.6, W * .2, 1.2, .65); tail(9.8, W * .2, 1.2, .65);
      break;
    }
    case 'RALLYCROSS': {   // wide, low rally hatch: big flares, hood scoop, huge wing
      const d = 13, ww = 7.5, wz = hw - ww / 2 + 1, b = d / 2 + 1.8;
      M((s) => {
        wheel(hl * .56, s * wz, d, ww, 8, steel); wheel(-hl * .56, s * wz, d, ww, 8, steel);
        fend(hl * .56, s * wz, d, ww, a); fend(-hl * .56, s * wz, d, ww, a);
        B(dark, 1.2, 8, 1.2, -hl * .9, b + 9, s * W * .34); B(a, 6, 5, .6, -hl * .95, b + 11, s * hw);
        B(a, L * .4, .8, 1.6, 0, b + .6, s * (hw + .5));
      });
      under(b, .68, .88);
      coupe({ belt: 14, nose: 12.4, tail: 13.6, cx: 7, dx: -11, g: [5, -2, -14, -17], roof: 19, gw: 15.6, bw: W * .95, rc: a, hood: .3, te: .08, tv: .22 });
      B(dark, 5, 1.4, W * .3, hl * .4, 14.2, 0);
      B(a, 6, 1, W, -hl * .95, b + 12, 0);
      [-6, -2, 2, 6].forEach((z) => B(HL, 2, 2.2, 2.2, hl * .66, 12.8, z * W / 23));
      head(b + 3.4, 3, 2, .66); tail(b + 3.8, 3, 2, .7);
      bumpers(dark, b + .8, 1.8, .92);
      break;
    }
    case 'KART': {      // tiny open kart: floor pan, side pods, bucket seat, driver with helmet, steering wheel
      const d = 7;
      M((s) => {
        wheel(hl * .6, s * (hw - 2), d, 4, 0, steel); wheel(-hl * .55, s * (hw - 2), d + 1, 5.5, 0, steel);
        B(a, L * .34, 2.6, 3, 0, 4.4, s * (hw - 4));
        B(dark, 1, .8, 3, hl * .6, d / 2, s * (hw - 4.5));
      });
      B(c, L * .9, 1.2, W * .7, 0, 3.4, 0);
      B(a, 3, 3.2, W * .85, hl * .94, 4.4, 0);
      B(c, L * .3, 2.2, W * .4, hl * .55, 4.6, 0, -.1);
      B(dark, 3, 5, W * .34, -hl * .1, 6.4, 0); B(dark, 5, 4, 5, -hl * .5, 6, 0);
      B(a, 4, 5, 4.5, -hl * .04, 8.2, 0);
      B('#f4f1ea', 4, 4, 4, -hl * .02, 12, 0); B(glass, 1, 1.6, 3.2, hl * .02 + 2, 12.2, 0);
      B(dark, .8, 4, .8, hl * .26, 6.4, 0); B(dark, .8, .8, 5, hl * .26, 8.6, 0);
      B(dark, 1, 2, W * .8, -hl * .98, 4.2, 0);
      B('#f4f1ea', .6, 3.4, 4, hl * .94 + 1.6, 6.4, 0);
      break;
    }
    case 'DRAGSTER': {  // long thin rail: tiny front wheels, huge slicks, engine block, giant rear wing
      const df = 9, dr = 17, xf = hl * .8, xr = -hl * .62;
      M((s) => {
        wheel(xf, s * (hw - 2.5), df, 3, 0, chrome); wheel(xr, s * (hw - 3.5), dr, 10, 0, steel);
        B(dark, 1.2, 1.2, 1, xf, df, s * (hw - 5));
        B(dark, 1.2, 12, .8, -hl * .9, 11, s * W * .4);
        Cy(chrome, 1.4, 5, 1.4, -hl * .42, 11, s * 2.6);
      });
      B(dark, 1.2, .8, W * .8, xf, df / 2, 0); B(dark, 1.2, .8, W * .45, xr, dr / 2, 0);
      B(c, L * .82, 3, 4.5, 0, 4.5, 0);
      B(c, L * .28, 2.2, 3.5, hl * .62, 3.8, 0, -.05);
      B(a, 3, .6, W * .7, hl * .86, 2.2, 0);
      B(glass, 7, 2.4, 3.6, -hl * .16, 6.6, 0); B(a, 3, 3, 3, -hl * .17, 8.4, 0);
      B(dark, L * .16, 5, 8, -hl * .5, 7, 0);
      B(a, 6, .8, W * 1.05, -hl * .94, 17, 0);
      B(TL, .8, 1.2, 3, -hl * .99, 6, 0);
      break;
    }
    default: B(c, L, 6, W, 0, 8, 0); [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach((q) => wheel(q[0] * hl * .58, q[1] * hw, 12, 6, 0));
  }
  polish(env, cr, body, W);
  solidify(env, cr, body, sp, W);
  return { grp, body, fw, sp, vr: 0, vp: 0 };
};
})();
