/*
 * 起士公爵｜檔期臨時工：時數、薪資計算與 QR Code（看板 temp-board.js、測試 test-temp-core.cjs 共用）
 * ---------------------------------------------------------------
 * v124（2026-12-22，使用者：「增加檔期臨時工簽到及時間統計的分頁」）
 * 規則（使用者選的）：
 *   休息：上下班之間滿 4 小時，自動扣 30 分鐘；人事可以在某一天改成別的分鐘數（rec.brk）。
 *   加班：一天工時超過 8 小時照勞基法第 24 條：第 9、10 小時 ×1.34，之後 ×1.67；超過 12 小時標紅（第 32 條上限），薪資照 ×1.67 算。
 *   應付＝時薪 ×（正常時數＋加班時數 × 倍數），每天四捨五入到元再加總。
 *   基本工資：時薪低於當年度基本工資時薪就提醒（MIN_WAGE，人事可以在看板改 _cfg.minWage）。
 *   一週超過 40 小時、連續上班 7 天只提醒，不自動算（要人工確認）。
 * v125（同一天，使用者：「把公司內部支援的也加入但只需要計算時數」「手機的先不用 先輸入名字即可」）：
 *   名單上 inner: true＝公司支援：一樣簽到、一樣扣休息、一樣算加班時數，但不算錢（rateOf 回傳 0、不提醒基本工資），合計分開算。
 *   簽到只打名字（nameKey 比對，後端 tmpNameKey_ 同一套）；同一支手機（dIn／dOut 裝置代碼）同一天幫兩個人以上簽 → shared 提醒，不擋。
 * v126（同一天，使用者：「我這邊可以不用打名單只要他們打卡完就有資料」）：名單上的人可能是簽到時自動加入的（auto）；
 *   臨時工沒有時薪（個人、檔期都沒填）就標 noRate，不當成 0 元（合計另外說「不含」）。名單裡 gone（移除、合併掉）的人不列。
 * v127（同一天，使用者貼「支援總表」截圖：「要做成這樣」「所以打卡要再調整」）：
 *   每月總表（sheetRows）：總時數＝簽退－簽到－休息－暫離（分鐘，照畫面上的時、分算，不管秒）。
 *   下班時本人自己填休息（brk、brk0）、暫離（lv、lv0）、工作內容（job、job0）；有填休息就照填的，沒填才自動扣 30 分。
 *   名單 mig: true＝移工（inner 也是 true：只算時數，不算錢）；合計分外包（臨時工）totT、公司支援 totI、移工 totM。
 * v128（同一天，使用者：「改成休息、中途離開也要打卡」「工作內容 下班再填寫」）：
 *   休息、中途離開現場打卡，存在 rec.seg: [{ t: 'brk'|'lv', a, b, f: 1 本人補填的 }]；分鐘數從打卡算（只算上下班之間、已經按結束的）。
 *   rec.brk、rec.lv 有值就照它（人事改的）；沒打休息卡，滿 4 小時自動扣 30 分。跟雲端後端 tmpCalc_ 一樣。
 * v131（2026-12-31，使用者：「今天做了什麼請再新增〔宅配〕〔裝袋〕，只需要寫支援項目即可，不用寫數量」）：
 *   公司支援下班用選的支援項目，在看板「檔期設定」調（_cfg.jobs，所有檔期共用）；沒設過用 JOBS（同雲端後端 TMP_JOBS_）。
 * 時間：一律用台灣時間（UTC+8，沒有夏令時間），紀錄存毫秒。
 */
(function (root) {
'use strict';
const TZ = 8 * 3600000;
const pad = n => String(n).padStart(2, '0');
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z'));
const dayOf = ms => new Date(ms + TZ).toISOString().slice(0, 10);
const hmOf = ms => new Date(ms + TZ).toISOString().slice(11, 16);
/** 台灣時間的「日期＋HH:MM」→ 毫秒 */
function msOf(date, hm){
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hm || '').trim());
  if (!m || !isDate(date) || +m[1] > 23 || +m[2] > 59) return NaN;
  return Date.parse(`${date}T${pad(+m[1])}:${m[2]}:00Z`) - TZ;
}
const addDays = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const WD = '日一二三四五六';
const wd = d => WD[new Date(d + 'T00:00:00Z').getUTCDay()];
/** 起訖日之間的每一天（最多 120 天） */
function daysOf(start, end){
  if (!isDate(start)) return [];
  const e = isDate(end) && end >= start ? end : start, out = [];
  for (let d = start; d <= e && out.length < 120; d = addDays(d, 1)) out.push(d);
  return out;
}

