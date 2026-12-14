(function () {
'use strict';

/*GEOM-START*/
function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function wrapA(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t, f = (i) => 0.5 * ((2 * p1[i]) + (-p0[i] + p2[i]) * t + (2 * p0[i] - 5 * p1[i] + 4 * p2[i] - p3[i]) * t2 + (-p0[i] + 3 * p1[i] - 3 * p2[i] + p3[i]) * t3);
  return [f(0), f(1)];
}
function buildTrack(def) {
  const C = def.pts.map((q) => [q[0] * def.k, q[1] * def.k]), m = C.length, dense = [];
  for (let i = 0; i < m; i++) for (let s = 0; s < 40; s++) dense.push(catmull(C[(i + m - 1) % m], C[i], C[(i + 1) % m], C[(i + 2) % m], s / 40));
  const D = dense.length, cum = [0];
  for (let i = 1; i <= D; i++) { const a = dense[i - 1], b = dense[i % D]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = cum[D], n = Math.round(total / 14), ds = total / n, p = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const tg = i * ds;
    while (cum[j + 1] < tg) j++;
    const a = dense[j], b = dense[(j + 1) % D], f = (tg - cum[j]) / (cum[j + 1] - cum[j]);
    p.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f });
  }
  const th = [];
  for (let i = 0; i < n; i++) {
    const a = p[(i + n - 1) % n], b = p[(i + 1) % n], tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty);
    p[i].tx = tx / l; p[i].ty = ty / l; th.push(Math.atan2(ty, tx));
  }
  const k0 = th.map((_, i) => wrapA(th[(i + 1) % n] - th[(i + n - 1) % n]) / (2 * ds)), ks = [];
  for (let i = 0; i < n; i++) { let s = 0; for (let q = -5; q <= 5; q++) s += k0[(i + q + n) % n]; ks.push(s / 11); }
  const corner = ks.map((v) => Math.abs(v) > 0.0030);
  let s0 = corner.indexOf(false); if (s0 < 0) s0 = 0;
  const runs = []; let cur = null;
  for (let q = 0; q < n; q++) {
    const i = (s0 + q) % n;
    if (corner[i]) { if (!cur) cur = { a: i, len: 0 }; cur.len++; } else if (cur) { runs.push(cur); cur = null; }
  }
  if (cur) runs.push(cur);
  const merged = [];
  for (const r of runs) {
    const last = merged[merged.length - 1];
    if (last) { const gap = (r.a - (last.a + last.len) + 2 * n) % n; if (gap < 6) { last.len = gap + last.len + r.len; continue; } }
    merged.push({ a: r.a, len: r.len });
  }
  const kerbs = merged.map((r) => ({ a: (r.a - 3 + n) % n, len: r.len + 6 })).filter((r) => r.len >= 14);
  const cid = new Int8Array(n).fill(-1);
  merged.filter((r) => r.len >= 8).forEach((r, c) => { for (let q = 0; q < r.len; q++) cid[(r.a + q) % n] = c; });
  const xs = p.map((q) => q.x), ys = p.map((q) => q.y);
  const bb = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
  const t = { def, n, ds, p, cid, kerbs, total, ks, bb, laps: def.laps || 3, name: def.name || '' };
  decorate(t, def);
  return t;
}
/* Paint surfaces (0 asphalt, 1 dirt, 2 snow, 3 ice) and road width along the loop. Zones are fractions of the lap. */
function decorate(t, def) {
  const n = t.n, surf = t.surf = new Uint8Array(n).fill(def.base != null ? def.base : def.snow ? 2 : 0), wd = t.wd = new Float32Array(n).fill(def.width);
  t.dirtRuns = []; t.iceRuns = []; t.asphRuns = [];
  const paint = (zones, code, out) => {
    for (const [f0, f1] of zones || []) {
      const a = Math.floor(f0 * n), len = Math.floor((f1 - f0) * n);
      out.push({ a, len });
      for (let q = 0; q < len; q++) surf[(a + q) % n] = code;
    }
  };
  paint(def.dirt, 1, t.dirtRuns); paint(def.ice, 3, t.iceRuns); paint(def.asph, 0, t.asphRuns);
  for (const [c, hl, f] of def.wz || []) for (let i = 0; i < n; i++) {
    let u = Math.abs(i / n - c); u = Math.min(u, 1 - u) / hl;
    if (u < 1) wd[i] += def.width * (f - 1) * (u <= .55 ? 1 : .5 + .5 * Math.cos(Math.PI * (u - .55) / .45));
  }
}
function makeTrees(tr, seed) {
  const r = mulberry(seed), b = tr.bb, out = [];
  const x0 = b.x0 - 420, x1 = b.x1 + 420, y0 = b.y0 - 420, y1 = b.y1 + 420;
  const big = tr.total > 16000, MX = big ? Math.min(2600, Math.round(620 * tr.total / 10000)) : 620;
  for (let t = 0; t < (big ? 9000 : 5000) && out.length < MX; t++) {
    let x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0); const rad = 14 + r() * 14;
    if (big) { const i = (r() * tr.n) | 0, l = (r() < .5 ? 1 : -1) * (tr.wd[i] / 2 + rad + 50 + r() * 400); x = tr.p[i].x - tr.p[i].ty * l; y = tr.p[i].y + tr.p[i].tx * l; }
    let md = 1e9, mi = 0;
    for (let i = 0; i < tr.n; i += 2) { const q = tr.p[i], d = Math.hypot(x - q.x, y - q.y); if (d < md) { md = d; mi = i; } }
    if (md < tr.wd[mi] / 2 + rad + 46 || md > 460) continue;
    let ok = true;
    for (const o of out) if (Math.hypot(o.x - x, o.y - y) < o.r + rad + 4) { ok = false; break; }
    if (ok) out.push({ x, y, r: rad });
  }
  return out;
}
/* Where to put dirt, ice and narrow/wide stretches. Ice only goes on gentle bends; the start grid stays on plain road. */
function planZones(t, rng, theme) {
  const n = t.n, R = t.ks.map((k) => 1 / Math.max(1e-4, Math.abs(k))), used = [], snow = theme === 'snow' || theme === 'xmas';
  const place = (len, ok) => {
    for (let k = 0; k < 30; k++) {
      const f0 = .08 + rng() * (.86 - len), f1 = f0 + len;
      if (used.some(([x, y]) => f1 + .03 > x && f0 - .03 < y) || (ok && !ok(f0, f1))) continue;
      used.push([f0, f1]); return [f0, f1];
    }
    return null;
  };
  const gentle = (f0, f1) => { for (let i = Math.floor(f0 * n); i < Math.floor(f1 * n); i++) if (R[i] < 260) return false; return true; };
  const dirt = [], ice = [], asph = [], wz = [];
  if (theme === 'rally') {          // gravel all the way round, with at most one short strip of tarmac
    for (let k = Math.floor(rng() * 2); k > 0; k--) { const z = place(.05 + rng() * .06); if (z) asph.push(z); }
  } else if (theme === 'ice') {     // frozen lake: snow with long sheets of ice, bends included
    const want = .5 + rng() * .15;
    for (let k = 0, cov = 0; k < 80 && cov < want; k++) { const len = .08 + rng() * .09, z = place(len); if (z) { ice.push(z); cov += len; } }
  } else {
    for (let k = Math.floor(rng() * (snow ? 2 : 3.2)); k > 0; k--) { const z = place(.07 + rng() * .10); if (z) dirt.push(z); }
    for (let k = Math.floor(rng() * (snow ? 3 : 2.2)); k > 0; k--) { const z = place(.06 + rng() * .06, gentle); if (z) ice.push(z); }
  }
  for (let k = 1 + Math.floor(rng() * 3), tries = 0; k > 0 && tries < 40; tries++) {
    const hl = .05 + rng() * .04, c = .14 + hl + rng() * (.74 - 2 * hl);
    if (wz.some((w) => Math.abs(w[0] - c) < .2)) continue;
    wz.push([c, hl, rng() < .6 ? .62 + rng() * .2 : 1.05 + rng() * .2]); k--;
  }
  return { dirt, ice, asph, wz };
}
/* Jump ramps: only on long, plain, gentle stretches, so a car that takes off has road to land on. */
function planRamps(t, rng) {
  const n = t.n, L = 90, H = 32, span = Math.ceil((L + 280) / t.ds), out = [];
  for (let k = rng() < .5 ? 1 : 2; k > 0; k--) {
    for (let tries = 0; tries < 300; tries++) {
      const i = Math.floor((.1 + rng() * .78) * n);
      if (i + span > n * .97 || out.some((r) => Math.abs(r.i - i) < n * .22)) continue;
      let ok = true, w = 1e9;
      for (let q = -4; q <= span && ok; q++) { const j = (i + q) % n; if (t.surf[j] === 3 || Math.abs(t.ks[j]) > 1 / 300) ok = false; w = Math.min(w, t.wd[j]); }
      if (!ok || w < 92) continue;
      const p = t.p[i];
      out.push({ i, x: p.x, y: p.y, tx: p.tx, ty: p.ty, c: (rng() - .5) * w * .24, hw: w * .3, L, H, s: H / L });
      break;
    }
  }
  return out;
}
/* สนามจริง (ย่อสเกล/วาดมือ): n=ชื่อ, c=ประเทศ, km=ความยาวจริง, L=ความยาวในเกม, p=จุดควบคุม (จุดแรกอยู่บนทางตรงสตาร์ท) */
const CIRCUITS = [
  { n: 'MONZA', c: 'อิตาลี', km: 5.79, L: 41688, p: [[270,530],[330,410],[395,290],[418,268],[425,225],[450,165],[490,125],[545,102],[620,108],[700,135],[755,157],[790,150],[850,158],[905,162],[918,185],[900,260],[880,295],[830,300],[765,305],[680,330],[570,360],[495,388],[470,420],[438,450],[400,520],[340,640],[290,730],[245,775],[205,745],[190,700],[210,640],[245,585]] },
  { n: 'SPA', c: 'เบลเยียม', km: 7.0, L: 50400, p: [[270,690],[215,740],[165,788],[140,792],[142,740],[160,670],[195,600],[240,553],[262,515],[298,488],[350,425],[420,362],[500,305],[580,255],[660,200],[685,190],[718,207],[768,180],[830,225],[885,285],[850,278],[810,258],[740,300],[650,345],[615,375],[612,430],[655,462],[740,467],[830,488],[832,545],[870,560],[940,590],[935,650],[905,675],[850,680],[760,670],[690,640],[660,580],[640,550],[580,540],[520,540],[470,570],[420,595],[360,630],[320,640],[300,660]] },
  { n: 'SILVERSTONE', c: 'อังกฤษ', km: 5.89, L: 42408, p: [[190,38],[225,62],[255,92],[262,110],[258,135],[245,160],[258,185],[275,205],[268,225],[290,235],[325,205],[355,165],[383,120],[372,90],[392,78],[420,92],[437,118],[446,160],[448,195],[435,222],[405,240],[370,243],[330,245],[312,262],[280,275],[250,272],[220,250],[180,215],[130,175],[75,150],[55,150],[60,125],[95,112],[115,80],[122,52],[125,35],[152,28]] },
  { n: 'SUZUKA', c: 'ญี่ปุ่น', km: 5.81, L: 41832, br: 1, p: [[435,142],[500,125],[560,108],[595,103],[612,130],[605,152],[570,158],[540,165],[520,187],[490,185],[465,215],[450,238],[420,232],[395,225],[392,280],[408,325],[395,355],[383,367],[340,347],[295,335],[250,318],[232,300],[245,325],[280,360],[285,392],[250,425],[180,455],[148,490],[150,520],[180,535],[220,515],[265,470],[300,440],[340,395],[365,355],[372,330],[358,290],[350,250],[342,215],[352,185],[345,150],[375,150]] },
  { n: 'NORDSCHLEIFE', c: 'เยอรมนี', km: 20.8, L: 149760, eo: 19.3, e: [[0,620],[0.3,598],[0.8,580],[1.2,570],[1.7,554],[2.1,572],[2.5,582],[2.8,572],[3.2,550],[3.6,528],[4.0,512],[4.3,470],[4.6,450],[5.0,470],[5.3,478],[5.8,462],[6.2,458],[6.6,440],[7.0,408],[7.5,365],[8.0,320],[8.3,360],[8.7,358],[9.3,385],[9.8,408],[10.3,430],[10.8,490],[11.3,530],[11.8,556],[12.2,578],[12.7,618],[13.0,606],[13.4,580],[13.7,568],[14.0,536],[14.3,550],[14.6,566],[14.8,560],[14.95,538],[15.3,545],[15.7,535],[16.0,530],[16.3,553],[16.7,548],[17.0,562],[17.5,556],[18.0,553],[18.5,558],[19.0,572],[19.5,585],[19.8,580],[20.4,598],[20.8,620]], p: [[560,500],[500,545],[450,590],[420,610],[385,590],[350,572],[330,530],[285,470],[272,420],[270,360],[272,320],[296,282],[320,245],[345,220],[385,165],[400,128],[420,102],[460,98],[495,100],[540,100],[590,94],[620,108],[650,125],[690,142],[720,152],[760,168],[790,188],[770,198],[800,190],[830,182],[870,172],[900,155],[925,160],[940,190],[945,230],[925,250],[905,262],[885,290],[860,305],[820,335],[770,350],[735,345],[742,372],[768,398],[740,412],[690,425],[640,455],[600,480]] },
  { n: 'COTA', c: 'สหรัฐฯ', km: 5.51, L: 39672, p: [[230,711],[340,758],[430,800],[460,806],[448,770],[415,720],[402,690],[430,640],[470,600],[483,578],[492,535],[520,500],[535,460],[550,420],[570,402],[610,405],[648,410],[680,385],[700,345],[722,335],[748,355],[790,335],[845,308],[885,230],[918,125],[905,115],[850,145],[700,210],[560,280],[440,342],[358,388],[375,420],[425,455],[437,470],[405,492],[385,488],[330,460],[305,440],[320,465],[372,520],[387,540],[380,580],[372,595],[340,615],[315,620],[260,590],[190,548],[175,545],[120,590],[62,635],[75,650],[130,675]] },
  { n: 'LE MANS', c: 'ฝรั่งเศส', km: 13.63, L: 98136, p: [[162,265],[165,225],[158,185],[150,150],[175,135],[205,115],[235,95],[262,88],[285,55],[310,48],[335,70],[352,95],[378,125],[392,190],[405,235],[415,275],[428,320],[438,355],[448,385],[465,430],[485,490],[505,550],[515,600],[522,650],[525,700],[526,750],[524,795],[512,820],[470,812],[420,797],[380,783],[345,765],[310,740],[285,712],[270,680],[240,682],[228,675],[225,640],[205,620],[185,575],[172,525],[172,480],[165,440],[178,395],[182,350],[172,300]] }
];
/* สะพาน: หาจุดที่ถนนตัดกันเอง แล้วยกช่วงหลัง (ดัชนีมากกว่า) ขึ้นเป็นสะพาน; lift = ความสูงผิวถนน, bh = ความสูงใต้พื้นสะพาน (ให้รถลอดได้) */
const GP_T = 18500;   // สนามจริงย่อให้ขับรอบละ ~40-50 วินาที (ความยาวเกมหน่วย)
function bridge(t) {
  const n = t.n, H = 80, RAMP = 44, late = new Set();
  for (let i = 0; i < n; i++) for (let j = i + 80; j < n && j - i <= n - 80; j++) if (Math.hypot(t.p[i].x - t.p[j].x, t.p[i].y - t.p[j].y) < t.wd[i] * .9) late.add(j);
  const js = [...late].sort((a, b) => a - b), cl = [];
  for (const j of js) { const c = cl[cl.length - 1]; if (c && j - c[1] < 30) c[1] = j; else cl.push([j, j]); }
  if (!cl.length) return;
  const lift = t.lift = new Float32Array(n), bh = t.bh = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let d = 1e9; for (const [lo, hi] of cl) { const a = lo - 4, b = hi + 4; d = Math.min(d, i >= a && i <= b ? 0 : Math.min(Math.abs(i - a), Math.abs(i - b), n - Math.abs(i - a), n - Math.abs(i - b))); }
    const u = 1 - Math.min(1, d / RAMP); lift[i] = H * u * u * (3 - 2 * u); bh[i] = lift[i] > H * .8 ? lift[i] - 9 : 0;   // ช่วงข้ามถนน = พื้นสะพานหนา 9, ช่วงทางขึ้น = คันดินตันลงถึงพื้น
  }
}
/* A random loop: an ellipse bent by a few harmonics. Kept only if every bend is drivable and the road never comes near itself. */
function genTrack(seed, force) {
  const rng = mulberry(seed), roll = rng();
  const GP = force === 'gp' ? CIRCUITS[seed % CIRCUITS.length] : null;
  const theme = GP ? 'road' : force && force !== 'random' ? force : roll < .26 ? 'road' : roll < .38 ? 'rain' : roll < .50 ? 'snow' : roll < .76 ? 'rally' : 'ice';
  const snow = theme === 'snow' || theme === 'ice' || theme === 'xmas', W0 = GP ? 74 : (100 + rng() * 40) * (theme === 'ice' ? 1.12 : 1);
  let best = null;
  if (GP) {   // โค้งแคบเกินไปจะตัดมุมจุดควบคุมให้มนขึ้น (Chaikin) จนรัศมีโค้งต่ำสุด >= 105
    let pts = GP.p, t;
    for (let it = 0; it < 60; it++) {
      const base = { k: 1, width: W0, snow }; base.k = GP_T / buildTrack({ ...base, pts }).total; t = buildTrack({ ...base, pts });
      let mr = 1e9; for (let i = 0; i < t.n; i++) mr = Math.min(mr, 1 / Math.max(1e-4, Math.abs(t.ks[i])));
      if (mr >= 88) break;
      { const L = pts.length; pts = pts.map((q, i) => { const u = pts[(i + L - 1) % L], w = pts[(i + 1) % L]; return [q[0] * .5 + (u[0] + w[0]) * .25, q[1] * .5 + (u[1] + w[1]) * .25]; }); }   // ผ่อนมุมจุดควบคุมให้โค้งหักศอกกว้างขึ้น
    }
    best = { t };
  }
  for (let attempt = 0; attempt < (GP ? 0 : 80); attempt++) {
    const a = 1120 + rng() * 480, b = 560 + rng() * 360, tw = .7 + rng() * 1.1, h = [];   // tw: how twisty this attempt is
    for (let j = 2; j <= 8; j++) h.push([j, (j < 4 ? .16 : j < 6 ? .10 : .06) * tw * rng(), rng() * 6.283]);
    const at = (th) => { let r = 1; for (const [j, A, ph] of h) r += A * Math.cos(j * th + ph); r = Math.max(.4, r); return [a * r * Math.cos(th), b * r * Math.sin(th)]; };
    const ring = (th0) => Array.from({ length: 36 }, (_, k) => at(th0 + k / 36 * 2 * Math.PI));
    const base = { k: 1, width: W0, snow };
    const probe = buildTrack({ ...base, pts: ring(0) });
    let s0 = 0, sv = 1e9;   // start on the straightest stretch
    for (let i = 0; i < probe.n; i++) {
      let m = 0;
      for (let q = -6; q <= 14; q++) m += Math.abs(probe.ks[(i + q + probe.n) % probe.n]);
      if (m < sv) { sv = m; s0 = i; }
    }
    const sp = probe.p[s0];
    let pts = ring(Math.atan2(sp.y / b, sp.x / a));
    if (rng() < .5) pts = [pts[0], ...pts.slice(1).reverse()];
    const t = buildTrack({ ...base, pts });
    let minR = 1e9, gap = 1e9;
    for (let i = 0; i < t.n; i++) minR = Math.min(minR, 1 / Math.max(1e-4, Math.abs(t.ks[i])));
    for (let i = 0; i < t.n; i++) for (let j = i + 70; j <= Math.min(t.n - 1, i + t.n - 70); j++) gap = Math.min(gap, Math.hypot(t.p[i].x - t.p[j].x, t.p[i].y - t.p[j].y));
    const corners = new Set(Array.from(t.cid).filter((c) => c >= 0)).size;
    const score = Math.min(minR / 105, gap / (W0 * 1.25 + 40), t.total / 5800, 13500 / t.total, corners / 4);
    if (!best || score > best.score) best = { t, score };
    if (score >= 1) break;
  }
  const t = best.t, zones = planZones(t, rng, theme);
  if (GP && GP.br) bridge(t);
  if (GP && GP.e) t.elev = { e: GP.e, o: GP.eo, s: GP_T / GP.L };   // กราฟความสูงจริง (กม., เมตร) ใช้ปั้นภูมิประเทศ
  if (GP) { zones.dirt = []; zones.ice = []; zones.wz = []; }   // สนามจริง: ยางมะตอยล้วน
  t.def = { width: W0, snow, theme, base: theme === 'rally' ? 1 : null, ...zones };
  decorate(t, t.def);
  t.ramps = GP ? [] : planRamps(t, rng);
  t.def.rain = theme === 'rain' || (theme === 'rally' && rng() < .35);
  t.seed = seed; t.theme = theme; t.gp = !!GP; t.name = GP ? GP.n : 'TRACK ' + String(seed % 10000).padStart(4, '0');
  return t;
}
/*GEOM-END*/

/* ข้อมูลรถอยู่ใน cars.js (window.CL_CARS) */
const CARS = window.CL_CARS;

/* AI pacing: the dials that decide how good the opponents are. Ranges are drawn per opponent per race. */
const AI = {
  LA: 64,                 // look-ahead in samples (~14 units each)
  cruise: [.93, .985],    // straight-line speed as a fraction of the car's top speed
  margin: [.84, .95],     // fraction of the cornering limit they dare to carry
  flub: [.05, .13],       // chance per corner, per lap, of braking far too late
  belief: [.95, 1.12],    // how strongly they think the brakes bite (>1 = brake late)
  aware: [.3, 1]          // how well they allow for slippery ground when braking (1 = fully)
};
const TH = {
  grass: { ground: '#9aa24a', edge: '#e9e6df', road: '#565c64', line: 'rgba(255,255,255,.55)', kerbA: '#d8412f', kerbB: '#f4f1ea', t1: '#d9822b', t2: '#e6ae3a', spray: '#c3d0a8', thumb: '#4b5560' },
  snow:  { ground: '#e3e8f4', edge: '#6d8196', road: '#9aa8b8', line: 'rgba(255,255,255,.85)', kerbA: '#2f6fb5', kerbB: '#f4f8fb', t1: '#3a6a78', t2: '#eef4f8', spray: '#f4f8fb', thumb: '#7d8da0' }
};
TH.xmas = { ground: '#eef2f8', edge: '#f4f1ea', road: '#4d5560', line: 'rgba(255,255,255,.8)', kerbA: '#d8412f', kerbB: '#f4f8fb', t1: '#1f6b3a', t2: '#3b9a58', spray: '#f4f8fb', thumb: '#7d8da0' };
TH.dust = { ground: '#d2a246', edge: '#e9e6df', road: '#8a6a47', line: 'rgba(255,255,255,.4)', kerbA: '#d8412f', kerbB: '#f4f1ea', t1: '#6f8236', t2: '#a8a94a', spray: '#c9b48a', thumb: '#8a5e3b' };
const THEMES = [['random', 'สุ่ม'], ['road', 'ถนนปกติ'], ['rain', 'ฝนตก'], ['snow', 'หิมะ'], ['xmas', 'คริสต์มาส'], ['rally', 'ลูกรัง'], ['ice', 'น้ำแข็ง'], ['gp', 'สนามจริง']];
const $ = (s) => document.querySelector(s);
const cv = $('#game'), g = cv.getContext('2d');
const menuEl = $('#menu'), endEl = $('#end'), touchEl = $('#touch'), rotEl = $('#rot');

