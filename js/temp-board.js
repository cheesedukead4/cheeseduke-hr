/*
 * 人事工作看板｜「檔期臨時工」頁（#temp，v124，2026-12-22）
 * 使用者：「增加檔期臨時工簽到及時間統計的分頁」
 * ---------------------------------------------------------------
 * 資料（HRStore）：
 *   tmp   檔期 { id: 'te…', kind: 'ev', name, place, start, end, rate: 預設時薪, t: 簽到連結代碼（32 碼）, on: 開放簽到, at, by }
 *         名單 { id: 'tw…', kind: 'wk', ev: 檔期 id, name, rate: 個人時薪（空＝用檔期的）, on: 可以簽到, order, at, by,
 *                inner: 公司支援（v125，只算時數）, sid: 員工名單 id, dept: 部門, phone（v124 留下的；v125 起不用，之後要加手機驗證再用） }
 *         設定 { id: '_cfg', minWage: { 年: 基本工資時薪 } }
 *   tmpp  （tmpp_YYYYMM，依上班那天分檔）{ id: '日期|臨時工 id', date, ev, w, in, out（毫秒）, in0, out0（本人按的原始時間）, brk（休息分鐘，空＝自動）,
 *           dIn／dOut（按的那支手機的裝置代碼）, void（作廢）, fix: [{ at, by, why, chg }], updatedAt, updatedBy }
 * 掃現場的 QR Code（temp.html#t=代碼），打自己的名字按上班／下班（雲端後端第 51 版 tmpInfo／tmpPunch 寫進 tmpp）。
 * v125（同一天）：使用者「把公司內部支援的也加入但只需要計算時數」「手機的先不用 先輸入名字即可」→ 名單分臨時工／公司支援（從員工名單選），
 *   簽到只打名字；同一支手機同一天幫好幾個人簽會標出來（不擋）。公司支援不取代 Apollo 打卡、不寫回 Apollo。
 * v126（同一天）：使用者「我這邊可以不用打名單只要他們打卡完就有資料」→ 名單可以不先建：名單上沒有的人第一次按「上班」會自己選臨時工／公司支援，
 *   自動加進名單（auto，雲端後端第 52 版）；這裡標「新加入」等人事確認（chk）。名字打錯可以「合併」（紀錄搬過去、記下原本的名字），
 *   亂簽的可以「移除」（gone：名單、統計都不列，紀錄還在，可以恢復）。名單 devs＝用過的手機（後端用來問「是不是同一個人」）。
 * v127（同一天，使用者貼「支援總表」試算表截圖：「要做成這樣」「所以打卡要再調整」，雲端後端第 53 版）：
 *   第一個頁籤「總表」：一個月一張，分「支援／外包／移工」（名單 mig＝移工，inner 也是 true），欄位照試算表：日期、夥伴、簽到、簽退、休息、暫離、部門、總時數、工作內容。
 *   休息（brk）、暫離（lv）、工作內容（job）由本人下班時填（原本填的留在 brk0、lv0、job0）；工作內容、部門可以直接在表格改，時間要按「修改」寫原因。
 *   檔期可以沒有結束日（長期，例如支援物管）；統計可以只看一個月。匯出 Excel：三個分頁。
 * v128（同一天，使用者：「改成休息、中途離開也要打卡」「工作內容 下班再填寫」，雲端後端第 54 版）：
 *   休息、中途離開現場打卡，存 seg: [{ t: 'brk'|'lv', a, b, f: 1 本人補填回來時間 }]，分鐘數從打卡算；人事在「修改」填 brk、lv 就照人事的（打卡紀錄不動）。
 *   「今天」看得到誰在休息、誰離開；休息／離開沒按結束的會標出來。
 * v131（2026-12-31，使用者：「讓同仁檢核自己今天打卡紀錄…去「出勤紀錄」查詢」「主管需要看支援的時數與資料」「新增〔宅配〕〔裝袋〕…不用寫數量」，雲端後端第 56 版）：
 *   簽到頁有「出勤紀錄」（本人看自己的）；總表最下面有主管唯讀連結（tmp 的 { id: '_view', t, on, at, by }，temp-hours.html，只有公司支援的時數，沒有時薪）；
 *   公司支援下班用選的支援項目（_cfg.jobs，「檔期設定」調），不用寫數量；外包、移工照舊要寫數量。
 * 人事在這裡：建檔期、名單、看今天誰到了、補登／修改（一定要寫原因，本人按的原始時間不動）、統計時數和應付薪資、匯出 Excel、印 QR Code 海報。
 * 權限：temp（檔期臨時工）。沒有這個權限看不到這一頁（時薪、金額只有人事看得到；公開簽到頁不列名單）。
 * 計算規則在 temp-core.js（滿 4 小時扣 30 分休息、超過 8 小時照勞基法 ×1.34／×1.67、基本工資提醒）。
 * 出勤紀錄不自動刪除（勞基法第 30 條：保存 5 年）；有簽到紀錄的檔期、臨時工不能刪，只能停用。
 */