const RULE = {brkAfter:240, brk:30, std:480, ot1:120, r1:1.34, r2:1.67, max:720, week:2400};
// 勞動部公告的基本工資（每小時）。2026 年 196 元；2027 年 205 元（2026-10-16 公告，勞動條2字第1150148692號，2027-01-01 起）
const MIN_WAGE = {2026:196, 2027:205};
/** 那一年的基本工資時薪：看板設定（_cfg.minWage）蓋過內建；那一年沒有就用最近的前一年 */
function minWage(cfg, year){
  const t = Object.assign({}, MIN_WAGE, (cfg && cfg.minWage) || {});
  let best = 0, by = 0;
  for (const k of Object.keys(t)) { const y = +k, v = +t[k]; if (y <= year && y > by && v > 0) { by = y; best = v; } }
  return best;
}
const JOBS = ['折黃金盒', '裝盒', '宅配', '裝袋'];
/** 下班可以選的支援項目 */
const jobsOf = cfg => cfg && Array.isArray(cfg.jobs) ? cfg.jobs.map(x => String(x == null ? '' : x).trim()).filter(Boolean) : JOBS.slice();
const rateOf = (ev, w) => w && w.inner ? 0 : Number(w && w.rate) > 0 ? Number(w.rate) : (Number(ev && ev.rate) > 0 ? Number(ev.rate) : 0);
const hrs = min => Math.round(min / 60 * 100) / 100;
const fmtH = min => { const h = hrs(min); return String(h); };
const money = n => Math.round(n).toLocaleString('en-US');
/** 比對名字用：全形轉半形、拿掉所有空白、英文小寫（同雲端後端 tmpNameKey_） */
const nameKey = s => { let t = String(s == null ? '' : s); try { t = t.normalize('NFKC'); } catch (e) {} return t.replace(/\s+/g, '').toLowerCase(); };
/** 拿掉名字最後的註記：「王小明(a11)」→「王小明」（同 tmpNameBase_；輸入要先過 nameKey） */
const nameBase = k => k.replace(/[(\[][^()\[\]]*[)\]]$/, '');
/** 簽到頁打名字找得到誰（跟後端 tmpFind_ 一樣）：{ w } ／ { pick: [名單] } ／ { dup: [名單] } ／ null */
function findByName(workers, typed){
  const key = nameKey(typed), on = (workers || []).filter(w => w && w.on !== false && String(w.name || '').trim());
  if (!key) return null;
  const ex = on.filter(w => nameKey(w.name) === key);
  if (ex.length === 1) return {w:ex[0]};
  if (ex.length > 1) return {dup:ex};
  const bs = on.filter(w => nameBase(nameKey(w.name)) === key);
  return bs.length === 1 ? {w:bs[0]} : bs.length > 1 ? {pick:bs} : null;
}
/** 名單裡簽到時會分不出來的：完全同名（不管空白、大小寫） */
function sameNames(workers){
  const m = new Map();
  for (const w of (workers || []).filter(w => w && w.on !== false)) { const k = nameKey(w.name); if (!k) continue; if (!m.has(k)) m.set(k, []); m.get(k).push(w); }
  return [...m.values()].filter(l => l.length > 1);
}
/** 同一支手機同一天幫兩個人以上簽到／簽退：Map 紀錄 id → [同一支手機簽的其他人 id]（人事補登的不算） */
function sharedDevices(recs){
  const g = new Map();
  for (const r of recs || []) {
    if (!r || r.void || !r.date) continue;
    for (const d of new Set([r.dIn, r.dOut].concat(segsOf(r).map(s => s.d)))) {
      if (!d || d === 'none') continue;
      const k = r.date + '|' + d; if (!g.has(k)) g.set(k, []); g.get(k).push(r);
    }
  }
  const out = new Map();
  for (const l of g.values()) {
    const ws = new Set(l.map(r => r.w)); if (ws.size < 2) continue;
    for (const r of l) { const o = new Set(out.get(r.id) || []); for (const w of ws) if (w !== r.w) o.add(w); out.set(r.id, [...o]); }
  }
  return out;
}
/** 名單上的身分：temp 外包（臨時工，算錢）、inner 公司支援、mig 移工（後兩個只算時數） */
const kindOf = w => w && w.mig ? 'mig' : w && w.inner ? 'inner' : 'temp';
/** 分鐘 → 「4:30」 */
const hm = min => `${Math.floor(min / 60)}:${pad(Math.round(min) % 60)}`;
const isMin = v => v !== null && v !== undefined && v !== '' && Number(v) >= 0;
const brkSet = rec => !!rec && isMin(rec.brk);
const lvSet = rec => !!rec && isMin(rec.lv);
/** 休息、中途離開的打卡（照按的順序） */
const segsOf = rec => (rec && Array.isArray(rec.seg) ? rec.seg : []).filter(s => s && s.a > 0 && (s.t === 'brk' || s.t === 'lv'));
/** 還沒按結束的那一段（正在休息／離開中） */
const segOpen = rec => segsOf(rec).find(s => !(s.b > 0)) || null;
const floorMin = ms => Math.floor(ms / 60000);
/** 打卡算出來的分鐘數；沒有（按完結束的）打卡回傳 null */
function segMin(rec, t){
  const l = segsOf(rec).filter(s => s.t === t && s.b > 0);
  return l.length ? l.reduce((n, s) => n + Math.max(0, floorMin(rec.out > 0 ? Math.min(s.b, rec.out) : s.b) - floorMin(Math.max(s.a, rec.in || 0))), 0) : null;
}

