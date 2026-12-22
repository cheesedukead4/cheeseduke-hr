/*
 * 起士公爵｜檔期簽到（temp.html#t=簽到連結代碼，不用登入；v124 起，雲端後端第 51 版）
 * 現場貼 QR Code，臨時工和來支援的公司同事用自己的手機掃：打自己的名字 → 按「上班」或「下班」→ 確認一次。
 * v125（2026-12-22，使用者：「手機的先不用 先輸入名字即可」）：不列名單（拿到連結的人看不到有誰），不用手機末 4 碼。
 *   讀檔期 POST action=tmpInfo（只回傳檔期名稱、地點、起訖日、今天日期）
 *   簽到 POST action=tmpPunch { t, n: 打的名字, k: 'in' | 'out', d: 這支手機的裝置代碼 }；時間用後端收到的時間，這裡不能改。
 *   名單有幾位只差註記（例如「王小明（A11）」「王小明（東橋）」）會回 choices 讓他選。
 * v126（使用者：「我這邊可以不用打名單只要他們打卡完就有資料」，雲端後端第 52 版）：名單上沒有的名字按「上班」→ 後端回 new →
 *   請本人確認名字、選「臨時工／公司同事來支援」→ 再送 nw 就加進名單。換一支沒用過的手機簽同一個名字 → 後端回 same →
 *   問「是不是同一個人」，是就送 same: 1，不是就請他在名字後面加註記。按「下班」找不到名字不會新增。
 * v127（同一天，使用者貼「支援總表」截圖：「要做成這樣」「所以打卡要再調整」，雲端後端第 53 版）：按「下班」先填休息、暫離、
 *   今天做了什麼（做什麼＋數量），再按「確定」。第一次簽到多「移工」；公司同事對不到員工名單會請他選部門（後端回 dept）。
 *   後端還是舊版（tmpInfo 沒有 det）就不顯示這些，照舊簽到。
 * 這支手機記：上次打的名字、上次按的是上班還是下班（猜下一個要按哪個），裝置代碼（看板看得出同一支手機幫好幾個人簽）。
 */
(function () {
'use strict';
const URL_ = ((window.HR_CLOUD || {}).url || '').trim();
const T = (() => { const t = (new URLSearchParams(location.hash.slice(1)).get('t') || '').toLowerCase(); return /^[a-f0-9]{32}$/.test(t) ? t : ''; })();
const ME_KEY = 'tmp_me_' + T.slice(0, 12), LAST_KEY = 'tmp_last_' + T.slice(0, 12);
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const lsSet = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch {} };
const WD = '日一二三四五六';
const OLD = ['unknown_action', 'unauthorized'];   // 雲端後端還沒更新到第 51 版（不認得 tmpInfo／tmpPunch，當成要登入的動作）
const OLD_MSG = '簽到系統還在更新，請稍後再試；先請現場負責人用紙本記下你的上下班時間。';
/** 這支手機的裝置代碼（隨機，不是手機序號；清掉瀏覽器資料就會換） */
const DEV = (() => {
  let d = lsGet('tmp_dev');
  if (!/^[a-f0-9]{16}$/.test(d)) {
    const a = new Uint8Array(8); (window.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.random() * 256; });
    d = [...a].map(x => x.toString(16).padStart(2, '0')).join(''); lsSet('tmp_dev', d);
  }
  return d;
})();
/** 這支手機幫哪些名字按過什麼（猜下一個要按哪個；最多記 20 個名字） */
const lastMap = () => { try { const j = JSON.parse(lsGet(LAST_KEY) || '{}'); return j && typeof j === 'object' && !Array.isArray(j) ? j : {}; } catch { return {}; } };
const st = {info:null, err:'', n:lsGet(ME_KEY), ask:'', pick:null, nw:null, same:null, dept:null, f:null, busy:'', msg:'', done:null, skew:0, loading:false};
const panel = () => !!(st.ask || st.pick || st.nw || st.same || st.dept);
/** 下班要填的：brk、lv 是選的分鐘數（'x'＝其他，看 brkX、lvX）；n 是誰的 */
const newForm = n => ({n:nk(n), brk:'', brkX:'', lv:'0', lvX:'', job:'', noNum:false});
const det = () => !!(st.info && st.info.det);
const askForm = () => st.ask === 'out' && det();

