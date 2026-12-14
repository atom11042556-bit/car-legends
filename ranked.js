/* Car Legends — Ranked Phase 1: คะแนนแรงค์ (RP) ตามอันดับ, Match ID กันให้ซ้ำ, เก็บสถิติถาวร
   Phase 2: ขั้นแรงค์ 5 แรงค์ x 3 ดิวิชัน คำนวณจาก RP โดยตรง (rankInfo / transition / progress) ไม่เก็บขั้นแรงค์แยก
   ใช้ได้ทั้งในเบราว์เซอร์ (window.CL_RANKED) และ node (module.exports) เพื่อเทสต์ */
(function (root) {
  'use strict';
  const KEY = 'apex:ranked';       // ข้อมูลใหม่ (v1)
  const OLD = 'apex:rank';         // แผนที่ {ชนิดรถ: คะแนน} ของระบบเดิม — ยังเขียนตามไว้ให้ขั้นแรงค์/AI เดิมใช้ต่อได้
  const KEEP_HIST = 50, KEEP_IDS = 300;
  const RP_TABLE = [35, 25, 18, 12, 6, 0, -8, -12];   // P1..P8 — แก้ตรงนี้ที่เดียว
  const CLS_OK = /^[a-z][a-z0-9_-]{0,15}$/i;
  const RANK_NAMES = ['BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'LEGEND'], DIV_NAMES = ['III', 'II', 'I'];   // ต่ำ → สูง; ดิวิชัน III ต่ำสุด I สูงสุด
  const RANK_STEP = 100, TOP = RANK_NAMES.length * DIV_NAMES.length - 1;   // 1 ดิวิชัน = 100 RP; ขั้นสุดท้าย (LEGEND I) = 14 ไม่มีเพดาน — แก้ตรงนี้ที่เดียว
  const num = (v) => (Number.isFinite(+v) && v !== null && v !== '' ? Math.round(+v) : 0);

  /* คะแนนตามอันดับ; สนามไม่ครบ 8 คันให้ยืดตารางตามสัดส่วน; อันดับ/จำนวนผิดปกติ → null */
  function points(pos, n, table) {
    const T = table || RP_TABLE;
    if (!Number.isInteger(pos) || !Number.isInteger(n) || n < 2 || pos < 1 || pos > n) return null;
    const i = n === T.length ? pos - 1 : Math.round((pos - 1) * (T.length - 1) / (n - 1));
    return T[Math.min(Math.max(i, 0), T.length - 1)];
  }

  /* ขั้นแรงค์จาก RP อย่างเดียว (ฟังก์ชันบริสุทธิ์): ค่าติดลบ/ไม่ใช่ตัวเลข → 0, ทศนิยมปัดลง (99.9 ยังเป็น 99), สูงมากได้ ขั้นสูงสุดไม่มีเพดาน */
  function rankInfo(rp) {
    const x = Number(rp), v = Number.isNaN(x) ? 0 : Math.max(0, Math.min(Math.floor(x), Number.MAX_SAFE_INTEGER));
    const tier = Math.min(TOP, Math.floor(v / RANK_STEP)), rankIdx = Math.floor(tier / DIV_NAMES.length), d = tier % DIV_NAMES.length;
    const min = tier * RANK_STEP, isMax = tier === TOP, max = isMax ? null : min + RANK_STEP - 1;
    return {
      rp: v, tier, rankIdx, rank: RANK_NAMES[rankIdx], div: DIV_NAMES[d], divNo: DIV_NAMES.length - d, label: RANK_NAMES[rankIdx] + ' ' + DIV_NAMES[d],
      min, max, isMax,
      nextLabel: isMax ? null : tierLabel(tier + 1), nextAt: isMax ? null : min + RANK_STEP, toNext: isMax ? 0 : min + RANK_STEP - v,
      pct: isMax ? 100 : Math.round((v - min) / RANK_STEP * 1000) / 10,   // ความคืบหน้าในดิวิชันนี้ 0–99.9 (LEGEND I = 100)
      progressLabel: isMax ? 'MAX RANK' : (v - min) + '/' + RANK_STEP
    };
  }
  function tierLabel(t) { return RANK_NAMES[Math.floor(t / DIV_NAMES.length)] + ' ' + DIV_NAMES[t % DIV_NAMES.length]; }
  /* RP เปลี่ยนจาก prev → next: เลื่อนขั้น / ตกขั้น / เท่าเดิม (rankChanged = ข้ามแรงค์หลัก เช่น SILVER I → GOLD III, ไม่ใช่แค่ดิวิชัน) */
  function transition(prev, next) {
    const a = rankInfo(prev), b = rankInfo(next), steps = b.tier - a.tier;
    return { status: steps > 0 ? 'promotion' : steps < 0 ? 'demotion' : 'unchanged', promoted: steps > 0, demoted: steps < 0, rankChanged: a.rankIdx !== b.rankIdx, divisionChanged: steps !== 0, steps, from: a, to: b };
  }
  const TIERS = Array.from({ length: TOP + 1 }, (_, t) => ({ tier: t, label: tierLabel(t), min: t * RANK_STEP, max: t === TOP ? null : t * RANK_STEP + RANK_STEP - 1 }));

  function create(ls) {
    let last = null;
    const get = (k) => { try { return ls.getItem(k); } catch (e) { return null; } };
    const set = (k, v) => { try { ls.setItem(k, v); return true; } catch (e) { return false; } };
    const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
    const isObj = (o) => o && typeof o === 'object' && !Array.isArray(o);

    /* โหลดอย่างปลอดภัย: ข้อมูลหาย/พัง → ค่าเริ่มต้น; ไม่มีข้อมูลใหม่ → ย้ายคะแนนจากระบบเดิม */
    function load() {
      const raw = parse(get(KEY)), ok = isObj(raw);
      const d = { v: 1, races: 0, wins: 0, podiums: 0, cls: Object.create(null), hist: [], ids: [] };
      if (ok) {
        d.races = Math.max(0, num(raw.races)); d.wins = Math.max(0, num(raw.wins)); d.podiums = Math.max(0, num(raw.podiums));
        if (isObj(raw.cls)) for (const k of Object.keys(raw.cls)) {
          if (!CLS_OK.test(k) || !isObj(raw.cls[k])) continue;
          const rp = Math.max(0, num(raw.cls[k].rp));
          d.cls[k] = { rp, best: Math.max(rp, num(raw.cls[k].best)) };
        }
        if (Array.isArray(raw.hist)) d.hist = raw.hist.filter((h) => isObj(h) && typeof h.id === 'string').slice(-KEEP_HIST);
        if (Array.isArray(raw.ids)) d.ids = raw.ids.filter((s) => typeof s === 'string').slice(-KEEP_IDS);
      }
      const old = parse(get(OLD));
      if (isObj(old)) for (const k of Object.keys(old)) {
        if (!CLS_OK.test(k) || d.cls[k] || !Number.isFinite(+old[k])) continue;
        const rp = Math.max(0, num(old[k])); d.cls[k] = { rp, best: rp };
      }
      return d;
    }

    function save(d) {
      const old = parse(get(OLD)), map = isObj(old) ? old : {};
      for (const k of Object.keys(d.cls)) map[k] = d.cls[k].rp;   // เขียนตามระบบเดิม ไม่แตะคีย์อื่นใน localStorage
      return set(KEY, JSON.stringify(d)) && set(OLD, JSON.stringify(map));
    }

    const newId = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

    /* m = {id, mode, cls, pos, n, finished, track?, car?} → {ok:true, id, cls, pos, n, prev, raw, delta, next} หรือ {ok:false, why} */
    function award(m) {
      const no = (why) => (last = { ok: false, why });
      if (!isObj(m)) return no('bad-input');
      if (m.mode !== 'ranked') return no('not-ranked');
      if (!m.finished) return no('unfinished');
      if (typeof m.id !== 'string' || !m.id) return no('no-id');
      if (typeof m.cls !== 'string' || !CLS_OK.test(m.cls)) return no('bad-class');
      const raw = points(m.pos, m.n);
      if (raw === null) return no('bad-position');
      const d = load();
      if (d.ids.includes(m.id)) return no('duplicate');
      const c = d.cls[m.cls] || { rp: 0, best: 0 }, prev = c.rp, next = Math.max(0, prev + raw);
      c.rp = next; c.best = Math.max(c.best, next); d.cls[m.cls] = c;
      d.races++; if (m.pos === 1) d.wins++; if (m.pos <= 3) d.podiums++;
      d.ids = d.ids.concat(m.id).slice(-KEEP_IDS);
      const res = { ok: true, id: m.id, cls: m.cls, pos: m.pos, n: m.n, prev, raw, delta: next - prev, next };   // ส่วนนี้เท่านั้นที่เก็บลงประวัติ (ขั้นแรงค์คำนวณใหม่จาก RP ไม่เก็บซ้ำ)
      d.hist = d.hist.concat(Object.assign({ t: Date.now(), track: String(m.track || '').slice(0, 40), car: String(m.car || '').slice(0, 40) }, res)).slice(-KEEP_HIST);
      if (!save(d)) return no('save-failed');
      return (last = Object.assign({}, res, { rank: rankInfo(next), transition: transition(prev, next) }));   // transition ออกมาแค่แมตช์ใหม่เท่านั้น: Match ID ซ้ำถูกปฏิเสธไปก่อนแล้ว จึงไม่มีแจ้งเลื่อนขั้นซ้ำ
    }

    /* ข้อมูลความคืบหน้าสำหรับ UI: ขั้นปัจจุบัน + ขั้นสูงสุดที่เคยถึง (จาก best) + ผลเลื่อน/ตกจากแมตช์ล่าสุดของคลาสนี้ (มี matchId ไว้กันแจ้งซ้ำ) */
    function progress(cls) {
      const d = load(), c = d.cls[cls] || { rp: 0, best: 0 };
      const h = d.hist.filter((x) => x.cls === cls).pop();
      return Object.assign({ cls }, rankInfo(c.rp), { highest: rankInfo(c.best), lastTransition: h ? Object.assign({ matchId: h.id }, transition(h.prev, h.next)) : null });
    }

    return { points, load, award, newId, last: () => last, rankInfo, transition, progress, TABLE: RP_TABLE, TIERS };
  }

  const api = { create, points, rankInfo, transition, RP_TABLE, TIERS, RANK_STEP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else if (root) { try { root.CL_RANKED = create(root.localStorage); } catch (e) {} }
})(typeof window !== 'undefined' ? window : null);