/* ---------- track assets ---------- */
function pathRange(tr, a, len) {
  const p = new Path2D();
  for (let q = 0; q < len; q++) { const s = tr.p[(a + q) % tr.n]; if (q === 0) p.moveTo(s.x, s.y); else p.lineTo(s.x, s.y); }
  return p;
}
/* ภูมิประเทศตามกราฟความสูงจริง: ความสูงต่อจุดบนถนน -> ตารางพื้นที่ (ใกล้ที่สุด + เบลอ) + เนินสุ่มเล็กน้อย; ใช้แสดงผลอย่างเดียว */
function elevField(t, base) {
  const n = t.n, e = t.elev.e, Lk = e[e.length - 1][0], S = 7.2 * (t.elev.s || 1), C = 250;   // 1 ม. จริง = 7.2 หน่วยเกม (ย่อ 0.9 เท่ากับความยาว)
  const at = (km) => { let k = 1; while (k < e.length - 1 && e[k][0] < km) k++; const a = e[k - 1], b = e[k]; return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (km - a[0]) / (b[0] - a[0]))); };
  let H = new Float32Array(n), mean = 0;
  for (let i = 0; i < n; i++) { H[i] = at((t.elev.o + i / n * Lk) % Lk); mean += H[i] / n; }
  { const Hs = new Float32Array(n); for (let i = 0; i < n; i++) { let a = 0; for (let d = -6; d <= 6; d++) a += H[(i + d + n) % n]; Hs[i] = (a / 13 - mean) * S; } H = Hs; }
  const b = t.bb, x0 = b.x0 - 3000, y0 = b.y0 - 3000, w = Math.ceil((b.x1 - b.x0 + 6000) / C) + 1, h = Math.ceil((b.y1 - b.y0 + 6000) / C) + 1;
  let g = new Float32Array(w * h);
  const st = 4, m = Math.ceil(n / st), sx = new Float32Array(m), sy = new Float32Array(m), sh = new Float32Array(m);
  for (let j = 0; j < m; j++) { const q = t.p[j * st]; sx[j] = q.x; sy[j] = q.y; sh[j] = H[j * st]; }
  for (let iy = 0; iy < h; iy++) for (let ix = 0; ix < w; ix++) {
    const x = x0 + ix * C, y = y0 + iy * C; let bd = 1e18, bh = 0;
    for (let j = 0; j < m; j++) { const d = (sx[j] - x) * (sx[j] - x) + (sy[j] - y) * (sy[j] - y); if (d < bd) { bd = d; bh = sh[j]; } }
    g[iy * w + ix] = bh;
  }
  for (let it = 0; it < 8; it++) {   // เบลอให้ลาดเรียบ ไม่เป็นหน้าผา
    const o = new Float32Array(w * h);
    for (let iy = 0; iy < h; iy++) for (let ix = 0; ix < w; ix++) { let a = 0, c = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = ix + dx, Y = iy + dy; if (X >= 0 && X < w && Y >= 0 && Y < h) { a += g[Y * w + X]; c++; } } o[iy * w + ix] = a / c; }
    g = o;
  }
  return (x, y) => {
    const fx = Math.min(w - 1.001, Math.max(0, (x - x0) / C)), fy = Math.min(h - 1.001, Math.max(0, (y - y0) / C)), ix = fx | 0, iy = fy | 0, u = fx - ix, v = fy - iy;
    return g[iy * w + ix] * (1 - u) * (1 - v) + g[iy * w + ix + 1] * u * (1 - v) + g[(iy + 1) * w + ix] * (1 - u) * v + g[(iy + 1) * w + ix + 1] * u * v + .12 * base(x, y);
  };
}
function newTrack(seed = themePick === 'gp' ? circPick : Math.floor(Math.random() * 1e9)) {
  const t = genTrack(seed, themePick), n = t.n; t.laps = lapsPick;
  { const rg = mulberry(seed + 99); t.cones = [];   // orange-white traffic cones scattered on the road, away from the grid and the ramps
    for (let k = 0; k < 40 && t.cones.length < 18; k++) {
      const i = Math.floor((.08 + rg() * .86) * n), l = (rg() - .5) * t.wd[i] * .7, p = t.p[i];
      if (t.ramps.some((r) => (i - r.i + n) % n < 40 || (r.i - i + n) % n < 8) || (t.lift && t.lift[i] > 1)) continue;
      const x = p.x - p.ty * l, y = p.y + p.tx * l; t.cones.push({ x, y, ox: x, oy: y, z: 0, vx: 0, vy: 0, vz: 0, hit: 0, lay: 0, rz: 0, yaw: 0, sp: 0 });
    } }
  { const rh = mulberry(seed + 7), p1 = rh() * 6.28, p2 = rh() * 6.28, p3 = rh() * 6.28, p4 = rh() * 6.28;   // เนินเขา: ความสูงพื้นที่ตำแหน่ง (x, y) ใช้แสดงผลอย่างเดียว
    const fl = themePick === 'gp' ? .1 : 1;   // สนามจริง: ถนนเกือบเรียบตามสนาม (ยกเว้นที่มีกราฟความสูงจริง)
    t.E = (x, y) => fl * (30 * Math.sin(x * .0043 + p1) * Math.cos(y * .0037 + p2) + 16 * Math.sin((x + y) * .0071 + p3) + 6 * Math.sin((x - y) * .013 + p4)); if (t.elev) t.E = elevField(t, t.E); }
  t.th = t.def.theme === 'xmas' ? TH.xmas : t.def.snow ? TH.snow : t.def.theme === 'rally' ? TH.dust : TH.grass;
  t.pathAll = pathRange(t, 0, n); t.pathAll.closePath();
  t.dirtP = t.dirtRuns.map((r) => pathRange(t, r.a, r.len));
  t.iceP = t.iceRuns.map((r) => pathRange(t, r.a, r.len));
  t.asphP = t.asphRuns.map((r) => pathRange(t, r.a, r.len));
  t.trees = makeTrees(t, seed + 1);
  return t;
}

/* ---------- state ---------- */
let sel = { car: 0 };
try { const s = JSON.parse(localStorage.getItem('apex:sel') || 'null'); if (s && CARS[s.car]) sel = { car: s.car }; } catch (e) {}
let themePick = 'random';
try { const th = localStorage.getItem('apex:theme'); if (th && THEMES.some((q) => q[0] === th)) themePick = th; } catch (e) {}
let circPick = 0;
try { const c = +localStorage.getItem('apex:circ'); if (c >= 0 && c < CIRCUITS.length) circPick = c; } catch (e) {}
const DIFFS = { easy: { n: 'ง่าย', k: [.9, 2] }, normal: { n: 'ปกติ', k: [1, 1] }, hard: { n: 'โหด', k: [1.03, .4] } };   // k = [AI speed scale, AI mistake scale]
const LAPS = [1, 3, 5];
const store = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
let diffPick = DIFFS[store('apex:diff')] ? store('apex:diff') : 'normal';
let lapsPick = LAPS.includes(+store('apex:laps')) ? +store('apex:laps') : 3;
/* ---------- โหมดจัดอันดับตามประเภทรถ (5 แรงค์ x 3 ดิวิชัน: ยิ่งสูงยิ่งชนะยาก) — ช่วง RP/ดิวิชันคำนวณใน ranked.js; ที่นี่เหลือแค่ชื่อไทย สี และความยากบอทของแต่ละแรงค์หลัก ---------- */
const RANKS = [
  { id: 'bronze',   n: 'BRONZE',   th: 'ทองแดง',   col: '#cd7f32', ai: [.85, 2.2] },
  { id: 'silver',   n: 'SILVER',   th: 'เงิน',     col: '#c0c7d1', ai: [.92, 1.5] },
  { id: 'gold',     n: 'GOLD',     th: 'ทอง',      col: '#f2c230', ai: [.98, 1.0] },
  { id: 'platinum', n: 'PLATINUM', th: 'แพลทินัม', col: '#67d4ef', ai: [1.02, .55] },
  { id: 'legend',   n: 'LEGEND',   th: 'ตำนาน',    col: '#ff6b4a', ai: [1.06, .25] }
];
const RK = window.CL_RANKED;   // ranked.js: ตาราง RP / Match ID / เก็บสถิติ (ถ้าโหลดไม่ขึ้น แรงค์จะไม่ให้คะแนน แต่เกมเล่นได้ปกติ)
let match = null;              // แมตช์แรงค์ที่กำลังแข่ง {id, mode, cls, n} — สร้างตอนเริ่มแข่งเท่านั้น
let raceMode = store('apex:mode') === 'ranked' ? 'ranked' : 'quick';
const loadRankMap = () => { try { return JSON.parse(localStorage.getItem('apex:rank') || '{}') || {}; } catch (e) { return {}; } };
const saveRankMap = (m) => { try { localStorage.setItem('apex:rank', JSON.stringify(m)); } catch (e) {} };
const classPts = (cls) => Math.max(0, Math.round(+loadRankMap()[cls] || 0));
function rankOf(pts) {   // ขั้นแรงค์คำนวณจาก RP ทุกครั้ง (ranked.js: rankInfo) แล้วใส่ชื่อไทย/สี/ความยากบอทของแรงค์หลัก
  const i = RK ? RK.rankInfo(pts) : { rp: Math.max(0, Math.round(+pts) || 0), rankIdx: 0, label: 'BRONZE III', isMax: false, pct: 0, nextAt: null, nextLabel: null, toNext: 0 };   // ranked.js โหลดไม่ขึ้น: ไม่ล้ม
  return { ...RANKS[i.rankIdx], ...i, idx: i.rankIdx, pts: i.rp, top: i.rankIdx === RANKS.length - 1 };
}
/* ---------- ช่วงเวลา (กลางวัน/พลบค่ำ/กลางคืน) & คุณภาพกราฟิก ---------- */
const TODS = [['day', 'กลางวัน'], ['sunset', 'พลบค่ำ'], ['night', 'กลางคืน']];
let todPick = TODS.some((q) => q[0] === store('apex:tod')) ? store('apex:tod') : 'day';
const GFX = {
  low:    { n: 'ต่ำ',   pr: 1,   shadows: false, shadowSize: 512,  rainN: 260, snowN: 240, maxDust: 220 },
  medium: { n: 'กลาง', pr: 1.5, shadows: true,  shadowSize: 1024, rainN: 480, snowN: 420, maxDust: 450 },
  high:   { n: 'สูง',  pr: 2,   shadows: true,  shadowSize: 2048, rainN: 700, snowN: 650, maxDust: 700 }
};
let gfxPick = GFX[store('apex:gfx')] ? store('apex:gfx') : ((window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window ? 'medium' : 'high');
const recs = () => { try { return JSON.parse(localStorage.getItem('apex:rec') || '{}'); } catch (e) { return {}; } };
function saveSel() { try { localStorage.setItem('apex:sel', JSON.stringify(sel)); } catch (e) {} }

let tr = newTrack(), car = CARS[sel.car], R = null, field = [], cam = { x: 0, y: 0 }, clk = 0, screen = 'home', cd = 0, flash = 0;
let dpr = 1, cw = 800, ch = 400, ins = { t: 0, b: 0, l: 16, r: 16 }, portrait = false;
const kb = { l: 0, r: 0, g: 0, b: 0 }, tc = { l: 0, r: 0, g: 0, b: 0 };
/* stuck timer: off the road and slower than STUCK_KMH for STUCK_SEC seconds -> put back on the track */
const STUCK_KMH = 30, STUCK_SEC = 5;
let stuckT = 0, stuckN = 0, backFlash = 0;
const coarse = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || 'ontouchstart' in window;
const rnd = (lo, hi) => lo + Math.random() * (hi - lo);

let paused = false;
/* ลำดับหน้าจอทั้งหมดผ่าน state machine (fsm.js, effect-machine): ส่ง event ได้ true ถ้า machine รับ; ถ้าโหลดไม่ได้ ใช้พฤติกรรมเดิม */
const FSM = window.CL_FSM || { send: () => true, get: () => '' }, nav = (ev) => FSM.send(ev), navTo = (d) => FSM.get() ? FSM.get().toLowerCase() : d;
const pauseEl = $('#pause'), pausB = $('#pausb');
function pauseGame() { if (paused || !(screen === 'race' || screen === 'countdown') || !nav('Pause')) return; paused = true; for (const k in kb) kb[k] = 0; for (const k in tc) tc[k] = 0; touchEl.querySelectorAll('.tb.on').forEach((b) => b.classList.remove('on')); SFX.vis && SFX.vis(true); pauseEl.hidden = false; try { $('#p-resume').focus({ preventScroll: true }); } catch (e) {} }
function resumeGame() { if (!paused) return; if (FSM.get() === 'PausedSettings') nav('Back'); if (!nav('Resume')) return; paused = false; pauseEl.hidden = true; $('#settings').hidden = true; SFX.vis && SFX.vis(false); lastT = performance.now(); }
const camB = $('#camb'), CAMS = ['มุมสูง', 'ตามหลังรถ', 'ในรถ'];
let camMode = 0;
try { camMode = Math.min(2, Math.max(0, parseInt(localStorage.getItem('apex:cam'), 10) || 0)); } catch (e) {}
function setCam(m) {
  camMode = m % 3; camB.textContent = 'กล้อง: ' + CAMS[camMode]; try { localStorage.setItem('apex:cam', String(camMode)); } catch (e) {}
  $('#camopts').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.m === camMode)));
}
camB.addEventListener('click', () => { setCam(camMode + 1); camB.blur(); });
const inMenu = () => screen === 'menu' || screen === 'home' || screen === 'garage' || screen === 'settings';
function setScreen(s) {
  screen = s;
  camB.hidden = pausB.hidden = !(s === 'race' || s === 'countdown');
  if (paused) { paused = false; pauseEl.hidden = true; SFX.vis && SFX.vis(false); }
  menuEl.hidden = s !== 'menu';
  $('#home').hidden = s !== 'home'; $('#garage').hidden = s !== 'garage'; $('#settings').hidden = s !== 'settings';
  endEl.hidden = s !== 'finish';
  touchEl.hidden = !(coarse && (s === 'race' || s === 'countdown'));
  updRot();
  if (s === 'garage') buildGarage();
  if (s === 'settings') fillSettings();
  const f = { home: '#hs', garage: '#gback', settings: '#sback', menu: '#start' }[s];
  if (f) { try { $(f).focus({ preventScroll: true }); } catch (e) {} }
}
function updRot() { rotEl.hidden = !(portrait && (screen === 'race' || screen === 'countdown')); }

/* Surface grip table. code: 0 asphalt, 1 dirt, 2 snow, 3 ice, 4 off the road. */
function surfS(code, cr) {
  const o = cr.off, w = cr.ice == null ? o : cr.ice;   // off: gravel and grass; ice: snow and ice (studs, 4WD, weight)
  const wet = tr.def.rain;   // rain: asphalt and dirt lose grip, grass turns to mud
  if (code === 0) return wet ? { gm: .72, tm: 1, dr: 0, tg: .96 } : { gm: 1, tm: 1, dr: 0, tg: 1 };
  if (code === 1) return { gm: (.5 + .45 * o) * (wet ? .8 : 1), tm: .35 + .65 * o, dr: wet ? 30 : 20, tg: 1 };
  if (code === 2) return { gm: .44 + .4 * w, tm: .4 + .6 * w, dr: 25, tg: .76 + .2 * w };
  if (code === 3) return { gm: .22 + .22 * w, tm: .4 + .6 * w, dr: 0, tg: .66 + .22 * w };
  return { gm: (.4 + .3 * o) * (wet ? .85 : 1), tm: .45 + .3 * o, dr: wet ? 170 : 140, tg: 1 };
}
/* Fastest speed that still lets the car's turn rate follow a bend of the track at sample i. */
function cornerV(cr, i) {
  const S = surfS(tr.surf[i], cr), T = cr.turn * Math.min(1, .55 + cr.grip * S.gm * .6) * S.tg;
  const r = 1 / Math.max(1e-4, Math.abs(tr.ks[i]));
  return Math.min(cr.top * S.tm, Math.min(1, .4 + .85 * S.gm) * (tr.def.rain ? .85 : 1) * (1 + .3 * aeroOf(cr).df) * r * T / (1 + .4 * r * T / cr.top));
}
function mkAI(cr) {
  const rk = raceMode === 'ranked' ? rankOf(classPts(car.t)) : null;
  const D = rk ? rk.ai : DIFFS[diffPick].k;
  const a = { cruise: Math.min(1, rnd(...AI.cruise) * D[0]), margin: rnd(...AI.margin) * D[0], pf: rnd(...AI.flub) * D[1], belief: rnd(...AI.belief), aw: rk && rk.idx >= 3 ? rnd(.75, 1) : rnd(...AI.aware),
    lane: rnd(-1, 1), ph: rnd(0, 6.28), tt: 0, vt: 0, g: 0, b: 0, off: 0, offT: 0, roll: {}, stuck: 0, rev: 0, base: new Float32Array(tr.n), ab: new Float32Array(tr.n) };
  for (let j = 0; j < tr.n; j++) {
    const S = surfS(tr.surf[j], cr);
    a.base[j] = Math.min(cr.top * S.tm * a.cruise, cornerV(cr, j) * a.margin);
    a.ab[j] = 950 * (.5 + .5 * (1 - (1 - S.gm) * a.aw)) * a.belief;
  }
  return a;
}
function mkRacer(cr, slot, ai) {
  const row = slot >> 1, k = 6 + row * 5, i = (tr.n - k) % tr.n, p = tr.p[i], off = (slot & 1 ? 1 : -1) * tr.wd[i] * .2;
  return { car: cr, x: p.x - p.ty * off, y: p.y + p.tx * off, h: Math.atan2(p.ty, p.tx), vx: 0, vy: 0, steer: 0, prog: -k, last: i, z: 0, vz: 0, air: false, ramp: null, done: 0, lapStart: 0, laps: [], dust: [], thr: 0, brk: 0, speed: 0, fin: 0, age: 0, ai: ai ? mkAI(cr) : null };
}
function buildRankedPool(playerCar) {
  const same = CARS.filter((c) => c.t === playerCar.t && c !== playerCar);
  const allCls = CARS.filter((c) => c.t === playerCar.t);
  const tints = ['#3b82f6', '#10b981', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#e11d48'];
  const out = [];
  const shuffled = same.slice().sort(() => Math.random() - .5);
  for (let k = 0; k < 7; k++) {
    if (k < shuffled.length) {
      out.push(shuffled[k]);
    } else {
      const base = allCls[k % allCls.length];
      out.push({ ...base, n: base.n + ' ' + (k + 1), base: base.n, c: tints[k % tints.length] });   // base = รุ่นจริง ใช้เลือกโมเดล/พฤติกรรม (n มีเลขต่อท้ายไว้โชว์เท่านั้น)
    }
  }
  return out;
}
function setup() {
  for (const c of tr.cones) Object.assign(c, { x: c.ox, y: c.oy, z: 0, vx: 0, vy: 0, vz: 0, hit: 0, lay: 0, rz: 0, sp: 0 });
  car = CARS[sel.car];
  const pool = raceMode === 'ranked' ? buildRankedPool(car) : CARS.filter((c) => c !== car).sort(() => Math.random() - .5).slice(0, 7);
  field = pool.map((c, k) => mkRacer(c, k < 4 ? k : k + 1, true));
  field.unshift(mkRacer(car, 4, false));
  R = field[0]; clk = 0; cam = { x: R.x, y: R.y, yaw: R.h };
  stuckT = 0; stuckN = 0; backFlash = 0; resetSkid();
}
function startRace() { if (!(nav('Start') || nav('Again') || nav('Restart'))) return; saveSel(); setup(); match = raceMode === 'ranked' && RK ? { id: RK.newId(), mode: 'ranked', cls: R.car.t, n: field.length } : null; if (match && rkRoll) { rkRoll.played = true; rkSave(); } cd = 3; flash = 0; setScreen('countdown'); }
function again() { if (raceMode === 'ranked') rkDraw(true); else tr = newTrack(); startRace(); }
function toMenu() { if (FSM.get() === 'PausedSettings') nav('Back'); if (!nav('Quit')) return; if (raceMode === 'ranked') rollRanked(true); else { tr = newTrack(); setup(); drawMap(); } setScreen('menu'); }

/* ---------- physics ---------- */
function nearest(x, y, from) {
  let bd = 1e18, bi = from;
  for (let k = -40; k <= 40; k++) {
    const i = (from + k + tr.n) % tr.n, q = tr.p[i], dx = x - q.x, dy = y - q.y, dd = dx * dx + dy * dy;
    if (dd < bd) { bd = dd; bi = i; }
  }
  return bi;
}
/* One physics step for any racer. I = { s: steer -1..1, g: throttle 0..1, b: brake 0..1 }. */
/* Traffic cones: a car that clips one knocks it flying and loses about 7% speed (the MONSTER just plows through). */
function coneStep(dt) {
  for (const c of tr.cones) {
    if (!c.hit) {
      for (const q of field) {
        if (q.z > 4) continue;
        const dx = c.x - q.x, dy = c.y - q.y, cs = Math.cos(q.h), sn = Math.sin(q.h), al = dx * cs + dy * sn, la = -dx * sn + dy * cs;
        if (Math.abs(al) > q.car.L / 2 + 3 || Math.abs(la) > q.car.W / 2 + 3) continue;
        const v = Math.hypot(q.vx, q.vy);
        if (v < 20) continue;
        c.hit = 1; c.yaw = Math.atan2(q.vy, q.vx); c.sp = (Math.random() < .5 ? -1 : 1) * (8 + Math.random() * 8);
        c.vx = q.vx * 1.2 + (la > 0 ? 1 : -1) * 90 * (.5 + Math.random()); c.vy = q.vy * 1.2 + (Math.random() - .5) * 120; c.vz = 260 + v * .35;
        if ((q.car.base || q.car.n) !== 'MONSTER') { q.vx *= .93; q.vy *= .93; }
        if (q === R) SFX.play('land');
        break;
      }
    } else if (!c.lay) {
      c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.vz -= 700 * dt; c.rz += c.sp * dt;
      if (c.z <= 0 && c.vz < 0) { c.z = 0; c.lay = 1; }
    } else { const f = Math.exp(-3 * dt); c.vx *= f; c.vy *= f; c.x += c.vx * dt; c.y += c.vy * dt; }
  }
}
let _cd = null, gR = null;
function groundAt(x, y) {   // ramp surface height under a point (0 on the road); gR = the ramp it belongs to
  gR = null;
  for (const r of tr.ramps) {
    const dx = x - r.x, dy = y - r.y;
    if (dx > 140 || dx < -140 || dy > 140 || dy < -140) continue;
    const u = dx * r.tx + dy * r.ty, l = -dx * r.ty + dy * r.tx - r.c;
    if (u >= 0 && u <= r.L && l >= -r.hw && l <= r.hw) { gR = r; return r.s * u; }
  }
  return 0;
}
function thud(q, code) {
  const col = code === 1 ? '#b58a60' : code === 2 || code === 3 || tr.def.snow ? '#f2f6fa' : '#d9dde1';
  for (let k = 0; k < 14 && q.dust.length < 120; k++) { const a = Math.random() * 6.28, sp = 40 + Math.random() * 90; q.dust.push({ x: q.x, y: q.y, z: q.z, vx: Math.cos(a) * sp + q.vx * .3, vy: Math.sin(a) * sp + q.vy * .3, life: 0, max: .5 + Math.random() * .4, r: 6 + Math.random() * 6, col }); }
}
/* แอโร: df = ดาวน์ฟอร์ซ (เกาะเพิ่มตามความเร็ว² และช่วยเบรก), cd = แรงต้านลมตอนปล่อยคันเร่ง, dr = ได้แรงดูด (slipstream) */
const AERO = { wec: { df: .5, cd: .7, dr: 1 }, open: { df: .3, cd: .9, dr: 1 }, sport: { df: .08, cd: 1.1, dr: .8 }, suv: { df: 0, cd: 1.6, dr: .6 }, truck: { df: 0, cd: 1.9, dr: .6 }, van: { df: 0, cd: 2.1, dr: .6 } };
const aeroOf = (cr) => AERO[cr.t] || AERO.sport;
function physics(q, dt, I) {
  const cr = q.car, bi = nearest(q.x, q.y, q.last), pc = tr.p[bi];
  let d = Math.hypot(q.x - pc.x, q.y - pc.y);
  const half = tr.wd[bi] / 2, code = d > half + 6 ? 4 : tr.surf[bi], S = surfS(code, cr); q.sc = code;
  const ae = aeroOf(cr), sr = Math.min(1.1, Math.hypot(q.vx, q.vy) / cr.top), sr2 = sr * sr;
  const grip = cr.grip * S.gm * (1 + ae.df * sr2);
  let top = cr.top * S.tm;
  const air = q.z > groundAt(q.x, q.y) + .5;
  if (sr > .5 && !air) {   // slipstream: ตามหลังคันหน้าใกล้ๆ แล้วลมต้านน้อยลง
    const hx = Math.cos(q.h), hy = Math.sin(q.h); let dft = 0;
    for (const o of field) {
      if (o === q) continue;
      const dx = o.x - q.x, dy = o.y - q.y, al = dx * hx + dy * hy;
      if (al < 25 || al > 150 || Math.abs(-dx * hy + dy * hx) > 14 || Math.abs(o.z - q.z) > 16) continue;
      dft = Math.max(dft, 1 - al / 150);
    }
    q.draft = dft; top *= 1 + .06 * ae.dr * dft;
  } else q.draft = 0;

  q.steer += (I.s - q.steer) * Math.min(1, dt * 10);
  q.thr += (I.g - q.thr) * Math.min(1, dt * 12);
  q.brk += (I.b - q.brk) * Math.min(1, dt * 12);

  let fx = Math.cos(q.h), fy = Math.sin(q.h);
  let vf = q.vx * fx + q.vy * fy;
  const sp = Math.hypot(q.vx, q.vy);
  const turn = cr.turn * q.steer * Math.min(1, Math.abs(vf) / 90) * Math.sign(vf || 1) * (1 - .4 * Math.min(1, sp / cr.top)) * Math.min(1, .55 + grip * .6) * S.tg;
  if (!air) q.h += turn * dt;
  fx = Math.cos(q.h); fy = Math.sin(q.h);
  const rx = -fy, ry = fx;
  vf = q.vx * fx + q.vy * fy;
  let vl = q.vx * rx + q.vy * ry;

  if (!air) {
    const gas = I.g > .02, brk = I.b > .02;
    if (gas) vf += cr.acc * I.g * (1 - Math.max(0, vf) / top) * dt * (vf < 0 ? 2 : 1);
    if (brk) { if (vf > 5) vf -= (950 + 450 * ae.df * sr2) * I.b * (.5 + .5 * S.gm) * dt; else vf = Math.max(-170, vf - cr.acc * .6 * Math.max(I.b, .8) * dt); }
    if (!gas && !brk) vf -= Math.sign(vf) * Math.min(Math.abs(vf), (120 + S.dr + 90 * ae.cd * sr2) * dt);
    else if (S.dr) vf -= Math.sign(vf) * Math.min(Math.abs(vf), S.dr * dt);
    if (vf > top) vf -= (vf - top) * 3 * dt;
    vl *= Math.exp(-7.5 * grip * dt);
  }

  q.vx = fx * vf + rx * vl; q.vy = fy * vf + ry * vl;
  q.x += q.vx * dt; q.y += q.vy * dt;

  if (q.z < 16) for (const t of tr.trees) {
    const dx = q.x - t.x; if (dx > 60 || dx < -60) continue;
    const dy = q.y - t.y; if (dy > 60 || dy < -60) continue;
    const dd = Math.hypot(dx, dy), lim = t.r + 10;
    if (dd < lim && dd > 0) {
      const nx = dx / dd, ny = dy / dd;
      q.x += nx * (lim - dd); q.y += ny * (lim - dd);
      const vn = q.vx * nx + q.vy * ny;
      if (vn < 0) { q.vx -= nx * vn * 1.2; q.vy -= ny * vn * 1.2; q.vx *= .75; q.vy *= .75; }
    }
  }
  /* รั้ว Armco / กำแพงยางของสนามจริง (ตำแหน่งเดียวกับที่วาด): เด้งออก เสียความเร็วตามแรงกระแทก */
  if (tr.gp && q.z < 4 && !(tr.lift && tr.lift[bi] > 1)) {
    const sg = ((q.x - pc.x) * -pc.ty + (q.y - pc.y) * pc.tx) >= 0 ? 1 : -1;
    if (!(sg === 1 && (bi <= 17 || bi >= tr.n - 17))) {
      const out = tr.ks[bi] * sg < -1 / 900 && Math.abs(tr.ks[bi]) < 1 / 60, lim2 = half + (out ? 24 : 32) - cr.W * .5 - 1;
      const lat = Math.abs((q.x - pc.x) * -pc.ty + (q.y - pc.y) * pc.tx);
      if (lat > lim2) {
        const nx = -pc.ty * sg, ny = pc.tx * sg, pen = lat - lim2;
        q.x -= nx * pen; q.y -= ny * pen;
        const vn = q.vx * nx + q.vy * ny;
        if (vn > 0) {
          q.vx -= nx * vn * 1.22; q.vy -= ny * vn * 1.22;   // เด้งกลับ 22%
          const sc = Math.max(.7, 1 - vn * .0009 - .5 * dt); q.vx *= sc; q.vy *= sc;   // เสียความเร็วตามแรงกระแทก + ครูดกำแพง
          if (vf > 0) { let dh = Math.atan2(q.vy, q.vx) - q.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); q.h += dh * Math.min(.6, 10 * dt); }   // ชนเฉียงแล้วหัวรถหันขนานกำแพง
          if (vn > 70 && (q.wallT || 0) <= 0) { q.wallT = .35; thud(q, 0); if (q === R) { SFX.play('land'); shk = Math.min(1, vn / 260); if (coarse && navigator.vibrate) { try { navigator.vibrate(30 + Math.round(shk * 50)); } catch (e) {} } } }
        }
      }
    }
  }
  if (q.wallT > 0) q.wallT -= dt;
  d = Math.hypot(q.x - pc.x, q.y - pc.y);
  const lim = half + 230;
  if (d > lim) {
    const nx = (q.x - pc.x) / d, ny = (q.y - pc.y) / d;
    q.x = pc.x + nx * lim; q.y = pc.y + ny * lim;
    const vn = q.vx * nx + q.vy * ny;
    if (vn > 0) { q.vx -= nx * vn; q.vy -= ny * vn; }
  }
  q.speed = Math.hypot(q.vx, q.vy);

  /* height: ramps lift the car; leaving the lip at speed launches it, and gravity brings it back */
  let gh = groundAt(q.x, q.y);
  if (!air && gh > q.z + 8) { q.x -= q.vx * dt; q.y -= q.vy * dt; q.vx *= -.25; q.vy *= -.25; q.speed = Math.hypot(q.vx, q.vy); gh = groundAt(q.x, q.y); }
  const onR = gR;
  if (air) {
    q.vz -= 700 * dt; q.z += q.vz * dt;
    if (q.z <= gh) { if (q.vz < -80) { thud(q, code); if (q === R) SFX.play('land'); } q.z = gh; q.vz = 0; }
  } else if (gh < q.z - .5) {
    const r = q.ramp;
    q.vz = r && (q.x - r.x) * r.tx + (q.y - r.y) * r.ty >= r.L ? r.s * Math.max(0, vf) : 0;
    q.z += q.vz * dt;
  } else q.z = gh;
  if (gh > 0) q.ramp = onR;
  q.air = q.z > gh + .5;

  const nb = nearest(q.x, q.y, bi);
  let dl = nb - q.last;
  if (dl > tr.n / 2) dl -= tr.n; else if (dl < -tr.n / 2) dl += tr.n;
  q.prog += dl; q.last = nb;

  const cap = Math.min(q === R ? 90 : 30, Math.round(GFX[gfxPick].maxDust / 8));
  if (!air && (code !== 0 || tr.def.rain) && q.speed > 110 && q.dust.length < cap && Math.random() < dt * (code ? 40 : 22)) {
    const col = code === 1 ? '#b58a60' : code === 3 ? '#d6eef7' : (code === 2 || tr.def.snow) ? '#f2f6fa' : code === 0 ? '#c9d6e0' : '#c3d0a8';
    q.dust.push({ x: q.x - fx * cr.L * .4 + (Math.random() - .5) * 10, y: q.y - fy * cr.L * .4 + (Math.random() - .5) * 10, vx: -q.vx * .1 + (Math.random() - .5) * 30, vy: -q.vy * .1 + (Math.random() - .5) * 30, life: 0, max: .5 + Math.random() * .4, r: 5 + Math.random() * 5, col });
  }
  for (let i = q.dust.length - 1; i >= 0; i--) { const p = q.dust[i]; p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.life > p.max) q.dust.splice(i, 1); }
}
/* Cars are two circles each; push apart and trade a little momentum. */
const lf = (q) => tr.lift ? tr.lift[q.last] : 0;   // ความสูงสะพานใต้รถ (ใช้แสดงผล/ชนกันเฉพาะรถคนละชั้น)
function bump() {
  for (let a = 0; a < field.length; a++) for (let b = a + 1; b < field.length; b++) {
    const p = field[a], q = field[b];
    if (Math.abs(p.x - q.x) > 70 || Math.abs(p.y - q.y) > 70 || Math.abs(p.z + lf(p) - q.z - lf(q)) > 16) continue;
    const mp = p.car.L * p.car.W * (p.car.mass || 1), mq = q.car.L * q.car.W * (q.car.mass || 1), ra = p.car.W * .5 + 1, rb = q.car.W * .5 + 1;
    for (const sa of [-1, 1]) for (const sb of [-1, 1]) {
      const ax = p.x + Math.cos(p.h) * p.car.L * .25 * sa, ay = p.y + Math.sin(p.h) * p.car.L * .25 * sa;
      const bx = q.x + Math.cos(q.h) * q.car.L * .25 * sb, by = q.y + Math.sin(q.h) * q.car.L * .25 * sb;
      const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy), m = ra + rb;
      if (d >= m || d === 0) continue;
      const nx = dx / d, ny = dy / d, pen = m - d;
      p.x -= nx * pen * mq / (mp + mq); p.y -= ny * pen * mq / (mp + mq);
      q.x += nx * pen * mp / (mp + mq); q.y += ny * pen * mp / (mp + mq);
      const vr = (q.vx - p.vx) * nx + (q.vy - p.vy) * ny;
      if (vr < 0) {
        const j = -1.25 * vr / (1 / mp + 1 / mq);
        p.vx -= nx * j / mp; p.vy -= ny * j / mp; q.vx += nx * j / mq; q.vy += ny * j / mq;
      }
    }
  }
}