async function api(action, body){
  const r = await fetch(URL_, {method:'POST', redirect:'follow', cache:'no-store', headers:{'Content-Type':'text/plain;charset=utf-8'},
    body: JSON.stringify(Object.assign({action, t:T}, body || {}))});
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(j.message || '系統忙碌中，請稍後再試'), {code:j.error, j});
  return j;
}
/** 系統時間（用後端給的時間校正這支手機的時鐘，只是顯示用；真正記錄的時間在後端） */
const nowMs = () => Date.now() + st.skew;
const tw = ms => new Date(ms + 8 * 3600000).toISOString();
const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const wd = d => WD[new Date(d + 'T00:00:00Z').getUTCDay()];
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();
const nk = s => clean(s).replace(/\s+/g, '').toLowerCase();
function remember(n, k){
  const m = lastMap(); m[nk(n)] = {k, at:nowMs()};
  const o = {}; Object.keys(m).filter(x => m[x] && m[x].at).sort((a, b) => m[b].at - m[a].at).slice(0, 20).forEach(x => { o[x] = m[x]; });
  lsSet(LAST_KEY, JSON.stringify(o));
}

async function load(quiet){
  if (st.loading) return;
  st.loading = true;
  try {
    const j = await api('tmpInfo');
    st.info = j; st.err = '';
    if (j.now) st.skew = j.now - Date.now();
  } catch (e) {
    if (!st.info || !quiet) { st.info = e.code === 'expired' ? null : st.info; st.err = OLD.includes(e.code) ? OLD_MSG : (e.message || '讀不到簽到資料，請檢查網路後重新整理'); }
  }
  st.loading = false;
  if (!quiet || !st.info || !document.querySelector('#tp-n')) render();
}

