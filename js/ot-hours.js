/*
 * 加班補休時數（例行工作頁「加班補休時數」卡片的計算；畫面在 app.js 的 ot*）
 * 2026-12-04 從「每週加班補休時數自動統計工作台」（hr@ 的 Apps Script，上傳 APOLLO Excel → 存週報 → 主管唯讀連結）搬進看板。
 * 來源：Apollo「Attendance → 報表中心 → 假別時數」假別選「補休」下載的 Excel：
 *   小幫手 1.10.0 起看板按一下就能下載（t:'otHours'），也可以自己下載後在看板「選 Excel 檔」。
 *   報表的欄位名稱沒有官方文件：這裡照標題找欄位（工號、姓名、單位／部門、假別、給予日／有效期限、可用／已用／剩餘時數、結算狀態），
 *   找不到必要的欄位就回 err 和整列標題，讓人資截圖給負責看板的人修。
 * 算法（照工作台 2026-11-24～12-03 的 4 份週報反推：每一份「目前總剩餘」都剛好＝後兩欄相加）：統計日在 M 月時，每個人
 *   M 月加班時數　　　　　　　　＝給予日在 M 月的補休「可用時數」合計
 *   M 月加班剩餘時數　　　　　　＝給予日在 M 月的補休「剩餘時數」合計
 *   M-1 月剩餘加班時數（M 月薪資結算）＝給予日在 M-1 月的「剩餘時數」合計
 *   目前總剩餘加班時數　　　　　＝後兩欄相加
 *   更早的剩餘時數不算進表裡，另外提醒；「結算狀態」是已結算的那筆，剩餘算 0。
 * 部門：Apollo 的部門名稱縮短成工作台的組（2026-12-05 Apollo 的新名稱：生產研發部→生產、物流部→物管、品牌行銷部→行銷、資材部／財會部→管理（使用者 2026-12-05 確認）、
 *   東橋／永康店→永康、京站店→京站、新光A11→A11；舊名稱生產組、物管組、行銷部(新)也認得），照工作台的順序排；不認得的部門排最後、用原名（不丟掉）。
 * 純函式（不碰畫面、不碰資料層），開發工具/test-ot-hours.cjs 用 node 直接測。
 */
