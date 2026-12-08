/* 離職流程（2026-12-08，v106）：「新進人員・勞健保」頁上方的「入職｜離職」頁籤，離職人員一人一張清單。
 * 資料類別 offboard（雲端同步，跟 hires 一樣所有登入的人讀得到；身分證號畫面上只給有「查看證件」權限的人看）：
 *   { id, sid: 員工名單（staff）的 id, no: 員工編號, name, dept, title, last: 最後工作日 YYYY-MM-DD, note,
 *     st: { sign, ins, apollo, fy, staff, pay: {at, by} }（打勾的步驟；歸還物品看 ret，員工名單標離職也看 staff.on）,
 *     ret: { key, uniform, badge, device: 'y' 已歸還 | 'na' 沒有借, other: 其他物品, otherSt: 'y' },
 *     ins: { type: '3'|'2', fname: 退保檔的姓名, idNo, arc: 居留證統一證號, birth, foreign: ''|Y|1|2|L, why: '1' 離職 | '2' 退休, at, by },
 *     insExp: { at, by, n }（雲端後端 offExport_ 匯出退保檔時寫）, createdAt, createdBy, updatedAt, updatedBy }
 * 退保檔：勞保局 e 化服務系統「批次退保」三合一（16 欄）／二合一（8 欄），由雲端後端 offExport_ 產生（第 46 版起）。
 * 還缺什麼的規則（obMiss）和後端 offMissing_ 相同，改一邊要改另一邊。 */
