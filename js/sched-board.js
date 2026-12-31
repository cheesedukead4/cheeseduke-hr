/*
 * 人事工作看板｜「班表」頁（#sched）：各部門班表總覽、部門填寫連結、員工名單（從 Apollo 匯出貼上）、鎖定、匯出
 * ---------------------------------------------------------------
 * 資料（HRStore）：
 *   staff   { id, no: Apollo 員工編號, name, dept: 部門名稱, title, kind: 正職/兼職…, start: 到職日 YYYY-MM-DD, on: 在職, nosched: 不需要班表, order, updatedAt, updatedBy }
 *   depts   { id, name: 部門名稱, t: 舊的專屬填寫連結代碼（32 碼）, pw: 共用連結的進入密碼（4–20 字，2026-12-21 起；設了密碼 t 就清掉）, on, at, by }；{ id: '_cfg', anchor: 四週變形起算日, shifts: 班別 [{ c, n, s, e, b, d }], skip: [不需要班表的部門] }
 *   sched   （sched_YYYYMM）員工 { id: 'YYYY-MM|員工id', date, sid, dept, days }、月設定 { id: 'YYYY-MM|_m', target, hol }、
 *           部門狀態 { id: 'YYYY-MM|_d|部門id', dept, st: draft|sent, sentAt, sentBy, lock, lockAt, lockBy }
 * 部門主管打開共用連結 sched.html、選門市、輸入密碼填（雲端後端第 50 版 schDepts／schInfo／schSave；舊的 sched.html#t=代碼 沒設密碼的部門還能用）；人資在這裡看、改（直接存 HRStore）、鎖定（鎖定後部門連結不能改）、匯出。
 * 權限：sched（班表管理）才能匯入名單、產生連結、修改、鎖定、匯出；其他人只能看。
 * 匯出：Apollo 班表匯入檔（.xlsx，格式照 Apollo「班表匯入範本」的「匯入檔」工作表；對照規則在 sched-core.js 的 apolloRows），另有明細／總表 CSV。
 *   國定假日、整天請假要匯成哪個 Apollo 狀態代碼存在 depts 的 _cfg.apollo = { H, L }（「班表設定」）。
 * 送到 Apollo：同一份 .xlsx 交給這個瀏覽器裡的 104 小幫手（1.5.0 起，apolloBridge.js），小幫手在使用者已登入的 Apollo 分頁匯入，結果回到這裡（B.ap）。
 * LINE 群組改班表：設定（金鑰、Webhook 代碼、綁定的群組）存在雲端後端指令碼屬性，這裡用 lineStatus／lineToken／lineCode／lineUnbind 操作；
 *   群組訊息的解析和改班表在 Code.gs 的 lineHook_（改完一樣寫進 sched_YYYYMM，這裡同步後就看得到）。
 */