/** 一天：{ span 上下班之間, brk 休息, lv 暫離, auto 休息是自動扣的, open 休息／離開沒按結束（人事也還沒填分鐘數）, work 工時, norm 正常, ot1 ×1.34, ot2 ×1.67, over 超過 12 小時, pay }（分鐘）；沒簽到／沒簽退回傳 { miss } */
function dayCalc(rec, rate){
  if (!rec || rec.void) return null;
  if (!(rec.in > 0)) return {miss:'in'};
  if (!(rec.out > 0)) return {miss:'out'};
  const span = Math.max(0, Math.floor(rec.out / 60000) - Math.floor(rec.in / 60000));   // 照畫面上的時、分算（秒不算），跟「簽退－簽到」對得起來
  const pb = segMin(rec, 'brk'), so = segOpen(rec);
  const lv = Math.min(span, lvSet(rec) ? Math.round(Number(rec.lv)) : segMin(rec, 'lv') || 0);
  const auto = !brkSet(rec) && pb === null;
  const brk = Math.min(span - lv, brkSet(rec) ? Math.round(Number(rec.brk)) : auto ? (span - lv >= RULE.brkAfter ? RULE.brk : 0) : pb);
  const open = !!so && !(so.t === 'brk' ? brkSet(rec) : lvSet(rec));
  const work = span - brk - lv;
  const norm = Math.min(work, RULE.std), ot1 = Math.min(Math.max(work - RULE.std, 0), RULE.ot1), ot2 = Math.max(work - RULE.std - RULE.ot1, 0);
  const pay = rate > 0 ? Math.round(rate * (norm + ot1 * RULE.r1 + ot2 * RULE.r2) / 60) : 0;
  return {span, brk, lv, auto, open, work, norm, ot1, ot2, over: work > RULE.max, pay};
}
/** 星期一開始的那一週的第一天 */
const weekOf = d => { const n = new Date(d + 'T00:00:00Z').getUTCDay(); return addDays(d, -((n + 6) % 7)); };

/**
 * 一個檔期的統計：
 *   days 要列的日期（檔期每一天＋有紀錄的日子）、rows 每個人 { w, inner, rate, cells: { 日期: { rec, c, shared } }, tot, flags }
 *   tot 全部合計（pay 只有臨時工的）、totT 臨時工合計、totI 公司支援合計、totM 移工合計（後兩個沒有錢）
 *   flags：low 時薪低於基本工資（那一年）、miss 沒簽退幾天、over 超過 12 小時幾天、week 一週超過 40 小時（週一日期）、run7 連續上班 7 天以上、
 *          shared 同一支手機同一天也幫別人簽的天數
 */