/* ---------- AI driver: only produces steering / throttle / brake, like a player's thumbs ---------- */
function drive(q, dt) {
  const a = q.ai, cr = q.car, n = tr.n, i = q.last, p = tr.p[i], half = tr.wd[i] / 2;
  const c = Math.cos(q.h), s = Math.sin(q.h), v = q.speed;
  const offRoad = Math.hypot(q.x - p.x, q.y - p.y) > half + 6;
  q.age += dt;

  a.tt -= dt;
  if (a.tt <= 0) {
    a.tt = .06 + Math.random() * .06;
    const rub = Math.max(-1, Math.min(1, (R.prog - q.prog) * tr.ds / 700)), mul = 1 + (rub > 0 ? .06 : .08) * rub;
    let vt = 1e9;
    const lead = v * (.1 + 1 / (7.5 * cr.grip * surfS(offRoad ? 4 : tr.surf[i], cr).gm)) * .8;   // the car answers the wheel late; brake early by that much
    for (let k = 0; k <= AI.LA; k += 2) {
      const j = (i + k) % n, cj = tr.cid[j];
      let ab = a.ab[j];
      if (cj >= 0) {
        const key = q.done * 64 + cj;
        if (a.roll[key] === undefined) a.roll[key] = Math.random() < a.pf ? 1.6 + Math.random() * 2.4 : 1;
        ab *= a.roll[key];
      }
      const b0 = a.base[j] * mul, lim = Math.sqrt(b0 * b0 + 2 * ab * Math.max(0, k * tr.ds - lead));
      if (lim < vt) vt = lim;
    }
    if (offRoad) vt = Math.min(vt, cr.top * .45);
    let shift = a.lane * half * .5;
    for (const o of field) {
      if (o === q) continue;
      const dx = o.x - q.x, dy = o.y - q.y, f = dx * c + dy * s, l = -dx * s + dy * c;
      if (f > 0 && f < 110 && Math.abs(l) < 30) {
        shift = (Math.abs(l) < 4 ? (a.lane >= 0 ? -1 : 1) : -Math.sign(l)) * 30;
        if (f < 50 && Math.abs(l) < 22) vt = Math.min(vt, Math.max(60, o.speed + 15));
      }
    }
    a.offT = Math.max(-(half - 24), Math.min(half - 24, shift));
    a.vt = vt * (1 + (Math.random() - .5) * .04);
    const dv = a.vt - v;
    a.g = dv > 0 ? Math.min(1, .3 + dv / 30) : dv > -4 ? .1 : 0;
    a.b = dv < -3 ? Math.min(1, .5 + (-dv - 3) / 14) : 0;
  }
  a.off += (a.offT - a.off) * Math.min(1, dt * 3);

  /* Steering = feed-forward from the bend ahead + a correction that turns the travel direction back toward the line.
     The correction's reach grows with the car's lag (steer smoothing + slide), otherwise slippery cars fishtail. */
  const S = surfS(offRoad ? 4 : tr.surf[i], cr), gr = cr.grip * S.gm;
  const wmax = Math.max(.3, cr.turn * Math.min(1, .55 + gr * .6) * S.tg * (1 - .4 * Math.min(1, v / cr.top)));
  const tau = .1 + 1 / (7.5 * gr);
  const course = v > 40 ? Math.atan2(q.vy, q.vx) : q.h;
  const t = tr.p[(i + Math.round(v * .15 / tr.ds)) % n];
  const ey = (q.x - p.x) * -p.ty + (q.y - p.y) * p.tx - (offRoad ? 0 : a.off);
  const err = wrapA(Math.atan2(t.ty, t.tx) - Math.max(-1, Math.min(1, Math.atan(ey / (2 * tau * v + 30)))) - course);
  const ff = offRoad ? 0 : v * tr.ks[(i + Math.round(v * .25 / tr.ds)) % n] / wmax;
  const kp = Math.max(.5, Math.min(3, .45 / (wmax * tau)));

  if (v < 25) a.stuck += dt; else a.stuck = Math.max(0, a.stuck - dt * 2);
  if (a.stuck > 1.2) { a.rev = .9; a.stuck = 0; }
  if (a.rev > 0) { a.rev -= dt; return { s: -Math.sign(err || 1), g: 0, b: 1 }; }

  let g2 = a.g;
  if (Math.abs(err) > 1.2) g2 = Math.min(g2, v < 90 ? .6 : 0);
  return { s: Math.max(-1, Math.min(1, ff + err * kp + Math.sin(q.age * 1.7 + a.ph) * .04)), g: g2, b: Math.abs(err) > 1.2 && v > 140 ? .5 : a.b };
}

/* ---------- laps, order, finish ---------- */
function order() { return field.slice().sort((a, b) => (a.fin && b.fin) ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.prog - a.prog); }
/* ---------- รอยล้อบนถนน + แบนเนอร์รอบ/ผู้นำ (แบบเกมต้นแบบ) ---------- */
const SKN = 1400;   // จำนวนช่วงรอยล้อสูงสุด (วนทับของเก่า)
let skidA = null, skidG = null, skidI = 0, ban = null, toast = null, ldr = null, ldT = 0, hint = null, wwT = 0, shk = 0;
function resetSkid() { if (skidA) { skidA.fill(0); skidG.attributes.position.needsUpdate = true; } skidI = 0; ban = null; toast = null; ldr = null; ldT = 0; hint = null; wwT = 0; shk = 0; }
function skidStep(q) {
  if (!skidA) return;
  const cr = q.car, c = Math.cos(q.h), s = Math.sin(q.h), lat = Math.abs(-q.vx * s + q.vy * c), sp = Math.hypot(q.vx, q.vy);
  const p = tr.p[q.last], on = Math.hypot(q.x - p.x, q.y - p.y) < tr.wd[q.last] / 2 - 2 && !q.air && q.z < 1.5 && tr.surf[q.last] !== 1;
  const slip = on && sp > 90 && (lat > 55 || (q.brk > .5 && sp > 220) || (q.thr > .9 && sp < 150 && clk < 4));
  if (!q.sk) q.sk = [null, null];
  for (let w = 0; w < 2; w++) {
    if (!slip) { q.sk[w] = null; continue; }
    const side = w ? 1 : -1, bx2 = q.x - c * cr.L * .32 + -s * side * cr.W * .38, by2 = q.y - s * cr.L * .32 + c * side * cr.W * .38, y = tr.E(bx2, by2) + ROAD_Y + .35 + lf(q), pv = q.sk[w];
    if (pv && Math.hypot(bx2 - pv[0], by2 - pv[2]) > 4) {
      const dx = bx2 - pv[0], dz = by2 - pv[2], d = Math.hypot(dx, dz), nx = -dz / d * 1.6, nz = dx / d * 1.6, o = (skidI++ % SKN) * 18;
      const v = [pv[0] - nx, pv[1], pv[2] - nz, pv[0] + nx, pv[1], pv[2] + nz, bx2 + nx, y, by2 + nz, pv[0] - nx, pv[1], pv[2] - nz, bx2 + nx, y, by2 + nz, bx2 - nx, y, by2 - nz];
      for (let k = 0; k < 18; k++) skidA[o + k] = v[k];
      skidG.attributes.position.needsUpdate = true;
    }
    if (!pv || Math.hypot(bx2 - pv[0], by2 - pv[2]) > 4) q.sk[w] = [bx2, y, by2];
  }
}
let hintSeen = false; try { hintSeen = !!localStorage.getItem('apex:seen'); } catch (e) {}
function showBan(txt, last) { ban = { txt, last, t: 0, dur: 2.4 }; }
function leaderStep(dt) {
  if (ban) { ban.t += dt; if (ban.t > ban.dur) ban = null; }
  if (toast) { toast.t += dt; if (toast.t > toast.dur) toast = null; }
  /* สอนผู้เล่นใหม่: รอบแรกที่เคยเล่นบอกปุ่มควบคุมตอนนับถอยหลัง; ขับสวนทางแล้วบอกให้หันกลับ */
  if (hint) { hint.t += dt; if (hint.t > hint.dur) hint = null; }
  else if (screen === 'countdown' && !hintSeen) {
    hintSeen = true; try { localStorage.setItem('apex:seen', '1'); } catch (e) {}
    hint = { txt: coarse ? 'แตะ ◀ ▶ เพื่อเลี้ยว · ปุ่มเขียว = เร่ง · ปุ่มแดง = เบรก' : '← → เลี้ยว  ·  ↑ เร่ง  ·  ↓ เบรก  ·  P หยุดเกม', t: 0, dur: 9 };
  }
  if (screen === 'race' && R && !R.fin) {
    const wp = tr.p[R.last % tr.n]; wwT = R.vx * wp.tx + R.vy * wp.ty < -40 ? wwT + dt : Math.min(0, wwT + dt);
    if (wwT > 2) { toast = { txt: 'สวนทาง! หันกลับตามลูกศรแผนที่', t: 0, dur: 2.6 }; wwT = -4; }
  }
  if (screen !== 'race') return;
  ldT -= dt; if (ldT > 0) return; ldT = .5;
  const o = order()[0];
  if (o !== ldr) { if (ldr && clk > 4 && !o.fin) toast = { txt: o === R ? 'YOU LEAD!' : o.car.n + ' LEADS!', t: 0, dur: 2.2 }; ldr = o; }
}
function lapLogic(q) {
  if (q.fin) return;
  while (q.prog >= (q.done + 1) * tr.n) {
    q.done++;
    q.laps.push(clk - q.lapStart); q.lapStart = clk;
    if (q === R) { SFX.play(q.done >= tr.laps ? 'fin' : 'lap'); if (q.done < tr.laps) showBan(q.done === tr.laps - 1 ? 'LAST LAP ' + tr.laps + '/' + tr.laps : 'LAP ' + (q.done + 1) + '/' + tr.laps, q.done === tr.laps - 1); }
    if (q.done >= tr.laps && !q.fin) { q.fin = clk; if (q === R) finish(); }
  }
}
function fmt(s) { const m = Math.floor(s / 60); return m + ':' + (s - m * 60).toFixed(2).padStart(5, '0'); }
function line(ol, cls, l, r) {
  const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
  a.textContent = l; b.textContent = r; li.className = cls; li.append(a, b); ol.appendChild(li);
}
function finish() {
  if (!nav('Finish')) return;
  setScreen('finish');
  const ord = order(), pos = ord.indexOf(R) + 1, total = R.fin, bl = Math.min(...R.laps);
  $('#end-title').textContent = 'อันดับ ' + pos + ' จาก ' + ord.length;
  $('#end-total').textContent = fmt(total);
  const rk = recs(), key = [tr.seed, R.car.n, tr.laps, raceMode === 'ranked' ? 'rank-' + R.car.t : diffPick].join('|'), old = rk[key];
  if (!old || total < old) { rk[key] = total; const ks = Object.keys(rk); if (ks.length > 80) delete rk[ks[0]]; try { localStorage.setItem('apex:rec', JSON.stringify(rk)); } catch (e) {} }
  const modeLabel = raceMode === 'ranked' ? ('แรงค์ ' + rankOf(classPts(R.car.t)).label) : DIFFS[diffPick].n;
  $('#end-note').textContent = tr.name + ' · ' + R.car.n + ' · ' + modeLabel + (!old ? ' · บันทึกสถิติแล้ว' : total < old ? ' · สถิติใหม่! (เดิม ' + fmt(old) + ')' : ' · สถิติ ' + fmt(old));
  const erb = $('#end-rankbox');
  if (erb) {
    const rkRes = match && RK ? RK.award({ id: match.id, mode: match.mode, cls: match.cls, pos, n: match.n, finished: !!R.fin && R.done >= tr.laps, track: tr.name, car: R.car.n }) : null;
    match = null;   // แมตช์หนึ่งให้คะแนนได้ครั้งเดียว
    if (rkRes && rkRes.ok) {
      const oldPts = rkRes.prev, delta = rkRes.delta, newPts = rkRes.next;
      const oldR = rankOf(oldPts), newR = rankOf(newPts);
      const dCls = delta > 0 ? 'up' : delta < 0 ? 'dn' : 'eq';
      const dTxt = (delta > 0 ? '+' : '') + delta + ' คะแนน';
      const tx = rkRes.transition;   // เลื่อน/ตกขั้นจากแมตช์นี้ (ออกมาครั้งเดียวต่อ Match ID)
      const changeHtml = tx.promoted
        ? '<span class="rank-up">' + (tx.rankChanged ? 'เลื่อนแรงค์!' : 'เลื่อนดิวิชัน!') + ' ' + tx.from.label + ' → ' + tx.to.label + '</span>'
        : tx.demoted
          ? '<span class="rank-up dn">' + (tx.rankChanged ? 'ลดแรงค์' : 'ตกดิวิชัน') + ' ' + tx.from.label + ' → ' + tx.to.label + '</span>'
          : '';
      erb.hidden = false;
      erb.innerHTML =
        '<div class="rank-top">' +
          '<span class="rank-badge" style="--rc:' + newR.col + '">' + newR.label + ' · ' + newR.th + '</span>' +
          '<span class="rank-delta ' + dCls + '">' + dTxt + '</span>' +
        '</div>' +
        '<div class="rank-bar"><i style="--rc:' + newR.col + ';--p:' + oldR.pct.toFixed(1) + '%"></i></div>' +
        '<div class="rank-sub">' + oldPts + ' → ' + newPts + ' คะแนน' + (newR.isMax ? ' · MAX RANK!' : ' (อีก ' + newR.toNext + ' คะแนนขึ้น ' + newR.nextLabel + ')') + '</div>' +
        changeHtml;
      requestAnimationFrame(() => requestAnimationFrame(() => { const bi = erb.querySelector('.rank-bar i'); if (bi) bi.style.setProperty('--p', newR.pct.toFixed(1) + '%'); }));
    } else {
      erb.hidden = true;
      erb.innerHTML = '';
    }
  }
  const ol = $('#end-laps'); ol.textContent = '';
  R.laps.forEach((l, i) => line(ol, l === bl ? 'best' : '', 'รอบ ' + (i + 1), fmt(l)));
  rkT = 0; lastNf = -1; endBase = tr.name + ' · ' + R.car.n; renderRank();
}
/* the player has crossed the line but the bots keep racing; the ranking fills in as each one finishes */
let rkT = 0, lastNf = -1, endBase = '';
function renderRank() {
  const ord = order(), rk = $('#end-rank'), wait = field.filter((q) => !q.fin).length; rk.textContent = '';
  ord.forEach((q, i) => line(rk, q === R ? 'me' : '', (i + 1) + '. ' + q.car.n + (q === R ? ' (คุณ)' : ''), q.fin ? fmt(q.fin) : 'รอบ ' + Math.min(q.done + 1, tr.laps) + '/' + tr.laps + ' · กำลังแข่ง'));
  $('#end-note').textContent = endBase + (wait ? ' · รอคู่แข่งอีก ' + wait + ' คัน…' : ' · เข้าเส้นชัยครบทุกคันแล้ว');
}

/* ---------- drawing ---------- */
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
/* ---------- 3D scene (three.js) ----------
   The game stays 2D underneath: game (x, y) becomes world (x, z), and a car's height q.z becomes world y. */
const GL = typeof THREE !== 'undefined';
const ROAD_Y = 1.2, MAXD = 700;
let rd = null, scene3 = null, cam3 = null, world = null, worldFor = null, carsFor = null, fdt = .016;
let BOXG, CYLG, CONEG, ICOG, ROCKG, PINEG, sun, sky, playerLight = null, rainP = null, rainB = null, snowP = null, snowB = null, SN = 650, dustG, dustM, dpos, dcol, dsize, dal, prevRd = null, prevScene, prevCam, prevGrp, tv;
const carV = new Map(), matC = {}, colC = {};
const tcol = (c) => colC[c] || (colC[c] = new THREE.Color(c));
function mat(c) { return matC[c] || (matC[c] = Object.assign(new THREE.MeshLambertMaterial({ color: c }), { userData: { shared: 1 } })); }
function matB(c) { return matC['!' + c] || (matC['!' + c] = Object.assign(new THREE.MeshBasicMaterial({ color: c }), { userData: { shared: 1 } })); }
function part(parent, geo, c, sx, sy, sz, x, y, z, rx) {
  const m = new THREE.Mesh(geo, c[0] === '!' ? matB(c.slice(1)) : mat(c));
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; if (rx) m.rotation.x = rx; parent.add(m); return m;
}
function lights(sc) {
  const hm = new THREE.HemisphereLight('#f4f8ff', '#8d98a0', .58); sc.add(hm);
  const rim = new THREE.DirectionalLight('#cfe4ff', .3); rim.position.set(320, 220, -260); sc.add(rim);   // แสงเสริมด้านตรงข้าม ให้สีรถเงาและมีมิติ
  const sn = new THREE.DirectionalLight('#fff0d4', .7); sn.hemi = hm; sn.position.set(-300, 560, 200); sc.add(sn); return sn;
}
function initGL() {
  if (!GL) return;
  try { rd = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true }); } catch (e) { rd = null; return; }
  scene3 = new THREE.Scene(); cam3 = new THREE.PerspectiveCamera(52, 2, 8, 6000); sun = lights(scene3);
  rd.shadowMap.enabled = GFX[gfxPick].shadows; rd.shadowMap.type = THREE.PCFSoftShadowMap;
  sun.castShadow = GFX[gfxPick].shadows; sun.shadow.mapSize.set(GFX[gfxPick].shadowSize, GFX[gfxPick].shadowSize); sun.shadow.bias = -.0008;
  playerLight = new THREE.PointLight('#fff1cf', 0, 320, 1.4); scene3.add(playerLight);
  Object.assign(sun.shadow.camera, { left: -620, right: 620, top: 620, bottom: -620, near: 50, far: 1500 }); scene3.add(sun.target); tv = new THREE.Vector3();
  BOXG = new THREE.BoxGeometry(1, 1, 1); CYLG = new THREE.CylinderGeometry(.5, .5, 1, 16);
  CONEG = new THREE.ConeGeometry(1, 1, 8); ICOG = new THREE.IcosahedronGeometry(1, 1); ROCKG = new THREE.DodecahedronGeometry(1, 0); PINEG = new THREE.ConeGeometry(1, 1, 6);
  dpos = new Float32Array(MAXD * 3); dcol = new Float32Array(MAXD * 3); dsize = new Float32Array(MAXD); dal = new Float32Array(MAXD);
  dustG = new THREE.BufferGeometry();
  for (const [k, a, s] of [['position', dpos, 3], ['col', dcol, 3], ['size', dsize, 1], ['alpha', dal, 1]]) dustG.setAttribute(k, new THREE.BufferAttribute(a, s).setUsage(THREE.DynamicDrawUsage));
  dustG.setDrawRange(0, 0);
  dustM = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { sc: { value: 600 } },
    vertexShader: 'attribute float size; attribute float alpha; attribute vec3 col; varying float vA; varying vec3 vC; uniform float sc; void main(){ vA = alpha; vC = col; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_PointSize = size * sc / -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(vC, vA * smoothstep(.5, .15, d)); }'
  });
  const pts = new THREE.Points(dustG, dustM); pts.frustumCulled = false; scene3.add(pts);
  sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 hor; varying float h; void main(){ gl_FragColor = vec4(mix(hor, top, smoothstep(-.02, .5, h)), 1.); }'
  }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene3.add(sky);
  try {
    prevRd = new THREE.WebGLRenderer({ canvas: $('#prev'), antialias: true, alpha: true });
    prevRd.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); prevRd.setSize(480, 240, false);
    prevScene = new THREE.Scene(); lights(prevScene); prevCam = new THREE.PerspectiveCamera(30, 2, 1, 600);
    prevCam.position.set(0, 50, 86); prevCam.lookAt(0, 5, 0);
    part(prevScene, BOXG, '#34302c', 300, 1, 110, 0, -.5, 0);
    for (let i = -3; i <= 3; i++) part(prevScene, BOXG, '#8f8478', 22, .2, 2.5, i * 40, .1, -32);
    prevGrp = new THREE.Group(); prevScene.add(prevGrp);
  } catch (e) { prevRd = null; }
}

/* A car from low-poly boxes. x = forward, z = right, y = up; wheels sit on y = 0.
   Each car type has its own builder. A wheel = steer pivot (fw) -> spin group (sp) -> 8-sided tyre, rim, spokes, lugs. */