/** 猜下一個要按哪個：這支手機今天幫這個名字按過「上班」→ 下班 */
function guessNext(){
  const L = clean(st.n) && lastMap()[nk(st.n)];
  return L && L.k === 'in' && nowMs() - L.at < 16 * 3600000 ? 'out' : 'in';
}
function render(){
  const box = $('#tp'), f = document.activeElement && document.activeElement.id;
  draw(box);
  if (f === 'tp-n') { const i = $('#tp-n'); if (i) { i.focus(); const L = i.value.length; try { i.setSelectionRange(L, L); } catch {} } }
}
/** 0:30、4:05 這種時數 → 「30 分」「4 小時 5 分」 */
const dur = m => m < 60 ? `${m} 分` : `${Math.floor(m / 60)} 小時${m % 60 ? ` ${m % 60} 分` : ''}`;
/** 下班前填：休息、暫離、工作內容 */
function formHtml(lock){
  const F = st.f, dis = lock ? ' disabled' : '';
  const opts = (k, zero, label) => `<fieldset class="tp-fs"><legend>${label}</legend><div class="ap-opts">
      ${[['0', zero], ['30', '30 分'], ['60', '1 小時'], ['x', '其他']].map(([v, t]) => `<label><input type="radio" name="tp-${k}" value="${v}"${F[k] === v ? ' checked' : ''}${dis}> ${t}</label>`).join('')}</div>
      <p class="tp-x" id="tp-${k}-x"${F[k] === 'x' ? '' : ' hidden'}><label>幾分鐘 <input type="text" inputmode="numeric" maxlength="3" id="tp-${k}X" value="${esc(F[k + 'X'])}"${dis}></label></p></fieldset>`;
  return `<section class="ap-sec tp-pick tp-form" aria-labelledby="tp-form-h">
      <h2 id="tp-form-h" tabindex="-1">${esc(clean(st.n))}，下班前填一下</h2>
      ${opts('brk', '沒有休息', '休息多久？（吃飯、休息）')}
      ${opts('lv', '沒有', '有沒有中途離開？（回去做別的事）')}
      <div class="ap-f tp-job"><label for="tp-job">今天做了什麼、做了多少？</label>
        <textarea id="tp-job" rows="2" maxlength="200" placeholder="例如：折黃金盒 72、裝盒 120"${dis}>${esc(F.job)}</textarea></div>
    </section>`;
}
/** 讀填的內容；有問題回傳 { err, id }，沒問題回傳要送的 { brk, lv, job } */
function readForm(){
  const F = st.f, o = {};
  for (const [k, name, max] of [['brk', '休息', 480], ['lv', '中途離開', 960]]) {
    if (F[k] === '') return {err:`請選${name}多久`, sel:`input[name="tp-${k}"]`};
    const t = String(F[k + 'X']).normalize('NFKC').trim();
    if (F[k] === 'x' && (!/^\d{1,3}$/.test(t) || +t < 1 || +t > max)) return {err:`${name}請填分鐘數，例如 45`, sel:`#tp-${k}X`};
    o[k] = F[k] === 'x' ? +t : +F[k];
  }
  o.job = clean(F.job);
  if (!o.job) return {err:'請寫今天做了什麼、做了多少', sel:'#tp-job'};
  if (!/[\d０-９一二三四五六七八九十百千半]/.test(o.job) && !F.noNum) { F.noNum = true; return {err:'還沒寫數量（例如：裝盒 120）。真的沒有數量，再按一次「確定」就好', sel:'#tp-job'}; }
  return {o};
}
function draw(box){
  if (!T) { box.innerHTML = `<section class="ap-sec tp-msg"><h1>請掃現場的 QR Code</h1><p>這個網址少了簽到代碼。請用手機相機掃現場貼的 QR Code 打開，或請現場負責人把簽到連結傳給你。</p></section>`; return; }
  if (!st.info) {
    box.innerHTML = st.err ? `<section class="ap-sec tp-msg"><h1>現在不能簽到</h1><p>${esc(st.err)}</p><button class="ob-b2" type="button" data-tp="reload">重新整理</button></section>`
      : '<p class="ap-loading">讀取中…</p>';
    return;
  }
  const I = st.info, ev = I.ev, today = I.today;
  if (st.done) { renderDone(box, ev); return; }
  const range = ev.start && ev.end ? `${md(ev.start)}–${md(ev.end)}` : ev.start ? `${md(ev.start)} 起` : '';
  const next = guessNext(), n = clean(st.n), lock = !!st.busy;
  box.innerHTML = `
    <section class="tp-ev">
      <h1>${esc(ev.name)}</h1>
      <p>${ev.place ? esc(ev.place) + '・' : ''}${esc(range)}</p>
      <p class="tp-now">今天 ${md(today)}（${wd(today)}）<b id="tp-clock">${tw(nowMs()).slice(11, 16)}</b></p>
      ${I.open ? '' : `<p class="tp-closed">${ev.start && today < ev.start ? `這個檔期 ${md(ev.start)} 才開始，今天還不能簽到上班。` : '這個檔期已經結束，不能再簽到上班；昨天晚班還沒簽退的人還是可以按「下班」。'}</p>`}
    </section>
    <section class="ap-sec">
      <h2><label for="tp-n">輸入你的名字</label></h2>
      <div class="ap-f tp-nf"><input type="text" id="tp-n" value="${esc(st.n)}" maxlength="40" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="例如：王小明"${lock || panel() ? ' disabled' : ''}></div>
      <p class="ap-hint">打你的全名；上班、下班要打一模一樣的名字。第一次簽到會請你選身分。</p>
    </section>
    ${askForm() ? formHtml(lock) : ''}
    ${st.dept ? `<section class="ap-sec tp-pick" aria-labelledby="tp-dept-h">
      <h2 id="tp-dept-h">你是哪個部門？</h2>
      <div class="tp-picks tp-depts">${st.dept.choices.map(c => `<button class="tp-pk" type="button" data-tp="dept" data-v="${esc(c)}"${lock ? ' disabled' : ''}>${esc(c)}</button>`).join('')}</div>
      <button class="ob-b2" type="button" data-tp="dept" data-v="-"${lock ? ' disabled' : ''}>不在上面</button>
      <button class="ob-b2" type="button" data-tp="cancel"${lock ? ' disabled' : ''}>取消</button>
    </section>` : ''}
    ${st.pick ? `<section class="ap-sec tp-pick" aria-labelledby="tp-pick-h">
      <h2 id="tp-pick-h">你是哪一位？</h2>
      <p class="ap-hint">名單裡有幾位叫「${esc(n)}」，請選你自己。</p>
      <div class="tp-picks">${st.pick.choices.map(c => `<button class="tp-pk" type="button" data-tp="pick" data-n="${esc(c)}"${lock ? ' disabled' : ''}>${esc(c)}</button>`).join('')}</div>
      <button class="ob-b2" type="button" data-tp="cancel"${lock ? ' disabled' : ''}>都不是，回上一步</button>
    </section>` : ''}
    ${st.nw ? `<section class="ap-sec tp-pick" aria-labelledby="tp-new-h">
      <h2 id="tp-new-h">第一次簽到：你是？</h2>
      <p class="ap-hint">名單裡還沒有「<b>${esc(st.nw.name)}</b>」。請確認是<b>全名、沒有打錯</b>（打錯會變成另一個人），再選身分：</p>
      <div class="tp-picks">
        ${(det() ? [['inner', '公司同事來支援'], ['temp', '外包（臨時工）'], ['mig', '移工']] : [['temp', '臨時工'], ['inner', '公司同事來支援']]).map(([v, t]) => `<button class="tp-pk" type="button" data-tp="nw" data-v="${v}"${lock ? ' disabled' : ''}>${t}</button>`).join('')}
      </div>
      <button class="ob-b2" type="button" data-tp="cancel"${lock ? ' disabled' : ''}>名字打錯了，回去改</button>
    </section>` : ''}
    ${st.same ? `<section class="ap-sec tp-pick" aria-labelledby="tp-same-h">
      <h2 id="tp-same-h">你們是同一個人嗎？</h2>
      <p class="ap-hint">這個檔期已經有一位「<b>${esc(st.same.name)}</b>」用別支手機簽到過。</p>
      <div class="tp-picks">
        <button class="tp-pk" type="button" data-tp="same"${lock ? ' disabled' : ''}>是，是我（換了手機）</button>
        <button class="tp-pk" type="button" data-tp="notsame"${lock ? ' disabled' : ''}>不是，我是另一位</button>
      </div>
    </section>` : ''}
    <div class="tp-acts">
      ${st.ask ? `<div class="tp-ask" role="alertdialog" aria-labelledby="tp-ask-q" aria-describedby="tp-ask-d">
          <p id="tp-ask-q" class="tp-ask-q"><b>${esc(n)}</b>，${st.ask === 'in' ? '上班' : '下班'}？</p>
          <p id="tp-ask-d" class="tp-ask-d">${askForm() ? '填好上面三項再按「確定」。' : '確認名字對了再按「確定」。'}</p>
          <button class="tp-btn tp-${st.ask} next" type="button" data-tp="go"${lock ? ' disabled' : ''}>確定</button>
          <button class="tp-btn tp-no" type="button" data-tp="cancel"${lock ? ' disabled' : ''}>取消</button>
        </div>`
      : panel() ? '' : `<button class="tp-btn tp-in${next === 'in' ? ' next' : ''}" type="button" data-tp="in"${lock ? ' disabled' : ''}>上班</button>
      <button class="tp-btn tp-out${next === 'out' ? ' next' : ''}" type="button" data-tp="out"${lock ? ' disabled' : ''}>下班</button>`}
      ${st.msg ? `<p class="tp-err" role="alert">${esc(st.msg)}</p>` : ''}
      ${st.busy ? '<p class="tp-busy" role="status">送出中，請稍等…</p>' : ''}
    </div>
    <p class="ap-hint tp-inner">公司同事來支援：這裡只統計檔期支援的時數，不會寫進 Apollo，<b>Apollo 的上下班卡照常要打</b>。</p>`;
  if (st.ask && !askForm()) { const g = box.querySelector('[data-tp="go"]'); if (g && !lock) g.focus(); }
}
function renderDone(box, ev){
  const d = st.done;
  box.innerHTML = `<section class="ap-done tp-done${d.k === 'out' ? ' out' : ''}" tabindex="-1" id="tp-done">
    <p class="tp-ok" aria-hidden="true">✓</p>
    <h1>${esc(d.name)}　${d.k === 'in' ? '上班' : '下班'}${d.dup ? '' : '簽到完成'}</h1>
    <p class="when">${esc(d.at)}</p>
    ${d.dup ? `<p>${esc(d.message)}</p>` : d.k === 'out' ? `<p>今天上班 ${esc(d.in)}${d.y ? '（昨天）' : ''}、下班 ${esc(d.at)}，辛苦了！</p>${d.f ? `<p class="tp-sum">${d.min >= 0 ? `今天總共 <b>${dur(d.min)}</b><br>` : ''}休息 ${d.f.brk ? dur(d.f.brk) : '沒有'}・中途離開 ${d.f.lv ? dur(d.f.lv) : '沒有'}<br>${esc(d.f.job)}</p>` : ''}` : '<p>下班時記得再掃一次 QR Code，按「下班」。</p>'}
    ${d.added ? `<p class="tp-apollo">已經把「${esc(d.name)}」加進這個檔期的名單；下次簽到打一樣的名字就好。</p>` : ''}
    ${d.inner ? '<p class="tp-apollo"><b>Apollo 的上下班卡照常要打。</b>這裡只統計檔期支援的時數，不會寫進 Apollo。</p>' : ''}
    <p class="tp-ev-s">${esc(ev.name)}</p>
    <button class="ap-btn" type="button" data-tp="back">完成</button>
  </section>`;
  const el = $('#tp-done'); if (el) el.focus();
}