function summary(ev, workers, recs, cfg){
  const mine = (recs || []).filter(r => r && r.ev === ev.id && r.date && !r.void);
  const days = [...new Set(daysOf(ev.start, ev.end).concat(mine.map(r => r.date)))].sort();
  const byW = new Map();
  for (const r of mine) { if (!byW.has(r.w)) byW.set(r.w, []); byW.get(r.w).push(r); }
  const z = () => ({work:0, norm:0, ot1:0, ot2:0, pay:0, miss:0, over:0, people:0, days:0, noRate:0});
  const tot = z(), totT = z(), totI = z(), totM = z(), share = sharedDevices(mine);
  const rows = workers.map(w => {
    const inner = !!w.inner, rate = rateOf(ev, w), cells = {}, t = {work:0, norm:0, ot1:0, ot2:0, pay:0, days:0, miss:0, over:0, shared:0};
    const lowYears = new Set(), weeks = new Map();
    for (const r of (byW.get(w.id) || []).sort((a, b) => a.date < b.date ? -1 : 1)) {
      const c = dayCalc(r, rate);
      const sh = share.get(r.id) || null;
      cells[r.date] = {rec:r, c, shared:sh};
      if (sh) t.shared++;
      if (!c) continue;
      const y = +r.date.slice(0, 4), mw = minWage(cfg, y);
      if (rate > 0 && mw && rate < mw) lowYears.add(y);
      if (c.miss) { t.miss++; continue; }
      t.days++; t.work += c.work; t.norm += c.norm; t.ot1 += c.ot1; t.ot2 += c.ot2; t.pay += c.pay; if (c.over) t.over++;
      const wk = weekOf(r.date); weeks.set(wk, (weeks.get(wk) || 0) + c.work);
    }
    // 連續上班天數（有簽到就算）
    const worked = Object.keys(cells).filter(d => cells[d].c && !(cells[d].c.miss === 'in')).sort();
    let run = 0, best = 0, prev = '';
    for (const d of worked) { run = prev && addDays(prev, 1) === d ? run + 1 : 1; best = Math.max(best, run); prev = d; }
    if (!Object.keys(cells).length && rate > 0) { const y = +String(ev.start || dayOf(Date.now())).slice(0, 4), mw = minWage(cfg, y); if (mw && rate < mw) lowYears.add(y); }
    const flags = {low:[...lowYears].map(y => ({y, mw:minWage(cfg, y)})), miss:t.miss, over:t.over,
      week:[...weeks].filter(([, m]) => m > RULE.week).map(([k, m]) => ({week:k, work:m})), run7: best >= 7 ? best : 0, shared:t.shared,
      noRate: !inner && !(rate > 0) && (t.days > 0 || t.miss > 0)};
    for (const T of [tot, w.mig ? totM : inner ? totI : totT]) {
      if (t.days || t.miss) T.people++;
      T.work += t.work; T.norm += t.norm; T.ot1 += t.ot1; T.ot2 += t.ot2; T.pay += t.pay; T.miss += t.miss; T.over += t.over; T.days += t.days; if (flags.noRate) T.noRate++;
    }
    return {w, inner, rate, cells, tot:t, flags};
  });
  return {days, rows, tot, totT, totI, totM};
}

/**
 * 每月總表（照使用者的「支援總表」）：一筆簽到一列，日期、簽到時間排序。
 *   month 'YYYY-MM'、kind temp|inner|mig；回傳 { rows: [{ rec, w, c }], work 總分鐘, people 人數, open 還沒簽退幾筆 }
 */
function sheetRows(ev, workers, recs, month, kind){
  const byId = new Map(workers.filter(w => kindOf(w) === kind).map(w => [w.id, w]));
  const rows = (recs || []).filter(r => r && r.ev === ev.id && !r.void && String(r.date || '').slice(0, 7) === month && byId.has(r.w))
    .map(r => ({rec:r, w:byId.get(r.w), c:dayCalc(r, 0)}))
    .sort((a, b) => a.rec.date < b.rec.date ? -1 : a.rec.date > b.rec.date ? 1 : (a.rec.in || 0) - (b.rec.in || 0) || String(a.w.name).localeCompare(String(b.w.name), 'zh-Hant'));
  const ok = rows.filter(x => !x.c.miss);
  return {rows, work:ok.reduce((n, x) => n + x.c.work, 0), people:new Set(rows.map(x => x.w.id)).size, open:rows.length - ok.length};
}

