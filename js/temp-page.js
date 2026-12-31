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
 * v128（同一天，使用者：「改成休息、中途離開也要打卡」「工作內容 下班再填寫」，雲端後端第 54 版，tmpInfo 回 det: 2）：
 *   多四個打卡：休息（rest）→ 休息結束（restend）、中途離開（away）→ 回來了（back）；下班只填工作內容。
 *   忘了按結束：按「休息結束」時可以選「早就回來了」填時間；直接按下班會先問幾點回來（bk，看板會標「補填」）。
 *   det 是 1（後端還是第 53 版）照 v127 的填寫方式；部署後就不會再用到（formHtml 裡 det 1 的部分可以拿掉）。
 * v131（2026-12-31，使用者：「讓同仁檢核自己今天打卡紀錄，像Apollo那樣，打卡完可以去「出勤紀錄」查詢」「今天做了什麼請再新增〔宅配〕〔裝袋〕，
 *   只需要寫支援項目即可，不用寫數量」，雲端後端第 56 版，tmpInfo 回 det: 3、jobs 支援項目）：
 *   「出勤紀錄」（tmpMine）：今天每一次打卡、時數、支援項目，和這個月、上個月每一天；只有用這個名字簽到過的手機看得到，只能看不能改。
 *   公司支援下班用選的（jobs 可以多選，加「其他」自己寫），不用寫數量；外包、移工照舊寫做了什麼、做了多少。
 *   這支手機不知道他是誰（例如換了手機）就先給選的，後端回 need_num 再請他補數量。
 * 這支手機記：上次打的名字、上次按的是哪個（猜下一個要按哪個、是不是還在休息）、身分，裝置代碼（看板看得出同一支手機幫好幾個人簽）。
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
const st = {info:null, err:'', n:lsGet(ME_KEY), ask:'', seg:null, note:'', bkOn:false, bk:'', pick:null, nw:null, same:null, dept:null, f:null, busy:'', msg:'', done:null, mine:null, skew:0, loading:false};
const panel = () => !!(st.ask || st.pick || st.nw || st.same || st.dept);
/** 回到「輸入名字、選按鈕」 */
const reset = () => { st.ask = ''; st.seg = null; st.note = ''; st.bkOn = false; st.bk = ''; st.pick = null; st.nw = null; st.same = null; st.dept = null; };
/** 下班要填的：job 工作內容；bkm、bk 休息／離開忘了按結束時問幾點回來；brk、lv 只有第 53 版後端用（選的分鐘數，'x'＝其他，看 brkX、lvX）；n 是誰的 */
/** pick、other：公司支援選的項目和自己寫的；num：後端說要寫數量（外包、移工） */
const newForm = n => ({n:nk(n), brk:'', brkX:'', lv:'0', lvX:'', bkm:'', bk:'', job:'', noNum:false, pick:[], other:'', num:false});
const det = () => st.info ? Number(st.info.det) || 0 : 0;   // 0 第 52 版以前、1 第 53 版（下班填分鐘數）、2 第 54 版（休息、離開打卡）、3 第 56 版（出勤紀錄、支援項目用選的）
const askForm = () => st.ask === 'out' && det() > 0;
/** 支援項目（看板設定的） */
const jobs = () => Array.isArray((st.info || {}).jobs) ? st.info.jobs.map(String) : [];
/** 下班用選的：公司支援（還不知道身分也先用選的）；外包、移工要寫數量 */
const byItem = () => det() > 2 && !(st.f && st.f.num) && !['temp', 'mig'].includes((lastMap()[nk(st.n)] || {}).kd);
/** 每一種打卡：btn 按鈕、q 確認那句、done 完成 */
const ACT = {
  in:{btn:'上班', q:'上班', done:'上班簽到完成'}, out:{btn:'下班', q:'下班', done:'下班簽到完成'},
  rest:{btn:'休息', q:'開始休息', done:'開始休息'}, restend:{btn:'休息結束', q:'休息結束', done:'休息結束'},
  away:{btn:'中途離開', q:'中途離開', done:'中途離開'}, back:{btn:'回來了', q:'回來了', done:'回來了'}
};
const SEG_K = {brk:'rest', lv:'away'}, SEG_END = {brk:'restend', lv:'back'}, SEG_TXT = {brk:'開始休息', lv:'中途離開'};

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
function remember(n, k, hm, kd){   // kd 身分（inner／temp／mig）：沒給就留著上次的
  const m = lastMap(), old = m[nk(n)] || {}; if (k) m[nk(n)] = {k, at:nowMs(), hm:hm || '', kd:kd || old.kd || ''}; else delete m[nk(n)];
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

/** 這支手機上次幫這個名字按的（16 小時內） */
function lastOf(){ const L = clean(st.n) && lastMap()[nk(st.n)]; return L && nowMs() - L.at < 16 * 3600000 ? L : null; }
/** 這支手機記得他還在休息／離開中 → { t, at }（只是猜的，後端才知道真的） */
function segGuess(){ const L = det() > 1 && lastOf(); return L && L.k === 'rest' ? {t:'brk', at:L.hm} : L && L.k === 'away' ? {t:'lv', at:L.hm} : null; }
/** 猜下一個要按哪個：按過「上班」→ 下班；在休息 → 休息結束；離開中 → 回來了 */
function guessNext(){
  const L = lastOf(), s = segGuess();
  return s ? SEG_END[s.t] : L && ['in', 'restend', 'back'].includes(L.k) ? 'out' : 'in';
}
function render(){
  const box = $('#tp'), f = document.activeElement && document.activeElement.id;
  draw(box);
  if (f === 'tp-n') { const i = $('#tp-n'); if (i) { i.focus(); const L = i.value.length; try { i.setSelectionRange(L, L); } catch {} } }
}
/** 0:30、4:05 這種時數 → 「30 分」「4 小時 5 分」 */
const dur = m => m < 60 ? `${m} 分` : `${Math.floor(m / 60)} 小時${m % 60 ? ` ${m % 60} 分` : ''}`;
/** 下班前填：工作內容；還在休息／離開中就先問幾點回來（第 53 版後端：休息、暫離也用填的） */
function formHtml(lock){
  const F = st.f, dis = lock ? ' disabled' : '';
  const opts = (k, zero, label) => `<fieldset class="tp-fs"><legend>${label}</legend><div class="ap-opts">
      ${[['0', zero], ['30', '30 分'], ['60', '1 小時'], ['x', '其他']].map(([v, t]) => `<label><input type="radio" name="tp-${k}" value="${v}"${F[k] === v ? ' checked' : ''}${dis}> ${t}</label>`).join('')}</div>
      <p class="tp-x" id="tp-${k}-x"${F[k] === 'x' ? '' : ' hidden'}><label>幾分鐘 <input type="text" inputmode="numeric" maxlength="3" id="tp-${k}X" value="${esc(F[k + 'X'])}"${dis}></label></p></fieldset>`;
  const s = st.seg, still = s ? `<fieldset class="tp-fs"><legend>你 ${esc(s.at)} ${SEG_TXT[s.t]}，還沒按「${ACT[SEG_END[s.t]].btn}」。幾點回來的？</legend><div class="ap-opts two">
      ${[['t', '有回來'], ['-', '沒有再回來']].map(([v, t]) => `<label><input type="radio" name="tp-bkm" value="${v}"${F.bkm === v ? ' checked' : ''}${dis}> ${t}</label>`).join('')}</div>
      <p class="tp-x" id="tp-bkm-x"${F.bkm === 't' ? '' : ' hidden'}><label>回來的時間 <input type="time" id="tp-bkF" value="${esc(F.bk)}"${dis}></label></p></fieldset>` : '';
  return `<section class="ap-sec tp-pick tp-form" aria-labelledby="tp-form-h">
      <h2 id="tp-form-h" tabindex="-1">${esc(clean(st.n))}，下班前填一下</h2>
      ${det() === 1 ? opts('brk', '沒有休息', '休息多久？（吃飯、休息）') + opts('lv', '沒有', '有沒有中途離開？（回去做別的事）') : still}
      ${byItem() ? itemsHtml(dis) : `<div class="ap-f tp-job"><label for="tp-job">今天做了什麼、做了多少？</label>
        <textarea id="tp-job" rows="2" maxlength="200" placeholder="例如：折黃金盒 72、裝盒 120"${dis}>${esc(F.job)}</textarea></div>`}
    </section>`;
}
/** 公司支援：選今天支援的項目（可以好幾個），沒有的自己寫；不用寫數量 */
function itemsHtml(dis){
  const F = st.f, js = jobs();
  return `${js.length ? `<fieldset class="tp-fs tp-items"><legend>今天支援了哪些項目？（可以選好幾個）</legend><div class="ap-opts two">
      ${js.map(j => `<label><input type="checkbox" name="tp-item" value="${esc(j)}"${F.pick.includes(j) ? ' checked' : ''}${dis}> ${esc(j)}</label>`).join('')}</div></fieldset>` : ''}
      <div class="ap-f tp-job"><label for="tp-other">${js.length ? '其他（上面沒有的才寫）' : '今天支援了什麼？'}</label>
        <input type="text" id="tp-other" maxlength="100" autocomplete="off" enterkeyhint="done" placeholder="例如：貼標籤" value="${esc(F.other)}"${dis}></div>`;
}
/** 讀填的內容；有問題回傳 { err, sel }，沒問題回傳要送的 { job, bk }（第 53 版後端是 { brk, lv, job }） */
function readForm(){
  const F = st.f, o = {};
  if (det() > 1 && st.seg) {
    if (!F.bkm) return {err:'請選有沒有回來', sel:'input[name="tp-bkm"]'};
    if (F.bkm === 't' && !/^\d{2}:\d{2}$/.test(F.bk)) return {err:'請填幾點回來的', sel:'#tp-bkF'};
    o.bk = F.bkm === 't' ? F.bk : '-';
  }
  for (const [k, name, max] of det() === 1 ? [['brk', '休息', 480], ['lv', '中途離開', 960]] : []) {
    if (F[k] === '') return {err:`請選${name}多久`, sel:`input[name="tp-${k}"]`};
    const t = String(F[k + 'X']).normalize('NFKC').trim();
    if (F[k] === 'x' && (!/^\d{1,3}$/.test(t) || +t < 1 || +t > max)) return {err:`${name}請填分鐘數，例如 45`, sel:`#tp-${k}X`};
    o[k] = F[k] === 'x' ? +t : +F[k];
  }
  if (byItem()) {
    o.job = jobs().filter(j => F.pick.includes(j)).concat(clean(F.other) || []).join('、');
    return o.job ? {o} : jobs().length ? {err:'請選今天支援了哪些項目', sel:'input[name="tp-item"]'} : {err:'請寫今天支援了什麼', sel:'#tp-other'};
  }
  o.job = clean(F.job);
  if (!o.job) return {err:'請寫今天做了什麼、做了多少', sel:'#tp-job'};
  if (!/[\d０-９一二三四五六七八九十百千半]/.test(o.job)) {
    if (!F.noNum) { F.noNum = true; return {err:'還沒寫數量（例如：裝盒 120）。真的沒有數量，再按一次「確定」就好', sel:'#tp-job'}; }
    o.nn = 1;
  }
  return {o};
}
/** 下面的按鈕：上班、下班；第 54 版多休息、中途離開（休息中換成「休息結束」） */
function btnsHtml(){
  const next = guessNext(), s = segGuess(), dis = st.busy ? ' disabled' : '';
  const b = (k, c) => `<button class="tp-btn tp-${k}${c || ''}${next === k ? ' next' : ''}" type="button" data-tp="${k}"${dis}>${ACT[k].btn}</button>`;
  return b('in') + b('out') + (det() < 2 ? '' : s ? b(SEG_END[s.t], ' tp-s tp-wide') : b('rest', ' tp-s') + b('away', ' tp-s'));
}
/** 確認那一塊：「○○○，開始休息？」 */
function askHtml(){
  const k = st.ask, dis = st.busy ? ' disabled' : '', end = k === 'restend' || k === 'back', s = st.seg;
  const say = askForm() ? (det() === 1 ? '填好上面三項再按「確定」。' : '填好上面再按「確定」。') : st.note || (end && s && s.at ? `${s.at} ${SEG_TXT[s.t]}。` : '確認名字對了再按「確定」。');
  return `<div class="tp-ask" role="alertdialog" aria-labelledby="tp-ask-q" aria-describedby="tp-ask-d">
          <p id="tp-ask-q" class="tp-ask-q"><b>${esc(clean(st.n))}</b>，${ACT[k].q}？</p>
          <p id="tp-ask-d" class="tp-ask-d">${esc(say)}</p>
          ${end && st.bkOn ? `<p class="tp-x tp-bk"><label>幾點回來的？ <input type="time" id="tp-bk" value="${esc(st.bk)}"${dis}></label></p>` : ''}
          <button class="tp-btn tp-${k} next" type="button" data-tp="go"${dis}>確定</button>
          <button class="tp-btn tp-no" type="button" data-tp="cancel"${dis}>取消</button>
          ${end && !st.bkOn ? `<button class="tp-early" type="button" data-tp="early"${dis}>早就回來了，忘了按？填時間</button>` : ''}
        </div>`;
}
function draw(box){
  if (!T) { box.innerHTML = `<section class="ap-sec tp-msg"><h1>請掃現場的 QR Code</h1><p>這個網址少了簽到代碼。請用手機相機掃現場貼的 QR Code 打開，或請現場負責人把簽到連結傳給你。</p></section>`; return; }
  if (!st.info) {
    box.innerHTML = st.err ? `<section class="ap-sec tp-msg"><h1>現在不能簽到</h1><p>${esc(st.err)}</p><button class="ob-b2" type="button" data-tp="reload">重新整理</button></section>`
      : '<p class="ap-loading">讀取中…</p>';
    return;
  }
  const I = st.info, ev = I.ev, today = I.today;
  if (st.mine) { renderMine(box, ev); return; }
  if (st.done) { renderDone(box, ev); return; }
  const range = ev.start && ev.end ? `${md(ev.start)}–${md(ev.end)}` : ev.start ? `${md(ev.start)} 起` : '';
  const n = clean(st.n), lock = !!st.busy;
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
      <p class="ap-hint">打你的全名，每次都要打一模一樣。第一次簽到會請你選身分。${det() > 1 ? '<b>休息、中途離開也要打卡</b>，回來再按一次。' : ''}</p>
      ${det() > 2 && !panel() ? `<button class="tp-minebtn" type="button" data-tp="mine"${lock ? ' disabled' : ''}>出勤紀錄（看我的打卡）</button>` : ''}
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
      ${st.ask ? askHtml() : panel() ? '' : `<div class="tp-btns" id="tp-btns">${btnsHtml()}</div>`}
      ${st.msg ? `<p class="tp-err" role="alert">${esc(st.msg)}</p>` : ''}
      ${st.busy ? '<p class="tp-busy" role="status">送出中，請稍等…</p>' : ''}
    </div>
    <p class="ap-hint tp-inner">公司同事來支援：這裡只統計檔期支援的時數，不會寫進 Apollo，<b>Apollo 的上下班卡照常要打</b>。</p>`;
  if (st.ask && !askForm() && !st.bkOn) { const g = box.querySelector('[data-tp="go"]'); if (g && !lock) g.focus(); }
}
function renderDone(box, ev){
  const d = st.done, sum = d.f ? `<p class="tp-sum">${d.min >= 0 ? `今天總共 <b>${dur(d.min)}</b><br>` : ''}休息 ${d.brk ? dur(d.brk) : '沒有'}${d.auto && d.brk ? '（沒打休息卡，自動算）' : ''}・中途離開 ${d.lv ? dur(d.lv) : '沒有'}<br>${esc(d.f.job)}</p>` : '';
  const say = d.dup ? `<p>${esc(d.message)}</p>`
    : d.k === 'out' ? `<p>今天上班 ${esc(d.in)}${d.y ? '（昨天）' : ''}、下班 ${esc(d.at)}，辛苦了！</p>${sum}`
    : d.k === 'rest' ? '<p>休息完<b>再掃一次 QR Code</b>，按「休息結束」。</p>'
    : d.k === 'away' ? '<p>回來時<b>再掃一次 QR Code</b>，按「回來了」。</p>'
    : d.k === 'restend' || d.k === 'back' ? `<p>${esc(d.from)}–${esc(d.at)}，${d.k === 'back' ? '離開' : '休息'}了 ${dur(d.min)}。</p>`
    : `<p>${det() > 1 ? '休息、中途離開、下班都要再掃一次 QR Code 打卡。' : '下班時記得再掃一次 QR Code，按「下班」。'}</p>`;
  box.innerHTML = `<section class="ap-done tp-done${d.k === 'in' || d.k === 'restend' || d.k === 'back' ? '' : ' out'}" tabindex="-1" id="tp-done">
    <p class="tp-ok" aria-hidden="true">✓</p>
    <h1>${esc(d.name)}　${d.dup ? ACT[d.k].q : ACT[d.k].done}</h1>
    <p class="when">${esc(d.at)}</p>
    ${say}
    ${d.added ? `<p class="tp-apollo">已經把「${esc(d.name)}」加進這個檔期的名單；下次簽到打一樣的名字就好。</p>` : ''}
    ${d.inner ? '<p class="tp-apollo"><b>Apollo 的上下班卡照常要打。</b>這裡只統計檔期支援的時數，不會寫進 Apollo。</p>' : ''}
    <p class="tp-ev-s">${esc(ev.name)}</p>
    <button class="ap-btn" type="button" data-tp="ok">完成</button>
    ${det() > 2 ? '<button class="tp-early" type="button" data-tp="mine">看我的出勤紀錄</button>' : ''}
  </section>`;
  const el = $('#tp-done'); if (el) el.focus();
}

/* ---------- 出勤紀錄：本人看自己的打卡（只能看） ---------- */
const SEG_LOG = {brk:['開始休息', '休息結束'], lv:['中途離開', '回來了']};
/** 一天的每一次打卡：<li>時間、動作</li> */
function logHtml(x){
  const l = [];
  l.push(x.in ? [x.in, '上班'] : ['—', '沒有上班打卡']);
  for (const s of x.seg || []) {
    l.push([s.a, SEG_LOG[s.t][0]]);
    if (s.b) l.push([s.b, SEG_LOG[s.t][1] + (s.f ? '（自己補填的時間）' : '')]);
  }
  if (x.out) l.push([x.out, `下班${x.x ? '（隔天）' : ''}`]);
  return `<ol class="tp-log">${l.map(([t, a]) => `<li><b>${esc(t)}</b><span>${esc(a)}</span></li>`).join('')}</ol>`;
}
/** 一天的時數、項目；now＝現在還在上班的那一筆 */
function daySum(x, now){
  const k = (x.seg || []).find(s => !s.b), L = [];
  if (x.min >= 0) L.push(`總共 <b>${dur(x.min)}</b>`, `休息 ${x.brk ? dur(x.brk) : '沒有'}${x.auto && x.brk ? '（沒打休息卡，自動算）' : ''}・中途離開 ${x.lv ? dur(x.lv) : '沒有'}`);
  else if (now) L.push(k ? `<b>${k.t === 'brk' ? '休息中' : '離開中'}</b>，回來要再打卡` : '<b>還沒打下班卡</b>');
  else L.push('<b>少一次打卡，時數還沒算</b>，請找現場負責人或人資補');
  if (x.job) L.push(esc(x.job));
  if (x.fix) L.push('人資更正過這一天的時間');
  return `<p class="tp-sum">${L.join('<br>')}</p>`;
}
function renderMine(box, ev){
  const M = st.mine, d = M.data, back = `<button class="ap-btn" type="button" data-tp="mine-x">回到打卡</button>`;
  let h = '';
  if (d) {
    const t = d.day, cur = d.m === d.months[0], mt = `${d.m.slice(0, 4)} 年 ${+d.m.slice(5)} 月`;
    const live = x => !!t && x.d === t.d && !x.out && !!x.in;
    h = `<section class="ap-sec tp-mine" id="tp-mine" tabindex="-1" aria-labelledby="tp-mine-h">
      <h2 id="tp-mine-h">${esc(d.name)}的出勤紀錄</h2>
      <h3>${t && t.d !== d.today ? `昨天 ${md(t.d)}（${wd(t.d)}）上班，還沒下班` : `今天 ${md(d.today)}（${wd(d.today)}）`}</h3>
      ${!t ? '<p class="tp-none">今天還沒有打卡。</p>' : t.void ? '<p class="tp-none">人資把今天的紀錄作廢了，不算時數。</p>' : logHtml(t) + daySum(t, live(t))}
    </section>
    <section class="ap-sec tp-mine" aria-labelledby="tp-mon-h">
      <div class="tp-monh"><h2 id="tp-mon-h">${mt}</h2><button class="ob-b2" type="button" data-tp="mine-m" data-m="${esc(d.months[cur ? 1 : 0])}"${M.busy ? ' disabled' : ''}>${cur ? '看上個月' : '看這個月'}</button></div>
      <p class="tp-mt">${d.tot.days} 天・共 <b>${dur(d.tot.min)}</b></p>
      ${d.days.length ? `<ul class="tp-days">${d.days.map(x => `<li>${x.void ? `<p><b>${md(x.d)}（${wd(x.d)}）</b><span>人資作廢，不算時數</span></p>`
        : `<details><summary><b>${md(x.d)}（${wd(x.d)}）</b><span>${esc(x.in || '—')}–${x.out ? esc(x.out) : ''}</span><em>${x.min >= 0 ? dur(x.min) : live(x) ? '上班中' : '少打卡'}</em></summary>${logHtml(x)}${daySum(x, live(x))}</details>`}</li>`).join('')}</ul>` : '<p class="tp-none">這個月還沒有紀錄。</p>'}
    </section>`;
  } else {
    h = `<section class="ap-sec tp-mine" id="tp-mine" tabindex="-1" aria-labelledby="tp-mine-h"><h2 id="tp-mine-h">出勤紀錄</h2>
      ${M.busy ? '<p class="tp-none" role="status">讀取中…</p>' : `<p class="tp-err" role="alert">${esc(M.err)}</p>`}</section>`;
  }
  box.innerHTML = `${h}
    ${d && M.err ? `<p class="tp-err" role="alert">${esc(M.err)}</p>` : ''}
    <p class="ap-hint tp-inner">只能看、不能改。時間不對、忘了打卡，請找現場負責人或人資更正。這裡只有「${esc(ev.name)}」的紀錄，不是 Apollo 的。</p>
    <div class="tp-acts one">${back}</div>`;
}
/** 讀出勤紀錄；m 月份（空＝這個月） */
async function openMine(name, m){
  const old = st.mine && st.mine.data && m ? st.mine.data : null;
  st.done = null; st.msg = ''; reset(); st.n = name; const me = st.mine = {busy:true, data:old, err:''}; render();
  let r;
  try { r = {data:await api('tmpMine', {n:name, d:DEV, m:m || ''})}; }
  catch (e) {
    if (st.mine === me && e.code === 'pick' && e.j && Array.isArray(e.j.choices)) { st.mine = null; st.pick = {k:'mine', choices:e.j.choices.map(String)}; render(); return; }
    r = {data:old, err:e.code && !OLD.includes(e.code) ? e.message : '讀不到紀錄，請確認網路後再試一次。'};
  }
  if (st.mine !== me) return;   // 等的時候已經按「回到打卡」或換月份
  if (r.data) st.n = r.data.name;
  st.mine = Object.assign({busy:false, err:''}, r); render();
  const el = $('#tp-mine'); if (el) { el.focus({preventScroll:true}); if (!m) window.scrollTo(0, 0); }
}

/** 按「上班」／「下班」：先檢查有打名字，再顯示一次「○○○，上班？」讓本人確認 */
function ask(k){
  const i = $('#tp-n'); if (i) st.n = i.value;
  if (!clean(st.n)) { st.msg = '請先輸入你的名字'; render(); const j = $('#tp-n'); if (j) j.focus(); return; }
  reset(); st.msg = ''; st.ask = k;
  const s = segGuess(); if (s && (k === 'out' || k === SEG_END[s.t])) st.seg = s;
  if (askForm()) {   // 換人就重填；同一個人、或上次沒送出成功（例如名字打錯，n 是 '*'）填過的還在
    if (!st.f || (st.f.n !== '*' && st.f.n !== nk(st.n))) st.f = newForm(st.n); else st.f.n = nk(st.n);
  }
  render();
  if (askForm()) { const h = $('#tp-form-h'); if (h) { h.focus({preventScroll:true}); h.closest('section').scrollIntoView({block:'start'}); } }
}
/** 按「確定」：下班先檢查都填好；補填回來時間的先檢查有填 */
function go(){
  if (!askForm()) {
    if (st.bkOn && !/^\d{2}:\d{2}$/.test(st.bk)) { st.msg = '請填幾點回來的'; render(); const i = $('#tp-bk'); if (i) i.focus(); return; }
    punch(st.ask, clean(st.n), st.bkOn ? {bk:st.bk} : null); return;
  }
  const r = readForm();
  if (r.err) { st.msg = r.err; render(); const i = $(r.sel); if (i) { i.focus(); i.closest('fieldset, .ap-f').scrollIntoView({block:'center'}); } return; }
  punch('out', clean(st.n), r.o);
}
async function punch(k, name, extra){
  st.busy = k; st.msg = ''; render();
  try {
    const j = await api('tmpPunch', Object.assign({n:name, k, d:DEV, v:4}, extra || {}));
    lsSet(ME_KEY, j.name || name);
    remember(j.name || name, j.k || k, j.at, 'mig' in j ? (j.mig ? 'mig' : j.inner ? 'inner' : 'temp') : '');   // 第 54 版以前不分公司支援和移工
    st.n = j.name || name;
    const old = extra && 'brk' in extra ? extra : null;   // 第 53 版後端：回覆裡沒有 brk、lv，用填的
    st.done = {k:j.k || k, name:j.name || name, at:j.at, in:j.in, from:j.from || '', y:j.y, dup:!!j.dup, inner:!!j.inner, added:!!j.added, message:j.message || '',
      f:k === 'out' && !j.dup && extra && 'job' in extra ? extra : null, min:typeof j.min === 'number' ? j.min : -1, brk:old ? old.brk : j.brk || 0, lv:old ? old.lv : j.lv || 0, auto:!!j.auto};
    reset(); st.f = null; st.busy = '';
    render();
    return;
  } catch (e) {
    const was = {seg:st.seg, note:st.note, bkOn:st.bkOn, bk:st.bk, pick:st.pick, nw:st.nw, same:st.same, dept:st.dept};
    st.ask = '';
    if (st.f) st.f.n = '*';
    if ((e.code === 'in_seg' || e.code === 'seg_open') && e.j && SEG_END[e.j.seg]) {   // 還在休息／離開中：請他按結束；要下班的先問幾點回來
      const s = {t:e.j.seg, at:String(e.j.at || '')}, nm = e.j.name || name;
      reset(); st.n = nm; st.seg = s; st.busy = ''; remember(nm, SEG_K[s.t], s.at);
      if (e.code === 'seg_open') { st.ask = 'out'; if (!st.f) st.f = newForm(nm); st.f.n = nk(nm); }
      else { st.ask = SEG_END[s.t]; st.note = e.message; }
      render();
      const i = e.code === 'seg_open' && $('input[name="tp-bkm"]'); if (i) { i.focus(); i.closest('fieldset').scrollIntoView({block:'center'}); }
      return;
    }
    if (e.code === 'need_num' && st.f) {   // 外包、移工：請他補數量（選好的項目先帶進去）
      reset(); st.ask = 'out'; st.seg = was.seg; st.f.n = nk(name); st.f.num = true; st.f.noNum = true; st.f.job = (extra && extra.job) || ''; st.busy = ''; st.msg = e.message;
      render(); const i = $('#tp-job'); if (i) { i.focus(); i.closest('.ap-f').scrollIntoView({block:'center'}); }
      return;
    }
    if (e.code === 'no_seg') remember(name, 'in');   // 這支手機記錯了（在別支手機按過結束、或人事改過）
    else if (e.code === 'done') remember(name, 'out');
    else if (e.code === 'no_in') remember(name, '');
    if (e.code === 'pick' && e.j && Array.isArray(e.j.choices) && e.j.choices.length) { st.pick = {k, x:extra, choices:e.j.choices.map(String)}; st.busy = ''; render(); return; }
    if (e.code === 'new') { st.pick = null; st.nw = {k, name:(e.j && e.j.name) || name}; st.busy = ''; render(); const b = document.querySelector('[data-tp="nw"]'); if (b) b.focus(); return; }
    if (e.code === 'dept' && e.j && Array.isArray(e.j.choices)) { st.nw = null; st.pick = null; st.dept = {k, name:(e.j && e.j.name) || name, x:extra, choices:e.j.choices.map(String)}; st.busy = ''; render(); const b = document.querySelector('[data-tp="dept"]'); if (b) b.focus(); return; }
    if (e.code === 'bad_detail') { st.ask = k; Object.assign(st, was, {pick:null, nw:null, same:null, dept:null, msg:e.message, busy:''}); render(); return; }   // 填的時間不對：留著讓他改
    if (e.code === 'same') { st.pick = null; st.same = {k, name:(e.j && e.j.name) || name, n:name}; st.busy = ''; render(); const b = document.querySelector('[data-tp="same"]'); if (b) b.focus(); return; }
    reset();
    st.msg = OLD.includes(e.code) ? '簽到系統還在更新，請先請現場負責人用紙本記下你的時間。' : e.message && !/fetch|network|json/i.test(e.message) ? e.message : '沒有送出（網路不穩）。請確認網路後再按一次；一直不行請找現場負責人。';
  }
  st.busy = '';
  render();
  if (/找不到|停用/.test(st.msg)) { const i = $('#tp-n'); if (i) { i.focus(); i.select(); } }
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-tp]'); if (!b || b.disabled) return;
  const a = b.dataset.tp;
  if (ACT[a]) ask(a);
  else if (a === 'early') { st.bkOn = true; st.msg = ''; render(); const i = $('#tp-bk'); if (i) i.focus(); }
  else if (a === 'go') go();
  else if (a === 'mine') {
    const i = $('#tp-n'), n = st.done ? st.done.name : clean(i ? i.value : st.n);
    if (n) openMine(n); else { st.msg = '請先輸入你的名字'; render(); const j = $('#tp-n'); if (j) j.focus(); }
  }
  else if (a === 'mine-m') openMine(st.mine.data.name, b.dataset.m);
  else if (a === 'mine-x') { st.mine = null; st.msg = ''; render(); window.scrollTo(0, 0); }
  else if (a === 'pick') { if (st.pick.k === 'mine') openMine(b.dataset.n); else punch(st.pick.k, b.dataset.n, st.pick.x); }
  else if (a === 'dept') punch(st.dept.k, st.dept.name, Object.assign({}, st.dept.x, {dp:b.dataset.v}));
  else if (a === 'nw') punch(st.nw.k, st.nw.name, {nw:b.dataset.v});
  else if (a === 'same') punch(st.same.k, st.same.n, {same:1});
  else if (a === 'notsame') {
    const nm = st.same.name; st.same = null;
    st.msg = `請在名字後面加註記再按一次，例如「${nm}（A11）」或「${nm}2」，跟另一位分開。`;
    render(); const i = $('#tp-n'); if (i) { i.focus(); const L = i.value.length; try { i.setSelectionRange(L, L); } catch {} }
  }
  else if (a === 'cancel') { reset(); st.msg = ''; render(); const i = $('#tp-n'); if (i) { i.focus(); i.select(); } }
  else if (a === 'ok') { st.done = null; st.msg = ''; render(); }
  else if (a === 'reload') { st.err = ''; render(); load(); }
});
/** 下班表單：填了就記在 st.f（重畫、沒送出成功都還在） */
function formInput(t){
  if (t.id === 'tp-bk') { st.bk = t.value; if (st.msg) { st.msg = ''; const e = document.querySelector('.tp-err'); if (e) e.remove(); } return true; }
  const F = st.f, m = F && /^tp-(brk|lv)$/.exec(t.name || ''), x = F && /^tp-(brk|lv)X$/.exec(t.id || '');
  if (!F || !(m || x || t.id === 'tp-job' || t.id === 'tp-other' || t.name === 'tp-item' || t.id === 'tp-bkF' || t.name === 'tp-bkm')) return false;
  if (t.name === 'tp-bkm') { F.bkm = t.value; const p = $('#tp-bkm-x'); if (p) p.hidden = t.value !== 't'; if (t.value === 't') $('#tp-bkF').focus(); }
  else if (t.name === 'tp-item') F.pick = F.pick.filter(x => x !== t.value).concat(t.checked ? t.value : []);
  else if (t.id === 'tp-other') F.other = t.value;
  else if (t.id === 'tp-bkF') F.bk = t.value;
  else if (m) { F[m[1]] = t.value; const p = $(`#tp-${m[1]}-x`); if (p) p.hidden = t.value !== 'x'; if (t.value === 'x') $(`#tp-${m[1]}X`).focus(); }
  else if (x) F[x[1] + 'X'] = t.value;
  else F.job = t.value;
  if (st.msg) { st.msg = ''; const e = document.querySelector('.tp-err'); if (e) e.remove(); }
  return true;
}
document.addEventListener('input', e => {
  if (formInput(e.target) || e.target.id !== 'tp-n') return;
  st.n = e.target.value;
  if (st.msg) { st.msg = ''; const m = document.querySelector('.tp-err'); if (m) m.remove(); }
  const bs = $('#tp-btns'); if (bs) bs.innerHTML = btnsHtml();   // 名字換了，按鈕也跟著換
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'tp-n') { e.preventDefault(); ask(guessNext()); }
  else if (e.key === 'Enter' && /^tp-((brk|lv)X|bk|bkF|other)$/.test(e.target.id || '')) { e.preventDefault(); go(); }
  else if (e.key === 'Escape' && panel() && !st.busy) { reset(); render(); const i = $('#tp-n'); if (i) i.focus(); }
});
// 時鐘每 15 秒更新；切回這個分頁時重新讀（檔期是否開放、時間校正）
setInterval(() => { const c = $('#tp-clock'); if (c) c.textContent = tw(nowMs()).slice(11, 16); }, 15000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && st.info && !st.busy && !st.done && !st.mine && !panel()) load(true); });
render();
if (T) load();
})();