let CYL8 = null;
function mkCar(cr) {
  CYL8 = CYL8 || new THREE.CylinderGeometry(.5, .5, 1, 8);
  return window.CL_makeCar({ THREE, part, BOXG, CYL8 }, cr);   // โมเดลรถอยู่ใน cars.js
}

/* The circuit as meshes: slab road, kerbs, lines, ramps, start gantry, trees. Built once per track. */
function mesh(pos, col) {
  const gm = new THREE.BufferGeometry();
  gm.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gm.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); gm.computeVertexNormals();
  const m = new THREE.Mesh(gm, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })); m.receiveShadow = true; return m;
}
function applyTodLighting() {
  if (!scene3 || !sun || !sky || !tr) return;
  const sn = tr.def.snow, rain = tr.def.rain;
  let sk, sunCol, sunI, hemiTop, hemiBot, hemiI, fogCol, fogNear, fogFar;
  if (todPick === 'night') {
    sk = ['#040714', '#16233d'];
    sunCol = '#8fa8d8'; sunI = .26;
    hemiTop = '#2a3d60'; hemiBot = '#101420'; hemiI = .36;
    fogCol = '#0d1528'; fogNear = 360; fogFar = rain ? 1900 : 2500;
  } else if (todPick === 'sunset') {
    sk = ['#2d224f', '#f08a4b'];
    sunCol = '#ff9c54'; sunI = .75;
    hemiTop = '#e8a890'; hemiBot = '#4a3548'; hemiI = .55;
    fogCol = '#c97b54'; fogNear = 520; fogFar = rain ? 2300 : 3200;
  } else {
    sk = rain ? ['#2b2450', '#d58fb0'] : sn ? ['#8fb0dc', '#f1e4ee'] : tr.def.theme === 'rally' ? ['#5f9bd6', '#f6dfb0'] : ['#6aa5dc', '#f7dcae'];
    sunCol = rain ? '#ffa8a0' : '#ffd5a0'; sunI = rain ? .42 : .8;
    hemiTop = rain ? '#b9a0e0' : '#dfe6ff'; hemiBot = rain ? '#3a2a4a' : '#a88c5c'; hemiI = rain ? .7 : .62;
    fogCol = sk[1]; fogNear = rain ? 450 : 700; fogFar = rain ? 2900 : 3800;
  }
  sun.intensity = sunI; sun.color.set(sunCol);
  sun.hemi.intensity = hemiI; sun.hemi.color.set(hemiTop); sun.hemi.groundColor.set(hemiBot);
  sky.material.uniforms.top.value.set(sk[0]); sky.material.uniforms.hor.value.set(sk[1]);
  scene3.background = tcol(sk[1]); scene3.fog = new THREE.Fog(fogCol, fogNear, fogFar);
  if (playerLight) playerLight.intensity = todPick === 'night' ? 1.5 : todPick === 'sunset' ? .4 : 0;
  for (const o of carV.values()) if (o.hl) o.hl.visible = todPick !== 'day';
}
function applyGfx() {
  const G = GFX[gfxPick];
  if (rd && sun) {
    rd.shadowMap.enabled = G.shadows;
    sun.castShadow = G.shadows;
    if (sun.shadow.mapSize.x !== G.shadowSize) {
      sun.shadow.mapSize.set(G.shadowSize, G.shadowSize);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
    }
    rd.shadowMap.needsUpdate = true;
  }
  resize();
}
function buildWorld() {
  if (world) { scene3.remove(world); world.traverse((o) => { if (o.isInstancedMesh && o.dispose) o.dispose(); if (o.geometry) o.geometry.dispose(); const m = o.material; if (m && !(m.userData && m.userData.shared)) { if (m.map) m.map.dispose(); m.dispose(); } }); }
  world = new THREE.Group(); worldFor = tr;
  const n = tr.n, P = tr.p, wd = tr.wd, sn = tr.def.snow, bb = tr.bb, E = tr.E;
  snowP = null; rainP = null;
  const rain = tr.def.rain, th = rain ? Object.assign({}, tr.th, { ground: '#2d5a46', t1: '#e0489f', t2: '#f27bc4' }) : tr.th;   // ฝน = ตะวันดิน สีม่วงชมพู ต้นซากุระ
  applyTodLighting();

  skidG = new THREE.BufferGeometry(); skidA = new Float32Array(SKN * 18); skidG.setAttribute('position', new THREE.BufferAttribute(skidA, 3).setUsage(THREE.DynamicDrawUsage));
  { const sm = new THREE.Mesh(skidG, new THREE.MeshBasicMaterial({ color: '#0b0c0e', transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); sm.frustumCulled = false; sm.renderOrder = 2; world.add(sm); }
  skidI = 0;
  const tc = document.createElement('canvas'); tc.width = tc.height = 128; const x = tc.getContext('2d');
  x.fillStyle = th.ground; x.fillRect(0, 0, 128, 128);
  if (rain) { x.fillStyle = 'rgba(10,30,40,.24)'; x.fillRect(0, 0, 128, 128); }
  for (let k = 0; k < 260; k++) { x.fillStyle = Math.random() < .5 ? (sn ? 'rgba(120,150,190,.12)' : 'rgba(255,255,255,.10)') : (sn ? 'rgba(255,255,255,.5)' : 'rgba(0,30,0,.08)'); x.fillRect(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 6, 2 + Math.random() * 6); }
  const gt = new THREE.CanvasTexture(tc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(70 * Math.max(1, Math.max(tr.bb.x1 - tr.bb.x0, tr.bb.y1 - tr.bb.y0) / 6500), 70 * Math.max(1, Math.max(tr.bb.x1 - tr.bb.x0, tr.bb.y1 - tr.bb.y0) / 6500)); gt.anisotropy = 4;
  const GS = Math.max(10500, Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) + 4000), gx = (bb.x0 + bb.x1) / 2, gz = (bb.y0 + bb.y1) / 2, gq = new THREE.PlaneGeometry(GS, GS, GS > 12000 ? 260 : 150, GS > 12000 ? 260 : 150); gq.rotateX(-Math.PI / 2);
  { const Pp = gq.attributes.position, cl = new Float32Array(Pp.count * 3);
    for (let i = 0; i < Pp.count; i++) { const X = Pp.getX(i) + gx, Z = Pp.getZ(i) + gz, e = E(X, Z), hc = GS / (GS > 12000 ? 260 : 150), cv = Math.max(0, (E(X + hc, Z) + E(X - hc, Z) + E(X, Z + hc) + E(X, Z - hc)) / 4 - e), hs = Math.sin(X * 12.9898 + Z * 78.233) * 43758.5453, k = (.88 + .24 * Math.min(1, Math.max(0, (e + 50) / 100))) * (.93 + .14 * (hs - Math.floor(hs))); Pp.setY(i, e - .8 - cv * 2); cl[i * 3] = cl[i * 3 + 1] = cl[i * 3 + 2] = k; }
    gq.setAttribute('color', new THREE.BufferAttribute(cl, 3)); gq.computeVertexNormals(); }
  const gp = new THREE.Mesh(gq, new THREE.MeshLambertMaterial({ map: gt, vertexColors: true, flatShading: true }));
  gp.receiveShadow = true; gp.position.set(gx, 0, gz); world.add(gp);

  const pos = [], col = [];
  const tri = (a, b, c, k) => { for (const v of [a, b, c]) { pos.push(v[0], v[1], v[2]); col.push(k.r, k.g, k.b); } };
  const quad = (a, b, c, d, k) => { tri(a, b, c, k); tri(a, c, d, k); };
  const LFT = tr.lift, BH = tr.bh;
  const pt = (i, l, y) => { const x = P[i].x - P[i].ty * l, z = P[i].y + P[i].tx * l; return [x, y + E(x, z) + (LFT && y > 0 ? LFT[i] : 0), z]; };
  const pb = (i, l) => { const x = P[i].x - P[i].ty * l, z = P[i].y + P[i].tx * l; return [x, E(x, z) + (BH ? BH[i] : 0), z]; };
  const strip = (i, fa, fb, y, k) => { const j = (i + 1) % n; quad(pt(i, fb(i), y), pt(j, fb(j), y), pt(j, fa(j), y), pt(i, fa(i), y), k); };
  const hf = (i) => wd[i] / 2, nf = (i) => -wd[i] / 2;
  const base = sn ? ['', '#a06f47', '#9db0c4', '#8fd4ea'] : [rain ? '#343a42' : '#4c535c', rain ? '#74502f' : '#a06f47', '#9db0c4', '#8fd4ea'];
  const tints = base.map((h) => h ? [tcol(h), tcol(h).clone().multiplyScalar(.95)] : null);
  const wallK = tcol(sn ? '#64788d' : '#767c84'), fasK = tcol('#f2c200'), bankK = tcol(sn ? '#cfd9e2' : '#6f8f3c'), parK = tcol('#d9dbd8'), lineK = tcol(sn ? '#ffffff' : '#eeeeea');
  for (let i = 0; i < n; i++) {
    const code = tr.surf[i], j = (i + 1) % n;
    strip(i, nf, hf, ROAD_Y, tints[code][(i >> 1) & 1]);
    if (code !== 1) {
      strip(i, (k) => wd[k] / 2 - 7, (k) => wd[k] / 2 - 3.5, ROAD_Y + .12, lineK);
      strip(i, (k) => -wd[k] / 2 + 3.5, (k) => -wd[k] / 2 + 7, ROAD_Y + .12, lineK);
      if ((i & 3) < 2) strip(i, () => -1.4, () => 1.4, ROAD_Y + .12, lineK);
    }
    const wk = LFT && LFT[i] > 1 ? (BH[i] > 0 ? fasK : bankK) : wallK;
    quad(pt(i, hf(i), ROAD_Y), pb(i, hf(i)), pb(j, hf(j)), pt(j, hf(j), ROAD_Y), wk);
    if (LFT && LFT[i] > 1) for (const sg of [1, -1]) {   // ราวกันตกคอนกรีตสองข้างสะพาน
      const e0 = (k) => sg * (wd[k] / 2 - 3), e1 = (k) => sg * wd[k] / 2;
      quad(pt(i, e0(i), ROAD_Y), pt(j, e0(j), ROAD_Y), pt(j, e0(j), ROAD_Y + 7), pt(i, e0(i), ROAD_Y + 7), parK);
      quad(pt(i, e0(i), ROAD_Y + 7), pt(j, e0(j), ROAD_Y + 7), pt(j, e1(j), ROAD_Y + 7), pt(i, e1(i), ROAD_Y + 7), parK);
      quad(pt(i, e1(i), ROAD_Y + 7), pt(j, e1(j), ROAD_Y + 7), pt(j, e1(j), ROAD_Y), pt(i, e1(i), ROAD_Y), parK);
    }
    if (BH && BH[i] > 0) quad(pb(i, nf(i)), pb(j, nf(j)), pb(j, hf(j)), pb(i, hf(i)), wallK);
    quad(pt(i, nf(i), ROAD_Y), pt(j, nf(j), ROAD_Y), pb(j, nf(j)), pb(i, nf(i)), wk);
  }
  for (const r of tr.kerbs) for (let q = 0; q < r.len; q++) {
    const i = (r.a + q) % n, k = tcol(q & 1 ? th.kerbA : th.kerbB);
    strip(i, hf, (k2) => wd[k2] / 2 + 9, ROAD_Y + .9, k); strip(i, (k2) => -wd[k2] / 2 - 9, nf, ROAD_Y + .9, k);
  }
  world.add(mesh(pos, col));

  /* สนามจริง: แนวกั้น Armco แดง-ขาว, กำแพงยางนอกโค้ง, อัฒจันทร์ + ป้ายโฆษณา (ตกแต่งอย่างเดียว) */
  if (tr.gp) {
    const bp = [], bc = [], T2 = (a, b, c, k) => { for (const v of [a, b, c]) { bp.push(v[0], v[1], v[2]); bc.push(k.r, k.g, k.b); } }, Q2 = (a, b, c, d, k) => { T2(a, b, c, k); T2(a, c, d, k); };
    const at = (i, l, h) => { const x = P[i].x - P[i].ty * l, z = P[i].y + P[i].tx * l; return [x, E(x, z) + h, z]; };
    const kw = tcol('#e9e9e6'), kr = tcol('#c62a1f'), kb = tcol('#141414'), kt = tcol('#f4f4f2');
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n; if (LFT && (LFT[i] > 1 || LFT[j] > 1)) continue;
      for (const sg of [1, -1]) {
        if (sg === 1 && (i <= 17 || i >= n - 17)) continue;   // เปิดช่องพิทเลน
        const out = tr.ks[i] * sg < -1 / 900 && Math.abs(tr.ks[i]) < 1 / 60;   // นอกโค้งที่โค้งจริง
        const l = sg * (wd[i] / 2 + (out ? 24 : 32)), l2 = sg * (wd[j] / 2 + (out ? 24 : 32)), hh = out ? 11 : 6;
        const k = out ? ((i >> 1) & 1 ? kb : kt) : ((i >> 2) & 1 ? kr : kw);
        Q2(at(i, l, 0), at(j, l2, 0), at(j, l2, hh), at(i, l, hh), k);
        Q2(at(i, l, hh), at(j, l2, hh), at(j, l2 + sg * 3, hh), at(i, l + sg * 3, hh), out ? kb : kw);
      }
    }
    const rg = mulberry(tr.seed + 7), bx = (a, b, cx, cz, yaw, w, d, h, y0, k) => {   // กล่องหมุนตามแนวถนน
      const c = Math.cos(yaw), sn2 = Math.sin(yaw), v = (u, vv, hh) => [cx + u * c - vv * sn2, y0 + hh, cz + u * sn2 + vv * c], x = w / 2, z = d / 2;
      const A = v(-x, -z, 0), B = v(x, -z, 0), C = v(x, z, 0), D = v(-x, z, 0), A2 = v(-x, -z, h), B2 = v(x, -z, h), C2 = v(x, z, h), D2 = v(-x, z, h);
      Q2(A2, B2, C2, D2, k); Q2(A, B, B2, A2, a); Q2(B, C, C2, B2, b); Q2(C, D, D2, C2, a); Q2(D, A, A2, D2, b);
    };
    const SEAT = ['#d8412f', '#2f6fb5', '#e8c33a', '#e9e9e6', '#2a9d6b'], nS = Math.max(6, Math.round(n / 220));
    for (let s0 = 0; s0 < nS; s0++) {
      const i = Math.floor((s0 + .5 + (rg() - .5) * .4) / nS * n) % n, sg = rg() < .5 ? 1 : -1, p = P[i];
      if (sg === 1 && (i <= 30 || i >= n - 30)) continue;
      if ((LFT && LFT[i] > 1) || Math.abs(tr.ks[i]) > 1 / 500) continue;
      const l = sg * (wd[i] / 2 + 120), cx = p.x - p.ty * l, cz = p.y + p.tx * l, yaw = Math.atan2(p.ty, p.tx), y0 = E(cx, cz), ck = tcol('#8d9298'), dk2 = tcol('#6f747a'), sc = tcol(SEAT[s0 % 5]);
      for (let t = 0; t < 3; t++) bx(ck, dk2, cx - p.ty * sg * t * 22, cz + p.tx * sg * t * 22, yaw, 240, 60 - t * 16, 22 + t * 26, y0, sc);
      bx(dk2, ck, cx, cz, yaw, 250, 70, 4, y0 + 82, tcol('#d9dde1'));   // หลังคา
      const ai = Math.max(0, i - 8), al = sg * (wd[i] / 2 + 52), ax = p.x - p.ty * al, az = p.y + p.tx * al;   // ป้ายโฆษณาหน้าอัฒจันทร์
      bx(tcol('#1d2a44'), tcol('#1d2a44'), ax, az, yaw, 230, 3, 9, E(ax, az), tcol(SEAT[(s0 + 2) % 5]));
    }
    {   // หอควบคุม (ฝั่งตรงข้ามพิท) + อาคารรอบสนามไกลๆ
      const p = P[5], l = -(wd[5] / 2 + 130), tx2 = p.x - p.ty * l, tz2 = p.y + p.tx * l, yw = Math.atan2(p.ty, p.tx), y0 = E(tx2, tz2);
      bx(tcol('#d4d8dc'), tcol('#b8bdc3'), tx2, tz2, yw, 46, 34, 62, y0, tcol('#eceff1'));
      bx(tcol('#2f5f86'), tcol('#2b5578'), tx2, tz2, yw, 50, 38, 14, y0 + 62, tcol('#c5ccd2'));   // ห้องกระจกควบคุม
      bx(tcol('#6c7279'), tcol('#555b62'), tx2, tz2, yw, 58, 46, 3, y0 + 76, tcol('#7b8189'));
      const BC = ['#d9dde1', '#c8cfd6', '#e4d9c4', '#b9c4cf'];
      for (let b = 0; b < 12; b++) {
        const i = Math.floor((b + rg()) / 12 * n) % n, q = P[i], sg = rg() < .5 ? 1 : -1, l2 = sg * (wd[i] / 2 + 320 + rg() * 200), x2 = q.x - q.ty * l2, z2 = q.y + q.tx * l2;
        if ((LFT && LFT[i] > 1) || Math.hypot(x2 - tx2, z2 - tz2) < 150) continue;
        const kk = tcol(BC[b % 4]);
        bx(kk, kk, x2, z2, Math.atan2(q.ty, q.tx), 90 + rg() * 90, 50 + rg() * 60, 30 + rg() * 50, E(x2, z2), tcol('#8f969d'));
      }
    }
    /* เสาไฟสลับสองข้าง + พิทเลนและโรงรถข้างทางตรงสตาร์ท (ด้านซ้าย sg=+1) */
    const pole = tcol('#3c424a'), lamp = tcol('#f6e7b4'), pitK = tcol('#4a4f57'), pitL = tcol('#f1f1ee'), pitN = 16;
    for (let i = 6; i < n; i += 12) {
      if ((LFT && LFT[i] > 1) || Math.abs(tr.ks[i]) > 1 / 400) continue;
      const p = P[i], sg = (i / 12 | 0) % 2 ? 1 : -1, l = sg * (wd[i] / 2 + 44), px = p.x - p.ty * l, pz = p.y + p.tx * l, yaw = Math.atan2(p.ty, p.tx);
      if (sg === 1 && (i < pitN + 6 || i > n - pitN - 6)) continue;
      bx(pole, pole, px, pz, yaw, 2.4, 2.4, 46, E(px, pz), pole);
      bx(lamp, lamp, px - p.ty * -sg * 6, pz + p.tx * -sg * 6, yaw, 4, 12, 3, E(px, pz) + 46, lamp);
    }
    for (let q = -pitN; q <= pitN; q++) {
      const i = (q + n) % n, j = (i + 1) % n, o0 = wd[i] / 2 + 14, o1 = wd[i] / 2 + 46, p0 = wd[j] / 2 + 14, p1 = wd[j] / 2 + 46;
      Q2(at(i, o0, .6), at(j, p0, .6), at(j, p1, .6), at(i, o1, .6), pitK);
      Q2(at(i, o0, .7), at(j, p0, .7), at(j, p0 + 1.6, .7), at(i, o0 + 1.6, .7), pitL);
      if (q % 3 === 0 && q < pitN) {   // โรงรถทีม
        const p = P[i], l = wd[i] / 2 + 62, gx2 = p.x - p.ty * l, gz2 = p.y + p.tx * l, tk = tcol(SEAT[(q + pitN) / 3 % 5 | 0]);
        bx(tcol('#cfd3d6'), tcol('#b3b8bd'), gx2, gz2, Math.atan2(p.ty, p.tx), 36, 24, 14, E(gx2, gz2), tcol('#e6e9ec'));
        bx(tk, tk, gx2 - p.ty * -1 * 12.5, gz2 + p.tx * -1 * 12.5, Math.atan2(p.ty, p.tx), 30, 1.5, 5, E(gx2, gz2) + 9, tk);
      }
    }
    if (bp.length) { const bm = mesh(bp, bc); bm.castShadow = true; world.add(bm); }
  }

  /* ramps: made of whatever the track is: asphalt on roads, gravel on rally, ice on glaciers, snow on snow */
  const rp = [], rc = [], RM = { rally: [['#8c5d37', '#7d5130', '#9a6a40', '#85572f'], '#4a301c'], ice: [['#a9dcf0', '#9bd3ea', '#b7e4f5', '#a2d8ee'], '#6fa6c0'], snow: [['#e8f0f6', '#dde8f0', '#f2f6fa', '#e3edf4'], '#9aa8b8'] }[tr.theme] || [['#565c64', '#4d535b', '#5e646c', '#51575f'], '#2f343a'],
    DIRT = RM[0], dk = tcol(RM[1]);
  const T = (a, b, c, k) => { for (const v of [a, b, c]) { rp.push(v[0], v[1], v[2]); rc.push(k.r, k.g, k.b); } };
  for (const r of tr.ramps) {
    const w = (u, l, h) => { const x = r.x + r.tx * u - r.ty * l, z = r.y + r.ty * u + r.tx * l; return [x, ROAD_Y + h + E(x, z), z]; }, l0 = r.c - r.hw, l1 = r.c + r.hw;
    for (let k = 0; k < 12; k++) {
      const u0 = k * r.L / 12, u1 = (k + 1) * r.L / 12, kk = tcol(DIRT[(k * 5 + (r.i % 7)) % 4]);
      const a = w(u0, l0, r.s * u0), b = w(u1, l0, r.s * u1), c = w(u1, l1, r.s * u1), d = w(u0, l1, r.s * u0);
      T(a, b, c, kk); T(a, c, d, kk);
    }
    const a = w(r.L, l0, 0), b = w(r.L, l1, 0), c = w(r.L, l1, r.H), d = w(r.L, l0, r.H);
    T(a, b, c, dk); T(a, c, d, dk);
    T(w(0, l0, 0), w(r.L, l0, 0), w(r.L, l0, r.H), dk); T(w(0, l1, 0), w(r.L, l1, 0), w(r.L, l1, r.H), dk);
  }
  if (rp.length) { const rm = mesh(rp, rc); rm.castShadow = true; world.add(rm); }
  const nC = tr.cones.length, im = (g, c) => { const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: c }), nC); m.frustumCulled = false; m.castShadow = true; world.add(m); return m; };
  tr.cm = nC ? [im(CONEG, '#ff6a00'), im(new THREE.CylinderGeometry(1.6, 2.25, 2.2, 8), '#f6f3ec'), im(BOXG, '#e85d04')] : [];

  /* start line + gantry */
  const p0 = P[0], W0 = wd[0], gg = new THREE.Group(); gg.position.set(p0.x, E(p0.x, p0.y), p0.y); gg.rotation.y = -Math.atan2(p0.ty, p0.tx); world.add(gg);
  const ck = document.createElement('canvas'); ck.width = 32; ck.height = 256; const cx = ck.getContext('2d'), cols = Math.ceil(W0 / 10);
  for (let r = 0; r < 2; r++) for (let q = 0; q < cols; q++) { cx.fillStyle = (r + q) % 2 ? '#15181c' : '#f4f1ea'; cx.fillRect(r * 16, q * 256 / cols, 16, 256 / cols + 1); }
  const sl = new THREE.Mesh(new THREE.PlaneGeometry(20, W0), new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(ck) }));
  sl.rotation.x = -Math.PI / 2; sl.position.y = ROAD_Y + .2; gg.add(sl);
  for (const s of [-1, 1]) part(gg, BOXG, '#2c333d', 5, 72, 5, 0, 36, s * (W0 / 2 + 9));
  part(gg, BOXG, '#1d2229', 8, 12, W0 + 30, 0, 70, 0); part(gg, BOXG, th.kerbA, 8.6, 3, W0 + 30.6, 0, 66, 0);

  /* trees: instanced, three meshes in total */
  const nT = tr.trees.length, M = new THREE.Object3D(), tm = new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true });
  const pA = new THREE.InstancedMesh(PINEG, tm, nT), pB = new THREE.InstancedMesh(PINEG, tm, nT), pC = new THREE.InstancedMesh(PINEG, tm, nT), trunk = new THREE.InstancedMesh(CYLG, mat('#5a4030'), nT), A = new THREE.InstancedMesh(sn ? CONEG : ICOG, tm, nT), B = new THREE.InstancedMesh(sn ? CONEG : ICOG, tm, nT);
  const put = (im, i, px, py, pz, sx, sy, sz) => { M.position.set(px, py, pz); M.scale.set(sx, sy, sz); M.rotation.set(0, (px * 13.7 + pz * 7.1) % 6.283, 0); M.updateMatrix(); im.setMatrixAt(i, M.matrix); };
  tr.trees.forEach((t, i) => {
    const r = t.r, v = ((i * 7919) % 13) / 13 - .5, e = E(t.x, t.y), h7 = (i * 2654435761 >>> 0) % 7, kd = sn ? 0 : tr.theme === 'rally' ? (h7 < 1 ? 0 : h7 < 6 ? 1 : 2) : (h7 < 3 ? 0 : h7 < 6 ? 1 : 2), HID = (im) => put(im, i, t.x, -999, t.y, .01, .01, .01);
    if (kd === 1 && !rain) { HID(A); HID(B); put(pA, i, t.x, e + r * 1.5, t.y, r * 1.05, r * 1.5, r * 1.05); put(pB, i, t.x, e + r * 2.3, t.y, r * .8, r * 1.3, r * .8); put(pC, i, t.x, e + r * 3.05, t.y, r * .52, r * 1.1, r * .52); const pj = ((i * 29) % 7 - 3) * .012; pA.setColorAt(i, tcol('#2a5f3e').clone().offsetHSL(pj, 0, v * .06)); pB.setColorAt(i, tcol('#37744b').clone().offsetHSL(pj, 0, v * .06)); pC.setColorAt(i, tcol('#4a8a58').clone().offsetHSL(pj, 0, v * .06)); put(trunk, i, t.x, e + r * .5, t.y, r * .22, r, r * .22); return; }
    HID(pA); HID(pB); HID(pC);
    put(trunk, i, t.x, e + r * .5, t.y, r * .22, r, r * .22);
    if (sn) { put(A, i, t.x, e + r * 1.55, t.y, r * .95, r * 1.7, r * .95); put(B, i, t.x, e + r * 2.65, t.y, r * .66, r * 1.35, r * .66); }
    else if (kd === 1) { put(A, i, t.x, e + r * 1.9, t.y, r * .78, r * 1.5, r * .78); put(B, i, t.x, e + r * 3.2, t.y, r * .48, r * 1.05, r * .48); }
    else if (kd === 2) { put(A, i, t.x, e + r * 2.1, t.y, r * .52, r * 2.1, r * .52); put(B, i, t.x, e + r * 3.6, t.y, r * .36, r * 1.0, r * .36); }   // ป็อปลาร์: แคบสูง
    else { put(A, i, t.x, e + r * 1.65, t.y, r, r * .85, r); put(B, i, t.x - r * .15, e + r * 2.1, t.y - r * .1, r * .62, r * .5, r * .62); }
    const hj = ((i * 37) % 9 - 4) * .006, cA = kd === 1 && !rain ? '#2f6b45' : kd === 2 && !rain ? '#6f9a3a' : th.t1, cB = kd === 1 && !rain ? '#3f8456' : kd === 2 && !rain ? '#9cc24a' : th.t2;
    A.setColorAt(i, tcol(cA).clone().offsetHSL(hj, 0, v * .08)); B.setColorAt(i, tcol(cB).clone().offsetHSL(hj, 0, v * .06));
  });
  for (const im of [trunk, A, B, pA, pB, pC]) { im.instanceMatrix.needsUpdate = true; im.frustumCulled = false; im.castShadow = true; world.add(im); }

  /* far scenery: mountains, clouds, roadside bushes and rocks, a grandstand at the start, snowfall */
  const bx = (bb.x0 + bb.x1) / 2, bz = (bb.y0 + bb.y1) / 2, rr1 = () => Math.random();
  const mtL = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true }), mtG = new THREE.Group(),
    mtM = new THREE.InstancedMesh(CONEG, mtL('#ffffff'), 46), mtB = new THREE.InstancedMesh(CONEG, mtL('#ffffff'), 46), mtC = new THREE.InstancedMesh(CONEG, mtL('#f4f7fa'), 46);
  for (let i = 0; i < 46; i++) {
    const a = i / 46 * 6.283 + rr1() * .1, rad = 3300 + rr1() * 500, w = 260 + rr1() * 360, h = 240 + rr1() * 480, cx = Math.cos(a) * rad, cz = Math.sin(a) * rad;
    put(mtM, i, cx, h / 2 - 12, cz, w, h, w);
    mtM.setColorAt(i, tcol(sn ? '#dbe6f0' : ['#6c8b8c', '#5f7f86', '#7a8f7c'][i % 3]).clone().offsetHSL(0, 0, (rr1() - .5) * .08));
    const fw = w * (1.1 + rr1() * .5), fh = h * (.32 + rr1() * .18), fo = (rr1() - .5) * w * .9;   // เนินเชิงเขาอยู่หน้า ช่วยให้ฉากมีความลึก
    put(mtB, i, cx - Math.cos(a) * 160 - Math.sin(a) * fo, fh / 2 - 12, cz - Math.sin(a) * 160 + Math.cos(a) * fo, fw, fh, fw);
    mtB.setColorAt(i, tcol(sn ? '#c7d6e3' : rain ? '#4f5f58' : ['#5d7d4a', '#6a8450', '#4f7149'][i % 3]).clone().offsetHSL(0, 0, (rr1() - .5) * .06));
    if (h > 430 && !sn) put(mtC, i, cx, h - h * .14 - 12, cz, w * .3, h * .3, w * .3); else put(mtC, i, cx, -999, cz, .01, .01, .01);   // ยอดหิมะ
  }
  for (const im of [mtM, mtB, mtC]) { im.frustumCulled = false; mtG.add(im); }
  world.add(mtG);
  const clM = new THREE.InstancedMesh(ICOG, new THREE.MeshBasicMaterial({ color: rain ? '#7f8b97' : '#ffffff', fog: false }), 20);
  for (let i = 0; i < 20; i++) { const a = rr1() * 6.283, rad = (600 + rr1() * 3200) * Math.max(1, Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0) / 6500); put(clM, i, bx + Math.cos(a) * rad, 800 + rr1() * 600, bz + Math.sin(a) * rad, 240 + rr1() * 300, 36 + rr1() * 30, 140 + rr1() * 160); }
  for (const im of [clM]) { im.frustumCulled = false; world.add(im); }
  tr.mt = mtG;   // ภูเขาเป็นฉากหลังวนรอบรถ (ตามรถทุกเฟรม) ไม่ไปบังถนนในสนามใหญ่

  const okAt = (x, y) => { for (let i = 0; i < n; i += 2) { const dx = P[i].x - x, dy = P[i].y - y, w = wd[i] / 2 + 34; if (dx * dx + dy * dy < w * w) return false; } return true; };
  const bu = [], ro = [];
  for (let k = 0; k < 900 && bu.length + ro.length < 420; k++) {
    const i = (rr1() * n) | 0, l = (rr1() < .5 ? 1 : -1) * (wd[i] / 2 + 38 + rr1() * 240), x = P[i].x - P[i].ty * l, y = P[i].y + P[i].tx * l;
    if (okAt(x, y)) (tr.gp || rr1() < (tr.theme === 'rally' ? .4 : .62) ? bu : ro).push([x, y, 7 + rr1() * 12]);
  }
  const buM = new THREE.InstancedMesh(ICOG, tm, bu.length), roM = new THREE.InstancedMesh(ROCKG, tm, ro.length);
  bu.forEach((b, i) => { put(buM, i, b[0], E(b[0], b[1]) + b[2] * .45, b[1], b[2] * 1.2, b[2] * (sn ? .6 : .8), b[2] * 1.2); buM.setColorAt(i, tcol(sn ? '#e9f1f7' : '#4d7a3a').clone().offsetHSL(0, 0, (rr1() - .5) * .1)); });
  ro.forEach((b, i) => { put(roM, i, b[0], E(b[0], b[1]) + b[2] * .3, b[1], b[2] * .9, b[2] * (.5 + (i % 3) * .2), b[2] * 1.1); roM.setColorAt(i, tcol(i % 2 ? '#8b9097' : '#a09a90').clone().offsetHSL(0, 0, (rr1() - .5) * .12)); });
  if (tr.theme === 'xmas') {   /* ไฟประดับคริสต์มาสริมถนนทั้งสองข้าง (ตกแต่งอย่างเดียว) */
    const bl = [], cols = ['#ff3b30', '#34c759', '#ffd60a', '#4aa3ff'];
    for (let i = 0; i < n; i += 2) {
      if (tr.lift && tr.lift[i] > 1) continue;
      for (const sg of [1, -1]) { const l = sg * (wd[i] / 2 + 18), x = P[i].x - P[i].ty * l, z = P[i].y + P[i].tx * l; bl.push([x, E(x, z) + 4.5 + Math.sin(i * .9) * 1.2, z, cols[(i / 2 + (sg > 0 ? 0 : 2)) % 4 | 0]]); }
    }
    const bM = new THREE.InstancedMesh(ICOG, new THREE.MeshBasicMaterial({ color: '#ffffff' }), bl.length); bM.frustumCulled = false;
    bl.forEach((b, i) => { M.position.set(b[0], b[1], b[2]); M.scale.set(2.4, 2.4, 2.4); M.rotation.set(0, 0, 0); M.updateMatrix(); bM.setMatrixAt(i, M.matrix); bM.setColorAt(i, tcol(b[3])); });
    world.add(bM);
  }
  if (tr.theme === 'rally' && !sn) {   /* หน้าผาเหลี่ยมริมทางลูกรัง: หินก้อนใหญ่ซ้อนกันเป็นกลุ่ม */
    const cf = [];
    for (let k = 0; k < 400 && cf.length < 54; k++) {
      const i = (rr1() * n) | 0, l = (rr1() < .5 ? 1 : -1) * (wd[i] / 2 + 70 + rr1() * 90), x = P[i].x - P[i].ty * l, y = P[i].y + P[i].tx * l;
      if (okAt(x, y)) for (let q = 0; q < 3; q++) cf.push([x + (rr1() - .5) * 50, y + (rr1() - .5) * 50, 26 + rr1() * 40 - q * 6, q]);
    }
    const cM = new THREE.InstancedMesh(ROCKG, tm, cf.length);
    cf.forEach((c, i) => { const e = E(c[0], c[1]); put(cM, i, c[0], e + c[2] * .6 + c[3] * 14, c[1], c[2] * .9, c[2] * 1.4, c[2] * .8); cM.setColorAt(i, tcol(['#8a7a68', '#756a5e', '#9a8873'][i % 3]).clone().offsetHSL(0, 0, (rr1() - .5) * .05)); });
    cM.frustumCulled = false; cM.castShadow = true; if (cf.length) world.add(cM);
  }
  for (const im of [buM, roM]) { if (!im.count) continue; im.frustumCulled = false; im.castShadow = true; world.add(im); }

  if (!sn && !rain && !tr.gp) {   /* บ้านหลังคาแดงกระจายไกลๆ จากถนน (ตกแต่งอย่างเดียว) */
    const hs = [];
    for (let k = 0; k < 1400 && hs.length < 110; k++) {
      const i = (rr1() * n) | 0, l = (rr1() < .5 ? 1 : -1) * (wd[i] / 2 + 80 + rr1() * 220), x = P[i].x - P[i].ty * l, y = P[i].y + P[i].tx * l;
      if (okAt(x, y) && hs.every((h) => Math.abs(h[0] - x) + Math.abs(h[1] - y) > 70)) hs.push([x, y, 18 + rr1() * 16, 16 + rr1() * 22, rr1() * 3.14]);
    }
    const PYG = new THREE.ConeGeometry(.7071, 1, 4); PYG.rotateY(Math.PI / 4);
    const hw = new THREE.InstancedMesh(BOXG, tm, hs.length), hr = new THREE.InstancedMesh(PYG, tm, hs.length), WC = ['#e3d8bd', '#c4c8aa', '#e8cdb2', '#cdbfa8', '#b7c3c8'], RC = ['#c9532e', '#b8452a', '#d96a3a'];
    hs.forEach((h, i) => {
      for (const [im, py, sx, sy, sz] of [[hw, E(h[0], h[1]) + h[3] / 2 - 3, h[2], h[3] + 6, h[2]], [hr, E(h[0], h[1]) + h[3] + 5, h[2] + 4, 10, h[2] + 4]]) { M.position.set(h[0], py, h[1]); M.scale.set(sx, sy, sz); M.rotation.set(0, h[4], 0); M.updateMatrix(); im.setMatrixAt(i, M.matrix); }
      hw.setColorAt(i, tcol(WC[i % 5])); hr.setColorAt(i, tcol(RC[i % 3]));
    });
    M.rotation.set(0, 0, 0);
    for (const im of [hw, hr]) { im.frustumCulled = false; im.castShadow = true; world.add(im); }
  }

  /* ของตกแต่งข้างทางเพิ่ม: รั้วไม้ตามโค้ง, ป้ายโฆษณา, ฟางก้อนกลม (ไม่มีการชน) */
  {
    const fs = [], bl = [], hb = [];
    for (let i = 0; i < n; i += 3) {
      const q = P[i], yaw = -Math.atan2(q.ty, q.tx), cor = tr.cid[i] >= 0;
      if (LFT && LFT[i] > 1) continue;
      for (const sd of [1, -1]) {
        const l = sd * (wd[i] / 2 + 26), x = q.x - q.ty * l, z = q.y + q.tx * l;
        if (cor) fs.push([x, z, yaw]);
        else if (i % 21 === 0 && (i / 21 + (sd > 0 ? 0 : 1)) % 2 < 1) bl.push([q.x - q.ty * (sd * (wd[i] / 2 + 34)), q.y + q.tx * (sd * (wd[i] / 2 + 34)), yaw, i]);
        if (cor && i % 9 === 0) hb.push([q.x - q.ty * (sd * (wd[i] / 2 + 46)), q.y + q.tx * (sd * (wd[i] / 2 + 46))]);
      }
    }
    const mk = (geo, cnt, col) => { const m = new THREE.InstancedMesh(geo, mat(col || '#ffffff'), Math.max(1, cnt)); m.frustumCulled = false; m.castShadow = true; world.add(m); return m; };
    const set = (im, i, x, y, z, sx, sy, sz, ry, col) => { M.position.set(x, y, z); M.scale.set(sx, sy, sz); M.rotation.set(0, ry || 0, 0); M.updateMatrix(); im.setMatrixAt(i, M.matrix); if (col) im.setColorAt(i, tcol(col)); };
    const rail = mk(BOXG, fs.length * 2, '#9a7448'), post = mk(BOXG, fs.length, '#6b4d2e');
    fs.forEach((f, i) => { const e = E(f[0], f[1]); set(rail, i * 2, f[0], e + 5, f[1], 42, 1.6, 1.4, f[2]); set(rail, i * 2 + 1, f[0], e + 9.5, f[1], 42, 1.6, 1.4, f[2]); set(post, i, f[0], e + 5.5, f[1], 2.2, 12, 2.2, f[2]); });
    const BC = ['#d9824a', '#8fb4d6', '#e8d8a8', '#b9dcb0', '#c9533e'], board = mk(BOXG, bl.length), bpost = mk(BOXG, bl.length * 2, '#4a4a4a');
    bl.forEach((b, i) => { const e = E(b[0], b[1]); set(board, i, b[0], e + 19, b[1], 36, 15, 1.6, b[2], BC[(b[3] / 21 | 0) % 5]); for (const o of [-12, 12]) set(bpost, i * 2 + (o > 0 ? 1 : 0), b[0] + Math.cos(b[2]) * o, e + 8, b[1] - Math.sin(b[2]) * o, 2, 16, 2, b[2]); });
    const bale = mk(CYLG, hb.length, '#d9b45a');
    hb.forEach((h, i) => set(bale, i, h[0], E(h[0], h[1]) + 6, h[1], 14, 10, 14, 0));
    for (const im of [rail, post, board, bpost, bale]) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    M.rotation.set(0, 0, 0);
  }

  const cc = document.createElement('canvas'); cc.width = 128; cc.height = 8; const cx2 = cc.getContext('2d');
  for (let i = 0; i < 128; i++) for (let j = 0; j < 8; j++) { cx2.fillStyle = ['#d94f4f', '#4f7fd9', '#e8e0c8', '#e0b43a', '#3a3f48', '#4fb36a'][(rr1() * 6) | 0]; cx2.fillRect(i, j, 1, 1); }
  const crowd = new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(cc) });
  const zs = W0 / 2 + 42;
  for (let k = 0; k < 4; k++) {
    const hk = 8 * (k + 1), z = zs + k * 12;
    part(gg, BOXG, '#8a93a0', 200, hk, 12, 40, hk / 2, z);
    const cm = new THREE.Mesh(BOXG, crowd); cm.scale.set(198, 3, 8); cm.position.set(40, hk + 1.5, z - 1); gg.add(cm);
  }
  part(gg, BOXG, '#6f7680', 214, 70, 90, 40, -30, zs + 22);
  part(gg, BOXG, th.kerbA, 208, 2, 62, 40, 54, zs + 26);
  for (const px of [-58, 40, 138]) part(gg, BOXG, '#59616c', 3, 54, 3, px, 27, zs + 54);

  if (sn) {
    snowB = new Float32Array(SN * 3); for (let i = 0; i < SN * 3; i++) snowB[i] = rr1() * (i % 3 === 1 ? 420 : 1000);
    const fc = document.createElement('canvas'); fc.width = fc.height = 32; const fx2 = fc.getContext('2d'), fg = fx2.createRadialGradient(16, 16, 1, 16, 16, 15);
    fg.addColorStop(0, 'rgba(255,255,255,1)'); fg.addColorStop(1, 'rgba(255,255,255,0)'); fx2.fillStyle = fg; fx2.fillRect(0, 0, 32, 32);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SN * 3), 3).setUsage(THREE.DynamicDrawUsage));
    snowP = new THREE.Points(sg, new THREE.PointsMaterial({ size: 5, map: new THREE.CanvasTexture(fc), transparent: true, depthWrite: false, opacity: .9, fog: false }));
    snowP.frustumCulled = false; world.add(snowP);
  }
  if (rain) {
    rainB = new Float32Array(700 * 3); for (let i = 0; i < 700 * 3; i++) rainB[i] = rr1() * (i % 3 === 1 ? 450 : 900);
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(700 * 6), 3).setUsage(THREE.DynamicDrawUsage));
    rainP = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: '#dbe8f3', transparent: true, opacity: .5, fog: false }));
    rainP.frustumCulled = false; world.add(rainP);
  }
  scene3.add(world);
}
function updateRain() {
  const t = performance.now() / 1000, a = rainP.geometry.attributes.position.array, b = rainB, c = cam3.position;
  for (let i = 0; i < 700; i++) {
    const x = c.x + ((b[i * 3] % 900) + 900) % 900 - 450, y = (((b[i * 3 + 1] - t * 820) % 450) + 450) % 450, z = c.z + ((b[i * 3 + 2] % 900) + 900) % 900 - 450;
    a[i * 6] = x; a[i * 6 + 1] = y; a[i * 6 + 2] = z; a[i * 6 + 3] = x + 5; a[i * 6 + 4] = y + 30; a[i * 6 + 5] = z + 1.5;
  }
  if (rainP) { rainP.geometry.setDrawRange(0, GFX[gfxPick].rainN * 2); rainP.geometry.attributes.position.needsUpdate = true; }
}
function updateSnow() {
  const t = performance.now() / 1000, a = snowP.geometry.attributes.position.array, b = snowB, c = cam3.position, lim = Math.min(SN, GFX[gfxPick].snowN);
  for (let i = 0; i < lim; i++) {
    a[i * 3] = c.x + ((((b[i * 3] + t * 16 + Math.sin(t * .8 + i) * 8) % 1000) + 1000) % 1000) - 500;
    a[i * 3 + 1] = (((b[i * 3 + 1] - t * 60) % 420) + 420) % 420;
    a[i * 3 + 2] = c.z + ((((b[i * 3 + 2] + t * 6) % 1000) + 1000) % 1000) - 500;
  }
  snowP.geometry.setDrawRange(0, lim);
  snowP.geometry.attributes.position.needsUpdate = true;
}
function makeHeadlightBeam(cr) {
  const g = new THREE.PlaneGeometry(cr.W * 2.1, 130);
  g.rotateX(-Math.PI / 2);
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 128, 0, 0);
  grad.addColorStop(0, 'rgba(255, 244, 200, 0.52)');
  grad.addColorStop(0.45, 'rgba(255, 238, 180, 0.20)');
  grad.addColorStop(1, 'rgba(255, 238, 180, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.moveTo(16, 128); ctx.lineTo(48, 128); ctx.lineTo(64, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  m.rotation.y = Math.PI / 2;
  m.position.set(cr.L / 2 + 62, 1.4, 0);
  m.visible = todPick !== 'day';
  return m;
}
function buildCars() {
  for (const o of carV.values()) scene3.remove(o.grp);
  carV.clear(); carsFor = field;
  for (const q of field) {
    const o = mkCar(q.car);
    o.hl = makeHeadlightBeam(q.car);
    o.grp.add(o.hl);
    scene3.add(o.grp); carV.set(q, o);
  }
}
function draw3D() {
  if (worldFor !== tr) buildWorld();
  if (tr.cm && tr.cm.length) {   // pivot = middle of the cone; the three parts share one rotation
    const D = _cd || (_cd = [new THREE.Object3D(), new THREE.Object3D(), new THREE.Matrix4()]), P = [[-5.5, 9, .8, 9], [.4, 3.2, 11, 3.2], [-.3, 1, 1, 1]];
    tr.cones.forEach((c, i) => {
      D[0].position.set(c.x, tr.E(c.x, c.y) + ROAD_Y + (c.lay ? 4.5 : 5.9 + c.z), c.y); D[0].rotation.set(0, -c.yaw, c.hit ? (c.lay ? Math.PI / 2 : c.rz) : 0); D[0].updateMatrix();
      tr.cm.forEach((m, k) => { D[1].position.set(0, P[k][0], 0); D[1].scale.set(P[k][1], P[k][2], P[k][3]); D[1].updateMatrix(); m.setMatrixAt(i, D[2].multiplyMatrices(D[0].matrix, D[1].matrix)); });
    });
    tr.cm.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  }
  if (carsFor !== field) buildCars();
  const sf = Math.min(1, R.speed / R.car.top), fx = Math.cos(cam.yaw), fz = Math.sin(cam.yaw), mode = inMenu() ? 0 : camMode;
  let lx, lz, fov;
  cam3.up.set(0, 1, 0);
  if (mode === 0) {   // high, tilted
    lx = cam.x + fx * 60; lz = cam.y + fz * 60;
    const ly = 8 + R.z * .5 + tr.E(lx, lz) + lf(R), back = 250 + 90 * sf, hgt = 290 + 70 * sf;
    cam3.position.set(lx - fx * back, ly + hgt, lz - fz * back); cam3.lookAt(lx, ly, lz); fov = 50 + 9 * sf;
  } else if (mode === 1) {   // behind the car
    const back = 125 + 45 * sf; lx = R.x + fx * 90; lz = R.y + fz * 90;
    { const eR = tr.E(R.x, R.y) + lf(R); cam3.position.set(R.x - fx * back, eR + ROAD_Y + R.z + 54 + 12 * sf, R.y - fz * back); cam3.lookAt(R.x + fx * 190, tr.E(R.x + fx * 190, R.y + fz * 190) + lf(R) + ROAD_Y + R.z + 12, R.y + fz * 190); } fov = 62 + 16 * sf;
  } else {   // driver's eye
    const hy = (R.car.base || R.car.n) === 'MONSTER' ? 38 : { open: 13, sport: 14, wec: 13, suv: 21, truck: 20, van: 27 }[R.car.t] || 16, ov = carV.get(R), th2 = ov ? ov.vr * 2.2 : 0;
    lx = R.x + fx * 100; lz = R.y + fz * 100;
    const eR = tr.E(R.x, R.y) + lf(R); cam3.position.set(R.x + fx * 2, eR + ROAD_Y + R.z + hy, R.y + fz * 2); cam3.up.set(-fz * Math.sin(th2), Math.cos(th2), fx * Math.sin(th2));
    cam3.lookAt(R.x + fx * 400, (tr.E(R.x + fx * 400, R.y + fz * 400) + lf(R)) * .6 + eR * .4 + ROAD_Y + R.z + hy - 4 + R.vz * .12, R.y + fz * 400); fov = 74 + 14 * sf;
  }
  if (shk > .01) { const a = shk * 7; cam3.position.x += (Math.random() - .5) * a; cam3.position.y += (Math.random() - .5) * a * .6; cam3.position.z += (Math.random() - .5) * a; shk *= .88; }   // สั่นกล้องตอนชนรั้ว
  cam3.fov = fov; cam3.updateProjectionMatrix();
  if (tr.mt) tr.mt.position.set(R.x, 0, R.y);
  const eS = tr.E(lx, lz) + lf(R); sun.target.position.set(lx, eS, lz); sun.position.set(lx - 300, eS + (todPick === 'sunset' ? 240 : 560), lz + 200);
  if (playerLight) {
    const rf = Math.cos(R.h), rz = Math.sin(R.h);
    playerLight.position.set(R.x + rf * (R.car.L * .8 + 50), tr.E(R.x, R.y) + lf(R) + ROAD_Y + R.z + 24, R.y + rz * (R.car.L * .8 + 50));
  }
  const k = Math.min(1, fdt * 12);
  for (const q of field) {
    const o = carV.get(q), c = Math.cos(q.h), s = Math.sin(q.h), vf = q.vx * c + q.vy * s;
    groundAt(q.x, q.y);
    const onRamp = gR && q.z > .5 && !q.air;
    const pt = q.air ? Math.max(-.6, Math.min(.6, Math.atan2(q.vz, Math.max(120, vf)))) : onRamp ? Math.atan(gR.s) : -q.brk * .04 + q.thr * .02 + Math.atan((tr.E(q.x + c * 10, q.y + s * 10) - tr.E(q.x, q.y)) / 10) + (tr.lift ? Math.atan((tr.lift[(q.last + 3) % tr.n] - tr.lift[(q.last + tr.n - 3) % tr.n]) / (6 * tr.ds)) * Math.sign(c * tr.p[q.last].tx + s * tr.p[q.last].ty) : 0);
    o.vp += (pt - o.vp) * k; o.vr += (-q.steer * Math.min(1, q.speed / q.car.top) * .1 - o.vr) * k;
    o.grp.position.set(q.x, tr.E(q.x, q.y) + lf(q) + ROAD_Y + q.z, q.y); o.grp.visible = q !== R || mode !== 2; o.grp.rotation.y = -q.h; o.body.rotation.set(o.vr, 0, o.vp, 'YZX');
    for (const w of o.fw) w.rotation.y = -q.steer * .45;
    for (const wl of o.sp) wl.g.rotation.z -= vf * fdt / wl.r;
  }
  let m = 0;
  for (const q of field) for (const p of q.dust) {
    if (m >= MAXD) break;
    const kk = p.life / p.max, c = tcol(p.col);
    dpos[m * 3] = p.x; dpos[m * 3 + 1] = tr.E(p.x, p.y) + ROAD_Y + 4 + (p.z || 0) + p.life * 22; dpos[m * 3 + 2] = p.y;
    dcol[m * 3] = c.r; dcol[m * 3 + 1] = c.g; dcol[m * 3 + 2] = c.b; dsize[m] = p.r * 2.4 * (1 + p.life * 1.2); dal[m] = .5 * (1 - kk); m++;
  }
  sky.position.copy(cam3.position); if (snowP) updateSnow(); if (rainP) updateRain();
  dustG.setDrawRange(0, m);
  for (const a of ['position', 'col', 'size', 'alpha']) dustG.attributes[a].needsUpdate = true;
  rd.render(scene3, cam3);
}

