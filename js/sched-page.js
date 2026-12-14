/*
 * 起士公爵｜部門班表填寫（sched.html，不用登入）
 * 網址：sched.html#t=部門連結代碼（人資在看板「班表」頁產生；代碼放在 # 後面，不會出現在伺服器紀錄）。
 * 讀班表 POST action=schInfo，存檔 POST action=schSave（只送有改的格子；send: true＝送出給人資）。
 * 格子、編輯視窗、工時檢查都在 sched-core.js（和看板共用）。
 */
(function () {
'use strict';
const URL_ = ((window.HR_CLOUD || {}).url || '').trim();
const T = (new URLSearchParams(location.hash.slice(1)).get('t') || '').toLowerCase();
const SC = window.SchedCore;
const $ = s => document.querySelector(s);
const esc = SC.esc;
const st = {info:null, err:'', busy:'', msg:'', msgCls:'', dirty:new Map(), grid:null, errs:0};
const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const when = ts => { if (!ts) return ''; const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const clone = o => JSON.parse(JSON.stringify(o || {}));

async function api(action, body){
  const r = await fetch(URL_, {method:'POST', redirect:'follow', cache:'no-store', headers:{'Content-Type':'text/plain;charset=utf-8'},
    body: JSON.stringify(Object.assign({action, t:T}, body || {}))});
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(j.message || '系統忙碌中，請稍後再試'), {code:j.error, info:j.info});
  return j;
}
let toastT = 0;
function toast(msg){ const t = $('#sp-toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2800); }
const dirtyN = () => [...st.dirty.values()].reduce((n, s) => n + Object.keys(s).length, 0);

async function load(m){
  st.busy = 'load'; renderSave();
  try {
    const j = await api('schInfo', m ? {m} : {});
    st.info = j.info; st.err = ''; st.dirty.clear(); st.msg = ''; st.grid = null;
  } catch (e) { if (!st.info || e.code === 'expired') { st.info = null; st.err = e.message; } else { st.msg = e.message; st.msgCls = 'bad'; } }
  st.busy = '';
  render();
}

function statusOf(o){
  if (o.lock) return ['lock', '人資已鎖定'];
  if (o.st === 'sent') return ['sent', `已送出給人資${o.sentAt ? '（' + when(o.sentAt) + '）' : ''}`];
  if (o.st === 'draft') return ['', '填寫中（還沒送出）'];
  return ['', '還沒開始填'];
}
function render(){
  const main = $('#sp');
  if (!T || !/^[a-f0-9]{32}$/.test(T)) { main.innerHTML = '<div class="ap-done"><h1>連結不完整</h1><p>請直接點人資傳給您的整個連結打開。</p></div>'; return; }
  if (st.err) { main.innerHTML = `<div class="ap-done"><h1>打不開班表</h1><p>${esc(st.err)}</p></div>`; return; }
  const o = st.info;
  if (!o) { main.innerHTML = '<p class="ap-loading">讀取班表…</p>'; return; }
  const [y, m] = o.month.split('-'), [cls, label] = statusOf(o);
  const info = [
    o.target ? `本月正職應排 <b>${SC.fmtH(o.target)}</b> 小時` : '',
    o.hol.length ? `國定假日：${o.hol.map(d => +d).join('、')} 日` : '',
    o.last && o.last.at ? `最後修改：${esc(o.last.by)} ${when(o.last.at)}` : ''
  ].filter(Boolean).join('　・　');
  main.innerHTML = `
    <div class="sp-head"><h1>${esc(o.dept)}　${+y} 年 ${+m} 月班表</h1><span class="sp-st ${cls}" id="sp-st">${esc(label)}</span></div>
    <div class="sp-months" role="group" aria-label="選月份">${o.months.map(mm => `<button type="button" data-m="${mm}" aria-pressed="${mm === o.month}">${+mm.slice(5)} 月</button>`).join('')}</div>
    ${o.lock ? '<p class="sp-locked">人資已經鎖定這個月的班表，只能查看；需要調整請聯絡人資。</p>' : ''}
    ${info ? `<p class="sp-info">${info}</p>` : ''}
    ${o.lock ? '' : stepsHTML()}
    ${o.lock ? '' : `<details class="sp-spd" id="sp-spd"${st.spOpen ? ' open' : ''}><summary>標示門市的特殊日（節慶、會議）</summary><div id="sp-spbody"></div></details>`}
    <div id="sp-grid"></div>
    ${o.lock ? '' : `<div class="sp-save" id="sp-save"></div>`}`;
  renderSp();
  st.grid = SC.Grid($('#sp-grid'), {
    month:o.month, staff:o.staff, data:clone(o.data), ctx:o.ctx, anchor:o.anchor, target:o.target, hol:o.hol, readOnly:o.lock, shifts:o.shifts || [], sp:spAll(o),
    onChange: changes => { for (const c of changes) { const s = st.dirty.get(c.sid) || {}; s[c.dd] = c.v; st.dirty.set(c.sid, s); } st.msg = ''; renderSave(); },
    onIssues: n => { st.errs = n; },
    onToast: toast
  });
  renderSave();
}
/* 怎麼排（2026-12-14 使用者要「更簡單好上手、更直覺」）：三個步驟放在班表上面；收起來會記在這支手機／電腦 */
function stepsHTML(){
  const open = lsGet('sch_steps') !== 'closed';
  return `<details class="sp-steps" id="sp-steps"${open ? ' open' : ''}><summary>怎麼排班（3 步）</summary><ol>
      <li><b>點員工姓名</b>：整個月一次填好（固定上班時間、每週休哪幾天）。</li>
      <li><b>點某一天的格子</b>：改那一天（請假、換班、公差）。要改好幾天就按「多選幾天一起設定」。</li>
      <li>填好按最下面的<b>「送出給人資」</b>。還沒填完可以先按「儲存」，下次打開連結接著排。</li>
    </ol><p class="sp-sub">下面「工時檢查」會自動檢查四週變形工時；有紅色 ✕ 的請先改好再送出。</p></details>`;
}
/* 特殊日：人資標的（全公司）＋這個部門自己標的；部門自己標的在這裡新增、刪除，馬上存 */
const spAll = o => SC.cleanSp(o.spCo, o.month).concat(SC.cleanSp(o.spOwn, o.month).map(x => Object.assign(x, {who:'本部門'}))).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
function renderSp(){
  const b = $('#sp-spbody'), o = st.info;
  if (!b || !o) return;
  const own = SC.cleanSp(o.spOwn, o.month), n = SC.daysIn(o.month), busy = st.busy ? ' disabled' : '';
  b.innerHTML = `<p class="sp-sub">人資標的節慶、會議會自動顯示在班表上；這裡可以再標門市自己的（例如門市活動、店會）。表頭會標「節」「會」，所有人都看得到。</p>
    <div class="sp-sps">${own.length ? own.map((x, i) => `<span class="sg-spi y-${x.y}">${+x.d} 日 ${esc(x.t)}（${SC.SP_TYPES[x.y]}）<button type="button" class="sp-spx" data-spdel="${i}"${busy} aria-label="刪除 ${+x.d} 日 ${esc(x.t)}">✕</button></span>`).join('') : '<span class="sp-sub">門市還沒有標特殊日</span>'}</div>
    <div class="sp-spadd">
      <label>日期<select id="sp-sp-d">${Array.from({length:n}, (_, i) => `<option value="${i + 1}">${i + 1} 日（${SC.WD[SC.wday(SC.dateOf(o.month, String(i + 1).padStart(2, '0')))]}）</option>`).join('')}</select></label>
      <label>名稱<input id="sp-sp-t" maxlength="20" autocomplete="off" placeholder="例：週年慶、店會"></label>
      <label>類別<select id="sp-sp-y"><option value="f">節慶</option><option value="m">會議</option></select></label>
      <button type="button" class="sg-btn" data-spadd="1"${busy}>新增</button>
    </div>`;
}
async function saveSp(list, msg){
  if (st.busy) return;
  st.busy = 'save'; renderSp(); renderSave();
  try {
    const j = await api('schSave', {m:st.info.month, rows:[], sp:list, who:($('#sp-who') || {}).value || lsGet('sch_who')});
    Object.assign(st.info, {spCo:j.info.spCo, spOwn:j.info.spOwn, st:j.info.st, sentAt:j.info.sentAt, lock:j.info.lock});
    st.busy = '';
    st.grid.set({sp:spAll(st.info)});
    const [cls, label] = statusOf(st.info), s = $('#sp-st');
    if (s) { s.className = 'sp-st ' + cls; s.textContent = label; }
    toast(msg);
  } catch (e) {
    st.busy = '';
    if (e.code === 'locked' && e.info) { st.info = e.info; st.dirty.clear(); render(); toast(e.message); return; }
    toast(e.message || '儲存失敗，請再試一次');
  }
  renderSp(); renderSave();
}
function renderSave(){
  const b = $('#sp-save');
  if (!b || !st.info) return;
  const n = dirtyN(), busy = !!st.busy, sent = st.info.st === 'sent';
  const msg = st.msg || (busy ? (st.busy === 'load' ? '讀取中…' : '儲存中…') : n ? `有 ${n} 格還沒儲存` : sent ? '已送出給人資，之後修改要再按一次「送出給人資」' : '填好後按「送出給人資」');
  const cls = st.msg ? st.msgCls : n ? 'bad' : '';
  b.innerHTML = `<label class="sp-who">填寫人<input id="sp-who" maxlength="20" autocomplete="name" value="${esc(lsGet('sch_who'))}" placeholder="您的名字"></label>
    <span class="sp-msg ${cls}" role="status">${esc(msg)}</span>
    <button type="button" class="sg-btn" data-a="save"${busy || !n ? ' disabled' : ''}>儲存</button>
    <button type="button" class="sg-btn primary" data-a="send"${busy ? ' disabled' : ''}>送出給人資</button>`;
}
async function save(send){
  if (st.busy) return;
  const o = st.info;
  if (send && st.errs && !confirm(`工時檢查還有 ${st.errs} 個問題（列在班表下方）。確定要先送出給人資嗎？`)) return;
  const who = ($('#sp-who') || {}).value || '';
  lsSet('sch_who', who.trim());
  const rows = [...st.dirty.entries()].map(([sid, set]) => ({sid, set}));
  st.busy = 'save'; st.msg = ''; renderSave();
  try {
    const j = await api('schSave', {m:o.month, rows, who, send});
    st.info = j.info; st.dirty.clear();
    st.msg = send ? `已送出給人資（${when(Date.now())}）` : `已儲存（${when(Date.now())}）`; st.msgCls = 'ok';
    st.busy = '';
    const [cls, label] = statusOf(st.info), s = $('#sp-st');
    if (s) { s.className = 'sp-st ' + cls; s.textContent = label; }
    st.grid.set({data:clone(st.info.data), ctx:st.info.ctx, target:st.info.target, hol:st.info.hol, shifts:st.info.shifts || [], sp:spAll(st.info)});
  } catch (e) {
    st.busy = '';
    if (e.code === 'locked' && e.info) { st.info = e.info; st.dirty.clear(); render(); toast(e.message); return; }
    st.msg = (e.message || '儲存失敗') + '（修改還在，可以再按一次）'; st.msgCls = 'bad';
  }
  renderSave();
}

$('#sp').addEventListener('click', e => {
  const mb = e.target.closest('[data-m]');
  if (mb) {
    if (mb.dataset.m === st.info.month) return;
    if (dirtyN() && !confirm('有修改還沒儲存，換月份會放棄這些修改。確定要換嗎？')) return;
    load(mb.dataset.m);
    return;
  }
  const a = e.target.closest('[data-a]');
  if (a) { save(a.dataset.a === 'send'); return; }
  const add = e.target.closest('[data-spadd]');
  if (add) {
    const t = $('#sp-sp-t'), name = t.value.replace(/\s+/g, ' ').trim(), d = String($('#sp-sp-d').value).padStart(2, '0'), y = $('#sp-sp-y').value;
    if (!name) { toast('請填特殊日的名稱，例如：週年慶、店會'); t.focus(); return; }
    const own = SC.cleanSp(st.info.spOwn, st.info.month);
    if (own.some(x => x.d === d && x.t === name)) { toast('這天已經有這個特殊日了'); return; }
    saveSp(own.concat([{d, t:name, y}]), `已標 ${+d} 日「${name}」`);
    return;
  }
  const del = e.target.closest('[data-spdel]');
  if (del) {
    const own = SC.cleanSp(st.info.spOwn, st.info.month), x = own[+del.dataset.spdel];
    if (!x) return;
    own.splice(+del.dataset.spdel, 1);
    saveSp(own, `已刪除 ${+x.d} 日「${x.t}」`);
  }
});
$('#sp').addEventListener('toggle', e => { if (e.target.id === 'sp-spd') st.spOpen = e.target.open; else if (e.target.id === 'sp-steps') lsSet('sch_steps', e.target.open ? '' : 'closed'); }, true);
$('#sp').addEventListener('change', e => { if (e.target.id === 'sp-who') lsSet('sch_who', e.target.value.trim()); });
window.addEventListener('beforeunload', e => { if (dirtyN()) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('hashchange', () => location.reload());

if (!URL_) { st.err = '網站還沒設定雲端網址，請聯絡人資。'; render(); }
else if (!T || !/^[a-f0-9]{32}$/.test(T)) render();
else load('');
})();