(function (root) {
  'use strict';

  /* ---------- 讀 xlsx（JSZip；只讀第一張工作表）---------- */
  const unx = s => String(s).replace(/_x000[dD]_/g, '').replace(/&#x([0-9a-fA-F]+);/g, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const attr = (s, k) => { const m = new RegExp('\\b' + k + '="([^"]*)"').exec(s); return m ? m[1] : ''; };
  const colIdx = ref => { let n = 0; for (const ch of ref.replace(/[^A-Z]/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const textOf = x => [...String(x).replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t\b[^>]*?(?:\/>|>([\s\S]*?)<\/t>)/g)].map(m => unx(m[1] || '')).join('');
  const DATE_FMT = new Set([14, 15, 16, 17, 22, 27, 30, 36, 45, 46, 47, 50, 57]);
  /** Excel 日期序號 → YYYY-MM-DD（1900 系統） */
  function serialDate(n){
    if (!(n > 20000 && n < 80000)) return '';
    const d = new Date(Math.round((n - 25569) * 86400000));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }
  /** xlsx 的 ArrayBuffer／Uint8Array → 二維陣列（文字是字串、數字是數字、日期格式的數字是 YYYY-MM-DD） */
  async function readXlsx(buf, JSZip){
    const z = await JSZip.loadAsync(buf);
    const read = async p => { const f = z.file(p.replace(/^\//, '')); return f ? f.async('string') : ''; };
    const wb = await read('xl/workbook.xml'), rels = await read('xl/_rels/workbook.xml.rels');
    let sheet = '';
    const first = /<sheet\b[^>]*>/.exec(wb);
    if (first) {
      const rid = attr(first[0], 'r:id');
      for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) if (attr(m[0], 'Id') === rid) { const t = attr(m[0], 'Target'); sheet = t.startsWith('/') ? t.slice(1) : 'xl/' + t.replace(/^\.\//, ''); }
    }
    if (!sheet || !z.file(sheet)) sheet = Object.keys(z.files).filter(n => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort()[0] || '';
    if (!sheet) throw new Error('Excel 裡沒有工作表');
    const sst = [...(await read('xl/sharedStrings.xml')).matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m => textOf(m[1]));
    const st = await read('xl/styles.xml'), custom = new Map();
    for (const m of st.matchAll(/<numFmt\b[^>]*>/g)) custom.set(+attr(m[0], 'numFmtId'), attr(m[0], 'formatCode'));
    const xfs = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(st);
    const isDateFmt = id => DATE_FMT.has(id) || (custom.has(id) && /[ymd]/i.test(custom.get(id).replace(/\[[^\]]*\]|"[^"]*"/g, '')) && !/^[hms:.\s;@0#]*$/i.test(custom.get(id)));
    const dateXf = xfs ? [...xfs[1].matchAll(/<xf\b[^>]*>/g)].map(m => isDateFmt(+attr(m[0], 'numFmtId'))) : [];
    const xml = await read(sheet), out = [];
    let rn = 0;
    for (const r of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const ri = +attr(r[1], 'r') - 1 || rn, row = [];
      rn = ri + 1;
      let cn = 0;
      for (const c of (r[2] || '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const a = c[1], ref = attr(a, 'r'), ci = ref ? colIdx(ref) : cn, ty = attr(a, 't'), body = c[2] || '';
        cn = ci + 1;
        const v = /<v>([\s\S]*?)<\/v>/.exec(body);
        let val = '';
        if (ty === 's') val = sst[+(v && v[1])] || '';
        else if (ty === 'inlineStr') val = textOf(body);
        else if (ty === 'str' || ty === 'e') val = v ? unx(v[1]) : '';
        else if (ty === 'b') val = v ? v[1] === '1' : '';
        else if (v) { const n = Number(v[1]); val = isNaN(n) ? unx(v[1]) : (dateXf[+attr(a, 's')] ? serialDate(n) || n : n); }
        row[ci] = val;
      }
      for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = '';
      out[ri] = row;
    }
    for (let i = 0; i < out.length; i++) if (!out[i]) out[i] = [];
    return out;
  }

  /* ---------- 找欄位 ---------- */
  const norm = s => String(s == null ? '' : s).replace(/\s+/g, '').replace(/（/g, '(').replace(/）/g, ')');
  const COLS = [
    ['no', /工號|員工編號|員編|員工代號/],
    ['name', /姓名/],
    ['dept', /單位|部門/],
    ['leave', /假別/],
    ['start', /給予日|生效日|起始日|開始日|起日|有效起|發生日|加班日|核給日|取得日|給予時間|生效時間/],
    ['end', /失效日|到期日|迄日|截止日|有效迄|有效期限|有效日期|失效時間/],
    ['avail', /可用時數|可休時數|給予時數|核給時數|可用|給予/],
    ['used', /已用|已休|使用時數/],
    ['remain', /剩餘|未休|尚餘|可休餘/],
    ['settle', /結算/]
  ];
  const NOT = { dept: /代碼|代號|編號|ID/i, leave: /代碼|代號/, name: /代理|簽核|主管/, avail: /日$|日期|期限/, start: /時數/, end: /時數/ };
  /** 一列標題 → { 欄位: 第幾欄 }（同一欄只給第一個符合的欄位；部門有「名稱」的優先） */
  function mapHeader(hs){
    const map = {}, used = new Set();
    const pick = (k, re, pref) => {
      if (k in map) return;
      const cand = hs.map((h, i) => [norm(h), i]).filter(([h, i]) => h && !used.has(i) && re.test(h) && !(NOT[k] && NOT[k].test(h)));
      const best = (pref && cand.find(([h]) => pref.test(h))) || cand[0];
      if (best) { map[k] = best[1]; used.add(best[1]); }
    };
    // 先找時數欄（「剩餘時數」「可用時數」不要被當成日期欄），再找其他
    for (const k of ['remain', 'used', 'avail', 'settle']) pick(k, COLS.find(c => c[0] === k)[1]);
    for (const [k, re] of COLS) pick(k, re, k === 'dept' ? /名稱/ : k === 'name' ? /^(員工)?姓名$/ : null);
    return map;
  }
  const dateIn = v => {
    if (typeof v === 'number') return serialDate(v);
    const m = /(\d{4})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})/.exec(String(v || ''));
    return m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '';
  };
  const datesIn = v => typeof v === 'number' ? [serialDate(v)].filter(Boolean) : [...String(v || '').matchAll(/(\d{4})\s*[\/\-.年]\s*(\d{1,2})\s*[\/\-.月]\s*(\d{1,2})/g)].map(m => `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`);
  const hoursIn = v => {
    if (typeof v === 'number') return v;
    const s = String(v == null ? '' : v).replace(/,/g, '').trim();
    if (!s) return 0;
    const hm = /^(-?\d+):(\d{2})$/.exec(s);
    if (hm) return +hm[1] + (hm[1].startsWith('-') ? -1 : 1) * hm[2] / 60;
    const n = parseFloat(s.replace(/[^\d.\-]/g, ''));
    return isNaN(n) ? 0 : n;
  };
  const settledIn = v => { const s = norm(v); return !!s && !/未|否|^N$|^0$|^false$/i.test(s) && /已|是|^Y$|^1$|^true$/i.test(s); };
  /**
   * 二維陣列 → { rows:[{no, name, dept, leave, start, end, avail, used, remain, settled}], headers, map, skipped, err }
   * err：nohead（找不到標題列）、nocol（少了必要欄位，missing 列出）、nodate（沒有日期欄）、notot（沒有補休的列）、empty（沒有資料列）
   */
  function parse(aoa, want){
    want = want || '補休';
    const rowsIn = Array.isArray(aoa) ? aoa : [];
    let hi = -1;
    for (let i = 0; i < Math.min(rowsIn.length, 15); i++) {
      const hs = (rowsIn[i] || []).map(norm);
      if (hs.some(h => /姓名/.test(h)) && hs.some(h => /剩餘|可用|已用|時數/.test(h))) { hi = i; break; }
    }
    if (hi < 0) return { err: 'nohead', headers: (rowsIn.find(r => r && r.some(v => String(v).trim())) || []).map(String).slice(0, 30), rows: [] };
    const headers = rowsIn[hi].map(v => String(v == null ? '' : v).trim()), map = mapHeader(headers);
    const missing = [['name', '姓名'], ['avail', '可用時數']].filter(([k]) => !(k in map)).map(x => x[1]);
    if (!('remain' in map) && !('used' in map)) missing.push('剩餘時數');
    if (missing.length) return { err: 'nocol', missing, headers, map, rows: [] };
    const rangeCol = !('start' in map) && 'end' in map;
    if (!('start' in map) && !('end' in map)) return { err: 'nodate', headers, map, rows: [] };
    const all = [];
    let skipped = 0;
    for (const r of rowsIn.slice(hi + 1)) {
      if (!r || !r.some(v => String(v == null ? '' : v).trim())) continue;
      const g = k => (k in map ? r[map[k]] : '');
      const name = String(g('name') || '').trim();
      if (!name || /^(合計|總計|小計)$/.test(name)) { skipped++; continue; }
      const ds = 'start' in map ? datesIn(g('start')) : [], es = 'end' in map ? datesIn(g('end')) : [];
      const start = ds[0] || (rangeCol && es.length >= 2 ? es[0] : ''), end = ds.length >= 2 ? ds[1] : es.length ? es[es.length - 1] : '';
      const avail = hoursIn(g('avail')), used = hoursIn(g('used')), remain = 'remain' in map ? hoursIn(g('remain')) : avail - used;
      all.push({ no: String(g('no') || '').trim(), name, dept: String(g('dept') || '').trim(), leave: String(g('leave') || '').trim(), start, end, avail, used, remain, settled: settledIn(g('settle')) });
    }
    if (!all.length) return { err: 'empty', headers, map, rows: [] };
    let rows = all;
    if ('leave' in map) {
      rows = all.filter(x => x.leave.includes(want));
      if (!rows.length) return { err: 'notot', headers, map, leaves: [...new Set(all.map(x => x.leave))].slice(0, 20), rows: [] };
    }
    const noDate = rows.filter(x => !x.start).length;
    if (noDate === rows.length) return { err: 'nodate', headers, map, rows: [] };
    return { rows, headers, map, skipped, other: all.length - rows.length, rangeCol };
  }

  /* ---------- 部門 ---------- */
  const DEPT_ORDER = ['生產', '物管', '行銷', '管理', '通路', '電商', '永康', '京站', 'A11'];
  /** Apollo 部門名稱 → 工作台用的短名（不認得的：去掉「(新)」和結尾的 組／部／店／百貨） */
  function deptShort(d){
    const s = norm(d);
    if (!s) return '（未分部門）';
    if (/A11/i.test(s)) return 'A11';
    if (/東橋|永康/.test(s)) return '永康';
    if (/京站/.test(s)) return '京站';
    if (/^生產/.test(s)) return '生產';
    if (/物管|物流/.test(s)) return '物管';
    if (/行銷/.test(s)) return '行銷';
    if (/^(管理|財會|資材)/.test(s)) return '管理';
    const t = s.replace(/\(新\)/g, '').replace(/(組|部|店|百貨)$/, '');
    return t || s;
  }
  const deptRank = s => { const i = DEPT_ORDER.indexOf(s); return i < 0 ? DEPT_ORDER.length : i; };
  const byNo = (a, b) => String(a.no).localeCompare(String(b.no), 'en', { numeric: true, sensitivity: 'base' }) || a.name.localeCompare(b.name, 'zh-Hant');

  /* ---------- 計算 ---------- */
  const r2 = n => Math.round(n * 100) / 100;
  const prevMonth = ym => { const y = +ym.slice(0, 4), m = +ym.slice(5, 7); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; };
  /**
   * rows（parse 的結果）＋統計日 → { asOf, month, prev, people:[{dept, no, name, c, d, e, f}], tot:{c,d,e,f}, older:[{no, name, h}], unknown:[部門原名], settled, noDate, future }
   * c＝M 月加班時數、d＝M 月加班剩餘、e＝M-1 月剩餘（M 月薪資結算）、f＝d＋e
   */
  function compute(rows, asOf){
    const M = String(asOf).slice(0, 7), P = prevMonth(M);
    const per = new Map();
    let settled = 0, noDate = 0, future = 0;
    for (const x of rows || []) {
      const key = x.no || x.name;
      if (!per.has(key)) per.set(key, { no: x.no, name: x.name, depts: [], c: 0, d: 0, e: 0, old: 0 });
      const p = per.get(key);
      p.depts.push([x.start || '', x.dept]);
      if (!x.start) { noDate++; continue; }
      const rem = x.settled ? 0 : x.remain, ym = x.start.slice(0, 7);
      if (x.settled && x.remain) settled++;
      if (ym === M) { p.c += x.avail; p.d += rem; }
      else if (ym === P) p.e += rem;
      else if (ym < P) p.old += rem;
      else future++;
    }
    const unknown = new Set();
    const people = [...per.values()].map(p => {
      const raw = (p.depts.slice().sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).pop() || ['', ''])[1];   // 最近一筆的部門
      const dept = deptShort(raw);
      if (deptRank(dept) >= DEPT_ORDER.length) unknown.add(raw || '（未分部門）');
      return { dept, no: p.no, name: p.name, c: r2(p.c), d: r2(p.d), e: r2(p.e), f: r2(p.d + p.e), old: r2(p.old) };
    }).sort((a, b) => deptRank(a.dept) - deptRank(b.dept) || (deptRank(a.dept) >= DEPT_ORDER.length ? a.dept.localeCompare(b.dept, 'zh-Hant') : 0) || byNo(a, b));
    const tot = people.reduce((t, p) => ({ c: t.c + p.c, d: t.d + p.d, e: t.e + p.e, f: t.f + p.f }), { c: 0, d: 0, e: 0, f: 0 });
    Object.keys(tot).forEach(k => { tot[k] = r2(tot[k]); });
    return { asOf, month: M, prev: P, people: people.map(({ old, ...p }) => p), tot,
      older: people.filter(p => p.old > 0).map(p => ({ no: p.no, name: p.name, h: p.old })), unknown: [...unknown], settled, noDate, future };
  }

  /* ---------- 輸出：表格、LINE 文字 ---------- */
  const fmt = n => { const v = Math.round((Number(n) || 0) * 100) / 100; return String(v); };
  const mo = ym => +String(ym).slice(5, 7);
  /** 週報紀錄（存在資料類別 ot）→ 表格（第一列標題、最後是總計和說明）；rec.rows＝[[部門, 工號, 姓名, c, d, e, f]] */
  function table(rec){
    const m = mo(rec.month), pm = mo(rec.prev);
    const out = [['部門', '姓名', `${m}月加班\n時數`, `${m}月加班剩餘\n時數`, `${pm}月剩餘加班時數\n(${m}月薪資結算)`, '目前總剩餘加班\n時數']];
    for (const r of rec.rows) out.push([r[0], r[2], r[3], r[4], r[5], r[6]]);
    out.push(['總計', '', rec.tot[0], rec.tot[1], rec.tot[2], rec.tot[3]]);
    return out;
  }
  /** 發給主管群組的文字（LINE 一則最多 5000 字） */
  function lineText(rec){
    const m = mo(rec.month), pm = mo(rec.prev);
    const L = [`【加班補休時數】統計至 ${rec.label}`, `每人四個數字：${m}月加班／${m}月加班剩餘／${pm}月剩餘（${m}月薪資結算）／目前總剩餘（小時）`];
    let dept = null;
    for (const r of rec.rows) {
      if (r[0] !== dept) { dept = r[0]; L.push('', `▍${dept}`); }
      L.push(`${r[2]} ${fmt(r[3])}／${fmt(r[4])}／${fmt(r[5])}／${fmt(r[6])}`);
    }
    L.push('', `總計 ${rec.tot.map(fmt).join('／')}`);
    const s = L.join('\n');
    return s.length > 4900 ? s.slice(0, 4880) + '\n…（太長，請看圖片）' : s;
  }
  /** 一次讀到的結果 → 要存的週報紀錄 */
  function record(rep, o){
    return { id: o.id, label: o.label, at: o.at, by: o.by || '', src: o.src || '', asOf: rep.asOf, month: rep.month, prev: rep.prev,
      rows: rep.people.map(p => [p.dept, p.no, p.name, p.c, p.d, p.e, p.f]), tot: [rep.tot.c, rep.tot.d, rep.tot.e, rep.tot.f], notes: o.notes || [] };
  }

  /* ---------- 圖片（給主管看；版面同工作台：部門合併儲存格、薪資結算那欄上底色、最下面一行統計時間）---------- */
  const C = { green: '#0F3F25', bg: '#F5EDD8', text: '#1E160E', gold: '#C9A050', goldLight: '#E8C97A', white: '#FFFFFF' };
  const FONT = '"Noto Sans TC", "Microsoft JhengHei", "PingFang TC", sans-serif';
  function drawPng(rec, doc){
    const rows = table(rec), W = [84, 96, 120, 128, 176, 140], mx = 20, my = 20, H0 = 52, H = 30, HT = 32, HN = 36, S = 2;
    const n = rows.length, tw = W.reduce((a, b) => a + b, 0);
    const cv = (doc || document).createElement('canvas');
    cv.width = (tw + mx * 2) * S; cv.height = (H0 + (n - 2) * H + HT + HN + my * 2) * S;
    const g = cv.getContext('2d');
    g.scale(S, S);
    g.fillStyle = C.bg; g.fillRect(0, 0, tw + mx * 2, cv.height / S);
    const xs = [mx]; W.forEach((w, i) => xs.push(xs[i] + w));
    const yOf = i => my + (i === 0 ? 0 : H0 + (i - 1) * H), hOf = i => (i === 0 ? H0 : i === n - 1 ? HT : H);
    const text = (s, x, y, w, h, font, color) => {
      g.font = font; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
      const ls = String(s).split('\n'), lh = 19, y0 = y + h / 2 - (ls.length - 1) * lh / 2;
      ls.forEach((l, k) => g.fillText(l, x + w / 2, y0 + k * lh, w - 6));
    };
    const box = (x, y, w, h, fill) => { g.fillStyle = fill; g.fillRect(x, y, w, h); g.strokeStyle = C.text; g.lineWidth = 1; g.strokeRect(x + 0.5, y + 0.5, w, h); };
    // 標題列
    rows[0].forEach((v, c) => { box(xs[c], yOf(0), W[c], H0, c === 4 ? C.goldLight : C.green); text(v, xs[c], yOf(0), W[c], H0, `700 14px ${FONT}`, c === 4 ? C.text : C.bg); });
    // 部門（同部門合併）
    for (let i = 1; i < n - 1;) {
      let j = i; while (j + 1 < n - 1 && rows[j + 1][0] === rows[i][0]) j++;
      const y = yOf(i), h = yOf(j) + hOf(j) - y;
      box(xs[0], y, W[0], h, C.white); text(rows[i][0], xs[0], y, W[0], h, `500 15px ${FONT}`, C.text);
      i = j + 1;
    }
    for (let i = 1; i < n - 1; i++) for (let c = 1; c < 6; c++) {
      box(xs[c], yOf(i), W[c], H, c === 4 ? C.goldLight : C.white);
      text(c === 1 ? rows[i][c] : fmt(rows[i][c]), xs[c], yOf(i), W[c], H, `${c === 5 ? 700 : 400} 15px ${FONT}`, C.text);
    }
    // 總計
    const yt = yOf(n - 1);
    box(xs[0], yt, W[0] + W[1], HT, C.bg); text('總計', xs[0], yt, W[0] + W[1], HT, `700 15px ${FONT}`, C.text);
    for (let c = 2; c < 6; c++) { box(xs[c], yt, W[c], HT, c === 4 ? C.goldLight : C.bg); text(fmt(rows[n - 1][c]), xs[c], yt, W[c], HT, `700 15px ${FONT}`, C.text); }
    text(`以上資料統計至 ${rec.label}`, mx, yt + HT + 4, tw, HN - 4, `700 15px ${FONT}`, C.green);
    return cv;
  }

  /* ---------- LINE 表格卡片（Flex Message）：「發給主管群組」用（2026-12-05 使用者選「群組裡直接顯示表格」；LINE 機器人不能傳檔案）----------
   * 回傳要發的 LINE 訊息陣列（每則 { type:'flex', altText, contents }），雲端後端 notifySend 照發（只檢查形狀和大小）。
   * 一張卡片放不下就分成好幾張左右滑（carousel，一則最多 12 張）；LINE 上限 bubble 30 KB、carousel 50 KB（UTF-8），這裡抓 22 KB／47 KB 留餘裕；
   * 還放不下就分成好幾則，超過 FLEX_MAX 則丟錯（請人資改傳圖片）。跟表格一樣不放員工編號；o.url＝主管唯讀連結（最後一張卡片下面的按鈕）。 */
  const FLEX_BUBBLE = 22000, FLEX_MSG = 47000, FLEX_MAX = 4, FLEX_CARDS = 12;   // 兩張 22 KB 的卡片剛好放進一則（50 KB）
  const u8 = s => s.length + (s.match(/[^\x00-\x7f]/g) || []).length * 2;   // UTF-8 位元組（中文算 3 個，只會估多）
  const js8 = o => u8(JSON.stringify(o));
  function flex(rec, o){
    o = o || {};
    const m = mo(rec.month), pm = mo(rec.prev), url = typeof o.url === 'string' && /^https?:\/\/\S+$/.test(o.url) && o.url.length <= 1000 ? o.url : '';
    const T = (text, x) => Object.assign({ type: 'text', text: String(text) || '－', size: 'sm', color: C.text }, x);
    const B = { weight: 'bold' };
    // 一個部門＝一個橫的 box，裡面五個直欄（姓名＋四欄），比一人一列省一半大小；文字都不換行，各欄的列會對齊。
    // 第三欄＝上個月剩餘、這個月薪資結算，跟表格一樣特別標出來（公爵綠粗體）
    const cell = (v, k, bold) => T(fmt(v), Object.assign({ align: 'end' }, bold || k === 2 ? B : {}, k === 2 ? { color: C.green } : {}));
    const block = (ppl, bold) => ({ type: 'box', layout: 'horizontal', spacing: 'sm', contents: [{ type: 'box', layout: 'vertical', flex: 4, contents: ppl.map(p => T(p.name, bold ? B : {})) }]
      .concat([0, 1, 2, 3].map(k => ({ type: 'box', layout: 'vertical', flex: 3, contents: ppl.map(p => cell(p.v[k], k, bold)) }))) });
    const head = { type: 'box', layout: 'horizontal', spacing: 'sm', contents: [T('姓名', { flex: 4, size: 'xxs', color: C.green, weight: 'bold', gravity: 'bottom' })]
      .concat([`${m}月\n加班`, `${m}月\n剩餘`, `${pm}月\n剩餘※`, '目前\n總剩餘'].map(h => T(h, { flex: 3, size: 'xxs', align: 'end', wrap: true, color: C.green, weight: 'bold', gravity: 'bottom' }))) };
    const sep = () => ({ type: 'separator', margin: 'sm', color: C.goldLight });
    const deptT = d => T(d, { weight: 'bold', color: C.green, margin: 'lg' });
    const bubble = (items, i, n, last) => {
      const b = { type: 'bubble', size: 'giga',
        header: { type: 'box', layout: 'vertical', backgroundColor: C.green, paddingAll: '16px', contents: [
          T('加班補休時數' + (n > 1 ? `（${i}/${n}）` : ''), { size: 'lg', weight: 'bold', color: C.bg }),
          T(`統計至 ${rec.label}・單位：小時`, { color: C.gold, margin: 'sm', wrap: true })] },
        body: { type: 'box', layout: 'vertical', backgroundColor: C.bg, spacing: 'xs', contents: [head, sep()].concat(items, last ? [sep(), block([{ name: '總計', v: rec.tot }], true)] : []) } };
      if (last) b.footer = { type: 'box', layout: 'vertical', backgroundColor: C.bg, spacing: 'sm', contents: [T(`※ ${pm}月剩餘的加班時數在${m}月薪資結算。`, { size: 'xxs', wrap: true })]
        .concat(url ? [{ type: 'button', style: 'primary', color: C.green, height: 'sm', action: { type: 'uri', label: '看完整的表、以前的週報', uri: url } }] : []) };
      return b;
    };
    // 先把人分到每張卡片（每張都留標題、欄名、總計、按鈕的空間）；一個部門放不下就接到下一張，標「（續）」
    const BASE = js8(bubble([], 99, 99, true)) + 100, pages = [];
    let cur = [], size = BASE, open = null;
    const ovh = d => js8(deptT(d + '（續）')) + js8(block([])) + 4;
    const close = () => { if (open && open.ppl.length) cur.push(deptT(open.dept + (open.cont ? '（續）' : '')), block(open.ppl)); open = null; };
    for (const r of rec.rows) {
      const p = { name: r[2], v: r.slice(3, 7) }, ps = js8(T(p.name)) + [0, 1, 2, 3].reduce((a, k) => a + js8(cell(p.v[k], k)) + 1, 1);
      if (!open || open.dept !== r[0]) { close(); open = { dept: r[0], ppl: [], cont: false }; size += ovh(r[0]); }
      if (size + ps > FLEX_BUBBLE && (cur.length || open.ppl.length)) {
        const d = open.dept, had = open.ppl.length > 0;
        close(); pages.push(cur); cur = []; size = BASE + ovh(d); open = { dept: d, ppl: [], cont: had };
      }
      open.ppl.push(p); size += ps;
    }
    close(); pages.push(cur);
    const cards = pages.map((p, i) => bubble(p, i + 1, pages.length, i === pages.length - 1));
    // 再把卡片分到每則訊息
    const msgs = [];
    let grp = [], gs = 0;
    for (const b of cards) {
      const s = js8(b) + 1;
      if (grp.length && (grp.length >= FLEX_CARDS || gs + s > FLEX_MSG)) { msgs.push(grp); grp = []; gs = 0; }
      grp.push(b); gs += s;
    }
    msgs.push(grp);
    if (msgs.length > FLEX_MAX) throw new Error(`人太多（${rec.rows.length} 人），LINE 表格放不下；請按「下載圖片」自己傳到群組。`);
    return msgs.map((g, i) => ({ type: 'flex', altText: `加班補休時數 統計至 ${rec.label}` + (msgs.length > 1 ? `（${i + 1}/${msgs.length}）` : ''),
      contents: g.length === 1 ? g[0] : { type: 'carousel', contents: g } }));
  }

  root.HROt = { readXlsx, parse, compute, record, table, lineText, flex, drawPng, deptShort, mapHeader, serialDate, prevMonth, fmt, DEPT_ORDER };
})(typeof window !== 'undefined' ? window : globalThis);