(function(){
'use strict';
const ST = window.HRStore, AU = window.HRAuth;
const $ = s => document.querySelector(s);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const md = s => isDate(s) ? `${+s.slice(5, 7)}/${+s.slice(8, 10)}` : '';
const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
const fmtTime = ts => { if (typeof ts !== 'number' || !isFinite(ts)) return ''; const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const rid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const maskId = s => { s = String(s || ''); return s.length > 5 ? s.slice(0, 2) + '*'.repeat(s.length - 5) + s.slice(-3) : s; };

let ctx = {toast: () => {}, canEdit: () => false, canPii: () => false, me: () => '我', hires: () => [], inCount: () => 0, render: () => {}};
const KEY = 'cd_pv_mode';
const O = {mode: (() => { try { return localStorage.getItem(KEY) === 'off' ? 'off' : 'in'; } catch { return 'in'; } })(),
  open: new Set(), adding: false, msg: {}, busy: false, focus: '', delAsk: '', coEdit: false};

const STEPS = [
  {k:'sign',   t:'簽離職單',             h:'離職單簽好、收回'},
  {k:'items',  t:'歸還物品',             h:'每一樣按「已歸還」或「沒有借」'},
  {k:'ins',    t:'勞保、就保、健保退保', h:'勞保、就保、勞退：最後工作日當天申報；健保：3 日內'},
  {k:'apollo', t:'Apollo 標離職',        h:'在 Apollo 把這位設成離職（填離職日）'},
  {k:'fy',     t:'方圓員福移除',         h:'到方圓員福把這位移除；不用的也打勾'},
  {k:'staff',  t:'看板員工名單標離職',   h:'標了之後就不用排班（這個月已經排的班還在）'},
  {k:'pay',    t:'薪資做離職拋轉',       h:'薪資作業時：APOLLO\\Attendance\\結算作業，先做離職拋轉再做一般結算'}
];
const ITEMS = [['key', '鑰匙'], ['uniform', '制服'], ['badge', '識別證／門禁卡'], ['device', '電腦、手機等設備']];
const FR = [['', '本國籍'], ['Y', '外籍'], ['1', '外籍配偶（含港澳配偶）'], ['2', '大陸配偶'], ['L', '永居外專']];
const GRP = [['1', '台北業務組'], ['2', '北區業務組'], ['3', '中區業務組'], ['4', '南區業務組'], ['5', '高屏業務組'], ['6', '東區業務組']];

const all = () => (ST.list('offboard') || []).filter(r => r && r.id && r.name);
const get = id => all().find(r => r.id === id);
const staffOf = r => r && r.sid ? (ST.list('staff') || []).find(s => s && s.id === r.sid) : null;
const insCo = () => { const c = (ST.get('tpl', '_cfg') || {}).ins; return c && typeof c === 'object' ? c : {}; };
function itemsLeft(r){
  const ret = r.ret || {}, left = ITEMS.filter(([k]) => ret[k] !== 'y' && ret[k] !== 'na').map(x => x[1]);
  if (String(ret.other || '').trim() && ret.otherSt !== 'y') left.push(String(ret.other).trim());
  return left;
}
function stepDone(r, k){
  if (k === 'items') return !itemsLeft(r).length;
  if (k === 'staff') { const s = staffOf(r); if (s && s.on === false) return true; }
  return !!(r.st && r.st[k]);
}
const doneN = r => STEPS.filter(s => stepDone(r, s.k)).length;
const isDone = r => doneN(r) === STEPS.length;
/** 退保檔還缺什麼：規則和雲端後端 offMissing_ 相同 */
function obMiss(r){
  const co = insCo(), i = r.ins || {}, t = i.type === '2' ? '2' : '3', m = [];
  if (!/^\d{8}$/.test(co.no || '')) m.push('公司保險證號（8 位數字）');
  if (!/^[A-Z]$/.test(String(co.chk || '').toUpperCase())) m.push('保險證號檢查碼');
  if (t === '3' && !/^\d{9}$/.test(co.nhi || '')) m.push('健保投保單位代號（9 位數字）');
  if (t === '3' && !/^[1-6]$/.test(co.grp || '')) m.push('健保業務組別');
  if (!i.idNo) m.push('身分證號');
  if (!(i.fname || r.name)) m.push('姓名');
  if (!isDate(i.birth || '')) m.push('生日');
  if (t === '3' && !isDate(r.last || '')) m.push('最後工作日');
  if (i.foreign && !i.arc) m.push('居留證統一證號');
  return m;
}
/** 看板上「新進人員」的資料（報到連結填的身分證號、生日），名字對得上一位才帶 */
function hireOf(name){
  const n = String(name || '').replace(/\s/g, '');
  if (!n) return null;
  const hit = ctx.hires().filter(h => h && h.ap && h.ap.idNo && [h.name, (h.ap.last || '') + (h.ap.first || ''), h.ap.en].some(x => x && String(x).replace(/\s/g, '') === n));
  return hit.length === 1 ? hit[0] : null;
}
function insFromHire(h){
  const ap = h.ap || {}, i = h.ins || {};
  const fr = typeof i.foreign === 'string' ? i.foreign : (ap.nat && ap.nat !== '台灣' ? 'Y' : '');
  return {type: i.type === '2' || (fr && i.type !== '3') ? '2' : '3', fname: fr && ap.en ? ap.en : ((ap.last || '') + (ap.first || '')) || h.name || '',
    idNo: ap.idNo || '', arc: ap.idType === '台灣居留證' ? ap.idNo || '' : '', birth: isDate(ap.birth || '') ? ap.birth : '', foreign: fr, why: '1', from: h.id};
}
function save(r, fn){
  const cur = get(r.id) || r, next = JSON.parse(JSON.stringify(cur));
  fn(next);
  next.updatedAt = Date.now(); next.updatedBy = ctx.me();
  ST.save('offboard', next);
}
const say = (id, text, err) => { O.msg[id] = {text, err:!!err}; };

/* ---------- 總覽「需要處理」 ---------- */
function alerts(){
  const t = today(), out = [];
  for (const r of all()) {
    if (isDone(r) || stepDone(r, 'ins') || !isDate(r.last || '')) continue;
    const d = dayDiff(t, r.last);
    if (d < 0) out.push({r, sev:3, text:`最後工作日過了 ${-d} 天・還沒退保`, cls:'danger'});
    else if (d === 0) out.push({r, sev:2, text:'今天最後一天・須當日退保', cls:'warn'});
    else if (d <= 3) out.push({r, sev:1, text:`${d} 天後離職・準備退保`, cls:'warn'});
  }
  return out.sort((a, b) => b.sev - a.sev || String(a.r.last).localeCompare(String(b.r.last)));
}
function alertRows(){
  return alerts().map(a => `<li><button class="ov-row" type="button" data-go="pipeline" data-off-focus="${esc(a.r.id)}"><span class="ov-who"><span class="ov-name">${esc(a.r.name)}</span><span class="ov-sub">${esc(['離職', a.r.dept, `最後工作日 ${md(a.r.last)}`].filter(Boolean).join('・'))}</span></span><span class="chip ${a.cls}">${esc(a.text)}</span></button></li>`).join('');
}

/* ---------- 畫面 ---------- */
function segHTML(){
  const n = all().filter(r => !isDone(r)).length, inN = ctx.inCount();
  const b = (k, t, c) => `<button class="pv-tab" type="button" role="tab" id="pv-tab-${k}" aria-selected="${O.mode === k}" aria-controls="${k === 'off' ? 'off-panel' : 'board'}" data-pv="${k}">${t}${c ? `<span>${c}</span>` : ''}</button>`;
  return b('in', '入職', inN) + b('off', '離職', n);
}
function lastChip(r){
  if (!isDate(r.last || '')) return '<span class="chip warn">還沒填最後工作日</span>';
  const d = dayDiff(today(), r.last);
  return d === 0 ? '<span class="chip warn">今天最後一天</span>' : `<span class="chip">最後工作日 ${md(r.last)}${d < 0 ? '（已過）' : ''}</span>`;
}
function stepExtra(r, k, ed){
  const id = esc(r.id);
  if (k === 'items') {
    const ret = r.ret || {};
    const seg = (key, label) => `<div class="ob-it"><span class="ob-it-n">${esc(label)}</span><span class="ob-seg" role="group" aria-label="${esc(label)}">`
      + `<button class="btn sm" type="button" id="ob-${id}-r-${key}-y" data-ob-ret="${key}" data-v="y" data-id="${id}" aria-pressed="${ret[key] === 'y'}"${ed ? '' : ' disabled'}>已歸還</button>`
      + `<button class="btn sm" type="button" id="ob-${id}-r-${key}-na" data-ob-ret="${key}" data-v="na" data-id="${id}" aria-pressed="${ret[key] === 'na'}"${ed ? '' : ' disabled'}>沒有借</button></span></div>`;
    const other = String(ret.other || '');
    return `<div class="ob-items">${ITEMS.map(([key, label]) => seg(key, label)).join('')}
      <div class="ob-it ob-other"><label class="vh" for="ob-${id}-other">其他物品</label><input class="inp" id="ob-${id}-other" value="${esc(other)}" maxlength="60" placeholder="其他（例如：置物櫃鑰匙）"${ed ? '' : ' disabled'}>
        ${ed ? `<button class="btn sm" type="button" data-ob-act="other-save" data-id="${id}">記下</button>` : ''}
        ${other ? `<button class="btn sm" type="button" id="ob-${id}-r-other" data-ob-act="other-ret" data-id="${id}" aria-pressed="${ret.otherSt === 'y'}"${ed ? '' : ' disabled'}>已歸還</button>` : ''}</div>
      ${ed && ITEMS.some(([key]) => !ret[key]) ? `<button class="link" type="button" data-ob-act="ret-none" data-id="${id}">剩下的都沒有借</button>` : ''}</div>`;
  }
  if (k === 'ins') return insHTML(r, ed);
  if (k === 'staff') {
    const s = staffOf(r);
    if (!r.sid) return '<p class="muted">不在看板員工名單裡，做完直接打勾。</p>';
    if (!s) return '<p class="muted">員工名單裡找不到這位了（可能被刪掉），做完直接打勾。</p>';
    if (s.on === false) return `<p class="muted">員工名單已經標成離職${s.end ? `（離職日 ${md(s.end)}）` : ''}。</p>`;
    return ed ? `<div class="fl-row"><button class="btn sm" type="button" data-ob-act="staff-off" data-id="${id}">在員工名單標成離職</button><span class="muted">也可以等 25 號「從 Apollo 讀員工名單」時一起標</span></div>` : '';
  }
  return '';
}
function insHTML(r, ed){
  const id = esc(r.id), co = insCo(), i = r.ins || {}, t = i.type === '2' ? '2' : '3', pii = ctx.canPii(), miss = obMiss(r);
  const opt = (list, v) => list.map(([k, n]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(n)}</option>`).join('');
  const f = (k, label, html, cls) => `<div class="f${cls ? ' ' + cls : ''}" data-obf="${k}"><label for="ob-${id}-${k}">${label}</label>${html}</div>`;
  const dis = ed ? '' : ' disabled';
  const coOk = /^\d{8}$/.test(co.no || '') && /^[A-Za-z]$/.test(co.chk || '') && /^\d{9}$/.test(co.nhi || '') && /^[1-6]$/.test(co.grp || '');
  const coHTML = O.coEdit || !coOk ? `<div class="grid2 ob-co">
      ${f('co-no', '公司保險證號（8 位數字）', `<input class="inp" id="ob-${id}-co-no" data-obco="no" value="${esc(co.no || '')}" inputmode="numeric" maxlength="8"${dis}>`)}
      ${f('co-chk', '保險證號檢查碼（第 9 碼英文）', `<input class="inp" id="ob-${id}-co-chk" data-obco="chk" value="${esc(co.chk || '')}" maxlength="1"${dis}>`)}
      ${f('co-nhi', '健保投保單位代號（9 位數字）', `<input class="inp" id="ob-${id}-co-nhi" data-obco="nhi" value="${esc(co.nhi || '')}" inputmode="numeric" maxlength="9"${dis}>`)}
      ${f('co-grp', '健保業務組別', `<select class="inp" id="ob-${id}-co-grp" data-obco="grp"${dis}><option value="">請選擇</option>${opt(GRP, co.grp || '')}</select>`)}
    </div>${ed ? `<div class="fl-row"><button class="btn sm" type="button" data-ob-act="co-save" data-id="${id}">儲存公司投保資料</button><span class="muted">跟加保用的是同一份</span></div>` : ''}`
    : `<p class="muted">公司：保險證號 ${esc(co.no)}${esc(String(co.chk).toUpperCase())}・健保投保單位 ${esc(co.nhi)}・${esc((GRP.find(g => g[0] === co.grp) || [])[1] || '')}${ed ? ` <button class="link" type="button" data-ob-act="co-edit" data-id="${id}">修改</button>` : ''}</p>`;
  const idHTML = pii ? `<input class="inp" id="ob-${id}-idNo" data-obi="idNo" value="${esc(i.idNo || '')}" maxlength="20" autocomplete="off"${dis}>`
    : `<span class="ob-ro" id="ob-${id}-idNo">${i.idNo ? esc(maskId(i.idNo)) : '還沒填'}</span>`;
  const arcHTML = pii ? `<input class="inp" id="ob-${id}-arc" data-obi="arc" value="${esc(i.arc || '')}" maxlength="20" autocomplete="off"${dis}>`
    : `<span class="ob-ro" id="ob-${id}-arc">${i.arc ? esc(maskId(i.arc)) : '還沒填'}</span>`;
  const h = !i.idNo && ed ? hireOf(r.name) : null;
  const ex = r.insExp ? `<p class="muted">已在 ${esc(fmtTime(r.insExp.at))} 匯出退保檔${r.insExp.by ? `（${esc(r.insExp.by)}）` : ''}。到勞保局上傳申報完，打勾這一步。</p>` : '';
  const others = pii ? all().filter(x => x.id !== r.id && !isDone(x) && !stepDone(x, 'ins') && !x.insExp && x.ins && !obMiss(x).length) : [];
  const m = O.msg[r.id];
  return `<div class="ob-ins">
    <p class="muted">匯出勞保局 e 化服務系統的「批次退保」檔（xlsx），到「批次申報 → 退保」上傳。加保用三合一的人退保也用三合一（勞保／就保／災保／勞退／健保），用二合一的（健保在別處保的兼職、外籍同仁）退保也用二合一。批次退保檔沒有「退保日」欄位，請在最後工作日當天上傳申報。</p>
    ${coHTML}
    ${h ? `<p class="muted">新進人員資料裡有「${esc(h.name || r.name)}」的身分證號、生日 <button class="link" type="button" data-ob-act="from-hire" data-id="${id}">帶進來</button></p>` : ''}
    <div class="grid2">
      ${f('type', '退保格式', `<select class="inp" id="ob-${id}-type" data-obi="type"${dis}>${opt([['3', '三合一（含健保）'], ['2', '二合一（不含健保）']], t)}</select>`)}
      ${f('fname', '姓名（外籍寫護照上的英文名）', `<input class="inp" id="ob-${id}-fname" data-obi="fname" value="${esc(i.fname || r.name || '')}" maxlength="60"${dis}>`)}
      ${f('idNo', '身分證號（外籍：加保時用的居留證號或護照號碼）', idHTML)}
      ${f('birth', '生日', `<input class="inp" type="date" id="ob-${id}-birth" data-obi="birth" value="${esc(i.birth || '')}"${dis}>`)}
      ${f('foreign', '外籍別', `<select class="inp" id="ob-${id}-foreign" data-obi="foreign"${dis}>${opt(FR, i.foreign || '')}</select>`)}
      ${f('arc', '居留證統一證號（外籍才填）', arcHTML, i.foreign ? '' : 'ob-hide')}
      ${f('why', '健保退保原因', `<select class="inp" id="ob-${id}-why" data-obi="why"${dis}>${opt([['1', '離職'], ['2', '退休']], i.why === '2' ? '2' : '1')}</select>`, t === '3' ? '' : 'ob-hide')}
    </div>
    ${pii ? '' : '<p class="muted">要有「查看證件」權限才能看、改身分證號和匯出退保檔。</p>'}
    ${miss.length ? `<p class="muted">退保檔還缺：${esc(miss.join('、'))}</p>` : ''}
    ${ex}
    ${m ? `<p class="imp-msg${m.err ? ' err' : ''}" role="status">${esc(m.text)}</p>` : ''}
    <div class="fl-row">
      ${ed ? `<button class="btn sm" type="button" data-ob-act="ins-save" data-id="${id}">儲存退保資料</button>` : ''}
      ${pii ? `<button class="btn sm primary" type="button" data-ob-act="export" data-id="${id}"${!miss.length && !O.busy ? '' : ' disabled'}>${O.busy ? '匯出中…' : '匯出退保檔'}</button>` : ''}
      ${pii && !miss.length && others.length && !O.busy ? `<button class="btn sm" type="button" data-ob-act="export-all" data-id="${id}">連同其他 ${others.length} 位一起匯出</button>` : ''}
    </div></div>`;
}
function cardHTML(r, ed){
  const id = esc(r.id), n = doneN(r), fin = n === STEPS.length, t = today();
  const insLate = !fin && !stepDone(r, 'ins') && isDate(r.last || '') && r.last < t;
  const sub = [r.dept, r.title, r.no ? '編號 ' + r.no : ''].filter(Boolean).join('・');
  const steps = STEPS.map((s, i) => {
    const done = stepDone(r, s.k), st = r.st && r.st[s.k];
    const auto = s.k === 'items' || (s.k === 'staff' && done && !st);   // 看別的資料決定的，不能直接打勾
    const left = s.k === 'items' && !done ? itemsLeft(r) : [];
    return `<li class="ob-step${done ? ' done' : ''}">
      <div class="ob-sh"><input type="checkbox" id="ob-${id}-s-${s.k}" data-ob-step="${s.k}" data-id="${id}"${done ? ' checked' : ''}${ed && !auto ? '' : ' disabled'}>
        <label for="ob-${id}-s-${s.k}"><b>${i + 1}. ${esc(s.t)}</b><span class="muted">${esc(left.length ? '還沒好：' + left.join('、') : s.h)}</span></label>
        ${st && st.at ? `<span class="ob-by">${esc(fmtTime(st.at))}${st.by ? ' ' + esc(st.by) : ''}</span>` : ''}</div>
      ${stepExtra(r, s.k, ed)}</li>`;
  }).join('');
  const del = O.delAsk === r.id
    ? `<span class="ob-del-ask">確定刪除「${esc(r.name)}」的離職清單？ <button class="btn sm danger" type="button" data-ob-act="del-yes" data-id="${id}">刪除</button> <button class="btn sm" type="button" data-ob-act="del-no" data-id="${id}">取消</button></span>`
    : `<button class="btn sm ghost" type="button" data-ob-act="del" data-id="${id}">刪除</button>`;
  return `<article class="ob-card${fin ? ' fin' : ''}" id="ob-card-${id}">
    <details data-ob-open="${id}"${O.open.has(r.id) ? ' open' : ''}>
      <summary class="ob-sum"><span class="ob-who"><span class="ob-name">${esc(r.name)}</span>${sub ? `<span class="ob-sub">${esc(sub)}</span>` : ''}</span>
        <span class="ob-chips">${lastChip(r)}<span class="chip${fin ? ' ok' : ''}">${fin ? '全部完成' : `完成 ${n}/${STEPS.length}`}</span>${insLate ? '<span class="chip danger">還沒退保</span>' : ''}</span></summary>
      <div class="ob-body">
        <ol class="ob-steps">${steps}</ol>
        <div class="ob-meta">
          <div class="f"><label for="ob-${id}-last">最後工作日</label><input class="inp" type="date" id="ob-${id}-last" data-obm="last" value="${esc(r.last || '')}"${ed ? '' : ' disabled'}></div>
          <div class="f ob-note"><label for="ob-${id}-note">備註</label><input class="inp" id="ob-${id}-note" data-obm="note" value="${esc(r.note || '')}" maxlength="200"${ed ? '' : ' disabled'}></div>
          ${ed ? `<div class="fl-row"><button class="btn sm" type="button" data-ob-act="meta-save" data-id="${id}">儲存</button>${del}</div>` : ''}
        </div>
        <p class="muted">建立：${esc(fmtTime(r.createdAt))}${r.createdBy ? ' ' + esc(r.createdBy) : ''}${r.updatedAt && r.updatedAt !== r.createdAt ? `・最後修改：${esc(fmtTime(r.updatedAt))}${r.updatedBy ? ' ' + esc(r.updatedBy) : ''}` : ''}</p>
      </div>
    </details></article>`;
}
function addHTML(){
  const taken = new Set(all().filter(r => !isDone(r) && r.sid).map(r => r.sid));
  const staff = (ST.list('staff') || []).filter(s => s && s.id && s.name && s.on !== false && !taken.has(s.id));
  const groups = new Map();
  for (const s of staff.sort((a, b) => String(a.dept || '').localeCompare(String(b.dept || ''), 'zh-Hant') || String(a.name).localeCompare(String(b.name), 'zh-Hant'))) {
    const g = s.dept || '沒有部門'; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(s);
  }
  const opts = [...groups].map(([g, list]) => `<optgroup label="${esc(g)}">${list.map(s => `<option value="${esc(s.id)}">${esc(s.name)}${s.title ? '・' + esc(s.title) : ''}${s.no ? '（' + esc(s.no) + '）' : ''}</option>`).join('')}</optgroup>`).join('');
  return `<div class="ob-add" role="group" aria-label="新增離職人員">
    <div class="f"><label for="ob-new-staff">從員工名單選</label><select class="inp" id="ob-new-staff"><option value="">請選擇…</option>${opts}</select></div>
    <div class="f"><label for="ob-new-name">不在名單裡：直接寫姓名</label><input class="inp" id="ob-new-name" maxlength="40"></div>
    <div class="f"><label for="ob-new-last">最後工作日</label><input class="inp" type="date" id="ob-new-last" value="${today()}"></div>
    <div class="f"><label for="ob-new-note">備註（選填）</label><input class="inp" id="ob-new-note" maxlength="200"></div>
    <div class="fl-row"><button class="btn primary" type="button" data-ob-act="add">加入離職清單</button><button class="btn" type="button" data-ob-act="add-x">取消</button></div>
  </div>`;
}
function panelHTML(){
  if (!(ST.status() || {}).loaded) return '<p class="rt-empty">讀取中…</p>';
  const ed = ctx.canEdit(), t = today(), L = all();
  const act = L.filter(r => !isDone(r)).sort((a, b) => String(a.last || '0').localeCompare(String(b.last || '0')) || (a.createdAt || 0) - (b.createdAt || 0));
  const fin = L.filter(isDone).sort((a, b) => String(b.last || '').localeCompare(String(a.last || '')));
  const late = act.filter(r => !stepDone(r, 'ins') && isDate(r.last || '') && r.last <= t).length;
  const mon = t.slice(0, 7), thisM = L.filter(r => String(r.last || '').slice(0, 7) === mon).length;
  const stats = [['辦理中', act.length, '還有步驟沒做完', ''], ['到最後工作日還沒退保', late, late ? '請當天申報退保' : '目前沒有', late ? 'alert' : ''], ['本月離職', thisM, `${+mon.slice(5)} 月最後工作日`, '']];
  return `<section class="ob-wrap" aria-labelledby="ob-h">
    <div class="ob-top"><h2 id="ob-h">離職人員</h2><span class="sp"></span>${ed && !O.adding ? '<button class="btn primary" type="button" data-ob-act="add-open">＋ 新增離職人員</button>' : ''}</div>
    <section class="stats" aria-label="離職統計">${stats.map(([k, v, s, cls]) => `<div class="stat ${cls}"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${esc(s)}</div></div>`).join('')}</section>
    ${ed && O.adding ? addHTML() : ''}
    ${act.length ? `<div class="ob-list">${act.map(r => cardHTML(r, ed)).join('')}</div>` : `<p class="rt-empty">目前沒有辦離職的人。${ed ? '有人要離職時按「＋ 新增離職人員」，照清單一步一步做。' : ''}</p>`}
    ${fin.length ? `<details class="ob-fin"><summary>已完成 ${fin.length} 位</summary><div class="ob-list">${fin.map(r => cardHTML(r, ed)).join('')}</div></details>` : ''}
    <p class="foot-note">勞保、就保、勞退須於員工離職當日申報退保（勞工保險條例第 11 條）；健保 3 日內申報轉出。</p>
  </section>`;
}
/** app.js 的 render() 呼叫：view＝目前的頁（pipeline／recruit）。回傳 true＝離職頁籤在畫，看板那邊不用畫 */
function render(view){
  const pv = $('#pipeline-view'), seg = $('#pv-seg'), panel = $('#off-panel');
  if (!pv || !seg || !panel) return false;
  const on = view === 'pipeline';
  seg.hidden = !on;
  if (on) seg.innerHTML = segHTML();
  const off = on && O.mode === 'off';
  pv.classList.toggle('pv-off', off);
  panel.hidden = !off;
  if (!off) return false;
  const a = document.activeElement;
  if (a && panel.contains(a) && a.matches('input:not([type="checkbox"]), select, textarea')) return true;   // 正在打字、選選單：不重畫，免得字不見
  const aid = a && panel.contains(a) ? a.id : '';
  panel.innerHTML = panelHTML();
  if (aid) { const el = document.getElementById(aid); if (el) el.focus({preventScroll:true}); }
  if (O.focus) {
    const el = document.getElementById('ob-card-' + O.focus); O.focus = '';
    if (el) setTimeout(() => { el.scrollIntoView({block:'start'}); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2400); }, 60);
  }
  return true;
}
function setMode(m){ O.mode = m === 'off' ? 'off' : 'in'; try { localStorage.setItem(KEY, O.mode); } catch {} }

/* ---------- 動作 ---------- */
function addNew(){
  if (!ctx.canEdit()) return;
  const sid = ($('#ob-new-staff') || {}).value || '', nm = String(($('#ob-new-name') || {}).value || '').trim();
  const last = String(($('#ob-new-last') || {}).value || ''), note = String(($('#ob-new-note') || {}).value || '').trim().slice(0, 200);
  const s = sid ? (ST.list('staff') || []).find(x => x && x.id === sid) : null;
  if (!s && !nm) { ctx.toast('請從員工名單選一位，或寫姓名'); return; }
  if (last && !isDate(last)) { ctx.toast('最後工作日的日期不對'); return; }
  const name = s ? s.name : nm.slice(0, 40);
  if (all().some(r => !isDone(r) && (s ? r.sid === s.id : r.name === name))) { ctx.toast(`「${name}」已經在離職清單裡了`); return; }
  const t = Date.now(), by = ctx.me(), h = hireOf(name);
  const r = {id:rid('ob-'), sid:s ? s.id : '', no:s ? s.no || '' : '', name, dept:s ? s.dept || '' : '', title:s ? s.title || '' : '', last, note, st:{}, ret:{},
    ins:h ? insFromHire(h) : {type:'3', why:'1'}, createdAt:t, createdBy:by, updatedAt:t, updatedBy:by};
  ST.save('offboard', r);
  O.adding = false; O.open.add(r.id); O.focus = r.id;
  if (h) say(r.id, `已從新進人員資料帶入身分證號、生日（${h.name || name}），匯出前請核對。`);
  ctx.toast(`已把「${name}」加進離職清單`);
  ctx.render();
}
function toggleStep(id, k, on){
  const r = get(id); if (!r || !ctx.canEdit()) return;
  save(r, x => { x.st = x.st || {}; if (on) x.st[k] = {at:Date.now(), by:ctx.me()}; else delete x.st[k]; });
  if (on && isDone(get(id))) ctx.toast(`「${r.name}」的離職清單全部完成了`);
  ctx.render();
}
function setRet(id, key, v){
  const r = get(id); if (!r || !ctx.canEdit()) return;
  save(r, x => { x.ret = x.ret || {}; if (x.ret[key] === v) delete x.ret[key]; else x.ret[key] = v; });
  ctx.render();
}
function readIns(card, r){
  const i = Object.assign({}, r.ins || {}), v = k => { const el = card.querySelector(`[data-obi="${k}"]`); return el ? String(el.value || '').trim() : null; };
  for (const k of ['type', 'fname', 'birth', 'foreign', 'why']) { const x = v(k); if (x !== null) i[k] = x; }
  if (ctx.canPii()) for (const k of ['idNo', 'arc']) { const x = v(k); if (x !== null) i[k] = x.toUpperCase().replace(/\s/g, ''); }
  return i;
}
function saveIns(id, quiet){
  const r = get(id), card = document.getElementById('ob-card-' + id);
  if (!r || !card || !ctx.canEdit()) return false;
  const i = readIns(card, r);
  const bad = i.birth && !isDate(i.birth) ? '生日的日期不對' : i.idNo && !/^[A-Z0-9]{4,20}$/.test(i.idNo) ? '身分證號只能是英文字母和數字' : i.arc && !/^[A-Z0-9]{4,20}$/.test(i.arc) ? '居留證統一證號只能是英文字母和數字' : '';
  if (bad) { say(id, bad, true); ctx.render(); return false; }
  save(r, x => { x.ins = Object.assign(i, {at:Date.now(), by:ctx.me()}); });
  if (!quiet) say(id, '已儲存退保資料');
  ctx.render();
  return true;
}
function saveCo(id){
  if (!ctx.canEdit()) return;
  const v = k => String((document.querySelector(`#ob-card-${id} [data-obco="${k}"]`) || {}).value || '').trim();
  const c = {no:v('no'), chk:v('chk').toUpperCase(), nhi:v('nhi'), grp:v('grp')};
  const bad = !/^\d{8}$/.test(c.no) ? '保險證號要 8 位數字' : !/^[A-Z]$/.test(c.chk) ? '檢查碼是 1 個英文字母' : !/^\d{9}$/.test(c.nhi) ? '健保投保單位代號要 9 位數字' : !c.grp ? '請選健保業務組別' : '';
  if (bad) { say(id, bad, true); ctx.render(); return; }
  const cur = ST.get('tpl', '_cfg');
  ST.save('tpl', Object.assign(cur ? JSON.parse(JSON.stringify(cur)) : {id:'_cfg'}, {ins:Object.assign({}, c, {at:Date.now(), by:ctx.me()}), updatedAt:Date.now(), updatedBy:ctx.me()}));
  O.coEdit = false; say(id, '已儲存公司投保資料（加保、退保都用這份）'); ctx.render();
}
function saveMeta(id){
  const r = get(id), card = document.getElementById('ob-card-' + id); if (!r || !card || !ctx.canEdit()) return;
  const last = String((card.querySelector('[data-obm="last"]') || {}).value || ''), note = String((card.querySelector('[data-obm="note"]') || {}).value || '').trim().slice(0, 200);
  if (last && !isDate(last)) { ctx.toast('最後工作日的日期不對'); return; }
  save(r, x => { x.last = last; x.note = note; });
  ctx.toast('已儲存'); ctx.render();
}
function staffOff(id){
  const r = get(id), s = staffOf(r); if (!r || !s || !ctx.canEdit()) return;
  const t = Date.now(), by = ctx.me(), before = JSON.parse(JSON.stringify(s));
  ST.save('staff', Object.assign({}, s, {on:false, end:r.last || today(), updatedAt:t, updatedBy:by}));
  ctx.toast(`員工名單：「${s.name}」標成離職，之後不用排班`, () => { ST.save('staff', Object.assign(before, {updatedAt:Date.now(), updatedBy:ctx.me()})); ctx.render(); });
  ctx.render();
}
function remove(id){
  const r = get(id); if (!r || !ctx.canEdit()) return;
  const copy = JSON.parse(JSON.stringify(r));
  ST.remove('offboard', id); O.delAsk = ''; O.open.delete(id);
  ctx.toast(`已刪除「${r.name}」的離職清單`, () => { ST.save('offboard', Object.assign(copy, {updatedAt:Date.now(), updatedBy:ctx.me()})); ctx.render(); });
  ctx.render();
}
async function exportIns(id, withOthers){
  const r = get(id); if (!r || !ctx.canPii() || O.busy) return;
  if (ctx.canEdit() && !saveIns(id, true)) return;
  const ids = [id].concat(withOthers ? all().filter(x => x.id !== id && !isDone(x) && !stepDone(x, 'ins') && !x.insExp && x.ins && !obMiss(x).length).map(x => x.id) : []).slice(0, 30);
  O.busy = true; say(id, '正在產生勞保局退保檔（約 20 秒）…'); ctx.render();
  try {
    await ST.syncNow();
    const j = await AU.api('offExport', {ids});
    if (!j || !j.ok) throw Object.assign(new Error((j && j.message) || '匯出失敗'), {j});
    const bin = atob(j.data), arr = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
    const url = URL.createObjectURL(new Blob([arr], {type:j.mime})), a = document.createElement('a');
    a.href = url; a.download = j.name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    say(id, `已下載 ${j.name}（三合一 ${j.three} 位、二合一 ${j.two} 位）。到勞保局 e 化服務系統「批次申報 → 退保」上傳，三合一、二合一要分開上傳；申報完打勾「勞保、就保、健保退保」。`);
    ST.syncNow();
  } catch (e) {
    const j = e.j || {}, miss = j.missing;
    say(id, j.error === 'unknown_action' ? '雲端後端還沒更新（要部署第 46 版）才能匯出退保檔' : miss ? `還不能匯出：${miss.map(x => `${x.name}（${x.miss.slice(0, 4).join('、')}${x.miss.length > 4 ? '…' : ''}）`).join('；')}` : (e.message || '匯出失敗，請再試一次'), true);
  }
  O.busy = false; ctx.render();
}

/* ---------- 事件 ---------- */
function onClick(e){
  const pvb = e.target.closest('[data-pv]');
  if (pvb) { setMode(pvb.dataset.pv); ctx.render(); const b = document.getElementById('pv-tab-' + O.mode); if (b) b.focus(); return; }
  const rb = e.target.closest('[data-ob-ret]');
  if (rb) { setRet(rb.dataset.id, rb.dataset.obRet, rb.dataset.v); return; }
  const b = e.target.closest('[data-ob-act]'); if (!b) return;
  const id = b.dataset.id || '', r = id ? get(id) : null;
  switch (b.dataset.obAct) {
    case 'add-open': O.adding = true; ctx.render(); setTimeout(() => { const el = $('#ob-new-staff'); if (el) el.focus(); }, 0); break;
    case 'add-x': O.adding = false; ctx.render(); break;
    case 'add': addNew(); break;
    case 'other-save': case 'other-ret': {
      if (!r || !ctx.canEdit()) break;
      const v = String((document.getElementById(`ob-${id}-other`) || {}).value || '').trim().slice(0, 60);
      save(r, x => { x.ret = x.ret || {}; if (b.dataset.obAct === 'other-ret') x.ret.otherSt = x.ret.otherSt === 'y' && v === x.ret.other ? '' : 'y'; else if (v !== x.ret.other) x.ret.otherSt = ''; x.ret.other = v; if (!v) delete x.ret.otherSt; });
      ctx.render(); break;
    }
    case 'ret-none': if (r && ctx.canEdit()) { save(r, x => { x.ret = x.ret || {}; for (const [k] of ITEMS) if (x.ret[k] !== 'y') x.ret[k] = 'na'; }); ctx.render(); } break;   // 記下的其他物品就是有借，不動
    case 'staff-off': staffOff(id); break;
    case 'from-hire': {
      const h = r && hireOf(r.name); if (!h || !ctx.canEdit()) break;
      save(r, x => { x.ins = Object.assign({}, x.ins || {}, insFromHire(h), {at:Date.now(), by:ctx.me()}); });
      say(id, `已從新進人員資料帶入（${h.name || r.name}），匯出前請核對。`); ctx.render(); break;
    }
    case 'ins-save': saveIns(id); break;
    case 'co-edit': O.coEdit = true; ctx.render(); break;
    case 'co-save': saveCo(id); break;
    case 'export': exportIns(id, false); break;
    case 'export-all': exportIns(id, true); break;
    case 'meta-save': saveMeta(id); break;
    case 'del': O.delAsk = id; ctx.render(); break;
    case 'del-no': O.delAsk = ''; ctx.render(); break;
    case 'del-yes': remove(id); break;
  }
}
function onChange(e){
  const t = e.target;
  if (t.matches('[data-ob-step]')) { toggleStep(t.dataset.id, t.dataset.obStep, t.checked); return; }
  const card = t.closest('.ob-card');
  if (card && t.matches('[data-obi="foreign"], [data-obi="type"]')) {   // 外籍才顯示居留證號、三合一才有健保退保原因（不重畫，免得打的字不見）
    const fr = card.querySelector('[data-obi="foreign"]'), ty = card.querySelector('[data-obi="type"]'), arc = card.querySelector('[data-obf="arc"]'), why = card.querySelector('[data-obf="why"]');
    if (arc && fr) arc.classList.toggle('ob-hide', !fr.value);
    if (why && ty) why.classList.toggle('ob-hide', ty.value !== '3');
  }
}
function init(o){
  ctx = Object.assign(ctx, o || {});
  const seg = $('#pv-seg'), panel = $('#off-panel');
  if (seg) seg.addEventListener('click', onClick);
  if (panel) {
    panel.addEventListener('click', onClick);
    panel.addEventListener('change', onChange);
    panel.addEventListener('toggle', e => { const d = e.target; if (d && d.matches && d.matches('details[data-ob-open]')) { if (d.open) O.open.add(d.dataset.obOpen); else O.open.delete(d.dataset.obOpen); } }, true);
  }
  // 總覽「需要處理」點離職的人：先切到離職頁籤，app.js 再換頁
  document.addEventListener('click', e => { const g = e.target.closest('[data-off-focus]'); if (g) { setMode('off'); O.open.add(g.dataset.offFocus); O.focus = g.dataset.offFocus; } }, true);
}
window.HROff = {init, render, alerts, alertRows, urgent: () => alerts().filter(a => a.sev >= 2).length,
  show: () => { setMode('off'); ctx.render(); }, count: () => all().filter(r => !isDone(r)).length,
  _t: {obMiss, itemsLeft, stepDone, isDone, insFromHire, hireOf}};
})();