/** 按「上班」／「下班」：先檢查有打名字，再顯示一次「○○○，上班？」讓本人確認 */
function ask(k){
  const i = $('#tp-n'); if (i) st.n = i.value;
  if (!clean(st.n)) { st.msg = '請先輸入你的名字'; render(); const j = $('#tp-n'); if (j) j.focus(); return; }
  st.msg = ''; st.ask = k;
  if (askForm()) {   // 換人就重填；同一個人、或上次沒送出成功（例如名字打錯，n 是 '*'）填過的還在
    if (!st.f || (st.f.n !== '*' && st.f.n !== nk(st.n))) st.f = newForm(st.n); else st.f.n = nk(st.n);
  }
  render();
  if (askForm()) { const h = $('#tp-form-h'); if (h) { h.focus({preventScroll:true}); h.closest('section').scrollIntoView({block:'start'}); } }
}
/** 按「確定」：下班先檢查三項都填好 */
function go(){
  if (!askForm()) { punch(st.ask, clean(st.n)); return; }
  const r = readForm();
  if (r.err) { st.msg = r.err; render(); const i = $(r.sel); if (i) { i.focus(); i.closest('fieldset, .ap-f').scrollIntoView({block:'center'}); } return; }
  punch('out', clean(st.n), r.o);
}
async function punch(k, name, extra){
  st.busy = k; st.msg = ''; render();
  try {
    const j = await api('tmpPunch', Object.assign({n:name, k, d:DEV, v:2}, extra || {}));
    lsSet(ME_KEY, j.name || name);
    remember(j.name || name, j.k || k);
    st.n = j.name || name;
    st.done = {k:j.k || k, name:j.name || name, at:j.at, in:j.in, y:j.y, dup:!!j.dup, inner:!!j.inner, added:!!j.added, message:j.message || '',
      f:k === 'out' && !j.dup && extra && 'brk' in extra ? extra : null, min:typeof j.min === 'number' ? j.min : -1};
    st.ask = ''; st.pick = null; st.nw = null; st.same = null; st.dept = null; st.f = null; st.busy = '';
    render();
    return;
  } catch (e) {
    st.ask = '';
    if (st.f) st.f.n = '*';
    if (e.code === 'pick' && e.j && Array.isArray(e.j.choices) && e.j.choices.length) { st.pick = {k, x:extra, choices:e.j.choices.map(String)}; st.busy = ''; render(); return; }
    if (e.code === 'new') { st.pick = null; st.nw = {k, name:(e.j && e.j.name) || name}; st.busy = ''; render(); const b = document.querySelector('[data-tp="nw"]'); if (b) b.focus(); return; }
    if (e.code === 'dept' && e.j && Array.isArray(e.j.choices)) { st.nw = null; st.pick = null; st.dept = {k, name:(e.j && e.j.name) || name, x:extra, choices:e.j.choices.map(String)}; st.busy = ''; render(); const b = document.querySelector('[data-tp="dept"]'); if (b) b.focus(); return; }
    if (e.code === 'bad_detail') st.ask = 'out';   // 休息、暫離不對：留在表單讓他改
    if (e.code === 'same') { st.pick = null; st.same = {k, name:(e.j && e.j.name) || name, n:name}; st.busy = ''; render(); const b = document.querySelector('[data-tp="same"]'); if (b) b.focus(); return; }
    st.pick = null; st.nw = null; st.same = null; st.dept = null;
    st.msg = OLD.includes(e.code) ? '簽到系統還在更新，請先請現場負責人用紙本記下你的時間。' : e.message && !/fetch|network|json/i.test(e.message) ? e.message : '沒有送出（網路不穩）。請確認網路後再按一次；一直不行請找現場負責人。';
  }
  st.busy = '';
  render();
  if (/找不到|停用/.test(st.msg)) { const i = $('#tp-n'); if (i) { i.focus(); i.select(); } }
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-tp]'); if (!b || b.disabled) return;
  const a = b.dataset.tp;
  if (a === 'in' || a === 'out') ask(a);
  else if (a === 'go') go();
  else if (a === 'pick') punch(st.pick.k, b.dataset.n, st.pick.x);
  else if (a === 'dept') punch(st.dept.k, st.dept.name, Object.assign({}, st.dept.x, {dp:b.dataset.v}));
  else if (a === 'nw') punch(st.nw.k, st.nw.name, {nw:b.dataset.v});
  else if (a === 'same') punch(st.same.k, st.same.n, {same:1});
  else if (a === 'notsame') {
    const nm = st.same.name; st.same = null;
    st.msg = `請在名字後面加註記再按一次，例如「${nm}（A11）」或「${nm}2」，跟另一位分開。`;
    render(); const i = $('#tp-n'); if (i) { i.focus(); const L = i.value.length; try { i.setSelectionRange(L, L); } catch {} }
  }
  else if (a === 'cancel') { st.ask = ''; st.pick = null; st.nw = null; st.same = null; st.dept = null; st.msg = ''; render(); const i = $('#tp-n'); if (i) { i.focus(); i.select(); } }
  else if (a === 'back') { st.done = null; st.msg = ''; render(); }
  else if (a === 'reload') { st.err = ''; render(); load(); }
});
/** 下班表單：填了就記在 st.f（重畫、沒送出成功都還在） */
function formInput(t){
  const F = st.f, m = F && /^tp-(brk|lv)$/.exec(t.name || ''), x = F && /^tp-(brk|lv)X$/.exec(t.id || '');
  if (!F || !(m || x || t.id === 'tp-job')) return false;
  if (m) { F[m[1]] = t.value; const p = $(`#tp-${m[1]}-x`); if (p) p.hidden = t.value !== 'x'; if (t.value === 'x') $(`#tp-${m[1]}X`).focus(); }
  else if (x) F[x[1] + 'X'] = t.value;
  else F.job = t.value;
  if (st.msg) { st.msg = ''; const e = document.querySelector('.tp-err'); if (e) e.remove(); }
  return true;
}
document.addEventListener('input', e => {
  if (formInput(e.target) || e.target.id !== 'tp-n') return;
  st.n = e.target.value;
  if (st.msg) { st.msg = ''; const m = document.querySelector('.tp-err'); if (m) m.remove(); }
  // 名字換了，猜下一個按鈕也跟著換
  const nx = guessNext();
  for (const k of ['in', 'out']) { const btn = document.querySelector(`.tp-${k}[data-tp="${k}"]`); if (btn) btn.classList.toggle('next', k === nx); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'tp-n') { e.preventDefault(); ask(guessNext()); }
  else if (e.key === 'Enter' && /^tp-(brk|lv)X$/.test(e.target.id || '')) { e.preventDefault(); go(); }
  else if (e.key === 'Escape' && panel() && !st.busy) { st.ask = ''; st.pick = null; st.nw = null; st.same = null; st.dept = null; render(); const i = $('#tp-n'); if (i) i.focus(); }
});
// 時鐘每 15 秒更新；切回這個分頁時重新讀（檔期是否開放、時間校正）
setInterval(() => { const c = $('#tp-clock'); if (c) c.textContent = tw(nowMs()).slice(11, 16); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && st.info && !st.busy && !st.done && !panel()) load(true); });
render();
if (T) load();
})();