(function () {
'use strict';
const TC = window.TempCore, ST = window.HRStore, AU = window.HRAuth;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const {pad, md, wd, hmOf, dayOf, msOf, addDays} = TC;
const EV_KEY = 'tmp_board_ev', TAB_KEY = 'tmp_board_tab2', KIND_KEY = 'tmp_board_kind';
const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch {} };
const TABS = [['sheet', '總表'], ['today', '今天'], ['list', '名單'], ['stat', '統計・薪資'], ['link', '簽到 QR Code'], ['set', '檔期設定']];
const B = {ev:lsGet(EV_KEY), tab:TABS.some(t => t[0] === lsGet(TAB_KEY)) ? lsGet(TAB_KEY) : 'sheet', kind:['inner', 'temp', 'mig'].includes(lsGet(KIND_KEY)) ? lsGet(KIND_KEY) : 'inner', month:'', statM:'', day:'', newEv:false, conf:'', confT:0, open:new Set(), edit:null, wk:null, ctx:{}, paste:false, sq:'', manual:false};
const toast = m => { if (B.ctx.toast) B.ctx.toast(m); };
const can = () => !!AU && AU.can('temp');
const me = () => (AU && (AU.name() || AU.email())) || '人資';
const rid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const newToken = () => { const a = new Uint8Array(16); crypto.getRandomValues(a); return [...a].map(x => x.toString(16).padStart(2, '0')).join(''); };
const today = () => dayOf(Date.now());
const OPEN_MS = 16 * 3600000;   // 同 Code.gs TMP_OPEN_MS_：昨天上班、16 小時內還能自己簽退
const linkOf = t => new URL('temp.html#t=' + t, location.href.replace(/#.*$/, '')).href;
/** 主管唯讀連結（沒有或停用回傳 null） */
const viewLink = () => { const l = ST.get('tmp', '_view'); return l && l.on !== false && /^[0-9a-f]{32}$/.test(l.t || '') ? l : null; };
const viewUrl = t => new URL('temp-hours.html#t=' + t, location.href.replace(/#.*$/, '')).href;
const JOB_HEAD = k => k === 'inner' ? '支援項目，不用寫數量' : '須包含做什麼＆數量';
const when = ts => { if (!ts) return ''; const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const dmd = d => `${md(d)}（${wd(d)}）`;
const num = v => { const n = Number(String(v == null ? '' : v).replace(/[,\s元]/g, '')); return isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : ''; };
const H = min => TC.fmtH(min);
const KN = {inner:'公司支援', temp:'外包（臨時工）', mig:'移工'};
const endOf = ev => ev.end || '9999-12-31';   // 沒有結束日＝長期
const rangeText = (ev, f) => `${f(ev.start)}–${ev.end ? f(ev.end) : '長期'}`;
/** 休息的字：「30 分」，人事改過的加＊；有暫離一起寫 */
const brkText = (r, c) => `${c.brk ? c.brk + ' 分' : '0'}${TC.brkSet(r) && Number(r.brk0) !== c.brk ? '＊' : ''}${c.lv ? `＋暫離 ${c.lv} 分` : ''}`;
/** 休息、離開的打卡：「休息 12:00–12:30、離開 14:00–14:20（補填）」 */
const segText = r => TC.segsOf(r).map(x => `${x.t === 'brk' ? '休息' : '離開'} ${hmOf(x.a)}–${x.b > 0 ? hmOf(x.b) + (x.f ? '（本人補填）' : '') : r.out > 0 ? '沒按結束' : '還沒回來'}`).join('、');
/** 上班中的標籤：上班中／休息中／離開中 */
const onChip = r => { const x = TC.segOpen(r); return x ? `<span class="chip warn">${x.t === 'brk' ? '休息中' : '離開中'} ${hmOf(x.a)} 起</span>` : '<span class="chip ok">上班中</span>'; };
const lvOpen = r => (TC.segOpen(r) || {}).t === 'lv';   // 離開沒按結束：填 0 分也算有填
/** 休息／離開沒按結束（要人事填分鐘數） */
const openChip = (r, c) => c && c.open ? ` <span class="chip danger" title="${esc(segText(r))}">${TC.segOpen(r).t === 'brk' ? '休息' : '離開'}沒按結束</span>` : '';
const monthsOf = recs => [...new Set(recs.map(r => r.date.slice(0, 7)))].sort();

/* ---------- 資料 ---------- */
const evs = () => ST.list('tmp').filter(x => x && x.kind === 'ev' && x.name).sort((a, b) => String(b.start || '').localeCompare(String(a.start || '')) || String(a.name).localeCompare(String(b.name), 'zh-Hant'));
const cfg = () => ST.get('tmp', '_cfg') || {};
/** 預設看哪個檔期：上次看的 → 今天在檔期內的 → 最近要開始的 → 最新的 */
function curEv(){
  const all = evs(), t = today();
  return all.find(e => e.id === B.ev) || all.find(e => e.start <= t && t <= endOf(e)) || all.filter(e => e.start > t).sort((a, b) => a.start < b.start ? -1 : 1)[0] || all[0] || null;
}
const byOrder = (a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.name).localeCompare(String(b.name), 'zh-Hant');
const workersAny = ev => ST.list('tmp').filter(x => x && x.kind === 'wk' && x.ev === ev.id && x.name);
const workersAll = ev => workersAny(ev).filter(w => !w.gone).sort((a, b) => (+!!a.inner - +!!b.inner) || (+!!a.mig - +!!b.mig) || byOrder(a, b));   // 臨時工、公司支援、移工；移除、合併掉的不列
const nameOf = (ev, id) => (workersAny(ev).find(w => w.id === id) || {}).name || '（已刪除）';
const isNew = w => !!(w.auto && !w.chk);   // 簽到時自己加入、人事還沒確認
const recsOf = ev => ST.list('tmpp').filter(r => r && r.ev === ev.id && r.date);
const recOf = (d, wid) => ST.get('tmpp', d + '|' + wid);
const isOpen = r => !!(r && !r.void && r.in > 0 && !(r.out > 0));
const hasRecs = wid => ST.list('tmpp').some(r => r && r.w === wid);
const evHasRecs = ev => ST.list('tmpp').some(r => r && r.ev === ev.id);
const rateOf = (ev, w) => TC.rateOf(ev, w);
const outText = r => r.out > 0 ? hmOf(r.out) + (dayOf(r.out) !== r.date ? '（隔天）' : '') : '';
const fixText = r => (r.fix || []).map(f => `${when(f.at)} ${f.by}：${f.why}${f.chg ? `（${f.chg}）` : ''}`).join('\n');

/** 某一天某個人的狀態：{ k: in|out|miss|none|absent|future, r: 紀錄, y: 昨天上班還沒下班 } */
function stateOf(ev, w, d){
  const r = recOf(d, w.id), t = today(), now = Date.now();
  if (r && !r.void && r.in > 0) {
    if (r.out > 0) return {k:'out', r};
    return {k:(d === t || (d === addDays(t, -1) && now - r.in <= OPEN_MS)) ? 'in' : 'miss', r};
  }
  if (d === t) { const y = recOf(addDays(t, -1), w.id); if (isOpen(y) && now - y.in <= OPEN_MS) return {k:'in', r:y, y:true}; }
  if (r && !r.void && r.out > 0) return {k:'miss', r};
  return {k:d > t ? 'future' : d === t ? 'none' : 'absent', r:r && !r.void ? r : null};
}
const ST_LABEL = {in:'上班中', out:'已下班', miss:'沒簽退', none:'還沒來', absent:'沒來', future:''};

/* ---------- 畫面 ---------- */
function keep(el, fn){   // 重畫一個區塊，保留正在輸入的欄位
  const a = document.activeElement, inside = a && el.contains(a) && a.id;
  const vals = {}; el.querySelectorAll('[data-keep="1"]').forEach(i => { if (i.id) vals[i.id] = i.value; });
  if (inside && a.matches('input:not([type="checkbox"]):not([type="radio"]), textarea')) vals[inside] = a.value;
  let sel = null; try { if (inside && typeof a.selectionStart === 'number') sel = [a.selectionStart, a.selectionEnd]; } catch {}
  fn();
  for (const [id, v] of Object.entries(vals)) { const i = document.getElementById(id); if (i && el.contains(i)) i.value = v; }
  if (inside) { const i = document.getElementById(inside); if (i && el.contains(i)) { i.focus(); if (sel) try { i.setSelectionRange(sel[0], sel[1]); } catch {} } }
}
const hint = (k, short, long) => window.cdHint ? window.cdHint(k, short, long) : `<p class="tb-sub">${short} ${long}</p>`;

function render(){
  const root = document.getElementById('temp-view');
  if (!root) return;
  if (!can()) { root.innerHTML = '<section class="ov-card tb-card"><p>你沒有「檔期臨時工」權限，請向管理員申請。</p></section>'; delete root.dataset.ready; return; }
  if (!root.dataset.ready) {
    root.dataset.ready = '1';
    root.innerHTML = '<div class="tb-top" id="tb-top"></div><div class="pv-seg tb-tabs" id="tb-tabs" role="tablist" aria-label="檔期臨時工"></div><section class="ov-card tb-card" id="tb-body" role="tabpanel" tabindex="-1"></section>';
    bind(root);
  }
  const ev = curEv();
  if (ev && B.ev !== ev.id) B.ev = ev.id;
  keep(document.getElementById('tb-top'), () => renderTop(ev));
  renderTabs(ev);
  keep(document.getElementById('tb-body'), () => renderBody(ev));
}
function renderTop(ev){
  const all = evs(), box = document.getElementById('tb-top');
  box.innerHTML = `${all.length ? `<label class="tb-evsel">檔期 <select class="inp" id="tb-ev">${all.map(e => `<option value="${esc(e.id)}"${ev && e.id === ev.id ? ' selected' : ''}>${esc(e.name)}（${e.start ? rangeText(e, md) : '?'}）${e.on === false ? '・已停用簽到' : ''}</option>`).join('')}</select></label>` : ''}
    <button class="btn${all.length ? '' : ' primary'}" type="button" data-tb="new">＋ 新增檔期</button>
    ${ev ? `<span class="tb-evinfo">${esc(ev.place || '')}${ev.place ? '・' : ''}預設時薪 ${ev.rate ? esc(ev.rate) + ' 元' : '<b class="tb-warn">還沒設</b>'}${ev.on === false ? '・<b class="tb-warn">簽到已停用</b>' : ''}</span>` : ''}`;
}
function renderTabs(ev){
  const box = document.getElementById('tb-tabs');
  box.hidden = !ev || B.newEv;
  if (box.hidden) return;
  const inN = workersAll(ev).filter(w => stateOf(ev, w, today()).k === 'in').length;
  box.innerHTML = TABS.map(([k, label]) => {
    const on = k === B.tab, b = k === 'today' && inN ? `${inN} 人上班中` : '';
    return `<button class="pv-tab" type="button" role="tab" id="tb-t-${k}" aria-controls="tb-body" aria-selected="${on}" tabindex="${on ? 0 : -1}" data-tb-tab="${k}">${esc(label)}${b ? `<span>${esc(b)}</span>` : ''}</button>`;
  }).join('');
}
function renderBody(ev){
  const box = document.getElementById('tb-body');
  if (!ev || B.newEv) { box.innerHTML = newEvForm(!ev); return; }
  box.setAttribute('aria-labelledby', 'tb-t-' + B.tab);
  box.innerHTML = B.tab === 'sheet' ? sheetHtml(ev) : B.tab === 'list' ? listHtml(ev) : B.tab === 'stat' ? statHtml(ev) : B.tab === 'link' ? linkHtml(ev) : B.tab === 'set' ? setHtml(ev) : todayHtml(ev);
}

/* ---------- 新增檔期 ---------- */
function newEvForm(first){
  const t = today(), mw = TC.minWage(cfg(), +t.slice(0, 4));
  return `<div class="ov-h"><h2>${first ? '還沒有檔期：先建一個' : '新增檔期'}</h2></div>
    ${hint('tb-new', '一個檔期（例如百貨週年慶、支援物管）一組名單、一個簽到 QR Code。', '建好以後到「簽到 QR Code」印海報貼在現場。大家用自己的手機掃碼、打自己的名字就能簽到，不用登入。名單可以先在「名單」建，也可以不建：名單上沒有的人第一次簽到會選「公司同事」「外包」或「移工」，自動加進名單。')}
    <div class="tb-form">
      <label class="tb-f wide">檔期名稱<input class="inp" id="tb-n-name" data-keep="1" maxlength="40" placeholder="例如 新光 A11 週年慶"></label>
      <label class="tb-f wide">地點<input class="inp" id="tb-n-place" data-keep="1" maxlength="40" placeholder="例如 新光三越 A11 B2（選填）"></label>
      <label class="tb-f">開始日<input class="inp" type="date" id="tb-n-start" data-keep="1" value="${esc(t)}"></label>
      <label class="tb-f">結束日（長期的留空白）<input class="inp" type="date" id="tb-n-end" data-keep="1"></label>
      <label class="tb-f">預設時薪（元）<input class="inp" id="tb-n-rate" data-keep="1" inputmode="decimal" placeholder="例如 ${mw || 200}"></label>
    </div>
    <p class="tb-sub">${mw ? `${t.slice(0, 4)} 年基本工資時薪 ${mw} 元；時薪低於基本工資會提醒。` : ''}個人時薪不一樣的，加名單時再填。</p>
    <p class="tb-err" id="tb-n-err" role="alert" hidden></p>
    <div class="tb-acts"><button class="btn primary" type="button" data-tb="create">建立檔期</button>${first ? '' : '<button class="btn" type="button" data-tb="cancel-new">取消</button>'}</div>`;
}
function createEv(){
  const v = id => (document.getElementById(id) || {}).value || '';
  const name = v('tb-n-name').trim(), start = v('tb-n-start'), end = v('tb-n-end'), rate = num(v('tb-n-rate'));
  const err = !name ? '請輸入檔期名稱。' : !TC.isDate(start) ? '請選開始日。' : end && end < start ? '結束日不能比開始日早。' : '';
  const e = document.getElementById('tb-n-err');
  if (err) { e.textContent = err; e.hidden = false; return; }
  const ev = {id:rid('te'), kind:'ev', name, place:v('tb-n-place').trim(), start, end, rate, t:newToken(), on:true, at:Date.now(), by:me()};
  ST.save('tmp', ev);
  B.ev = ev.id; lsSet(EV_KEY, ev.id); B.newEv = false; setTab('list');
  toast(`已建立「${name}」。名單可以先加，也可以讓大家第一次簽到時自己加入`);
}

/* ---------- 總表（照使用者的「支援總表」：一個月一張，支援／外包／移工） ---------- */
/** 看哪個月：選過的 → 這個月（在檔期內或有紀錄）→ 最後有紀錄的月 → 開始那個月 */
function sheetMonth(ev){
  if (/^\d{4}-\d{2}$/.test(B.month)) return B.month;
  const t = today().slice(0, 7), ms = monthsOf(recsOf(ev));
  if (ms.includes(t) || (String(ev.start).slice(0, 7) <= t && t <= endOf(ev).slice(0, 7))) return t;
  return ms[ms.length - 1] || String(ev.start || t).slice(0, 7);
}
const addMonth = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const sheetName = (ev, m, k) => `${m.replace('-', '/')}${ev.name}${k === 'temp' ? '-外包' : k === 'mig' ? '-移工' : ''}`;
const DUR = m => m ? TC.hm(m) : '';
function deptList(){ return [...new Set(ST.list('staff').filter(s => s && s.on !== false && s.dept).map(s => String(s.dept)))].sort((a, b) => a.localeCompare(b, 'zh-Hant')); }
function sheetHtml(ev){
  const m = sheetMonth(ev), ws = workersAll(ev), recs = recsOf(ev), k = B.kind;
  const all = {}; for (const x of ['inner', 'temp', 'mig']) all[x] = TC.sheetRows(ev, ws, recs, m, x);
  const S = all[k];
  const row = ({rec:r, w, c}) => {
    const on = isOpen(r) && Date.now() - r.in <= OPEN_MS, ok = !c.miss, id = `${r.date}|${w.id}`, fixed = r.fix && r.fix.length;
    return `<tr>
      <td class="tb-d">${esc(r.date.replace(/-0?/g, '/'))}<span class="tb-wd">${wd(r.date)}</span></td>
      <th scope="row">${esc(w.name)}${isNew(w) ? ' <span class="chip warn tb-new">新加入</span>' : ''}</th>
      <td class="tb-t">${r.in > 0 ? hmOf(r.in) : ''}</td>
      <td class="tb-t">${r.out > 0 ? outText(r) : on ? onChip(r) : '<span class="chip danger">沒簽退</span>'}</td>
      <td class="tb-t"${TC.segsOf(r).length ? ` title="${esc(segText(r))}"` : ''}>${ok ? DUR(c.brk) : ''}${ok && c.auto && c.brk ? '<span class="tb-auto" title="沒打休息卡，滿 4 小時自動算 30 分">自動</span>' : ''}</td>
      <td class="tb-t"${TC.segsOf(r).length ? ` title="${esc(segText(r))}"` : ''}>${ok ? DUR(c.lv) : ''}</td>
      <td>${w.inner ? `<input class="inp tb-cell" id="tb-m-d-${esc(id)}" data-w="${esc(w.id)}" data-f="dept" value="${esc(w.dept || '')}" maxlength="20" list="tb-depts" placeholder="填部門" aria-label="${esc(w.name)}的部門">` : esc(w.dept || '')}</td>
      <td class="tb-t"><b>${ok ? TC.hm(c.work) : ''}</b></td>
      <td class="tb-job"><input class="inp tb-cell" id="tb-m-j-${esc(id)}" data-job="${esc(r.id)}" value="${esc(r.job || '')}" maxlength="200" placeholder="${r.out > 0 ? '還沒寫' : ''}" aria-label="${esc(w.name)} ${md(r.date)} 的工作內容"></td>
      <td><button class="btn sm" type="button" data-tb="edit|${esc(r.date)}|${esc(w.id)}" aria-label="修改 ${esc(w.name)} ${md(r.date)}">修改</button>${fixed ? ` <span class="chip" title="${esc(fixText(r))}">人事改過</span>` : ''}${openChip(r, c)}</td></tr>`;
  };
  return `<div class="tb-mtop">
      <div class="tb-day tb-mon"><button class="btn sm" type="button" data-tb="mon|-1" aria-label="上個月">‹</button>
        <input class="inp" type="month" id="tb-mon" value="${esc(m)}" aria-label="月份">
        <button class="btn sm" type="button" data-tb="mon|1" aria-label="下個月">›</button></div>
      <button class="btn primary sm" type="button" data-tb="sheetx">匯出 Excel</button></div>
    ${newBar(ev)}
    <div class="pv-seg tb-kinds" role="group" aria-label="總表分頁">${['inner', 'temp', 'mig'].map(x => `<button class="pv-tab" type="button" data-tb="kind|${x}" aria-pressed="${x === k}">${esc(sheetName(ev, m, x))}${all[x].rows.length ? `<span>${all[x].rows.length}</span>` : ''}</button>`).join('')}</div>
    <datalist id="tb-depts">${deptList().map(d => `<option value="${esc(d)}">`).join('')}</datalist>
    <div class="tb-scroll tb-sheet"><table class="tb-tbl"><caption>${esc(ev.name)}${k === 'temp' ? '（外包）' : k === 'mig' ? '（移工）' : ''}</caption>
      <thead><tr><th scope="col">日期</th><th scope="col">夥伴</th><th scope="col">簽到時間</th><th scope="col">簽退時間</th><th scope="col">休息時間</th><th scope="col">暫離時間</th><th scope="col">部門</th><th scope="col">總時數</th><th scope="col">工作內容<br><small>（${JOB_HEAD(k)}）</small></th><th scope="col"><span class="vh">動作</span></th></tr></thead>
      <tbody>${S.rows.map(row).join('') || `<tr><td colspan="10" class="tb-none">${+m.slice(5)} 月還沒有${k === 'temp' ? '外包' : k === 'mig' ? '移工' : '公司同事'}的紀錄。</td></tr>`}</tbody>
      ${S.rows.length ? `<tfoot><tr class="tb-total"><th scope="row" colspan="2">合計 ${S.rows.length} 筆・${S.people} 人</th><td colspan="5">${S.open ? `<span class="tb-warn">${S.open} 筆還沒簽退，沒算進去</span>` : ''}</td><td class="tb-t">${TC.hm(S.work)}</td><td colspan="2"></td></tr></tfoot>` : ''}</table></div>
    <div class="tb-form tb-add"><label class="tb-f">忘了簽到？補一筆<input class="inp" type="date" id="tb-m-date" data-keep="1" value="${esc(today().slice(0, 7) === m ? today() : m + '-01')}"></label>
      <label class="tb-f wide">夥伴<select class="inp" id="tb-m-who" data-keep="1"><option value="">選名字</option>${ws.filter(w => TC.kindOf(w) === k).map(w => `<option value="${esc(w.id)}">${esc(w.name)}</option>`).join('')}</select></label>
      <button class="btn" type="button" data-tb="mrow">補登</button></div>
    ${hint('tb-sheet', '總時數＝簽退－簽到－休息－暫離。工作內容、部門可以直接在表格裡改。', '休息、暫離是本人現場打卡算出來的，工作內容是按「下班」時填的（公司同事選支援項目，外包和移工寫做了什麼、做了多少）；標「自動」的是沒打休息卡，滿 4 小時自動算 30 分；標「沒按結束」的請按「修改」填分鐘數。時間要改請按「修改」，要寫原因。第一次簽到時選「公司同事」「外包」「移工」，就會放進對應的分頁；選錯了到「名單」→「更多」改身分。')}
    ${viewHtml()}`;
}
/** 主管唯讀連結：不用登入就能看公司支援的時數（所有檔期） */
function viewHtml(){
  const l = viewLink(), cf = B.conf;
  return `<div class="tb-view"><h3 class="tb-h3">主管唯讀連結</h3>
    <p class="tb-sub">給需要看支援時數的主管（例如物流、物管）。用手機或電腦打開就能看<b>公司同事</b>每個人、每一筆的支援時數和項目，可以選月份，<b>不用登入、不能改</b>；看不到時薪、金額，也不列外包和移工。所有檔期共用一個連結。連結等於鑰匙，只給主管；外流了就按「換新連結」。</p>
    ${l ? `<div class="tb-acts"><input class="inp tb-vurl" id="tb-v-url" readonly value="${esc(viewUrl(l.t))}" aria-label="主管唯讀連結"><button class="btn sm primary" type="button" data-tb="vcopy">複製</button><a class="btn sm" href="${esc(viewUrl(l.t))}" target="_blank" rel="noopener">開啟</a></div>
    <div class="tb-acts"><button class="btn sm${cf === 'vnew' ? ' danger-solid' : ''}" type="button" data-tb="vnew">${cf === 'vnew' ? '確定換新？舊的連結馬上打不開' : '換新連結'}</button><button class="btn sm danger" type="button" data-tb="voff">${cf === 'voff' ? '確定停用？主管就打不開了' : '停用連結'}</button></div>`
    : '<div class="tb-acts"><button class="btn sm primary" type="button" data-tb="vnew">產生主管連結</button></div>'}</div>`;
}
async function exportSheet(){
  const ev = curEv(); if (!ev || !window.HRSched || !HRSched.xlsxBook) { toast('匯出功能還沒載入，請重新整理'); return; }
  const m = sheetMonth(ev), ws = workersAll(ev), recs = recsOf(ev), day = 1440, min = ms => { const t = hmOf(ms); return (+t.slice(0, 2) * 60 + +t.slice(3)) / day; };
  const sheets = ['inner', 'temp', 'mig'].map(k => {
    const S = TC.sheetRows(ev, ws, recs, m, k), rows = [['日期', '夥伴', '簽到時間', '簽退時間', '休息時間', '暫離時間', '部門', '總時數', `工作內容（${JOB_HEAD(k)}）`].map(v => ({v, s:'head'}))];
    S.rows.forEach(({rec:r, w, c}) => {
      const n = rows.length + 2, ok = !c.miss, over = r.out > 0 ? Math.round((Date.parse(dayOf(r.out)) - Date.parse(r.date)) / 86400000) : 0;
      rows.push([{v:Date.parse(r.date + 'T00:00:00Z') / 86400000 + 25569, s:'date'}, {v:w.name, s:'text'}, {v:r.in > 0 ? min(r.in) : '', s:'time'}, {v:r.out > 0 ? min(r.out) : '', s:'time'},
        {v:ok && c.brk ? c.brk / day : '', s:'time'}, {v:ok && c.lv ? c.lv / day : '', s:'time'}, {v:w.dept || '', s:'text'},
        ok ? {v:c.work / day, s:'time', f:`D${n}${over ? '+' + over : ''}-C${n}-E${n}-F${n}`} : null, {v:(ok ? '' : '（沒簽退）') + (over ? '（隔天下班）' : '') + (r.job || ''), s:'text'}]);
    });
    if (S.rows.length) rows.push([{v:`合計 ${S.rows.length} 筆`, s:'b'}, {v:`${S.people} 人`, s:'b'}, null, null, null, null, null, {v:S.work / day, s:'sum', f:`SUM(H3:H${rows.length + 1})`}, null]);
    return {name:`${m}${String(ev.name).slice(0, 20)}${k === 'temp' ? '-外包' : k === 'mig' ? '-移工' : ''}`, title:ev.name + (k === 'temp' ? '（外包）' : k === 'mig' ? '（移工）' : ''), cols:9, widths:[12, 14, 11, 11, 11, 11, 14, 11, 44], rows};
  });
  try {
    HRSched.saveBlob(`${m}_${String(ev.name).replace(/[\\/:*?"<>|]/g, '_').slice(0, 40)}_總表.xlsx`, await HRSched.xlsxBook(sheets));
    toast('已匯出 Excel');
  } catch (e) { toast('匯出失敗：' + (e.message || e)); }
}

/* ---------- 今天 ---------- */
const KIND = w => (w.mig ? '<span class="chip tb-inner">移工</span>' : w.inner ? `<span class="chip tb-inner">公司支援${w.dept ? '・' + esc(w.dept) : ''}</span>` : '') + (isNew(w) ? ' <span class="chip warn tb-new">新加入</span>' : '');
/** 簽到時自己加入、還沒確認的人：提醒列 */
function newBar(ev){
  const n = workersAll(ev).filter(isNew).length;
  return n ? `<p class="tb-alert"><span>有 <b>${n}</b> 位是簽到時自己加入名單的，請看名字有沒有打錯、身分對不對。</span>${B.tab === 'list' ? `<button class="btn sm primary" type="button" data-tb="chkall">全部確認</button>` : `<button class="btn sm" type="button" data-tb-tab="list">到「名單」確認 →</button>`}</p>` : '';
}
/** 同一支手機也幫誰簽（看板提醒，不擋） */
function shareChip(ev, r, sh){
  const ids = r && sh && sh.get(r.id); if (!ids || !ids.length) return '';
  const nm = ids.map(id => nameOf(ev, id));
  return ` <span class="chip warn" title="只靠名字就能幫別人簽，請確認是不是本人簽的">同一支手機也幫 ${esc(nm.slice(0, 3).join('、'))}${nm.length > 3 ? ` 等 ${nm.length} 人` : ''} 簽</span>`;
}
function todayHtml(ev){
  const d = TC.isDate(B.day) ? B.day : today(), ws = workersAll(ev).filter(w => w.on !== false || recOf(d, w.id));
  const rows = ws.map(w => ({w, s:stateOf(ev, w, d)}));
  const cnt = k => rows.filter(x => x.s.k === k).length;
  const nSeg = t => rows.filter(x => x.s.k === 'in' && (TC.segOpen(x.s.r) || {}).t === t).length;
  const inRange = d >= ev.start && d <= endOf(ev), hol = window.HRHol && HRHol.names[d];
  const live = new Set(workersAll(ev).map(w => w.id));
  const older = recsOf(ev).filter(r => live.has(r.w) && isOpen(r) && r.date < d && !(r.date === addDays(today(), -1) && Date.now() - r.in <= OPEN_MS)).sort((a, b) => a.date < b.date ? -1 : 1);
  const wName = id => nameOf(ev, id);
  const sh = TC.sharedDevices(recsOf(ev));
  const cell = (x) => {
    const r = x.s.r, c = r && r.in > 0 && r.out > 0 ? TC.dayCalc(r, rateOf(ev, x.w)) : null;
    const fixed = r && r.fix && r.fix.length;
    const chip = x.s.k === 'in' ? 'ok' : x.s.k === 'miss' ? 'danger' : x.s.k === 'out' ? '' : x.s.k === 'none' ? 'warn' : '';
    return `<tr>
      <th scope="row">${esc(x.w.name)}${x.w.on === false ? ' <span class="chip">停用</span>' : ''} ${KIND(x.w)}</th>
      <td class="tb-t">${r && r.in > 0 ? (x.s.y ? '昨天 ' : '') + hmOf(r.in) : ''}</td>
      <td class="tb-t">${r ? outText(r) : ''}</td>
      <td class="tb-t">${c ? brkText(r, c) : ''}</td>
      <td class="tb-t">${c ? H(c.work) + ' 時' : ''}</td>
      <td>${ST_LABEL[x.s.k] ? `${x.s.k === 'in' ? onChip(r) : `<span class="chip ${chip}">${ST_LABEL[x.s.k]}</span>`}` : ''}${openChip(r, c)}${fixed ? ` <span class="chip" title="${esc(fixText(r))}">人事改過</span>` : ''}${c && c.over ? ' <span class="chip danger">超過 12 小時</span>' : ''}${shareChip(ev, r, sh)}</td>
      <td><button class="btn sm" type="button" data-tb="edit|${esc(x.s.r ? x.s.r.date : d)}|${esc(x.w.id)}">${r ? '修改' : '補登'}</button></td></tr>`;
  };
  return `<div class="ov-h"><h2>簽到狀況</h2>
      <div class="tb-day"><button class="btn sm" type="button" data-tb="day|-1" aria-label="前一天">‹</button>
      <input class="inp" type="date" id="tb-day" value="${esc(d)}" aria-label="日期">
      <button class="btn sm" type="button" data-tb="day|1" aria-label="後一天">›</button>
      ${d !== today() ? '<button class="btn sm" type="button" data-tb="day|0">今天</button>' : ''}</div></div>
    ${newBar(ev)}
    <p class="tb-sum">${dmd(d)}${d === today() ? '・今天' : ''}${hol ? `・<b>${esc(hol)}</b>（政府放假日）` : ''}${inRange ? '' : '・<b class="tb-warn">不在檔期內</b>'}
      ・上班中 <b>${cnt('in')}</b>${nSeg('brk') || nSeg('lv') ? `（${[nSeg('brk') ? `休息 ${nSeg('brk')}` : '', nSeg('lv') ? `離開 ${nSeg('lv')}` : ''].filter(Boolean).join('、')}）` : ''}・已下班 <b>${cnt('out')}</b>${d === today() ? `・還沒來 <b>${cnt('none')}</b>` : ''}${cnt('miss') ? `・<b class="tb-bad">沒簽退 ${cnt('miss')}</b>` : ''}</p>
    ${ws.length ? `<div class="tb-scroll"><table class="tb-tbl"><thead><tr><th scope="col">姓名</th><th scope="col">上班</th><th scope="col">下班</th><th scope="col">休息</th><th scope="col">工時</th><th scope="col">狀態</th><th scope="col"><span class="vh">動作</span></th></tr></thead>
      <tbody>${rows.map(cell).join('')}</tbody></table></div>` : `<p class="tb-empty">還沒有人簽到。名單可以不先建：大家掃 QR Code、打名字按「上班」就會自動加進來。<button class="link" type="button" data-tb-tab="link">印簽到 QR Code →</button></p>`}
    ${older.length ? `<div class="tb-older"><h3>之前沒簽退的（${older.length}）</h3><p class="tb-sub">沒有下班時間不能算時數和薪資，請問本人或現場負責人後補上。</p>
      <ul>${older.map(r => `<li>${dmd(r.date)} <b>${esc(wName(r.w))}</b> 上班 ${hmOf(r.in)} <button class="btn sm" type="button" data-tb="edit|${esc(r.date)}|${esc(r.w)}">補下班時間</button></li>`).join('')}</ul></div>` : ''}
    ${hint('tb-today', '大家自己掃 QR Code、打名字簽到，這裡每 30 秒自動更新。', '名單上沒有的人第一次簽到會自己選身分、自動加入，標「新加入」，請到「名單」確認。按「補登」「修改」可以補打卡或改時間，一定要寫原因；本人按的原始時間會留著。休息照本人打卡算，沒打休息卡的滿 4 小時自動扣 30 分；後面有＊的是人事改過的分鐘數。只靠名字就能幫別人簽，所以同一支手機同一天幫好幾個人簽會標「同一支手機也幫…簽」，請確認是不是本人。昨天晚上上班、還沒簽退的人，今天會顯示「上班中（昨天…）」，16 小時內本人還能自己按下班。')}`;
}

/* ---------- 名單 ---------- */
/** 名單上會讓簽到分不出來的：完全同名（簽不到）、只差註記又有人用原名（要打完整名字） */
function nameIssues(ws){
  const dup = new Set(), full = new Set(), keys = new Set(ws.filter(w => w.on !== false).map(w => TC.nameKey(w.name)));
  for (const l of TC.sameNames(ws)) for (const w of l) dup.add(w.id);
  for (const w of ws) { const k = TC.nameKey(w.name), b = TC.nameBase(k); if (b !== k && keys.has(b)) full.add(w.id); }
  return {dup, full};
}
function nameChips(w, iss){
  return iss.dup.has(w.id) ? '<span class="chip danger">同名，簽到分不出來：請在名字後面加註記，例如（A11）</span>'
    : iss.full.has(w.id) ? '<span class="chip warn">簽到要打完整名字（含括號）</span>' : '';
}
function listHtml(ev){
  const ws = workersAll(ev), tw = ws.filter(w => !w.inner), iw = ws.filter(w => w.inner && !w.mig), mg = ws.filter(w => w.mig), iss = nameIssues(ws);
  const gone = workersAny(ev).filter(w => w.gone).sort(byOrder);
  const mw = TC.minWage(cfg(), +String(ev.start || today()).slice(0, 4));
  const del = w => `${isNew(w) ? `<button class="btn sm primary" type="button" data-tb="chk|${esc(w.id)}" aria-label="確認 ${esc(w.name)}">確認</button> ` : ''}<button class="btn sm" type="button" data-tb="wk|${esc(w.id)}" aria-label="${esc(w.name)}：改身分、合併、移除">更多</button>`;
  const nameIn = w => `<input class="inp" id="tb-w-name-${esc(w.id)}" data-w="${esc(w.id)}" data-f="name" value="${esc(w.name)}" maxlength="30" aria-label="姓名">${isNew(w) ? '<span class="chip warn tb-new" title="簽到時自己加入名單的">新加入</span>' : ''}${nameChips(w, iss)}`;
  const onIn = w => `<label class="tb-chk"><input type="checkbox" data-w="${esc(w.id)}" data-f="on"${w.on !== false ? ' checked' : ''}> <span class="vh">${esc(w.name)}</span>可以</label>`;
  const innerTbl = list => `<div class="tb-scroll"><table class="tb-tbl tb-list"><thead><tr><th scope="col">姓名</th><th scope="col">部門</th><th scope="col">可以簽到</th><th scope="col"><span class="vh">動作</span></th></tr></thead><tbody>
      ${list.map(w => `<tr${w.on === false ? ' class="tb-off"' : ''}>
          <td>${nameIn(w)}</td>
          <td><input class="inp" id="tb-w-dept-${esc(w.id)}" data-w="${esc(w.id)}" data-f="dept" value="${esc(w.dept || '')}" maxlength="20" aria-label="${esc(w.name)}的部門"></td>
          <td>${onIn(w)}</td><td>${del(w)}</td></tr>`).join('')}</tbody></table></div>`;
  return `<div class="ov-h"><h2>名單</h2><span class="tb-sub">${ws.filter(w => w.on !== false).length} 人可以簽到（臨時工 ${tw.filter(w => w.on !== false).length}、公司支援 ${iw.filter(w => w.on !== false).length}、移工 ${mg.filter(w => w.on !== false).length}）</span></div>
    ${newBar(ev)}
    ${hint('tb-list', '名單可以不先建：名單上沒有的人第一次簽到會自己選身分、自動加進來（標「新加入」）。', '想先建也可以，只要名字。簽到頁不會列出名單。自動加入的人請看名字有沒有打錯、身分對不對，再按「確認」；打錯的按「更多」→「合併」到正確的名字（紀錄會搬過去），亂簽的按「更多」→「移除」（名單和統計都不列，紀錄還留著）。同名的人請在名字後面加註記分開，例如「王小明（A11）」「王小明（東橋）」，簽到時打「王小明」會讓他選自己。不用了取消勾「可以簽到」。')}
    <h3 class="tb-h3">外包（臨時工，算時數和薪資）</h3>
    <div class="tb-form tb-add">
      <label class="tb-f">姓名<input class="inp" id="tb-a-name" data-keep="1" maxlength="30"></label>
      <label class="tb-f">時薪（選填）<input class="inp" id="tb-a-rate" data-keep="1" inputmode="decimal" placeholder="${ev.rate ? esc(ev.rate) : ''}"></label>
      <button class="btn primary" type="button" data-tb="add">加入</button>
      <button class="btn" type="button" data-tb="paste" aria-expanded="${B.paste}">一次貼很多人</button>
    </div>
    ${B.paste ? `<div class="tb-paste"><label for="tb-paste">一行一個人：姓名、時薪（選填），用空白、逗號或 Tab 分開（可以直接從 Excel 複製貼上）</label>
      <textarea class="inp" id="tb-paste" data-keep="1" rows="5" placeholder="王小明 200&#10;陳小華"></textarea>
      <div class="tb-acts"><button class="btn primary" type="button" data-tb="paste-add">加入這些人</button><button class="btn" type="button" data-tb="paste">取消</button></div></div>` : ''}
    <p class="tb-err" id="tb-a-err" role="alert" hidden></p>
    <p class="tb-sub">時薪空白＝用檔期的預設時薪（${ev.rate ? esc(ev.rate) + ' 元' : '還沒設'}）；時薪只有這裡看得到。</p>
    ${tw.length ? `<div class="tb-scroll"><table class="tb-tbl tb-list"><thead><tr><th scope="col">姓名</th><th scope="col">時薪</th><th scope="col">可以簽到</th><th scope="col"><span class="vh">動作</span></th></tr></thead><tbody>
      ${tw.map(w => { const r = rateOf(ev, w);
        return `<tr${w.on === false ? ' class="tb-off"' : ''}>
          <td>${nameIn(w)}</td>
          <td><input class="inp tb-rate" id="tb-w-rate-${esc(w.id)}" data-w="${esc(w.id)}" data-f="rate" value="${esc(w.rate || '')}" inputmode="decimal" placeholder="${ev.rate ? esc(ev.rate) : ''}" aria-label="${esc(w.name)}的時薪（空白＝檔期預設）">${r && mw && r < mw ? `<span class="chip danger">低於基本工資 ${mw}</span>` : ''}</td>
          <td>${onIn(w)}</td><td>${del(w)}</td></tr>`; }).join('')}</tbody></table></div>` : '<p class="tb-empty">還沒有臨時工。可以在上面先加，或等他們第一次簽到自動加入。</p>'}
    <h3 class="tb-h3">公司支援（只算時數，不算薪資）</h3>
    <p class="tb-sub">公司同事來支援，一樣掃同一張 QR Code 簽到。這裡只統計支援檔期的時數，<b>不取代 Apollo 打卡、也不會寫進 Apollo</b>，請提醒同事 Apollo 的卡照常要打。</p>
    <div class="tb-form tb-add">
      <label class="tb-f wide">從員工名單找<input class="inp" id="tb-s-q" data-keep="1" maxlength="20" autocomplete="off" placeholder="打姓名或部門" value="${esc(B.sq)}"></label>
    </div>
    <div id="tb-s-res">${staffPicks(ev)}</div>
    <details class="tb-manual"${B.manual ? ' open' : ''}><summary>員工名單裡找不到：自己輸入</summary>
      <div class="tb-form tb-add">
        <label class="tb-f">姓名<input class="inp" id="tb-i-name" data-keep="1" maxlength="30"></label>
        <label class="tb-f">部門（選填）<input class="inp" id="tb-i-dept" data-keep="1" maxlength="20"></label>
        <button class="btn primary" type="button" data-tb="add-inner">加入</button>
      </div></details>
    <p class="tb-err" id="tb-i-err" role="alert" hidden></p>
    ${iw.length ? innerTbl(iw) : '<p class="tb-empty">還沒有來支援的同事。</p>'}
    <h3 class="tb-h3">移工（只算時數，不算薪資）</h3>
    <div class="tb-form tb-add">
      <label class="tb-f">姓名<input class="inp" id="tb-g-name" data-keep="1" maxlength="30"></label>
      <button class="btn primary" type="button" data-tb="add-mig">加入</button>
    </div>
    <p class="tb-err" id="tb-g-err" role="alert" hidden></p>
    ${mg.length ? innerTbl(mg) : '<p class="tb-empty">還沒有移工。可以先加，或等他們第一次簽到選「移工」自動加入。</p>'}
    ${gone.length ? `<details class="tb-fix tb-gone"><summary>已移除、合併掉的名字（${gone.length}）</summary><ul>${gone.map(w => `<li><b>${esc(w.name)}</b>${w.inner ? `（${KN[TC.kindOf(w)]}）` : ''}　${w.mergedTo ? `已合併到「${esc(nameOf(ev, w.mergedTo))}」` : '已移除'}・${esc(when(w.goneAt))} ${esc(w.goneBy || '')}
      ${w.mergedTo ? '' : ` <button class="btn sm" type="button" data-tb="undo|${esc(w.id)}">恢復</button>`}</li>`).join('')}</ul>
      <p class="tb-sub">這些名字不能再用來簽到。移除的人簽到紀錄還留著，按「恢復」會回到名單和統計。</p></details>` : ''}`;
}
/** 員工名單（班表頁匯入的 staff，在職的）搜尋結果；已經在這個檔期名單上的不列 */
function staffPicks(ev){
  const q = TC.nameKey(B.sq);
  const all = ST.list('staff').filter(s => s && s.id && s.name && s.on !== false);
  if (!all.length) return '<p class="tb-sub">員工名單是空的（要先在「班表」頁匯入員工名單）；可以按下面「自己輸入」。</p>';
  if (!q) return '';
  const have = new Set(workersAll(ev).filter(w => w.sid).map(w => w.sid));
  const hit = all.filter(s => !have.has(s.id) && [s.name, s.dept, s.no].some(x => TC.nameKey(x).includes(q))).slice(0, 12);
  return hit.length ? `<div class="tb-picks" role="group" aria-label="員工名單搜尋結果">${hit.map(s => `<button class="btn sm" type="button" data-tb="addstaff|${esc(s.id)}">＋ ${esc(s.name)}${s.dept ? `<span class="tb-sub">${esc(s.dept)}</span>` : ''}</button>`).join('')}</div>`
    : '<p class="tb-sub">員工名單裡找不到（已經加過的不會列出來）。</p>';
}
/** 加人：完全同名（不管空白、大小寫）不加；公司支援撞名自動在後面加部門 */
function addWorkers(list){
  const ev = curEv(); if (!ev) return {n:0, skip:[], renamed:[]};
  const ws = workersAll(ev); let order = ws.reduce((m, w) => Math.max(m, Number(w.order) || 0), 0);
  const keys = new Set(ws.map(w => TC.nameKey(w.name))), recs = [], skip = [], renamed = [];
  for (const x of list) {
    let name = x.name;
    if (keys.has(TC.nameKey(name)) && x.inner && x.dept && !keys.has(TC.nameKey(`${name}（${x.dept}）`))) { name = `${name}（${x.dept}）`; renamed.push(name); }
    if (keys.has(TC.nameKey(name))) { skip.push(x.name); continue; }
    keys.add(TC.nameKey(name));
    const w = {id:rid('tw'), kind:'wk', ev:ev.id, name, on:true, order:++order, at:Date.now(), by:me()};
    if (x.inner) Object.assign(w, {inner:true, dept:x.dept || '', sid:x.sid || ''}, x.mig ? {mig:true} : null); else w.rate = x.rate || '';
    recs.push(w);
  }
  if (recs.length) ST.saveMany('tmp', recs);
  return {n:recs.length, skip, renamed};
}
function addOne(){
  const v = id => (document.getElementById(id) || {}).value || '', e = document.getElementById('tb-a-err');
  const name = v('tb-a-name').trim().replace(/\s+/g, ' ').slice(0, 30), rate = num(v('tb-a-rate'));
  if (!name) { e.textContent = '請輸入姓名。'; e.hidden = false; return; }
  const r = addWorkers([{name, rate}]);
  if (r.skip.length) { e.textContent = `名單裡已經有「${name}」了；同名的人請在名字後面加註記分開，例如「${name}（A11）」。`; e.hidden = false; return; }
  ['tb-a-name', 'tb-a-rate'].forEach(id => { const i = document.getElementById(id); if (i) i.value = ''; });
  toast(`已加入 ${name}`);
  render();
  const i = document.getElementById('tb-a-name'); if (i) i.focus();
}
function addInner(x){
  const e = document.getElementById(x.mig ? 'tb-g-err' : 'tb-i-err');
  const r = addWorkers([Object.assign({inner:true}, x)]);
  if (r.skip.length) { if (e) { e.textContent = `名單裡已經有「${x.name}」了；請在名字後面加註記分開，例如「${x.name}（${x.dept || '部門'}）」。`; e.hidden = false; } return false; }
  toast(r.renamed.length ? `名單裡已經有同名的人，已加入為「${r.renamed[0]}」（簽到要打完整名字）` : `已加入 ${x.name}（${x.mig ? '移工' : '公司支援'}）`);
  return true;
}
/** 貼上：一行一人「姓名 時薪」（手機號碼不用，貼了也不存） */
function parsePaste(text){
  const out = [], bad = [];
  String(text || '').split(/\r?\n/).forEach(line => {
    const parts = line.split(/[\t,，;；]+|\s{1,}/).map(s => s.trim()).filter(Boolean);
    if (!parts.length) return;
    let name = '', rate = '';
    for (const p of parts) {
      const dg = p.replace(/[-()\s]/g, '');
      if (/^\+?\d{8,}$/.test(dg)) continue;   // 手機號碼：不用了
      if (!rate && /^\d{2,4}(\.\d+)?元?$/.test(p)) rate = num(p);
      else if (!name && /\D/.test(p)) name = p.slice(0, 30);
    }
    if (name) out.push({name, rate}); else bad.push(line.trim().slice(0, 30));
  });
  return {out, bad};
}

/* ---------- 統計・薪資 ---------- */
function flagChips(f){
  const a = [];
  f.low.forEach(x => a.push(`<span class="chip danger">時薪低於 ${x.y} 年基本工資 ${x.mw} 元</span>`));
  if (f.over) a.push(`<span class="chip danger">超過 12 小時 ${f.over} 天</span>`);
  if (f.miss) a.push(`<span class="chip warn">沒簽退 ${f.miss} 天（沒算${f.inner ? '時數' : '錢'}）</span>`);
  f.week.forEach(x => a.push(`<span class="chip warn">${md(x.week)} 那週 ${H(x.work)} 小時（超過 40）</span>`));
  if (f.run7) a.push(`<span class="chip warn">連續上班 ${f.run7} 天</span>`);
  if (f.shared) a.push(`<span class="chip warn">同一支手機也幫別人簽 ${f.shared} 天</span>`);
  if (f.noRate) a.push('<span class="chip danger">沒有時薪，沒算錢</span>');
  return a.join(' ');
}
/** 統計看全部，或只看一個月（B.statM；檔期跨月或長期才有得選） */
function statOf(ev){
  const ws = workersAll(ev), all = recsOf(ev), ms = monthsOf(all), mon = ms.includes(B.statM) ? B.statM : '';
  const recs = mon ? all.filter(r => r.date.startsWith(mon)) : all;
  return {ms, mon, recs, sm:TC.summary(ev, ws.filter(w => w.on !== false || recs.some(r => r.w === w.id)), recs, cfg())};
}
function statHtml(ev){
  const {recs, sm, ms, mon} = statOf(ev);
  const hol = d => window.HRHol && HRHol.names[d];
  const holDays = sm.days.filter(d => hol(d) && sm.rows.some(r => r.cells[d] && r.cells[d].c && !r.cells[d].c.miss));
  const T = sm.totT, I = sm.totI, G = sm.totM, rT = sm.rows.filter(r => !r.inner), rI = sm.rows.filter(r => r.inner && !r.w.mig), rG = sm.rows.filter(r => r.w.mig);
  const detail = (row, cols) => {
    const ds = Object.keys(row.cells).sort(), pay = !row.inner;
    return `<tr class="tb-det"><td colspan="${cols}"><table class="tb-tbl tb-in"><thead><tr><th scope="col">日期</th><th scope="col">上班</th><th scope="col">下班</th><th scope="col">休息</th><th scope="col">工時</th><th scope="col">加班 ×1.34</th><th scope="col">加班 ×1.67</th>${pay ? '<th scope="col">金額</th>' : ''}<th scope="col">註記</th></tr></thead><tbody>
      ${ds.map(d => { const {rec:r, c, shared} = row.cells[d];
        const note = [r.job || '', segText(r), c && c.open ? '沒按結束的沒算，請按「修改」填分鐘數' : '', c && c.miss === 'out' ? `沒簽退（沒算${pay ? '錢' : '時數'}）` : '', c && c.over ? '超過 12 小時' : '', hol(d) ? `政府放假日：${hol(d)}` : '', shared ? '同一支手機也幫別人簽' : '', r.fix && r.fix.length ? '人事改過：' + r.fix.map(f => f.why).join('；') : ''].filter(Boolean);
        return `<tr><td>${dmd(d)}</td><td class="tb-t">${r.in > 0 ? hmOf(r.in) : ''}</td><td class="tb-t">${outText(r)}</td><td class="tb-t">${c && !c.miss ? brkText(r, c) : ''}</td>
          <td class="tb-t">${c && !c.miss ? H(c.work) : ''}</td><td class="tb-t">${c && c.ot1 ? H(c.ot1) : ''}</td><td class="tb-t">${c && c.ot2 ? H(c.ot2) : ''}</td>${pay ? `<td class="tb-t">${c && !c.miss ? (row.rate ? TC.money(c.pay) : '沒算') : ''}</td>` : ''}
          <td>${note.map(n => `<span class="tb-note">${esc(n)}</span>`).join('')} <button class="btn sm" type="button" data-tb="edit|${esc(d)}|${esc(row.w.id)}">修改</button></td></tr>`; }).join('') || `<tr><td colspan="${pay ? 9 : 8}">沒有簽到紀錄</td></tr>`}
      </tbody></table></td></tr>`;
  };
  const nameCell = row => { const o = B.open.has(row.w.id); return `<th scope="row"><button class="link" type="button" data-tb="open|${esc(row.w.id)}" aria-expanded="${o}">${o ? '▾' : '▸'} ${esc(row.w.name)}</button></th>`; };
  const hrsCells = x => `<td class="tb-t">${x.days}</td><td class="tb-t">${H(x.work)}</td><td class="tb-t">${H(x.norm)}</td><td class="tb-t">${x.ot1 ? H(x.ot1) : ''}</td><td class="tb-t">${x.ot2 ? H(x.ot2) : ''}</td>`;
  const totCells = x => `<td class="tb-t">${x.days}</td><td class="tb-t">${H(x.work)}</td><td class="tb-t">${H(x.norm)}</td><td class="tb-t">${H(x.ot1)}</td><td class="tb-t">${H(x.ot2)}</td>`;
  const head = '<th scope="col">姓名</th><th scope="col">天數</th><th scope="col">工時</th><th scope="col">正常</th><th scope="col">加班 ×1.34</th><th scope="col">加班 ×1.67</th>';
  const innerStat = (kind, list, tot) => `<h3 class="tb-h3">${KN[kind]}（只算時數）</h3>
      <div class="tb-scroll"><table class="tb-tbl tb-stat"><thead><tr>${head}<th scope="col">部門</th><th scope="col">提醒</th></tr></thead><tbody>
      ${list.map(row => `<tr>${nameCell(row)}${hrsCells(row.tot)}<td>${esc(row.w.dept || '')}</td><td>${flagChips(Object.assign({inner:true}, row.flags))}</td></tr>${B.open.has(row.w.id) ? detail(row, 8) : ''}`).join('')}
      <tr class="tb-total"><th scope="row">${KN[kind]}合計</th>${totCells(tot)}<td></td><td></td></tr>
      </tbody></table></div>`;
  return `<div class="ov-h"><h2>時數與應付薪資</h2>${ms.length > 1 ? `<label class="tb-evsel">月份 <select class="inp" id="tb-stat-m"><option value="">全部</option>${ms.map(m => `<option value="${m}"${m === mon ? ' selected' : ''}>${m.replace('-', '/')}</option>`).join('')}</select></label>` : ''}<button class="btn primary sm" type="button" data-tb="xlsx"${sm.rows.length ? '' : ' disabled'}>匯出 Excel</button></div>
    <p class="tb-sum">${mon ? mon.replace('-', '/') : rangeText(ev, dmd)}・臨時工 <b>${T.people}</b> 人 <b>${H(T.work)}</b> 小時（加班 ×1.34 <b>${H(T.ot1)}</b>、×1.67 <b>${H(T.ot2)}</b>）・應付合計 <b>${TC.money(T.pay)}</b> 元${T.noRate ? `<b class="tb-bad">（不含 ${T.noRate} 位沒有時薪的）</b>` : ''}
      ${rI.length ? `｜公司支援 <b>${I.people}</b> 人 <b>${H(I.work)}</b> 小時` : ''}${rG.length ? `｜移工 <b>${G.people}</b> 人 <b>${H(G.work)}</b> 小時` : ''}${rI.length || rG.length ? `｜總工時 <b>${H(sm.tot.work)}</b> 小時` : ''}${sm.tot.miss ? `・<b class="tb-bad">沒簽退 ${sm.tot.miss} 筆沒算</b>` : ''}</p>
    ${T.noRate ? `<p class="tb-alert"><span>${T.noRate} 位臨時工沒有時薪，應付金額沒算他們。${ev.rate ? '請到「名單」填他們的時薪。' : '這個檔期還沒設預設時薪（自動加入的臨時工都用預設時薪）。'}</span><button class="btn sm" type="button" data-tb-tab="${ev.rate ? 'list' : 'set'}">${ev.rate ? '到「名單」填 →' : '到「檔期設定」填預設時薪 →'}</button></p>` : ''}
    ${holDays.length ? `<p class="tb-alert">${holDays.map(d => `${dmd(d)} ${esc(hol(d))}`).join('、')} 有人上班：如果是勞基法的國定假日，臨時工出勤要加倍發工資，這裡沒有自動算，請自己確認。</p>` : ''}
    <h3 class="tb-h3">外包（臨時工）</h3>
    ${rT.length ? `<div class="tb-scroll"><table class="tb-tbl tb-stat"><thead><tr>${head}<th scope="col">時薪</th><th scope="col">應付（元）</th><th scope="col">提醒</th></tr></thead><tbody>
      ${rT.map(row => `<tr>${nameCell(row)}${hrsCells(row.tot)}
          <td class="tb-t">${row.rate ? esc(row.rate) : '<span class="chip danger">沒設</span>'}</td><td class="tb-t">${row.flags.noRate ? '沒算' : `<b>${TC.money(row.tot.pay)}</b>`}</td><td>${flagChips(row.flags)}</td></tr>${B.open.has(row.w.id) ? detail(row, 9) : ''}`).join('')}
      <tr class="tb-total"><th scope="row">臨時工合計</th>${totCells(T)}<td></td><td class="tb-t"><b>${TC.money(T.pay)}</b></td><td></td></tr>
      </tbody></table></div>` : '<p class="tb-empty">沒有臨時工。</p>'}
    ${rI.length ? innerStat('inner', rI, I) : ''}
    ${rG.length ? innerStat('mig', rG, G) : ''}
    ${rI.length || rG.length ? `<p class="tb-sub">公司支援、移工只統計支援檔期的時數，不算薪資、不寫進 Apollo；Apollo 的打卡、加班單照原本流程。</p>` : ''}
    ${hint('tb-stat', '時數單位是小時；點名字看每一天。', '計算：工時＝下班－上班－休息－暫離（照本人打卡；沒打休息卡的，滿 4 小時自動扣 30 分），人事可以在「修改」改。一天工時超過 8 小時照勞基法第 24 條：第 9、10 小時 ×1.34，第 11、12 小時 ×1.67；超過 12 小時（第 32 條上限）標紅，臨時工也照 ×1.67 算。每天的金額四捨五入到元再加總。公司支援的同事時數一樣算，但不算錢。沒簽退的那天不算，請先補下班時間。一週超過 40 小時、連續上班 7 天以上、國定假日出勤只提醒、不自動加給，請人工確認。')}`;
}
async function exportXlsx(){
  const ev = curEv(); if (!ev || !window.HRSched) { toast('匯出功能還沒載入，請重新整理'); return; }
  const {sm, mon} = statOf(ev);
  const h2 = m => TC.hrs(m), hol = d => window.HRHol && HRHol.names[d];
  const rows = [['身分', '姓名', '部門', '日期', '星期', '上班', '下班', '休息（分）', '暫離（分）', '工時（時）', '正常（時）', '加班×1.34（時）', '加班×1.67（時）', '時薪', '應付金額', '工作內容', '註記']];
  const block = (list, inner, kind) => {
    for (const row of list) {
      const ds = Object.keys(row.cells).sort();
      if (!ds.length) continue;
      const dept = inner ? row.w.dept || '' : '';
      for (const d of ds) {
        const {rec:r, c, shared} = row.cells[d], ok = c && !c.miss;
        const note = [c && c.miss === 'out' ? `沒簽退（沒算${inner ? '時數' : '錢'}）` : '', c && c.over ? '超過 12 小時' : '', segText(r), ok && brkText(r, c).includes('＊') ? '休息人事改過' : '', hol(d) ? '政府放假日：' + hol(d) : '', shared ? '同一支手機也幫別人簽' : '', r.fix && r.fix.length ? '人事修改：' + r.fix.map(f => f.why).join('；') : ''].filter(Boolean).join('；');
        rows.push([kind, row.w.name, dept, d, wd(d), r.in > 0 ? hmOf(r.in) : '', outText(r), ok ? c.brk : '', ok ? c.lv : '', ok ? h2(c.work) : '', ok ? h2(c.norm) : '', ok ? h2(c.ot1) : '', ok ? h2(c.ot2) : '', inner ? '' : row.rate || '', inner || !ok || !row.rate ? '' : c.pay, r.job || '', note]);
      }
      const x = row.tot, fl = [row.flags.noRate ? '沒有時薪，沒算錢' : '', row.flags.low.map(l => `時薪低於 ${l.y} 年基本工資 ${l.mw}`).join('、'), row.flags.week.length ? '一週超過 40 小時' : '', row.flags.run7 ? `連續上班 ${row.flags.run7} 天` : ''].filter(Boolean).join('；');
      rows.push([kind, row.w.name + ' 小計', dept, `${x.days} 天`, '', '', '', '', '', h2(x.work), h2(x.norm), h2(x.ot1), h2(x.ot2), inner ? '' : row.rate || '', inner || row.flags.noRate ? '' : x.pay, '', fl]);
    }
  };
  const rT = sm.rows.filter(r => !r.inner), rI = sm.rows.filter(r => r.inner && !r.w.mig), rG = sm.rows.filter(r => r.w.mig), T = sm.totT;
  const span = `${ev.name}（${mon || `${ev.start}～${ev.end || '長期'}`}）`;
  if (rT.length) { block(rT, false, '臨時工'); rows.push(['臨時工', '臨時工合計', '', `${T.people} 人`, '', '', '', '', '', h2(T.work), h2(T.norm), h2(T.ot1), h2(T.ot2), '', T.pay, '', span + (T.noRate ? `；不含 ${T.noRate} 位沒有時薪的` : '')]); }
  for (const [kind, list, I] of [['公司支援', rI, sm.totI], ['移工', rG, sm.totM]]) {
    if (list.length) { block(list, true, kind); rows.push([kind, kind + '合計', '', `${I.people} 人`, '', '', '', '', '', h2(I.work), h2(I.norm), h2(I.ot1), h2(I.ot2), '', '', '', '只算時數，不算薪資、不寫進 Apollo']); }
  }
  rows.push(['', '總工時', '', `${sm.tot.people} 人`, '', '', '', '', '', h2(sm.tot.work), h2(sm.tot.norm), h2(sm.tot.ot1), h2(sm.tot.ot2), '', '', '', span]);
  try {
    const blob = await HRSched.xlsx('檔期出勤', rows, [9, 14, 10, 12, 6, 8, 12, 10, 10, 10, 10, 14, 14, 8, 12, 36, 40]);
    const safe = String(ev.name).replace(/[\\/:*?"<>|]/g, '_').slice(0, 40);
    HRSched.saveBlob(`${safe}_檔期出勤_${mon || `${ev.start}_${ev.end || today()}`}.xlsx`, blob);
    toast('已匯出 Excel');
  } catch (e) { toast('匯出失敗：' + (e.message || e)); }
}

/* ---------- 簽到 QR Code ---------- */
function linkHtml(ev){
  const url = linkOf(ev.t), cf = B.conf;
  let qr = ''; try { qr = TC.qrSvg(url, {label:`${ev.name} 簽到 QR Code`}); } catch (e) { qr = `<p class="tb-err">${esc(e.message)}</p>`; }
  const off = ev.on === false;
  return `<div class="ov-h"><h2>簽到 QR Code</h2></div>
    ${off ? `<p class="tb-alert">簽到已停用：臨時工掃碼會看到「這個簽到連結已經停用了」。<button class="btn sm primary" type="button" data-tb="on">開放簽到</button></p>` : ''}
    <div class="tb-qr${off ? ' off' : ''}">
      <div class="tb-qr-img">${qr}</div>
      <div class="tb-qr-side">
        <p><b>${esc(ev.name)}</b>${ev.place ? `<br>${esc(ev.place)}` : ''}</p>
        <ol class="tb-steps"><li>用手機相機掃 QR Code</li><li>輸入自己的名字</li><li>按「上班」，再按「確定」</li><li>休息、中途離開、回來都要再掃一次打卡</li><li>按「下班」，填今天做了什麼</li><li>要看自己的打卡：按「出勤紀錄」</li></ol>
        <div class="tb-acts">
          <button class="btn primary" type="button" data-tb="poster">列印海報</button>
          <button class="btn" type="button" data-tb="copy">複製連結</button>
          <a class="btn" href="${esc(url)}" target="_blank" rel="noopener">打開簽到頁</a>
        </div>
        <p class="tb-url"><code>${esc(url)}</code></p>
      </div>
    </div>
    <div class="tb-acts tb-danger">
      <button class="btn sm${cf === 'regen' ? ' danger-solid' : ''}" type="button" data-tb="regen">${cf === 'regen' ? '確定換新？舊的 QR Code 馬上不能用' : '換新的 QR Code'}</button>
      ${off ? '' : `<button class="btn sm danger" type="button" data-tb="off">${cf === 'off' ? '確定停用簽到？' : '停用簽到'}</button>`}
    </div>
    ${hint('tb-link', '一個檔期一個 QR Code；公司同事、外包、移工都掃這一張。連結不用登入，簽到頁不會列出名單。', '簽到頁右上角可以切換越南語（手機是越南語的會自動切），移工下班用選項目、填數量，存進總表的還是中文；海報上也有一行越南語。本人打自己的名字（空白不管）。名單上沒有的名字，第一次按「上班」會請他確認名字、選公司同事／外包／移工，自動加進名單（同一支手機一天最多加 5 個名字）；按「下班」打錯名字不會新增，同一支手機打錯 5 次鎖 15 分鐘。同一個名字換一支手機簽，會問他是不是同一個人。只靠名字就能幫別人代簽，所以每一筆都記下是哪一支手機按的，同一支手機同一天幫好幾個人簽，「今天」「統計」會標出來。時薪、金額不會出現在簽到頁。QR Code 外流（例如被拍照傳出去）就按「換新的 QR Code」，舊的馬上失效，再重新印海報。檔期結束後簽到頁就不能再簽「上班」；不用了可以停用。上下班時間用系統收到的時間，本人不能改。')}`;
}
function poster(ev){
  const url = linkOf(ev.t), svg = TC.qrSvg(url, {label:'簽到 QR Code'});
  const w = window.open('', '_blank');
  if (!w) { toast('瀏覽器擋了新視窗，請允許跳出視窗後再按一次'); return; }
  w.document.write(`<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>${esc(ev.name)}｜簽到 QR Code</title><style>
    @page{size:A4;margin:12mm} *{box-sizing:border-box} body{margin:0;font-family:"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif;color:#1E160E;text-align:center;background:#fff}
    .band{background:#0F3F25;color:#F5EDD8;padding:12px;border-bottom:5px solid #C9A050;font-size:22px;font-weight:700;letter-spacing:.15em;-webkit-print-color-adjust:exact;print-color-adjust:exact}
    h1{font-size:34px;color:#0F3F25;margin:22px 0 2px;font-family:"Noto Serif TC","PMingLiU",serif} .sub{font-size:19px;margin:0;color:#4F4331}
    .big{font-size:30px;font-weight:700;margin:18px 0 0;letter-spacing:.1em}
    .vi{font-size:17px;margin:4px 0 0;font-family:"Noto Sans","Segoe UI",Roboto,Arial,sans-serif}
    .qr{width:112mm;height:112mm;margin:10px auto 6px} .qr svg{width:100%;height:100%;display:block}
    ol{display:inline-block;text-align:left;font-size:21px;line-height:1.9;margin:6px auto 0;padding-left:1.4em}
    .note{font-size:14px;color:#4F4331;margin:14px 0 0} .url{font-family:Consolas,monospace;font-size:10px;color:#6B5D47;word-break:break-all;margin:6px 16px 0}
    @media screen{body{padding-bottom:30px} .pbtn{margin:16px;font-size:18px;padding:10px 24px}} @media print{.pbtn{display:none}}
  </style></head><body><div class="band">起士公爵｜檔期簽到</div><h1>${esc(ev.name)}</h1><p class="sub">${esc(ev.place || '')}${ev.place ? '・' : ''}${rangeText(ev, md)}</p>
  <p class="big">上班、休息、離開、下班都要掃</p><p class="vi" lang="vi">Tiếng Việt: quét mã QR, rồi bấm nút "Tiếng Việt" ở góc trên bên phải</p><div class="qr">${svg}</div>
  <ol><li>用手機相機掃上面的 QR Code</li><li>輸入自己的名字</li><li>按「上班」，再按「確定」</li><li>休息、中途離開、回來都要再掃一次打卡</li><li>按「下班」，填今天做了什麼</li><li>要看自己的打卡：按「出勤紀錄」</li></ol>
  <p class="note">時間以系統收到的時間為準。按錯或忘了簽，請找現場負責人。<br>公司同事來支援：Apollo 的上下班卡照常要打。</p><p class="url">${esc(url)}</p>
  <button class="pbtn" type="button" onclick="window.print()">列印</button></body></html>`);
  w.document.close();
}

/* ---------- 檔期設定 ---------- */
function setHtml(ev){
  const c = cfg(), years = [...new Set([2026, 2027, +String(ev.start || today()).slice(0, 4), +String(ev.end || today()).slice(0, 4), +today().slice(0, 4)])].filter(y => y >= 2026).sort();
  const used = evHasRecs(ev), cf = B.conf === 'delev';
  return `<div class="ov-h"><h2>檔期設定</h2></div>
    <div class="tb-form">
      <label class="tb-f wide">檔期名稱<input class="inp" id="tb-e-name" data-e="name" value="${esc(ev.name)}" maxlength="40"></label>
      <label class="tb-f wide">地點<input class="inp" id="tb-e-place" data-e="place" value="${esc(ev.place || '')}" maxlength="40"></label>
      <label class="tb-f">開始日<input class="inp" type="date" id="tb-e-start" data-e="start" value="${esc(ev.start || '')}"></label>
      <label class="tb-f">結束日（長期的留空白）<input class="inp" type="date" id="tb-e-end" data-e="end" value="${esc(ev.end || '')}"></label>
      <label class="tb-f">預設時薪（元）<input class="inp" id="tb-e-rate" data-e="rate" value="${esc(ev.rate || '')}" inputmode="decimal"></label>
    </div>
    <p class="tb-err" id="tb-e-err" role="alert" hidden></p>
    <h3 class="tb-h3">支援項目（所有檔期共用）</h3>
    <p class="tb-sub">公司同事按「下班」時選的項目，可以選好幾個，不用寫數量；沒有列的他可以在「其他」自己寫。外包、移工還是自己寫做了什麼、做了多少。</p>
    <ul class="tb-items">${TC.jobsOf(c).map((j, i) => `<li>${esc(j)}<button type="button" data-tb="jobdel|${i}" aria-label="拿掉「${esc(j)}」">✕</button></li>`).join('') || '<li class="tb-sub">沒有項目，同事下班時自己寫。</li>'}</ul>
    <div class="tb-form tb-add"><label class="tb-f">新增項目<input class="inp" id="tb-j-name" data-keep="1" maxlength="20" placeholder="例如 貼標籤"></label>
      <button class="btn" type="button" data-tb="jobadd">加入</button></div>
    <h3 class="tb-h3">基本工資時薪（所有檔期共用）</h3>
    <div class="tb-form">${years.map(y => `<label class="tb-f">${y} 年<input class="inp" id="tb-mw-${y}" data-mw="${y}" value="${esc((c.minWage || {})[y] || '')}" inputmode="decimal" placeholder="${TC.MIN_WAGE[y] || ''}"></label>`).join('')}</div>
    <p class="tb-sub">空白＝用內建的（2026 年 196 元、2027 年 205 元，勞動部公告）。每年勞動部公告新的基本工資後，在這裡填下一年的。時薪低於當年基本工資，名單和統計會標紅提醒。</p>
    <h3 class="tb-h3">刪除檔期</h3>
    ${used ? '<p class="tb-sub">這個檔期有簽到紀錄，不能刪除（勞基法第 30 條：出勤紀錄要保存 5 年）。不用了可以到「簽到 QR Code」停用簽到。</p>'
      : `<p><button class="btn sm${cf ? ' danger-solid' : ' danger'}" type="button" data-tb="delev">${cf ? `確定刪除「${esc(ev.name)}」和名單？` : '刪除這個檔期'}</button></p>`}
    <p class="tb-sub">建立：${esc(when(ev.at))} ${esc(ev.by || '')}</p>`;
}
function saveEv(patch){
  const ev = curEv(); if (!ev) return;
  ST.save('tmp', Object.assign({}, ev, patch, {at:ev.at, by:ev.by, updatedAt:Date.now(), updatedBy:me()}));
}

/* ---------- 補登／修改（對話框） ---------- */
function openEdit(d, wid){
  const ev = curEv(), w = ev && workersAll(ev).find(x => x.id === wid);
  if (!w || !TC.isDate(d)) return;
  B.wk = null; B.edit = {d, wid, back:document.activeElement};
  const m = modalEl();
  const r = recOf(d, wid) || {}, nextDay = r.out > 0 && dayOf(r.out) !== d;
  const pB = TC.segMin(r, 'brk'), pL = TC.segMin(r, 'lv');   // 打卡算的分鐘數（沒打卡是 null）
  const sh = r.id ? TC.sharedDevices(recsOf(ev)).get(r.id) : null, shN = (sh || []).map(id => nameOf(ev, id));
  const orig = (r.in0 || r.out0 ? `本人簽到 ${r.in0 ? hmOf(r.in0) : '—'}、簽退 ${r.out0 ? hmOf(r.out0) + (dayOf(r.out0) !== d ? '（隔天）' : '') : '—'}` : '本人沒有用簽到頁簽到')
    + (shN.length ? `・同一支手機這天也幫 ${shN.join('、')} 簽` : '');
  m.innerHTML = `<div class="scrim" data-tbm="close"></div>
    <div class="m-panel narrow" role="dialog" aria-modal="true" aria-labelledby="tbm-title">
      <div class="p-head"><div class="p-title"><h2 id="tbm-title">${r.in > 0 || r.out > 0 ? '修改' : '補登'}：${esc(w.name)}${w.inner ? `（${KN[TC.kindOf(w)]}）` : ''} ${dmd(d)}</h2></div><button class="btn icon" type="button" data-tbm="close" aria-label="關閉">✕</button></div>
      <div class="m-body">
        <p class="tb-sub">${esc(orig)}${r.updatedBy ? `・最後修改 ${esc(when(r.updatedAt))} ${esc(r.updatedBy)}` : ''}</p>
        <div class="tb-form">
          <label class="tb-f">上班時間<input class="inp" type="time" id="tbm-in" value="${r.in > 0 ? hmOf(r.in) : ''}"></label>
          <label class="tb-f">下班時間<input class="inp" type="time" id="tbm-out" value="${r.out > 0 ? hmOf(r.out) : ''}"></label>
          <label class="tb-chk tb-f"><input type="checkbox" id="tbm-next"${nextDay ? ' checked' : ''}> 下班是隔天（跨過半夜）</label>
          <label class="tb-f">休息（分鐘）<input class="inp" id="tbm-brk" inputmode="numeric" value="${TC.brkSet(r) ? esc(r.brk) : ''}" placeholder="${pB == null ? '自動' : `打卡 ${pB}`}"></label>
          <label class="tb-f">暫離（分鐘）<input class="inp" id="tbm-lv" inputmode="numeric" value="${TC.lvSet(r) && (Number(r.lv) > 0 || pL != null || lvOpen(r)) ? esc(r.lv) : ''}" placeholder="${pL == null ? '0' : `打卡 ${pL}`}"></label>
        </div>
        ${TC.segsOf(r).length ? `<p class="tb-sub"><b>打卡：${esc(segText(r))}</b></p>` : ''}
        <p class="tb-sub">休息、暫離空白＝照本人打卡（沒打休息卡，滿 4 小時自動扣 30 分）；要改才填分鐘數。暫離＝中途離開、不算支援的時間。下班空白＝還沒下班。${r.brk0 != null || r.lv0 != null ? `本人填的：休息 ${esc(r.brk0 || 0)} 分、暫離 ${esc(r.lv0 || 0)} 分。` : ''}</p>
        <label class="tb-f">工作內容（${TC.kindOf(w) === 'inner' ? '支援項目' : '做什麼＋數量'}）<input class="inp" id="tbm-job" maxlength="200" value="${esc(r.job || '')}" placeholder="例如 ${TC.kindOf(w) === 'inner' ? '裝盒、宅配' : '折黃金盒 72、裝盒 120'}"></label>
        <label class="tb-f">原因（改時間、休息、暫離一定要寫）<input class="inp" id="tbm-why" maxlength="80" placeholder="例如 忘了簽退，現場負責人確認 18:00 下班"></label>
        <label class="tb-chk"><input type="checkbox" id="tbm-void"${r.void ? ' checked' : ''}> 作廢這一天（按錯、其實沒上班；不算時數和薪資，紀錄還留著）</label>
        <p class="tb-err" id="tbm-err" role="alert" hidden></p>
        ${r.fix && r.fix.length ? `<details class="tb-fix"><summary>修改紀錄（${r.fix.length}）</summary><ul>${r.fix.slice().reverse().map(f => `<li>${esc(when(f.at))} ${esc(f.by)}：${esc(f.why)}${f.chg ? `<br><span class="tb-sub">${esc(f.chg)}</span>` : ''}</li>`).join('')}</ul></details>` : ''}
      </div>
      <div class="m-foot"><button class="btn" type="button" data-tbm="close">取消</button><button class="btn primary" type="button" data-tbm="save">儲存</button></div>
    </div>`;
  m.hidden = false;
  const f = document.getElementById(r.in > 0 ? 'tbm-out' : 'tbm-in'); if (f) f.focus();
}
function closeEdit(){
  const m = document.getElementById('tbm'); if (m) m.hidden = true;
  const back = (B.edit && B.edit.back) || (B.wk && B.wk.back); B.edit = null; B.wk = null;
  if (back && back.isConnected) back.focus();
}
function modalEl(){
  let m = document.getElementById('tbm');
  if (!m) { m = document.createElement('div'); m.className = 'modal'; m.id = 'tbm'; document.body.appendChild(m); bindModal(m); }
  return m;
}
/** 名單上一個人：改身分、合併到別的名字、移除／刪除 */
function openWk(wid, keepBack){
  const ev = curEv(), w = ev && workersAll(ev).find(x => x.id === wid);
  if (!w) { closeEdit(); return; }
  const back = keepBack && B.wk ? B.wk.back : document.activeElement;
  B.edit = null; B.wk = {wid, back, conf:''};
  const m = modalEl(), recs = ST.list('tmpp').filter(r => r && r.w === wid), days = recs.filter(r => !r.void && r.in > 0).length;
  const others = workersAll(ev).filter(x => x.id !== wid);
  const src = w.auto ? `簽到時自己加入（${when(w.at)}）` : `${esc(w.by || '')} 加入（${when(w.at)}）`;
  m.innerHTML = `<div class="scrim" data-tbm="close"></div>
    <div class="m-panel narrow" role="dialog" aria-modal="true" aria-labelledby="tbm-title">
      <div class="p-head"><div class="p-title"><h2 id="tbm-title">${esc(w.name)}</h2></div><button class="btn icon" type="button" data-tbm="close" aria-label="關閉">✕</button></div>
      <div class="m-body">
        <p class="tb-sub">${src}・簽到 ${days} 天${(w.devs || []).length ? `・用過 ${w.devs.length} 支手機` : ''}${w.chk ? `・${esc(w.chkBy || '')} 確認過` : ''}</p>
        <h3 class="tb-h3">身分</h3>
        <p>現在是<b>${KN[TC.kindOf(w)]}（${w.inner ? '只算時數' : '算時數和薪資'}）</b>
          ${['inner', 'temp', 'mig'].filter(k => k !== TC.kindOf(w)).map(k => `<button class="btn sm" type="button" data-tbm="kind" data-k="${k}">改成${KN[k]}</button>`).join(' ')}</p>
        <h3 class="tb-h3">合併（名字打錯、同一個人有兩個名字）</h3>
        ${others.length ? `<div class="tb-form"><label class="tb-f wide">把「${esc(w.name)}」的簽到紀錄搬到<select class="inp" id="tbm-to"><option value="">選正確的名字</option>${others.map(x => `<option value="${esc(x.id)}">${esc(x.name)}${x.inner ? `（${KN[TC.kindOf(x)]}）` : ''}</option>`).join('')}</select></label>
          <button class="btn sm" type="button" data-tbm="merge">合併</button></div>
          <p class="tb-sub">合併後「${esc(w.name)}」從名單拿掉、不能再用來簽到；每一筆紀錄會記下原本的名字。</p>` : '<p class="tb-sub">名單上沒有別人可以合併。</p>'}
        <h3 class="tb-h3">${recs.length ? '移除' : '刪除'}</h3>
        <p><button class="btn sm danger" type="button" data-tbm="gone">${recs.length ? '從名單和統計移除' : '刪除'}</button></p>
        <p class="tb-sub">${recs.length ? '例如亂簽的、不是我們的人。簽到紀錄還留著（出勤紀錄要保存 5 年），可以在名單最下面「已移除」恢復。' : '還沒有簽到紀錄，可以直接刪除。'}</p>
        <p class="tb-err" id="tbm-err" role="alert" hidden></p>
      </div>
      <div class="m-foot"><button class="btn" type="button" data-tbm="close">關閉</button></div>
    </div>`;
  m.hidden = false;
  const f = m.querySelector('[data-tbm="kind"]'); if (f) f.focus();
}
/** 兩次確認：第一次按改字，5 秒內再按才做 */
function wkConfirm(b, key, text){
  const W = B.wk;
  if (W.conf === key && Date.now() - W.confT < 5000) { W.conf = ''; return true; }
  W.conf = key; W.confT = Date.now(); b.dataset.t0 = b.dataset.t0 || b.textContent; b.textContent = text; b.classList.add('danger-solid');
  setTimeout(() => { if (B.wk === W && W.conf === key && Date.now() - W.confT >= 5000) { W.conf = ''; b.textContent = b.dataset.t0; b.classList.remove('danger-solid'); } }, 5100);
  return false;
}
function wkAct(k, b){
  const ev = curEv(), W = B.wk, w = ev && W && workersAll(ev).find(x => x.id === W.wid);
  if (!w) { closeEdit(); return; }
  const err = document.getElementById('tbm-err'), fail = m => { err.textContent = m; err.hidden = false; };
  const stamp = {updatedAt:Date.now(), updatedBy:me()};
  if (k === 'kind') {
    const nk = b.dataset.k, nw = Object.assign({}, w, stamp, {inner:nk !== 'temp', mig:nk === 'mig'});
    if (nw.inner) {
      const base = TC.nameBase(TC.nameKey(w.name));   // 「王小明（A11）」用「王小明」對員工名單
      const hit = ST.list('staff').filter(x => x && x.id && x.on !== false && TC.nameKey(x.name) === base);
      if (hit.length === 1 && !nw.sid) { nw.sid = hit[0].id; nw.dept = nw.dept || String(hit[0].dept || '').slice(0, 20); }
    } else if (nw.rate == null) nw.rate = '';
    ST.save('tmp', nw);
    toast(nw.inner ? `${w.name} 改成${KN[nk]}（只算時數）` : `${w.name} 改成臨時工${rateOf(ev, nw) ? '' : '；還沒有時薪，請填'}`);
    render(); openWk(w.id, true);
  } else if (k === 'merge') {
    const to = (document.getElementById('tbm-to') || {}).value, dst = to && workersAll(ev).find(x => x.id === to);
    if (!dst) return fail('請先選要合併到哪一個名字。');
    const mine = ST.list('tmpp').filter(r => r && r.w === w.id), clash = [];
    const move = [], drop = [];
    for (const r of mine) {
      if (r.void) continue;   // 作廢的留在原本的名字下
      const o = recOf(r.date, dst.id);
      if (o && !o.void) { clash.push(r.date); continue; }
      const nr = Object.assign({}, r, {id:r.date + '|' + dst.id, w:dst.id, w0:w.id, n0:w.name}, stamp);
      nr.fix = (Array.isArray(r.fix) ? r.fix : []).concat([{at:Date.now(), by:me(), why:`合併名字：「${w.name}」→「${dst.name}」`, chg:''}]);
      move.push(nr); drop.push(r.id);
      if (o && o.void) { move.push(Object.assign({}, o, {id:o.date + '|' + w.id, w:w.id}, stamp)); }   // 對方那天作廢的換過來，兩筆都留著
    }
    if (clash.length) return fail(`這幾天兩個名字都有簽到，不能直接合併：${clash.sort().map(md).join('、')}。請先到「修改」把多的那一天作廢再合併。`);
    if (!wkConfirm(b, 'merge', `確定把「${w.name}」合併到「${dst.name}」？`)) return;
    if (move.length) ST.saveMany('tmpp', move);
    const keepIds = new Set(move.map(r => r.id)), del = drop.filter(id => !keepIds.has(id));
    if (del.length) ST.removeMany('tmpp', del);
    const devs = [...new Set([].concat(dst.devs || [], w.devs || []))].slice(-5);
    ST.saveMany('tmp', [Object.assign({}, dst, stamp, {devs}), Object.assign({}, w, stamp, {on:false, gone:true, mergedTo:dst.id, goneAt:Date.now(), goneBy:me()})]);
    closeEdit(); toast(`已把「${w.name}」合併到「${dst.name}」（${drop.length} 天紀錄）`); render();
  } else if (k === 'gone') {
    const has = hasRecs(w.id);
    if (!wkConfirm(b, 'gone', has ? `確定移除「${w.name}」？` : `確定刪除「${w.name}」？`)) return;
    if (has) ST.save('tmp', Object.assign({}, w, stamp, {on:false, gone:true, goneAt:Date.now(), goneBy:me()}));
    else ST.remove('tmp', w.id);
    closeEdit(); toast(has ? `已移除「${w.name}」，紀錄還留著` : `已刪除「${w.name}」`); render();
  }
}
function saveEdit(){
  const E = B.edit; if (!E) return;
  const ev = curEv(), d = E.d, wid = E.wid, err = document.getElementById('tbm-err');
  const v = id => (document.getElementById(id) || {}).value || '', chk = id => !!(document.getElementById(id) || {}).checked;
  const fail = m => { err.textContent = m; err.hidden = false; };
  const why = v('tbm-why').trim(), vd = chk('tbm-void'), hi = v('tbm-in'), ho = v('tbm-out'), bs = v('tbm-brk').trim(), ls = v('tbm-lv').trim(), job = v('tbm-job').trim().replace(/\s+/g, ' ').slice(0, 200);
  const tin = hi ? msOf(d, hi) : 0;
  let tout = ho ? msOf(chk('tbm-next') ? addDays(d, 1) : d, ho) : 0;
  if (hi && isNaN(tin)) return fail('上班時間看不懂。');
  if (ho && isNaN(tout)) return fail('下班時間看不懂。');
  if (!vd && !tin) return fail('請填上班時間（或勾「作廢這一天」）。');
  if (tin && tout && tout <= tin) {
    if (!chk('tbm-next') && msOf(addDays(d, 1), ho) - tin <= 20 * 3600000) tout = msOf(addDays(d, 1), ho);   // 下班比上班早：當成隔天
    else return fail('下班時間要比上班晚。');
  }
  if (tin && tout && tout - tin > 24 * 3600000) return fail('上下班不能超過 24 小時。');
  if (bs && !/^\d{1,3}$/.test(bs)) return fail('休息請填分鐘數（數字），或空白＝照打卡。');
  if (ls && !/^\d{1,3}$/.test(ls)) return fail('暫離請填分鐘數（數字）。');
  if (tin && tout && (+bs || 0) + (+ls || 0) > (tout - tin) / 60000) return fail('休息加暫離比上班時間還長。');
  const cur = recOf(d, wid), r = Object.assign({id:d + '|' + wid, date:d, ev:ev.id, w:wid}, cur || {});
  const chg = [], hm = ms => ms > 0 ? hmOf(ms) + (dayOf(ms) !== d ? '（隔天）' : '') : '空白';
  if ((r.in || 0) !== tin) chg.push(`上班 ${hm(r.in)}→${hm(tin)}`);
  if ((r.out || 0) !== tout) chg.push(`下班 ${hm(r.out)}→${hm(tout)}`);
  const ob = TC.brkSet(r) ? Number(r.brk) : null, nb = bs === '' ? null : Number(bs);
  const pB = TC.segMin(r, 'brk'), pL = TC.segMin(r, 'lv'), autoB = pB == null ? '自動' : `打卡 ${pB} 分`;
  if (ob !== nb) chg.push(`休息 ${ob == null ? autoB : ob + ' 分'}→${nb == null ? autoB : nb + ' 分'}`);
  // 暫離：有打卡時空白＝照打卡；沒打卡時空白＝0（跟以前一樣）
  const ol = TC.lvSet(r) ? Number(r.lv) : null, nl = ls === '' ? null : Number(ls), jobChg = (r.job || '') !== job, lvChg = pL == null && !lvOpen(r) ? (ol || 0) !== (nl || 0) : ol !== nl;
  const lvT = v => v == null ? (pL == null ? '0 分' : `打卡 ${pL} 分`) : v + ' 分';
  if (lvChg) chg.push(`暫離 ${lvT(ol)}→${lvT(nl)}`);
  if (!!r.void !== vd) chg.push(vd ? '作廢' : '取消作廢');
  if (!chg.length && !jobChg) return fail('沒有改任何東西。');
  if (chg.length && !why) return fail('請寫修改原因。');
  if (tin) r.in = tin; else delete r.in;
  if (tout) r.out = tout; else delete r.out;
  if (nb == null) delete r.brk; else r.brk = nb;
  if (lvChg) { if (nl == null) delete r.lv; else r.lv = nl; }
  if (jobChg) r.job = job;
  if (vd) r.void = true; else delete r.void;
  if (chg.length) r.fix = (Array.isArray(r.fix) ? r.fix : []).concat([{at:Date.now(), by:me(), why:why.slice(0, 80), chg:chg.join('、')}]);
  r.updatedAt = Date.now(); r.updatedBy = me();
  ST.save('tmpp', r);
  closeEdit();
  toast('已儲存');
  render();
}
function bindModal(m){
  m.addEventListener('click', e => { const b = e.target.closest('[data-tbm]'); if (!b) return; const k = b.dataset.tbm; if (k === 'close') closeEdit(); else if (k === 'save') saveEdit(); else if (B.wk) wkAct(k, b); });
  m.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); closeEdit(); return; }
    if (e.key === 'Enter' && B.edit && e.target.matches('input:not([type="checkbox"])')) { e.preventDefault(); saveEdit(); return; }
    if (e.key === 'Tab') {   // 鍵盤焦點留在對話框裡
      const f = [...m.querySelectorAll('button, input, select, summary')].filter(x => !x.disabled && x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  m.addEventListener('input', () => { const er = document.getElementById('tbm-err'); if (er) er.hidden = true; });
  m.addEventListener('change', () => { const er = document.getElementById('tbm-err'); if (er) er.hidden = true; });
}

/* ---------- 事件 ---------- */
function setTab(k, focus){
  if (!TABS.some(t => t[0] === k)) return;
  B.tab = k; B.conf = ''; lsSet(TAB_KEY, k);
  render();
  if (focus) { const b = document.getElementById('tb-t-' + k); if (b) b.focus(); }
}
function confirm2(key){   // 要按兩次的按鈕：第一次變「確定…？」，5 秒內再按一次才做
  if (B.conf === key && Date.now() - B.confT < 5000) { B.conf = ''; return true; }
  B.conf = key; B.confT = Date.now(); render();
  setTimeout(() => { if (B.conf === key && Date.now() - B.confT >= 5000) { B.conf = ''; render(); } }, 5100);
  return false;
}
function onAct(a, el){
  const [k, x, y] = a.split('|'), ev = curEv();
  if (k === 'new') { B.newEv = true; render(); const i = document.getElementById('tb-n-name'); if (i) i.focus(); }
  else if (k === 'cancel-new') { B.newEv = false; render(); }
  else if (k === 'create') createEv();
  else if (k === 'day') { const base = TC.isDate(B.day) ? B.day : today(); B.day = x === '0' ? '' : addDays(base, +x); render(); }
  else if (k === 'edit') openEdit(x, y);
  else if (k === 'kind') { if (KN[x]) { B.kind = x; lsSet(KIND_KEY, x); render(); } }
  else if (k === 'mon' && ev) { B.month = addMonth(sheetMonth(ev), +x); render(); }
  else if (k === 'sheetx') exportSheet();
  else if (k === 'mrow') {
    const v = id => (document.getElementById(id) || {}).value || '', d = v('tb-m-date'), wid = v('tb-m-who');
    if (!TC.isDate(d) || !wid) { toast('請選日期和夥伴；名單上沒有的人先到「名單」加入'); return; }
    openEdit(d, wid);
  }
  else if (k === 'add-mig') {
    const i = document.getElementById('tb-g-name'), e = document.getElementById('tb-g-err'), name = (i ? i.value : '').trim().replace(/\s+/g, ' ').slice(0, 30);
    if (!name) { e.textContent = '請輸入姓名。'; e.hidden = false; return; }
    const base = TC.nameKey(name), hit = ST.list('staff').filter(s => s && s.id && s.on !== false && TC.nameKey(s.name) === base);
    if (addInner(Object.assign({name, mig:true}, hit.length === 1 ? {sid:hit[0].id, dept:String(hit[0].dept || '').slice(0, 20)} : null))) { i.value = ''; render(); const j = document.getElementById('tb-g-name'); if (j) j.focus(); }
  }
  else if (k === 'vnew') {
    if (viewLink() && !confirm2('vnew')) return;
    ST.save('tmp', {id:'_view', t:newToken(), on:true, at:Date.now(), by:me()}); toast('已產生主管連結（舊的連結失效）'); render();
  }
  else if (k === 'voff') { const l = viewLink(); if (!l || !confirm2('voff')) return; ST.save('tmp', Object.assign({}, l, {on:false, at:Date.now(), by:me()})); toast('已停用主管連結，主管打不開了'); render(); }
  else if (k === 'vcopy') { const l = viewLink(); if (l) (navigator.clipboard ? navigator.clipboard.writeText(viewUrl(l.t)) : Promise.reject()).then(() => toast('已複製主管連結'), () => toast('沒辦法自動複製，請手動選取連結複製')); }
  else if (k === 'jobadd' || k === 'jobdel') {
    const c = cfg(), js = TC.jobsOf(c), i = document.getElementById('tb-j-name');
    if (k === 'jobdel') js.splice(+x, 1);
    else {
      const v = (i ? i.value : '').trim().replace(/\s+/g, ' ').replace(/、/g, '／').slice(0, 20);
      if (!v) { toast('請輸入項目名稱'); if (i) i.focus(); return; }
      if (js.includes(v)) { toast(`已經有「${v}」了`); return; }
      js.push(v); i.value = '';
    }
    ST.save('tmp', Object.assign({}, c, {id:'_cfg', jobs:js, at:Date.now(), by:me()}));
    toast('已儲存支援項目'); render();
    const j = document.getElementById('tb-j-name'); if (j) j.focus();
  }
  else if (k === 'add') addOne();
  else if (k === 'addstaff') {
    const s = ST.get('staff', x); if (!s) return;
    if (addInner({name:String(s.name).trim().replace(/\s+/g, ' ').slice(0, 30), dept:String(s.dept || '').slice(0, 20), sid:s.id})) { render(); const i = document.getElementById('tb-s-q'); if (i) i.focus(); }
  }
  else if (k === 'add-inner') {
    const v = id => (document.getElementById(id) || {}).value || '', e = document.getElementById('tb-i-err');
    const name = v('tb-i-name').trim().replace(/\s+/g, ' ').slice(0, 30), dept = v('tb-i-dept').trim().slice(0, 20);
    if (!name) { e.textContent = '請輸入姓名。'; e.hidden = false; return; }
    B.manual = true;
    if (addInner({name, dept})) { ['tb-i-name', 'tb-i-dept'].forEach(id => { const i = document.getElementById(id); if (i) i.value = ''; }); render(); const i = document.getElementById('tb-i-name'); if (i) i.focus(); }
  }
  else if (k === 'paste') { B.paste = !B.paste; render(); if (B.paste) { const t = document.getElementById('tb-paste'); if (t) t.focus(); } }
  else if (k === 'paste-add') {
    const t = document.getElementById('tb-paste'), {out, bad} = parsePaste(t ? t.value : ''), e = document.getElementById('tb-a-err');
    if (!out.length) { e.textContent = '看不懂貼上的內容：每一行要有姓名。'; e.hidden = false; return; }
    const r = addWorkers(out);
    B.paste = !!bad.length;
    render();
    const msg = [`加入 ${r.n} 人`, r.skip.length ? `名單裡已經有、沒加：${r.skip.slice(0, 6).join('、')}` : '', bad.length ? `看不懂的 ${bad.length} 行留在框裡` : ''].filter(Boolean).join('；');
    if (bad.length) { const t2 = document.getElementById('tb-paste'); if (t2) t2.value = bad.join('\n'); }
    toast(msg);
  }
  else if (k === 'wk') openWk(x);
  else if (k === 'chk' || k === 'chkall') {
    const ws = ev ? workersAll(ev).filter(w => isNew(w) && (k === 'chkall' || w.id === x)) : [];
    if (!ws.length) return;
    ST.saveMany('tmp', ws.map(w => Object.assign({}, w, {chk:true, chkAt:Date.now(), chkBy:me()})));
    toast(ws.length > 1 ? `已確認 ${ws.length} 位` : `已確認 ${ws[0].name}`); render();
  }
  else if (k === 'undo' && ev) {
    const w = workersAny(ev).find(z => z.id === x && z.gone && !z.mergedTo); if (!w) return;
    if (workersAll(ev).some(z => TC.nameKey(z.name) === TC.nameKey(w.name))) { toast(`名單上已經有「${w.name}」了，請先改名再恢復`); return; }
    const nw = Object.assign({}, w, {on:true, updatedAt:Date.now(), updatedBy:me()}); delete nw.gone; delete nw.goneAt; delete nw.goneBy;
    ST.save('tmp', nw); toast(`已恢復「${w.name}」`); render();
  }
  else if (k === 'open') { if (B.open.has(x)) B.open.delete(x); else B.open.add(x); render(); }
  else if (k === 'xlsx') exportXlsx();
  else if (k === 'poster' && ev) poster(ev);
  else if (k === 'copy' && ev) { const u = linkOf(ev.t); (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => toast('已複製簽到連結'), () => toast('沒辦法自動複製，請手動選取連結複製')); }
  else if (k === 'regen' && ev) { if (!confirm2('regen')) return; saveEv({t:newToken(), on:true}); toast('已換新的 QR Code，舊的已失效；請重新印海報'); render(); }
  else if (k === 'off' && ev) { if (!confirm2('off')) return; saveEv({on:false}); toast('已停用簽到'); render(); }
  else if (k === 'on' && ev) { saveEv({on:true}); toast('已開放簽到'); render(); }
  else if (k === 'delev' && ev) {
    if (evHasRecs(ev)) return;
    if (!confirm2('delev')) return;
    ST.removeMany('tmp', [ev.id].concat(workersAll(ev).map(w => w.id)));
    B.ev = ''; lsSet(EV_KEY, ''); B.tab = 'today'; toast(`已刪除「${ev.name}」`); render();
  }
}
function bind(root){
  root.addEventListener('click', e => {
    const tb = e.target.closest('[data-tb-tab]');
    if (tb && root.contains(tb)) { setTab(tb.dataset.tbTab); return; }
    const b = e.target.closest('[data-tb]');
    if (b && root.contains(b) && !b.disabled) onAct(b.dataset.tb, b);
  });
  root.addEventListener('keydown', e => {
    const tb = e.target.closest && e.target.closest('#tb-tabs [data-tb-tab]');
    if (tb) {
      const ks = TABS.map(t => t[0]), i = ks.indexOf(tb.dataset.tbTab);
      const n = {ArrowRight:i + 1, ArrowLeft:i - 1, Home:0, End:ks.length - 1}[e.key];
      if (n == null) return;
      e.preventDefault(); setTab(ks[(n + ks.length) % ks.length], true); return;
    }
    if (e.key === 'Enter' && e.target.matches('#tb-a-name, #tb-a-rate')) { e.preventDefault(); addOne(); }
    if (e.key === 'Enter' && e.target.matches('#tb-i-name, #tb-i-dept')) { e.preventDefault(); onAct('add-inner'); }
    if (e.key === 'Enter' && e.target.id === 'tb-j-name') { e.preventDefault(); onAct('jobadd'); }
    if (e.key === 'Enter' && e.target.id === 'tb-g-name') { e.preventDefault(); onAct('add-mig'); }
    if (e.key === 'Enter' && e.target.matches('.tb-cell')) { e.preventDefault(); e.target.blur(); }
    if (e.key === 'Enter' && e.target.id === 'tb-s-q') { e.preventDefault(); const f = document.querySelector('#tb-s-res [data-tb^="addstaff|"]'); if (f) f.click(); }
    if (e.key === 'Enter' && e.target.matches('#tb-n-name, #tb-n-place, #tb-n-rate')) { e.preventDefault(); createEv(); }
  });
  root.addEventListener('input', e => {
    if (e.target.id !== 'tb-s-q') return;
    B.sq = e.target.value; const ev = curEv(), box = document.getElementById('tb-s-res'); if (ev && box) box.innerHTML = staffPicks(ev);
  });
  root.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('details.tb-manual')) B.manual = e.target.open; }, true);
  root.addEventListener('change', e => {
    const t = e.target, ev = curEv();
    if (t.id === 'tb-ev') { B.ev = t.value; lsSet(EV_KEY, t.value); B.day = ''; B.month = ''; B.statM = ''; B.open.clear(); B.conf = ''; render(); return; }
    if (t.id === 'tb-day') { B.day = TC.isDate(t.value) ? t.value : ''; render(); return; }
    if (t.id === 'tb-mon') { B.month = t.value; render(); return; }
    if (t.id === 'tb-stat-m') { B.statM = t.value; render(); return; }
    if (!ev) return;
    if (t.dataset.job) {   // 總表直接改工作內容（不是出勤時間，不用寫原因；本人原本填的留在 job0）
      const r = ST.get('tmpp', t.dataset.job), job = String(t.value).trim().replace(/\s+/g, ' ').slice(0, 200);
      if (r && (r.job || '') !== job) { ST.save('tmpp', Object.assign({}, r, {job, updatedAt:Date.now(), updatedBy:me()})); toast('已儲存工作內容'); }
      return;
    }
    if (t.dataset.w && t.dataset.f) {
      const w = workersAll(ev).find(x => x.id === t.dataset.w); if (!w) return;
      const f = t.dataset.f, val = f === 'on' ? t.checked : f === 'rate' ? num(t.value) : String(t.value).trim().slice(0, f === 'name' ? 30 : 20);
      if (f === 'name' && !val) { t.value = w.name; toast('姓名不能空白'); return; }
      if (f === 'name' && workersAll(ev).some(x => x.id !== w.id && TC.nameKey(x.name) === TC.nameKey(val))) { toast(`名單裡已經有「${val}」了，簽到會分不出來，請在名字後面加註記`); }
      ST.save('tmp', Object.assign({}, w, {[f]:val, updatedAt:Date.now(), updatedBy:me()}));
      render();
    } else if (t.dataset.e) {
      const f = t.dataset.e, err = document.getElementById('tb-e-err');
      let val = f === 'rate' ? num(t.value) : String(t.value).trim();
      const ne = Object.assign({}, ev, {[f]:val});
      const msg = f === 'name' && !val ? '檔期名稱不能空白。' : (f === 'start' && !TC.isDate(val)) || (f === 'end' && val && !TC.isDate(val)) ? '請選日期。' : ne.end && ne.end < ne.start ? '結束日不能比開始日早。' : '';
      if (msg) { err.textContent = msg; err.hidden = false; t.value = ev[f] || ''; return; }
      err.hidden = true;
      saveEv({[f]:val}); toast('已儲存'); render();
    } else if (t.dataset.mw) {
      const c = cfg(), mw = Object.assign({}, c.minWage || {}), y = t.dataset.mw, v = num(t.value);
      if (v) mw[y] = v; else delete mw[y];
      ST.save('tmp', Object.assign({}, c, {id:'_cfg', minWage:mw, at:Date.now(), by:me()}));
      toast('已儲存基本工資'); render();
    }
  });
}

window.HRTemp = {
  init: ctx => { B.ctx = ctx || {}; },
  render,
  /** 頁籤徽章：今天上班中的人數（所有檔期） */
  badge: () => { try { if (!can()) return 0; const t = today(); return evs().reduce((n, ev) => n + workersAll(ev).filter(w => stateOf(ev, w, t).k === 'in').length, 0); } catch { return 0; } },
  _parsePaste: parsePaste
};
})();
