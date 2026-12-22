/*
 * 起士公爵｜檔期臨時工簽到（temp.html#t=簽到連結代碼，不用登入；v124，雲端後端第 51 版）
 * 現場貼 QR Code，臨時工用自己的手機掃：選自己的名字 → 輸入手機末 4 碼 → 按「上班」或「下班」。
 *   讀名單 POST action=tmpInfo（只回傳檔期名稱、地點、姓名和今天的簽到狀態；沒有手機、時薪、金額）
 *   簽到 POST action=tmpPunch { t, w: 臨時工 id, p: 末 4 碼, k: 'in' | 'out' }；時間用後端收到的時間，這裡不能改。
 * 上次選的名字記在這支手機（localStorage tmp_me_<代碼>），末 4 碼不記（大家借同一支手機時才不會幫別人簽）。
 */
(function () {
'use strict';
const URL_ = ((window.HR_CLOUD || {}).url || '').trim();
const T = (() => { const t = (new URLSearchParams(location.hash.slice(1)).get('t') || '').toLowerCase(); return /^[a-f0-9]{32}$/.test(t) ? t : ''; })();
const ME_KEY = 'tmp_me_' + T.slice(0, 12);
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const lsSet = (k, v) => { try { if (v) localStorage.setItem(k, v); else localStorage.removeItem(k); } catch {} };
const WD = '日一二三四五六';
const OLD = ['unknown_action', 'unauthorized'];   // 雲端後端還沒更新到第 51 版（不認得 tmpInfo／tmpPunch，當成要登入的動作）
const st = {info:null, err:'', me:lsGet(ME_KEY), q:'', busy:'', msg:'', done:null, skew:0, loading:false};

async function api(action, body){
  const r = await fetch(URL_, {method:'POST', redirect:'follow', cache:'no-store', headers:{'Content-Type':'text/plain;charset=utf-8'},
    body: JSON.stringify(Object.assign({action, t:T}, body || {}))});
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(j.message || '系統忙碌中，請稍後再試'), {code:j.error});
  return j;
}
let toastT = 0;
function toast(msg){ const t = $('#tp-toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200); }
/** 系統時間（用後端給的時間校正這支手機的時鐘，只是顯示用；真正記錄的時間在後端） */
const nowMs = () => Date.now() + st.skew;
const tw = ms => new Date(ms + 8 * 3600000).toISOString();
const md = d => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const wd = d => WD[new Date(d + 'T00:00:00Z').getUTCDay()];

async function load(quiet){
  if (st.loading) return;
  st.loading = true;
  try {
    const j = await api('tmpInfo');
    st.info = j; st.err = '';
    if (j.now) st.skew = j.now - Date.now();
    if (st.me && !j.people.some(p => p.id === st.me)) { st.me = ''; lsSet(ME_KEY, ''); }
  } catch (e) {
    if (!st.info || !quiet) { st.info = e.code === 'expired' ? null : st.info; st.err = OLD.includes(e.code) ? '簽到系統還在更新，請稍後再試；先請現場負責人用紙本記下你的上下班時間。' : (e.message || '讀不到簽到名單，請檢查網路後重新整理'); }
  }
  st.loading = false;
  render();
}

function stLabel(p){
  if (p.st === 'in') return `已上班 ${esc(p.in)}${p.y ? '（昨天）' : ''}`;
  if (p.st === 'out') return `已下班 ${esc(p.out)}`;
  return '還沒簽到';
}
/** 重畫時保留正在打的末 4 碼、游標位置（名單每 2 分鐘自動更新） */
function render(){
  const pi = $('#tp-p'), pv = pi ? pi.value : '', fid = document.activeElement && document.activeElement.id;
  draw();
  const ni = $('#tp-p');
  if (ni && pv && !ni.disabled) ni.value = pv;
  if (fid && fid !== 'tp-done') { const f = document.getElementById(fid); if (f && !f.disabled && f !== document.activeElement) f.focus(); }
}
function draw(){
  const box = $('#tp');
  if (!T) { box.innerHTML = `<section class="ap-sec tp-msg"><h1>請掃現場的 QR Code</h1><p>這個網址少了簽到代碼。請用手機相機掃現場貼的 QR Code 打開，或請現場負責人把簽到連結傳給你。</p></section>`; return; }
  if (!st.info) {
    box.innerHTML = st.err ? `<section class="ap-sec tp-msg"><h1>現在不能簽到</h1><p>${esc(st.err)}</p><button class="ob-b2" type="button" data-tp="reload">重新整理</button></section>`
      : '<p class="ap-loading">讀取簽到名單…</p>';
    return;
  }
  const I = st.info, ev = I.ev, today = I.today;
  const range = ev.start && ev.end ? `${md(ev.start)}–${md(ev.end)}` : ev.start ? `${md(ev.start)} 起` : '';
  const people = I.people;
  const me = people.find(p => p.id === st.me);
  if (st.done) { renderDone(box, ev); return; }
  const many = people.length > 12;
  const q = st.q.trim();
  const shown = q ? people.filter(p => p.name.includes(q)) : people;
  const next = me && me.st === 'in' ? 'out' : 'in';
  box.innerHTML = `
    <section class="tp-ev">
      <h1>${esc(ev.name)}</h1>
      <p>${ev.place ? esc(ev.place) + '・' : ''}${esc(range)}</p>
      <p class="tp-now">今天 ${md(today)}（${wd(today)}）<b id="tp-clock">${tw(nowMs()).slice(11, 16)}</b></p>
      ${I.open ? '' : `<p class="tp-closed">${ev.start && today < ev.start ? `這個檔期 ${md(ev.start)} 才開始，今天還不能簽到上班。` : '這個檔期已經結束，不能再簽到上班；昨天晚班還沒簽退的人還是可以按「下班」。'}</p>`}
    </section>
    <section class="ap-sec">
      <h2><span class="n">1</span>選你的名字</h2>
      ${many ? `<div class="ap-f tp-q"><label for="tp-q">找名字</label><input type="text" id="tp-q" value="${esc(st.q)}" autocomplete="off" placeholder="打名字裡的一個字"></div>` : ''}
      ${people.length ? `<div class="tp-names" role="radiogroup" aria-label="你的名字">${shown.map(p => `
        <label class="tp-name${p.id === st.me ? ' on' : ''}"><input type="radio" name="tp-me" value="${esc(p.id)}"${p.id === st.me ? ' checked' : ''}>
          <b>${esc(p.name)}</b><span class="tp-st tp-st-${esc(p.st)}">${stLabel(p)}</span></label>`).join('') || '<p class="ap-none">找不到這個名字。</p>'}</div>`
        : '<p class="ap-none">人事還沒把名單放上來，請找現場負責人。</p>'}
      <p class="ap-hint">名單裡沒有你的名字，請找現場負責人或人資。</p>
    </section>
    <section class="ap-sec">
      <h2><span class="n">2</span>輸入手機號碼末 4 碼</h2>
      <div class="ap-f tp-pf"><label for="tp-p">手機末 4 碼${me ? `（${esc(me.name)}）` : ''}</label>
        <input type="tel" id="tp-p" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" placeholder="例如 5678"${me ? '' : ' disabled'}></div>
      <p class="ap-hint">${me ? '人事登記的手機號碼最後 4 個數字。' : '先在上面選你的名字。'}</p>
    </section>
    <div class="tp-acts">
      <button class="tp-btn tp-in${next === 'in' ? ' next' : ''}" type="button" data-tp="in"${me && !st.busy ? '' : ' disabled'}>上班</button>
      <button class="tp-btn tp-out${next === 'out' ? ' next' : ''}" type="button" data-tp="out"${me && !st.busy ? '' : ' disabled'}>下班</button>
      ${st.msg ? `<p class="tp-err" role="alert">${esc(st.msg)}</p>` : ''}
      ${st.busy ? '<p class="tp-busy" role="status">送出中，請稍等…</p>' : me ? `<p class="tp-sum">${esc(me.name)}：${stLabel(me)}</p>` : ''}
    </div>`;
}
function renderDone(box, ev){
  const d = st.done;
  box.innerHTML = `<section class="ap-done tp-done${d.k === 'out' ? ' out' : ''}" tabindex="-1" id="tp-done">
    <p class="tp-ok" aria-hidden="true">✓</p>
    <h1>${esc(d.name)}　${d.k === 'in' ? '上班' : '下班'}${d.dup ? '' : '簽到完成'}</h1>
    <p class="when">${esc(d.at)}</p>
    ${d.dup ? `<p>${esc(d.message)}</p>` : d.k === 'out' ? `<p>今天上班 ${esc(d.in)}${d.y ? '（昨天）' : ''}、下班 ${esc(d.at)}，辛苦了！</p>` : '<p>下班時記得再掃一次 QR Code，按「下班」。</p>'}
    <p class="tp-ev-s">${esc(ev.name)}</p>
    <button class="ap-btn" type="button" data-tp="back">完成</button>
  </section>`;
  const el = $('#tp-done'); if (el) el.focus();
}

async function punch(k){
  const me = st.info && st.info.people.find(p => p.id === st.me);
  const inp = $('#tp-p'), p = inp ? inp.value.trim() : '';
  if (!me) { st.msg = '請先選你的名字'; render(); return; }
  if (!/^\d{4}$/.test(p)) { st.msg = '請輸入手機號碼最後 4 個數字'; render(); const i = $('#tp-p'); if (i) i.focus(); return; }
  if (k === 'in' && me.st === 'in') { if (!confirm(`你 ${me.in} 已經簽到上班了，確定要再按一次「上班」嗎？（下班請按「下班」）`)) return; }
  if (k === 'out' && me.st === 'none') { if (!confirm('你今天還沒有簽到上班，確定要按「下班」嗎？')) return; }
  st.busy = k; st.msg = ''; render();
  try {
    const j = await api('tmpPunch', {w:me.id, p, k});
    st.done = {k:j.k || k, name:j.name || me.name, at:j.at, in:j.in, y:j.y, dup:!!j.dup, message:j.message || ''};
    st.busy = '';
    render();
    load(true);
    return;
  } catch (e) {
    st.msg = OLD.includes(e.code) ? '簽到系統還在更新，請先請現場負責人用紙本記下你的時間。' : e.message && !/fetch|network|json/i.test(e.message) ? e.message : '沒有送出（網路不穩）。請確認網路後再按一次；一直不行請找現場負責人。';
  }
  st.busy = '';
  render();
  if (/末 4 碼/.test(st.msg)) { const i = $('#tp-p'); if (i) { i.value = ''; i.focus(); } }
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-tp]'); if (!b || b.disabled) return;
  const a = b.dataset.tp;
  if (a === 'in' || a === 'out') punch(a);
  else if (a === 'back') { st.done = null; st.msg = ''; render(); }
  else if (a === 'reload') { st.err = ''; render(); load(); }
});
document.addEventListener('change', e => {
  if (e.target.name === 'tp-me') { const i0 = $('#tp-p'); if (i0) i0.value = ''; st.me = e.target.value; lsSet(ME_KEY, st.me); st.msg = ''; render(); const i = $('#tp-p'); if (i) i.focus(); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'tp-q') { st.q = e.target.value; const pos = e.target.selectionStart; render(); const i = $('#tp-q'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch {} } }
  if (e.target.id === 'tp-p') { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 4); if (st.msg) { st.msg = ''; const m = document.querySelector('.tp-err'); if (m) m.remove(); } }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.id === 'tp-p') { const me = st.info && st.info.people.find(p => p.id === st.me); punch(me && me.st === 'in' ? 'out' : 'in'); }
});
// 時鐘每 15 秒更新；名單每 2 分鐘、切回這個分頁時重新讀（別人簽到的狀態）
setInterval(() => { const c = $('#tp-clock'); if (c) c.textContent = tw(nowMs()).slice(11, 16); }, 15000);
setInterval(() => { if (!document.hidden && !st.busy && !st.done) load(true); }, 120000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && st.info && !st.busy && !st.done) load(true); });
render();
if (T) load();
})();
