/*
 * 出缺勤異常發到 LINE 的表格卡片（例行工作頁「出缺勤異常」的「發給主管群組」；畫面在 app.js 的 an*）
 * 2026-12-06 使用者：出缺勤異常也要跟加班補休時數一樣，在 LINE 群組直接顯示表格（加班補休的在 ot-hours.js HROt.flex）。
 * 雲端後端 notifySend 收 flex（第 44 版起）：最多 4 則（前面可以再加一句 note），一則最多 12 張卡片、50 KB。
 * 依部門分段（跟看板一樣的順序），每一列：姓名／日期／異常；同一個人接著的列，姓名寫「〃」。沒有員工編號。
 * 一列＝一個橫的 box（異常的說明會換行，所以不能像加班補休那樣用直欄）。一個部門放不下就接到下一張，標「（續）」。
 * 2026-12-06 使用者：所有發到 LINE 的都做成表、不要下載 Excel → 沒有異常也發一張卡片（不再發文字）；總覽「發給執行長」也是表格（HRAn.ap）。
 */
(function (root) {
  'use strict';
  const C = { green: '#0F3F25', bg: '#F5EDD8', text: '#1E160E', gold: '#C9A050', goldLight: '#E8C97A' };
  const FLEX_BUBBLE = 22000, FLEX_MSG = 47000, FLEX_MAX = 4, FLEX_CARDS = 12;   // 跟 HROt.flex 一樣：兩張 22 KB 的卡片放進一則（50 KB）
  const u8 = s => s.length + (s.match(/[^\x00-\x7f]/g) || []).length * 2;   // UTF-8 位元組（中文算 3 個，只會估多）
  const js8 = o => u8(JSON.stringify(o));
  const WD = '日一二三四五六';
  const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const md = s => isDate(s) ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : '';
  const day = s => isDate(s) ? `${md(s)} ${WD[new Date(s + 'T00:00:00').getDay()]}` : '－';

  /**
   * groups：[[部門, [{ name, date, kind, detail, forms }]]]（app.js anGroups() 的順序）
   * o：{ from, to, noForm, people, total }
   * 回傳 LINE 訊息陣列（type:'flex'）；沒有異常是一張寫「沒有異常」的卡片；放不下會丟錯。
   */
  function flex(groups, o) {
    o = o || {};
    const n = groups.reduce((a, [, l]) => a + l.length, 0);
    const range = `${md(o.from)}～${md(o.to)}`;
    const T = (text, x) => Object.assign({ type: 'text', text: String(text || '').trim() || '－', size: 'sm', color: C.text }, x);
    const B = { weight: 'bold' };
    if (!n) return [{ type: 'flex', altText: `出缺勤異常 ${range}：沒有異常`, contents: { type: 'bubble', size: 'mega',
      header: { type: 'box', layout: 'vertical', backgroundColor: C.green, paddingAll: '16px', contents: [T('出缺勤異常', { size: 'lg', weight: 'bold', color: C.bg }), T(range, { color: C.gold, margin: 'sm' })] },
      body: { type: 'box', layout: 'vertical', backgroundColor: C.bg, contents: [T(`這段期間 Apollo 沒有${o.noForm ? '還沒補單的' : ''}出缺勤異常。`, { wrap: true })] } } }];
    const what = x => {
      const t = T(x.kind + (x.detail ? '：' + x.detail : ''), { wrap: true });
      const sub = [];
      if ((x.forms || []).length) sub.push(T('已申請：' + x.forms.join('、'), { size: 'xs', wrap: true, color: C.green, weight: 'bold' }));
      if ((x.lv || []).length) sub.push(T('當天有請假：' + x.lv.join('、') + (x.miss ? `（${x.miss}）` : ''), { size: 'xs', wrap: true }));   // v104：對照 Apollo 假單；v105：沒蓋過的寫差哪一段
      return sub.length ? { type: 'box', layout: 'vertical', flex: 7, contents: [t].concat(sub) } : Object.assign(t, { flex: 7 });
    };
    const row = (x, same) => ({ type: 'box', layout: 'horizontal', spacing: 'sm', contents: [T(same ? '〃' : x.name, Object.assign({ flex: 3, wrap: true }, same ? {} : B)), T(day(x.date), { flex: 3 }), what(x)] });
    const head = { type: 'box', layout: 'horizontal', spacing: 'sm', contents: [['姓名', 3], ['日期', 3], ['異常', 7]].map(([h, f]) => T(h, { flex: f, size: 'xxs', color: C.green, weight: 'bold' })) };
    const sep = () => ({ type: 'separator', margin: 'sm', color: C.goldLight });
    const deptT = t => T(t, { weight: 'bold', color: C.green, margin: 'lg' });
    const sub = `${range}・${o.noForm ? '還沒補單的 ' : ''}${n} 筆、${o.people || new Set(groups.flatMap(([, l]) => l.map(x => x.name))).size} 人`;
    const more = Number(o.total) > n ? `Apollo 有 ${o.total} 筆，這裡只列前 ${n} 筆；其他的請看 Apollo「打卡紀錄維護 → 異常紀錄」。` : '';
    const bubble = (items, i, cnt, first, last) => {
      const b = { type: 'bubble', size: 'giga',
        header: { type: 'box', layout: 'vertical', backgroundColor: C.green, paddingAll: '16px', contents: [
          T('出缺勤異常' + (cnt > 1 ? `（${i}/${cnt}）` : ''), { size: 'lg', weight: 'bold', color: C.bg }),
          T(sub, { color: C.gold, margin: 'sm', wrap: true })] },
        body: { type: 'box', layout: 'vertical', backgroundColor: C.bg, spacing: 'sm', contents: (first ? [T('請各部門主管協助確認，需要補單的請提醒同仁補單。', { wrap: true, margin: 'none' })] : []).concat([head, sep()], items) } };
      if (last) b.footer = { type: 'box', layout: 'vertical', backgroundColor: C.bg, spacing: 'sm', contents: [T(o.noForm ? '※ 只列 Apollo 還沒補單的異常。' : '※ 已補單的標「已申請」。', { size: 'xxs', wrap: true })]
        .concat(o.skipNote ? [T('※ ' + o.skipNote, { size: 'xxs', wrap: true })] : [])
        .concat(more ? [T(more, { size: 'xxs', wrap: true })] : []) };
      return b;
    };
    // 先把每一列分到卡片（每張都留標題、欄名、說明的空間）；部門名稱跟它的第一列放同一張。
    // 一個部門放不下就接到下一張，標「（續）」，那張的第一列寫姓名不寫〃
    const BASE = js8(bubble([], 99, 99, true, true)) + 100, pages = [];
    let cur = [], size = BASE;
    for (const [dept, list] of groups) {
      let title = deptT(`${dept}（${list.length} 筆）`), prev = '';
      for (const x of list) {
        let r = row(x, prev === x.name), s = js8(r) + 1 + (title ? js8(title) + 1 : 0);
        if (size + s > FLEX_BUBBLE && cur.length) {
          pages.push(cur); cur = []; size = BASE;
          if (!title) title = deptT(`${dept}（續）`);
          r = row(x, false); s = js8(r) + 1 + js8(title) + 1;
        }
        if (title) { cur.push(title); title = null; }
        cur.push(r); size += s; prev = x.name;
      }
    }
    pages.push(cur);
    const cards = pages.map((p, i) => bubble(p, i + 1, pages.length, i === 0, i === pages.length - 1));
    // 再把卡片分到每則訊息
    const msgs = [];
    let grp = [], gs = 0;
    for (const b of cards) {
      const s = js8(b) + 1;
      if (grp.length && (grp.length >= FLEX_CARDS || gs + s > FLEX_MSG)) { msgs.push(grp); grp = []; gs = 0; }
      grp.push(b); gs += s;
    }
    msgs.push(grp);
    if (msgs.length > FLEX_MAX) throw new Error(`異常太多（${n} 筆），一次發不完；請把日期區間縮短（例如分上半月、下半月）再抓一次、分兩次發。`);
    return msgs.map((g, i) => ({ type: 'flex', altText: `出缺勤異常 ${range}` + (msgs.length > 1 ? `（${i + 1}/${msgs.length}）` : ''),
      contents: g.length === 1 ? g[0] : { type: 'carousel', contents: g } }));
  }

  /* ---------- 異常對照請假（v104，2026-12-07 使用者：遲到、公事加班無對應加班單不需要；打卡異常還要去抓他是否有請假，做核對）---------- */
  const SKIP = [['遲到', /^遲到/], ['公事加班無對應加班單', /^公事加班無對應加班單/]];   // Apollo 原文：「遲到3分鐘」「公事加班無對應加班單」（2026-12-07 正式環境 11 月看過）
  /** 拿掉不用處理的異常 → { rows, skip:[[類型, 筆數]] }（沒有的類型不列） */
  function skip(rows) {
    const n = SKIP.map(() => 0), out = [];
    for (const x of rows || []) { const i = SKIP.findIndex(([, re]) => re.test(String((x && x.kind) || ''))); if (i < 0) out.push(x); else n[i]++; }
    return { rows: out, skip: SKIP.map(([k], i) => [k, n[i]]).filter(([, c]) => c) };
  }
  const isDT = s => /^\d{4}-\d{2}-\d{2} \d{1,2}:\d{2}/.test(String(s || ''));
  const mins = t => { const m = /(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? +m[1] * 60 + +m[2] : NaN; };
  const hm = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  const LV_OFF = new Set([25, 70]);   // 已駁回、已撤銷的假單不算
  /** 假單在 d 這一天的時間 [開始, 結束]（分鐘；跨天的假，中間的日子整天）；不在這一天回 null */
  function lvOn(l, d) {
    const sd = l.start.slice(0, 10), ed = l.end.slice(0, 10);
    if (!(sd <= d && d <= ed)) return null;
    const s = sd === d ? mins(l.start.slice(11)) : 0, e = ed === d ? mins(l.end.slice(11)) : 1440;
    return Number.isFinite(s) && Number.isFinite(e) && e > s ? [s, e] : null;
  }
  /** 「特休 9:00～18:00」；跨天寫日期；還沒核准的寫（簽核中） */
  function lvText(l) {
    const sd = l.start.slice(0, 10), ed = l.end.slice(0, 10), name = String(l.leave || '請假').split(/\s*\n\s*/).filter(Boolean).join('＋');
    const a = hm(mins(l.start.slice(11))), b = hm(mins(l.end.slice(11)));
    return `${name} ${sd === ed ? `${a}～${b}` : `${md(sd)} ${a}～${md(ed)} ${b}`}${Number(l.status) === 50 ? '' : `（${String(l.statusName || '簽核中')}）`}`;
  }
  /** 打卡異常少掉的那一段 [開始, 結束]（分鐘）：晚打上班卡 N 分鐘＝上班卡往前 N 分鐘；提早打下班卡 N 分鐘＝下班卡往後 N 分鐘。看不出來回 null
   *  （小幫手 1.12.0 以前沒有班表時間時用；有班表時間用 judge()） */
  function gapOf(x, p) {
    if (x.kind !== '打卡異常' || !p) return null;
    let m = /晚打上班卡\s*(\d+)\s*分/.exec(x.detail || '');
    if (m) { const t = mins(p.in); return Number.isFinite(t) ? [t - +m[1], t] : null; }
    m = /提早打下班卡\s*(\d+)\s*分/.exec(x.detail || '');
    if (m) { const t = mins(p.out); return Number.isFinite(t) ? [t, t + +m[1]] : null; }
    return null;
  }
  /** 區間接起來（排序、重疊或相接的合併） */
  function merge(list) {
    const out = [];
    for (const [a, b] of list.slice().sort((p, q) => p[0] - q[0])) { const L = out[out.length - 1]; if (L && a <= L[1]) L[1] = Math.max(L[1], b); else out.push([a, b]); }
    return out;
  }
  /** [a, b] 裡第一段沒被 I 蓋到的 [開始, 結束]；整段都蓋到回 null */
  function hole(I, a, b) {
    let t = a;
    for (const [s, e] of I) { if (e <= t) continue; if (s > t) return [t, Math.min(s, b)]; t = Math.max(t, e); if (t >= b) return null; }
    return t < b ? [t, b] : null;
  }
  /** 小幫手 1.12.0 的 work（{ on:'YYYY-MM-DD HH:MM', off, rest:[[s, e]] }）→ 這一天的分鐘（隔天的加 1440） */
  function workMin(w, d) {
    if (!w || !isDT(w.on) || !isDT(w.off)) return null;
    const m = t => (t.slice(0, 10) === d ? 0 : t.slice(0, 10) > d ? 1440 : -1440) + mins(t.slice(11));
    const on = m(w.on), off = m(w.off);
    if (!(off > on)) return null;
    return { on, off, rest: (Array.isArray(w.rest) ? w.rest : []).filter(r => Array.isArray(r) && isDT(r[0]) && isDT(r[1])).map(([a, b]) => [m(a), m(b)]).filter(([a, b]) => b > a) };
  }
  const span = ([a, b]) => `${hm(a)}～${hm(b)}`;
  /**
   * 有班表時間時判斷請假有沒有蓋過（L＝已核准的假，接起來）：回 { why }＝蓋過、不用處理；{ miss }＝沒蓋過，寫差哪一段；null＝看不出來（請人資核對）
   *   打卡異常：晚打上班卡 N 分＝[上班, 上班＋N]、提早打下班卡 N 分＝[下班−N, 下班]，假＋休息時間整段蓋住
   *   休息開始／結束未打卡：休息之後到下班整段請假、休息之前從上班整段請假、或休息時間本身在假裡 → 不用打休息卡
   *   其他（上班／下班未打卡、曠職…）：上班到下班（扣休息）整天請假
   */
  function judge(x, w, L) {
    const LR = merge(L.concat(w.rest));
    if (x.kind === '打卡異常') {
      let g = null, m = /晚打上班卡\s*(\d+)\s*分/.exec(x.detail || '');
      if (m) g = [w.on, w.on + +m[1]];
      else if ((m = /提早打下班卡\s*(\d+)\s*分/.exec(x.detail || ''))) g = [w.off - +m[1], w.off];
      if (!g) return null;
      const h = hole(LR, g[0], g[1]);
      return h ? { miss: `${span(h)} 沒有請假` } : { why: `班表 ${span([w.on, w.off])}，${span(g)} 在假單裡` };
    }
    if (/^休息(開始|結束)未打卡$/.test(x.kind)) {
      if (!w.rest.length) return null;
      for (const r of w.rest) {
        if (!hole(L, r[0], r[1])) return { why: `休息 ${span(r)} 在假單裡` };
        if (r[1] < w.off && !hole(LR, r[1], w.off)) return { why: `休息 ${span(r)} 之後到下班都請假，不用打休息卡` };
        if (w.on < r[0] && !hole(LR, w.on, r[0])) return { why: `上班到休息 ${span(r)} 之前都請假，不用打休息卡` };
      }
      return { miss: `休息 ${span(w.rest[0])} 前後都要上班` };
    }
    const h = hole(LR, w.on, w.off);
    return h ? { miss: `不是整天請假（${span(h)} 沒有請假）` } : { why: `班表 ${span([w.on, w.off])} 整天請假` };
  }
  /**
   * rows：異常（app.js anRows() 的格式 { no, name, date, kind, detail, forms, work? }；work＝小幫手 1.12.0 帶的當天班表時間）
   * leaves：小幫手 t:'leaves' 的假單 [{ no, name, leave, start:'YYYY-MM-DD HH:MM', end, status, statusName }]
   * punches：小幫手 t:'punches' 的上下班打卡 [{ no, name, date, in:'HH:MM', out }]；沒讀就給 null（只有沒有班表時間的打卡異常會用到）
   * 回 { rows, ok }：
   *   ok＝請假蓋過、不用處理；多一個 why（例：休息 12:00～12:30 之後到下班都請假，不用打休息卡）
   *   rows＝其他的；當天有請假（已核准或簽核中）的多 lv:['特休 9:00～18:00', …]，
   *     算得出來沒蓋過的再多 miss（例：9:00～9:20 沒有請假）；沒有 miss＝看不出來，請人資核對
   */
  function check(rows, leaves, punches) {
    const lvs = (leaves || []).filter(l => l && !LV_OFF.has(Number(l.status)) && isDT(l.start) && isDT(l.end));
    const pk = x => (x.no || x.name) + '|' + x.date, pun = new Map((punches || []).filter(p => p && p.date).map(p => [pk(p), p]));
    const out = [], ok = [];
    for (const x of rows || []) {
      const ls = lvs.filter(l => (x.no ? l.no === x.no : l.name === x.name) && lvOn(l, x.date));
      if (!ls.length) { out.push(x); continue; }
      const y = Object.assign({}, x, { lv: ls.map(lvText) });
      const L = merge(ls.filter(l => Number(l.status) === 50).map(l => lvOn(l, x.date)));
      const w = workMin(x.work, x.date);
      let r = null;
      if (w && L.length) r = judge(x, w, L);
      else if (!w && L.length) {   // 沒有班表時間（小幫手 1.12.0 以前、讀不到）：打卡異常用打卡時間算
        const g = gapOf(x, pun.get(pk(x)));
        if (g && !hole(L, g[0], g[1])) { const p = pun.get(pk(x)); r = { why: `${/晚打/.test(x.detail) ? `${p.in.replace(/^0/, '')} 打上班卡` : `${p.out.replace(/^0/, '')} 打下班卡`}，${span(g)} 在假單裡` }; }
      }
      if (r && r.why) ok.push(Object.assign(y, { why: r.why }));
      else out.push(r && r.miss ? Object.assign(y, { miss: r.miss }) : y);
    }
    return { rows: out, ok };
  }

  /**
   * 總覽「Apollo 出勤・簽核 → 發給執行長」的表格卡片（2026-12-06 起，原本是一段文字）。
   * sum：app.js OA.sum ＝ { from, to, an:{ n, people, depts:[[部門, 筆數]] }, fm:{ total, byKind:[[表單, 張數]], byApprover:[[姓名, 張數]], oldest, truncated } 或 null, fmNote }
   * o：{ now }（測試用，預設現在）。回傳一則 LINE 訊息的陣列。
   */
  function ap(sum, o) {
    o = o || {};
    const d = o.now ? new Date(o.now) : new Date(), today = `${d.getMonth() + 1}/${d.getDate()}（${WD[d.getDay()]}）`;
    const T = (text, x) => Object.assign({ type: 'text', text: String(text == null ? '' : text).trim() || '－', size: 'sm', color: C.text }, x);
    const sep = () => ({ type: 'separator', margin: 'md', color: C.goldLight });
    const head = (t, n) => ({ type: 'box', layout: 'horizontal', margin: 'lg', contents: [T(t, { weight: 'bold', color: C.green, flex: 5, wrap: true }), T(n, { weight: 'bold', color: C.green, flex: 2, align: 'end' })] });
    const MAX = 12;
    const rows = (list, unit, label) => {
      const l = (list || []).slice(0, MAX).map(([k, v]) => ({ type: 'box', layout: 'horizontal', spacing: 'sm', contents: [T(k, { flex: 5, wrap: true }), T(`${v} ${unit}`, { flex: 2, align: 'end' })] }));
      if ((list || []).length > MAX) l.push(T(`…還有 ${list.length - MAX} 個${label}`, { size: 'xs', color: C.green }));
      return l;
    };
    const sub = t => T(t, { size: 'xs', color: C.green, weight: 'bold', margin: 'md' });
    const body = [];
    const fm = sum && sum.fm, an = (sum && sum.an) || { n: 0, people: 0, depts: [] };
    if (fm) {
      body.push(head('還沒簽完的表單', `${fm.total} 張`));
      if (fm.total) {
        if (fm.byKind.length) body.push(sub('表單'), ...rows(fm.byKind, '張', '表單'));
        if (fm.byApprover.length) body.push(sub('目前在誰那裡'), ...rows(fm.byApprover, '張', '人'));
        if (fm.oldest) body.push(T(`最早一張是 ${md(fm.oldest)} 送出的${fm.truncated ? '（表單太多，只讀了一部分）' : ''}。`, { size: 'xs', wrap: true, margin: 'md' }));
      } else body.push(T('Apollo 目前沒有還沒簽完的表單。', { wrap: true }));
      body.push(sep());
    } else if (sum && sum.fmNote) body.push(T(sum.fmNote, { size: 'xs', wrap: true }), sep());
    body.push(head(`本月還沒補單的出缺勤異常（${md(sum && sum.from)}～${md(sum && sum.to)}）`, `${an.n} 筆`));
    if (an.n) body.push(T(`${an.people} 人`, { size: 'xs', color: C.green }), ...rows(an.depts, '筆', '部門'));
    else body.push(T('本月沒有還沒補單的出缺勤異常。', { wrap: true }));
    const b = { type: 'bubble', size: 'mega',
      header: { type: 'box', layout: 'vertical', backgroundColor: C.green, paddingAll: '16px', contents: [T('人事提醒', { size: 'lg', weight: 'bold', color: C.bg }), T(`${today}・Apollo 出勤・簽核`, { color: C.gold, margin: 'sm', wrap: true })] },
      body: { type: 'box', layout: 'vertical', backgroundColor: C.bg, spacing: 'sm', contents: body } };
    if (fm && fm.total) b.footer = { type: 'box', layout: 'vertical', backgroundColor: C.bg, contents: [T('麻煩撥空到 Apollo 簽核，謝謝！', { weight: 'bold', wrap: true })] };
    return [{ type: 'flex', altText: `人事提醒 ${today}` + (fm ? `：還沒簽完的表單 ${fm.total} 張` : '') + `、出缺勤異常 ${an.n} 筆`, contents: b }];
  }

  /**
   * 到期提醒（例行工作「LINE 定時通知 → 到期提醒（自動）」，2026-12-06 v100）：看板排好哪一天發什麼，雲端後端到時間發。
   * rows：[{ title：工作手冊的項目, label：說明裡讀到的那一句, date：到期日, n：發的那天離到期還有幾天 }]（到期日早的在前）
   * o：{ date：發的那天 YYYY-MM-DD }。回傳一則 LINE 訊息的陣列；最多列 15 件，其他的請看看板。
   */
  function due(rows, o) {
    o = o || {};
    rows = rows || [];
    const T = (text, x) => Object.assign({ type: 'text', text: String(text == null ? '' : text).trim() || '－', size: 'sm', color: C.text }, x);
    const MAX = 15, list = rows.slice(0, MAX), y0 = String(o.date || '').slice(0, 4);
    const when = s => (isDate(s) && s.slice(0, 4) !== y0 ? s.slice(0, 4) + '/' : '') + day(s);
    const left = n => n > 0 ? `還有 ${n} 天` : n === 0 ? '今天到期' : `已過 ${-n} 天`;
    const lab = x => dueLab(x.title, x.label);
    const sep = () => ({ type: 'separator', margin: 'sm', color: C.goldLight });
    const head = { type: 'box', layout: 'horizontal', spacing: 'sm', contents: [['工作', 6], ['到期日', 3], ['', 3]].map(([h, f]) => T(h || ' ', { flex: f, size: 'xxs', color: C.green, weight: 'bold' })) };
    const row = x => ({ type: 'box', layout: 'horizontal', spacing: 'sm', contents: [
      { type: 'box', layout: 'vertical', flex: 6, contents: [T(x.title, { weight: 'bold', wrap: true })].concat(lab(x) ? [T(lab(x), { size: 'xs', wrap: true, color: C.green })] : []) },
      T(when(x.date), { flex: 3, wrap: true }),
      T(left(x.n), Object.assign({ flex: 3, wrap: true }, x.n === 0 ? { weight: 'bold', color: C.green } : {}))] });
    const body = [T('下面的工作快到期了。做完到看板打勾，後面就不會再提醒。', { size: 'xs', wrap: true }), head, sep()];
    list.forEach((x, i) => { if (i) body.push(sep()); body.push(row(x)); });
    if (rows.length > MAX) body.push(T(`…還有 ${rows.length - MAX} 件，請看看板「需要處理」。`, { size: 'xs', color: C.green, margin: 'md' }));
    const b = { type: 'bubble', size: 'mega',
      header: { type: 'box', layout: 'vertical', backgroundColor: C.green, paddingAll: '16px', contents: [T('到期提醒', { size: 'lg', weight: 'bold', color: C.bg }), T(`${day(o.date)}・${rows.length} 件`, { color: C.gold, margin: 'sm' })] },
      body: { type: 'box', layout: 'vertical', backgroundColor: C.bg, spacing: 'sm', contents: body } };
    const names = rows.slice(0, 2).map(x => x.title).join('、') + (rows.length > 2 ? ` 等 ${rows.length} 件` : '');
    return [{ type: 'flex', altText: `到期提醒 ${md(o.date)}：${names}`.slice(0, 400), contents: b }];
  }

  /** 到期提醒裡讀到的那一句：跟工作名稱一樣就不寫；以工作名稱開頭（例如「各類申報（每年 1 月）」）只留後面那段 */
  function dueLab(title, label) {
    title = String(title || ''); label = String(label || '').trim();
    if (!label || label === title) return '';
    return title && label.startsWith(title) ? label.slice(title.length).trim() : label;
  }

  root.HRAn = { flex, ap, due, dueLab, skip, check, gapOf, needPunch: (rows, leaves) => check(rows, leaves, null).rows.some(x => (x.lv || []).length && x.kind === '打卡異常' && !x.work && !x.miss) };
})(typeof window !== 'undefined' ? window : globalThis);
