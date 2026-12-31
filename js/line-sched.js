/*
 * 起士公爵｜LINE 改班表填寫頁（line-sched.html#t=個人連結）
 * 在 LINE 群組傳「改班」→ 機器人給的連結（12 小時有效）。一頁改完：上面選部門、人、月份，下面整個月一天一列，
 * 點日期就地改（上班／公差／休息日／例假／國定假日／請假、上下班時間、休息、其中公差、加班、備註），最後按一次「儲存」。
 * 讀 POST action=lfInfo，存 POST action=lfSave（雲端後端 Code.gs「LINE 填寫表」段落；寫入規則和 LINE 打字、按鈕一樣）。
 * v133（2027-01-01，使用者：「只要有按班別的不可以自己輸入時間」）：部門有班別時，上班要選班別、時間照班別，不能自己打；公差可以不選班別、自己填（再按一次班別取消）。
 * 工時加總、四週變形檢查用 sched-core.js（和看板同一套）。
 */
(function () {
'use strict';
const URL_ = ((window.HR_CLOUD || {}).url || '').trim();
const T = new URLSearchParams(location.hash.slice(1)).get('t') || '';
const SC = window.SchedCore, esc = SC.esc, fmtH = SC.fmtH, tShow = SC.tShow;
const $ = s => document.querySelector(s);
const st = {info:null, view:null, dept:'', sid:'', m:'', edits:{}, open:'', busy:'', err:'', result:'', bad:{}, pick:false};   // pick：選好人之後又按「換人」
const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const pad = n => String(n).padStart(2, '0');
const when = ts => { if (!ts) return ''; const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const KINDS = [['w', '上班'], ['B', '公差'], ['X', '休息日'], ['R', '例假'], ['H', '國定假日'], ['L', '請假']];
const BRK = [0, 0.5, 1, 1.5, 2];
const brkLabel = b => !b ? '不休息' : b < 1 ? Math.round(b * 60) + ' 分' : fmtH(b) + ' 小時';

async function api(action, body){
  const r = await fetch(URL_, {method:'POST', redirect:'follow', cache:'no-store', headers:{'Content-Type':'text/plain;charset=utf-8'},
    body: JSON.stringify(Object.assign({action, t:T}, body || {}))});
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(j.message || '系統忙碌中，請稍後再試'), {code:j.error});
  return j;
}
let toastT = 0;
function toast(msg){ const t = $('#sp-toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2800); }
const dirtyN = () => Object.keys(st.edits).length;

async function load(m, sid){
  st.busy = 'load'; render();
  try {
    const j = await api('lfInfo', {m: m || st.m, sid: sid != null ? sid : st.sid});
    st.info = j; st.m = j.month; st.view = j.view; st.edits = {}; st.open = ''; st.err = ''; st.bad = {};
    if (j.view) { st.sid = j.view.sid; st.dept = deptOfSid(j.view.sid) || st.dept; lsSet('lf_sid', st.sid); lsSet('lf_dept', st.dept); }
  } catch (e) { if (!st.info || e.code === 'expired' || e.code === 'forbidden') { st.info = null; st.err = e.message; } else toast(e.message); }
  st.busy = '';
  render();
}
const deptOfSid = sid => { const d = (st.info ? st.info.depts : []).find(x => x.staff.some(s => s.id === sid)); return d ? d.name : ''; };

/* ---------- 資料 ---------- */
const dayOf = dd => Object.prototype.hasOwnProperty.call(st.edits, dd) ? st.edits[dd] : (st.view.days[dd] || null);
function setDay(dd, v){
  const clean = v ? SC.cleanDay(v) : null, orig = st.view.days[dd] || null;
  if (JSON.stringify(clean) === JSON.stringify(orig)) delete st.edits[dd]; else st.edits[dd] = clean;
  delete st.bad[dd];
}
function allDays(){
  const out = Object.assign({}, st.view.ctx || {});
  for (const dd of SC.ddList(st.m)) { const d = dayOf(dd); if (d) out[`${st.m}-${dd}`] = d; }
  return out;
}
/** 這個部門可以選的班別（有設定時間的） */
const shiftsOf = () => (st.view.shifts || []).filter(x => x.s && x.e);
/** 這天預設的上下班：同一個月最近一天有時間的上班日，沒有就 9-18 休 1 */
function lastTimes(dd){
  const dds = SC.ddList(st.m), pick = d => { const f = SC.fixedShift(shiftsOf(), d.c); return f ? {s:f.s, e:f.e, b:f.b || 0, c:f.c} : {s:d.s, e:d.e, b:d.b || 0, c:d.c}; };   // 有班別的照班別時間
  for (let i = dds.indexOf(dd) - 1; i >= 0; i--) { const d = dayOf(dds[i]); if (d && SC.timed(d.k) && d.s && d.e) return pick(d); }
  for (const x of dds) { const d = dayOf(x); if (d && SC.timed(d.k) && d.s && d.e) return pick(d); }
  return {s:'09:00', e:'18:00', b:1};
}
function short(d){
  if (!d) return '<span class="lf-none">還沒排</span>';
  if (SC.timed(d.k)) {
    const t = d.s && d.e ? `${tShow(d.s)}–${tShow(d.e)}　休 ${brkLabel(d.b || 0)}` : '時間還沒填';
    return `${d.k === 'B' ? '<b class="lf-kb">公差</b>' : ''}${d.c ? `<b>${esc(d.c)}</b> ` : ''}${t}${d.bt ? `<small>其中公差 ${fmtH(d.bt)} 小時</small>` : ''}${d.ot ? `<small>加班 ${fmtH(d.ot)} 小時</small>` : ''}${d.lv ? `<small>${esc(d.lt || '補／特休')} ${fmtH(d.lv)} 小時</small>` : ''}`;
  }
  if (d.k === 'L') return `<b class="lf-kl">${esc(d.lt || '請假')}</b>${d.lv ? ` ${fmtH(d.lv)} 小時` : '（整天）'}`;
  return `<b class="lf-k${d.k}">${SC.KIND_LABEL[d.k]}</b>`;
}

/* ---------- 畫面 ---------- */
function render(){
  const main = $('#lf');
  if (!URL_) { main.innerHTML = '<div class="ap-done"><h1>還不能用</h1><p>網站還沒設定雲端網址，請聯絡人資。</p></div>'; return; }
  if (!T) { main.innerHTML = '<div class="ap-done"><h1>連結不完整</h1><p>請在 LINE 群組傳「改班」，再點機器人給的「打開填寫表」。</p></div>'; return; }
  if (st.err) { main.innerHTML = `<div class="ap-done"><h1>打不開</h1><p>${esc(st.err)}</p></div>`; return; }
  const I = st.info;
  if (!I) { main.innerHTML = '<p class="ap-loading">讀取中…</p>'; return; }
  if (I.depts.length === 1 && !st.dept) st.dept = I.depts[0].name;   // 只有一個部門：直接選好
  const dept = I.depts.find(d => d.name === st.dept) || null, v = st.view;
  main.innerHTML = `
    <div class="lf-head"><h1>改班表</h1><p class="lf-sub">${esc(I.who || 'LINE')} 打開・${when(I.exp)} 前有效</p></div>
    ${!v || st.pick ? pickHTML(I, dept, v) : ''}
    <div class="sp-months lf-months" role="group" aria-label="月份">${I.months.map(mm => `<button type="button" data-m="${mm}" aria-pressed="${mm === st.m}">${+mm.slice(5)} 月</button>`).join('')}</div>
    ${st.busy === 'load' ? '<p class="ap-loading">讀取中…</p>' : v ? viewHTML(v) : `<p class="lf-empty">${dept ? '點要改的人，整個月的班表就會列在下面。' : '先點部門，再點要改的人。'}</p>`}
    ${st.result ? `<div class="lf-result" role="status"><pre>${esc(st.result)}</pre><button type="button" class="sg-btn" data-a="close-result">關閉</button></div>` : ''}`;
  renderBar();
}
/** 選部門、選人（2026-12-14 使用者要更直覺）：用一顆一顆的按鈕，手機點一下就好；部門很多才用下拉選單 */
function pickHTML(I, dept, v){
  const deptCtl = I.depts.length > 12
    ? `<label class="lf-pk">部門<select id="lf-dept"><option value="">選部門</option>${I.depts.map(d => `<option${d.name === st.dept ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>`
    : `<div class="lf-pk"><span class="lf-pkl" id="lf-pkd">部門</span><div class="lf-chips" role="group" aria-labelledby="lf-pkd">${I.depts.map(d => `<button type="button" data-pd="${esc(d.name)}" aria-pressed="${d.name === st.dept}">${esc(d.name)}</button>`).join('')}</div></div>`;
  const ppl = dept ? `<div class="lf-pk"><span class="lf-pkl" id="lf-pkp">${esc(dept.name)}：點要改的人</span><div class="lf-chips" role="group" aria-labelledby="lf-pkp">${dept.staff.map(s => `<button type="button" data-ps="${esc(s.id)}" aria-pressed="${s.id === st.sid && !!v}">${esc(s.name)}${s.title ? `<small>${esc(s.title)}</small>` : ''}</button>`).join('') || '<span class="lf-sub">這個部門沒有要排班的人</span>'}</div></div>` : '';
  return `<div class="lf-pick2">${deptCtl}${ppl}${v ? '<div><button type="button" class="sg-btn" data-a="pick">不換了</button></div>' : ''}</div>`;
}
function viewHTML(v){
  const sp = SC.cleanSp(v.spCo, st.m).concat(SC.cleanSp(v.spOwn, st.m)), lk = v.shop ? SC.lockDays(v.lk, sp, st.m) : [];
  const chk = SC.checkStaff({month:st.m, days:allDays(), anchor:v.anchor, target:v.target, shop:!!v.shop, pt:SC.isPT(v), hol:v.hol || [], lk});
  const s = chk.sum, hol = new Set(v.hol || []), ls = new Set(lk);
  const errs = chk.issues.filter(i => i.sev === 'err');
  const rows = SC.ddList(st.m).map(dd => {
    const date = SC.dateOf(st.m, dd), w = SC.wday(date), d = dayOf(dd), open = st.open === dd, dirty = Object.prototype.hasOwnProperty.call(st.edits, dd);
    const tags = (hol.has(dd) ? [v.shop ? '國定假日・雙倍薪' : '國定假日'] : []).concat(ls.has(dd) ? ['管制休假'] : []).concat(sp.filter(x => x.d === dd).map(x => x.t));
    const mk = chk.marks[dd];
    return `<li class="lf-day${w === 0 || w === 6 ? ' we' : ''}${dirty ? ' dirty' : ''}${open ? ' open' : ''}${mk ? ' m-' + mk : ''}${st.bad[dd] ? ' bad' : ''}" id="lf-d${dd}">
      <button type="button" class="lf-row" data-dd="${dd}" aria-expanded="${open}"${v.lock ? ' disabled' : ''}>
        <span class="lf-date"><b>${+dd}</b><i>${SC.WD[w]}</i></span>
        <span class="lf-val">${tags.length ? `<em>${tags.map(esc).join('・')}</em>` : ''}${short(d)}</span>
        ${dirty ? '<span class="lf-dot">已改</span>' : ''}
      </button>
      ${open && !v.lock ? editorHTML(dd, d) : ''}
    </li>`;
  }).join('');
  return `
    <div class="lf-who"><b>${esc(v.name)}</b>${v.title ? `<span>${esc(v.title)}</span>` : ''}<span>${esc(v.dept)}</span>${st.pick ? '' : '<button type="button" class="sg-btn" data-a="pick">換人</button>'}</div>
    ${v.lock ? '<p class="sp-locked">人資已經鎖定這個月的班表，只能查看；需要調整請聯絡人資。</p>' : '<p class="lf-tip">點日期就可以改，改好按最下面的「儲存」，一次存好。</p>'}
    <div class="lf-sums" aria-label="這個月的加總">
      <div><span>班表</span><b>${fmtH(s.work)}</b></div><div><span>公差</span><b>${fmtH(s.bt)}</b></div><div><span>加班</span><b>${fmtH(s.ot)}</b></div>
      <div class="tot"><span>班表＋公差</span><b>${fmtH(s.total)}</b>${v.target ? `<small>應排 ${fmtH(v.target)}</small>` : ''}</div>
    </div>
    ${errs.length ? `<ul class="lf-errs">${errs.slice(0, 6).map(i => `<li>${esc(i.text)}</li>`).join('')}</ul>` : ''}
    <ul class="lf-days">${rows}</ul>`;
}
function editorHTML(dd, d){
  const k = d ? d.k : '', timedK = d && SC.timed(d.k);
  const shifts = shiftsOf(), fix = timedK && SC.fixedShift(shifts, d.c), typed = timedK && !fix && !(d.k === 'w' && shifts.length && !st.view.shifts.some(x => x.c === d.c));   // typed：可以自己填時間
  const old = fix && d.s && d.e && !SC.sameShift(fix, d);
  const bOpts = BRK.concat(timedK && d.b && !BRK.includes(d.b) ? [d.b] : []);
  return `<div class="lf-ed" data-ed="${dd}">
    <div class="lf-kinds" role="group" aria-label="這天是">${KINDS.map(([kk, t]) => `<button type="button" data-k="${kk}" aria-pressed="${k === kk}">${t}</button>`).join('')}<button type="button" data-k="" class="lf-clr" aria-pressed="false">清空</button></div>
    ${timedK ? `
      ${shifts.length ? `<div class="lf-shs" role="group" aria-label="班別">${shifts.map(x => `<button type="button" data-sh="${esc(x.c)}" aria-pressed="${d.c === x.c}">${esc(x.c)} ${tShow(x.s)}-${tShow(x.e)}</button>`).join('')}</div>` : ''}
      ${typed ? '' : `<p class="sg-fix">${d.s && d.e ? `<b>${esc(SC.timeText(d))}</b><small>${old ? `這天的時間以前改過，和班別不一樣；再按一次班別，就會改成 ${esc(SC.shiftText(fix))}` : fix ? '照班別的時間，不能自己改' : '還沒選班別，請按上面的班別'}</small>` : '<b>請按上面的班別</b><small>上下班時間會自動帶入</small>'}</p>`}
      ${d.k === 'B' && fix ? '<p class="lf-sub">公差可以不選班別：再按一次班別取消，就能自己填時間。</p>' : ''}
      <div class="lf-grid">
        ${typed ? `<label>上班<input type="time" data-f="s" value="${d.s || ''}" step="300"></label>
        <label>下班<input type="time" data-f="e" value="${d.e || ''}" step="300"></label>
        <label>休息<select data-f="b">${bOpts.map(b => `<option value="${b}"${(d.b || 0) === b ? ' selected' : ''}>${brkLabel(b)}</option>`).join('')}</select></label>` : ''}
        ${d.k === 'w' ? `<label>其中公差（小時）<input type="number" inputmode="decimal" min="0" max="12" step="0.5" data-f="bt" value="${d.bt || ''}" placeholder="0"></label>` : ''}
        <label>加班（小時）<input type="number" inputmode="decimal" min="0" max="12" step="0.5" data-f="ot" value="${d.ot || ''}" placeholder="0"></label>
      </div>
      <p class="lf-hours">${d.s && d.e ? `這天 ${fmtH(SC.hoursOf(d))} 小時${d.bt ? `（其中公差 ${fmtH(Math.min(d.bt, SC.hoursOf(d)))}）` : ''}` : typed ? '請選上下班時間' : ''}</p>` : ''}
    ${k === 'L' ? `<div class="lf-grid">
        <label>假別<select data-f="lt">${SC.LEAVES.map(l => `<option${(d.lt || '特休') === l ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
        <label>時數（空白＝整天）<input type="number" inputmode="decimal" min="0" max="24" step="0.5" data-f="lv" value="${d.lv || ''}"></label>
      </div>` : ''}
    ${d ? `<label class="lf-note">備註<input data-f="n" maxlength="60" value="${esc(d.n || '')}" autocomplete="off"></label>` : ''}
    <div class="lf-edacts">
      <button type="button" class="sg-btn" data-copy="prev">跟前一天一樣</button>
      <button type="button" class="sg-btn" data-copy="next">複製到下一天</button>
      <span class="lf-sp"></span>
      <button type="button" class="sg-btn primary" data-a="done">好了</button>
    </div>
  </div>`;
}
function renderBar(){
  let b = $('#lf-bar');
  if (!st.view || st.view.lock) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'lf-bar'; b.className = 'lf-bar'; document.body.appendChild(b); }
  const n = dirtyN(), busy = !!st.busy;
  b.innerHTML = `<div class="ap-wrap lf-bar-in"><span class="lf-bar-msg">${st.busy === 'save' ? '儲存中…' : n ? `改了 ${n} 天，還沒儲存` : '還沒有修改'}</span>
    ${n ? '<button type="button" class="sg-btn" data-a="reset">放棄修改</button>' : ''}
    <button type="button" class="sg-btn primary" data-a="save"${busy || !n ? ' disabled' : ''}>儲存${n ? `（${n} 天）` : ''}</button></div>`;
}
function rerenderKeepScroll(focusSel){
  const y = window.scrollY;
  render();
  window.scrollTo(0, y);
  if (focusSel) { const el = document.querySelector(focusSel); if (el) el.focus(); }
}

/* ---------- 動作 ---------- */
function changeKind(dd, k){
  const d = dayOf(dd);
  if (!k) { setDay(dd, null); return; }
  if (k === 'w' || k === 'B') {
    let base = d && SC.timed(d.k) ? d : lastTimes(dd);
    if (k === 'w' && shiftsOf().length && !base.c) base = {};   // 有班別的部門：上班一定要選班別，不帶沒班別的時間
    setDay(dd, {k, s:base.s, e:base.e, b:base.b, c:base.c, n: d && d.n});
  } else if (k === 'L') setDay(dd, {k:'L', lt: d && d.k === 'L' ? d.lt : '特休', lv: d && d.k === 'L' ? d.lv : 0, n: d && d.n});
  else setDay(dd, {k, n: d && d.n});
}
function changeField(dd, f, val){
  const d = Object.assign({}, dayOf(dd) || {});
  if (f === 's' || f === 'e') d[f] = SC.parseTime(val) || '';
  else if (f === 'b' || f === 'bt' || f === 'ot' || f === 'lv') d[f] = Number(val) || 0;
  else d[f] = val;
  setDay(dd, d);
}
function copyDay(dd, dir){
  const dds = SC.ddList(st.m), i = dds.indexOf(dd);
  const same = d => { const f = d && SC.timed(d.k) && SC.fixedShift(shiftsOf(), d.c); return d ? Object.assign({}, d, f ? {s:f.s, e:f.e, b:f.b || 0} : {}) : null; };   // 有班別的：時間照班別，不把以前改過的時間複製出去
  if (dir === 'prev') { if (i <= 0) { toast('這是這個月第一天'); return; } const p = dayOf(dds[i - 1]); setDay(dd, same(p)); toast(`${+dd} 日和 ${+dds[i - 1]} 日一樣了`); }
  else { if (i >= dds.length - 1) { toast('這是這個月最後一天'); return; } const cur = dayOf(dd); setDay(dds[i + 1], same(cur)); st.open = dds[i + 1]; toast(`已複製到 ${+dds[i + 1]} 日`); }
}
async function save(){
  if (st.busy || !dirtyN()) return;
  st.bad = {};
  const need = shiftsOf().length > 0;
  for (const [dd, d] of Object.entries(st.edits)) if (d && SC.timed(d.k) && (!d.s || !d.e || (need && d.k === 'w' && !d.c))) st.bad[dd] = 1;
  if (Object.keys(st.bad).length) { toast(`有 ${Object.keys(st.bad).length} 天上班${need ? '還沒選班別' : '沒填好上下班時間'}（紅框）`); st.open = Object.keys(st.bad)[0]; rerenderKeepScroll(); return; }
  st.busy = 'save'; renderBar();
  try {
    const j = await api('lfSave', {m:st.m, sid:st.sid, set:st.edits});
    st.view = j.view; st.edits = {}; st.open = ''; st.result = j.text || '已儲存';
    st.busy = ''; render(); toast('已儲存');
    const r = $('.lf-result'); if (r) r.scrollIntoView({behavior:'smooth', block:'center'});
  } catch (e) { st.busy = ''; renderBar(); toast((e.message || '儲存失敗') + '（修改還在，可以再按一次）'); }
}
function confirmLeave(){ return !dirtyN() || confirm('有修改還沒儲存，換人或換月份會放棄這些修改。確定嗎？'); }

const main = $('#lf');
main.addEventListener('click', e => {
  const t = e.target;
  const mb = t.closest('[data-m]');
  if (mb) { if (mb.dataset.m !== st.m && confirmLeave()) load(mb.dataset.m); return; }
  const pd = t.closest('[data-pd]');
  if (pd) { st.dept = pd.dataset.pd; lsSet('lf_dept', st.dept); render(); const f = document.querySelector('[data-ps]'); if (f) f.focus(); return; }
  const ps = t.closest('[data-ps]');
  if (ps) { if (ps.dataset.ps === st.sid && st.view) { st.pick = false; render(); return; } if (!confirmLeave()) return; st.pick = false; load(st.m, ps.dataset.ps); return; }
  const row = t.closest('.lf-row');
  if (row) { st.open = st.open === row.dataset.dd ? '' : row.dataset.dd; rerenderKeepScroll(`#lf-d${row.dataset.dd} .lf-row`); return; }
  const ed = t.closest('[data-ed]'), dd = ed && ed.dataset.ed;
  const kb = t.closest('[data-k]');
  if (kb && dd) { changeKind(dd, kb.dataset.k); rerenderKeepScroll(`#lf-d${dd} [data-k="${kb.dataset.k}"]`); return; }
  const sh = t.closest('[data-sh]');
  if (sh && dd) { const x = st.view.shifts.find(y => y.c === sh.dataset.sh); const d = dayOf(dd) || {k:'w'};
    if (x && d.k === 'B' && d.c === x.c) setDay(dd, Object.assign({}, d, {c:''}));   // 公差：再按一次取消班別
    else if (x) setDay(dd, Object.assign({}, d, {c:x.c, s:x.s, e:x.e, b:x.b || 0})); rerenderKeepScroll(); return; }
  const cp = t.closest('[data-copy]');
  if (cp && dd) { copyDay(dd, cp.dataset.copy); rerenderKeepScroll(); return; }
  const a = t.closest('[data-a]');
  if (a) {
    if (a.dataset.a === 'pick') { st.pick = !st.pick; render(); const f = document.querySelector(st.pick ? '.lf-pick2 button' : '.lf-who .sg-btn'); if (f) f.focus(); }
    else if (a.dataset.a === 'done') { st.open = ''; rerenderKeepScroll(`#lf-d${dd} .lf-row`); }
    else if (a.dataset.a === 'close-result') { st.result = ''; render(); }
  }
});
main.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'lf-dept') { st.dept = t.value; lsSet('lf_dept', st.dept); render(); return; }   // 部門很多時的下拉選單；換人時才問要不要放棄修改
  const ed = t.closest('[data-ed]');
  if (ed && t.dataset.f) { changeField(ed.dataset.ed, t.dataset.f, t.value); rerenderKeepScroll(`#lf-d${ed.dataset.ed} [data-f="${t.dataset.f}"]`); }
});
document.addEventListener('click', e => {
  const a = e.target.closest('#lf-bar [data-a]');
  if (!a) return;
  if (a.dataset.a === 'save') save();
  else if (a.dataset.a === 'reset' && confirm('放棄還沒儲存的修改？')) { st.edits = {}; st.bad = {}; st.open = ''; render(); }
});
window.addEventListener('beforeunload', e => { if (dirtyN()) { e.preventDefault(); e.returnValue = ''; } });
window.addEventListener('hashchange', () => location.reload());

if (URL_ && T) { st.dept = lsGet('lf_dept'); load('', lsGet('lf_sid')); } else render();
})();
