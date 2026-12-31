/*
 * 起士公爵｜部門班表填寫（sched.html，不用登入）
 * 網址：sched.html（2026-12-21 起各門市共用：選門市 → 輸入人資在看板設的密碼，POST action=schDepts 拿門市選單，之後每次呼叫帶 d＋p）；
 *   舊的 sched.html#t=部門連結代碼 還能用（人資幫那個部門設了密碼以後就停用，打開會改成顯示選門市）。
 *   登入的門市＋密碼存在 sessionStorage（關掉瀏覽器就要重打），上次選的門市存在 localStorage。
 * 讀班表 POST action=schInfo，存檔 POST action=schSave（只送有改的格子；send: true＝送出給人資）。
 * 格子、編輯視窗、工時檢查都在 sched-core.js（和看板共用）。
 */
(function () {
'use strict';
const URL_ = ((window.HR_CLOUD || {}).url || '').trim();
let T = (new URLSearchParams(location.hash.slice(1)).get('t') || '').toLowerCase();
if (!/^[a-f0-9]{32}$/.test(T)) T = '';
const SC = window.SchedCore;
const $ = s => document.querySelector(s);
const esc = SC.esc;
const st = {info:null, err:'', busy:'', msg:'', msgCls:'', dirty:new Map(), grid:null, errs:0, login:null, depts:null, lerr:'', pick:''};
const ssGet = k => { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch { return null; } };
const ssSet = (k, v) => { try { if (v) sessionStorage.setItem(k, JSON.stringify(v)); else sessionStorage.removeItem(k); } catch {} };
const AUTH_ERR = ['bad_pw', 'too_many', 'expired'];
const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const when = ts => { if (!ts) return ''; const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const clone = o => JSON.parse(JSON.stringify(o || {}));

async function api(action, body){
  const r = await fetch(URL_, {method:'POST', redirect:'follow', cache:'no-store', headers:{'Content-Type':'text/plain;charset=utf-8'},
    body: JSON.stringify(Object.assign({action}, T ? {t:T} : st.login ? {d:st.login.d, p:st.login.p} : {}, body || {}))});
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
  } catch (e) {
    if (AUTH_ERR.includes(e.code) && (!T || e.code === 'expired')) { st.busy = ''; logout(T ? '這個專屬連結已經停用了：班表改成大家用同一個連結，請選門市、輸入人資給的密碼。' : e.message); return; }
    if (!st.info) { st.info = null; st.err = e.message; } else { st.msg = e.message; st.msgCls = 'bad'; }
  }
  st.busy = '';
  render();
}
/* ---------- 共用連結：選門市＋密碼（2026-12-21 使用者：「進入班表可以連結都一樣 但讓他們選門市後輸入密碼進入」） ---------- */
function logout(note){
  T = ''; st.login = null; ssSet('sch_login', null);
  st.info = null; st.err = ''; st.dirty.clear(); st.grid = null; st.msg = ''; st.lerr = note || '';
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  render();
  if (!st.depts) loadDepts();
}
async function loadDepts(){
  try { const j = await api('schDepts'); st.depts = Array.isArray(j.depts) ? j.depts : []; }
  catch (e) { st.depts = []; st.lerr = e.code === 'unknown_action' ? '系統還在更新，請稍後再試；急的話請聯絡人資。' : (e.message || '讀不到門市清單，請重新整理再試一次'); }
  if (!st.info) render();
}
function loginHTML(){
  const ds = st.depts, last = st.pick || lsGet('sch_dept'), busy = st.busy === 'login';
  if (!ds) return '<p class="ap-loading">讀取門市清單…</p>';
  return `<form class="ap-sec sp-login" id="sp-login" novalidate>
      <h1>部門班表填寫</h1>
      <p class="sub">選您的門市（部門），輸入人資給的密碼就可以排班。</p>
      ${ds.length ? `<div class="ap-fields">
        <div class="ap-f full"><label for="sp-d">門市／部門</label>
          <select id="sp-d" name="username" autocomplete="username"${busy ? ' disabled' : ''}><option value="">請選擇</option>${ds.map(n => `<option${n === last ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
        <div class="ap-f full"><label for="sp-p">密碼</label>
          <input id="sp-p" type="password" name="password" autocomplete="current-password" maxlength="20" autocapitalize="off" spellcheck="false"${busy ? ' disabled' : ''}></div>
      </div>` : '<p class="sp-lmsg">還沒有門市開放填寫班表，請聯絡人資。</p>'}
      ${st.lerr ? `<p class="sp-lmsg bad" role="alert">${esc(st.lerr)}</p>` : ''}
      ${ds.length ? `<div class="sp-lbtn"><button class="ap-btn" type="submit"${busy ? ' disabled' : ''}>${busy ? '確認中…' : '進入班表'}</button></div>` : ''}
    </form>`;
}
async function login(){
  const d = ($('#sp-d') || {}).value || '', p = ($('#sp-p') || {}).value || '';
  if (!d) { st.lerr = '請先選門市'; render(); $('#sp-d').focus(); return; }
  if (!p) { st.lerr = '請輸入密碼'; render(); $('#sp-p').focus(); return; }
  st.pick = d; st.login = {d, p}; st.busy = 'login'; st.lerr = ''; render();
  try {
    const j = await api('schInfo');
    st.info = j.info; st.err = ''; st.dirty.clear(); st.msg = ''; st.grid = null;
    ssSet('sch_login', st.login); lsSet('sch_dept', d);
    st.busy = ''; render();
  } catch (e) {
    st.login = null; st.busy = ''; st.lerr = e.message || '進不去，請再試一次'; render();
    const pi = $('#sp-p'); if (pi) { pi.value = ''; pi.focus(); }
    if (e.code === 'expired') loadDepts();   // 門市被停用了：重拿選單
  }
}

function statusOf(o){
  if (o.lock) return ['lock', '人資已鎖定'];
  if (o.st === 'sent') return ['sent', `已送出給人資${o.sentAt ? '（' + when(o.sentAt) + '）' : ''}`];
  if (o.st === 'draft') return ['', '填寫中（還沒送出）'];
  return ['', '還沒開始填'];
}
function render(){
  const main = $('#sp');
  if (!T && !st.login || st.busy === 'login') { main.innerHTML = loginHTML(); return; }
  if (st.err) { main.innerHTML = `<div class="ap-done"><h1>打不開班表</h1><p>${esc(st.err)}</p></div>`; return; }
  const o = st.info;
  if (!o) { main.innerHTML = '<p class="ap-loading">讀取班表…</p>'; return; }
  const [y, m] = o.month.split('-'), [cls, label] = statusOf(o);
  const info = [
    o.target ? `本月正職應排 <b>${SC.fmtH(o.target)}</b> 小時` : '',
    o.hol.length ? `國定假日${o.shop ? '（雙倍薪）' : ''}：${SC.daysText(o.hol, '、')} 日` : '',
    o.shop && SC.lockDays(o.lk, spAll(o), o.month).length ? `管制休假：${SC.daysText(SC.lockDays(o.lk, spAll(o), o.month), '、')} 日` : '',
    o.last && o.last.at ? `最後修改：${esc(o.last.by)} ${when(o.last.at)}` : ''
  ].filter(Boolean).join('　・　');
  main.innerHTML = `
    <div class="sp-head"><h1>${esc(o.dept)}　${+y} 年 ${+m} 月班表</h1><span class="sp-st ${cls}" id="sp-st">${esc(label)}</span>${T ? '' : '<button type="button" class="sg-btn sp-out" data-a="out">換門市／登出</button>'}</div>
    <div class="sp-months" role="group" aria-label="選月份">${o.months.map(mm => `<button type="button" data-m="${mm}" aria-pressed="${mm === o.month}">${+mm.slice(5)} 月</button>`).join('')}</div>
    ${o.lock ? '<p class="sp-locked">人資已經鎖定這個月的班表，只能查看；需要調整請聯絡人資。</p>' : ''}
    ${info ? `<p class="sp-info">${info}</p>` : ''}
    ${o.lock ? '' : stepsHTML()}
    ${o.lock ? '' : noteHTML(o)}
    ${o.lock ? '' : `<details class="sp-spd" id="sp-spd"${st.spOpen ? ' open' : ''}><summary>標示門市的特殊日（節慶、會議）</summary><div id="sp-spbody"></div></details>`}
    <div id="sp-grid"></div>
    ${o.lock ? '' : `<div class="sp-save" id="sp-save"></div>`}`;
  renderSp();
  st.grid = SC.Grid($('#sp-grid'), {
    month:o.month, staff:o.staff, data:clone(o.data), ctx:o.ctx, anchor:o.anchor, target:o.target, hol:o.hol, shop:!!o.shop, lk:o.lk || [], readOnly:o.lock, shifts:o.shifts || [], sp:spAll(o),
    onChange: changes => { for (const c of changes) { const s = st.dirty.get(c.sid) || {}; s[c.dd] = c.v; st.dirty.set(c.sid, s); } st.msg = ''; renderSave(); },
    onIssues: n => { st.errs = n; },
    onToast: toast
  });
  renderSave();
}
/* 怎麼排（2026-12-14 使用者要「更簡單好上手、更直覺」）：三個步驟放在班表上面；收起來會記在這支手機／電腦 */
function stepsHTML(){
  const sh = ((st.info || {}).shifts || []).length > 0;
  const open = lsGet('sch_steps') !== 'closed';
  return `<details class="sp-steps" id="sp-steps"${open ? ' open' : ''}><summary>怎麼排班（3 步）</summary><ol>
      <li><b>點員工姓名</b>：整個月一次填好（${sh ? '選班別' : '固定上班時間'}、每週休哪幾天）。</li>
      <li><b>點某一天的格子</b>：改那一天（請假、換班、公差）。${sh ? '<b>上班選班別就好</b>，上下班和休息時間會照班別，不能自己打。' : ''}要改好幾天就按「多選幾天一起設定」。</li>
      <li>填好按最下面的<b>「送出給人資」</b>。還沒填完可以先按「儲存」，下次打開連結接著排。</li>
    </ol><p class="sp-sub">下面「工時檢查」會自動檢查四週變形工時；有紅色 ✕ 的請先改好再送出。</p></details>`;
}
/* 門市主管排班前要確認的項目（v130；人資在看板「班表設定 → 門市規則」寫） */
function noteHTML(o){
  const list = String(o.note || '').split('\n').map(x => x.trim()).filter(Boolean);
  if (!o.shop || !list.length) return '';
  return `<details class="sp-steps" id="sp-note"${lsGet('sch_note') !== 'closed' ? ' open' : ''}><summary>排班表請確認（${list.length} 項）</summary><ul>${list.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>`;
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
    st.grid.set({data:clone(st.info.data), ctx:st.info.ctx, target:st.info.target, hol:st.info.hol, shop:!!st.info.shop, lk:st.info.lk || [], shifts:st.info.shifts || [], sp:spAll(st.info)});
  } catch (e) {
    st.busy = '';
    if (e.code === 'locked' && e.info) { st.info = e.info; st.dirty.clear(); render(); toast(e.message); return; }
    st.msg = AUTH_ERR.includes(e.code) && !T ? (e.message || '密碼可能改了') + '（修改還沒存；請按「換門市／登出」重新輸入密碼）' : (e.message || '儲存失敗') + '（修改還在，可以再按一次）'; st.msgCls = 'bad';
  }
  renderSave();
}

$('#sp').addEventListener('click', e => {
  const mb = e.target.closest('[data-m]');
  if (mb && st.info) {
    if (mb.dataset.m === st.info.month) return;
    if (dirtyN() && !confirm('有修改還沒儲存，換月份會放棄這些修改。確定要換嗎？')) return;
    load(mb.dataset.m);
    return;
  }
  const a = e.target.closest('[data-a]');
  if (a && a.dataset.a === 'out') { if (dirtyN() && !confirm('有修改還沒儲存，登出會放棄這些修改。確定要登出嗎？')) return; logout(''); return; }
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
$('#sp').addEventListener('submit', e => { if (e.target.id === 'sp-login') { e.preventDefault(); if (!st.busy) login(); } });
$('#sp').addEventListener('toggle', e => { if (e.target.id === 'sp-spd') st.spOpen = e.target.open; else if (e.target.id === 'sp-note') lsSet('sch_note', e.target.open ? '' : 'closed'); else if (e.target.id === 'sp-steps') lsSet('sch_steps', e.target.open ? '' : 'closed'); }, true);
$('#sp').addEventListener('change', e => { if (e.target.id === 'sp-who') lsSet('sch_who', e.target.value.trim()); });
window.addEventListener('beforeunload', e => { if (dirtyN()) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('hashchange', () => location.reload());

if (!URL_) { st.err = '網站還沒設定雲端網址，請聯絡人資。'; T = T || 'x'; render(); }
else if (T) load('');
else { const s = ssGet('sch_login'); if (s && s.d && s.p) { st.login = {d:String(s.d), p:String(s.p)}; load(''); } else { render(); loadDepts(); } }
})();