function pill(x, y, w, h, a) { g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8; g.shadowOffsetY = 2; g.fillStyle = a || 'rgba(14,16,19,.82)'; rr(g, x, y, w, h, h / 2 > 18 ? 12 : h / 2); g.fill(); g.restore(); }
const FD = "'Saira Condensed','Noto Sans Thai',sans-serif";
function drawTags() {
  g.font = '800 10px ' + FD; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const q of field) {
    const dr = Math.hypot(q.x - R.x, q.y - R.y);
    if (q === R || dr > 420 || dr < 75) continue;
    tv.set(q.x, tr.E(q.x, q.y) + lf(q) + ROAD_Y + q.z + 46, q.y).project(cam3);
    if (tv.z > 1) continue;
    const x = (tv.x * .5 + .5) * cw, y = (-tv.y * .5 + .5) * ch;
    if (x < -40 || x > cw + 40 || y < -20 || y > ch + 20) continue;
    const w = g.measureText(q.car.n).width + 12;
    g.fillStyle = 'rgba(16,21,28,.8)'; rr(g, x - w / 2, y - 8, w, 16, 5); g.fill();
    g.fillStyle = '#fff'; g.fillText(q.car.n, x, y + .5);
  }
}
function drawHUD() {
  const L = Math.max(16, ins.l), Rr = Math.max(16, ins.r), T = ins.t + 10, B = ins.b + 12;
  const pos = order().indexOf(R) + 1;
  pill(L, T, 168, 46);
  g.fillStyle = '#f1f2f4'; g.textBaseline = 'middle'; g.textAlign = 'left';
  const ps = 'P' + pos + '/' + field.length;
  g.font = 'italic 800 24px ' + FD; g.fillText(ps, L + 14, T + 17);
  const pw = g.measureText(ps).width;
  g.font = '800 13px ' + FD; g.fillStyle = '#9aa0a8'; g.fillText('LAP ' + Math.min(R.done + 1, tr.laps) + '/' + tr.laps, L + 24 + pw, T + 19);
  g.font = '600 12px ' + FD;
  g.fillText(R.laps.length ? 'BEST ' + fmt(Math.min(...R.laps)) : tr.name + ' · ' + themeTxt(), L + 14, T + 35);
  const mw = 120, mh = 74, mx = cw - Rr - mw, my = T;
  pill(mx, my, mw, mh, 'rgba(14,16,19,.82)');
  const bb = tr.bb, ms = Math.min((mw - 18) / (bb.x1 - bb.x0), (mh - 18) / (bb.y1 - bb.y0));
  g.save(); g.translate(mx + mw / 2, my + mh / 2); g.scale(ms, ms); g.translate(-(bb.x0 + bb.x1) / 2, -(bb.y0 + bb.y1) / 2);
  g.lineJoin = 'round'; g.lineWidth = 5 / ms; g.strokeStyle = tr.def.base === 1 ? '#b58a60' : '#aab0b8'; g.stroke(tr.pathAll);
  g.strokeStyle = '#b58a60'; for (const d of tr.dirtP) g.stroke(d);
  g.strokeStyle = '#aab0b8'; for (const d of tr.asphP) g.stroke(d);
  g.strokeStyle = '#7fd3ea'; for (const d of tr.iceP) g.stroke(d);
  g.fillStyle = '#d9a441'; for (const r of tr.ramps) { g.beginPath(); g.arc(r.x, r.y, 5 / ms, 0, 7); g.fill(); }
  for (const q of field) { if (q === R) continue; g.fillStyle = q.car.c; g.beginPath(); g.arc(q.x, q.y, 4 / ms, 0, 7); g.fill(); }
  g.fillStyle = '#ffffff'; g.strokeStyle = '#0e1013'; g.lineWidth = 2 / ms; g.beginPath(); g.arc(R.x, R.y, 6 / ms, 0, 7); g.fill(); g.stroke();
  g.restore();
  const cwid = coarse ? Math.max(170, Math.min(280, cw - 2 * (L + 200))) : 300, chh = 52, cx0 = (cw - cwid) / 2, cy0 = ch - B - chh;
  pill(cx0, cy0, cwid, chh);
  g.textBaseline = 'middle'; g.fillStyle = '#f1f2f4'; g.textAlign = 'left';
  g.font = 'italic 800 32px ' + FD; g.fillText(String(Math.round(R.speed * .45)), cx0 + 16, cy0 + 24);
  const sw = g.measureText(String(Math.round(R.speed * .45))).width;
  g.font = '600 11px ' + FD; g.fillStyle = '#9aa0a8'; g.fillText('KM/H', cx0 + 20 + sw, cy0 + 30);
  const bx = cx0 + Math.max(104, 24 + sw + 44), bw = Math.max(40, cwid - (bx - cx0) - 92);
  const nd = Math.max(3, Math.min(7, Math.floor((cwid - (bx - cx0) - 92) / 13))), df = Math.min(1, R.speed / (R.car.top || 600));   // จุดบอกความเร็ว (ไม่ใช้แถบคันเร่ง/เบรก)
  for (let i = 0; i < nd; i++) { g.fillStyle = i < Math.round(df * nd) ? '#d5d9df' : 'rgba(255,255,255,.2)'; g.beginPath(); g.arc(bx + 6 + i * 13, cy0 + 26, 4.5, 0, 7); g.fill(); }
  g.textAlign = 'right'; g.fillStyle = '#9aa0a8'; g.font = '600 10px ' + FD; g.fillText('LAP', cx0 + cwid - 14, cy0 + 14);
  g.fillStyle = '#f1f2f4'; g.font = '800 20px ' + FD; g.fillText(fmt(Math.max(0, clk - R.lapStart)), cx0 + cwid - 14, cy0 + 32);
  g.textAlign = 'center';
  if (screen === 'countdown') {
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, cw, ch);
    g.fillStyle = '#fff'; g.font = 'italic 800 ' + Math.round(ch * .3) + 'px ' + FD; g.fillText(String(Math.max(1, Math.ceil(cd))), cw / 2, ch * .42);
  } else if (flash > 0) {
    g.globalAlpha = Math.min(1, flash * 2); g.fillStyle = '#3ccf7a'; g.font = 'italic 800 ' + Math.round(ch * .26) + 'px ' + FD; g.fillText('GO!', cw / 2, ch * .42); g.globalAlpha = 1;
  }
  if (stuckN > 0 && screen === 'race') {
    /* รถติดนอกสนาม: แผงเข้ม + เลขใหญ่ อ่านง่ายทุกพื้นสนาม */
    const pw = Math.min(cw - 24, Math.max(240, ch * .9)), ph = Math.max(120, ch * .46), px = (cw - pw) / 2, py = Math.max(T + 8, ch * .12);
    g.fillStyle = 'rgba(12,16,22,.86)'; rr(g, px, py, pw, ph, 18); g.fill();
    g.lineWidth = 3; g.strokeStyle = '#ff9f1c'; rr(g, px, py, pw, ph, 18); g.stroke();
    g.fillStyle = '#fff'; g.font = '800 ' + Math.round(Math.max(15, ch * .05)) + 'px ' + FD;
    g.fillText('รถติด! กำลังพากลับเข้าสนาม', cw / 2, py + ph * .17);
    const pulse = 1 + .12 * Math.max(0, 1 - (stuckT % 1) * 4), fs = Math.round(ch * .26 * pulse);
    g.font = 'italic 800 ' + fs + 'px ' + FD; g.lineWidth = 8; g.strokeStyle = '#000'; g.lineJoin = 'round';
    g.strokeText(String(stuckN), cw / 2, py + ph * .6); g.fillStyle = '#ff9f1c'; g.fillText(String(stuckN), cw / 2, py + ph * .6);
    g.fillStyle = '#98a5b3'; g.font = '600 ' + Math.round(Math.max(11, ch * .032)) + 'px ' + FD;
    g.fillText('/ ' + STUCK_SEC + '  ขับเกิน ' + STUCK_KMH + ' กม./ชม. เพื่อยกเลิก', cw / 2, py + ph * .9);
  }
  if (ban && screen !== 'countdown') {   // แบนเนอร์รอบ: เลื่อนลงจากบน แล้วเลือนหาย
    const a = Math.min(1, ban.t * 6, (ban.dur - ban.t) * 3), fs = Math.round(Math.max(18, ch * .07)); g.font = 'italic 800 ' + fs + 'px ' + FD;
    const w2 = g.measureText(ban.txt).width + fs * 1.6, y2 = ch * .17 + (1 - Math.min(1, ban.t * 6)) * -30;
    g.globalAlpha = Math.max(0, a); g.fillStyle = ban.last ? 'rgba(236,239,242,.95)' : 'rgba(14,16,19,.82)'; rr(g, (cw - w2) / 2, y2, w2, fs * 1.55, fs * .3); g.fill();
    g.fillStyle = ban.last ? '#0b0c0e' : '#f1f2f4'; g.fillText(ban.txt, cw / 2, y2 + fs * .82); g.globalAlpha = 1;
  }
  if (hint) {   // คำแนะนำปุ่มควบคุม (ผู้เล่นใหม่)
    const a = Math.min(1, hint.t * 4, (hint.dur - hint.t) * 2), fs = Math.round(Math.max(13, ch * .04)); g.font = '700 ' + fs + 'px ' + FD;
    const w2 = Math.min(cw * .94, g.measureText(hint.txt).width + fs * 2), y2 = ch * .72;
    g.globalAlpha = Math.max(0, a); g.fillStyle = 'rgba(14,16,19,.86)'; rr(g, (cw - w2) / 2, y2, w2, fs * 2, fs * .4); g.fill();
    g.fillStyle = '#f1f2f4'; g.textAlign = 'center'; g.fillText(hint.txt, cw / 2, y2 + fs * 1.3); g.globalAlpha = 1;
  }
  if (toast) {   // "<รถ> LEADS!"
    const a = Math.min(1, toast.t * 5, (toast.dur - toast.t) * 3), fs = Math.round(Math.max(18, ch * .075)); g.font = 'italic 800 ' + fs + 'px ' + FD;
    const w2 = g.measureText(toast.txt).width + fs * 1.4, y2 = ch * .36;
    g.globalAlpha = Math.max(0, a) * .92; g.fillStyle = 'rgba(14,16,19,.75)'; rr(g, (cw - w2) / 2, y2, w2, fs * 1.5, fs * .25); g.fill();
    g.fillStyle = '#f1f2f4'; g.fillText(toast.txt, cw / 2, y2 + fs * .8); g.globalAlpha = 1;
  }
  if (backFlash > 0) {
    g.globalAlpha = Math.min(1, backFlash * 1.5);
    const fs = Math.round(Math.max(20, ch * .09)), tx = 'กลับเข้าสนามแล้ว', tw = g.measureText(tx).width;
    g.font = 'italic 800 ' + fs + 'px ' + FD; const w2 = g.measureText(tx).width + 36;
    g.fillStyle = 'rgba(12,16,22,.86)'; rr(g, (cw - w2) / 2, ch * .22, w2, fs * 1.6, 14); g.fill();
    g.fillStyle = '#3ccf7a'; g.fillText(tx, cw / 2, ch * .22 + fs * .82); g.globalAlpha = 1;
  }
}

