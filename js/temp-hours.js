/*
 * 起士公爵｜支援時數（temp-hours.html#t=代碼，主管唯讀，不用登入；v131，雲端後端第 56 版）
 * 使用者（2026-12-31）：「主管需要看支援的時數與資料時，可以去哪裡確認呢？」
 * 人資在看板「檔期臨時工 → 總表 → 主管唯讀連結」產生、換新、停用；代碼放在 # 後面，不會出現在伺服器紀錄。
 * 讀資料 POST action=tmpView { t, m? } → { m 月份, months, now, rows:[{ d 日期, p 第幾位, n 姓名, dp 部門, e 檔期, i 簽到, o 簽退, x 隔天下班, s ok|on|miss, b 休息, a 休息是自動算的, l 暫離, w 總時數（分鐘）, j 支援項目 }] }
 *   只有公司支援（不含外包、移工）；後端不給時薪、金額、手機。
 */
(function () {
'use strict';
const URL_ = ((window.HR_CLOUD || {}).url || '').trim();
const T = (new URLSearchParams(location.hash.slice(1)).get('t') || '').toLowerCase();
const $ = s => document.querySelector(s);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const st = {info:null, err:'', busy:false, msg:'', tab:'who', ev:'', open:new Set()};
const WD = '日一二三四五六';
const day = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}（${WD[new Date(d + 'T00:00:00Z').getUTCDay()]}）`;
const mon = m => `${m.slice(0, 4)} 年 ${+m.slice(5)} 月`;
const hm = n => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;

async function api(action, body){
  const r = await fetch(URL_, {method:'POST', redirect:'follow', cache:'no-store', headers:{'Content-Type':'text/plain;charset=utf-8'},
    body: JSON.stringify(Object.assign({action, t:T}, body || {}))});
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(j.message || '系統忙碌中，請稍後再試'), {code:j.error});
  return j;
}
async function load(m, quiet){
  if (st.busy) return;
  if (!quiet) st.open.clear();   // 第幾位是照那個月編的，換月份就收起來
  st.busy = true; st.msg = ''; if (!quiet) render();
  try {
    const j = await api('tmpView', m ? {m} : {});
    st.info = j.info; st.err = '';
  } catch (e) {
    if (!st.info || e.code === 'expired' || e.code === 'unauthorized') {   // unauthorized：雲端後端還是舊版（沒有 tmpView）
      st.info = null;
      st.err = e.code === 'expired' ? e.message : e.code === 'unauthorized' ? '這個功能還沒開通（人資還沒更新雲端後端），請洽人資。' : '讀不到資料：' + (e.message || '請檢查網路後重新整理');
    } else if (!quiet) st.msg = '讀不到這個月：' + (e.message || '請檢查網路後再試');
  }
  st.busy = false; render();
}

const outText = r => r.o ? r.o + (r.x ? '（隔天）' : '') : r.s === 'on' ? '上班中' : '沒簽退';
/** 一個人一列：天數、時數；點開看每一天 */
function people(rows){
  const m = new Map();
  for (const r of rows) {
    if (!m.has(r.p)) m.set(r.p, {p:r.p, n:r.n, dp:r.dp, rows:[], days:new Set(), w:0, miss:0});
    const x = m.get(r.p); x.rows.push(r); if (!x.dp) x.dp = r.dp;
    if (r.s === 'ok') { x.days.add(r.d); x.w += r.w; } else if (r.s === 'miss') x.miss++;
  }
  return [...m.values()].sort((a, b) => String(a.dp || '～').localeCompare(String(b.dp || '～'), 'zh-Hant') || a.n.localeCompare(b.n, 'zh-Hant'));
}
function whoHtml(ps, many){
  return `<div class="ot-wrap"><table class="ot-table th-who"><caption class="vh">每個人的支援時數</caption>
    <thead><tr><th scope="col">夥伴</th><th scope="col">部門</th><th scope="col">天數</th><th scope="col">總時數</th></tr></thead>
    <tbody>${ps.map(x => { const o = st.open.has(x.p); return `<tr><th scope="row"><button type="button" class="th-n" data-go="open" data-p="${x.p}" aria-expanded="${o}">${o ? '▾' : '▸'} ${esc(x.n)}</button></th><td>${esc(x.dp)}</td><td class="num">${x.days.size}</td><td class="num ot-sum">${hm(x.w)}</td></tr>${o ? `<tr class="th-det"><td colspan="4"><ul>${x.rows.map(r => `<li><b>${day(r.d)}</b> ${esc(r.i || '—')}–${esc(outText(r))}${r.s === 'ok' ? `・<b>${hm(r.w)}</b>` : '・沒算時數'}${r.b ? `・休息 ${r.b} 分` : ''}${r.l ? `・暫離 ${r.l} 分` : ''}${many ? `<br><span>${esc(r.e)}</span>` : ''}${r.j ? `<br>${esc(r.j)}` : ''}</li>`).join('')}</ul></td></tr>` : ''}`; }).join('')}</tbody>
    <tfoot><tr><th scope="row" colspan="2">總計 ${ps.length} 人</th><td class="num">${ps.reduce((n, x) => n + x.days.size, 0)}</td><td class="num">${hm(ps.reduce((n, x) => n + x.w, 0))}</td></tr></tfoot></table></div>`;
}
/** 一筆一列：欄位照總表 */
function rowsHtml(rows, many){
  const H = ['日期', '夥伴', '簽到時間', '簽退時間', '休息時間', '暫離時間', '部門', '總時數', '支援項目'].concat(many ? '檔期' : []);
  return `<div class="ot-wrap"><table class="ot-table th-all"><caption class="vh">每一筆支援紀錄</caption>
    <thead><tr>${H.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(r => `<tr><td class="num">${day(r.d)}</td><th scope="row">${esc(r.n)}</th><td class="num">${esc(r.i)}</td><td class="num">${esc(outText(r))}</td><td class="num">${r.b ? hm(r.b) + (r.a ? '<small>自動</small>' : '') : ''}</td><td class="num">${r.l ? hm(r.l) : ''}</td><td>${esc(r.dp)}</td><td class="num ot-sum">${r.s === 'ok' ? hm(r.w) : ''}</td><td class="th-j">${esc(r.j)}</td>${many ? `<td>${esc(r.e)}</td>` : ''}</tr>`).join('')}</tbody>
    <tfoot><tr><th scope="row" colspan="7">總計 ${rows.length} 筆</th><td class="num">${hm(rows.reduce((n, r) => n + r.w, 0))}</td><td colspan="${many ? 2 : 1}"></td></tr></tfoot></table></div>`;
}
function render(){
  const main = $('#thp');
  if (st.err) { main.innerHTML = `<div class="ap-done"><h1>打不開這個連結</h1><p>${esc(st.err)}</p></div>`; return; }
  const I = st.info;
  if (!I) { main.innerHTML = '<p class="ap-loading">讀取中…</p>'; return; }
  const f = document.activeElement, fk = f && main.contains(f) ? f.id ? '#' + f.id : f.dataset.go ? `[data-go="${f.dataset.go}"]${f.dataset.p ? `[data-p="${f.dataset.p}"]` : ''}${f.dataset.v ? `[data-v="${f.dataset.v}"]` : ''}` : '' : '';
  const evs = [...new Set(I.rows.map(r => r.e))], many = evs.length > 1;
  if (st.ev && !evs.includes(st.ev)) st.ev = '';
  const rows = st.ev ? I.rows.filter(r => r.e === st.ev) : I.rows, ps = people(rows), miss = rows.filter(r => r.s === 'miss').length, on = rows.filter(r => r.s === 'on').length;
  const i = I.months.indexOf(I.m), dis = st.busy ? ' disabled' : '';
  main.innerHTML = `
    <div class="otv-bar">
      <div class="otv-f th-m"><label for="th-m">月份</label><select id="th-m"${dis}>${I.months.map(m => `<option value="${esc(m)}"${m === I.m ? ' selected' : ''}>${mon(m)}</option>`).join('')}</select></div>
      <button class="otv-b" type="button" data-go="older"${i >= I.months.length - 1 ? ' disabled' : dis}>◀ 前一月</button>
      <button class="otv-b" type="button" data-go="newer"${i <= 0 ? ' disabled' : dis}>後一月 ▶</button>
      ${many ? `<div class="otv-f"><label for="th-e">檔期</label><select id="th-e"><option value="">全部檔期</option>${evs.map(e => `<option${e === st.ev ? ' selected' : ''}>${esc(e)}</option>`).join('')}</select></div>` : ''}
    </div>
    ${st.busy ? '<p class="otv-msg" role="status">讀取中…</p>' : ''}${st.msg ? `<p class="otv-msg bad" role="alert">${esc(st.msg)}</p>` : ''}
    <p class="th-sum">${mon(I.m)}${!many && evs[0] ? `・${esc(evs[0])}` : st.ev ? `・${esc(st.ev)}` : ''}：<b>${ps.length}</b> 人・<b>${rows.length}</b> 筆・總時數 <b>${hm(rows.reduce((n, r) => n + r.w, 0))}</b></p>
    ${rows.length ? `<div class="th-tabs" role="group" aria-label="看法">${[['who', '每個人'], ['all', '每一筆']].map(([k, t]) => `<button class="otv-b" type="button" data-go="tab" data-v="${k}" aria-pressed="${st.tab === k}">${t}</button>`).join('')}</div>
    ${st.tab === 'who' ? whoHtml(ps, many && !st.ev) : rowsHtml(rows, many && !st.ev)}` : '<p class="th-none">這個月還沒有公司同事的支援紀錄。</p>'}
    ${miss || on ? `<p class="otv-note">${[on ? `${on} 筆還在上班` : '', miss ? `${miss} 筆沒有簽退（請洽人資補時間）` : ''].filter(Boolean).join('、')}，沒有算進總時數。</p>` : ''}
    <p class="otv-note">總時數＝簽退－簽到－休息－暫離（時：分）。${st.tab === 'who' ? '點名字看每一天。' : '休息標「自動」＝沒打休息卡，滿 4 小時自動算 30 分。'}只列公司同事的支援，不含外包、移工。</p>`;
  if (fk) { const g = main.querySelector(fk); if (g && !g.disabled) g.focus({preventScroll:true}); }
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-go]');
  if (!b || b.disabled || !st.info) return;
  const I = st.info, i = I.months.indexOf(I.m), a = b.dataset.go;
  if (a === 'older' && i < I.months.length - 1) load(I.months[i + 1]);
  else if (a === 'newer' && i > 0) load(I.months[i - 1]);
  else if (a === 'tab') { st.tab = b.dataset.v; render(); }
  else if (a === 'open') { const p = +b.dataset.p; if (!st.open.delete(p)) st.open.add(p); render(); }
});
document.addEventListener('change', e => {
  if (e.target.id === 'th-m') load(e.target.value);
  else if (e.target.id === 'th-e') { st.ev = e.target.value; render(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden && st.info) load(st.info.m, true); });

if (!URL_) { st.err = '網站設定少了雲端網址，請洽人資。'; render(); }
else if (!/^[0-9a-f]{32}$/.test(T)) { st.err = '這個連結不完整，請向人資重新索取，整段複製貼上。'; render(); }
else load();
})();