(function () {
'use strict';
const SC = window.SchedCore, ST = window.HRStore, AU = window.HRAuth;
const {esc, pad, fmtH, md} = SC;
const NO_DEPT = '（未分部門）';
const now = new Date();
const B = {
  month: SC.shiftMonth(`${now.getFullYear()}-${pad(now.getMonth() + 1)}`, now.getDate() >= 15 ? 1 : 0),
  dept:'', grid:null, gridKey:'', imp:null, shImp:null, q:'', confirm:'', confirmT:0, ctx:{}, expMsg:'', year:0,
  apSt:null, impSkip:new Set(), impOff:new Set(), stPaste:false,   // 員工名單：從 Apollo 讀的狀態、新增裡取消勾選的人、勾了標成離職的人（staff id）、「貼上」那塊有沒有打開
  shDept:'', shQ:'', shOnly:false, shAll:false,  // 班別設定：「選部門、勾班別」選的部門、搜尋、只看已勾
  stQ:'', stDept:'', stEmpty:false, stEmptySet:null,   // 班別時間：搜尋、部門、只看還沒填時間的（勾的那一刻的清單）
  ren:null,   // 部門改名：{ from, to, err }
  pw:null,    // 設定門市密碼（2026-12-21）：{ name, v, err }
  tab:'', menu:'', tabAuto:false,   // 頁籤（2026-12-14）：目前打開哪一頁；各部門班表哪一列的「更多」打開著（部門名稱）；tabAuto＝還沒有員工名單自動停在員工名單（名單讀進來就換回去）
  shChk:null, lv:null, pc:null   // 小幫手 1.9.0：適用班次（{at, res}，5 分鐘內再送不重讀）、假單帶進班表、打卡對照
};
const toast = m => { if (B.ctx.toast) B.ctx.toast(m); };
const can = () => !!AU && AU.can('sched');
const me = () => (AU && (AU.name() || AU.email())) || '人資';
const rid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const newToken = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); };
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const when = ts => { if (!ts) return ''; const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const linkOf = t => new URL('sched.html#t=' + t, location.href.replace(/#.*$/, '')).href;
const shareUrl = () => new URL('sched.html', location.href.replace(/#.*$/, '')).href;   // 各門市共用的班表連結（2026-12-21）
const pwOk = v => typeof v === 'string' && v.length >= 4 && v.length <= 20 && !/\s/.test(v);   // 同 Code.gs 的 schPwOk_
const newPw = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return String(100000 + a[0] % 900000); };

/* ---------- 資料 ---------- */
const byOrder = (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.name).localeCompare(String(b.name), 'zh-Hant');
const staffAll = () => ST.list('staff').filter(s => s && s.id && s.name).sort(byOrder);
/** 依員工編號排（數字照大小：A0102 在 A0110 前面）；沒有編號的放最後、照姓名 */
const byNo = (a, b) => (a.no ? 0 : 1) - (b.no ? 0 : 1) || String(a.no || '').localeCompare(String(b.no || ''), 'en', {numeric:true}) || String(a.name).localeCompare(String(b.name), 'zh-Hant');
const deptRecs = () => ST.list('depts').filter(d => d && d.id && d.id !== '_cfg' && d.name);
const cfg = () => ST.get('depts', '_cfg') || {};
const anchor = () => SC.isDate(cfg().anchor) ? cfg().anchor : SC.DEFAULT_ANCHOR;
const shiftsAll = () => SC.cleanShifts(cfg().shifts);
const saveCfg = patch => ST.save('depts', Object.assign({}, cfg(), patch, {id:'_cfg', at:Date.now(), by:me()}));
const monthRecs = m => ST.list('sched').filter(r => r && r.date === m);
const monthCfg = m => ST.get('sched', `${m}|_m`) || {};
const deptRec = name => deptRecs().find(d => d.name === name) || null;
const statusRec = (m, d) => d ? ST.get('sched', `${m}|_d|${d.id}`) : null;
const skipSet = () => new Set(Array.isArray(cfg().skip) ? cfg().skip : []);
/* ---------- 門市規則（v130，2026-12-28）：哪些部門是門市、門市自己的應排時數和管制休假 ---------- */
const shopSet = () => new Set(Array.isArray(cfg().shops) ? cfg().shops : []);
/** 這個部門用的正職應排時數：門市用 starget（沒填就用 target），其他部門用 target */
const targetFor = (name, m) => { const mc = monthCfg(m); return (shopSet().has(name) && Number(mc.starget)) || Number(mc.target) || 0; };
/** 這個月的時數填了沒（有設門市就看門市的） */
const hoursSet = m => { const mc = monthCfg(m); return shopSet().size ? !!(mc.starget || mc.target) : !!mc.target; };
/** 這個部門班表上的特殊日：全公司＋這個部門自己標的 */
const spAllOf = (name, m) => spOf(m).concat(SC.cleanSp((statusRec(m, deptRec(name)) || {}).sp, m).map(x => Object.assign(x, {who:name}))).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : 0);
const needSched = s => s.on !== false && !s.nosched;
/* ---------- 部門改名（2026-12-04）：整個部門一起改；新名稱已經有了＝合併 ---------- */
const cleanDept = v => String(v == null ? '' : v).replace(/[\s　]+/g, ' ').trim().slice(0, 40);
/** 匯入員工名單（從 Apollo 讀、貼上 Excel）時的部門對照 {Apollo 的舊名: 看板的新名} */
const deptAlias = () => { const a = cfg().deptAlias; return a && typeof a === 'object' && !Array.isArray(a) ? a : {}; };
/** 這個部門名稱有沒有在用（員工、部門紀錄、不需要班表的部門、任何月份的班表） */
const deptUsed = name => ST.list('staff').some(s => s && s.dept === name) || deptRecs().some(d => d.name === name) || skipSet().has(name) || ST.list('sched').some(r => r && r.sid && r.dept === name);
/** 新名稱有沒有問題：回錯誤訊息，沒問題回 '' */
function renameErr(from, to){
  if (!to) return '請輸入新的部門名稱。';
  if (to === from) return '名稱沒有改。';
  if (to === NO_DEPT) return `不能改成「${NO_DEPT}」。`;
  if (/[,，、;；\s]/.test(to)) return '部門名稱不能有空白、逗號、頓號或分號（班別的「適用部門」用這些符號分開部門）。';
  return '';
}
/** 整個部門改名：員工、各月班表、部門紀錄（填寫連結不變）、不需要班表、班別適用部門、送 Apollo 紀錄、匯入對照一起改。
 *  新名稱已經有了＝合併：保留新名稱那個部門的填寫連結和送出／鎖定狀態，舊部門的連結失效。 */
function renameDept(from, to){
  const t = Date.now(), by = me(), merge = deptUsed(to), c = cfg();
  const oldD = deptRec(from), newD = merge ? deptRec(to) : null;
  const staff = ST.list('staff').filter(s => s && s.id && s.dept === from).map(s => Object.assign({}, s, {dept:to, updatedAt:t, updatedBy:by}));
  const recs = [], drop = [];
  for (const r of ST.list('sched')) {
    if (!r || !r.id) continue;
    if (oldD && newD && r.id.endsWith(`|_d|${oldD.id}`)) { drop.push(r.id); continue; }   // 合併：舊部門的送出／鎖定狀態不留
    const ap = Array.isArray(r.ap) && r.ap.some(a => a && a.dept === from) ? r.ap.map(a => a && a.dept === from ? Object.assign({}, a, {dept:to}) : a) : null;
    if (r.dept === from || ap) recs.push(Object.assign({}, r, r.dept === from ? {dept:to} : {}, ap ? {ap} : {}));
  }
  if (staff.length) ST.saveMany('staff', staff);
  if (recs.length) ST.saveMany('sched', recs);
  if (drop.length) ST.removeMany('sched', drop);
  if (oldD) { if (newD) ST.remove('depts', oldD.id); else ST.save('depts', Object.assign({}, oldD, {name:to})); }
  const uniq = list => { const out = []; for (const x of list) { const v = x === from ? to : x; if (!out.includes(v)) out.push(v); } return out; };
  const fixSh = list => Array.isArray(list) ? list.map(x => x && typeof x === 'object' && deptList(x).includes(from) ? Object.assign({}, x, {d:uniq(deptList(x)).join(', ')}) : x) : list;
  const sk = Array.isArray(c.skip) ? c.skip : [];
  const al = Object.assign({}, deptAlias());
  for (const k of Object.keys(al)) if (al[k] === from) al[k] = to;
  al[from] = to; delete al[to];   // 改回原來的名稱：不要繞圈
  const patch = {skip: merge ? sk.filter(x => x !== from) : uniq(sk), deptAlias:al};
  if (Array.isArray(c.shops)) patch.shops = merge ? c.shops.filter(x => x !== from) : uniq(c.shops);
  if (Array.isArray(c.shifts)) patch.shifts = fixSh(c.shifts);
  if (Array.isArray(c.shiftsHidden)) patch.shiftsHidden = fixSh(c.shiftsHidden);
  saveCfg(patch);
  for (const k of ['dept', 'shDept', 'stDept']) if (B[k] === from) B[k] = to;
  B.grid = null; B.gridKey = '';
  return {merge, staff:staff.length, recs:recs.filter(r => r.sid).length, lostLink:!!(oldD && newD && oldD.t)};
}
/** 要排班表的部門（「班表設定」勾了不需要班表的部門、全部員工都不需要班表的部門不列） */
function deptNames(m){
  m = m || B.month;
  const out = [], sk = skipSet();
  for (const s of staffAll()) if (needSched(s) && s.dept && !sk.has(s.dept) && !out.includes(s.dept)) out.push(s.dept);
  for (const d of deptRecs()) if (!sk.has(d.name) && !out.includes(d.name) && monthRecs(m).some(r => r.dept === d.name && !(ST.get('staff', r.sid) || {}).nosched)) out.push(d.name);
  return out;
}
/** 所有部門（「不需要班表的部門」設定用） */
function allDeptNames(){
  const out = [];
  for (const s of staffAll()) if (s.on !== false && s.dept && !out.includes(s.dept)) out.push(s.dept);
  for (const d of deptRecs()) if (!out.includes(d.name)) out.push(d.name);
  return out;
}
/** 部門這個月要排的人：在職的部門員工，加上這個月已經排在這個部門的人 */
function staffOfDept(name, m){
  const have = new Set(monthRecs(m).filter(r => r.sid && r.dept === name).map(r => r.sid));
  return staffAll().filter(s => !s.nosched && ((s.on !== false && (s.dept || NO_DEPT) === name) || have.has(s.id)));
}
function daysOf(m, sid){ const r = ST.get('sched', `${m}|${sid}`); return r ? SC.cleanDays(r.days, m) : {}; }
function ctxOf(m, sid){
  const out = {};
  for (const mm of [SC.shiftMonth(m, -1), SC.shiftMonth(m, 1)]) for (const [dd, v] of Object.entries(daysOf(mm, sid))) out[`${mm}-${dd}`] = v;
  return out;
}
function deptSummary(name, m){
  const staff = staffOfDept(name, m), mc = monthCfg(m), shop = shopSet().has(name), lk = shop ? SC.lockDays(mc.lk, spAllOf(name, m), m) : [];
  let full = 0, errs = 0, warns = 0, started = 0;
  for (const s of staff) {
    const days = daysOf(m, s.id), all = Object.assign(ctxOf(m, s.id), Object.fromEntries(Object.entries(days).map(([dd, v]) => [`${m}-${dd}`, v])));
    if (Object.keys(days).length) started++;
    const r = SC.checkStaff({month:m, days:all, anchor:anchor(), target: SC.usesTarget(s) ? targetFor(name, m) : 0, needCode: SC.shiftsFor(cfg().shifts, name).length > 0,
      shop, pt:SC.isPT(s), hol:mc.hol || [], lk});
    if (!r.sum.blank) full++;
    errs += r.issues.filter(i => i.sev === 'err').length; warns += r.issues.filter(i => i.sev === 'warn').length;
  }
  return {staff, full, started, errs, warns};
}

/* ---------- 畫面 ---------- */
function keep(el, fn){   // 重畫一個區塊，保留正在輸入的欄位（游標所在的欄位、貼上框）
  const a = document.activeElement, inside = a && el.contains(a) && a.id;
  const vals = {}; el.querySelectorAll('[data-keep="1"]').forEach(i => { if (i.id) vals[i.id] = i.value; });
  if (inside && a.matches('input:not([type="checkbox"]), textarea')) vals[inside] = a.value;
  let sel = null; try { if (inside && typeof a.selectionStart === 'number') sel = [a.selectionStart, a.selectionEnd]; } catch {}
  fn();
  for (const [id, v] of Object.entries(vals)) { const i = document.getElementById(id); if (i && el.contains(i)) i.value = v; }
  if (inside) { const i = document.getElementById(inside); if (i && el.contains(i)) { i.focus(); if (sel) try { i.setSelectionRange(sel[0], sel[1]); } catch {} } }
}
const hint = (k, short, long) => window.cdHint ? window.cdHint(k, short, long) : `<p class="sc-sub">${short} ${long}</p>`;
/* ---------- 頁籤（2026-12-14）----------
 * 使用者：「讓頁面可以更簡單好上手、更直覺」。以前九個區塊疊成一長頁，現在跟看板其他頁一樣用頁籤，一次只看一項。
 * 頁籤用 pv-seg／pv-tab（新進人員、工作手冊、行事曆同一種），不用左邊直排：部門班表（31 天）要整個寬度。
 * 選哪一頁記在這個瀏覽器；從工作手冊程序、例行工作點過來（app.js goSpot 讓按鈕閃一下）會自己換到那一頁。 */
const TABS = [   // [key, 名稱, 要不要月份列]
  ['dept', '各部門班表', true], ['month', '本月設定', true], ['apx', '假單、打卡對照', true],
  ['staff', '員工名單', false], ['shift', '班別', false], ['year', '全年應排時數', false],
  ['line', 'LINE 改班', false], ['set', '班表設定', false]
];
const TAB_KEY = 'cd_sc_tab';
const tabOk = k => TABS.some(t => t[0] === k);
const tabNeedsMonth = k => (TABS.find(t => t[0] === k) || [])[2];
/** 頁籤上的小字：還沒做的事情多少（空字串＝不顯示） */
function tabBadge(k){
  try {
    const m = B.month, c = can();
    if (k === 'dept') { const n = deptNames().filter(x => { const st = statusRec(m, deptRec(x)); return st && st.st === 'sent' && !st.lock; }).length; return n ? `${n} 待確認` : ''; }
    if (k === 'month') return c && !hoursSet(m) ? '未填時數' : '';
    if (k === 'staff') return String(staffAll().filter(s => s.on !== false).length || '');
    if (k === 'shift') return String(shiftsAll().length || '');
    if (k === 'year') { const y = +m.slice(0, 4); return `${Array.from({length:12}, (_, i) => `${y}-${pad(i + 1)}`).filter(hoursSet).length}/12`; }
  } catch {}
  return '';
}
const tabLabel = k => k === 'month' ? `${+B.month.slice(5)} 月設定` : (TABS.find(t => t[0] === k) || [])[1];
function renderTabs(){
  const box = document.getElementById('sc-tabs'); if (!box) return;
  box.innerHTML = TABS.filter(([k]) => k !== 'line' || can()).map(([k]) => {
    const on = k === B.tab, b = tabBadge(k);
    return `<button class="pv-tab" type="button" role="tab" id="sc-t-${k}" aria-controls="sc-p-${k}" aria-selected="${on}" tabindex="${on ? 0 : -1}" data-sc-tab="${k}">${esc(tabLabel(k))}${b ? `<span>${esc(b)}</span>` : ''}</button>`;
  }).join('');
}
/** 換頁籤：不重畫內容，只切換顯示（正在輸入的東西不會不見） */
function setTab(k, opt){
  if (!tabOk(k) || (k === 'line' && !can())) return false;
  const o = opt || {};
  B.tab = k; B.menu = '';
  if (!o.noSave) { B.tabAuto = false; try { localStorage.setItem(TAB_KEY, k); } catch {} }
  document.querySelectorAll('#sched-view [data-sc-panel]').forEach(p => { p.hidden = p.dataset.scPanel !== k; });
  document.querySelectorAll('#sched-view [data-sc-tab]').forEach(b => { const on = b.dataset.scTab === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  const top = document.getElementById('sc-top');
  if (top) keep(top, renderTop);
  if (k === 'line' && !LN.data && !LN.busy && can()) lineCall('lineStatus');   // 打開才向雲端讀 LINE 設定
  if (o.focus) { const b = document.getElementById('sc-t-' + k); if (b) b.focus(); }
  return true;
}
/** el 在沒打開的頁籤裡：換到那一頁（goSpot 閃按鈕、別的頁面帶過來時用） */
function reveal(el){
  const p = el && el.closest ? el.closest('[data-sc-panel]') : null;
  return !!(p && p.hidden && setTab(p.dataset.scPanel, {noSave:true}));
}
/** app.js 的 goSpot（工作手冊程序、例行工作的連結）找到按鈕後加 .flash 閃一下：按鈕在沒打開的頁籤裡就換過去再捲到它 */
function observeFlash(root){
  if (!window.MutationObserver) return;
  new MutationObserver(list => {
    for (const r of list) {
      const el = r.target;
      if (el.classList && el.classList.contains('flash') && reveal(el)) { el.scrollIntoView({block:'center'}); return; }
    }
  }).observe(root, {subtree:true, attributes:true, attributeFilter:['class']});
}
/** 頁籤之間的連結（說明文字裡的「員工名單」）：<button data-sc="tab|staff"> */
const tabLink = (k, text) => `<button type="button" class="link" data-sc="tab|${k}">${esc(text || tabLabel(k))}</button>`;
function render(){
  const root = document.getElementById('sched-view');
  if (!root) return;
  if (!tabOk(B.tab) || B.tabAuto) {
    // 雲端資料可能晚一點才到：一開始沒有員工名單先停在員工名單，名單到了就換回上次停的頁（或各部門班表）
    let t = ''; try { t = localStorage.getItem(TAB_KEY) || ''; } catch {}
    B.tabAuto = !staffAll().length && can();
    const nt = B.tabAuto ? 'staff' : tabOk(t) ? t : 'dept';
    if (nt !== B.tab) { if (root.dataset.ready) setTab(nt, {noSave:true}); else B.tab = nt; }
  }
  if (B.tab === 'line' && !can()) B.tab = 'dept';
  if (!root.dataset.ready) {
    root.dataset.ready = '1';
    const P = (k, inner) => `<div class="sc-p" role="tabpanel" id="sc-p-${k}" aria-labelledby="sc-t-${k}" data-sc-panel="${k}" tabindex="-1"${k === B.tab ? '' : ' hidden'}>${inner}</div>`;
    const S = (id, label) => `<section class="ov-card sc-card" id="${id}" aria-labelledby="${id}-h"><div class="ov-h"><h2 class="sc-sum" id="${id}-h">${label}</h2></div><div id="${id}-body"></div></section>`;
    root.innerHTML = `<div class="pv-seg sc-tabs" id="sc-tabs" role="tablist" aria-label="班表"></div>
      <div class="sc-top" id="sc-top"></div>
      ${P('dept', `<section class="ov-card sc-card" id="sc-depts" aria-label="各部門班表"></section>
        <section class="ov-card sc-card" id="sc-gridsec" aria-label="部門班表" hidden></section>`)}
      ${P('month', '<section class="ov-card sc-card" id="sc-month" aria-label="每月設定"></section>')}
      ${P('apx', S('sc-apx', '假單、打卡對照'))}
      ${P('staff', S('sc-staff', '員工名單'))}
      ${P('shift', S('sc-shift', '班別設定'))}
      ${P('year', S('sc-year', '全年應排時數'))}
      ${P('line', S('sc-line', 'LINE 群組改班表'))}
      ${P('set', S('sc-set', '班表設定'))}`;
    bind(root);
    observeFlash(root);
    if (B.tab === 'line' && !LN.data && !LN.busy && can()) setTimeout(() => lineCall('lineStatus'), 0);
  }
  renderTabs();
  keep(document.getElementById('sc-top'), renderTop);
  keep(document.getElementById('sc-depts'), renderDepts);
  renderGrid();
  keep(document.getElementById('sc-month'), renderMonth);
  keep(document.getElementById('sc-apx'), renderApx);
  keep(document.getElementById('sc-year'), renderYear);
  keep(document.getElementById('sc-shift'), renderShifts);
  keep(document.getElementById('sc-staff'), renderStaff);
  keep(document.getElementById('sc-line'), renderLine);
  keep(document.getElementById('sc-set'), renderSet);
}
function renderTop(){
  const [y, m] = B.month.split('-'), mc = monthCfg(B.month), c = can(), top = document.getElementById('sc-top');
  top.hidden = !tabNeedsMonth(B.tab) && !B.ap && !B.expMsg;   // 員工名單、班別、設定這些頁跟月份無關：不放月份列（送 Apollo 進行中、匯出結果還在時照樣顯示）
  // 匯出三種檔收進「匯出 ▾」選單：平常只看到「送到 Apollo」一個主要按鈕
  const exp = `<details class="sc-dd" id="sc-exp-dd"><summary class="btn">匯出<span aria-hidden="true"> ▾</span></summary><div class="sc-dd-m" role="group" aria-label="匯出">
      <button class="btn" type="button" data-sc="exp-apollo"><b>Apollo 匯入檔（.xlsx）</b><span>小幫手不能用時，到 Apollo「班表匯入」手動匯入</span></button>
      <button class="btn" type="button" data-sc="exp-detail"><b>明細 CSV</b><span>一人一天一列</span></button>
      <button class="btn" type="button" data-sc="exp-matrix"><b>總表 CSV</b><span>跟原本的 Excel 班表一樣</span></button></div></details>`;
  top.innerHTML = `
    <div class="month" role="group" aria-label="班表月份">
      <button class="btn icon" type="button" data-sc="prev" aria-label="上個月">‹</button>
      <span class="m-label">${+y} 年 ${+m} 月</span>
      <button class="btn icon" type="button" data-sc="next" aria-label="下個月">›</button>
    </div>
    <span class="sp"></span>
    ${c ? `<button class="btn primary" type="button" data-sc="ap-open"${apBusy() ? ' disabled' : ''}>送到 Apollo</button>${exp}` : ''}
    ${c ? apLastHTML() : ''}
    ${c && B.ap ? apHTML() : ''}
    ${B.expMsg ? `<div class="sc-exp" role="status">${B.expMsg}<button type="button" class="btn icon" data-sc="exp-close" aria-label="關閉匯出結果">✕</button></div>` : ''}`;
}
/** 每月設定（人資填寫）：正職應排時數、國定假日；部門填寫頁會顯示，工時檢查用來比對 */
function renderMonth(){
  const el = document.getElementById('sc-month'), mc = monthCfg(B.month), c = can(), m = +B.month.slice(5), hol = SC.daysText(mc.hol), lk = SC.daysText(mc.lk), shops = [...shopSet()];
  const tIn = (id, label, v) => `<label class="sc-f sc-big" for="${id}">${label}</label><span class="sc-f"><input class="inp" id="${id}" type="number" min="0" max="400" step="0.5" inputmode="decimal" value="${v || ''}" placeholder="例：152">小時</span>`;
  el.innerHTML = `<div class="ov-h"><h2>${m} 月設定</h2><span class="sc-sub">人資填寫・部門填寫頁會顯示</span></div>
    ${!hoursSet(B.month) ? `<p class="sc-warn">${m} 月的正職應排時數還沒填${c ? '，請填在下面' : ''}。</p>` : ''}
    ${c ? `<div class="sc-row sc-mrow">
      ${shops.length ? tIn('sc-starget', `${m} 月門市正職應排時數`, mc.starget) : ''}
      ${tIn('sc-target', shops.length ? '其他部門正職應排時數' : `${m} 月正職應排時數`, mc.target)}
      <label class="sc-f sc-big" for="sc-hol">國定假日${shops.length ? '（門市雙倍薪）' : ''}</label><span class="sc-f"><input class="inp" id="sc-hol" inputmode="text" value="${esc(hol)}" placeholder="例：4-10, 28">日</span>
      ${shops.length ? `<label class="sc-f sc-big" for="sc-lk">門市管制休假</label><span class="sc-f"><input class="inp" id="sc-lk" inputmode="text" value="${esc(lk)}" placeholder="例：4-10, 27-28">日</span>` : ''}
    </div>` : `<p class="sc-mro">${shops.length ? `門市正職應排 <b>${mc.starget ? fmtH(mc.starget) + ' 小時' : '未填'}</b>　其他部門` : '正職應排'} <b>${mc.target ? fmtH(mc.target) + ' 小時' : shops.length ? '不比對' : '未填'}</b>　國定假日 <b>${hol ? hol + ' 日' : '無'}</b>${shops.length ? `　門市管制休假 <b>${lk ? lk + ' 日' : '無'}</b>` : ''}</p>`}
    ${spEditorHTML(B.month, c)}
    ${hint('sc-month', '', '應排時數用來比對正職員工（身分寫「正職」或空白）這個月「班表＋公差」的時數（補／特休不算），兼職、工讀不比對；沒填就不比對。哪些部門算門市在「班表設定 → 門市規則」勾。特殊日標了「月會」的會議日，門市自動算管制休假。國定假日在部門「快速填入」時會自動排成「國定假日」。每個月各填一次，換月份用上面的 ‹ ›。特殊日全公司都看得到（班表表頭會標「節」「會」）；各門市也可以在自己的填寫頁標門市自己的特殊日。')}`;
}
/** 特殊日（節慶、會議）：人資標的全公司都看得到；各部門在自己的填寫頁另外標 */
const spOf = m => SC.cleanSp(monthCfg(m).sp, m);
function spEditorHTML(m, c){
  const list = spOf(m), n = SC.daysIn(m);
  const chips = list.map((x, i) => `<span class="sg-spi y-${x.y}">${+x.d} 日 ${esc(SC.spText(x))}${c ? `<button type="button" class="sc-spx" data-sc="sp-del|${i}" aria-label="刪除 ${+x.d} 日 ${esc(x.t)}">✕</button>` : ''}</span>`).join('');
  return `<h3 class="sc-h3">${+m.slice(5)} 月特殊日（節慶、會議）</h3>
    <div class="sc-row sc-sps">${chips || '<span class="sc-sub">還沒有標特殊日</span>'}</div>
    ${c ? `<div class="sc-row sc-spadd">
      <label class="sr-only" for="sc-sp-d">特殊日日期</label><select class="inp" id="sc-sp-d" data-keep="1">${Array.from({length:n}, (_, i) => `<option value="${i + 1}">${i + 1} 日（${SC.WD[SC.wday(SC.dateOf(m, pad(i + 1)))]}）</option>`).join('')}</select>
      <label class="sr-only" for="sc-sp-t">特殊日名稱</label><input class="inp sc-sp-t" id="sc-sp-t" maxlength="20" data-keep="1" placeholder="名稱，例：情人節、店長會議" autocomplete="off">
      <label class="sr-only" for="sc-sp-y">特殊日類別</label><select class="inp" id="sc-sp-y" data-keep="1"><option value="f">節慶</option><option value="m">會議</option></select>
      <button type="button" class="btn" data-sc="sp-add">＋ 新增特殊日</button>
    </div>` : ''}`;
}
/** 每月應排時數總表：一次填好整年的正職應排時數和國定假日（和「X 月設定」是同一份資料） */
function renderYear(){
  const el = document.getElementById('sc-year'), c = can(), y = B.year || +B.month.slice(0, 4);
  const months = Array.from({length:12}, (_, i) => `${y}-${pad(i + 1)}`);
  const filled = months.filter(hoursSet).length, shops = [...shopSet()], sh = shops.length > 0;
  el.querySelector('.sc-sum').textContent = `全年應排時數（${y} 年已填 ${filled}／12 個月）`;
  const rows = months.map(m => {
    const mc = monthCfg(m), hol = SC.daysText(mc.hol), lk = SC.daysText(mc.lk), hs = new Set(mc.hol || []);
    const wd = SC.ddList(m).filter(dd => { const w = SC.wday(SC.dateOf(m, dd)); return w >= 1 && w <= 5 && !hs.has(dd); }).length;
    const label = `${+m.slice(5)} 月`;
    const hrs = (f, id, name, ph) => c ? `<input class="inp sc-yt" id="${id}${m}" data-ym="${m}" data-f="${f}" type="number" min="0" max="400" step="0.5" inputmode="decimal" value="${mc[f] || ''}" placeholder="${ph}" aria-label="${label}${name}">` : mc[f] ? fmtH(mc[f]) : '—';
    return `<tr${m === B.month ? ' class="on"' : ''}><th scope="row"><button type="button" class="link" data-sc="y-go" data-ym="${m}" title="切換到這個月">${label}</button></th>
      ${sh ? `<td>${hrs('starget', 'sc-ys-', '門市正職應排時數', '例：160')}</td>` : ''}
      <td>${hrs('target', 'sc-yt-', sh ? '其他部門正職應排時數' : '正職應排時數', sh ? '不比對' : '例：152')}</td>
      <td>${c ? `<input class="inp sc-yh" id="sc-yh-${m}" data-ym="${m}" data-f="hol" inputmode="text" value="${esc(hol)}" placeholder="例：1, 25" aria-label="${label}國定假日">` : hol || '—'}</td>
      ${sh ? `<td>${c ? `<input class="inp sc-yh" id="sc-yl-${m}" data-ym="${m}" data-f="lk" inputmode="text" value="${esc(lk)}" placeholder="例：4-10" aria-label="${label}門市管制休假">` : lk || '—'}</td>
      <td class="sc-ysp">${SC.spRuns(spOf(m)).map(({a, b, x}) => `${a === b ? a : `${a}-${b}`} ${esc(x.t)}`).join('、') || '—'}</td>` : ''}
      <td class="sc-sub">平日 ${wd} 天</td></tr>`;
  }).join('');
  document.getElementById('sc-year-body').innerHTML = `
    <div class="sc-row"><div class="month" role="group" aria-label="總表年份"><button class="btn icon" type="button" data-sc="y-prev" aria-label="上一年">‹</button><span class="m-label">${y} 年</span><button class="btn icon" type="button" data-sc="y-next" aria-label="下一年">›</button></div>
    <span class="sc-sub">一次填好每個月的正職應排時數和國定假日${sh ? '、門市管制休假' : ''}；連續的日子可以寫 4-10；填完按 Tab 就存。和「X 月設定」是同一份資料。</span></div>
    ${sh ? `<p class="sc-sub">門市：${shops.map(esc).join('、')}（在<button type="button" class="link" data-sc="tab|set">班表設定 → 門市規則</button>改）。全年門市合計 <b>${fmtH(months.reduce((n, m) => n + (Number(monthCfg(m).starget) || 0), 0))}</b> 小時。</p>` : ''}
    <div class="sc-tw"><table class="sc-t sc-year"><thead><tr><th scope="col">月份</th>${sh ? '<th scope="col">門市正職時數</th><th scope="col">其他部門正職</th><th scope="col">國定假日（門市雙倍薪）</th><th scope="col">門市管制休假</th><th scope="col">節慶、會議</th>' : '<th scope="col">正職應排時數</th><th scope="col">國定假日（日期）</th>'}<th scope="col">參考</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="foot-note">「參考」是週一到週五扣掉國定假日的天數，只供對照；應排時數照公司的規定填${sh ? '，其他部門沒填就不比對時數。節慶、會議點月份到「X 月設定」改' : ''}。點月份可以切換到那個月的班表。</p>`;
}
function statusChip(name, m){
  const st = statusRec(m, deptRec(name));
  if (st && st.lock) return `<span class="chip">已鎖定 ${when(st.lockAt)}</span>`;
  if (st && st.st === 'sent') return `<span class="chip ok" title="${esc(st.sentBy || '')}">已送出 ${when(st.sentAt)}</span>`;
  if (st && st.st === 'draft') return `<span class="chip warn" title="${esc(st.editBy || '')}">填寫中${st.sentAt ? '（送出後又改過）' : ''}</span>`;
  return '<span class="chip">還沒送出</span>';
}
function confirmBtn(key, label, again, cls){
  const on = B.confirm === key;
  return `<button type="button" class="btn${on ? ' danger' : ''}${cls ? ' ' + cls : ''}" data-sc="${esc(key)}">${on ? again : label}</button>`;
}
function renderDepts(){
  const el = document.getElementById('sc-depts'), c = can(), names = deptNames(), all = staffAll();
  const noDept = all.filter(s => needSched(s) && !s.dept).length, sk = [...skipSet()], noNeed = all.filter(s => s.on !== false && s.nosched && !skipSet().has(s.dept)).length;
  if (!all.length) {
    el.innerHTML = `<div class="ov-h"><h2>各部門班表</h2></div><p class="sc-empty">還沒有員工名單。${c ? `先到${tabLink('staff', '「員工名單」')}按「從 Apollo 讀員工名單」，就會依部門列出來，再幫各門市設定進入密碼。` : '請有「班表管理」權限的人匯入員工名單。'}</p>`;
    return;
  }
  const rows = names.map(name => {
    const d = deptRec(name), s = deptSummary(name, B.month), st = statusRec(B.month, d), hasPw = !!(d && d.on !== false && pwOk(d.pw)), live = !hasPw && d && d.t && d.on !== false, id = d ? d.id : '';
    const chk = !s.started ? '<span class="chip">—</span>' : s.errs ? `<span class="chip danger">${s.errs} 個問題</span>` : s.warns ? `<span class="chip warn">${s.warns} 項確認</span>` : '<span class="chip ok">符合</span>';
    const link = !c ? (hasPw ? '已設密碼' : live ? '舊的專屬連結' : '未開放')
      : hasPw ? `<code class="sc-pw" title="進入密碼">${esc(d.pw)}</code><button type="button" class="btn" data-sc="pwcopy" data-d="${esc(name)}" title="複製連結、門市、密碼，貼到 LINE 給門市主管">複製給主管</button><button type="button" class="btn" data-sc="pw" data-d="${esc(name)}" aria-expanded="${!!(B.pw && B.pw.name === name)}">改密碼</button>`
      : `<button type="button" class="btn${live ? '' : ' primary'}" data-sc="pw" data-d="${esc(name)}" aria-expanded="${!!(B.pw && B.pw.name === name)}">設定密碼</button>${live ? '<span class="sc-sub">（舊的專屬連結還能用，設了密碼就停用）</span>' : ''}`;
    const lockBtn = !c || !s.staff.length ? '' : st && st.lock ? `<button type="button" class="btn" data-sc="unlock" data-d="${esc(name)}">解除鎖定</button>` : `<button type="button" class="btn" data-sc="lock" data-d="${esc(name)}" title="鎖定後部門連結只能看、不能改">鎖定</button>`;
    // 不常用的（停用、舊連結、改名）收進「更多 ▾」：每一列平常只看到 密碼／開啟班表／鎖定
    const renBtn = !c ? '' : `<details class="sc-dd sc-rowdd" data-menu="${esc(name)}"${B.menu === name ? ' open' : ''}><summary class="btn">更多<span aria-hidden="true"> ▾</span></summary><div class="sc-dd-m" role="group" aria-label="${esc(name)} 更多">
        ${live ? `<button type="button" class="btn" data-sc="copy" data-d="${esc(name)}">複製舊的專屬連結</button>` : ''}${hasPw || live ? confirmBtn('off|' + id, hasPw ? '停用（這個門市進不去）' : '停用舊的專屬連結', '確定停用？') : ''}
        <button type="button" class="btn" data-sc="ren" data-d="${esc(name)}" aria-expanded="${!!(B.ren && B.ren.from === name)}">部門改名</button></div></details>`;
    return `<tr${B.dept === name ? ' class="on"' : ''}>
      <th scope="row"><button type="button" class="link" data-sc="open" data-d="${esc(name)}">${esc(name)}</button></th>
      <td data-l="人數">${s.staff.length} 人</td><td data-l="排班進度">${s.staff.length ? `${s.full}/${s.staff.length} 人排滿` : '—'}</td>
      <td data-l="狀態">${statusChip(name, B.month)}</td><td data-l="工時檢查">${chk}</td>
      <td class="sc-acts" data-l="進入密碼">${link}</td>
      <td class="sc-acts"><button type="button" class="btn${B.dept === name ? ' primary' : ''}" data-sc="open" data-d="${esc(name)}">${B.dept === name ? '班表在下面' : '開啟班表'}</button>${lockBtn}${renBtn}</td></tr>${c && B.ren && B.ren.from === name ? renRowHTML(name) : ''}${c && B.pw && B.pw.name === name ? pwRowHTML(name) : ''}`;
  }).join('');
  el.innerHTML = `<div class="ov-h"><h2>各部門班表</h2><span class="sc-sub">${+B.month.slice(5)} 月・部門送出後確認、鎖定、匯出</span></div>
    ${c ? `<div class="sc-row sc-share"><span class="sc-f">各門市共用的班表連結</span><code class="sc-url">${esc(shareUrl())}</code><button type="button" class="btn" data-sc="share">複製連結</button></div>` : ''}
    ${noDept ? `<p class="sc-warn">有 ${noDept} 位在職員工沒有部門，班表連結看不到他們；請到${tabLink('staff', '「員工名單」')}填上部門。</p>` : ''}
    <div class="sc-tw"><table class="sc-t"><thead><tr><th scope="col">部門</th><th scope="col">人數</th><th scope="col">排班進度</th><th scope="col">狀態</th><th scope="col">工時檢查</th><th scope="col">進入密碼</th><th scope="col"><span class="sr-only">動作</span></th></tr></thead><tbody>${rows}</tbody></table></div>
    ${sk.length || noNeed ? `<p class="foot-note">${sk.length ? `不需要班表的部門：${sk.map(esc).join('、')}（在${tabLink('set', '「班表設定」')}改）。` : ''}${noNeed ? `另有 ${noNeed} 位員工設成不需要班表（在${tabLink('staff', '「員工名單」')}的「要排班」改）。` : ''}</p>` : ''}
    ${c ? hint('sc-depts2', '', '各門市都用上面同一個連結：打開後選自己的門市、輸入這裡設的密碼，只看得到自己門市。每間門市按「設定密碼」（會先給一組 6 位數字，可以改），再按「複製給主管」貼到 LINE。密碼外流就按「改密碼」，舊密碼馬上不能用；密碼錯 5 次那個門市會鎖 15 分鐘。部門主管填好按「送出給人資」，你在這裡確認沒問題再鎖定、匯出。部門名稱錯了在「更多」改名。') : ''}`;
}
/** 「改名」打開的那一列：輸入新名稱；新名稱已經有了要再按一次確認（合併） */
function renRowHTML(name){
  const r = B.ren, to = cleanDept(r.to), merge = !renameErr(name, to) && deptUsed(to), on = B.confirm === 'ren-go';
  const n = ST.list('staff').filter(s => s && s.dept === name).length, nm = new Set(ST.list('sched').filter(x => x && x.sid && x.dept === name).map(x => x.date)).size;
  const d = deptRec(name), dt = merge ? deptRec(to) : null;
  const what = `會一起改：這個部門的 ${n} 位員工（含離職）${nm ? `、${nm} 個月的班表` : ''}、班別的「適用部門」${d && d.t && !dt ? '；填寫連結不變，部門主管不用換連結' : ''}。之後「從 Apollo 讀員工名單」或貼上 Excel 時，「${name}」會自動換成新名稱。`;
  const mg = merge ? `<p class="sc-warn" role="status">「${esc(to)}」已經有了：會把「${esc(name)}」的人和班表併到「${esc(to)}」。${dt ? `合併後用「${esc(to)}」的填寫連結和送出、鎖定狀態${d && d.t ? `，「${esc(name)}」原本的填寫連結會失效` : ''}。` : ''}</p>` : '';
  return `<tr class="sc-ren"><td colspan="7"><div class="sc-row">
      <label class="sc-f" for="sc-ren-in">「${esc(name)}」改成</label>
      <input class="inp" id="sc-ren-in" type="text" maxlength="40" value="${esc(r.to)}" aria-describedby="sc-ren-what"${r.err ? ' aria-invalid="true"' : ''}>
      <button type="button" class="btn${on ? ' danger' : ' primary'}" id="sc-ren-go" data-sc="ren-go">${on ? '確定合併' : merge ? '合併' : '改名'}</button>
      <button type="button" class="btn" data-sc="ren-x">取消</button></div>
    ${r.err ? `<p class="sc-warn" role="alert">${esc(r.err)}</p>` : ''}${mg}
    <p class="sc-sub" id="sc-ren-what">${esc(what)}</p></td></tr>`;
}
/** 「設定密碼／改密碼」打開的那一列（2026-12-21） */
function pwRowHTML(name){
  const r = B.pw, d = deptRec(name), old = d && d.on !== false && pwOk(d.pw);
  return `<tr class="sc-ren"><td colspan="7"><div class="sc-row">
      <label class="sc-f" for="sc-pw-in">「${esc(name)}」的密碼</label>
      <input class="inp" id="sc-pw-in" type="text" maxlength="20" autocomplete="off" spellcheck="false" value="${esc(r.v)}" aria-describedby="sc-pw-what"${r.err ? ' aria-invalid="true"' : ''}>
      <button type="button" class="btn primary" data-sc="pw-go">儲存</button>
      <button type="button" class="btn" data-sc="pw-x">取消</button></div>
    ${r.err ? `<p class="sc-warn" role="alert">${esc(r.err)}</p>` : ''}
    <p class="sc-sub" id="sc-pw-what">4–20 個字，不能有空白（數字最好打）。${old ? '儲存後舊密碼馬上不能用，要告訴門市主管新的密碼。' : d && d.t && d.on !== false ? '儲存後這個門市原本的專屬連結就停用，改用共用連結＋密碼。' : ''}</p></td></tr>`;
}
async function copyText(text, ok, label){
  try { await navigator.clipboard.writeText(text); toast(ok); }
  catch { window.prompt(label + '（請複製）', text); }
}
function renderGrid(){
  const sec = document.getElementById('sc-gridsec');
  if (!B.dept || !deptNames().concat([NO_DEPT]).includes(B.dept)) { sec.hidden = true; B.grid = null; B.gridKey = ''; sec.innerHTML = ''; return; }
  sec.hidden = false;
  const m = B.month, staff = staffOfDept(B.dept, m), st = statusRec(m, deptRec(B.dept)), mc = monthCfg(m), c = can(), shop = shopSet().has(B.dept);
  const key = [B.dept, m, c, shop, staff.map(s => s.id).join(',')].join('|');   // 特殊日改了用 set() 更新，不用重建
  const data = Object.fromEntries(staff.map(s => [s.id, daysOf(m, s.id)])), ctx = Object.fromEntries(staff.map(s => [s.id, ctxOf(m, s.id)]));
  const sp = spAllOf(B.dept, m);
  const opt = {month:m, staff:staff.map(s => ({id:s.id, name:s.name, title:s.title, kind:s.kind})), data, ctx, anchor:anchor(), target:targetFor(B.dept, m), hol:mc.hol || [], shop, lk:mc.lk || [], readOnly:!c, shifts:SC.shiftsFor(cfg().shifts, B.dept), allShifts:SC.cleanShifts(cfg().shifts), sp};
  const head = `<div class="ov-h"><h2>${esc(B.dept)}　${+m.slice(0, 4)} 年 ${+m.slice(5)} 月班表</h2>${statusChip(B.dept, m)}<button type="button" class="btn icon" data-sc="close" aria-label="關閉班表" style="margin-left:auto">✕</button></div>
    <p class="sc-sub">${st && st.lock ? '已鎖定：部門連結只能看；人資在這裡改的會直接存。' : c ? '人資在這裡改的會直接存，部門連結重新整理後就看得到。' : '你沒有「班表管理」權限，只能查看。'}${st && st.sentBy ? `　送出：${esc(st.sentBy)}` : ''}</p>`;
  if (B.grid && B.gridKey === key && sec.querySelector('#sc-grid')) {
    sec.querySelector('.sc-head').innerHTML = head;
    if (!B.grid.editing()) B.grid.set(opt);
    return;
  }
  sec.innerHTML = `<div class="sc-head">${head}</div><div id="sc-grid"></div>`;
  B.gridKey = key;
  B.grid = SC.Grid(sec.querySelector('#sc-grid'), Object.assign(opt, {onChange:saveCells, onToast:toast}));
}
function saveCells(changes){
  const m = B.month, by = new Map();
  for (const c of changes) { if (!by.has(c.sid)) by.set(c.sid, []); by.get(c.sid).push(c); }
  const recs = [];
  for (const [sid, cs] of by) {
    const id = `${m}|${sid}`, cur = ST.get('sched', id), days = Object.assign({}, cur && cur.days);
    for (const c of cs) { if (c.v) days[c.dd] = c.v; else delete days[c.dd]; }
    recs.push(Object.assign({}, cur || {id, date:m, sid}, {dept:B.dept, days, updatedAt:Date.now(), updatedBy:me()}));
  }
  ST.saveMany('sched', recs);
}

/* ---------- 班別設定 ---------- */
const SH_COLS = [   // Apollo 班別清單的標題 → 欄位（依序找，先找到的優先）
  ['c', [/^班[別次](代碼|代號|編號)$/, /^(代碼|代號|編號)$/, /班[別次](代碼|代號|編號)/, /^班別$/, /^班次$/]],
  ['n', [/^班別名稱$/, /^名稱$/, /(班別|班次)名稱/, /說明|備註/]],
  ['s', [/^上班(時間)?$/, /上班|開始|起始|^起$/]],
  ['e', [/^下班(時間)?$/, /下班|結束|^迄$/]],
  ['b', [/^休息(時數|時間|小時|分鐘)?$/, /休息/]],
  ['d', [/適用部門|^部門/]]
];
const hm = t => +t.slice(0, 2) * 60 + +t.slice(3, 5);
function parseBreak(v, mins){
  v = String(v || '').trim();
  if (!v) return 0;
  const g = /(\d{1,2}[:：]?\d{0,2})\s*[-~～－–至到]\s*(\d{1,2}[:：]?\d{0,2})/.exec(v);   // 12:00-13:00 這種時段
  if (g) { const a = SC.parseTime(g[1]), b = SC.parseTime(g[2]); if (a && b) { let x = hm(b) - hm(a); if (x < 0) x += 1440; return Math.round(x / 60 * 100) / 100; } }
  const n = parseFloat(v);
  if (!isFinite(n) || n < 0) return 0;
  return Math.round((mins || n > 12 ? n / 60 : n) * 100) / 100;
}
function parseShifts(text){
  text = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const rows = lines.some(l => l.includes('\t')) ? lines.map(l => l.split('\t')) : parseCSV(text);
  const norm = v => String(v || '').replace(/[\s　]+/g, '').replace(/（/g, '(').replace(/）/g, ')');
  const hi = rows.slice(0, 15).findIndex(r => r.some(c => /上班|開始|班[別次](代碼|代號|編號)/.test(norm(c))));
  if (hi < 0) return {err:'找不到標題列：要有「班次代碼」或「班別代碼」那一欄（請連標題列一起複製）'};
  const head = rows[hi].map(norm), map = {}, used = new Set();
  for (const [f, pats] of SH_COLS) for (const p of pats) { const i = head.findIndex((h, j) => !used.has(j) && p.test(h)); if (i >= 0) { map[f] = i; used.add(i); break; } }
  if (map.c == null && map.n == null) return {err:'找不到「班次代碼」或「班別代碼」欄'};
  const out = [], bad = [];
  for (const r of rows.slice(hi + 1)) {
    const g = f => map[f] == null ? '' : String(r[map[f]] == null ? '' : r[map[f]]).replace(/[\s　]+/g, ' ').trim();
    const code = SC.cleanCode(g('c') || g('n'));
    if (!code) continue;
    const rs = g('s').replace(/^(\d{1,2}:\d{2}):\d{2}$/, '$1'), re = g('e').replace(/^(\d{1,2}:\d{2}):\d{2}$/, '$1');
    const st = SC.parseTime(rs) || '', en = SC.parseTime(re) || '';
    if ((rs || re) && !(st && en)) bad.push(code);   // 時間看不懂：代碼照樣匯入，時間留空
    out.push({c:code, n:g('c') ? g('n').slice(0, 20) : '', s:st, e:en, b:parseBreak(g('b'), map.b != null && /分/.test(head[map.b])), d:g('d').slice(0, 200)});
  }
  if (!out.length) return {err:'標題列下面沒有資料'};
  return {rows:out, bad, head:Object.fromEntries(Object.entries(map).map(([f, i]) => [f, rows[hi][i]]))};
}
function shPreview(){
  const x = B.shImp;
  if (!x) return '';
  if (x.err) return `<p class="sc-warn" role="alert">${esc(x.err)}</p>`;
  const have = new Set(shiftsAll().map(s => s.c)), add = x.rows.filter(r => !have.has(r.c)).length;
  const L = {c:'代碼', n:'名稱', s:'上班', e:'下班', b:'休息', d:'適用部門'};
  return `<div class="sc-prev" role="status">
    <p>讀到 <b>${x.rows.length}</b> 種班別：新增 <b>${add}</b>、更新 <b>${x.rows.length - add}</b>。對到的欄位：${Object.entries(x.head).map(([f, h]) => `${L[f]}←「${esc(h)}」`).join('、')}</p>
    <p class="sc-sub">${x.rows.slice(0, 10).map(r => `${esc(r.c)} ${esc(r.s && r.e ? SC.shiftText(r) : r.n)}`).join('、')}${x.rows.length > 10 ? '…' : ''}</p>
    ${x.rows.some(r => !(r.s && r.e)) ? `<p class="sc-sub">${x.rows.filter(r => !(r.s && r.e)).length} 種沒有上下班時間：部門選這些班別時要自己填時間（之後會記住最常用的時間）；已經設定過時間的班別不會被清掉。</p>` : ''}
    ${x.bad.length ? `<p class="sc-sub">上下班時間看不懂（時間先留空）：${x.bad.slice(0, 8).map(esc).join('、')}</p>` : ''}
    <div class="sc-row"><button type="button" class="btn primary" data-sc="sh-import">匯入</button><button type="button" class="btn" data-sc="sh-cancel">取消</button></div></div>`;
}
const deptList = x => String(x.d || '').split(/[,，、;；\s]+/).filter(Boolean);
const shMatch = (x, q) => !q || (x.c + ' ' + x.n).toLowerCase().includes(q);
/** 選部門、勾班別：勾了＝把部門加進那個班別的「適用部門」 */
function shPickHTML(list, depts){
  if (!depts.length) return '';
  if (!depts.includes(B.shDept)) B.shDept = depts[0];
  const name = B.shDept, q = B.shQ.trim().toLowerCase(), has = x => deptList(x).includes(name);
  const picked = list.filter(has).length, open = list.filter(x => !x.d).length;
  const shown = list.filter(x => shMatch(x, q) && (!B.shOnly || has(x)));
  return `<div class="sc-shpick">
    <h3 class="sc-h3">選部門、勾班別</h3>
    <div class="sc-row">
      <label class="sc-f" for="sc-shd">部門</label><select class="inp" id="sc-shd">${depts.map(d => `<option${d === name ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select>
      <input class="inp" id="sc-shq2" type="search" placeholder="找代碼或名稱，例如：京、物流、A0" aria-label="找班別" value="${esc(B.shQ)}">
      <label class="sc-on"><input type="checkbox" id="sc-shonly"${B.shOnly ? ' checked' : ''}>只看已勾的</label>
    </div>
    <p class="sc-sub" role="status"><b>${esc(name)}</b> 已勾 <b>${picked}</b> 種${picked ? '：這個部門的主管只看得到勾的這些。' : `：還沒勾，主管看得到所有沒指定部門的班別（${open} 種）。`}勾了會馬上存。</p>
    <div class="sc-row"><button type="button" class="btn sm" data-sc="shk-all"${shown.length ? '' : ' disabled'}>列出的 ${shown.length} 種全部勾選</button><button type="button" class="btn sm" data-sc="shk-none"${shown.some(has) ? '' : ' disabled'}>列出的全部取消</button></div>
    <div class="sc-shk-list">${shown.map(x => {
      const on = has(x), others = deptList(x).filter(d => d !== name);
      return `<label class="sc-shk${on ? ' on' : ''}"><input type="checkbox" id="sc-shk-${esc(x.c)}" data-shk="${esc(x.c)}"${on ? ' checked' : ''}><b>${esc(x.c)}</b><span>${esc(x.n) || '（沒有名稱）'}${x.s && x.e ? `<i>${esc(SC.shiftText(x))}</i>` : ''}</span>${others.length ? `<small>也給：${esc(others.join('、'))}</small>` : ''}</label>`;
    }).join('') || '<p class="sc-empty">找不到符合的班別</p>'}</div>
  </div>`;
}
/** 把部門加進／移出這些班別的「適用部門」 */
function setShiftDept(codes, on){
  const name = B.shDept, set = new Set(codes), list = shiftsAll();
  let n = 0;
  for (const x of list) {
    if (!set.has(x.c)) continue;
    const ds = deptList(x), i = ds.indexOf(name);
    if (on && i < 0) { ds.push(name); n++; }
    if (!on && i >= 0) { ds.splice(i, 1); n++; }
    x.d = ds.join(', ');
  }
  if (n) saveCfg({shifts:list});
  return n;
}
function renderShifts(){
  const el = document.getElementById('sc-shift'), list = shiftsAll(), c = can(), depts = deptNames();
  const box = el.querySelector('.sc-shk-list'), keepTop = box ? box.scrollTop : 0;   // 勾完、填完重畫時清單不要跳回最上面
  const tbox = el.querySelector('.sc-sttw'), keepTop2 = tbox ? tbox.scrollTop : 0;
  const timed = list.filter(x => x.s && x.e).length;
  el.querySelector('.sc-sum').textContent = `班別設定（${list.length ? `${list.length} 種，已填時間 ${timed} 種` : '還沒設定'}）`;
  document.getElementById('sc-shift-body').innerHTML = `
    <p class="sc-sub">班別代碼要和 Apollo 的「班次代碼」一樣（匯入 Apollo 的上班日一定要有班次代碼）。在「班別時間」填好上班、下班、休息，主管排班時點那個班別就會照這個時間，不能自己打（要不同的時間請在這裡加一個班別）。「選部門、勾班別」指定每個部門能用哪些班別。改班別設定不會改到已經排好的日子。</p>
    ${c ? `<details class="sc-impd"${B.shImp || B.impOpen ? ' open' : ''}><summary>貼上 Apollo 班次清單（新增或整批更新）</summary><div class="sc-imp">
      <p class="sc-sub">把 Apollo「班表匯入範本」的「班次代碼」工作表（班次代碼、班次名稱）<b>整張連標題列一起複製</b>貼到這裡；也可以多加「上班、下班、休息、適用部門」欄，一次把時間填好。休息可以是小時、分鐘或 12:00-13:00。代碼一樣的會更新，貼上的沒有時間就保留原本的。</p>
      <textarea class="inp" id="sc-sh-paste" data-keep="1" rows="3" placeholder="班次代碼	班次名稱	上班	下班	休息&#10;A099	研發7點(休半小)	7:00	14:30	0.5"></textarea>
      <div class="sc-row"><button type="button" class="btn" data-sc="sh-parse">讀取貼上的內容</button><span class="sp"></span><button type="button" class="btn" data-sc="sh-add">新增一種班別</button></div>
      ${shPreview()}</div></details>` : ''}
    ${list.length ? shTimesHTML(list, depts, c) : `<p class="sc-empty">${c ? '還沒有班別：貼上 Apollo 的班次清單，或按「新增一種班別」。沒有設定班別時，部門要自己填上下班時間。' : '還沒有設定班別。'}</p>`}
    ${c && list.length ? shPickHTML(list, depts) : ''}`;
  const nb = el.querySelector('.sc-shk-list'); if (nb && keepTop) nb.scrollTop = keepTop;
  const nt = el.querySelector('.sc-sttw'); if (nt && keepTop2) nt.scrollTop = keepTop2;
}
/** 班別時間（上班、下班、休息）：主管點班別時帶入；欄位有 id，填完按 Tab 存檔重畫後游標還在下一格 */
function shTimesHTML(list, depts, c){
  const q = B.stQ.trim().toLowerCase(), timed = list.filter(x => x.s && x.e).length;
  if (B.stEmpty && !B.stEmptySet) B.stEmptySet = new Set(list.filter(x => !(x.s && x.e)).map(x => x.c));   // 勾「只看還沒填的」那一刻的清單：填好也先不要消失
  const rows = list.map((x, i) => [x, i]).filter(([x]) => shMatch(x, q) && (!B.stDept || deptList(x).includes(B.stDept)) && (!B.stEmpty || B.stEmptySet.has(x.c)));
  const L = {c:'代碼', n:'名稱', s:'上班', e:'下班', b:'休息（小時）', d:'適用部門'};
  const body = rows.map(([x, i]) => {
    const h = x.s && x.e ? fmtH(SC.hoursOf({k:'w', s:x.s, e:x.e, b:x.b})) + ' 小時' + (SC.spanMins({k:'w', s:x.s, e:x.e}) && x.e <= x.s ? '（隔天下班）' : '') : x.s || x.e ? '還差' + (x.s ? '下班' : '上班') : '—';
    if (!c) return `<tr><td><b>${esc(x.c)}</b></td><td>${esc(x.n)}</td><td>${SC.tShow(x.s) || '—'}</td><td>${SC.tShow(x.e) || '—'}</td><td>${x.s && x.e ? fmtH(x.b) : '—'}</td><td>${h}</td><td>${esc(x.d || '—')}</td><td></td></tr>`;
    const inp = (f, v, w, extra) => `<input class="inp${w ? ' ' + w : ''}" id="sc-sh-${f}-${esc(x.c)}" data-sh="${i}" data-f="${f}" value="${esc(v)}" aria-label="${esc(x.c)} ${L[f]}"${extra || ''}>`;
    return `<tr${x.s && x.e ? '' : ' class="need"'}><td>${inp('c', x.c, 'sh-c', ' maxlength="12"')}</td><td>${inp('n', x.n, 'sh-n', ' maxlength="20"')}</td>
      <td>${inp('s', SC.tShow(x.s), 'sh-t', ' inputmode="decimal" placeholder="例 7:00" autocomplete="off"')}</td><td>${inp('e', SC.tShow(x.e), 'sh-t', ' inputmode="decimal" placeholder="例 14:30" autocomplete="off"')}</td>
      <td>${inp('b', x.b || x.s || x.e ? fmtH(x.b) : '', 'sh-t', ' inputmode="decimal" placeholder="例 0.5" autocomplete="off"')}</td><td class="sh-h">${h}</td>
      <td>${inp('d', x.d, 'sh-d', ' list="sc-dl2" placeholder="（全部）"')}</td><td>${confirmBtn('sh-del|' + i, '刪除', '確定刪除？', 'sm')}</td></tr>`;
  }).join('');
  return `<section class="sc-sttimes" aria-labelledby="sc-st-h">
    <h3 class="sc-h3" id="sc-st-h">班別時間（上班、下班、休息）</h3>
    <p class="sc-sub" role="status">已填時間 <b>${timed}</b>／${list.length} 種。上下班可以打 7、7.5、7:30 或 0730，休息填小時（例如 0.5）；下班比上班早＝隔天下班。填完按 Tab 或點別的地方就會存，主管點這個班別時會自動帶入。</p>
    ${c ? `<div class="sc-row">
      <input class="inp" id="sc-stq" type="search" placeholder="找代碼或名稱，例如：生產、京、A0" aria-label="找班別" value="${esc(B.stQ)}">
      <select class="inp" id="sc-std" aria-label="只看某個部門的班別"><option value="">全部部門</option>${depts.map(d => `<option${d === B.stDept ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select>
      <label class="sc-on"><input type="checkbox" id="sc-stempty"${B.stEmpty ? ' checked' : ''}>只看還沒填時間的</label>
    </div>` : ''}
    <div class="sc-tw sc-sttw"><table class="sc-t sc-staff sc-shifts"><thead><tr><th scope="col">代碼</th><th scope="col">名稱</th><th scope="col">上班</th><th scope="col">下班</th><th scope="col">休息（小時）</th><th scope="col">工時</th><th scope="col">適用部門</th><th scope="col"><span class="sr-only">刪除</span></th></tr></thead>
    <tbody>${body || '<tr><td colspan="8">找不到符合的班別</td></tr>'}</tbody></table></div>
    <datalist id="sc-dl2">${depts.map(d => `<option value="${esc(d)}">`).join('')}</datalist>
  </section>`;
}
function editShift(t){
  const i = +t.dataset.sh, f = t.dataset.f, list = shiftsAll(), x = list[i];
  if (!x) return;
  let v = String(t.value).trim();
  if (f === 's' || f === 'e') { const pt = v ? SC.parseTime(v) : ''; if (pt === null) { toast('時間看不懂：請打 7、7.5、7:30 或 0730'); t.value = SC.tShow(x[f]); return; } v = pt; }
  else if (f === 'b') { const n = Number(v || 0); if (!isFinite(n) || n < 0 || n > 12) { toast('休息請填 0 到 12 之間的小時數'); t.value = fmtH(x.b); return; } v = Math.round(n * 100) / 100; }
  else if (f === 'c') { v = SC.cleanCode(v); if (!v || list.some((y, j) => j !== i && y.c === v)) { toast(v ? `代碼「${v}」已經有了` : '代碼不能空白'); t.value = x.c; return; } }
  x[f] = v;
  saveCfg({shifts:list});
}

/* ---------- 員工名單 ---------- */
function renderStaff(){
  const el = document.getElementById('sc-staff'), all = staffAll(), on = all.filter(s => s.on !== false).length, c = can();
  const need = all.filter(s => needSched(s) && !skipSet().has(s.dept)).length;
  el.querySelector('.sc-sum').textContent = `員工名單（在職 ${on} 人，要排班 ${need} 人${all.length > on ? `，離職 ${all.length - on} 人` : ''}）`;
  const q = B.q.toLowerCase(), list = all.filter(s => !q || [s.no, s.name, s.dept, s.title, s.kind].concat(c ? [s.phone, s.tel] : []).some(x => String(x || '').toLowerCase().includes(q))).sort(byNo);   // 電話只有班表管理權限的人看得到、搜得到
  const depts = [...new Set(all.map(s => s.dept).filter(Boolean))];
  const ap = cfg().staffAp, busy = B.apSt && B.apSt.st === 'busy';
  const imp = c ? `<div class="sc-imp">
      <div class="sc-row"><button type="button" class="btn primary" data-sc="ap-staff"${busy ? ' disabled' : ''}>${busy ? '讀取中…' : '從 Apollo 讀員工名單'}</button>${ap && ap.at ? `<span class="sc-sub">上次從 Apollo 更新：${when(ap.at)} ${esc(ap.by || '')}</span>` : ''}<span class="sp"></span><button type="button" class="btn" data-sc="add-staff">手動新增一位</button></div>
      ${hint('sc-staff-ap', '只讀 Apollo；讀完先列出差異，按「匯入」才會改看板。', '小幫手到這台電腦已經登入的 Apollo 讀員工清單，不會改 Apollo。讀完先列出要新增、更新、標成離職的人，新增的人可以取消勾選；不想加進看板的人（例如不用排班的執行長、Apollo 的測試帳號）按「以後都不匯入」，會記在「不匯入名單」，以後讀名單都不會再列。按「匯入」才會改看板。用員工編號對應：已經有的人更新姓名、部門；新進的人加入；Apollo 在職名單裡沒有的人（離職、留職停薪）一個一個列出來，勾了的人才會標成離職。小幫手 1.9.0 起也會讀身分（Apollo 的身份類別：含「部分工時」→兼職、「工讀」→工讀、其他全職→正職）、到職日、職稱，1.14.0 起也讀手機、市話；Apollo 沒讀到的欄位不會蓋掉看板原本填的。只存員工編號、姓名、部門、職稱、身分、到職日、手機、市話，身分證、生日、地址、緊急聯絡人等不會存；電話只有「班表管理」權限的人看得到。要用裝了 104 小幫手（1.8.0 以上，1.9.0 才有身分、到職日、職稱，1.14.0 才有電話）的 Chrome。')}
      ${apStaffHTML()}
      <details class="sc-stpd"${B.stPaste || (B.imp && B.imp.src !== 'apollo') ? ' open' : ''}><summary>小幫手不能用時：從 Apollo 匯出 Excel 貼上</summary>
        <p class="sc-sub">從 Apollo 匯出員工清單（Excel），<b>整張表連標題列一起複製</b>貼到下面（或選 CSV 檔）。會找「員工編號、姓名、部門、職稱、員工類別、到職日、離職日」這幾欄，其他欄位（身分證、生日等）不會存。</p>
        <textarea class="inp" id="sc-paste" data-keep="1" rows="4" placeholder="員工編號	姓名	部門	職稱	員工類別&#10;A0101	王小明	研發部	研發	正職"></textarea>
        <div class="sc-row"><button type="button" class="btn" data-sc="parse">讀取貼上的內容</button><label class="btn"><input type="file" id="sc-file" accept=".csv,.txt,text/csv,text/plain" hidden>選 CSV 檔</label></div>
      </details>
      ${skipListHTML()}
      ${impPreview()}
    </div>` : '';
  const rows = list.map(s => `<tr${s.on === false ? ' class="off"' : ''}>
      <td>${c ? `<input class="inp" data-sid="${esc(s.id)}" data-f="no" value="${esc(s.no || '')}" maxlength="20" aria-label="${esc(s.name)} 員工編號">` : esc(s.no || '')}</td>
      <td>${c ? `<input class="inp" data-sid="${esc(s.id)}" data-f="name" value="${esc(s.name)}" maxlength="40" aria-label="${esc(s.name)} 姓名">` : esc(s.name)}</td>
      <td>${c ? `<input class="inp" data-sid="${esc(s.id)}" data-f="dept" value="${esc(s.dept || '')}" maxlength="40" list="sc-dl" aria-label="${esc(s.name)} 部門">` : esc(s.dept || '')}</td>
      <td>${c ? `<input class="inp" data-sid="${esc(s.id)}" data-f="title" value="${esc(s.title || '')}" maxlength="40" aria-label="${esc(s.name)} 職稱">` : esc(s.title || '')}</td>
      <td>${c ? `<input class="inp" data-sid="${esc(s.id)}" data-f="kind" value="${esc(s.kind || '')}" maxlength="20" list="sc-kl" aria-label="${esc(s.name)} 身分">` : esc(s.kind || '')}</td>
      <td>${c ? `<input class="inp sc-start" type="date" data-sid="${esc(s.id)}" data-f="start" value="${esc(s.start || '')}" aria-label="${esc(s.name)} 到職日">` : esc(s.start || '')}</td>
      ${c ? `<td class="sc-tel"><input class="inp" type="tel" data-sid="${esc(s.id)}" data-f="phone" value="${esc(s.phone || '')}" maxlength="20" aria-label="${esc(s.name)} 手機"><input class="inp" type="tel" data-sid="${esc(s.id)}" data-f="tel" value="${esc(s.tel || '')}" maxlength="20" placeholder="市話" aria-label="${esc(s.name)} 市話"></td>` : ''}
      <td>${c ? `<label class="sc-on"><input type="checkbox" data-sid="${esc(s.id)}" data-f="on" aria-label="${esc(s.name)} 在職"${s.on !== false ? ' checked' : ''}>在職</label>` : s.on !== false ? '在職' : '離職'}</td>
      <td>${skipSet().has(s.dept) ? '<span class="sc-sub">部門不需要</span>' : c ? `<label class="sc-on"><input type="checkbox" data-sid="${esc(s.id)}" data-f="sched" aria-label="${esc(s.name)} 要排班"${s.nosched ? '' : ' checked'}>要排班</label>` : s.nosched ? '不需要' : '要'}</td>
      <td>${c ? confirmBtn('del|' + s.id, '刪除', '確定刪除？', 'sm') : ''}</td></tr>`).join('');
  document.getElementById('sc-staff-body').innerHTML = `${imp}
    ${all.length ? `<div class="sc-row"><input class="inp" id="sc-q" type="search" placeholder="${c ? '搜尋編號、姓名、部門、電話' : '搜尋編號、姓名、部門'}" aria-label="搜尋員工" value="${esc(B.q)}"></div>
    <div class="sc-tw"><table class="sc-t sc-staff"><thead><tr><th scope="col">員工編號</th><th scope="col">姓名</th><th scope="col">部門</th><th scope="col">職稱</th><th scope="col">身分</th><th scope="col">到職日</th>${c ? '<th scope="col">手機／市話</th>' : ''}<th scope="col">在職</th><th scope="col">班表</th><th scope="col"><span class="sr-only">刪除</span></th></tr></thead><tbody>${rows || '<tr><td colspan="9">找不到符合的員工</td></tr>'}</tbody></table></div>
    <datalist id="sc-dl">${depts.map(d => `<option value="${esc(d)}">`).join('')}</datalist><datalist id="sc-kl"><option value="正職"><option value="兼職"><option value="工讀"></datalist>
    <p class="foot-note">取消「要排班」的人不會出現在部門班表、不會匯出（例如不用排班的主管、辦公室同仁）；重新匯入名單不會改掉這個設定。身分寫「正職」（或空白）的人會和「正職應排」時數比對；兼職、工讀不比對。離職的人班表連結看不到，已經排的班表會留著。搜尋框打部門名稱可以只看那個部門。</p>` : ''}`;
}

const COLS = [   // Apollo 匯出的標題 → 欄位（依序找，先找到的優先）
  ['no',    [/^(員工)?(編號|代號|工號|代碼)$/, /^員編$/, /^員工(編號|代號|代碼)/, /^工號/]],
  ['name',  [/^(員工)?姓名$/, /^中文姓名$/, /^(?!.*(英文|聯絡|緊急)).*姓名/]],
  ['dept',  [/^部門名稱$/, /^部門$/, /^(所屬|任職)?部門(?!.*(代號|代碼|編號))/, /^單位名稱$/, /^單位$/]],
  ['title', [/^職稱(名稱)?$/, /職稱(?!.*(代號|代碼))/, /^職務$|^職位$/]],
  ['kind',  [/員工類別|員工身[分份]別?$|[雇僱聘]用類別|聘僱類別|員工型態|任用類別|身[分份]類別/]],
  ['start', [/^到職日(期)?$/, /到職(日|日期)/]],
  ['end',   [/離職日/]],
  ['phone', [/^(手機|行動電話)(號碼)?$/, /^(?!.*(緊急|聯絡人|家屬|親屬|公司|公務|分機)).*(手機|行動電話)/]],   // 緊急聯絡人、公務手機不算
  ['tel',   [/^(市話|住家電話|家用電話|聯絡電話|電話)(號碼)?$/, /^(?!.*(緊急|聯絡人|家屬|親屬|公司|公務|分機|手機|行動|傳真)).*(市話|電話)/]]
];
/** 電話：只留數字和 + - ( ) # 空白，最多 20 字；Excel 吃掉開頭 0 的手機（912345678）補回 0；數字不到 6 碼當作沒填 */
function telOf(v){
  let t = String(v == null ? '' : v).replace(/[^\d+#\-() ]/g, '').replace(/\s+/g, ' ').trim();
  if (/^9\d{8}$/.test(t)) t = '0' + t;
  t = t.slice(0, 20);
  return t.replace(/\D/g, '').length >= 6 ? t : '';
}
function parseCSV(text){
  const rows = [[]]; let cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { rows[rows.length - 1].push(cur); cur = ''; }
    else if (ch === '\n') { rows[rows.length - 1].push(cur); cur = ''; rows.push([]); }
    else if (ch !== '\r') cur += ch;
  }
  rows[rows.length - 1].push(cur);
  return rows;
}
/** 2024/1/5、2024-01-05 → '2024-01-05'（看不懂回 ''） */
const ymdOf = v => { const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(String(v || '').trim()); return m ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : ''; };
function parseStaff(text){
  text = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const rows = lines.some(l => l.includes('\t')) ? lines.map(l => l.split('\t')) : parseCSV(text);
  const norm = s => String(s || '').replace(/[\s　]+/g, '').replace(/（/g, '(').replace(/）/g, ')');
  const hi = rows.slice(0, 15).findIndex(r => r.some(c => /姓名/.test(norm(c))));
  if (hi < 0) return {err:'找不到標題列：要有「姓名」那一欄（請連標題列一起複製）'};
  const head = rows[hi].map(norm), map = {}, used = new Set();
  for (const [f, pats] of COLS) for (const p of pats) { const i = head.findIndex((h, j) => !used.has(j) && p.test(h)); if (i >= 0) { map[f] = i; used.add(i); break; } }
  if (map.name == null) return {err:'找不到「姓名」欄'};
  const today = todayStr(), out = [];
  for (const r of rows.slice(hi + 1)) {
    const g = f => map[f] == null ? '' : String(r[map[f]] == null ? '' : r[map[f]]).replace(/[\s　]+/g, ' ').trim();
    const name = g('name');
    if (!name) continue;
    const end = ymdOf(g('end'));
    out.push({no:g('no').slice(0, 20), name:name.slice(0, 40), dept:g('dept').slice(0, 40), title:g('title').slice(0, 40), kind:g('kind').slice(0, 20), start:ymdOf(g('start')), phone:telOf(g('phone')), tel:telOf(g('tel')), on: !(end && end <= today)});
  }
  if (!out.length) return {err:'標題列下面沒有資料'};
  return {rows:out, cols:Object.keys(map).filter(f => f !== 'end' || map.end != null), head:Object.fromEntries(Object.entries(map).map(([f, i]) => [f, rows[hi][i]]))};
}
function matchStaff(r, all, rows){
  const hit = (r.no && all.find(s => s.no && s.no === r.no)) || all.find(s => !(r.no && s.no) && s.name === r.name && (s.dept || '') === (r.dept || ''));
  if (hit) return hit;
  if (r.no && rows) {   // 看板這個人還沒有員工編號、部門也換了：姓名兩邊都只有一個人才當成同一個人
    const c = all.filter(s => !s.no && s.name === r.name);
    if (c.length === 1 && rows.filter(x => x.name === r.name).length === 1) return c[0];
  }
  return null;
}
const impKey = r => r.no || `n:${r.name}|${r.dept || ''}`;
/* ---------- 不匯入名單（2026-12-04）：從 Apollo 讀、貼上 Excel 時不列進「新增」的人（例如不用排班的執行長、Apollo 的測試帳號）----------
 * _cfg.staffSkip = [{ no, name, at, by }]：兩邊都有員工編號用編號對，否則用姓名對。假單、打卡對照的「看板找不到的人」也不列這些人。 */
const staffSkip = () => (Array.isArray(cfg().staffSkip) ? cfg().staffSkip : []).filter(x => x && (x.no || x.name));
const skipHit = (list, no, name) => { const n = String(no || '').trim(), nm = String(name || '').trim(); return list.find(x => x.no && n ? x.no === n : !!nm && x.name === nm) || null; };
function skipAdd(no, name){
  const l = staffSkip(); if (!name && !no) return;
  if (!skipHit(l, no, name)) saveCfg({staffSkip:l.concat([{no:String(no || '').slice(0, 20), name:String(name || '').slice(0, 40), at:Date.now(), by:me()}])});
  toast(`${name || no} 以後不會再列進「新增」（員工名單的「不匯入名單」可以移出）`);
}
function skipDel(no, name){
  saveCfg({staffSkip:staffSkip().filter(x => !skipHit([x], no, name))});
  toast(`${name || no} 移出不匯入名單了，下次讀名單會列進「新增」`);
}
function skipListHTML(){
  const l = staffSkip().slice().sort((a, b) => byNo(a, b));
  if (!l.length) return '';
  return `<details class="sc-stpd sc-skipl"><summary>不匯入名單（${l.length} 位）</summary>
    <p class="sc-sub">從 Apollo 讀員工名單、貼上 Excel 時，這些人不會列進「新增」；假單、打卡對照也不會把他們列成「看板找不到的人」。已經在看板上的人不受影響。</p>
    <ul class="sc-chg">${l.map(x => `<li>${esc(x.name || '')}${x.no ? `<span class="sc-sub">・${esc(x.no)}</span>` : ''}<span class="sc-sub">　${when(x.at)} ${esc(x.by || '')}</span> <button type="button" class="btn sm" data-sc="stskip-del" data-no="${esc(x.no || '')}" data-nm="${esc(x.name || '')}">移出名單</button></li>`).join('')}</ul></details>`;
}
const ST_F = [['no', '員工編號'], ['name', '姓名'], ['dept', '部門'], ['title', '職稱'], ['kind', '身分'], ['start', '到職日'], ['phone', '手機'], ['tel', '市話']];
/** 一個人哪裡改了：['部門 研發部 → 營業部', '離職', …] */
function staffDiff(s, n){
  const v = (o, f) => String(o[f] || ''), out = [];
  if ((s.on !== false) !== (n.on !== false)) out.push(n.on === false ? '離職' : '復職');
  for (const [f, lb] of ST_F) if (v(s, f) !== v(n, f)) out.push(v(s, f) ? `${lb} ${v(s, f)} → ${v(n, f) || '（空白）'}` : `補上${lb} ${v(n, f)}`);
  return out;
}
function impPlan(){
  const al = deptAlias(), all = staffAll(), sl = staffSkip(), rows = B.imp.rows.map(r => r.dept && al[r.dept] ? Object.assign({}, r, {dept:al[r.dept]}) : r), plan = {add:[], upd:[], chg:[], same:0, off:[], gone:0, skip:[]};
  for (const r of rows) {
    const s = matchStaff(r, all, rows);
    if (!s) { if (r.on === false) plan.gone++; else if (skipHit(sl, r.no, r.name)) plan.skip.push(r); else plan.add.push(r); continue; }   // 已經離職、看板也沒有的人不加；不匯入名單的人不加
    const next = Object.assign({}, s, {no:r.no || s.no || '', name:r.name, dept:r.dept || s.dept || '', title:r.title || s.title || '', kind:r.kind || s.kind || '', start:r.start || s.start || '', phone:r.phone || s.phone || '', tel:r.tel || s.tel || '', on:r.on});   // 讀不到（空白）的欄位不蓋掉看板原本的
    const d = staffDiff(s, next);
    if (d.length) { plan.upd.push(next); plan.chg.push({no:next.no, name:next.name, d}); } else plan.same++;
  }
  const nos = new Set(B.imp.rows.map(r => r.no).filter(Boolean));
  if (nos.size && !B.imp.truncated) plan.off = all.filter(s => s.on !== false && s.no && !nos.has(s.no));   // 只讀到一部分時不提「標成離職」
  plan.add.sort(byNo); plan.chg.sort(byNo); plan.off.sort(byNo); plan.skip.sort(byNo);   // 預覽依員工編號排
  return plan;
}
function impPreview(){
  if (!B.imp) return '';
  if (B.imp.err) return `<p class="sc-warn" role="alert">${esc(B.imp.err)}</p>`;
  const p = impPlan(), ap = B.imp.src === 'apollo', L = {no:'員工編號', name:'姓名', dept:'部門', title:'職稱', kind:'身分', start:'到職日', end:'離職日', phone:'手機', tel:'市話'};
  const gone = (p.gone ? `；已經離職、看板也沒有的 ${p.gone} 位不加入` : '') + (p.skip.length ? `；略過 ${p.skip.length} 位（不匯入名單）` : '');
  const head = ap
    ? `從 Apollo 讀到${B.imp.activeOnly ? '在職' : ''} <b>${B.imp.rows.length}</b> 位${B.imp.nOff ? `（在職 ${B.imp.rows.length - B.imp.nOff}、已離職 ${B.imp.nOff}）` : ''}：新增 <b>${p.add.length}</b>、更新 <b>${p.upd.length}</b>、沒變 ${p.same}${gone}。${B.imp.truncated ? '<br><b>Apollo 的人太多，小幫手只讀到一部分</b>：這次不會把其他人標成離職。' : ''}${apFieldsNote(B.imp)}`
    : `讀到 <b>${B.imp.rows.length}</b> 位：新增 <b>${p.add.length}</b>、更新 <b>${p.upd.length}</b>、沒變 ${p.same}${gone}。對到的欄位：${Object.entries(B.imp.head).map(([f, h]) => `${L[f]}←「${esc(h)}」`).join('、')}${B.imp.head.no ? '' : '<br><b>沒有員工編號欄</b>：之後匯出給 Apollo 需要員工編號，建議從 Apollo 匯出含員工編號的清單。'}`;
  const sk = B.impSkip;
  const adds = p.add.length ? `<fieldset class="sc-adds"><legend>新增 ${p.add.length} 位（取消勾選的人不會加入）</legend><div class="sc-addl">${p.add.map(r => { const k = impKey(r); return `<span class="sc-addi"><label class="sc-on"><input type="checkbox" data-addk="${esc(k)}"${sk.has(k) ? '' : ' checked'}>${esc(r.name)}${r.dept ? `<span class="sc-sub">${esc(r.dept)}</span>` : ''}</label><button type="button" class="btn sm" data-sc="stskip-add" data-no="${esc(r.no || '')}" data-nm="${esc(r.name)}" aria-label="${esc(r.name)} 以後都不匯入">以後都不匯入</button></span>`; }).join('')}</div>${ap && B.imp.noKind ? `<p class="sc-sub">Apollo 沒有給${B.imp.fields ? '' : '職稱、'}身分：匯入後到下面表格補上；兼職、工讀要改「身分」，不然會當正職比對應排時數。</p>` : ''}</fieldset>` : '';
  const skl = p.skip.length ? `<details class="sc-chgd"><summary>略過 ${p.skip.length} 位（不匯入名單）</summary><ul class="sc-chg">${p.skip.map(r => `<li>${esc(r.name)}<span class="sc-sub"> ${esc([r.dept, r.no].filter(Boolean).join('・'))}</span> <button type="button" class="btn sm" data-sc="stskip-del" data-no="${esc(r.no || '')}" data-nm="${esc(r.name)}">移出名單</button></li>`).join('')}</ul></details>` : '';
  const chg = p.chg.length ? `<details class="sc-chgd"${p.chg.length <= 8 ? ' open' : ''}><summary>更新 ${p.chg.length} 位：改了什麼</summary><ul class="sc-chg">${p.chg.slice(0, 300).map(x => `<li><b>${esc(x.name)}</b>：${esc(x.d.join('、'))}</li>`).join('')}</ul></details>` : '';
  const offLb = ap ? (B.imp.activeOnly ? `Apollo 在職名單裡沒有的 ${p.off.length} 位` : `Apollo 裡找不到員工編號的 ${p.off.length} 位`) : `名單裡沒有的 ${p.off.length} 位在職員工`;
  const offNote = !ap ? '' : B.imp.activeOnly ? '多半是已經離職。留職停薪的人、看板員工編號跟 Apollo 不一樣的人也會列在這裡，這些不要勾（編號不一樣的話，改下面表格的員工編號）。' : '多半是今年以前就離職，或看板的員工編號跟 Apollo 不一樣；編號不一樣的話，改下面表格的員工編號就好，不要勾。';
  const offs = p.off.length ? `<fieldset class="sc-adds sc-offs"><legend>${offLb}：勾了的人才會標成離職</legend><div class="sc-addl">${p.off.map(x => `<label class="sc-on"><input type="checkbox" data-offk="${esc(x.id)}"${B.impOff.has(x.id) ? ' checked' : ''}>${esc(x.name)}<span class="sc-sub">${esc([x.dept, x.no].filter(Boolean).join('・'))}</span></label>`).join('')}</div>${offNote ? `<p class="sc-sub">${offNote}</p>` : ''}</fieldset>` : '';
  return `<div class="sc-prev" role="status">
    <p>${head}</p>
    ${adds}${skl}${chg}
    ${offs}
    <div class="sc-row"><button type="button" class="btn primary" data-sc="import"${p.add.length + p.upd.length || p.off.length ? '' : ' disabled'}>匯入</button><button type="button" class="btn" data-sc="imp-cancel">取消</button></div></div>`;
}
/* ---------- 員工名單從 Apollo 讀（小幫手 1.8.0 起）----------
 * 看板 → 小幫手 { cdApollo:1, id, t:'staff', titles, phones } → r＝{ ok, stage:'staff', rows:[{ no, name, dept, title, kind, start, end（離職日，在職＝''）, phone, tel, on }], total, truncated, activeOnly, fields, message }；
 * 失敗 { ok:false, need, message, steps }。只讀 Apollo；讀到的轉成和「貼上」一樣的格式，用同一個預覽、同一個匯入。
 * 1.9.0 起多了 kind（Apollo Hire 的身份類別文字，看板自己對照成 正職／兼職／工讀）、start（到職日）、title（職稱）；
 *   fields＝這次有讀到的欄位，只用這些欄位；讀不到的人是空字串，不蓋掉看板原本的值。
 * 1.14.0 起多了 phone（手機）、tel（市話）（People+ 通訊資料；2026-12-18 使用者：「要，加電話」）。 */
const STAFF_VER = '1.8.0', AP19 = '1.9.0', AP114 = '1.14.0';
/** Apollo 的身份類別 → 看板的身分（對不到回 ''＝保留看板原本的） */
function kindOf(t){
  const v = String(t || '');
  if (!v) return '';
  if (/部分工時|兼職|兼任|時薪/.test(v)) return '兼職';
  if (/工讀|實習|建教/.test(v)) return '工讀';
  if (/全職|正職|專任|約聘|定期/.test(v)) return '正職';
  return '';
}
/** 預覽裡說明 Apollo 這次給了哪些欄位 */
function apFieldsNote(imp){
  if (!imp || imp.src !== 'apollo' || !imp.fields) return '';
  const F = ['kind', 'start', 'title', 'phone'], L = {kind:'身分', start:'到職日', title:'職稱', phone:'電話'}, got = F.filter(f => imp.fields.includes(f));
  const miss = F.filter(f => !imp.fields.includes(f));
  return `<br><span class="sc-sub">Apollo 這次有給：${got.length ? got.map(f => L[f]).join('、') : '（沒有身分、到職日、職稱、電話）'}${miss.length ? `；沒讀到 ${miss.map(f => L[f]).join('、')}，看板原本填的不會改` : ''}。${imp.oldExt ? `<b>電話要小幫手 ${AP114} 以上才讀得到</b>（現在是 ${esc(imp.oldExt)}），到 chrome://extensions 更新小幫手。` : ''}${imp.staleExt ? '<b>小幫手的檔案是新的，但 Chrome 還在跑舊程式，所以沒有電話</b>：到 chrome://extensions，在「104 小幫手」按「重新載入」（圓形箭頭），重新整理看板再讀一次。' : ''}${got.includes('kind') ? `身分照 Apollo 的身份類別對照（含「部分工時」→兼職、「工讀」→工讀、全職→正職）${imp.kindMiss && imp.kindMiss.length ? `；對不到的「${imp.kindMiss.map(esc).join('」「')}」保留看板原本的` : ''}。` : ''}${imp.msg ? '<br>小幫手：' + esc(imp.msg) : ''}</span>`;
}
const verN = v => String(v || '0').split('.').map(Number).reduce((a, n, i) => a + (n || 0) * [1e6, 1e3, 1][i], 0);
function staffFromApollo(r){
  const today = todayStr(), cl = (v, n) => String(v == null ? '' : v).replace(/[\s　]+/g, ' ').trim().slice(0, n);
  const dt = v => { const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(String(v || '')); return m ? `${m[1]}-${pad(m[2])}-${pad(m[3])}` : ''; };
  const by = new Map(), rest = [], fields = Array.isArray(r.fields) ? r.fields.map(String) : null, has = f => !fields || fields.includes(f), kindMiss = new Set();
  for (const x of (Array.isArray(r.rows) ? r.rows : []).slice(0, 3000)) {
    if (!x || typeof x !== 'object' || !cl(x.name, 40)) continue;
    const end = dt(x.end), k0 = has('kind') ? cl(x.kind, 30) : '', kind = fields ? kindOf(k0) : cl(x.kind, 20);   // 1.9.0：Apollo 文字對照成看板的身分
    if (fields && k0 && !kind) kindMiss.add(k0);
    const o = {no:cl(x.no, 20), name:cl(x.name, 40), dept:cl(x.dept, 40), title:has('title') ? cl(x.title, 40) : '', kind, start:has('start') ? dt(x.start) : '', phone:fields && has('phone') ? telOf(x.phone) : '', tel:fields && has('tel') ? telOf(x.tel) : '', on: end ? end > today : x.on !== false};
    if (!o.no) { rest.push(o); continue; }
    const old = by.get(o.no);
    if (!old || (o.on && !old.on)) by.set(o.no, o);   // 同一個員工編號兩筆（離職又回來）：用在職的那筆
  }
  const rows = [...by.values(), ...rest];
  if (!rows.length) return {err:'Apollo 沒有回任何員工（可能是帳號看不到員工資料），看板沒有改。'};
  return {rows, src:'apollo', at:Date.now(), nOff:rows.filter(x => !x.on).length, truncated:!!r.truncated, activeOnly:!!r.activeOnly, noKind:rows.every(x => !x.kind), fields, kindMiss:[...kindMiss].slice(0, 8), msg:fields ? cl(r.message, 200) : ''};
}
function apStaffHTML(){
  const a = B.apSt; if (!a) return '';
  if (a.st === 'busy') return `<p class="sc-sub" role="status">${esc(a.prog || '讀取中…')}</p>`;
  const x = '<button type="button" class="btn icon" data-sc="ap-staff-x" aria-label="關閉">✕</button>';
  if (a.st === 'same') return `<div class="sc-ap ok" role="status"><p><b>${esc(a.message)}</b></p>${x}</div>`;
  return `<div class="sc-ap need" role="alert"><p><b>${esc(a.message)}</b></p>${a.steps && a.steps.length ? `<ol>${a.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : ''}${x}</div>`;
}
const staffRefresh = () => { const el = document.getElementById('sc-staff'); if (el) keep(el, renderStaff); };
async function apolloStaff(){
  if (!can() || (B.apSt && B.apSt.st === 'busy')) return;
  const id = rid('st');
  B.imp = null; B.impSkip = new Set(); B.impOff = new Set();
  B.apSt = {st:'busy', id, prog:'找小幫手…'}; staffRefresh();
  const mine = () => B.apSt && B.apSt.id === id;
  const fail = (message, steps) => { if (mine()) { B.apSt = {st:'err', message, steps:steps || []}; staffRefresh(); } };
  const pong = await extCall({t:'ping'}, 2500);
  if (!mine()) return;
  if (pong === undefined) return fail('這個瀏覽器沒有 104 小幫手（或小幫手沒有開）。', ['用裝了 104 小幫手的 Chrome 打開看板再按一次。', '剛裝好或剛更新小幫手的話，先重新整理這個看板頁面。', '小幫手不能用的話，打開下面「從 Apollo 匯出 Excel 貼上」。']);
  if (!pong || !pong.ok) return fail((pong && pong.message) || '小幫手沒有接受這個要求', ['重新整理看板頁面再按一次。']);
  if (verN(pong.version) < verN(STAFF_VER)) return fail(`小幫手是 ${pong.version || '舊版'}，要 ${STAFF_VER} 以上才能從 Apollo 讀員工名單。`, ['到 chrome://extensions 把小幫手換成新版（解壓縮覆蓋資料夾）再按「重新載入」，然後重新整理看板。', '還沒換之前，可以用下面「從 Apollo 匯出 Excel 貼上」。']);
  const full = verN(pong.version) >= verN(AP19), mins = full ? 6 : 3;   // 1.9.0 一個一個讀職稱，人多時比較久
  const ph = verN(pong.version) >= verN(AP114);
  B.apSt.prog = full ? `小幫手在 Apollo 讀員工名單、身分、到職日、職稱${ph ? '、電話' : ''}（人多時要幾分鐘）…` : '小幫手在 Apollo 讀員工名單…'; staffRefresh();
  const wait = ph ? mins + 3 : mins, r = await extCall({id, t:'staff', titles:true, phones:true}, wait * 60000);   // 1.14.0 每人多查一次電話
  if (!mine()) return;
  if (r === undefined) return fail(`小幫手 ${wait} 分鐘沒有回應。`, ['看一下小幫手打開的 Apollo 分頁停在哪裡，再按一次。']);
  if (!r || !r.ok) return fail((r && r.message) || '小幫手的回應看不懂', r && Array.isArray(r.steps) ? r.steps : ['重新整理這個頁面再按一次。']);
  const imp = staffFromApollo(r);
  if (imp.err) return fail(imp.err, []);
  if (imp.fields && !ph) imp.oldExt = String(pong.version || '舊版');
  if (imp.fields && ph && r.rows[0] && !('phone' in r.rows[0])) imp.staleExt = true;   // 版本號是新的、背景還在跑舊程式（換了檔案、重開 Chrome，但沒按「重新載入」；2026-12-22 實際遇到）
  B.imp = imp; B.apSt = null;
  const p = impPlan();
  if (!imp.truncated && !p.add.length && !p.upd.length && !p.off.length) {   // 已經一樣：記下這次核對的時間（只讀到一部分時不算）
    B.imp = null;
    B.apSt = {st:'same', message:`員工名單跟 Apollo 一樣（${imp.rows.length - imp.nOff} 位在職${p.skip.length ? `，其中 ${p.skip.length} 位在不匯入名單` : ''}），不用更新。`};
    saveCfg({staffAp:{at:Date.now(), by:me(), n:imp.rows.length}});
  }
  staffRefresh();
  const h = document.querySelector('#sc-staff .sc-prev, #sc-staff .sc-ap'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({preventScroll:true}); h.scrollIntoView({block:'nearest'}); }
}
function runImport(){
  const p = impPlan(), all = staffAll(), t = Date.now(), by = me();
  let order = all.reduce((n, s) => Math.max(n, Number(s.order) || 0), 0);
  const adds = p.add.filter(r => !B.impSkip.has(impKey(r)));
  const recs = p.upd.map(s => Object.assign(s, {updatedAt:t, updatedBy:by}))
    .concat(adds.map(r => Object.assign({id:rid('s-'), order:++order, updatedAt:t, updatedBy:by}, r)));
  const offs = p.off.filter(s => B.impOff.has(s.id));
  offs.forEach(s => recs.push(Object.assign({}, s, {on:false, updatedAt:t, updatedBy:by})));
  if (recs.length) ST.saveMany('staff', recs);
  if (B.imp.src === 'apollo') saveCfg({staffAp:{at:t, by, n:B.imp.rows.length}});
  else { const ta = document.getElementById('sc-paste'); if (ta) ta.value = ''; }
  B.imp = null; B.impSkip = new Set(); B.impOff = new Set();
  toast(`員工名單：新增 ${adds.length} 位、更新 ${p.upd.length} 位${offs.length ? `、${offs.length} 位標成離職` : ''}`);
  render();
}
function renderSet(){
  const c = can();
  document.getElementById('sc-set-body').innerHTML = `
    <div class="sc-row"><label class="sc-f">四週變形起算日<input class="inp" type="date" id="sc-anchor" value="${esc(anchor())}"${c ? '' : ' disabled'}></label></div>
    <p class="sc-sub">每 4 週（28 天）一個週期從這天開始算：週期內正常工時不超過 160 小時、例假＋休息日至少 8 天，前後兩週各至少 2 天例假。請設成公司實際採用的變形工時起算日（預設 ${SC.DEFAULT_ANCHOR}）。</p>
    <h3 class="sc-h3">不需要班表的部門</h3>
    <p class="sc-sub">勾了的部門不會出現在「各部門班表」、不會匯出，門市用共用連結也進不去（之後要用再到「各部門班表」重新設定密碼）。部門裡只有幾個人不用排班的話，改在「員工名單」取消那幾個人的「要排班」。</p>
    <div class="sc-row sc-skip">${allDeptNames().map(n => `<label class="sc-on"><input type="checkbox" data-skip="${esc(n)}"${skipSet().has(n) ? ' checked' : ''}${c ? '' : ' disabled'}>${esc(n)}</label>`).join('') || '<span class="sc-sub">還沒有部門</span>'}</div>
    <h3 class="sc-h3">門市規則</h3>
    <p class="sc-sub">勾了的部門算門市：用門市自己的應排時數，班表標出管制休假和雙倍薪，並檢查：正職連續上班不超過 ${SC.SHOP.ftMax} 天（連 ${SC.SHOP.ftTell} 天以上提醒跟區店長報告）；兼職、工讀連續不超過 ${SC.SHOP.ptMax} 天、一天不超過 ${SC.SHOP.ptDay} 小時、不排國定假日、不排公差；管制休假期間請假會提醒。</p>
    <div class="sc-row sc-skip">${[...new Set(deptNames().concat([...shopSet()]))].map(n => `<label class="sc-on"><input type="checkbox" data-shop="${esc(n)}"${shopSet().has(n) ? ' checked' : ''}${c ? '' : ' disabled'}>${esc(n)}</label>`).join('') || '<span class="sc-sub">還沒有部門</span>'}</div>
    <label class="sc-f sc-notef" for="sc-shopnote">給門市主管的排班提醒（一行一項，會顯示在門市填班表的頁面）</label>
    <textarea class="inp sc-note" id="sc-shopnote" rows="6" maxlength="1000"${c ? '' : ' disabled'} placeholder="例：管制休假期間（節慶、檔期）先確認人力">${esc(cfg().shopNote || '')}</textarea>
    <h3 class="sc-h3">匯出 Apollo 的狀態代碼</h3>
    <p class="sc-sub">上班 W0001（要有班次代碼）、休息日 H0002、例假 H0003 固定；下面兩種看公司在 Apollo 怎麼用：</p>
    <div class="sc-row sc-mrow">
      <label class="sc-f sc-big" for="sc-ap-H">國定假日</label><select class="inp" id="sc-ap-H"${c ? '' : ' disabled'}>${apOpts(apMap().H, ['H0001', 'M0002'])}</select>
      <label class="sc-f sc-big" for="sc-ap-L">請假（整天）</label><select class="inp" id="sc-ap-L"${c ? '' : ' disabled'}>${apOpts(apMap().L, ['H0001'])}</select>
    </div>
    <p class="sc-sub">選「不匯出」的日子不會出現在匯入檔裡（請假請在 Apollo 另外請假）。</p>
    ${aliasHTML(c)}`;
}
/** 「各部門班表」改過名的部門：匯入員工名單時自動換名稱 */
function aliasHTML(c){
  const list = Object.entries(deptAlias()).filter(([a, b]) => a && b && a !== b);
  if (!list.length) return '';
  return `<h3 class="sc-h3">匯入員工名單時的部門對照</h3>
    <p class="sc-sub">在「各部門班表」改過名的部門。從 Apollo 讀員工名單或貼上 Excel 時，左邊的名稱會自動換成右邊的：</p>
    <ul class="sc-alias">${list.map(([a, b]) => `<li>${esc(a)} → ${esc(b)}</li>`).join('')}</ul>
    ${c ? `<div class="sc-row">${confirmBtn('alias-clear', '清除對照', '確定清除？之後照 Apollo 的名稱')}</div>` : ''}`;
}
/* ---------- LINE 群組改班表（設定存在雲端後端：金鑰、Webhook 代碼、綁定的群組；這裡只顯示和操作）---------- */
const LN = {data:null, busy:false, err:'', tokEdit:false, helpOpen:false};
const LINE_HELP = [
  '12/5 王小明 13-22 休1　→ 上班 13:00–22:00、休息 1 小時',
  '12/5 王小明 A001　→ 用班別 A001 的時間',
  '12/5 王小明 休30分　→ 只改休息時間',
  '明天 小明 下班20　→ 只改下班（上班10 只改上班）',
  '明天 小明 小華 換班　→ 兩個人那天的班對調',
  '12/5 李小華 代 王小明 病假　→ 李小華上王小明的班，王小明請病假',
  '王小明 12/5 12/7 對調　→ 同一個人兩天的班對調',
  '日期可以寫今天、明天、後天、週六、下週一；名字可以只打名（同名的要寫全名）',
  '12/5 王小明 9-18 加班2',
  '12/5~12/7 王小明 休　→ 連續幾天休息日',
  '其他：例（例假）、國定、特休、病假4、清除、備註：文字',
  '查班 王小明 12月　→ 看整個月',
  '改班　→ 打開填寫表，一頁改完整個月；呼叫小幫手　→ 列出所有功能',
  '改錯了：直接再送一次正確的（LINE 沒有復原）',
  '一次可以傳很多行；私訊機器人也可以（要是綁定群組的成員）'].join('\n');
const isAdmin = () => !!(AU && AU.isAdmin && AU.isAdmin());
function hookUrl(){
  const u = ((window.HR_CLOUD || {}).url || '').trim();
  return LN.data && LN.data.hook && u ? `${u}${u.includes('?') ? '&' : '?'}line=${LN.data.hook}` : '';
}
const renderLineKeep = () => { const el = document.getElementById('sc-line'); if (el) keep(el, renderLine); };
async function lineCall(action, payload){
  if (LN.busy) return false;
  LN.busy = true; LN.err = ''; renderLineKeep();
  try { const j = await AU.api(action, payload || {}); LN.data = j.line || LN.data; return true; }
  catch (e) { LN.err = (e && e.message) || '連不到雲端，請稍後再試'; return false; }
  finally { LN.busy = false; renderLineKeep(); }
}
async function copyText(text, msg){
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch { window.prompt('請複製', text); }
}
function renderLine(){
  const el = document.getElementById('sc-line'), body = document.getElementById('sc-line-body');
  if (!el || !body) return;
  el.hidden = !can();
  const d = LN.data;
  el.querySelector('.sc-sum').textContent = 'LINE 群組改班表' + (d ? (d.group ? `（已綁定：${d.group.name}）` : '（還沒綁定群組）') : '');
  if (!d) {
    body.innerHTML = LN.err ? `<p class="sc-warn" role="alert">${esc(LN.err)}</p><div class="sc-row"><button class="btn" type="button" data-sc="ln-retry">重試</button></div>` : `<p class="sc-sub">${LN.busy ? '讀取中…' : '打開這一區時會讀取設定。'}</p>`;
    return;
  }
  const dis = LN.busy ? ' disabled' : '', code = d.code && d.code.x > Date.now() ? d.code : null, bot = d.bot || {};
  const tokHTML = d.token && !LN.tokEdit
    ? `<div class="sc-row"><span class="sc-ok">已設定：${esc(bot.name || 'LINE 機器人')}${bot.id ? `（${esc(bot.id)}）` : ''}</span>${isAdmin() ? `<button class="btn" type="button" data-sc="ln-tok-edit"${dis}>更換</button>` : ''}</div>`
    : isAdmin()
      ? `<div class="sc-row"><input class="inp sc-ln-in" id="sc-ln-tok" type="password" autocomplete="off" spellcheck="false" placeholder="貼上 Channel access token（長期）" aria-label="LINE Channel access token" data-keep="1">
          <button class="btn primary" type="button" data-sc="ln-tok"${dis}>${LN.busy ? '確認中…' : '儲存'}</button>${d.token ? '<button class="btn" type="button" data-sc="ln-tok-cancel">取消</button>' : ''}</div>
        <p class="sc-sub">在 LINE Developers 打開這個官方帳號的 Channel →「Messaging API」分頁最下面的 Channel access token（long-lived），按 Issue 後複製貼上。儲存時會先向 LINE 確認；金鑰只存在雲端後端，之後不會再顯示。</p>`
      : '<span class="sc-sub">還沒設定，請管理員設定。</span>';
  body.innerHTML = `
    <p class="sc-sub">把 LINE 官方帳號（機器人）加進群組，群組裡的人傳「12/5 王小明 13-22 休1」就會直接改班表，機器人會回覆改了什麼和這次多出來的工時問題。人資鎖定的月份不能改；只能改上個月到後兩個月；群組裡一般聊天不會回應。</p>
    ${LN.err ? `<p class="sc-warn" role="alert">${esc(LN.err)}</p>` : ''}
    <ol class="sc-steps">
      <li><h3 class="sc-h3">1. LINE 金鑰</h3>${tokHTML}</li>
      <li><h3 class="sc-h3">2. Webhook 網址</h3>
        <div class="sc-row"><input class="inp sc-ln-in sc-ln-hook" id="sc-ln-hook" type="text" readonly value="${esc(hookUrl())}" aria-label="Webhook 網址"><button class="btn" type="button" data-sc="ln-copy-hook"${hookUrl() ? '' : ' disabled'}>複製</button></div>
        <p class="sc-sub">貼到 LINE Developers「Messaging API」分頁的 Webhook URL，打開「Use webhook」。另外在 LINE 官方帳號管理後台（回應設定）把「自動回應訊息」關掉，並允許「加入群組或多人聊天室」。</p></li>
      <li><h3 class="sc-h3">3. 綁定群組</h3>
        ${d.group ? `<div class="sc-row"><span class="sc-ok">已綁定：${esc(d.group.name)}</span><span class="sc-sub">${when(d.group.at)}${d.group.by ? ` ${esc(d.group.by)}` : ''} 綁定</span>${confirmBtn('ln-unbind', '解除綁定', '再按一次解除綁定')}</div>` : '<p class="sc-sub">把機器人邀請進群組後，按「產生綁定碼」，在群組裡傳那一行字就綁定好了。綁定的群組裡每個人都可以改班表。</p>'}
        <div class="sc-row">${code
          ? `<span class="sc-ln-code">在群組傳：<b>綁定 ${esc(code.c)}</b></span><button class="btn" type="button" data-sc="ln-copy-code">複製</button><span class="sc-sub">${when(code.x)} 前有效</span><button class="btn" type="button" data-sc="ln-retry"${dis}>傳好了，重新整理</button>`
          : `<button class="btn${d.group ? '' : ' primary'}" type="button" data-sc="ln-code"${dis}${d.token ? '' : ' disabled title="先設定 LINE 金鑰"'}>${d.group ? '改綁別的群組（產生綁定碼）' : '產生綁定碼'}</button>`}</div></li>
    </ol>
    <details class="sc-lnd"${LN.helpOpen ? ' open' : ''}><summary>群組裡怎麼寫</summary><pre class="sc-ln-help">${esc(LINE_HELP)}</pre></details>`;
}
const apMap = () => Object.assign({}, SC.APOLLO_DEF, cfg().apollo || {});
function apOpts(cur, codes){
  return [['', '不匯出']].concat(SC.APOLLO_STATUS.filter(([k]) => codes.includes(k))).map(([k, t]) => `<option value="${k}"${cur === k ? ' selected' : ''}>${k ? `${k} ${t}` : t}</option>`).join('');
}

/* ---------- 動作 ---------- */
function setConfirm(key){ B.confirm = key; clearTimeout(B.confirmT); B.confirmT = setTimeout(() => { B.confirm = ''; render(); }, 5000); render(); }
function ensureDept(name){
  let d = deptRec(name);
  if (!d) { d = {id:rid('d-'), name, t:'', on:true, at:Date.now(), by:me()}; ST.save('depts', d); }
  return d;
}
async function copyLink(name){
  const d = deptRec(name);
  if (!d || !d.t) return;
  const url = linkOf(d.t);
  try { await navigator.clipboard.writeText(url); toast(`已複製「${name}」的填寫連結，傳給部門主管就可以了`); }
  catch { window.prompt(`「${name}」的填寫連結（請複製）`, url); }
}
function setStatus(name, patch){
  const d = ensureDept(name), id = `${B.month}|_d|${d.id}`, cur = ST.get('sched', id) || {id, date:B.month, dept:name};
  ST.save('sched', Object.assign({}, cur, patch, {dept:name, updatedAt:Date.now(), updatedBy:me()}));
}
function saveMonthCfg(patch, month){
  const m = month || B.month, id = `${m}|_m`, cur = ST.get('sched', id) || {id, date:m};
  ST.save('sched', Object.assign({}, cur, patch, {updatedAt:Date.now(), updatedBy:me()}));
}
/** 國定假日、管制休假：日期用逗號分開，連續的寫 4-10 → ['01', '25']（超過那個月的日期丟掉） */
const parseHol = (v, m) => SC.parseDays(v, m);
const parseTarget = v => { const n = Number(v); return isFinite(n) && n > 0 && n <= 400 ? Math.round(n * 100) / 100 : 0; };
function onAct(act, el){
  const name = el.dataset.d || '';
  const [kind, arg] = act.split('|');
  switch (kind) {
    case 'prev': case 'next': B.month = SC.shiftMonth(B.month, kind === 'prev' ? -1 : 1); B.grid = null; B.gridKey = ''; if (B.ap && B.ap.st !== 'busy') B.ap = null; render(); break;
    case 'y-prev': case 'y-next': B.year = (B.year || +B.month.slice(0, 4)) + (kind === 'y-prev' ? -1 : 1); render(); break;
    case 'y-go': B.month = el.dataset.ym; B.grid = null; B.gridKey = ''; render(); window.scrollTo({top:0, behavior:'smooth'}); break;
    case 'open': B.dept = B.dept === name ? '' : name; render(); if (B.dept) setTimeout(() => { const s = document.getElementById('sc-gridsec'); if (s) s.scrollIntoView({behavior:'smooth', block:'start'}); }, 30); break;
    case 'close': B.dept = ''; render(); break;
    case 'tab': if (setTab(arg)) { const t = document.getElementById('sc-tabs'); if (t && t.getBoundingClientRect().top < 0) t.scrollIntoView({block:'start'}); } break;   // 說明文字裡的頁籤連結
    case 'ren': {
      B.ren = B.ren && B.ren.from === name ? null : {from:name, to:name, err:''}; B.pw = null; B.confirm = ''; B.menu = ''; render();
      if (B.ren) setTimeout(() => { const i = document.getElementById('sc-ren-in'); if (i) { i.focus(); i.select(); } }, 30);
      break;
    }
    case 'ren-x': { const f = B.ren && B.ren.from; B.ren = null; B.confirm = ''; render(); const b = f && [...document.querySelectorAll('#sc-depts details[data-menu] > summary')].find(x => x.parentElement.dataset.menu === f); if (b) b.focus(); break; }   // 焦點回到那一列的「更多」
    case 'ren-go': {
      if (!B.ren || !can()) return;
      const i = document.getElementById('sc-ren-in'), from = B.ren.from, to = cleanDept(i ? i.value : B.ren.to);
      B.ren.to = to; B.ren.err = renameErr(from, to);
      if (B.ren.err) { render(); const j = document.getElementById('sc-ren-in'); if (j) j.focus(); return; }
      if (deptUsed(to) && B.confirm !== act) { setConfirm(act); return; }   // 合併要再按一次（在輸入框再按 Enter 也可以）
      B.confirm = ''; B.ren = null;
      const r = renameDept(from, to);
      toast(`${r.merge ? `已把「${from}」併到「${to}」` : `「${from}」已改成「${to}」`}：${r.staff} 位員工、${r.recs} 份班表${r.lostLink ? `；「${from}」原本的填寫連結已失效` : ''}`);
      render();
      const nb = [...document.querySelectorAll('#sc-depts th [data-sc="open"]')].find(x => x.dataset.d === to); if (nb) nb.focus();   // 鍵盤焦點回到改好的部門
      break;
    }
    case 'alias-clear': {
      if (B.confirm !== act) { setConfirm(act); return; }
      B.confirm = ''; saveCfg({deptAlias:{}}); toast('已清除部門對照：之後匯入員工名單會照 Apollo 的部門名稱'); render(); break;
    }
    case 'pw': {
      const d = deptRec(name);
      B.pw = B.pw && B.pw.name === name ? null : {name, v: d && d.on !== false && pwOk(d.pw) ? d.pw : newPw(), err:''}; B.ren = null; B.confirm = ''; B.menu = ''; render();
      if (B.pw) setTimeout(() => { const i = document.getElementById('sc-pw-in'); if (i) { i.focus(); i.select(); } }, 30);
      break;
    }
    case 'pw-x': { const f = B.pw && B.pw.name; B.pw = null; render(); const b = f && [...document.querySelectorAll('#sc-depts [data-sc="pw"]')].find(x => x.dataset.d === f); if (b) b.focus(); break; }
    case 'pw-go': {
      if (!B.pw || !can()) return;
      const i = document.getElementById('sc-pw-in'), nm = B.pw.name, v = String(i ? i.value : B.pw.v).trim();
      B.pw.v = v; B.pw.err = pwOk(v) ? '' : '密碼要 4–20 個字，不能有空白。';
      if (B.pw.err) { render(); const j = document.getElementById('sc-pw-in'); if (j) j.focus(); return; }
      const d = ensureDept(nm), had = !!d.t;
      ST.save('depts', Object.assign({}, deptRec(nm) || d, {pw:v, t:'', on:true, at:Date.now(), by:me()}));
      B.pw = null; render();
      toast(`「${nm}」的密碼設好了：${v}${had ? '；原本的專屬連結已停用' : ''}。按「複製給主管」貼到 LINE`);
      const b = [...document.querySelectorAll('#sc-depts [data-sc="pwcopy"]')].find(x => x.dataset.d === nm); if (b) b.focus();
      break;
    }
    case 'pwcopy': { const d = deptRec(name); if (d && pwOk(d.pw)) copyText(`起士公爵 班表填寫\n連結：${shareUrl()}\n門市：${name}\n密碼：${d.pw}\n打開連結 → 選「${name}」→ 輸入密碼，就可以排班。`, `已複製「${name}」的連結和密碼，貼到 LINE 給門市主管就可以了`, `「${name}」的連結和密碼`); break; }
    case 'share': copyText(shareUrl(), '已複製共用的班表連結', '共用的班表連結'); break;
    case 'make': { const d = ensureDept(name); ST.save('depts', Object.assign({}, deptRec(name) || d, {t:newToken(), on:true, at:Date.now(), by:me()})); copyLink(name); render(); break; }
    case 'copy': copyLink(name); break;
    case 'regen': case 'off': {
      if (B.confirm !== act) { setConfirm(act); return; }
      B.confirm = '';
      const d = deptRecs().find(x => x.id === arg); if (!d) return;
      if (kind === 'regen') { ST.save('depts', Object.assign({}, d, {t:newToken(), on:true, at:Date.now(), by:me()})); copyLink(d.name); }
      else { const hp = pwOk(d.pw); ST.save('depts', Object.assign({}, d, {t:'', pw:'', on:false, at:Date.now(), by:me()})); toast(hp ? `已停用「${d.name}」：門市進不去了（要再開放就重新設定密碼）` : `已停用「${d.name}」的專屬連結`); }
      B.menu = ''; render(); break;
    }
    case 'lock': setStatus(name, {lock:true, lockAt:Date.now(), lockBy:me()}); toast(`已鎖定「${name}」${+B.month.slice(5)} 月班表，部門連結只能看`); render(); break;
    case 'unlock': setStatus(name, {lock:false}); toast(`已解除鎖定，「${name}」可以再修改`); render(); break;
    case 'parse': { const ta = document.getElementById('sc-paste'); B.imp = parseStaff(ta ? ta.value : ''); B.impSkip = new Set(); B.impOff = new Set(); B.apSt = null; render(); break; }
    case 'imp-cancel': B.imp = null; B.impSkip = new Set(); B.impOff = new Set(); render(); break;
    case 'ap-staff': apolloStaff(); break;
    case 'ap-staff-x': B.apSt = null; render(); break;
    case 'import': runImport(); break;
    case 'stskip-add': if (can()) { skipAdd(el.dataset.no, el.dataset.nm); render(); } break;
    case 'stskip-del': if (can()) { skipDel(el.dataset.no, el.dataset.nm); render(); } break;
    case 'add-staff': {
      const all = staffAll(), s = {id:rid('s-'), no:'', name:'新員工', dept:B.dept && B.dept !== NO_DEPT ? B.dept : '', title:'', kind:'正職', on:true, order:all.reduce((n, x) => Math.max(n, Number(x.order) || 0), 0) + 1, updatedAt:Date.now(), updatedBy:me()};
      ST.save('staff', s); B.q = ''; render();
      setTimeout(() => { const i = document.querySelector(`#sc-staff [data-sid="${CSS.escape(s.id)}"][data-f="name"]`); if (i) { i.focus(); i.select(); } }, 30);
      break;
    }
    case 'del': {
      if (B.confirm !== act) { setConfirm(act); return; }
      B.confirm = ''; ST.remove('staff', arg); toast('已刪除（已經排的班表會留著）'); render(); break;
    }
    case 'shk-all': case 'shk-none': {
      const q = B.shQ.trim().toLowerCase(), on = kind === 'shk-all';
      const codes = shiftsAll().filter(x => shMatch(x, q) && (!B.shOnly || deptList(x).includes(B.shDept))).map(x => x.c);
      const n = setShiftDept(codes, on);
      toast(n ? `${B.shDept}：${on ? '勾選' : '取消'} ${n} 種班別` : '沒有要改的');
      render(); break;
    }
    case 'sh-parse': { const ta = document.getElementById('sc-sh-paste'); B.shImp = parseShifts(ta ? ta.value : ''); render(); break; }
    case 'sh-cancel': B.shImp = null; render(); break;
    case 'sh-import': {
      const list = shiftsAll(), n0 = list.length;
      for (const x of B.shImp.rows) {
        const i = list.findIndex(y => y.c === x.c), o = list[i], t = x.s && x.e;
        if (i >= 0) list[i] = Object.assign({}, o, {n: x.n || o.n, s: t ? x.s : o.s, e: t ? x.e : o.e, b: t ? x.b : o.b, d: x.d || o.d});   // 貼上的沒有時間就保留原本的
        else list.push(x);
      }
      saveCfg({shifts:list}); toast(`班別：新增 ${list.length - n0} 種、更新 ${B.shImp.rows.length - (list.length - n0)} 種`);
      B.shImp = null; const ta = document.getElementById('sc-sh-paste'); if (ta) ta.value = ''; render(); break;
    }
    case 'sh-add': {
      const list = shiftsAll(); let n = list.length + 1; while (list.some(y => y.c === 'S' + n)) n++;
      list.push({c:'S' + n, n:'', s:'08:00', e:'17:00', b:1, d:''}); saveCfg({shifts:list}); render();
      setTimeout(() => { const i = document.querySelector(`#sc-shift [data-sh="${list.length - 1}"][data-f="c"]`); if (i) { i.focus(); i.select(); } }, 30);
      break;
    }
    case 'sh-del': {
      if (B.confirm !== act) { setConfirm(act); return; }
      B.confirm = ''; const list = shiftsAll(); list.splice(+arg, 1); saveCfg({shifts:list}); toast('已刪除班別（已經排好的日子不受影響）'); render(); break;
    }
    case 'sp-add': {
      const d = document.getElementById('sc-sp-d'), t = document.getElementById('sc-sp-t'), y = document.getElementById('sc-sp-y');
      const name = t ? t.value.replace(/\s+/g, ' ').trim() : '';
      if (!name) { toast('請填特殊日的名稱，例如：情人節、店長會議'); if (t) t.focus(); return; }
      const list = spOf(B.month), add = {d:pad(+d.value), t:name, y:y.value};
      if (list.some(x => x.d === add.d && x.t === add.t)) { toast('這天已經有這個特殊日了'); return; }
      saveMonthCfg({sp:SC.cleanSp(list.concat([add]), B.month)});
      t.value = ''; toast(`已標 ${+add.d} 日「${name}」（${SC.SP_TYPES[add.y]}）`); render(); break;
    }
    case 'sp-del': {
      const list = spOf(B.month), x = list[+arg];
      if (!x) return;
      list.splice(+arg, 1); saveMonthCfg({sp:list}); toast(`已刪除 ${+x.d} 日「${x.t}」`); render(); break;
    }
    case 'ln-retry': lineCall('lineStatus'); break;
    case 'ln-tok-edit': LN.tokEdit = true; renderLineKeep(); setTimeout(() => { const i = document.getElementById('sc-ln-tok'); if (i) i.focus(); }, 30); break;
    case 'ln-tok-cancel': LN.tokEdit = false; renderLineKeep(); break;
    case 'ln-tok': {
      const i = document.getElementById('sc-ln-tok'), v = i ? i.value.trim() : '';
      if (!v) { toast('請先貼上 LINE 的 Channel access token'); if (i) i.focus(); return; }
      lineCall('lineToken', {value:v}).then(okd => {
        if (!okd) return;
        LN.tokEdit = false; const i2 = document.getElementById('sc-ln-tok'); if (i2) i2.value = '';
        renderLineKeep(); toast(`LINE 金鑰已設定（${(LN.data.bot && LN.data.bot.name) || 'LINE 機器人'}）`);
      });
      break;
    }
    case 'ln-copy-hook': copyText(hookUrl(), '已複製 Webhook 網址，貼到 LINE Developers'); break;
    case 'ln-code': lineCall('lineCode'); break;
    case 'ln-copy-code': if (LN.data && LN.data.code) copyText('綁定 ' + LN.data.code.c, '已複製，貼到 LINE 群組送出'); break;
    case 'ln-unbind':
      if (B.confirm !== act) { setConfirm(act); return; }
      B.confirm = '';
      lineCall('lineUnbind').then(okd => { if (okd) toast('已解除綁定，群組傳的訊息不會再改班表'); });
      break;
    case 'exp-apollo': exportApollo(); break;
    case 'exp-close': B.expMsg = ''; render(); break;
    case 'ap-open': if (!apBusy()) openApollo(); break;
    case 'ap-shre': if (!apBusy()) openApollo(true); break;
    case 'ap-go': sendApollo('import'); break;
    case 'ap-check': sendApollo('check'); break;
    case 'ap-rest': sendApollo('import', true); break;
    case 'ap-close': if (B.ap && B.ap.st !== 'busy') { B.ap = null; render(); } break;
    case 'lv-read': lvRead(); break;
    case 'lv-apply': lvApply(); break;
    case 'lv-all': case 'lv-none': if (B.lv && B.lv.plan) { B.lv.sel = new Set(act === 'lv-all' ? B.lv.plan.items.filter(x => !x.warn).map(x => x.key) : []); apxRefresh(); } break;
    case 'lv-x': if (B.lv && B.lv.st !== 'busy') { B.lv = null; apxRefresh(); } break;
    case 'pc-read': pcRead(); break;
    case 'pc-csv': pcCsv(); break;
    case 'pc-x': if (B.pc && B.pc.st !== 'busy') { B.pc = null; apxRefresh(); } break;
    case 'exp-detail': exportDetail(); break;
    case 'exp-matrix': exportMatrix(); break;
  }
}
function bind(root){
  root.addEventListener('click', e => {
    const tb = e.target.closest('[data-sc-tab]');
    if (tb && root.contains(tb)) { setTab(tb.dataset.scTab); return; }
    root.querySelectorAll('details.sc-dd[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; });   // 點別的地方就收起「匯出」「更多」選單
    const b = e.target.closest('[data-sc]');
    if (!b || !root.contains(b) || b.closest('.sg')) return;
    const dd = b.closest('details.sc-dd');
    if (dd && !/^(regen|off)\|/.test(b.dataset.sc)) dd.open = false;   // 選了就收起來（換新連結、停用要按兩次，留著）
    onAct(b.dataset.sc, b);
  });
  root.addEventListener('keydown', e => {
    const tb = e.target.closest && e.target.closest('[data-sc-tab]');
    if (tb) {   // 頁籤：左右（上下）鍵換一項、Home／End 第一項／最後一項
      const ks = [...root.querySelectorAll('[data-sc-tab]')].map(x => x.dataset.scTab), i = ks.indexOf(tb.dataset.scTab);
      const n = {ArrowRight:i + 1, ArrowDown:i + 1, ArrowLeft:i - 1, ArrowUp:i - 1, Home:0, End:ks.length - 1}[e.key];
      if (n == null) return;
      e.preventDefault(); setTab(ks[(n + ks.length) % ks.length], {focus:true}); return;
    }
    if (e.key === 'Escape') { const d = e.target.closest && e.target.closest('details.sc-dd[open]'); if (d) { d.open = false; const s = d.querySelector('summary'); if (s) s.focus(); } }
  });
  root.addEventListener('change', e => {
    const t = e.target;
    if (t.id === 'sc-target') saveMonthCfg({target:parseTarget(t.value)});
    else if (t.id === 'sc-starget') saveMonthCfg({starget:parseTarget(t.value)});
    else if (t.id === 'sc-hol' || t.id === 'sc-lk') { const list = parseHol(t.value, B.month); t.value = SC.daysText(list); saveMonthCfg({[t.id.slice(3)]:list}); }
    else if (t.dataset.ym && (t.dataset.f === 'target' || t.dataset.f === 'starget')) saveMonthCfg({[t.dataset.f]:parseTarget(t.value)}, t.dataset.ym);
    else if (t.dataset.ym && (t.dataset.f === 'hol' || t.dataset.f === 'lk')) { const list = parseHol(t.value, t.dataset.ym); t.value = SC.daysText(list); saveMonthCfg({[t.dataset.f]:list}, t.dataset.ym); }
    else if (t.dataset.shop) {
      const name = t.dataset.shop, s = shopSet();
      if (t.checked) s.add(name); else s.delete(name);
      saveCfg({shops:[...s]});
      toast(t.checked ? `「${name}」照門市規則檢查` : `「${name}」不照門市規則檢查了`);
      render();
    }
    else if (t.id === 'sc-shopnote') { saveCfg({shopNote:t.value.replace(/\r/g, '').split('\n').map(x => x.trim()).filter(Boolean).join('\n').slice(0, 1000)}); toast('已存排班提醒'); }
    else if (t.id === 'sc-anchor') { if (SC.isDate(t.value)) saveCfg({anchor:t.value}); }
    else if (t.id === 'sc-ap-H' || t.id === 'sc-ap-L') saveCfg({apollo:Object.assign(apMap(), {[t.id.slice(-1)]:t.value})});
    else if (t.dataset.skip) {
      const name = t.dataset.skip, sk = skipSet();
      if (t.checked) {
        sk.add(name);
        const d = deptRec(name);
        if (d && (d.t || d.pw || d.on !== false)) ST.save('depts', Object.assign({}, d, {t:'', pw:'', on:false, at:Date.now(), by:me()}));   // 填寫連結、密碼一起停用
        if (B.dept === name) B.dept = '';
      } else sk.delete(name);
      saveCfg({skip:[...sk]});
      toast(t.checked ? `「${name}」不需要班表了（班表連結進不去了）` : `「${name}」要排班表了；需要的話到「各部門班表」設定密碼`);
      render();
    }
    else if (t.dataset.sh != null && t.dataset.f) editShift(t);
    else if (t.dataset.shk) { setShiftDept([t.dataset.shk], t.checked); }
    else if (t.dataset.addk != null) { if (t.checked) B.impSkip.delete(t.dataset.addk); else B.impSkip.add(t.dataset.addk); }
    else if (t.dataset.offk != null) { if (t.checked) B.impOff.add(t.dataset.offk); else B.impOff.delete(t.dataset.offk); }
    else if (t.dataset.lvk != null) { if (B.lv && B.lv.sel) { if (t.checked) B.lv.sel.add(t.dataset.lvk); else B.lv.sel.delete(t.dataset.lvk); const b = document.querySelector('#sc-apx [data-sc="lv-apply"]'); if (b) { b.textContent = `套用勾選的（${B.lv.sel.size} 天）`; b.disabled = !B.lv.sel.size; } } }
    else if (t.id === 'sc-shd') { B.shDept = t.value; render(); }
    else if (t.id === 'sc-shonly') { B.shOnly = t.checked; render(); }
    else if (t.id === 'sc-std') { B.stDept = t.value; render(); }
    else if (t.id === 'sc-stempty') { B.stEmpty = t.checked; B.stEmptySet = null; render(); }
    else if (t.id === 'sc-file' && t.files && t.files[0]) {
      const f = t.files[0];
      if (/\.xlsx?$/i.test(f.name)) { B.imp = {err:'請在 Excel 裡全選複製貼上，或另存成 CSV 再選'}; render(); return; }
      f.arrayBuffer().then(buf => { let s; try { s = new TextDecoder('utf-8', {fatal:true}).decode(buf); } catch { s = new TextDecoder('big5').decode(buf); } B.imp = parseStaff(s); B.impSkip = new Set(); B.impOff = new Set(); B.apSt = null; t.value = ''; render(); });
    }
    else if (t.dataset.sid && t.dataset.f) {
      const s = ST.get('staff', t.dataset.sid); if (!s) return;
      const f = t.dataset.f, v = f === 'on' ? t.checked : String(t.value).replace(/\s+/g, ' ').trim();
      if (f === 'name' && !v) { t.value = s.name; return; }
      if (f === 'sched') { ST.save('staff', Object.assign({}, s, {nosched: !t.checked, updatedAt:Date.now(), updatedBy:me()})); toast(t.checked ? `${s.name} 要排班` : `${s.name} 不需要班表了（部門班表、匯出都不會有）`); return; }
      ST.save('staff', Object.assign({}, s, {[f]:v, updatedAt:Date.now(), updatedBy:me()}));
    }
  });
  root.addEventListener('keydown', e => {
    if (e.target.id === 'sc-pw-in') {
      if (e.key === 'Enter') { e.preventDefault(); onAct('pw-go', e.target); }
      else if (e.key === 'Escape') { e.preventDefault(); onAct('pw-x', e.target); }
      return;
    }
    if (e.target.id !== 'sc-ren-in') return;
    if (e.key === 'Enter') { e.preventDefault(); onAct('ren-go', e.target); }
    else if (e.key === 'Escape') { e.preventDefault(); onAct('ren-x', e.target); }
  });
  root.addEventListener('input', e => {
    if (e.target.id === 'sc-pw-in') { if (B.pw) { B.pw.v = e.target.value; if (B.pw.err) { B.pw.err = ''; keep(document.getElementById('sc-depts'), renderDepts); } } return; }
    if (e.target.id === 'sc-ren-in') {   // 打字時更新「改名／合併」的提示，保留游標
      if (!B.ren) return;
      const was = cleanDept(B.ren.to), had = !!B.ren.err;
      B.ren.to = e.target.value; B.ren.err = '';
      if (B.confirm === 'ren-go') B.confirm = '';
      const now = cleanDept(B.ren.to), m = x => !renameErr(B.ren.from, x) && deptUsed(x);
      if (had || m(was) !== m(now)) keep(document.getElementById('sc-depts'), renderDepts);
      return;
    }
    if (e.target.id === 'sc-q') { B.q = e.target.value.trim(); keep(document.getElementById('sc-staff'), renderStaff); }
    else if (e.target.id === 'sc-shq2') { B.shQ = e.target.value; keep(document.getElementById('sc-shift'), renderShifts); }
    else if (e.target.id === 'sc-stq') { B.stQ = e.target.value; keep(document.getElementById('sc-shift'), renderShifts); }
  });
  root.addEventListener('toggle', e => {
    const t = e.target;
    if (t.classList && t.classList.contains('sc-impd')) B.impOpen = t.open;
    else if (t.classList && t.classList.contains('sc-stpd')) B.stPaste = t.open;
    else if (t.classList && t.classList.contains('sc-lnd')) LN.helpOpen = t.open;
    else if (t.classList && t.classList.contains('sc-rowdd')) { if (t.open) B.menu = t.dataset.menu; else if (B.menu === t.dataset.menu) B.menu = ''; }
  }, true);
}

/* ---------- 匯出 ---------- */
let zipLib = null;
function loadJSZip(){
  if (window.JSZip) return Promise.resolve(window.JSZip);
  if (!zipLib) zipLib = new Promise((res, rej) => {
    const sc = document.createElement('script');
    sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
    sc.onload = () => res(window.JSZip); sc.onerror = () => { zipLib = null; rej(new Error('載入失敗')); };
    document.head.appendChild(sc);
  });
  return zipLib;
}
const xesc = v => String(v == null ? '' : v).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const colName = i => { let s = ''; for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
/**
 * 簡單的 .xlsx：一個工作表；全部存成文字（工號、班次代碼前面的 0 不會不見；格式設「文字」，Excel 打開也不會把 09:00 變成時間）。
 * Apollo 用 NPOI 2.1.3 讀檔（範本 docProps/custom.xml 寫的），2026-12-02 用 Apollo「產生資料」實測：
 *   文字要放 sharedStrings（inlineStr → Apollo「系統無法正常執行」500）；
 *   日期要寫成「YYYY/MM/DD」文字（Excel 日期序號：沒有日期格式＝「日期未填寫或格式不符」，有 yyyy/mm/dd 格式＝500）。
 * 所以呼叫的人把日期先轉成 YYYY/MM/DD 字串（apolloBlob）。
 */
async function xlsxBlob(sheet, rows, widths){
  const JSZip = await loadJSZip(), z = new JSZip();
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const sst = [], idx = new Map();
  let used = 0;
  const si = v => { const t = xesc(v); let i = idx.get(t); if (i === undefined) { i = sst.length; sst.push(t); idx.set(t, i); } used++; return i; };
  // 文字一律放 sharedStrings、儲存格格式「文字」（Apollo 只讀得懂這樣）；數字（typeof number，檔期臨時工的時數、金額 v124）才寫成數值，Excel 可以加總
  const cell = (v, r, c) => (v == null || v === '') ? '' : typeof v === 'number' && isFinite(v) ? `<c r="${colName(c) + (r + 1)}"><v>${v}</v></c>` : `<c r="${colName(c) + (r + 1)}" s="1" t="s"><v>${si(v)}</v></c>`;
  const data = rows.map((row, r) => `<row r="${r + 1}">${row.map((v, c) => cell(v, r, c)).join('')}</row>`).join('');
  z.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`);
  z.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  z.file('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="${ns}" xmlns:r="${rel}"><sheets><sheet name="${xesc(sheet)}" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  z.file('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/><Relationship Id="rId3" Type="${rel}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`);
  z.file('xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${ns}"><fonts count="1"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  const cols = (widths || []).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
  z.file('xl/worksheets/sheet1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="${ns}" xmlns:r="${rel}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${data}</sheetData></worksheet>`);
  z.file('xl/sharedStrings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="${ns}" count="${used}" uniqueCount="${sst.length}">${sst.map(t => `<si><t xml:space="preserve">${t}</t></si>`).join('')}</sst>`);
  return z.generateAsync({type:'blob', compression:'DEFLATE', mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
/**
 * 好幾個工作表、有格式的 .xlsx（檔期簽到的每月總表 v127）；不是給 Apollo 讀的，時間、日期是真的數值，Excel 可以加總。
 *   sheets: [{ name, title: 第 1 列大標題, cols: 欄數, widths, rows: [[格子]] }]，第 1 列標題合併置中、第 1～2 列凍結。
 *   格子：null ／ { v: 值, s: 樣式, f: 公式 }；樣式：text、head、date（v＝Excel 日期序號）、time（v＝一天的比例）、sum（粗體 [h]:mm）、b（粗體文字）
 */
async function xlsxBook(sheets){
  const JSZip = await loadJSZip(), z = new JSZip(), H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const main = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const S = {text:1, title:2, head:3, date:4, time:5, sum:6, b:7};
  const cell = (x, r, c) => {
    if (!x || ((x.v == null || x.v === '') && !x.f)) return '';
    const at = `r="${colName(c) + (r + 1)}" s="${S[x.s] || 1}"`, f = x.f ? `<f>${xesc(x.f)}</f>` : '';
    return typeof x.v === 'number' ? `<c ${at}>${f}<v>${x.v}</v></c>` : x.f ? `<c ${at}>${f}</c>` : `<c ${at} t="inlineStr"><is><t xml:space="preserve">${xesc(x.v)}</t></is></c>`;
  };
  // 工作表名稱：Excel 不准 \ / ? * [ ] :，最多 31 個字，不能重複
  const names = [];
  for (const sh of sheets) { let n = String(sh.name).replace(/[\\/?*[\]:]/g, '-').replace(/^'+|'+$/g, '').slice(0, 31) || '工作表'; while (names.includes(n)) n = n.slice(0, 28) + '_' + (names.length + 1); names.push(n); }
  sheets.forEach((sh, i) => {
    const rows = [[{v:sh.title, s:'title'}]].concat(sh.rows);
    const data = rows.map((row, r) => `<row r="${r + 1}"${r === 0 ? ' ht="28" customHeight="1"' : ''}>${row.map((x, c) => cell(x, r, c)).join('')}</row>`).join('');
    z.file(`xl/worksheets/sheet${i + 1}.xml`, `${H}<worksheet xmlns="${main}"><sheetViews><sheetView workbookViewId="0"${i ? '' : ' tabSelected="1"'}><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${sh.widths.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${data}</sheetData><mergeCells count="1"><mergeCell ref="A1:${colName(sh.cols - 1)}1"/></mergeCells></worksheet>`);
  });
  z.file('[Content_Types].xml', `${H}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`);
  z.file('_rels/.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  z.file('xl/workbook.xml', `${H}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets>${names.map((n, i) => `<sheet name="${xesc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="0" fullCalcOnLoad="1"/></workbook>`);
  z.file('xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`);
  const font = (sz, b, col) => `<font>${b ? '<b/>' : ''}<sz val="${sz}"/><color rgb="FF${col}"/><name val="Microsoft JhengHei"/><family val="2"/></font>`;
  const xf = (num, fo, fi, al) => `<xf numFmtId="${num}" fontId="${fo}" fillId="${fi}" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${al || ''}/></xf>`;
  const side = n => `<${n} style="thin"><color rgb="FFD8CDB4"/></${n}>`;
  z.file('xl/styles.xml', `${H}<styleSheet xmlns="${main}"><numFmts count="3"><numFmt numFmtId="164" formatCode="yyyy/m/d"/><numFmt numFmtId="165" formatCode="h:mm"/><numFmt numFmtId="166" formatCode="[h]:mm"/></numFmts><fonts count="4">${font(11, 0, '1E160E')}${font(16, 1, 'F5EDD8')}${font(11, 1, '0F3F25')}${font(11, 1, '1E160E')}</fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F3F25"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF5EDD8"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(side).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(49, 0, 0, ' wrapText="1"')}${xf(0, 1, 2, ' horizontal="center"')}${xf(0, 2, 3, ' horizontal="center" wrapText="1"')}${xf(164, 0, 0)}${xf(165, 0, 0)}${xf(166, 3, 3)}${xf(0, 3, 3)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  return z.generateAsync({type:'blob', compression:'DEFLATE', mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function saveBlob(name, blob){
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
/* ---------- Apollo 匯入檔：「匯出 Apollo 匯入檔」（下載）和「送到 Apollo」（小幫手）共用同一份 ---------- */
/** 這個月（有選部門就只有那個部門）要匯入 Apollo 的列、沒匯出的原因 */
function apolloData(){
  const m = B.month, dept = B.dept, list = exportList().map(({s}) => ({no:s.no, name:s.name, days:daysOf(m, s.id)}));
  const {rows, skip} = SC.apolloRows(m, list, apMap());
  const notLocked = (dept ? [dept] : deptNames()).filter(n => staffOfDept(n, m).length && !(statusRec(m, deptRec(n)) || {}).lock);
  const warn = [];
  if (skip.noNo.length) warn.push(`沒有工號、沒匯出：${skip.noNo.slice(0, 8).map(esc).join('、')}${skip.noNo.length > 8 ? '…' : ''}（請在「員工名單」補工號）`);
  if (skip.noCode.length) warn.push(`上班沒有班次代碼、沒匯出 ${skip.noCode.length} 天：${skip.noCode.slice(0, 6).map(esc).join('、')}${skip.noCode.length > 6 ? '…' : ''}`);
  if (skip.noTime.length) warn.push(`上班沒有上下班時間、沒匯出 ${skip.noTime.length} 天`);
  if (skip.off) warn.push(`國定假日／請假照設定不匯出 ${skip.off} 天`);
  const blank = list.map(p => ({name:p.name, n:SC.ddList(m).filter(dd => !p.days[dd]).length, any:Object.keys(p.days).length > 0})), none = blank.filter(x => !x.any).length, some = blank.filter(x => x.any && x.n);
  if (none || some.length) warn.push(`沒填的日子不會送，Apollo 上原本的班會留著：${[none ? `整個月都沒填 ${none} 人` : '', some.length ? `${some.slice(0, 6).map(x => `${esc(x.name)} ${x.n} 天`).join('、')}${some.length > 6 ? `…共 ${some.length} 人` : ''}` : ''].filter(Boolean).join('；')}`);
  if (notLocked.length) warn.push(`還沒鎖定的部門：${notLocked.map(esc).join('、')}（部門之後再改，要重新匯出）`);
  return {m, dept, rows, warn, people:new Set(rows.map(r => r[0])).size};
}
const apolloBlob = rows => xlsxBlob('匯入檔', [SC.APOLLO_HEAD].concat(rows.map(r => [r[0], r[1], r[2].replace(/-/g, '/'), r[3], r[4] || '', r[5] || '', r[6] || ''])), [10, 12, 14, 10, 10, 12, 12, 20, 12]);   // 日期寫成 YYYY/MM/DD 文字（Apollo 只讀得懂這樣，見 xlsxBlob）
const apolloName = d => `Apollo班表匯入_${d.m}${d.dept ? '_' + d.dept : ''}.xlsx`;
const warnList = warn => warn.length ? '<ul>' + warn.map(w => `<li>${w}</li>`).join('') + '</ul>' : '';
async function exportApollo(){
  const d = apolloData();
  if (!d.rows.length) { B.expMsg = `<b>${+d.m.slice(5)} 月沒有可以匯出的班表。</b>${warnList(d.warn)}`; render(); return; }
  try {
    saveBlob(apolloName(d), await apolloBlob(d.rows));
    B.expMsg = `<b>已匯出 Apollo 匯入檔：${d.rows.length} 筆（${d.people} 人）。</b>${d.warn.length ? warnList(d.warn) : '全部的班都有匯出。'}`;
  } catch (err) {
    B.expMsg = `<b>匯出失敗：${esc(err && err.message || err)}</b>（要連網路載入 Excel 產生程式，請稍後再試）`;
  }
  render();
}

/* ---------- Apollo 假單帶進班表、打卡對照（小幫手 1.9.0，只讀 Apollo）----------
 * 假單 { t:'leaves', from, to } → rows:[{ formId, no, name, dept, leave, start:'YYYY-MM-DD HH:mm', end, status, statusName, approved, applied }]（預設只有已核准）
 *   跨日假單拆成每天；列出來讓人資勾選，按「套用勾選的」才改看板班表（不自動蓋）。
 * 打卡 { t:'punches', from, to } → rows:[{ no, name, dept, date, in:'HH:mm', out, inAt, outAt }]；只拿來和班表比，不存。 */
const apxBusy = () => (B.lv && B.lv.st === 'busy') || (B.pc && B.pc.st === 'busy');
function apxRefresh(){ const el = document.getElementById('sc-apx'); if (el) keep(el, renderApx); }
function apxOpen(){ if (B.tab !== 'apx') setTab('apx'); }
/** 小幫手 1.9.0 的讀取：先確認有小幫手、版本夠，再送；失敗一律回 {ok:false, message, steps} */
async function ap19Call(msg, mins, onProg){
  const pong = await extCall({t:'ping'}, 2500);
  if (pong === undefined) return {ok:false, message:'這個瀏覽器沒有 104 小幫手（或小幫手沒有開）。', steps:['用裝了 104 小幫手（1.9.0 以上）的 Chrome 打開看板再按一次。', '剛裝好或剛更新小幫手的話，先重新整理這個看板頁面。']};
  if (!pong || !pong.ok) return {ok:false, message:(pong && pong.message) || '小幫手沒有接受這個要求', steps:(pong && pong.steps) || ['重新整理看板頁面再按一次。']};
  if (verN(pong.version) < verN(AP19)) return {ok:false, message:`小幫手是 ${pong.version || '舊版'}，要 ${AP19} 以上才讀得到。`, steps:['到 chrome://extensions 把小幫手換成新版（解壓縮覆蓋資料夾）再按「重新載入」，然後重新整理看板。']};
  const r = await extCall(msg, mins * 60000, onProg);
  if (r === undefined) return {ok:false, message:`小幫手 ${mins} 分鐘沒有回應。`, steps:['看一下小幫手打開的 Apollo 分頁停在哪裡，再按一次。']};
  return r && typeof r === 'object' ? r : {ok:false, message:'小幫手的回應看不懂', steps:['重新整理這個頁面再按一次。']};
}
/** Apollo 的員工 → 看板員工（員工編號；找不到再用姓名，同名不猜） */
function staffMatcher(){
  const all = staffAll(), byNoMap = new Map(), byName = new Map();
  for (const s of all) { const n = String(s.no || '').trim(); if (n && !byNoMap.has(n)) byNoMap.set(n, s); if (!byName.has(s.name)) byName.set(s.name, []); byName.get(s.name).push(s); }
  return (no, name) => { const n = String(no || '').trim(); if (n && byNoMap.has(n)) return byNoMap.get(n); const l = byName.get(String(name || '').trim()); return l && l.length === 1 ? l[0] : null; };
}
const tsOf = v => { const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})/.exec(String(v || '')); return m ? new Date(`${m[1]}T${m[2]}:${m[3]}:00`).getTime() : NaN; };
const dayStartTs = date => new Date(`${date}T00:00:00`).getTime();
const half = h => Math.round(h * 2) / 2;
/** Apollo 的假別名稱 → 看板的假別（看板沒有的放「其他」，原名寫在備註） */
function ltOf(t){
  const v = String(t || '');
  if (/陪產/.test(v)) return '陪產假';
  if (/產/.test(v)) return '產假';
  if (/特休|特別休/.test(v)) return '特休';
  if (/補休/.test(v)) return '補休';
  if (/公傷/.test(v)) return '其他';
  if (/事假|家庭照顧/.test(v)) return '事假';
  if (/病假|生理/.test(v)) return '病假';
  if (/公假/.test(v)) return '公假';
  if (/婚/.test(v)) return '婚假';
  if (/喪/.test(v)) return '喪假';
  return '其他';
}
/** 班表一天的簡短說明（表格用） */
function dayShort(d){
  if (!d) return '未排';
  if (SC.timed(d.k)) {
    const w = d.k === 'B' ? '公差' : (d.c || '上班'), tm = d.s && d.e ? ` ${SC.tShow(d.s)}–${SC.tShow(d.e)}` : '（時間未填）';
    return `${w}${tm}${d.lv ? `，${d.lt || '補／特休'} ${fmtH(d.lv)} 小時` : ''}`;
  }
  return d.k === 'L' ? `${d.lt || '請假'}${d.lv ? ` ${fmtH(d.lv)} 小時` : ''}` : SC.KIND_LABEL[d.k] || d.k;
}
/** 假單 → 每人每天要怎麼改班表
 *  items:[{ key, s, dept, date, dd, cur, next, forms:[假別 時間], warn:''|'off'|'part0', def }]，same＝看板已經一樣的天數 */
function lvPlan(m, rows){
  const match = staffMatcher(), sk = skipSet(), sl = staffSkip(), first = `${m}-01`, nd = SC.daysIn(m);
  const per = new Map(), nostaff = new Map(), skipped = new Set();
  let forms = 0;
  for (const x of (Array.isArray(rows) ? rows : []).slice(0, 5000)) {
    if (!x || typeof x !== 'object') continue;
    const a = tsOf(x.start), b = tsOf(x.end);
    if (!(a < b)) continue;
    const s = match(x.no, x.name);
    if (!s) { if (!skipHit(sl, x.no, x.name)) nostaff.set(String(x.no || x.name), `${String(x.name || '')}${x.no ? `（${x.no}）` : ''}`); continue; }   // 不匯入名單的人不列
    if (s.nosched || sk.has(s.dept)) { skipped.add(s.name); continue; }
    forms++;
    for (let i = 1; i <= nd; i++) {
      const date = SC.dateOf(m, i), d0 = dayStartTs(date), d1 = dayStartTs(SC.addDays(date, 1));
      const lo = Math.max(a, d0), hi = Math.min(b, d1);
      if (hi <= lo) continue;
      const k = s.id + '|' + date;
      if (!per.has(k)) per.set(k, {s, date, dd:pad(i), segs:[]});
      per.get(k).segs.push({lo, hi, leave:String(x.leave || '').slice(0, 20), t:`${String(x.leave || '假')} ${String(x.start).slice(11, 16)}–${String(x.end).slice(5, 16).replace(/^(\d\d)-(\d\d) /, (q, mo, da) => date.slice(5) === `${mo}-${da}` ? '' : `${+mo}/${+da} `)}`});
    }
  }
  const items = []; let same = 0;
  for (const [key, g] of per) {
    const days = daysOf(m, g.s.id), cur = days[g.dd] || null, rec = ST.get('sched', `${m}|${g.s.id}`);
    const leave = g.segs[0].leave, lt = ltOf(leave), segMin = g.segs.reduce((n, x) => n + (x.hi - x.lo) / 60000, 0);
    const note = leave && leave !== lt ? `Apollo 假單：${leave}` : '';
    let next, warn = '';
    if (cur && SC.timed(cur.k) && cur.s && cur.e) {
      const ws = tsOf(`${g.date} ${cur.s}`), span = SC.spanMins(cur), we = ws + span * 60000;
      const ov = g.segs.reduce((n, x) => n + Math.max(0, Math.min(x.hi, we) - Math.max(x.lo, ws)) / 60000, 0), hrs = SC.hoursOf(cur);
      if (ov >= span - 30) next = {k:'L', lt, lv:hrs || undefined, n:note || cur.n};
      else if (ov > 0) next = Object.assign({}, cur, {lv:Math.min(hrs, half(ov / 60)) || 0.5, lt});
      else { next = Object.assign({}, cur, {lv:Math.min(hrs || 8, half(segMin / 60)) || 0.5, lt}); warn = 'part0'; }
    } else if (cur && (cur.k === 'R' || cur.k === 'X' || cur.k === 'H')) {
      next = {k:'L', lt, lv:Math.min(8, half(segMin / 60 - (segMin > 270 ? 1 : 0))) || undefined, n:note || cur.n}; warn = 'off';
    } else {
      next = {k:'L', lt, lv:Math.min(8, half(segMin / 60 - (segMin > 270 ? 1 : 0))) || undefined, n:note || (cur && cur.n)};
    }
    next = SC.cleanDay(next);
    if (!next) continue;
    if (cur && JSON.stringify(SC.cleanDay(cur)) === JSON.stringify(next)) { same++; continue; }
    if (cur && cur.k === 'L' && next.k === 'L' && cur.lt === next.lt && Math.abs((cur.lv || 0) - (next.lv || 0)) < 0.01) { same++; continue; }
    items.push({key, s:g.s, dept:(rec && rec.dept) || g.s.dept || NO_DEPT, date:g.date, dd:g.dd, cur, next, forms:g.segs.map(x => x.t), warn, def:!warn});
  }
  items.sort((a, b) => a.dept.localeCompare(b.dept, 'zh-Hant') || byNo(a.s, b.s) || (a.date < b.date ? -1 : 1));
  return {items, same, forms, nostaff:[...nostaff.values()], skipped:[...skipped]};
}
async function lvRead(){
  if (!can() || apxBusy()) return;
  const m = B.month, id = rid('lv'), from = `${m}-01`, to = SC.dateOf(m, SC.daysIn(m));
  B.lv = {st:'busy', id, m, prog:'找小幫手…'}; apxOpen(); apxRefresh();
  const mine = () => B.lv && B.lv.id === id;
  const r = await ap19Call({id, t:'leaves', from, to}, 4, t => { if (mine()) { B.lv.prog = t; apxRefresh(); } });
  if (!mine()) return;
  if (!r.ok || r.stage !== 'leaves') { B.lv = {st:'err', m, message:r.message || '讀假單沒有成功', steps:Array.isArray(r.steps) ? r.steps : []}; apxRefresh(); return; }
  const plan = lvPlan(m, r.rows);
  B.lv = {st:'ok', m, at:Date.now(), plan, total:Number(r.total) || (r.rows || []).length, truncated:!!r.truncated, msg:String(r.message || '').slice(0, 200), sel:new Set(plan.items.filter(x => x.def).map(x => x.key))};
  apxRefresh();
}
function lvApply(){
  const L = B.lv;
  if (!can() || !L || L.st !== 'ok' || !L.sel.size || L.m !== B.month) return;
  const m = L.m, by = new Map(), t = Date.now(), who = me();
  for (const x of L.plan.items) if (L.sel.has(x.key)) { if (!by.has(x.s.id)) by.set(x.s.id, []); by.get(x.s.id).push(x); }
  const recs = []; let n = 0;
  for (const [sid, xs] of by) {
    const id = `${m}|${sid}`, cur = ST.get('sched', id), days = Object.assign({}, cur && cur.days);
    for (const x of xs) { days[x.dd] = x.next; n++; }
    recs.push(Object.assign({}, cur || {id, date:m, sid}, {dept:(cur && cur.dept) || xs[0].dept, days, updatedAt:t, updatedBy:who}));
  }
  ST.saveMany('sched', recs);
  B.lv = {st:'done', m, n, people:by.size};
  toast(`已把 ${n} 天假單帶進班表（${by.size} 人）`);
  render();
}
function lvHTML(){
  const L = B.lv; if (!L) return '';
  const x = `<button type="button" class="btn icon" data-sc="lv-x" aria-label="關閉假單結果">✕</button>`;
  const box = (cls, inner, closable = true) => `<div class="sc-ap sc-apx-box${cls ? ' ' + cls : ''}" role="region" aria-label="Apollo 假單">${inner}${closable ? x : ''}</div>`;
  const head = `<h3 class="sc-ap-h">Apollo 核准的假單：${+L.m.slice(0, 4)} 年 ${+L.m.slice(5)} 月</h3>`;
  if (L.m !== B.month) return box('', `${head}<p>這是 ${+L.m.slice(5)} 月的結果；要看 ${+B.month.slice(5)} 月請再按一次「讀假單」。</p>`);
  if (L.st === 'busy') return box('', `${head}<p role="status" aria-live="polite"><b>讀取中：</b>${esc(L.prog || '')}</p>`, false);
  if (L.st === 'err') return box('need', `${head}<p role="status"><b>${esc(L.message)}</b></p>${L.steps.length ? `<ol>${L.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}`);
  if (L.st === 'done') return box('ok', `${head}<p role="status"><b>✓ 已把 ${L.n} 天假單帶進班表（${L.people} 人）。</b></p><p class="sc-sub">這個月的班表已經送過 Apollo 的話，記得再按一次上面的「送到 Apollo」。</p>`);
  const p = L.plan, wl = {off:'這天班表是例假／休息日／國定假日，請確認', part0:'假單時間不在這天的上班時間裡，請確認'};
  const rows = p.items.map(it => `<tr${it.warn ? ' class="sc-lv-warn"' : ''}><td><input type="checkbox" data-lvk="${esc(it.key)}"${L.sel.has(it.key) ? ' checked' : ''} aria-label="套用 ${esc(it.s.name)} ${md(it.date)}"></td><td>${md(it.date)}</td><td>${esc(it.dept)}</td><td>${esc(it.s.name)}</td><td>${it.forms.map(esc).join('<br>')}</td><td>${esc(dayShort(it.cur))}</td><td><b>${esc(dayShort(it.next))}</b>${it.warn ? `<br><span class="sc-lv-w">${wl[it.warn]}</span>` : ''}</td></tr>`).join('');
  const info = [`Apollo 一共 ${L.total} 張核准的假單（看板的人 ${p.forms} 張）`, p.same ? `班表已經一樣 ${p.same} 天` : '', p.nostaff.length ? `看板找不到的人：${p.nostaff.slice(0, 10).map(esc).join('、')}${p.nostaff.length > 10 ? '…' : ''}` : '', p.skipped.length ? `不需要班表的人略過：${p.skipped.slice(0, 6).map(esc).join('、')}${p.skipped.length > 6 ? '…' : ''}` : ''].filter(Boolean).join('；');
  if (!p.items.length) return box('ok', `${head}<p role="status"><b>${L.total ? '假單都已經在班表上了，不用改。' : '這個月 Apollo 沒有核准的假單。'}</b></p><p class="sc-sub">${info}。${L.truncated ? '<b>假單太多，小幫手只讀到一部分。</b>' : ''}</p>`);
  return box('', `${head}<p role="status"><b>要改 ${p.items.length} 天</b>：${info}。${L.truncated ? '<b>假單太多，小幫手只讀到一部分。</b>' : ''}</p>
    <p class="sc-sub">勾選的才會改看板班表；黃底的請先確認（預設沒勾）。整天請假改成「請假」，只請幾個小時的保留原本的班、記請假時數。改了之後記得再送一次 Apollo 班表。</p>
    <div class="sc-ap-tw sc-lv-tw"><table class="sc-ap-t"><thead><tr><th scope="col">套用</th><th scope="col">日期</th><th scope="col">部門</th><th scope="col">姓名</th><th scope="col">Apollo 假單</th><th scope="col">看板現在</th><th scope="col">套用後</th></tr></thead><tbody>${rows}</tbody></table></div>
    <div class="sc-ap-btns"><button class="btn primary" type="button" data-sc="lv-apply"${L.sel.size ? '' : ' disabled'}>套用勾選的（${L.sel.size} 天）</button><button class="btn" type="button" data-sc="lv-all">全選（黃底不勾）</button><button class="btn" type="button" data-sc="lv-none">全不選</button></div>`);
}
/** 打卡對照：看板班表 vs Apollo 上下班打卡，差 1 小時以上、沒打卡、沒排班卻打卡的列出來 */
function pcCompare(m, rows, from, to){
  const match = staffMatcher(), sk = skipSet(), sl = staffSkip(), punch = new Map(), nostaff = new Map();
  for (const x of (Array.isArray(rows) ? rows : []).slice(0, 20000)) {
    if (!x || typeof x !== 'object' || !SC.isDate(x.date) || x.date < from || x.date > to) continue;
    const s = match(x.no, x.name);
    if (!s) { if (!skipHit(sl, x.no, x.name)) nostaff.set(String(x.no || x.name), `${String(x.name || '')}${x.no ? `（${x.no}）` : ''}`); continue; }   // 不匯入名單的人不列
    const k = s.id + '|' + x.date, o = punch.get(k) || {in:'', out:'', a:NaN, b:NaN};
    const tin = String(x.in || '').slice(0, 5), tout = String(x.out || '').slice(0, 5);
    let a = Date.parse(x.inAt || ''), b = Date.parse(x.outAt || '');
    if (!isFinite(a) && /^\d\d:\d\d$/.test(tin)) a = tsOf(`${x.date} ${tin}`);
    if (!isFinite(b) && /^\d\d:\d\d$/.test(tout)) { b = tsOf(`${x.date} ${tout}`); if (isFinite(a) && b <= a) b += 86400000; }
    if (tin && (!o.in || tin < o.in)) { o.in = tin; o.a = a; }
    if (tout && (!o.out || isFinite(b) && !(b <= o.b))) { o.out = tout; o.b = b; }
    punch.set(k, o);
  }
  const issues = [], people = new Set(), unsched = []; let checked = 0;
  const dates = []; for (let date = from; date <= to; date = SC.addDays(date, 1)) dates.push(date);
  const list = staffAll().filter(s => needSched(s) || monthRecs(m).some(r => r.sid === s.id));
  for (const s of list) {
    const rec = ST.get('sched', `${m}|${s.id}`), dept = (rec && rec.dept) || s.dept || NO_DEPT;
    if (sk.has(dept) || s.nosched) continue;
    const days = daysOf(m, s.id);
    if (!dates.some(date => days[date.slice(8)])) {   // 這段期間班表整個還沒排：不一天一天列，合併成一行
      const n = dates.filter(date => { const p = punch.get(s.id + '|' + date); return p && (p.in || p.out); }).length;
      if (n) { unsched.push({s, dept, n}); people.add(s.id); }
      continue;
    }
    for (const date of dates) {
      const d = days[date.slice(8)] || null, p = punch.get(s.id + '|' + date) || null, has = p && (p.in || p.out);
      const add = why => issues.push({date, dept, s, d, p, why});
      if (has) people.add(s.id);
      if (d && d.k === 'w' && d.s && d.e) {
        if (d.lv && d.lv >= SC.hoursOf(d)) { if (has) add('整天請假，有打卡'); continue; }
        checked++;
        if (!has) { add('有排班，沒有打卡'); continue; }
        if (!p.in) { add('沒有上班卡'); continue; }
        if (!p.out) { add('沒有下班卡'); continue; }
        const act = (p.b - p.a) / 60000, plan = SC.spanMins(d) - (d.lv || 0) * 60;
        if (isFinite(act) && act > 0 && Math.abs(act - plan) >= 60) add(`實際 ${fmtH(Math.round(act / 6) / 10)} 小時，比班表${act > plan ? '多' : '少'} ${fmtH(Math.round(Math.abs(act - plan) / 6) / 10)} 小時`);
      } else if (has && !(d && SC.timed(d.k))) add(!d ? '班表沒排，有打卡' : `班表是${d.k === 'L' ? (d.lt || '請假') : SC.KIND_LABEL[d.k]}，有打卡`);
    }
  }
  issues.sort((a, b) => a.dept.localeCompare(b.dept, 'zh-Hant') || byNo(a.s, b.s) || (a.date < b.date ? -1 : 1));
  unsched.sort((a, b) => a.dept.localeCompare(b.dept, 'zh-Hant') || byNo(a.s, b.s));
  return {issues, checked, people:people.size, nostaff:[...nostaff.values()], unsched};
}
async function pcRead(){
  if (!can() || apxBusy()) return;
  const m = B.month, id = rid('pc'), from = `${m}-01`, last = SC.dateOf(m, SC.daysIn(m)), y = SC.addDays(todayStr(), -1), to = last < y ? last : y;
  if (to < from) { B.pc = {st:'err', m, message:`${+m.slice(5)} 月還沒開始，沒有打卡可以對照。`, steps:[]}; apxOpen(); apxRefresh(); return; }
  B.pc = {st:'busy', id, m, prog:'找小幫手…'}; apxOpen(); apxRefresh();
  const mine = () => B.pc && B.pc.id === id;
  const r = await ap19Call({id, t:'punches', from, to}, 4, t => { if (mine()) { B.pc.prog = t; apxRefresh(); } });
  if (!mine()) return;
  if (!r.ok || r.stage !== 'punches') { B.pc = {st:'err', m, message:r.message || '讀打卡沒有成功', steps:Array.isArray(r.steps) ? r.steps : []}; apxRefresh(); return; }
  B.pc = Object.assign({st:'ok', m, from, to, at:Date.now(), total:Number(r.total) || (r.rows || []).length, truncated:!!r.truncated}, pcCompare(m, r.rows, from, to));
  apxRefresh();
}
const pTxt = p => p ? `${p.in || '—'}–${p.out || '—'}` : '—';
function pcCsv(){
  const P = B.pc; if (!P || P.st !== 'ok') return;
  const rows = [['日期', '部門', '員工編號', '姓名', '班表', '上班卡', '下班卡', '說明']].concat(P.issues.map(x => [x.date, x.dept, x.s.no || '', x.s.name, dayShort(x.d), x.p ? x.p.in : '', x.p ? x.p.out : '', x.why]))
    .concat((P.unsched || []).map(x => [`${P.from}～${P.to}`, x.dept, x.s.no || '', x.s.name, '未排', '', '', `這段期間班表還沒排，有打卡 ${x.n} 天`]));
  download(`打卡對照_${P.from}_${P.to}.csv`, csv(rows));
  toast(`已匯出 ${rows.length - 1} 筆打卡對照`);
}
function pcHTML(){
  const P = B.pc; if (!P) return '';
  const x = `<button type="button" class="btn icon" data-sc="pc-x" aria-label="關閉打卡對照">✕</button>`;
  const box = (cls, inner, closable = true) => `<div class="sc-ap sc-apx-box${cls ? ' ' + cls : ''}" role="region" aria-label="打卡對照">${inner}${closable ? x : ''}</div>`;
  const head = `<h3 class="sc-ap-h">打卡對照：${P.from ? `${md(P.from)}–${md(P.to)}` : `${+P.m.slice(5)} 月`}</h3>`;
  if (P.m !== B.month) return box('', `${head}<p>這是 ${+P.m.slice(5)} 月的結果；要看 ${+B.month.slice(5)} 月請再按一次「對照打卡」。</p>`);
  if (P.st === 'busy') return box('', `${head}<p role="status" aria-live="polite"><b>讀取中：</b>${esc(P.prog || '')}</p>`, false);
  if (P.st === 'err') return box('need', `${head}<p role="status"><b>${esc(P.message)}</b></p>${P.steps.length ? `<ol>${P.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}`);
  const info = `對照 ${P.checked} 個上班天、${P.people} 人有打卡紀錄${P.nostaff.length ? `；Apollo 有打卡、看板找不到的人：${P.nostaff.slice(0, 10).map(esc).join('、')}${P.nostaff.length > 10 ? '…' : ''}` : ''}${P.truncated ? '；<b>打卡太多，小幫手只讀到一部分</b>' : ''}`;
  const un = P.unsched || [];
  const unLine = un.length ? `<p><b>這段期間班表還沒排、但有打卡的 ${un.length} 人</b>（等部門排好班再對照）：${un.slice(0, 40).map(x => `${esc(x.s.name)}（${esc(x.dept)}，${x.n} 天）`).join('、')}${un.length > 40 ? '…' : ''}</p>` : '';
  if (!P.issues.length) return box(un.length && !P.checked ? '' : 'ok', `${head}<p role="status"><b>${P.checked ? '✓ 有排班的天，打卡和班表都對得上' : '這段期間看板還沒有排好的班，沒辦法對照打卡'}</b>${P.checked ? '（差不到 1 小時）' : ''}。</p>${unLine}<p class="sc-sub">${info}。</p>${un.length ? '<div class="sc-ap-btns"><button class="btn" type="button" data-sc="pc-csv">下載 CSV</button></div>' : ''}`);
  const shown = P.issues.slice(0, 400);
  const rows = shown.map(i => `<tr><td>${md(i.date)}</td><td>${esc(i.dept)}</td><td>${esc(i.s.name)}</td><td>${esc(dayShort(i.d))}</td><td>${esc(pTxt(i.p))}</td><td>${esc(i.why)}</td></tr>`).join('');
  return box('need', `${head}<p role="status"><b>有 ${P.issues.length} 筆要看一下</b>：${info}。</p>${unLine}
    <p class="sc-sub">實際工時＝下班卡－上班卡（含休息），和班表的上下班時間差 1 小時以上才列；公差不比；請幾個小時假的會扣掉。打卡只用來對照，不會存。</p>
    <div class="sc-ap-tw"><table class="sc-ap-t"><thead><tr><th scope="col">日期</th><th scope="col">部門</th><th scope="col">姓名</th><th scope="col">班表</th><th scope="col">打卡</th><th scope="col">說明</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${P.issues.length > shown.length ? `<p class="sc-sub">只列前 ${shown.length} 筆，全部請下載 CSV。</p>` : ''}
    <div class="sc-ap-btns"><button class="btn" type="button" data-sc="pc-csv">下載 CSV</button></div>`);
}
function renderApx(){
  const el = document.getElementById('sc-apx'), c = can(), mm = +B.month.slice(5), busy = apxBusy();
  el.querySelector('.sc-sum').textContent = `Apollo 假單、打卡對照（${mm} 月）`;
  document.getElementById('sc-apx-body').innerHTML = `${hint('sc-apx', '從 Apollo 讀這個月核准的假單、上下班打卡，和看板班表對照。', '要用裝了 104 小幫手 1.9.0 以上的 Chrome，並在同一個 Chrome 登入 Apollo；只讀 Apollo，不會改 Apollo。假單不會自動蓋掉班表：列出來讓你勾選，按「套用勾選的」才改看板班表，改了要再送一次 Apollo 班表。打卡只到昨天，列出沒打卡、和班表差 1 小時以上、沒排班卻有打卡的人，不存打卡紀錄。')}
    ${c ? `<div class="sc-ap-btns"><button class="btn" type="button" data-sc="lv-read"${busy ? ' disabled' : ''}>讀 ${mm} 月核准的假單</button><button class="btn" type="button" data-sc="pc-read"${busy ? ' disabled' : ''}>對照 ${mm} 月打卡</button></div>` : '<p class="sc-sub">你沒有「班表管理」權限，不能從 Apollo 讀。</p>'}
    ${c ? lvHTML() + pcHTML() : ''}`;
}

/* ---------- 送到 Apollo ----------
 * 看板 → 這個瀏覽器裡的小幫手（104小幫手擴充功能的 apolloBridge.js，window.postMessage）→ 小幫手在使用者已登入的 Apollo 分頁
 * 照 Apollo「班表匯入」做「產生資料」（只檢查）→「確認完成」（寫入）→ 結果回來。檔案就是上面的 apolloBlob，不另寫格式。
 * B.ap = { st: empty|ping|confirm|busy|done, d: apolloData(), ext: 小幫手回應, mode: check|import, id, prog, r: 結果, at }
 * 匯入成功記在月設定 `YYYY-MM|_m`.ap（最近 5 次 {at, by, dept, n, people}）。 */
const AP = {wait:{}, prog:{}};
window.addEventListener('message', e => {
  if (e.source !== window || e.origin !== location.origin || !e.data || e.data.cdApolloExt !== 1) return;
  const d = e.data;
  if (d.t === 'progress') {
    if (AP.prog[d.id]) AP.prog[d.id](String(d.text || ''));
    else if (B.ap && B.ap.st === 'busy' && B.ap.id === d.id) { B.ap.prog = String(d.text || ''); apRefresh(); }
    else if (B.apSt && B.apSt.st === 'busy' && B.apSt.id === d.id) { B.apSt.prog = String(d.text || ''); staffRefresh(); }
    return;
  }
  const fn = AP.wait[d.id];
  if (fn) { delete AP.wait[d.id]; fn(d.r || null); }
});
function extCall(msg, ms, onProg){
  return new Promise(res => {
    const id = msg.id || rid('ap');
    if (onProg) AP.prog[id] = onProg;
    const timer = setTimeout(() => { delete AP.wait[id]; delete AP.prog[id]; res(undefined); }, ms);   // undefined＝沒有回應（沒裝小幫手、或小幫手卡住）
    AP.wait[id] = r => { clearTimeout(timer); delete AP.prog[id]; res(r); };
    window.postMessage(Object.assign({cdApollo:1}, msg, {id}), location.origin);
  });
}
function apRefresh(){ const el = document.getElementById('sc-top'); if (el) keep(el, renderTop); }
const b64Of = blob => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
const apBusy = () => !!B.ap && (B.ap.st === 'busy' || B.ap.st === 'shchk');
async function openApollo(force){
  const d = apolloData();
  B.expMsg = '';
  if (!d.rows.length) { B.ap = {st:'empty', d}; render(); return; }
  B.ap = {st:'ping', d}; render();
  const pong = await extCall({t:'ping'}, 1500);
  if (!B.ap || B.ap.d !== d) return;
  const ext = pong && pong.ok ? pong : null;
  B.ap = {st:'confirm', d, ext, extErr:pong && !pong.ok ? pong : null};
  if (ext && verN(ext.version) >= verN(AP19) && d.rows.some(r => r[4])) {   // 小幫手 1.9.0：先對照 Apollo 每個人的適用班次
    const c = B.shChk;
    if (!force && c && Date.now() - c.at < 30 * 60000) B.ap.sh = shCheck(d, c.res, c.at);
    else {
      const id = rid('sh');
      Object.assign(B.ap, {st:'shchk', shId:id, prog:'小幫手在 Apollo 讀每個人的適用班別（人多時要 10–30 秒）…'}); render();
      const r = await extCall({id, t:'shifts', keep:true}, 3 * 60000, t => { if (B.ap && B.ap.shId === id) { B.ap.prog = t; apRefresh(); } });
      if (r && r.ok && r.stage === 'shifts') B.shChk = {at:Date.now(), res:r};
      if (!B.ap || B.ap.shId !== id) return;
      B.ap.st = 'confirm';
      B.ap.sh = r && r.ok && r.stage === 'shifts' ? shCheck(d, r, B.shChk.at)
        : {err:r === undefined ? '小幫手 3 分鐘沒有回應。' : (r && r.message) || '小幫手的回應看不懂。', steps:r && Array.isArray(r.steps) ? r.steps : []};
    }
  }
  render();
  const b = document.querySelector('#sc-top [data-sc="ap-go"]') || document.querySelector('#sc-top .sc-ap');
  if (b) b.focus();
}
/* v134（2027-01-01，使用者：「班表推送到阿波羅這個過程太久了」）：照人分批送，一批最多 AP_CHUNK 筆，一個人不會拆成兩批；看得到進度，
 * 有錯的人跳過、其他人照常匯入；中途停下來時，已經匯入的留著，可以「接著送剩下的」。小幫手 1.14.1 以前也適用（只是每批要重開 Apollo 分頁）。 */
const AP_CHUNK = 100, AP_WAIT = 110000, AP_WAIT15 = 250000;   // 小幫手 1.15.0 自己每一步 90 秒會停（開分頁＋檢查＋寫入最多約 4 分鐘），一定會回；以前的卡住就不會回
/** idx（第幾筆）照人分批 → [[第幾筆…], …] */
function apBatches(d, idx){
  const by = new Map(), out = [];
  for (const i of idx) { const k = d.rows[i][0]; if (!by.has(k)) by.set(k, []); by.get(k).push(i); }
  for (const one of by.values()) { const last = out[out.length - 1]; if (last && last.length + one.length <= AP_CHUNK) last.push(...one); else out.push(one.slice()); }
  return out;
}
const apPeople = (d, idx) => new Set(idx.map(i => d.rows[i][0])).size;
/** 送一批給小幫手；沒有回應也整理成同樣的格式 */
async function apSend(d, idx, mode, part, keep, onProg, ver){
  try {
    const rows = idx.map(i => d.rows[i]), b64 = await b64Of(await apolloBlob(rows));
    const r = await extCall({id:rid('ap'), t:'import', mode, keep, file:{name:apolloName(d), b64}, expect:{n:rows.length, people:apPeople(d, idx), month:d.m, dept:d.dept, part}}, verN(ver) >= verN('1.15.0') ? AP_WAIT15 : AP_WAIT, onProg);
    if (r === undefined) return {ok:false, need:'timeout', message:'小幫手一直沒有回應，先停下來', steps:['把 Apollo 的分頁關掉，等 5 分鐘（小幫手會自己恢復），再按「接著送」；急的話，到 Chrome 的「擴充功能」把 104 小幫手按「重新載入」，再重新整理這一頁。', '同一份再送一次，只會用一樣的內容蓋過去，不會重複。']};
    return r || {ok:false, need:'odd', message:'小幫手的回應看不懂', steps:['重新整理這個頁面再按一次。']};
  } catch (err) {
    return {ok:false, need:'error', message:'產生匯入檔失敗：' + (err && err.message || err), steps:['要連網路載入 Excel 產生程式，請稍後再試。']};
  }
}
/** rest＝接著送上次沒送完的 */
async function sendApollo(mode, rest){
  const a = B.ap;
  if (!a || !a.d || a.st === 'busy' || !can()) return;
  const d = a.d, id = rid('ap'), t0 = Date.now(), all = d.rows.map((x, i) => i);
  const done = rest && a.r && a.r.done ? a.r.done.slice() : [], todo = rest && a.r && a.r.left && a.r.left.length ? a.r.left : all;
  const people = apPeople(d, all), mine = () => B.ap && B.ap.id === id;
  B.ap = {st:'busy', d, ext:a.ext, mode, id, prog:'產生匯入檔…', pct:0}; render();
  const prog = (t, pct) => { if (mine()) { B.ap.prog = t; B.ap.pct = pct; apRefresh(); } };
  let r;
  if (mode === 'check') r = await apSend(d, all, 'check', '', false, t => prog(t, 0), a.ext && a.ext.version);
  else {
    const queue = apBatches(d, todo), total = queue.length, first = done.length, errors = [], wrong = [];
    let bad = null, sum = 0;
    for (let b = 0; b < queue.length && !bad; b++) {
      let idx = queue[b];
      while (idx.length && !bad) {
        const have = apPeople(d, done), say = t => prog(`${people > 1 ? `已匯入 ${have}／${people} 人，` : ''}${total > 1 ? `第 ${b + 1}／${total} 批：` : ''}${t}`, done.length / all.length);
        say('產生匯入檔…');
        const x = await apSend(d, idx, 'import', total > 1 ? `${b + 1}/${total}` : '', b < total - 1, say, a.ext && a.ext.version);
        if (!mine()) return;
        if (x.ok && x.stage === 'imported') { done.push(...idx); idx = []; }
        else if (x.stage === 'errors' && Array.isArray(x.errors)) {   // 第幾筆換成整份的第幾筆；有錯的人拿掉，同一批其他人再送一次
          const map = x.errors.map(([no, why]) => { const k = parseInt(no, 10); return [k >= 1 && idx[k - 1] !== undefined ? String(idx[k - 1] + 1) : '', why]; });
          const who = new Set(map.filter(([no]) => no).map(([no]) => d.rows[no - 1][0]));
          errors.push(...map); sum += Number(x.total) || map.length;
          if (!who.size || map.some(([no]) => !no)) { bad = x; break; }   // 整份檔案的問題：不用再試
          wrong.push(...idx.filter(i => who.has(d.rows[i][0])));
          idx = idx.filter(i => !who.has(d.rows[i][0]));
        } else bad = x;
      }
    }
    const got = new Set(done.concat(wrong)), left = all.filter(i => !got.has(i)), n = done.length, p = apPeople(d, done), q = apPeople(d, wrong), secs = Math.max(1, Math.round((Date.now() - t0) / 1000));
    const part = n ? `已匯入 ${n} 筆（${p} 人）` : '';
    if (errors.length) r = {ok:false, stage:'errors', errors, total:sum, message:n ? `Apollo ${part}；${q} 人有錯，沒有匯入` : `Apollo 檢查有 ${sum} 個錯誤，整批都沒有匯入`};
    else if (bad) r = Object.assign({}, bad, {ok:false, part});
    else r = {ok:true, stage:'imported', n, people:p, message:`Apollo ${part}`};
    Object.assign(r, {done, left, secs});
    if (errors.length && bad && bad.stage !== 'errors') r.stop = bad.message;
    if (n > first) {
      const prev = Array.isArray(monthCfg(d.m).ap) ? monthCfg(d.m).ap : [];
      saveMonthCfg({ap:prev.slice(-4).concat([{at:Date.now(), by:me(), dept:d.dept || '', n:n - first, people:p}])}, d.m);
    }
    if (r.ok) toast(r.message);
  }
  if (!mine()) return;
  B.ap = {st:'done', d, ext:a.ext, mode, id, r, at:Date.now()};
  render();
  const h = document.querySelector('#sc-top .sc-ap-h');
  if (h) h.focus();
}
/** 適用班次對照：班表每一筆的班次代碼要在 Apollo 這個人的 codes 裡（不在＝Apollo 會回「非人員適用班次」這個人不匯入）
 *  回 { at, bad:[{no,name,code,group,fix:[含這個班次的班別],days}], missing:[工號 Apollo 沒有], noCode:[Apollo 沒有的班次代碼], unsure:[read:false／known:false 的人] } */
function shCheck(d, res, at){
  const people = new Map((Array.isArray(res.people) ? res.people : []).map(p => [String(p && p.no || '').trim(), p]));
  const all = new Set((Array.isArray(res.codes) ? res.codes : []).map(c => String(c && c.code || '').trim()).filter(Boolean));
  const groups = Array.isArray(res.groups) ? res.groups : [];
  const bad = new Map(), missing = new Map(), noCode = new Map(), unsure = new Map();
  const add = (map, k, o, day) => { if (!map.has(k)) map.set(k, Object.assign({days:[]}, o)); map.get(k).days.push(day); };
  for (const r of d.rows) {
    const code = String(r[4] || '').trim(); if (!code) continue;
    const no = String(r[0]).trim(), p = people.get(no), day = md(r[2]);
    if (all.size && !all.has(code)) { add(noCode, code, {code}, day); continue; }
    if (!p) { add(missing, no, {no, name:r[1]}, day); continue; }
    if (p.read === false || p.known === false) { add(unsure, no, {no, name:r[1], why:p.read === false ? '小幫手讀不到這個人的資料' : `適用班別「${p.group || '空白'}」對不到 Apollo 的班別`}, day); continue; }
    const codes = Array.isArray(p.codes) ? p.codes.map(x => String(x).trim()) : [];
    if (!codes.includes(code)) add(bad, no + '|' + code, {no, name:r[1], code, group:String(p.group || ''), fix:groups.filter(g => g && Array.isArray(g.codes) && g.codes.map(String).includes(code)).map(g => String(g.name || g.code || '')).filter(Boolean)}, day);
  }
  return {at, bad:[...bad.values()], missing:[...missing.values()], noCode:[...noCode.values()], unsure:[...unsure.values()], msg:String(res.message || '').slice(0, 200)};
}
const daysTxt = days => `${days.length} 天（${days.slice(0, 8).join('、')}${days.length > 8 ? '…' : ''}）`;
function shHTML(sh){
  if (!sh) return '';
  const re = `<button class="btn" type="button" data-sc="ap-shre">再檢查一次</button>`;
  if (sh.err) return `<div class="sc-shchk need"><p><b>沒有先對照適用班次：</b>${esc(sh.err)}</p>${sh.steps && sh.steps.length ? `<ol>${sh.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}<p class="sc-sub">還是可以送出，Apollo 自己也會檢查。</p>${re}</div>`;
  const ago = `（${when(sh.at)} 讀的 Apollo 資料）`;
  const n = sh.bad.length + sh.missing.length + sh.noCode.length;
  const unsure = sh.unsure.length ? `<details class="sc-ap-more"><summary>無法確認 ${sh.unsure.length} 人（不擋送出）</summary><ul>${sh.unsure.map(x => `<li><b>${esc(x.name)}</b>（${esc(x.no)}）：${esc(x.why)}・${daysTxt(x.days)}</li>`).join('')}</ul></details>` : '';
  if (!n) return `<div class="sc-shchk"><p class="sc-shok">✓ 已對照 Apollo 適用班次：每個人排的班次都能用${ago}。</p>${unsure}</div>`;
  const items = sh.bad.map(x => `<li><b>${esc(x.name)}</b>（${esc(x.no)}）：班次 <b>${esc(x.code)}</b> 是「非人員適用班次」・${daysTxt(x.days)}<br><span class="sc-sub">他現在的適用班別：${esc(x.group || '空白')}；含 ${esc(x.code)} 的班別：${x.fix.length ? x.fix.map(esc).join('、') : '（沒有班別含這個班次）'}</span></li>`)
    .concat(sh.missing.map(x => `<li><b>${esc(x.name)}</b>（${esc(x.no)}）：Apollo 在職名單沒有這個工號（送出會出現「工號不存在」）・${daysTxt(x.days)}</li>`))
    .concat(sh.noCode.map(x => `<li>班次代碼 <b>${esc(x.code)}</b> Apollo 沒有（送出會出現「班次代碼錯誤」）・${daysTxt(x.days)}</li>`));
  const fix = [];
  if (sh.bad.length) fix.push('非人員適用班次：到 Apollo 人員基本資料把適用班別加上含這個班次的班別；或在看板把這幾天改成他能用的班次。');
  if (sh.missing.length) fix.push('工號不存在：看板「員工名單」的工號和 Apollo 不一樣，或這個人在 Apollo 已經離職。');
  if (sh.noCode.length) fix.push('班次代碼錯誤：到「班別設定」確認代碼和 Apollo 的班次代碼一模一樣。');
  return `<div class="sc-shchk need"><p><b>先對照 Apollo 適用班次，有 ${n} 個問題</b>${ago}：沒改的話，有問題的人 Apollo 不會匯入，其他人照常匯入。</p><ul class="sc-ap-errs">${items.join('')}</ul><p><b>怎麼改：</b></p><ul>${fix.map(f => `<li>${esc(f)}</li>`).join('')}</ul>${unsure}<p class="sc-sub">在 Apollo 改好後按「再檢查一次」。</p>${re}</div>`;
}
function apCounts(rows){
  const lab = Object.fromEntries(SC.APOLLO_STATUS), n = {};
  for (const r of rows) n[r[3]] = (n[r[3]] || 0) + 1;
  return Object.entries(n).map(([k, v]) => `${esc(lab[k] || k)} ${v}`).join('、');
}
function apLastHTML(){
  const list = monthCfg(B.month).ap, x = Array.isArray(list) && list.length ? list[list.length - 1] : null;
  return x ? `<span class="sc-sub sc-aplast">上次送到 Apollo：${when(x.at)} ${esc(x.by || '')}・${x.dept ? esc(x.dept) : '全部部門'} ${Number(x.n) || 0} 筆</span>` : '';
}
/** Apollo 回的錯誤 [第幾筆, 原因]：第幾筆＝資料的順序（第 1 筆＝Excel 第 2 列，2026-12-02 實測），對回看板的人、日期、班次 */
function apErrRows(d, errors){
  return errors.slice(0, 300).map(([no, why]) => {
    const i = parseInt(no, 10), r = i >= 1 ? d.rows[i - 1] : null;
    return `<tr><td>${esc(no || '—')}</td><td>${r ? `${esc(r[1])} ${md(r[2])}${r[4] ? ' ' + esc(r[4]) : ''}` : ''}</td><td>${esc(why)}</td></tr>`;
  }).join('');
}
/** Apollo 常見錯誤原因 → 怎麼改（看到的字是 Apollo 回的，逗號分開好幾個原因） */
const AP_FIX = [
  [/非人員適用班次|不適用此班次|非人員工作地區群組適用/, '班次代碼 Apollo 有，但沒有開放給這個人：到 Apollo「人員基本資料」把這個人的「適用班別」加上含這個班次的班別；或在看板把這幾天改成他能用的班次（「班別設定」的適用部門也一起調整）。'],
  [/工號不存在/, '看板「員工名單」的工號和 Apollo 不一樣，或這個人在 Apollo 已經離職：改員工名單的工號。'],
  [/班次代碼錯誤|班次代碼不存在/, 'Apollo 沒有這個班次代碼：到「班別設定」確認代碼和 Apollo 的班次代碼一模一樣。'],
  [/重覆日期/, '同一個人同一天有兩筆：看一下這個人是不是在兩個部門都排了班。'],
  [/日期未填寫或格式不符|檔案格式錯誤|範本格式有誤/, '匯入檔格式 Apollo 讀不懂：重新整理看板頁面（拿到最新版）再送一次。'],
  [/無權限|資料權限/, '登入 Apollo 的帳號沒有這個人的權限：請用有權限的帳號，或請 Apollo 管理員開權限。']
];
/** 錯誤依「人＋原因」合併：誰、哪些班次、幾天（列出日期） */
function apErrGroups(d, errors){
  const g = new Map(), whole = [];
  for (const [no, why] of errors) {
    const i = parseInt(no, 10), r = i >= 1 ? d.rows[i - 1] : null;
    if (!r) { whole.push(why); continue; }
    for (const one of String(why).split(/[,，]/).map(x => x.trim()).filter(Boolean)) {
      const k = r[0] + '|' + one;
      if (!g.has(k)) g.set(k, {name:r[1], no:r[0], why:one, codes:new Set(), days:[]});
      const x = g.get(k); x.days.push(md(r[2])); if (r[4]) x.codes.add(r[4]);
    }
  }
  const fixes = new Set();
  const items = [...g.values()].map(x => {
    const fx = AP_FIX.find(([re]) => re.test(x.why)); if (fx) fixes.add(fx[1]);
    return `<li><b>${esc(x.name)}</b>（${esc(x.no)}）：${esc(x.why)}${x.codes.size ? `・班次 ${[...x.codes].map(esc).join('、')}` : ''}・${x.days.length} 天（${x.days.slice(0, 10).join('、')}${x.days.length > 10 ? '…' : ''}）</li>`;
  }).concat(whole.map(w => { const fx = AP_FIX.find(([re]) => re.test(w)); if (fx) fixes.add(fx[1]); return `<li><b>整份檔案</b>：${esc(w)}</li>`; }));
  return {items, fixes:[...fixes]};
}
function apHTML(){
  const a = B.ap, d = a.d, mm = `${+d.m.slice(0, 4)} 年 ${+d.m.slice(5)} 月`, scope = d.dept ? esc(d.dept) : '全部部門';
  const x = `<button type="button" class="btn icon" data-sc="ap-close" aria-label="關閉送到 Apollo">✕</button>`;
  const box = (cls, inner, closable = true) => `<div class="sc-ap${cls ? ' ' + cls : ''}" role="region" aria-label="送到 Apollo">${inner}${closable ? x : ''}</div>`;
  const head = `<h3 class="sc-ap-h" tabindex="-1">送到 Apollo：${mm}・${scope}</h3>`;
  if (a.st === 'empty') return box('', `${head}<p><b>沒有可以送到 Apollo 的班表。</b></p>${warnList(d.warn)}`);
  if (a.st === 'ping') return box('', `${head}<p role="status">正在找這個瀏覽器裡的小幫手…</p>`, false);
  const sum = `<p>要匯入 <b>${d.rows.length} 筆</b>（${d.people} 人）：${apCounts(d.rows)}。</p>`;
  if (a.st === 'shchk') return box('', `${head}${sum}<p role="status" aria-live="polite"><b>先對照 Apollo 適用班次：</b>${esc(a.prog || '')}</p>`);
  const note = `<p class="sc-ap-note">Apollo 會以這份為準：同一個人同一天已經有的班會被蓋掉；沒填的日子、照設定不匯出的請假不會送，Apollo 原本的班會留著。有錯的人不會匯入，其他人照常匯入。</p>`;
  const goBtns = `<div class="sc-ap-btns"><button class="btn primary" type="button" data-sc="ap-go">確認送出，匯入 Apollo</button><button class="btn" type="button" data-sc="ap-check">只檢查，不匯入</button><button class="btn" type="button" data-sc="ap-close">取消</button></div>`;
  if (a.st === 'confirm') {
    if (!a.ext) {
      const e = a.extErr;
      const steps = e && e.steps && e.steps.length ? e.steps : ['用裝了「起士公爵 104 小幫手」1.5.0 以上的 Chrome 打開看板（小幫手剛裝或剛更新，要重新整理這一頁）。', '在同一個 Chrome 登入 Apollo。', '再按一次「送到 Apollo」。'];
      return box('need', `${head}${sum}<p><b>${e && e.message ? esc(e.message) : '這個瀏覽器找不到小幫手，沒辦法直接送到 Apollo。'}</b></p><ol>${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol><p class="sc-sub">也可以按「匯出 ▾」→「Apollo 匯入檔」，到 Apollo 的 Attendance →「班表匯入」手動匯入。</p>`);
    }
    const ext = a.ext, lg = ext.login === 'ok' ? `Apollo ${when(ext.loginAt)} 確認有登入` : ext.login === 'logged_out' ? 'Apollo 上次發現沒有登入（送出時會打開 Apollo 讓你登入）' : 'Apollo 登入狀態還不確定（沒登入時會打開 Apollo 讓你登入）';
    return box(a.sh && !a.sh.err && (a.sh.bad.length || a.sh.missing.length || a.sh.noCode.length) ? 'need' : '', `${head}${sum}${warnList(d.warn)}${shHTML(a.sh)}${note}<p class="sc-sub">小幫手 ${esc(ext.version || '')} 已連上・${lg}${ext.busy ? '・正在送另一份' : ''}${verN(ext.version) < verN(AP19) ? '・小幫手更新到 1.9.0 後，送出前會先對照每個人的適用班次' : ''}。</p>${goBtns}`);
  }
  if (a.st === 'busy') return box('', `${head}${sum}<p role="status" aria-live="polite"><b>${a.mode === 'check' ? '檢查中' : '送出中'}：</b>${esc(a.prog || '')}</p>${a.mode === 'check' ? '' : `<div class="sc-ap-bar" role="progressbar" aria-label="匯入進度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round((a.pct || 0) * 100)}"><i style="width:${Math.max(3, Math.round((a.pct || 0) * 100))}%"></i></div>`}<p class="sc-sub">請不要關掉這個頁面和小幫手打開的 Apollo 分頁。</p>`, false);
  const r = a.r || {}, t = when(a.at) + (r.secs ? `，花了 ${r.secs} 秒` : '');
  const nLeft = r.left && r.left.length && r.done ? apPeople(d, r.left) : 0, rest = nLeft && (r.done.length || ['slow', 'uncertain', 'timeout'].includes(r.need)) ? `<button class="btn primary" type="button" data-sc="ap-rest">接著送${r.done.length ? '剩下的' : ''} ${nLeft} 人</button>` : '';
  if (r.ok && r.stage === 'imported') return box('ok', `${head}<p role="status"><b>✓ ${esc(r.message)}</b>（${t}）</p><p class="sc-sub">可以到 Apollo「個人班表」或報表中心抽查幾個人。部門之後再改班表，要再送一次。</p>`);
  if (r.ok && r.stage === 'checked') {
    const sample = (r.sample || []).map(s => `<tr>${s.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('');
    return box('', `${head}<p role="status"><b>${esc(r.message)}</b>（${t}）</p>${r.support && r.support.length ? `<p>會覆蓋的支援班次：${r.support.map(esc).join('、')}（送出時小幫手會停下來，不自動覆蓋）</p>` : ''}${sample ? `<p class="sc-sub">Apollo 讀到的前幾筆：</p><div class="sc-ap-tw"><table class="sc-ap-t"><thead><tr><th>工號</th><th>姓名</th><th>日期</th><th>狀態</th><th>班次</th><th>上班</th><th>下班</th></tr></thead><tbody>${sample}</tbody></table></div>` : ''}${note}${goBtns}`);
  }
  if (r.stage === 'errors') {
    const errs = r.errors || [], g = apErrGroups(d, errs);
    const more = (r.total || 0) > errs.length ? `<p class="sc-sub">Apollo 一共回了 ${r.total} 個錯誤，這裡只整理前 ${errs.length} 個。</p>` : '';
    return box('need', `${head}<p role="status"><b>${esc(r.message)}</b>（${t}）</p><ul class="sc-ap-errs">${g.items.join('')}</ul>${g.fixes.length ? `<p><b>怎麼改：</b></p><ul>${g.fixes.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}${more}<details class="sc-ap-more"><summary>每一筆的錯誤（${errs.length} 筆）</summary><div class="sc-ap-tw"><table class="sc-ap-t"><thead><tr><th>Apollo 第幾筆</th><th>看板對照</th><th>原因</th></tr></thead><tbody>${apErrRows(d, errs)}</tbody></table></div></details>${nLeft ? `<p>${r.stop ? esc(r.stop) + '；' : ''}還有 ${nLeft} 人還沒送。</p>` : ''}<p class="sc-sub">改好後再按一次「送到 Apollo」（可以先按「只檢查，不匯入」）。</p><div class="sc-ap-btns">${rest}<button class="btn" type="button" data-sc="ap-open">再送一次</button></div>`);
  }
  const steps = r.steps || [];
  return box('need', `${head}<p role="status"><b>${esc(r.message || '沒有完成')}</b>（${t}）</p>${r.part ? `<p>${esc(r.part)}，還有 ${nLeft} 人沒送。</p>` : ''}${steps.length ? `<p>請你：</p><ol>${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}<div class="sc-ap-btns">${rest}<button class="btn" type="button" data-sc="ap-open">${rest ? '重新開始' : '再試一次'}</button></div>`);
}
function csv(rows){ return '﻿' + rows.map(r => r.map(v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n'); }
function download(name, text){
  const a = document.createElement('a'), url = URL.createObjectURL(new Blob([text], {type:'text/csv;charset=utf-8'}));
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function exportList(){
  const names = B.dept ? [B.dept] : deptNames().concat(staffAll().some(s => needSched(s) && !s.dept) ? [NO_DEPT] : []);
  const all = names.flatMap(n => staffOfDept(n, B.month).map(s => ({s, dept:n})));
  // 員工資料的部門和班表記的部門不一樣時（例如員工「東橋」、班表「永康東橋」），兩個部門都會算到他：只留一次，以班表記的部門為準（不然 Apollo 會回「重覆日期」）
  const pick = new Map();
  for (const x of all) { const prev = pick.get(x.s.id), rec = ST.get('sched', `${B.month}|${x.s.id}`); if (!prev || (rec && rec.dept === x.dept && prev.dept !== rec.dept)) pick.set(x.s.id, x); }
  return all.filter(x => pick.get(x.s.id) === x);
}
const hDec = t => t ? fmtH(Math.round((+t.slice(0, 2) + +t.slice(3, 5) / 60) * 100) / 100) : '';
function exportDetail(){
  const m = B.month, rows = [['員工編號', '姓名', '部門', '日期', '星期', '類別', '班別代碼', '上班時間', '下班時間', '休息時數', '班表時數', '公差時數', '加班時數', '假別', '請假時數', '備註']];
  let n = 0;
  for (const {s, dept} of exportList()) {
    const days = daysOf(m, s.id);
    for (const dd of SC.ddList(m)) {
      const d = days[dd], date = SC.dateOf(m, dd);
      if (!d) continue;
      n++;
      const h = SC.hoursOf(d), inW = d.k === 'w' ? Math.min(d.bt || 0, h) : 0, bt = d.k === 'B' ? h : inW;   // 上班中的公差從班表移到公差
      rows.push([s.no || '', s.name, dept, date.replace(/-/g, '/'), SC.WD[SC.wday(date)], SC.KIND_LABEL[d.k], d.c || '', d.s || '', d.e || '', SC.timed(d.k) ? fmtH(d.b || 0) : '', d.k === 'w' ? fmtH(Math.round((h - inW) * 100) / 100) : '', bt ? fmtH(bt) : '', d.ot ? fmtH(d.ot) : '', d.lt || '', d.lv ? fmtH(d.lv) : '', d.n || '']);
    }
  }
  if (!n) { toast('這個月還沒有任何班表可以匯出'); return; }
  download(`班表明細_${m}${B.dept ? '_' + B.dept : ''}.csv`, csv(rows));
  const missing = exportList().filter(x => !x.s.no).length;
  toast(`已匯出 ${n} 筆${missing ? `；有 ${missing} 位沒有員工編號，匯入 Apollo 前請補上` : ''}`);
}
function exportMatrix(){   // 跟原本的 Excel 班表一樣一個人好幾列（班別、上班、下班、休息、班表時數、公差時數、補/特休、加班、班表＋公差、實際工時），時間用小數（7.5＝7:30）
  const m = B.month, dds = SC.ddList(m), mc = monthCfg(m), hs = new Set(mc.hol || []);
  const spDay = dd => spOf(m).filter(x => x.d === dd).map(x => x.t).concat(hs.has(dd) ? ['國定假日'] : []).join('、');
  const rows = [[`${+m.slice(0, 4)} 年 ${+m.slice(5)} 月班表${B.dept && targetFor(B.dept, m) ? `（正職應排 ${fmtH(targetFor(B.dept, m))} 小時）` : !B.dept && (mc.starget || mc.target) ? `（${[mc.starget ? `門市正職應排 ${fmtH(mc.starget)} 小時` : '', mc.target ? `${mc.starget ? '其他部門' : ''}正職應排 ${fmtH(mc.target)} 小時` : ''].filter(Boolean).join('、')}）` : ''}`], ['員工編號', '姓名', '部門', '項目'].concat(dds.map(dd => `${+dd}(${SC.WD[SC.wday(SC.dateOf(m, dd))]})`), ['合計']),
    ['', '', '', '特殊日'].concat(dds.map(spDay), [''])];
  const list = exportList();
  if (!list.length) { toast('這個月沒有員工可以匯出'); return; }
  for (const {s, dept} of list) {
    const days = daysOf(m, s.id), row = (label, f, total) => {
      let sum = 0;
      const cells = dds.map(dd => { const d = days[dd]; const v = d ? f(d) : ''; if (typeof v === 'number') sum += v; return typeof v === 'number' ? (v ? fmtH(v) : '') : v; });
      return [s.no || '', s.name, dept, label].concat(cells, [total ? fmtH(Math.round(sum * 100) / 100) : '']);
    };
    const inW = d => d.k === 'w' ? Math.min(d.bt || 0, SC.hoursOf(d)) : 0;   // 上班中的公差：從班表移到公差
    const work = d => d.k === 'w' ? SC.hoursOf(d) - inW(d) : 0, trip = d => d.k === 'B' ? SC.hoursOf(d) : inW(d);
    rows.push(row('班別', d => d.k === 'w' ? d.c || '' : d.k === 'B' ? ['公差', d.c].filter(Boolean).join(' ') : d.k === 'L' ? (d.lt || '請假') : SC.KIND_LABEL[d.k]));
    rows.push(row('上班', d => SC.timed(d.k) ? hDec(d.s) : ''));
    rows.push(row('下班', d => SC.timed(d.k) ? hDec(d.e) : ''));
    rows.push(row('休息', d => SC.timed(d.k) ? (d.b || 0) : 0, true));
    rows.push(row('班表時數', work, true));
    rows.push(row('公差時數', trip, true));
    rows.push(row('補/特休', d => d.lv || 0, true));
    rows.push(row('加班', d => d.ot || 0, true));
    rows.push(row('班表＋公差', d => work(d) + trip(d), true));
    rows.push(row('實際工時', d => work(d) + trip(d) + (d.ot || 0), true));
  }
  download(`班表總表_${m}${B.dept ? '_' + B.dept : ''}.csv`, csv(rows));
  toast(`已匯出 ${list.length} 位的班表總表`);
}

window.HRSched = {
  init: ctx => { B.ctx = ctx || {}; },
  render,
  xlsx: xlsxBlob, xlsxBook, saveBlob,   // 例行工作頁「出缺勤異常」的 Excel 也用這個
  badge: () => { try { return deptNames().filter(n => { const st = statusRec(B.month, deptRec(n)); return st && st.st === 'sent' && !st.lock; }).length; } catch { return 0; } },
  /** Apollo 相關工作頁（2026-12-06 v98）看的狀態：那個月各部門送出／鎖定幾個、最近幾次送到 Apollo、上次從 Apollo 讀員工名單 */
  apStatus: m => {
    try {
      const names = deptNames(m), st = names.map(n => statusRec(m, deptRec(n)) || {}), ap = monthCfg(m).ap, sa = cfg().staffAp;
      return {m, total:names.length, sent:st.filter(x => x.st === 'sent').length, locked:st.filter(x => x.lock).length,
        ap:(Array.isArray(ap) ? ap : []).filter(x => x && x.at).slice(-3), staff:sa && sa.at ? {at:sa.at, by:sa.by || '', n:sa.n || 0} : null, month:B.month};
    } catch { return null; }
  },
  open: (m, dept) => { if (!SC.isMonth(m)) return; if (B.month !== m && B.ap && B.ap.st !== 'busy') B.ap = null; B.month = m; B.dept = dept || ''; B.grid = null; B.gridKey = ''; if (dept) { B.tab = 'dept'; B.tabAuto = false; } },
  reveal,   // 頁籤（2026-12-14）：el 在沒打開的班表頁籤裡就換過去；app.js goSpot 之後可以直接呼叫（現在靠 .flash 觀察）
  tab: k => setTab(k),
  _test: {parseStaff, parseCSV, staffFromApollo, renameDept, renameErr, deptAlias, kindOf, ltOf, shCheck, lvPlan, pcCompare, skipHit, staffSkip}
};
})();