function render() {
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, cw, ch);
  if (!rd) {
    g.fillStyle = '#10151c'; g.fillRect(0, 0, cw, ch); g.fillStyle = '#fff'; g.font = '600 16px ' + FD; g.textAlign = 'center';
    g.fillText('อุปกรณ์หรือเบราว์เซอร์นี้แสดงฉาก 3 มิติ (WebGL) ไม่ได้', cw / 2, ch / 2); return;
  }
  draw3D();
  if (!inMenu()) { drawTags(); drawHUD(); }
}

/* ---------- loop ---------- */
/* ---------- SOUND: 6 engine RPM layers + crash sample are embedded (base64); everything else is synthesized ---------- */
const SFX = (function () {
  const D = {"engine": ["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"], "crash": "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LxPeetcVhzxcxd4989sntiS3tfuFqY3m9t0+/jGpbVpEzrLnH1TC8iFTPXd8aptqYbv/9Z9oT2La+4NcUvBi/FYkWJ629vi+MYr7Vebs0Yvq1tSTZvpQ2fbzAa3+YV4Ua3vSmNbr9XmMQ1UACAAAA3KV8xlBQ7nMomOMyZN4xPCkiAF/EYVqLIKwAn52NYs7nWRwUrw+8+8GItRoG8R6QJmOVsZYrJDj5iu1+jDStG1WwYEGOk496GrZxjII0bPLuUWK2EuthLR3sBK5b5IzPHeYB1E6o/iRor9/FE1rJGb5//toxOWDUTk3DEwYcYsqw2AGuPAAn7qze+hWeUPRWTtTma8eipniv2wvzRdnM88qWiUdRJh3mTe5A1pSNMausRXrHM8cgKcsZuUDHVezA3mLCWkJTI3HltmPNmJ4j9vvudVvAkLViGUq5sw4y1RbOnkjlNMsqBW5coZFMUrqBvUVtrpxfvHyROC7bOvtlre0Xfq/hx48DZGyJ2y3gqi/8uJgAD/B4M4g0xScjPpYrdMLgMxQGjHI0L260YiEQGFDXAaAP8FnaMX1Mg/9WAxnMoTEd2o//+XzEgQW36mK0kAyEr//QAAWQDgILvA6lLHlzNJTFTF////LRlt1fq8gtm6ARIimgFTFkSYyQ2MNf////7iOvKHcXWzt/3ygOH2tQC1lnO4ZazATlOV//////7DG8hyFxCKsHcuB5bD8PtcwiT/RGHX97KXZiT/Q1r////////3IikulD+NPaHL5a/7fOhDk5TP5//toxOSAIDoa/rnXgAQ4PmCHOYAAORp2qsZhncRcmVS61qVP9My2l///////////3XldvcNz7iSx8aWIQI/8vzxhuLw5SWKsZdmVRq1WjUaqy2l3KYZrU1rVNKlBb6shChCFhmH+9VWBYWopmuSRUVYkVWv5aG/9v/9mXba5JFWWlXZmX/4Ypea/KFoaL1XKVVX1N21BqKmwHQfLTMLWIIKQAIjByDUPRUYLNqUH1ioqsMSK1Ew4qSd2oqOODoIsYC5mUVN5HO8FT2ry39QNDA7UeET4iLA0CCmoyGUjs5UX7qiv///8plVF///djFDA1I/+4mrq2uRRUex9ONUlJUVUey4h6x41Nh5D8LRDHgnnH1cTMf//HVtdMRdet1fMKlam+BDkYVMdp2phdtjWxH6SIXUZJMDTUCrZHc2803W0GSWSSHEnraDClloaf/1inFRZTEFNRTMuMTAwVVVVVVVVVVVVVVVV//toxIYDD31oulwUAAHrshAMJb+QVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV"};
  let ac, master, noise, L = [], crash = null, eng = null, sk = null, rb = null, ai = new Map(), pv = 0, er = 0, lt = 0, lastCrash = -9, ready = 0;
  const c01 = (v) => Math.max(0, Math.min(1, v));
  const b2a = (s) => { const t = atob(s), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u.buffer; };
  const dec = (s) => new Promise((ok, no) => { const p = ac.decodeAudioData(b2a(s), ok, no); if (p && p.catch) p.catch(no); });
  const sfx = { cdN: 99 };
  function mkNoise() { const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  function synthEngine() {   // fallback only, used until the real layers are decoded
    const o1 = ac.createOscillator(), o2 = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
    o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; g.gain.value = 0;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(master); o1.start(); o2.start();
    return { o1, o2, f, g, stop() { try { o1.stop(); o2.stop(); } catch (e) {} } };
  }
  function layers() {
    return L.map((b) => { const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(master); s.start(); return { s, g }; });
  }
  function mkSkid() {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 1.2; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(master); s.start();
    return { s, g };
  }
  function mkRumble() {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(master); s.start();
    return { s, g, f };
  }
  function burst(freq, vol, dur, type) {   // short filtered noise burst
    const t = ac.currentTime, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = type || 'lowpass'; f.frequency.value = freq; s.connect(f); f.connect(g); g.connect(master);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.start(t); s.stop(t + dur + .05);
  }
  function tone(freq, vol, dur, type, f2, dl) {
    const t = ac.currentTime + (dl || 0), o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    o.connect(g); g.connect(master); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.start(t); o.stop(t + dur + .05);
  }
  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC(); master = ac.createGain(); master.gain.value = 1.6;
    const cmp = ac.createDynamicsCompressor(); cmp.threshold.value = -14; cmp.ratio.value = 4; master.connect(cmp); cmp.connect(ac.destination);
    noise = mkNoise(); eng = synthEngine(); sk = mkSkid(); rb = mkRumble();
    Promise.all(D.engine.map(dec)).then((bs) => { L = bs; eng.stop(); eng = { layers: layers() }; }).catch(() => {});
    dec(D.crash).then((b) => { crash = b; }).catch(() => {});
  }
  /* one-shots */
  function play(k, vol) {
    if (!ac) return;
    vol = vol == null ? 1 : vol;
    if (k === 'beep') tone(880, .5 * vol, .16, 'square');
    else if (k === 'go') {       // last beep is higher, then the launch: clutch-release noise, short chirp, engine rev + brief tyre slip
      tone(1500, .55 * vol, .38, 'square'); burst(1200, .5 * vol, .28); burst(3500, .18 * vol, .12, 'bandpass'); lt = .9;
    }
    else if (k === 'lap') { tone(1000, .4 * vol, .14, 'sine'); tone(1500, .4 * vol, .22, 'sine', 0, .13); }
    else if (k === 'fin') [660, 880, 1100, 1320, 1760].forEach((f, i) => tone(f, .4 * vol, i === 4 ? .6 : .18, 'triangle', 0, i * .12));
    else if (k === 'land') { tone(130, .9 * vol, .18, 'sine', 40); burst(450, .55 * vol, .2); }
  }
  function hit(power) {          // power 0..1: hard hits play the full sample, light bumps are shorter, quieter and muffled
    if (!ac || !crash) return;
    const now = ac.currentTime; if (now - lastCrash < .35) return; lastCrash = now;
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), light = power < .35;
    s.buffer = crash; s.playbackRate.value = (light ? 1.1 : .95) + Math.random() * .1;
    f.type = 'lowpass'; f.frequency.value = light ? 1100 : 18000;
    const v = light ? .25 + power : .55 + .45 * power, tail = light ? .55 : 2.2;
    g.gain.setValueAtTime(v, now); if (light) g.gain.setTargetAtTime(.0001, now + .12, .12);
    s.connect(f); f.connect(g); g.connect(master); s.start(now, .02); s.stop(now + tail);
  }
  function update(R, dt, active, field) {
    if (!ac || !eng) return;
    const t = ac.currentTime, sf = c01(R.speed / R.car.top);
    let target = c01(sf * .85 + R.thr * .15), k = 6;
    if (lt > 0) { lt -= dt; const e = .9 - lt; target = Math.max(target, e < .35 ? .25 + .7 * e / .35 : .95 * c01(lt / .55)); k = 12; }
    er += (target - er) * Math.min(1, dt * k);
    const vol = active ? .7 + .4 * R.thr + .2 * sf : 0;
    if (eng.layers) {
      const n = eng.layers.length - 1;
      eng.layers.forEach((l, j) => {
        const d = Math.abs(er * n - j), w = d >= 1 ? 0 : Math.cos(d * Math.PI / 2);   // equal-power crossfade between neighbours
        l.g.gain.setTargetAtTime(vol * w, t, .05);
        l.s.playbackRate.setTargetAtTime(Math.max(.7, Math.min(1.4, 1 + (er - j / n) * .5)) * (R.car.t === 'wec' ? 1.15 : 1), t, .05);
      });
    } else {
      eng.o1.frequency.setTargetAtTime(40 + 150 * er, t, .06); eng.o2.frequency.setTargetAtTime(20 + 75 * er, t, .06);
      eng.f.frequency.setTargetAtTime(300 + 1500 * er, t, .08); eng.g.gain.setTargetAtTime(vol * .4, t, .08);
    }
    if (rb) { const r = (R.air || R.sc === 0 || R.sc == null) ? 0 : c01(R.speed / 300) * (R.sc === 2 || R.sc === 3 ? .45 : .8); rb.g.gain.setTargetAtTime(active ? r * .5 : 0, t, .08); rb.f.frequency.setTargetAtTime(400 + 600 * sf, t, .1); }
    if (L.length && field) {   // other cars: one looping layer each, volume by distance, panned left/right
      const live = new Set(field); for (const [q, a] of ai) if (!live.has(q)) { try { a.s.stop(); } catch (e) {} ai.delete(q); }
      const sn = Math.sin(R.h), cs = Math.cos(R.h);
      for (const q of field) {
        if (q === R) continue;
        let a = ai.get(q);
        if (!a) {
          const s = ac.createBufferSource(), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : null;
          s.buffer = L[2]; s.loop = true; g.gain.value = 0; s.connect(g); if (p) { g.connect(p); p.connect(master); } else g.connect(master);
          s.start(0, Math.random() * .4); a = { s, g, p, det: .92 + Math.random() * .16 }; ai.set(q, a);
        }
        const dx = q.x - R.x, dy = q.y - R.y, d = Math.hypot(dx, dy), lat = -dx * sn + dy * cs, rp = c01(q.speed / q.car.top * .85 + q.thr * .15);
        a.g.gain.setTargetAtTime(active ? Math.pow(c01(1 - d / 800), 2) * .6 : 0, t, .08);
        a.s.playbackRate.setTargetAtTime((.75 + .6 * rp) * a.det * (q.car.t === 'wec' ? 1.15 : 1), t, .08);
        if (a.p) a.p.pan.setTargetAtTime(Math.max(-.9, Math.min(.9, lat / Math.max(d, 80))), t, .08);
      }
    }
    const rx = -Math.sin(R.h), ry = Math.cos(R.h), slip = Math.abs(R.vx * rx + R.vy * ry);
    let s = (R.air || R.speed < 80) ? 0 : c01((slip - 45) / 90);
    s = Math.max(s, R.brk > .3 && R.speed > 200 ? .5 * R.brk : 0);
    if (lt > .55) s = Math.max(s, .5);
    sk.g.gain.setTargetAtTime(active ? s * .6 : 0, t, .04);
    sk.s.playbackRate.value = .9 + .3 * sf;
    const drop = (pv - R.speed) / Math.max(dt, .001);
    if (active && drop > 2500 && R.brk < .3 && pv > 80) hit(c01((drop - 2500) / 5000));
    pv = R.speed;
  }
  sfx.vis = (h) => { if (ac) { if (h) ac.suspend(); else ac.resume(); } }; sfx.init = init; sfx.play = play; sfx.update = update;
  return sfx;
})();
['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, SFX.init));
document.addEventListener('visibilitychange', () => SFX.vis && SFX.vis(document.hidden));

/* ---------- MUSIC: playlist (music.mp3 + music/*.mp3) with shuffle, repeat, prev/next and crossfade.
   Add a song = copy the file next to the game and add one line to TRACKS. g = level match (new songs are quieter, so they get a boost). ---------- */
const MUSIC = (function () {
  const TRACKS = [
    { src: 'music.mp3', title: 'Tokyo Drift', artist: 'Teriyaki Boyz', g: 1 },
    { src: 'music/car-legends.mp3', title: 'CAR LEGENDS', artist: 'fragmentplayer25', g: 2.1 },
    { src: 'music/redline-dreams.mp3', title: 'Redline Dreams', artist: 'fragmentplayer25', g: 2 },
  ];
  const XF = 2.5, KEY = 'cl_music';   // crossfade seconds, storage key (same key as before, so old settings survive)
  let on = true, vol = .35, shuf = false, rep = false, cur = 0, started = false, fade = null, bag = [], hist = [], bad = 0;
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s) { on = !!s.on; vol = Math.max(0, Math.min(1, +s.vol)); if (isNaN(vol)) vol = .35; shuf = !!s.shuf; rep = !!s.rep; if (s.cur >= 0 && s.cur < TRACKS.length) cur = s.cur | 0; }
  } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ on, vol, shuf, rep, cur })); } catch (e) {} };
  const els = [new Audio(), new Audio()];   // two players: the current song and the one fading in/out (nothing loads until a song is played)
  let act = 0;
  els.forEach((e) => { e.preload = 'auto'; e._t = cur; });
  const A = () => els[act];
  const gain = (i) => Math.min(1, vol * TRACKS[i].g);
  const $i = (id) => document.getElementById(id);
  function ui() {
    const t = TRACKS[cur], el = A(), playing = on && started && !el.paused;
    const set = (id, v) => { const n = $i(id); if (n) n.textContent = v; };
    set('music-title', t.title); set('music-artist', t.artist + ' · ' + (cur + 1) + '/' + TRACKS.length);
    set('music-status', !on ? 'หยุดชั่วคราว' : !started ? 'แตะหน้าจอเพื่อเริ่มเล่น' : playing ? 'กำลังเล่น' : 'กำลังโหลด…');
    const tg = $i('music-toggle'), sh = $i('music-shuf'), rp = $i('music-rep'), r = $i('music-vol');
    if (tg) { tg.querySelector('.i-pause').style.display = on ? '' : 'none'; tg.querySelector('.i-play').style.display = on ? 'none' : ''; tg.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    if (sh) sh.setAttribute('aria-pressed', shuf ? 'true' : 'false');
    if (rp) rp.setAttribute('aria-pressed', rep ? 'true' : 'false');
    if (r) r.value = Math.round(vol * 100);
  }
  function ready(el) { const s = TRACKS[el._t].src; if (el.getAttribute('src') !== s) el.src = s; el.loop = rep; }
  function play() {
    if (!on || !started || document.hidden) return;
    const el = A(); ready(el); el.volume = gain(el._t);
    const p = el.play(); if (p && p.catch) p.catch(() => {});
  }
  function endFade() { if (!fade) return; fade.from.pause(); fade.to.volume = gain(fade.to._t); fade = null; }   // never leave two songs stacked
  function nextIdx() {
    const n = TRACKS.length;
    if (!shuf) return (cur + 1) % n;
    if (!bag.length) {   // shuffle bag: every other song plays once before any repeats
      bag = TRACKS.map((_, i) => i).filter((i) => i !== cur);
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    }
    return bag.pop();
  }
  function go(i, fadeIt) {
    endFade();
    const from = A(), to = els[1 - act], live = on && started && !document.hidden;
    cur = i; save(); to._t = i; act = 1 - act;
    const x = fadeIt && live && !from.paused;
    to.volume = x ? 0 : gain(i);
    if (x) fade = { from, to, t0: performance.now() }; else from.pause();
    if (live) { ready(to); to.currentTime = 0; const p = to.play(); if (p && p.catch) p.catch(() => {}); }
    ui();
  }
  function next() { hist.push(cur); if (hist.length > 30) hist.shift(); go(nextIdx(), true); }
  function prev() {
    const el = A();
    if (el.currentTime > 3) { el.currentTime = 0; return; }   // like most players: a few seconds in, "previous" restarts the song
    go(hist.length ? hist.pop() : (cur - 1 + TRACKS.length) % TRACKS.length, true);
  }
  function tick() {
    if (fade) {
      const k = Math.min(1, (performance.now() - fade.t0) / (XF * 1000));
      fade.from.volume = gain(fade.from._t) * (1 - k); fade.to.volume = gain(fade.to._t) * k;
      if (k >= 1) endFade();
      return;
    }
    const el = A();
    if (!started || !on || el.paused || !isFinite(el.duration)) return;
    const left = el.duration - el.currentTime;
    if (rep) { if (left < .12) el.currentTime = 0; return; }   // repeat one: trim the tiny mp3 gap, as the old loop did
    if (left <= XF && el.duration > XF * 2) next();            // near the end: crossfade into the next song
  }
  function start() { if (started) return; started = true; play(); ui(); }
  function toggle(v) {
    on = v == null ? !on : !!v; save();
    if (on) { started = true; play(); } else { endFade(); els.forEach((e) => e.pause()); }
    ui();
  }
  function press() { if (!started && on) start(); else toggle(); }   // the first tap on play/pause starts the music instead of cancelling it
  function setVol(v) { vol = Math.max(0, Math.min(1, v)); if (!fade) A().volume = gain(A()._t); save(); }
  function setShuf(v) { shuf = v == null ? !shuf : !!v; bag = []; save(); ui(); }
  function setRep(v) { rep = v == null ? !rep : !!v; els.forEach((e) => { e.loop = rep; }); save(); ui(); }
  els.forEach((e) => {
    e.addEventListener('ended', () => { if (e === A() && !fade && !rep) next(); });
    e.addEventListener('playing', () => { bad = 0; ui(); });
    e.addEventListener('pause', ui);
    e.addEventListener('error', () => {   // a missing/broken file: skip to the next song, stop if every song fails
      if (e !== A() || !e.getAttribute('src') || ++bad >= TRACKS.length) return;
      go(nextIdx(), false);
    });
  });
  setInterval(tick, 50);
  window.addEventListener('DOMContentLoaded', () => {
    ui();
    const on_ = (id, ev, fn) => { const n = $i(id); if (n) n.addEventListener(ev, fn); };
    on_('music-toggle', 'click', press); on_('music-next', 'click', next); on_('music-prev', 'click', prev);
    on_('music-shuf', 'click', () => setShuf()); on_('music-rep', 'click', () => setRep());
    const r = $i('music-vol'); if (r) r.addEventListener('input', () => setVol(r.value / 100));
  });
  const tapStart = (e) => {   // browsers only allow audio after a tap/key; the play/pause button and M handle that themselves
    if ((e.target && e.target.id === 'music-toggle') || (e.type === 'keydown' && (e.key === 'm' || e.key === 'M'))) return;
    start();
  };
  ['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, tapStart));
  window.addEventListener('keydown', (e) => { if (e.key === 'm' || e.key === 'M') press(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { endFade(); els.forEach((e) => e.pause()); } else if (on && started) play(); });
  return { toggle, setVol, next, prev, setShuf, setRep, a: () => A(), state: () => ({ cur, on, shuf, rep, started, fading: !!fade, tracks: TRACKS.length, playing: els.filter((e) => !e.paused).length }) };
})();

/* ---------- Gamepad API ---------- */
const GP = { s: 0, g: 0, b: 0, prev: {} };
function updGpStatus(pad) {
  const el = $('#gp-status');
  if (!el) return;
  el.textContent = pad
    ? 'จอยเกม (Gamepad): เชื่อมต่อแล้ว — ' + (pad.id || 'Controller').slice(0, 42) + ' · ก้านซ้าย/D-pad เลี้ยว, RT/A เร่ง, LT/B เบรก, Y/RB เปลี่ยนกล้อง, Start หยุด'
    : 'จอยเกม (Gamepad): ยังไม่ได้เชื่อมต่อ · เสียบจอยหรือเชื่อม Bluetooth แล้วกดปุ่มใดก็ได้';
}
function pollGamepad() {
  GP.s = 0; GP.g = 0; GP.b = 0;
  if (!navigator.getGamepads) return;
  const pads = navigator.getGamepads(), pad = pads && Array.from(pads).find((p) => p && p.connected);
  if (!pad) return;
  const ax = pad.axes[0] || 0;
  let s = Math.abs(ax) > .15 ? Math.max(-1, Math.min(1, (Math.abs(ax) - .15) / .85 * Math.sign(ax))) : 0;
  if (pad.buttons[14] && pad.buttons[14].pressed) s = -1;
  if (pad.buttons[15] && pad.buttons[15].pressed) s = 1;
  const gVal = Math.max(pad.buttons[7] ? pad.buttons[7].value : 0, (pad.buttons[0] && pad.buttons[0].pressed) ? 1 : 0);
  const bVal = Math.max(pad.buttons[6] ? pad.buttons[6].value : 0, (pad.buttons[1] && pad.buttons[1].pressed) ? 1 : 0, (pad.buttons[2] && pad.buttons[2].pressed) ? 1 : 0);
  GP.s = s; GP.g = gVal; GP.b = bVal;
  const edge = (idx) => { const on = !!(pad.buttons[idx] && pad.buttons[idx].pressed), was = !!GP.prev[idx]; GP.prev[idx] = on; return on && !was; };
  if (edge(3) || edge(5)) { if (!inMenu()) setCam(camMode + 1); }
  if (edge(9)) { if (paused) resumeGame(); else if (screen === 'race' || screen === 'countdown') pauseGame(); }
  if (edge(8)) { if (screen === 'race' || screen === 'finish') startRace(); }
}
window.addEventListener('gamepadconnected', (e) => updGpStatus(e.gamepad));
window.addEventListener('gamepaddisconnected', () => updGpStatus(null));

let bHold = 0;   // how long the brake has been held: it bites gently at first, then harder, and at a standstill it becomes reverse
function inp() {
  const sKey = (kb.r || tc.r ? 1 : 0) - (kb.l || tc.l ? 1 : 0);
  const gKey = kb.g || tc.g ? 1 : 0;
  return {
    s: Math.abs(sKey) > Math.abs(GP.s) ? sKey : GP.s,
    g: Math.max(gKey, GP.g),
    b: Math.max(bHold ? .1 + .9 * Math.min(1, bHold / 2.5) : 0, GP.b)
  };
}
function putBack(q) {
  const i = nearest(q.x, q.y, q.last), p = tr.p[i];
  q.x = p.x; q.y = p.y; q.h = Math.atan2(p.ty, p.tx);
  q.vx = p.tx * 70; q.vy = p.ty * 70; q.speed = 70;
  q.steer = 0; q.thr = 0; q.brk = 0; q.vz = 0; q.air = false; q.ramp = null; q.last = i;
  q.z = groundAt(q.x, q.y); q.sc = tr.surf[i]; q.dust.length = 0;
  if (q === R) { cam.x = q.x; cam.y = q.y; cam.yaw = q.h; }
}
function stuckLogic(dt) {
  if (backFlash > 0) backFlash -= dt;
  if (screen === 'race' || screen === 'finish') for (const q of field) {   // bots get the same rescue, silently
    if (q === R || q.fin) continue;
    if (q.sc === 4 && !q.air && q.speed * .45 < STUCK_KMH) { q.wt = (q.wt || 0) + dt; if (q.wt >= STUCK_SEC) { putBack(q); q.wt = 0; q.ai.stuck = 0; q.ai.rev = 0; } }
    else q.wt = 0;
  }
  if (screen !== 'race' || R.fin) { stuckT = 0; stuckN = 0; return; }
  if (R.sc === 4 && !R.air && R.speed * .45 < STUCK_KMH) {
    stuckT += dt;
    const n = Math.min(STUCK_SEC, Math.floor(stuckT) + 1);
    if (n !== stuckN) { stuckN = n; SFX.play('beep'); }
    if (stuckT >= STUCK_SEC) { putBack(R); stuckT = 0; stuckN = 0; backFlash = 1.4; SFX.play('go'); }
  } else { stuckT = 0; stuckN = 0; }
}
function step(dt) {
  if (inMenu()) return;
  if (screen === 'countdown') { cd -= dt; const n = Math.ceil(cd); if (cd > 0 && n !== SFX.cdN) { SFX.cdN = n; SFX.play('beep'); } if (cd <= 0 && nav('Go')) { setScreen('race'); clk = 0; flash = .9; showBan('LAP 1/' + tr.laps, tr.laps === 1); SFX.cdN = 99; SFX.play('go'); } }
  if (flash > 0) flash -= dt;
  const live = screen === 'race' || (screen === 'finish' && field.some((q) => !q.fin)), Z = { s: 0, g: 0, b: 0 };
  bHold = kb.b || tc.b ? bHold + dt : 0;
  for (const q of field) physics(q, dt, live ? (q.ai ? drive(q, dt) : (screen === 'finish' ? Z : inp())) : Z);
  bump();
  coneStep(dt);
  stuckLogic(dt);
  SFX.update(R, dt, screen === 'race' || screen === 'countdown', field);
  if (live) { clk += dt; for (const q of field) lapLogic(q); }
  if (screen === 'race' || screen === 'finish') for (const q of field) skidStep(q);
  leaderStep(dt);
  if (screen === 'finish') { const nf = field.filter((q) => q.fin).length; rkT -= dt; if (nf !== lastNf || (live && rkT <= 0)) { lastNf = nf; rkT = .3; renderRank(); } }
  const k = 1 - Math.exp(-5 * dt);
  cam.x += (R.x + R.vx * .28 - cam.x) * k; cam.y += (R.y + R.vy * .28 - cam.y) * k;
  cam.yaw += wrapA(R.h - cam.yaw) * (1 - Math.exp(-[3, 7, 30][camMode] * dt));
}
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(.033, (now - lastT) / 1000); lastT = now; fdt = dt;
  pollGamepad();
  if (!portrait && !paused) step(dt);
  if (inMenu()) cam.yaw += dt * .15;
  if (screen === 'garage' && gRd) { if (!gDrag) gGrp.rotation.y += dt * .35; gRd.render(gScene, gCam); }
  if (screen === 'menu' && prevRd) { prevGrp.rotation.y += dt * .8; prevRd.render(prevScene, prevCam); }
  render();
  requestAnimationFrame(frame);
}