/* ================= QR Code（位元組模式；照 ISO/IEC 18004，參考 Nayuki 的 QR Code generator 寫法） ================= */
const ECC_PER_BLOCK = [   // [L, M, Q, H][版本]
  [-1, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
  [-1, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  [-1, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30]
];
const NUM_BLOCKS = [
  [-1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
  [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
  [-1, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
  [-1, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]
];
const ECL = {L:[0, 1], M:[1, 0], Q:[2, 3], H:[3, 2]};   // [表格列, 格式資訊的兩個位元]
function rawModules(ver){
  let r = (16 * ver + 128) * ver + 64;
  if (ver >= 2) { const na = Math.floor(ver / 7) + 2; r -= (25 * na - 10) * na - 55; if (ver >= 7) r -= 36; }
  return r;
}
const dataCodewords = (ver, e) => Math.floor(rawModules(ver) / 8) - ECC_PER_BLOCK[e][ver] * NUM_BLOCKS[e][ver];
function gfMul(x, y){ let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z & 0xFF; }
function rsDivisor(deg){
  const r = new Array(deg).fill(0); r[deg - 1] = 1;
  let root = 1;
  for (let i = 0; i < deg; i++) {
    for (let j = 0; j < r.length; j++) { r[j] = gfMul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
    root = gfMul(root, 0x02);
  }
  return r;
}
function rsRemainder(data, div){
  const r = div.map(() => 0);
  for (const b of data) { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= gfMul(c, f); }); }
  return r;
}
function utf8(s){ return Array.from(new TextEncoder().encode(String(s))); }
/** 文字 → { size, ver, mask, dark(x, y) }；預設容錯等級 M */
function qr(text, level){
  const lv = ECL[level] || ECL.M, e = lv[0], bytes = utf8(text);
  let ver = 0;
  for (let v = 1; v <= 40; v++) { const need = 4 + (v < 10 ? 8 : 16) + bytes.length * 8; if (need <= dataCodewords(v, e) * 8) { ver = v; break; } }
  if (!ver) throw new Error('網址太長，做不出 QR Code');
  // 資料位元：模式 0100、字數、內容、結束、補齊
  const bits = [];
  const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4); put(bytes.length, ver < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
  const cap = dataCodewords(ver, e) * 8;
  put(0, Math.min(4, cap - bits.length));
  put(0, (8 - bits.length % 8) % 8);
  for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) put(p, 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) { let b = 0; for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j]; data.push(b); }
  // 分組、加上錯誤更正碼、交錯
  const nb = NUM_BLOCKS[e][ver], eccLen = ECC_PER_BLOCK[e][ver], raw = Math.floor(rawModules(ver) / 8);
  const nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), div = rsDivisor(eccLen), blocks = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1)); k += dat.length;
    const ecc = rsRemainder(dat, div);
    if (i < nShort) dat.push(0);
    blocks.push(dat.concat(ecc));
  }
  const all = [];
  for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - eccLen || j >= nShort) all.push(b[i]); });
  // 畫格子
  const size = ver * 4 + 17;
  const mod = Array.from({length:size}, () => new Array(size).fill(false));
  const fn = Array.from({length:size}, () => new Array(size).fill(false));
  const setF = (x, y, d) => { mod[y][x] = d; fn[y][x] = true; };
  for (let i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
  const finder = (cx, cy) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy)); if (x >= 0 && x < size && y >= 0 && y < size) setF(x, y, d !== 2 && d !== 4); } };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  const align = [];
  if (ver > 1) {
    const na = Math.floor(ver / 7) + 2, step = Math.floor((ver * 8 + na * 3 + 5) / (na * 4 - 4)) * 2;
    align.push(6);
    for (let pos = size - 7; align.length < na; pos -= step) align.splice(1, 0, pos);
  }
  align.forEach((ay, i) => align.forEach((ax, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === align.length - 1) || (i === align.length - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) setF(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const bit = (v, i) => ((v >>> i) & 1) !== 0;
  const format = mask => {
    const d = lv[1] << 3 | mask;
    let rem = d; for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const b = (d << 10 | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i++) setF(8, i, bit(b, i));
    setF(8, 7, bit(b, 6)); setF(8, 8, bit(b, 7)); setF(7, 8, bit(b, 8));
    for (let i = 9; i < 15; i++) setF(14 - i, 8, bit(b, i));
    for (let i = 0; i < 8; i++) setF(size - 1 - i, 8, bit(b, i));
    for (let i = 8; i < 15; i++) setF(8, size - 15 + i, bit(b, i));
    setF(8, size - 8, true);
  };
  format(0);
  if (ver >= 7) {
    let rem = ver; for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    const b = ver << 12 | rem;
    for (let i = 0; i < 18; i++) { const c = bit(b, i), a = size - 11 + i % 3, z = Math.floor(i / 3); setF(a, z, c); setF(z, a, c); }
  }
  // 放資料（從右下角兩欄一組，蛇行）
  let k = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - v : v;
      if (!fn[y][x] && k < all.length * 8) { mod[y][x] = bit(all[k >>> 3], 7 - (k & 7)); k++; }
    }
  }
  const MASKS = [
    (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, x => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => x * y % 2 + x * y % 3 === 0,
    (x, y) => (x * y % 2 + x * y % 3) % 2 === 0, (x, y) => ((x + y) % 2 + x * y % 3) % 2 === 0
  ];
  const applyMask = m => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!fn[y][x] && MASKS[m](x, y)) mod[y][x] = !mod[y][x]; };
  const penalty = () => {
    let p = 0, dark = 0;
    const line = get => {   // 一列（或一欄）：連續 5 個以上同色、像定位點的 1:1:3:1:1
      let run = 1;
      for (let i = 1; i <= size; i++) {
        if (i < size && get(i) === get(i - 1)) run++;
        else { if (run >= 5) p += run - 2; run = 1; }
      }
      for (let i = 0; i + 10 < size + 4; i++) {
        const at = j => (j < 0 || j >= size) ? false : get(j);
        const core = at(i) && !at(i + 1) && at(i + 2) && at(i + 3) && at(i + 4) && !at(i + 5) && at(i + 6);
        if (core && ((!at(i - 1) && !at(i - 2) && !at(i - 3) && !at(i - 4)) || (!at(i + 7) && !at(i + 8) && !at(i + 9) && !at(i + 10)))) p += 40;
      }
    };
    for (let y = 0; y < size; y++) line(x => mod[y][x]);
    for (let x = 0; x < size; x++) line(y => mod[y][x]);
    for (let y = 0; y < size - 1; y++) for (let x = 0; x < size - 1; x++) { const c = mod[y][x]; if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3; }
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (mod[y][x]) dark++;
    const total = size * size;
    p += Math.max(0, Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
    return p;
  };
  let best = 0, bestP = Infinity;
  for (let m = 0; m < 8; m++) { applyMask(m); format(m); const p = penalty(); if (p < bestP) { bestP = p; best = m; } applyMask(m); }
  applyMask(best); format(best);
  return {size, ver, mask:best, dark:(x, y) => x >= 0 && y >= 0 && x < size && y < size && mod[y][x]};
}
/** QR Code 的 SVG（黑白、四周留 4 格白邊，大小用 CSS 控制） */
function qrSvg(text, opt){
  const q = qr(text, opt && opt.level), m = 4, n = q.size + m * 2;
  let d = '';
  for (let y = 0; y < q.size; y++) for (let x = 0; x < q.size; x++) if (q.dark(x, y)) d += `M${x + m} ${y + m}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="${opt && opt.label ? String(opt.label).replace(/[&<>"]/g, '') : '簽到 QR Code'}"><rect width="${n}" height="${n}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

const TC = {JOBS, jobsOf, kindOf, hm, sheetRows, segsOf, segOpen, segMin, lvSet, TZ, pad, isDate, dayOf, hmOf, msOf, addDays, md, wd, daysOf, weekOf, RULE, MIN_WAGE, minWage, rateOf, hrs, fmtH, money, brkSet, dayCalc, summary,
  nameKey, nameBase, findByName, sameNames, sharedDevices,
  qr, qrSvg, _qrInternals:{ECC_PER_BLOCK, NUM_BLOCKS, rawModules, dataCodewords, gfMul, rsDivisor, rsRemainder}};
if (typeof module === 'object' && module.exports) module.exports = TC; else root.TempCore = TC;
})(typeof window !== 'undefined' ? window : this);
