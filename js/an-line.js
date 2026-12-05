/*
 * 出缺勤異常發到 LINE 的表格卡片（例行工作頁「出缺勤異常」的「發給主管群組」；畫面在 app.js 的 an*）
 * 2026-12-06 使用者：出缺勤異常也要跟加班補休時數一樣，在 LINE 群組直接顯示表格（加班補休的在 ot-hours.js HROt.flex）。
 * 雲端後端 notifySend 收 flex（第 44 版起）：最多 4 則（前面可以再加一句 note），一則最多 12 張卡片、50 KB。
 * 依部門分段（跟看板一樣的順序），每一列：姓名／日期／異常；同一個人接著的列，姓名寫「〃」。沒有員工編號。
 * 一列＝一個橫的 box（異常的說明會換行，所以不能像加班補休那樣用直欄）。一個部門放不下就接到下一張，標「（續）」。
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
   * 回傳 LINE 訊息陣列（type:'flex'），沒有異常回 []；放不下會丟錯。
   */
  function flex(groups, o) {
    o = o || {};
    const n = groups.reduce((a, [, l]) => a + l.length, 0);
    if (!n) return [];
    const range = `${md(o.from)}～${md(o.to)}`;
    const T = (text, x) => Object.assign({ type: 'text', text: String(text || '').trim() || '－', size: 'sm', color: C.text }, x);
    const B = { weight: 'bold' };
    const what = x => {
      const t = T(x.kind + (x.detail ? '：' + x.detail : ''), { wrap: true });
      return (x.forms || []).length ? { type: 'box', layout: 'vertical', flex: 7, contents: [t, T('已申請：' + x.forms.join('、'), { size: 'xs', wrap: true, color: C.green, weight: 'bold' })] }
        : Object.assign(t, { flex: 7 });
    };
    const row = (x, same) => ({ type: 'box', layout: 'horizontal', spacing: 'sm', contents: [T(same ? '〃' : x.name, Object.assign({ flex: 3, wrap: true }, same ? {} : B)), T(day(x.date), { flex: 3 }), what(x)] });
    const head = { type: 'box', layout: 'horizontal', spacing: 'sm', contents: [['姓名', 3], ['日期', 3], ['異常', 7]].map(([h, f]) => T(h, { flex: f, size: 'xxs', color: C.green, weight: 'bold' })) };
    const sep = () => ({ type: 'separator', margin: 'sm', color: C.goldLight });
    const deptT = t => T(t, { weight: 'bold', color: C.green, margin: 'lg' });
    const sub = `${range}・${o.noForm ? '還沒補單的 ' : ''}${n} 筆、${o.people || new Set(groups.flatMap(([, l]) => l.map(x => x.name))).size} 人`;
    const more = Number(o.total) > n ? `Apollo 有 ${o.total} 筆，這裡只列前 ${n} 筆；其他的請看 Excel 明細或 Apollo「打卡紀錄維護 → 異常紀錄」。` : '';
    const bubble = (items, i, cnt, first, last) => {
      const b = { type: 'bubble', size: 'giga',
        header: { type: 'box', layout: 'vertical', backgroundColor: C.green, paddingAll: '16px', contents: [
          T('出缺勤異常' + (cnt > 1 ? `（${i}/${cnt}）` : ''), { size: 'lg', weight: 'bold', color: C.bg }),
          T(sub, { color: C.gold, margin: 'sm', wrap: true })] },
        body: { type: 'box', layout: 'vertical', backgroundColor: C.bg, spacing: 'sm', contents: (first ? [T('請各部門主管協助確認，需要補單的請提醒同仁補單。', { wrap: true, margin: 'none' })] : []).concat([head, sep()], items) } };
      if (last) b.footer = { type: 'box', layout: 'vertical', backgroundColor: C.bg, spacing: 'sm', contents: [T(o.noForm ? '※ 只列 Apollo 還沒補單的異常。' : '※ 已補單的標「已申請」。', { size: 'xxs', wrap: true })]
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
    if (msgs.length > FLEX_MAX) throw new Error(`異常太多（${n} 筆），LINE 表格放不下；請按「下載 Excel」自己傳到群組，或把日期區間縮短再抓一次。`);
    return msgs.map((g, i) => ({ type: 'flex', altText: `出缺勤異常 ${range}` + (msgs.length > 1 ? `（${i + 1}/${msgs.length}）` : ''),
      contents: g.length === 1 ? g[0] : { type: 'carousel', contents: g } }));
  }

  root.HRAn = { flex };
})(typeof window !== 'undefined' ? window : globalThis);