/* ---------- layout ---------- */
function resize() {
  const G = GFX[gfxPick];
  dpr = Math.min(window.devicePixelRatio || 1, G.pr); cw = window.innerWidth; ch = window.innerHeight;
  cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
  const rs = getComputedStyle(document.documentElement), bs = getComputedStyle(document.body);
  ins = { t: parseFloat(rs.paddingTop) || 0, b: parseFloat(rs.paddingBottom) || 0, l: parseFloat(bs.paddingLeft) || 16, r: parseFloat(bs.paddingRight) || 16 };
  portrait = ch > cw; updRot();
  if (rd) { rd.setPixelRatio(dpr); rd.setSize(cw, ch, false); cam3.aspect = cw / ch; cam3.updateProjectionMatrix(); dustM.uniforms.sc.value = ch * dpr / 2 / Math.tan(.5 * 55 * Math.PI / 180); }
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 120));

/* ---------- input ---------- */
const KEYS = { ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'g', w: 'g', W: 'g', ArrowDown: 'b', s: 'b', S: 'b', ' ': 'b' };
window.addEventListener('keydown', (e) => {
  if (paused) { if (e.key === 'Escape') { if ($('#settings').hidden) resumeGame(); else backFromSettings(); } return; }
  const k = KEYS[e.key];
  if ((e.key === 'p' || e.key === 'P') && (screen === 'race' || screen === 'countdown')) { pauseGame(); return; }
  if (screen === 'menu' && e.key === 'Enter' && document.activeElement && document.activeElement.tagName !== 'BUTTON') { startRace(); return; }
  if (k) { kb[k] = 1; if (!inMenu()) e.preventDefault(); }
  if (e.key === 'Escape') { if (screen === 'menu' || screen === 'garage' || screen === 'settings') { if (nav('Back')) setScreen(navTo('home')); } else if (screen === 'race' || screen === 'countdown') pauseGame(); else if (screen !== 'home') toMenu(); }
  if ((e.key === 'c' || e.key === 'C') && !inMenu()) setCam(camMode + 1);
  if ((e.key === 'r' || e.key === 'R') && (screen === 'race' || screen === 'finish')) startRace();
});
window.addEventListener('keyup', (e) => { const k = KEYS[e.key]; if (k) kb[k] = 0; });
window.addEventListener('blur', () => { for (const k in kb) kb[k] = 0; for (const k in tc) tc[k] = 0; });
touchEl.querySelectorAll('.tb').forEach((b) => {
  const k = b.dataset.k;
  const on = (e) => { e.preventDefault(); tc[k] = 1; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (x) {} };
  const off = () => { tc[k] = 0; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => b.addEventListener(n, off));
  b.addEventListener('contextmenu', (e) => e.preventDefault());
});

/* ---------- menu ---------- */
function drawMap() {
  const c = $('#map'), x = c.getContext('2d'), w = c.width, h = c.height, bb = tr.bb;
  c.classList.remove('swap'); void c.offsetWidth; c.classList.add('swap');
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h);
  const bg = x.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * .62); bg.addColorStop(0, '#2b221b'); bg.addColorStop(1, '#14100d'); x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(255,255,255,.045)'; x.lineWidth = 1; for (let g0 = 0; g0 < w; g0 += 40) { x.beginPath(); x.moveTo(g0, 0); x.lineTo(g0, h); x.stroke(); } for (let g0 = 0; g0 < h; g0 += 40) { x.beginPath(); x.moveTo(0, g0); x.lineTo(w, g0); x.stroke(); }
  const s = Math.min((w - 90) / (bb.x1 - bb.x0), (h - 90) / (bb.y1 - bb.y0));
  x.translate(w / 2, h / 2); x.scale(s, s); x.translate(-(bb.x0 + bb.x1) / 2, -(bb.y0 + bb.y1) / 2);
  x.lineJoin = 'round'; x.lineCap = 'round';
  x.lineWidth = 22 / s; x.strokeStyle = '#0a0806'; x.stroke(tr.pathAll);
  x.lineWidth = 12 / s; x.strokeStyle = tr.def.base === 1 ? '#c98a52' : tr.def.snow ? '#dbe6f2' : '#b4aca3'; x.stroke(tr.pathAll);   // สีพื้นผิวหลักของสนาม
  x.strokeStyle = '#b4aca3'; for (const d of tr.asphP) x.stroke(d);
  x.strokeStyle = '#c98a52'; for (const d of tr.dirtP) x.stroke(d);
  x.strokeStyle = '#7fd3ea'; for (const d of tr.iceP) x.stroke(d);
  x.fillStyle = '#ffb347'; for (const r of tr.ramps) { x.beginPath(); x.arc(r.x, r.y, 9 / s, 0, 7); x.fill(); }
  /* corner numbers, in order from the start */
  const byC = {}; for (let i = 0; i < tr.n; i++) { const k = tr.cid[i]; if (k >= 0) (byC[k] = byC[k] || []).push(i); }
  const cs = Object.values(byC).map((l) => { let k = 0; for (let i = 1; i < l.length; i++) if (l[i] - l[i - 1] > 1) k = i; const r = l.slice(k).concat(l.slice(0, k)); return r[r.length >> 1]; }).sort((p, q) => p - q);
  x.font = '800 ' + 12 / s + 'px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  cs.forEach((i, k) => { const p = tr.p[i], l = (tr.ks[i] > 0 ? -1 : 1) * (tr.wd[i] / 2 + 34), bx = p.x - p.ty * l, by = p.y + p.tx * l;
    x.fillStyle = '#c9ced6'; x.beginPath(); x.arc(bx, by, 11 / s, 0, 7); x.fill(); x.fillStyle = '#1a120c'; x.fillText(String(k + 1), bx, by + .5 / s); });
  { const p = tr.p[0], ux = p.tx, uy = p.ty, wv = tr.wd[0] / 2 + 10;   /* start / finish line */
    x.lineWidth = 6 / s; x.lineCap = 'butt'; x.setLineDash([6 / s, 6 / s]); x.strokeStyle = '#fff'; x.beginPath(); x.moveTo(p.x + uy * wv, p.y - ux * wv); x.lineTo(p.x - uy * wv, p.y + ux * wv); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#fff'; x.font = '800 ' + 11 / s + 'px sans-serif'; x.fillText('START', p.x - uy * (wv + 38), p.y + ux * (wv + 38)); }
  const pc = (code) => Math.round(100 * tr.surf.filter((v) => v === code).length / tr.n), m = (v) => Math.round(v * .125);
  const sf = [['ยางมะตอย', 0], ['ลูกรัง', 1], ['หิมะ', 2], ['น้ำแข็ง', 3]].filter((q) => pc(q[1]) > 0).map((q) => q[0] + ' ' + pc(q[1]) + '%').join(' · ');
  const wx = tr.def.rain ? 'ฝนตก · ถนนเปียก ลื่นกว่าปกติ เบรกและเข้าโค้งต้องระวัง' : tr.def.theme === 'ice' ? 'ธารน้ำแข็ง · แผ่นน้ำแข็งยาวเป็นช่วงๆ ลื่นสุดๆ' : tr.def.theme === 'xmas' ? 'คริสต์มาส · หิมะตก มีไฟประดับริมทาง' : tr.def.snow ? 'หิมะตก · ถนนลื่นมาก' : tr.def.theme === 'rally' ? 'แจ่มใส · ฝุ่นตลบ ถนนลูกรังแทบทั้งสาย' : 'แจ่มใส · ถนนแห้ง';
  $('#mapinfo').textContent = tr.name + ' · ' + themeTxt() + ' · ' + tr.laps + ' รอบ · ' + m(tr.total) + ' ม./รอบ\nถนนกว้าง ' + m(Math.min(...tr.wd)) + '–' + m(Math.max(...tr.wd)) + ' ม.\n' +
    sf + (tr.ramps.length ? ' · ทางลาด ' + tr.ramps.length : '') + '\nสภาพอากาศ: ' + wx;
  updSum();
}
function themeTxt() { const d = tr.def; return d.rain ? (d.theme === 'rally' ? 'ลูกรังฝนตก' : 'ฝนตก') : d.theme === 'rally' ? 'แรลลี่ลูกรัง' : d.theme === 'ice' ? 'ธารน้ำแข็ง' : d.theme === 'xmas' ? 'คริสต์มาส' : d.snow ? 'หิมะ' : themePick === 'gp' ? 'สนามจริง' : 'ถนนแห้ง'; }
function updSum() {
  const el = $('#sum'); if (!el || !tr || !car) return;
  const km = (Math.round(tr.total * .125) * tr.laps / 1000).toFixed(1);
  const modeStr = raceMode === 'ranked' ? ('แรงค์ ' + rankOf(classPts(car.t)).label + ' (' + (CLS_NAME[car.t] || car.t.toUpperCase()) + ')') : DIFFS[diffPick].n;
  el.innerHTML = '<b>' + car.n + '</b><span>' + tr.name + ' · ' + themeTxt() + '</span><span>' + modeStr + ' · ' + tr.laps + ' รอบ · ' + km + ' กม.</span>';
}
function updRankUI() {
  const isRk = raceMode === 'ranked', rb = $('#rank-box'), hd = $('#h-diff'), df = $('#diffs');
  if (hd) hd.hidden = isRk;
  if (df) df.hidden = isRk;
  ['#h-tod', '#m-tod', '#h-laps', '#lapsel', '#same'].forEach((q) => { const e = $(q); if (e) e.hidden = isRk; });   // แรงค์: รอบ/เวลา/สนามเดิม เลือกเองไม่ได้
  document.querySelectorAll('#themes .opt').forEach((b) => { b.hidden = isRk && !RK_THEMES.includes(b.dataset.t); });
  document.querySelectorAll('#todopts button').forEach((b) => { b.disabled = isRk; });
  if (rb) {
    rb.hidden = !isRk;
    if (isRk && car) {
      const r = rankOf(classPts(car.t)), cn = CLS_NAME[car.t] || car.t.toUpperCase();
      rb.innerHTML =
        '<div class="rank-top">' +
          '<span class="rank-badge" style="--rc:' + r.col + '">' + r.label + ' · ' + r.th + '</span>' +
          '<span class="rank-pts">' + r.pts + (r.isMax ? '' : ' / ' + r.nextAt) + ' pts</span>' +
        '</div>' +
        '<div class="rank-bar"><i style="--rc:' + r.col + ';--p:' + r.pct.toFixed(1) + '%"></i></div>' +
        '<div class="rank-sub">คลาส ' + cn + ' ทั้งสนาม · ' + (r.isMax ? 'MAX RANK · AI ระดับตำนาน!' : 'อีก ' + r.toNext + ' คะแนนเลื่อนเป็น ' + r.nextLabel) + '</div>' +
        '<div class="rank-sub rank-roll"><b>สุ่มให้แมตช์นี้:</b> ' + tr.name + ' · ' + tr.laps + ' รอบ · ' + ((TODS.find((q) => q[0] === todPick) || [])[1] || '') + '<br>สนาม รอบ และช่วงเวลาสุ่มทุกแมตช์ เปลี่ยนเองไม่ได้</div>';
    }
  }
  $('#modesel') && $('#modesel').querySelectorAll('.opt').forEach((o) => o.setAttribute('aria-pressed', String(o.dataset.mode === raceMode)));
  updSum();
}
/* ---------- โหมดแรงค์: สนาม/รอบ/ช่วงเวลา สุ่มให้ทุกแมตช์ เปลี่ยนเองไม่ได้ ---------- */
const RK_THEMES = ['random', 'gp'];   // แรงค์มีแค่ปุ่ม "สุ่ม" กับ "สนามจริง" (สนามจริงสุ่มสนามให้)
let quickPrefs = null;                // ค่าที่ผู้เล่นตั้งไว้ในโหมดทั่วไป เก็บไว้คืนตอนออกจากแรงค์ (ค่าสุ่มไม่เขียนลง localStorage)
const rkRnd = (n) => Math.floor(Math.random() * n);
/* ค่าที่สุ่มได้ค้างไว้ (เก็บใน localStorage กันรีโหลดเพื่อสุ่มใหม่) จนกว่าจะเริ่มแข่ง; กลับมาเมนูหลังเล่นแล้วค่อยสุ่มใหม่ */
let rkRoll = null;
const rkLoad = () => { try { const o = JSON.parse(localStorage.getItem('apex:rkroll')); if (o && !o.played && o.circ >= 0 && o.circ < CIRCUITS.length && o.laps >= 1 && o.laps <= 5 && TODS.some((q) => q[0] === o.tod) && Number.isFinite(o.seed)) return o; } catch (e) {} return null; };
const rkSave = () => { try { localStorage.setItem('apex:rkroll', JSON.stringify(rkRoll)); } catch (e) {} };
function rkDraw(fresh) {   // fresh = เล่นไปแล้ว ทิ้งค่าเดิมแล้วสุ่มใหม่; ไม่งั้นใช้ค่าที่ค้างไว้ แล้วสร้างแผนที่ (ยังไม่สร้างรถ)
  if (fresh || (rkRoll && rkRoll.played)) rkRoll = null; else if (!rkRoll) rkRoll = rkLoad();
  if (!rkRoll) { rkRoll = { circ: rkRnd(CIRCUITS.length), seed: rkRnd(1e9), laps: 1 + rkRnd(5), tod: TODS[rkRnd(TODS.length)][0], played: false }; rkSave(); }
  if (!RK_THEMES.includes(themePick)) themePick = 'random';
  circPick = rkRoll.circ; lapsPick = rkRoll.laps; todPick = rkRoll.tod;
  tr = themePick === 'gp' ? newTrack() : newTrack(rkRoll.seed);
}
function syncPrefUI() {
  const on = (sel, f) => document.querySelectorAll(sel).forEach((b) => b.setAttribute('aria-pressed', String(f(b))));
  on('#themes .opt', (b) => b.dataset.t === themePick); on('#m-tod .opt', (b) => b.dataset.tod === todPick);
  on('#todopts button', (b) => b.dataset.tod === todPick); on('#lapsel .opt', (b) => b.textContent === lapsPick + ' รอบ');
}
function rollRanked(fresh) { rkDraw(fresh); setup(); drawMap(); syncCircs(); syncPrefUI(); updRankUI(); }
function setMode(m) {
  raceMode = m; try { localStorage.setItem('apex:mode', m); } catch (e) {}
  if (m === 'ranked') { if (!quickPrefs) quickPrefs = { laps: lapsPick, tod: todPick, theme: themePick, circ: circPick }; rollRanked(); return; }
  if (quickPrefs) { lapsPick = quickPrefs.laps; todPick = quickPrefs.tod; themePick = quickPrefs.theme; circPick = quickPrefs.circ; quickPrefs = null; }
  tr = newTrack(); setup(); drawMap(); syncCircs(); syncPrefUI(); updRankUI();
}
function setTod(t) {
  if (!TODS.some((q) => q[0] === t) || raceMode === 'ranked') return;
  todPick = t; try { localStorage.setItem('apex:tod', t); } catch (e) {}
  $('#todopts') && $('#todopts').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tod === t)));
  $('#m-tod') && $('#m-tod').querySelectorAll('.opt').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tod === t)));
  applyTodLighting();
}
function setGfx(lv) {
  if (!GFX[lv]) return;
  gfxPick = lv; try { localStorage.setItem('apex:gfx', lv); } catch (e) {}
  $('#gfxopts') && $('#gfxopts').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.gfx === lv)));
  applyGfx();
}
function syncCircs() {
  const gp = themePick === 'gp', rk = raceMode === 'ranked'; $('#circs').hidden = !gp || rk; $('#reroll').hidden = gp || rk; $('#h-circ').hidden = !gp || rk;
  $('#circs').querySelectorAll('.opt').forEach((o) => o.setAttribute('aria-pressed', String(+o.dataset.c === circPick)));
}
function rerollTrack() { if (raceMode === 'ranked') return rollRanked(); tr = newTrack(); setup(); drawMap(); syncCircs(); }
function setTheme(id) {
  if (raceMode === 'ranked' && !RK_THEMES.includes(id)) return;
  themePick = id; if (raceMode !== 'ranked') try { localStorage.setItem('apex:theme', id); } catch (e) {}
  $('#themes').querySelectorAll('.opt').forEach((o) => o.setAttribute('aria-pressed', String(o.dataset.t === id)));
  rerollTrack();
}
const nTop = (c) => (c.top - 400) / 280, nAcc = (c) => (c.acc - 250) / 230, nGrip = (c) => (c.grip - .6) / .4, nTurn = (c) => (c.turn - 1.9) / .9;
function clamp01(v) { return Math.max(0, Math.min(1, v)); }
let gBack = 'home';
const pcHtml = (cr) => '<p class="pro">+ ' + cr.pro + '</p><p class="con">− ' + cr.con + '</p>';
function carInfo() {
  $('#m-name').textContent = car.n; $('#m-cls').textContent = car.t === 'wec' ? 'WEC HYPERCAR' : (car.t || '').toUpperCase(); $('#m-pc').innerHTML = pcHtml(car);
  { const pv = $('#prev'); pv.classList.remove('swap'); void pv.offsetWidth; pv.classList.add('swap'); }
  if (prevRd) { while (prevGrp.children.length) prevGrp.remove(prevGrp.children[0]); prevGrp.add(mkCar(car).grp); prevGrp.rotation.y = .6; prevRd.render(prevScene, prevCam); }
  const rows = [['SPEED', nTop(car)], ['ACCEL', nAcc(car)], ['GRIP', nGrip(car)], ['TURN', nTurn(car)], ['GRAVEL', car.off], ['ICE', car.ice]];
  $('#stats').innerHTML = rows.map((r) => '<div class="st"><span>' + r[0] + '</span><i style="--v:0"></i><em>' + Math.round(clamp01(r[1]) * 100) + '</em></div>').join('');
  requestAnimationFrame(() => requestAnimationFrame(() => $('#stats').querySelectorAll('i').forEach((el, i) => el.style.setProperty('--v', clamp01(rows[i][1]).toFixed(2)))));
  updRankUI();
}
function pickCar(i) {
  sel.car = i;
  setup(); carInfo(); saveSel();
  if (window.CL_MP_SYNC) window.CL_MP_SYNC();
}
const thumbs = [];
function thumb(i) {   // a small picture of each 3D model, rendered once with the menu preview renderer
  if (!prevRd) return '';
  if (thumbs[i] === undefined) {
    while (prevGrp.children.length) prevGrp.remove(prevGrp.children[0]);
    prevGrp.add(mkCar(CARS[i]).grp); prevGrp.rotation.y = .6; prevRd.render(prevScene, prevCam);
    thumbs[i] = prevRd.domElement.toDataURL('image/png');
  }
  return thumbs[i];
}
let gRd = null, gScene, gCam, gGrp, gIdx = 0, gDrag = null, gBuilt = false, gCls = 'all';
const CLS_NAME = { all: 'ทั้งหมด', open: 'OPEN', sport: 'SPORT', suv: 'SUV', truck: 'TRUCK', van: 'VAN', wec: 'WEC HYPERCAR' };
function setGarageClass(k) {
  gCls = k;
  $('#gcls').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
  $('#gstrip').querySelectorAll('.gt').forEach((b, j) => { b.hidden = k !== 'all' && CARS[j].t !== k; });
  if (k !== 'all' && CARS[gIdx].t !== k) { const j = CARS.findIndex((c) => c.t === k); if (j >= 0) showGarageCar(j); }
}
function initGarage() {
  try {
    gRd = new THREE.WebGLRenderer({ canvas: $('#gv'), antialias: true, alpha: true });
    gScene = new THREE.Scene(); lights(gScene);
    gCam = new THREE.PerspectiveCamera(28, 2, 1, 800);
    gGrp = new THREE.Group(); gScene.add(gGrp);
  } catch (e) { gRd = null; return; }
  const cvs = $('#gv');
  cvs.addEventListener('pointerdown', (e) => { gDrag = { x: e.clientX }; try { cvs.setPointerCapture(e.pointerId); } catch (x) {} cvs.style.cursor = 'grabbing'; });
  cvs.addEventListener('pointermove', (e) => { if (gDrag) { gGrp.rotation.y += (e.clientX - gDrag.x) * .012; gDrag.x = e.clientX; } });
  const end = () => { gDrag = null; cvs.style.cursor = 'grab'; };
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => cvs.addEventListener(n, end));
}
function garageSize() {
  if (!gRd) return;
  const c = $('#gv'), w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
  gRd.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); gRd.setSize(w, h, false);
  gCam.aspect = w / h; gCam.updateProjectionMatrix();
  const dist = Math.max(92, 118 / gCam.aspect); gCam.position.set(0, dist * .2, dist); gCam.lookAt(0, 5, 0);
}
function showGarageCar(i) {
  gIdx = (i + CARS.length) % CARS.length;
  const cr = CARS[gIdx], on = gIdx === sel.car;
  $('#g-no').textContent = gIdx + 1; $('#g-name').textContent = cr.n; $('#g-type').textContent = cr.t === 'wec' ? 'WEC HYPERCAR' : cr.t;
  const grk = $('#g-rank');
  if (grk) { const r = rankOf(classPts(cr.t)); grk.hidden = false; grk.style.setProperty('--rc', r.col); grk.textContent = r.label + ' · ' + r.pts + ' pts'; }
  const rows = [['ความเร็วสูงสุด', nTop], ['การเร่ง', nAcc], ['การเกาะถนน', nGrip], ['การเลี้ยว', nTurn], ['ลูกรัง', (c) => c.off], ['หิมะ/น้ำแข็ง', (c) => c.ice]];
  $('#g-stats').innerHTML = rows.map((r) => '<div><span>' + r[0] + '</span><b>' + Math.round(100 * clamp01(.08 + .92 * clamp01(r[1](cr)))) + '</b></div>').join('');
  $('#g-pc').innerHTML = pcHtml(cr);
  const pk = $('#g-pick'); pk.disabled = on; pk.textContent = on ? 'เลือกอยู่' : 'เลือกรถคันนี้';
  $('#gstrip').querySelectorAll('.gt').forEach((b, j) => b.setAttribute('aria-pressed', String(j === gIdx)));
  const st = $('#gstrip'), el = st.children[gIdx];
  if (el) st.scrollLeft = el.offsetLeft - (st.clientWidth - el.offsetWidth) / 2;
  if (gRd) { while (gGrp.children.length) gGrp.remove(gGrp.children[0]); gGrp.add(mkCar(cr).grp); gGrp.rotation.y = -2.1; }
}
function buildGarage() {
  const st = $('#gstrip');
  if (!gBuilt) {
    gBuilt = true;
    CARS.forEach((cr, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'gt'; b.setAttribute('aria-pressed', 'false');
      const img = thumb(i), im = document.createElement('img'); im.alt = ''; if (img) im.src = img; else im.hidden = true;
      const t = document.createElement('span'); t.textContent = cr.n;
      b.append(im, t); b.addEventListener('click', () => showGarageCar(i)); st.appendChild(b);
    });
    $('#g-pick').addEventListener('click', () => { pickCar(gIdx); showGarageCar(gIdx); });
    const cl = $('#gcls');
    ['all'].concat(CARS.map((c) => c.t).filter((t, i, a) => a.indexOf(t) === i)).forEach((k) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = CLS_NAME[k] || k.toUpperCase();
      b.addEventListener('click', () => setGarageClass(k)); cl.appendChild(b);
    });
  }
  garageSize(); setGarageClass('all'); showGarageCar(sel.car);
}
window.addEventListener('keydown', (e) => {
  if (screen !== 'garage') return;
  const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
  let j = gIdx; do { j = (j + d + CARS.length) % CARS.length; } while (gCls !== 'all' && CARS[j].t !== gCls && j !== gIdx);
  showGarageCar(j);
});
window.addEventListener('resize', () => { if (screen === 'garage') garageSize(); });
/* ปรับปุ่มควบคุม: ขนาด / ความโปร่งใส / สลับซ้ายขวา (เก็บในเครื่อง) */
const CTL = { s: 100, o: 100, w: 0 };
try { Object.assign(CTL, JSON.parse(localStorage.getItem('apex:ctl') || '{}')); } catch (e) {}
function applyCtl() {
  touchEl.style.setProperty('--ts', CTL.s / 100); touchEl.style.setProperty('--to', CTL.o / 100); touchEl.classList.toggle('swap', !!CTL.w);
  try { localStorage.setItem('apex:ctl', JSON.stringify(CTL)); } catch (e) {}
}
applyCtl();
function fillSettings() {
  const si = $('#ctl-s'), oi = $('#ctl-o'), wi = $('#ctl-w');
  si.value = CTL.s; oi.value = CTL.o; wi.setAttribute('aria-pressed', String(!!CTL.w));
  if (!si.dataset.on) {
    si.dataset.on = 1;
    si.addEventListener('input', () => { CTL.s = +si.value; applyCtl(); }); oi.addEventListener('input', () => { CTL.o = +oi.value; applyCtl(); });
    wi.addEventListener('click', () => { CTL.w = CTL.w ? 0 : 1; wi.setAttribute('aria-pressed', String(!!CTL.w)); applyCtl(); });
  }
  const img = $('#s-img'), src = thumb(sel.car);
  img.hidden = !src; if (src) img.src = src;
  $('#s-name').textContent = CARS[sel.car].n;
  
/* ---------- Phase 3A: Online Multiplayer Lobby UI ---------- */
function initMultiplayerUI() {
  const net = window.CL_NET;
  const modal = $('#mp-modal');
  if (!net || !modal) return;

  const nickKey = 'apex:mp_nick';
  const urlInput = $('#mp-url');
  const nickInput = $('#mp-nick');
  const errBox = $('#mp-err');
  const statusDot = $('#mp-status-dot');
  const statusText = $('#mp-status-text');
  const navDots = document.querySelectorAll('[data-mp-dot]');
  const navLbl = $('#mp-nav-lbl');
  const btnConn = $('#mp-connect');
  const btnDisc = $('#mp-disconnect');
  const browserEl = $('#mp-browser');
  const lobbyEl = $('#mp-lobby');
  const roomsListEl = $('#mp-rooms-list');
  const playersEl = $('#mp-players');
  const readyBtn = $('#mp-ready-btn');
  const startBtn = $('#mp-start-btn');
  const setModeEl = $('#mp-set-mode');
  const setThemeEl = $('#mp-set-theme');
  const setTodEl = $('#mp-set-tod');
  const setLapsEl = $('#mp-set-laps');
  const lobbyHint = $('#mp-lobby-hint');

  urlInput.value = net.getUrl();
  try { nickInput.value = localStorage.getItem(nickKey) || 'Racer'; } catch (_) { nickInput.value = 'Racer'; }

  function currentProfile() {
    const c = CARS[sel.car] || CARS[0];
    const rk = RK && typeof RK.progress === 'function' ? RK.progress(c.t) : null;
    const nick = (nickInput.value || 'Racer').trim().slice(0, 20) || 'Racer';
    try { localStorage.setItem(nickKey, nick); } catch (_) {}
    return {
      name: nick,
      carIndex: sel.car,
      carName: c.n,
      carClass: c.t,
      rp: rk ? rk.rp : 0,
      rankLabel: rk ? rk.label : 'BRONZE III'
    };
  }

  window.CL_MP_SYNC = () => {
    const snap = net.getSnapshot();
    if (snap.status === 'connected' && snap.roomState) {
      net.updateState(currentProfile());
    }
  };

  function openModal() { modal.hidden = false; render(net.getSnapshot()); }
  function closeModal() { modal.hidden = true; }

  const hmp = $('#hmp'); if (hmp) hmp.addEventListener('click', openModal);
  const mmp = $('#m-mp'); if (mmp) mmp.addEventListener('click', openModal);
  $('#mp-close').addEventListener('click', closeModal);

  btnConn.addEventListener('click', () => net.connect(urlInput.value));
  btnDisc.addEventListener('click', () => net.disconnect());
  $('#mp-refresh').addEventListener('click', () => net.listRooms());
  $('#mp-create').addEventListener('click', () => {
    net.createRoom({
      roomName: $('#mp-room-name').value || 'Car Legends Room',
      isPrivate: $('#mp-private').checked,
      mode: raceMode,
      theme: themePick,
      tod: todPick,
      laps: lapsPick
    }, currentProfile());
  });
  $('#mp-join-btn').addEventListener('click', () => {
    const code = ($('#mp-join-code').value || '').trim().toUpperCase();
    if (code) net.joinRoom(code, currentProfile());
  });
  $('#mp-leave').addEventListener('click', () => net.leaveRoom());
  $('#mp-copy-code').addEventListener('click', () => {
    const code = $('#mp-code-badge').textContent;
    if (navigator.clipboard && code && code !== '------') {
      navigator.clipboard.writeText(code).catch(() => {});
    }
  });

  readyBtn.addEventListener('click', () => {
    const snap = net.getSnapshot();
    const me = snap.roomState && snap.roomState.players.find((p) => p.sessionId === snap.sessionId);
    if (me) net.setReady(!me.ready);
  });

  [setModeEl, setThemeEl, setTodEl, setLapsEl].forEach((el) => {
    el.addEventListener('change', () => {
      net.updateSettings({
        mode: setModeEl.value,
        theme: setThemeEl.value,
        tod: setTodEl.value,
        laps: Number(setLapsEl.value)
      });
    });
  });

  startBtn.addEventListener('click', () => net.startMatch());

  function render(snap) {
    const stMap = {
      offline: ['ยังไม่เชื่อมต่อ', ''],
      connecting: ['กำลังเชื่อมต่อ...', 'is-warn'],
      connected: ['เชื่อมต่อแล้ว', 'is-online'],
      reconnecting: ['กำลังเชื่อมต่อใหม่...', 'is-warn'],
      error: ['เชื่อมต่อผิดพลาด', 'is-err']
    };
    const [lbl, dotCls] = stMap[snap.status] || stMap.offline;
    statusText.textContent = lbl;
    statusDot.className = 'mp-dot ' + dotCls;
    navDots.forEach((d) => { d.className = 'mp-dot ' + dotCls; });
    if (navLbl) navLbl.textContent = snap.roomState ? 'ห้อง ' + snap.roomState.roomCode : 'ออนไลน์';

    btnConn.hidden = snap.status === 'connected' || snap.status === 'connecting';
    btnDisc.hidden = snap.status === 'offline';

    if (snap.lastError) {
      errBox.textContent = snap.lastError;
      errBox.hidden = false;
    } else {
      errBox.hidden = true;
    }

    const room = snap.roomState;
    browserEl.hidden = Boolean(room);
    lobbyEl.hidden = !room;

    if (!room) {
      roomsListEl.innerHTML = '';
      if (snap.status !== 'connected') {
        roomsListEl.innerHTML = '<div class="mp-empty">กดเชื่อมต่อเพื่อดูรายการห้อง</div>';
      } else if (!snap.publicRooms.length) {
        roomsListEl.innerHTML = '<div class="mp-empty">ยังไม่มีห้องสาธารณะ — กดสร้างห้องใหม่ได้เลย</div>';
      } else {
        snap.publicRooms.forEach((r) => {
          const row = document.createElement('div');
          row.className = 'mp-room-item';
          row.innerHTML = '<div><b>' + r.roomName + '</b><small>' + r.roomCode + ' · ' + r.hostName + ' · ' + r.playerCount + '/' + r.maxPlayers + ' คน</small></div>';
          const jb = document.createElement('button');
          jb.type = 'button'; jb.className = 'back main'; jb.textContent = 'เข้าร่วม';
          jb.addEventListener('click', () => net.joinRoom(r.roomCode, currentProfile()));
          row.appendChild(jb);
          roomsListEl.appendChild(row);
        });
      }
      return;
    }

    $('#mp-code-badge').textContent = room.roomCode;
    $('#mp-room-status').textContent = room.status;
    $('#mp-room-count').textContent = room.playerCount + ' / ' + room.maxPlayers;

    const isHost = room.hostId === snap.sessionId;
    const me = room.players.find((p) => p.sessionId === snap.sessionId);

    setModeEl.value = room.settings.mode;
    setThemeEl.value = room.settings.theme;
    setTodEl.value = room.settings.tod;
    setLapsEl.value = String(room.settings.laps);
    [setModeEl, setThemeEl, setTodEl, setLapsEl].forEach((el) => { el.disabled = !isHost || room.status !== 'lobby'; });

    readyBtn.textContent = me && me.ready ? 'ยกเลิกพร้อม' : 'พร้อม (Ready)';
    readyBtn.disabled = room.status !== 'lobby';

    const allReady = room.players.filter((p) => p.connected).every((p) => p.ready);
    startBtn.hidden = !isHost;
    startBtn.disabled = !isHost || !allReady || room.status !== 'lobby';
    lobbyHint.textContent = isHost
      ? (allReady ? 'ทุกคนพร้อมแล้ว กดเริ่มแข่งได้เลย' : 'รอให้ผู้เล่นทุกคนกด Ready ก่อนเริ่มแข่ง')
      : 'รอหัวหน้าห้องเริ่มการแข่งขัน';

    playersEl.innerHTML = '';
    room.players.forEach((p) => {
      const slot = document.createElement('div');
      slot.className = 'mp-slot';
      const info = document.createElement('div');
      const b = document.createElement('b');
      b.textContent = p.name + (p.sessionId === snap.sessionId ? ' (คุณ)' : '');
      const sm = document.createElement('small');
      sm.textContent = p.carName + ' [' + p.carClass.toUpperCase() + '] · ' + p.rankLabel;
      info.appendChild(b); info.appendChild(sm);
      slot.appendChild(info);

      const tags = document.createElement('div');
      tags.style.display = 'flex'; tags.style.gap = '6px'; tags.style.alignItems = 'center';
      if (p.isHost) { const t = document.createElement('span'); t.className = 'mp-tag host'; t.textContent = 'HOST'; tags.appendChild(t); }
      const rt = document.createElement('span');
      rt.className = 'mp-tag ' + (p.connected ? (p.ready ? 'ready' : '') : 'dc');
      rt.textContent = p.connected ? (p.ready ? 'READY' : 'WAIT') : 'RECONNECTING';
      tags.appendChild(rt);
      if (isHost && p.sessionId !== snap.sessionId) {
        const kb = document.createElement('button');
        kb.type = 'button'; kb.className = 'back'; kb.textContent = 'เชิญออก';
        kb.addEventListener('click', () => net.kickPlayer(p.sessionId));
        tags.appendChild(kb);
      }
      slot.appendChild(tags);
      playersEl.appendChild(slot);
    });
  }

  net.on('status', render);
  net.on('room', () => render(net.getSnapshot()));
  net.on('rooms', () => render(net.getSnapshot()));
  net.on('error', () => render(net.getSnapshot()));
  net.on('match_started', (msg) => {
    closeModal();
    if (msg && msg.settings) {
      if (msg.settings.mode && msg.settings.mode !== raceMode) setMode(msg.settings.mode);
      if (msg.settings.theme) setTheme(msg.settings.theme);
      if (msg.settings.tod) setTod(msg.settings.tod);
      if (msg.settings.laps) { lapsPick = tr.laps = msg.settings.laps; }
    }
    if (FSM.get() === 'Home') { if (nav('OpenMenu')) setScreen('menu'); }
    if (FSM.get() === 'Menu') startRace();
  });
}

setCam(camMode);
  $('#todopts') && $('#todopts').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tod === todPick)));
  $('#gfxopts') && $('#gfxopts').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.gfx === gfxPick)));
  if (navigator.getGamepads) { const p = Array.from(navigator.getGamepads()).find((x) => x && x.connected); updGpStatus(p || null); }
  carInfo();
}
function updateFullscreenButton() {
  const b = $('#fullscreen-toggle');
  if (!b) return;
  const active = !!document.fullscreenElement;
  b.textContent = active ? 'ออกจากโหมดเต็มจอ' : 'เปิดโหมดเต็มจอ';
  b.setAttribute('aria-pressed', String(active));
}
async function toggleFullscreen() {
  const note = $('#fullscreen-note');
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else if (document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    } else {
      if (note) note.textContent = 'เบราว์เซอร์หรือ Android WebView นี้ไม่รองรับ Fullscreen API';
      return;
    }
    if (note) note.textContent = document.fullscreenElement
      ? 'เปิดโหมดเต็มจอแล้ว แตะปุ่มอีกครั้งเพื่อออก'
      : 'ออกจากโหมดเต็มจอแล้ว';
  } catch (err) {
    if (note) note.textContent = 'ไม่สามารถเปิดเต็มจอได้ใน WebView นี้ ต้องอนุญาต Fullscreen API จากแอปที่ครอบ WebView';
  }
  updateFullscreenButton();
}
document.addEventListener('fullscreenchange', updateFullscreenButton);

function backFromSettings() { nav('Back'); $('#settings').hidden = true; pauseEl.hidden = false; try { $('#p-set').focus({ preventScroll: true }); } catch (e) {} }
function buildMenu() {
  pausB.addEventListener('click', pauseGame);
  $('#p-resume').addEventListener('click', resumeGame);
  $('#p-set').addEventListener('click', () => { if (!nav('OpenPauseSettings')) return; pauseEl.hidden = true; $('#settings').hidden = false; fillSettings(); try { $('#sback').focus({ preventScroll: true }); } catch (e) {} });
  $('#p-quit').addEventListener('click', () => { if (!['Paused', 'PausedSettings'].includes(FSM.get() || 'Paused')) return; paused = false; pauseEl.hidden = true; $('#settings').hidden = true; SFX.vis && SFX.vis(false); toMenu(); });
  const tl = $('#themes');
  THEMES.forEach((q) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'opt'; b.dataset.t = q[0]; b.innerHTML = '<i>' + ({ random: '🎲', road: '🛣️', rain: '🌧️', snow: '❄️', xmas: '🎄', rally: '🪨', ice: '🧊', gp: '🏁' })[q[0]] + '</i>' + q[1]; b.setAttribute('aria-pressed', String(q[0] === themePick)); b.addEventListener('click', () => setTheme(q[0])); tl.appendChild(b); });
  const cl = $('#circs');
  CIRCUITS.forEach((q, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'opt'; b.dataset.c = i; b.innerHTML = '<b>' + q.n + '</b><small>' + q.c + ' · ' + q.km + ' กม. (ย่อ)</small>'; b.addEventListener('click', () => { circPick = i; try { localStorage.setItem('apex:circ', i); } catch (e) {} rerollTrack(); }); cl.appendChild(b); });
  syncCircs();
  $('#reroll').addEventListener('click', rerollTrack);
  $('#m-prev').addEventListener('click', () => pickCar((sel.car + CARS.length - 1) % CARS.length));
  $('#m-next').addEventListener('click', () => pickCar((sel.car + 1) % CARS.length));
  menuEl.addEventListener('click', () => setTimeout(updSum, 0));
  const seg = (id, items, cur, on) => { const el = $(id); items.forEach((q) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'opt'; b.textContent = q[1]; b.setAttribute('aria-pressed', String(q[0] === cur)); b.addEventListener('click', () => { el.querySelectorAll('.opt').forEach((o) => o.setAttribute('aria-pressed', 'false')); b.setAttribute('aria-pressed', 'true'); on(q[0]); }); el.appendChild(b); }); };
  seg('#diffs', Object.keys(DIFFS).map((k) => [k, DIFFS[k].n]), diffPick, (k) => { diffPick = k; try { localStorage.setItem('apex:diff', k); } catch (e) {} });
  seg('#lapsel', LAPS.map((n) => [n, n + ' รอบ']), lapsPick, (n) => { lapsPick = tr.laps = n; try { localStorage.setItem('apex:laps', n); } catch (e) {} drawMap(); });
  { const ms = $('#modesel');
    [['quick', 'แข่งทั่วไป'], ['ranked', 'แรงค์คลาส']].forEach(([m, label]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'opt'; b.dataset.mode = m; b.textContent = label;
      b.setAttribute('aria-pressed', String(m === raceMode));
      b.addEventListener('click', () => { if (m !== raceMode) setMode(m); });
      ms.appendChild(b);
    });
  }
  { const mt = $('#m-tod');
    TODS.forEach(([id, label]) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'opt'; b.dataset.tod = id; b.textContent = label;
      b.setAttribute('aria-pressed', String(id === todPick));
      b.addEventListener('click', () => setTod(id));
      mt.appendChild(b);
    });
  }
  $('#todopts').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => setTod(b.dataset.tod)));
  $('#gfxopts').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => setGfx(b.dataset.gfx)));
  $('#same').addEventListener('click', startRace);
  $('#start').addEventListener('click', startRace);
  document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { if (paused && b.id === 'sback') { backFromSettings(); return; } const go = b.dataset.go; if (go === 'home') { if (nav('Back')) setScreen(navTo('home')); } else if (nav('Open' + go[0].toUpperCase() + go.slice(1))) setScreen(go); }));
  $('#m-change').addEventListener('click', () => { if (nav('OpenGarage')) setScreen('garage'); });
  $('#gback').addEventListener('click', () => { if (nav('Back')) setScreen(navTo('home')); });
  $('#camopts').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => setCam(+b.dataset.m)));
  $('#fullscreen-toggle').addEventListener('click', toggleFullscreen);
  $('#again').addEventListener('click', again);
  $('#tomenu').addEventListener('click', toMenu);
  if (raceMode === 'ranked') { quickPrefs = { laps: lapsPick, tod: todPick, theme: themePick, circ: circPick }; rkDraw(); setup(); syncCircs(); }
  setTod(todPick); setGfx(gfxPick); carInfo(); drawMap(); syncPrefUI(); updRankUI();
}

setCam(camMode);
initGL();
initGarage();
resize();
setup();
buildMenu();
initMultiplayerUI();
setScreen('home');
requestAnimationFrame(frame);
{ const bt = document.getElementById('boot'); if (bt) bt.hidden = true; }
})();
