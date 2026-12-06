/*
 * 起士公爵｜每週加班補休時數（ot.html#t=代碼，主管唯讀，不用登入）
 * 人資在看板「Apollo 相關工作 → 加班補休時數 → 主管唯讀連結」產生；代碼放在 # 後面，不會出現在伺服器紀錄。
 * 讀資料 POST action=otInfo { t, id? } → { weeks:[{ id, label }], rec:{ id, label, month, prev, rows, tot } | null }（雲端後端不給員工編號、備註）。
 * 表格欄位、圖片和看板共用 ot-hours.js（HROt.table／drawPng）。
 */
(function () {
'use strict';
const URL_ = ((window.HR_CLOUD || {}).url || '').trim();
const T = (new URLSearchParams(location.hash.slice(1)).get('t') || '').toLowerCase();
const $ = s => document.querySelector(s);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const st = {info:null, err:'', busy:false, msg:''};

async function api(action, body){
  const r = await fetch(URL_, {method:'POST', redirect:'follow', cache:'no-store', headers:{'Content-Type':'text/plain;charset=utf-8'},
    body: JSON.stringify(Object.assign({action, t:T}, body || {}))});
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(j.message || '系統忙碌中，請稍後再試'), {code:j.error});
  return j;
}
async function load(id){
  if (st.busy) return;
  st.busy = true; st.msg = ''; render();
  try {
    const j = await api('otInfo', id ? {id} : {});
    st.info = j.info; st.err = '';
  } catch (e) {
    if (!st.info || e.code === 'expired' || e.code === 'unauthorized') {   // unauthorized：雲端後端還是舊版（沒有 otInfo）
      st.info = null;
      st.err = e.code === 'expired' ? e.message : e.code === 'unauthorized' ? '這個功能還沒開通（人資還沒更新雲端後端），請洽人資。' : '讀不到資料：' + (e.message || '請檢查網路後重新整理');
    }
    else st.msg = '讀不到這一週：' + (e.message || '請檢查網路後再試');
  }
  st.busy = false; render();
}

function tableHTML(rec){
  const t = window.HROt.table(rec), n = t.length, f = window.HROt.fmt, tot = t[n - 1];
  let body = '';
  for (let i = 1; i < n - 1; i++) {
    const r = t[i], first = i === 1 || t[i - 1][0] !== r[0];
    let span = 1;
    if (first) while (i + span < n - 1 && t[i + span][0] === r[0]) span++;
    body += `<tr>${first ? `<th scope="rowgroup" rowspan="${span}" class="ot-dept">${esc(r[0])}</th>` : ''}<td>${esc(r[1])}</td>${[2, 3, 4, 5].map(c => `<td class="num${c === 4 ? ' ot-pay' : ''}${c === 5 ? ' ot-sum' : ''}">${f(r[c])}</td>`).join('')}</tr>`;
  }
  return `<div class="ot-wrap"><table class="ot-table"><caption class="vh">${esc(rec.label)} 加班補休時數</caption>
    <thead><tr>${t[0].map((h, c) => `<th scope="col"${c === 4 ? ' class="ot-pay"' : ''}>${esc(h).replace(/\n/g, '<br>')}</th>`).join('')}</tr></thead>
    <tbody>${body}</tbody>
    <tfoot><tr><th scope="row" colspan="2">總計</th>${[2, 3, 4, 5].map(c => `<td class="num${c === 4 ? ' ot-pay' : ''}">${f(tot[c])}</td>`).join('')}</tr></tfoot></table></div>`;
}

function render(){
  const main = $('#otp');
  if (st.err) { main.innerHTML = `<div class="ap-done"><h1>打不開這個連結</h1><p>${esc(st.err)}</p></div>`; return; }
  const info = st.info;
  if (!info) { main.innerHTML = '<p class="ap-loading">讀取中…</p>'; return; }
  const rec = info.rec;
  if (!rec) { main.innerHTML = '<div class="ap-done"><h1>還沒有週報</h1><p>人資每週從 Apollo 更新一次，請過幾天再打開這個連結。</p></div>'; return; }
  const ws = info.weeks || [], i = ws.findIndex(w => w.id === rec.id), dis = st.busy ? ' disabled' : '';
  main.innerHTML = `
    <div class="otv-bar">
      <div class="otv-f"><label for="otv-sel">週報（共 ${ws.length} 週）</label>
        <select id="otv-sel"${dis}>${ws.map((w, k) => `<option value="${esc(w.id)}"${w.id === rec.id ? ' selected' : ''}>${k === 0 ? '【最新】' : ''}${esc(w.label)}</option>`).join('')}</select></div>
      <button class="otv-b" type="button" data-go="older"${i < 0 || i >= ws.length - 1 ? ' disabled' : dis}>◀ 上一週</button>
      <button class="otv-b" type="button" data-go="newer"${i <= 0 ? ' disabled' : dis}>下一週 ▶</button>
      <span class="otv-sp"></span>
      <button class="otv-b" type="button" data-go="png"${dis}>下載圖片</button>
    </div>
    ${st.busy ? '<p class="otv-msg" role="status">讀取中…</p>' : ''}${st.msg ? `<p class="otv-msg bad" role="alert">${esc(st.msg)}</p>` : ''}
    ${tableHTML(rec)}
    <p class="ot-stamp">以上資料統計至 ${esc(rec.label)}</p>
    <p class="otv-note">底色那一欄是上個月剩下的加班時數，這個月薪資結算。時數單位都是小時。</p>`;
}

function savePng(){
  const rec = st.info && st.info.rec;
  if (!rec || !window.HROt) return;
  const go = () => {
    const cv = window.HROt.drawPng(rec, document), name = `每週加班補休時數統計_${rec.id.replace(/-/g, '')}.png`;
    cv.toBlob(b => {
      if (!b) return;
      const a = document.createElement('a'), url = URL.createObjectURL(b);
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }, 'image/png');
  };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(go, go); else go();
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-go]');
  if (!b || b.disabled || !st.info) return;
  const ws = st.info.weeks || [], i = ws.findIndex(w => st.info.rec && w.id === st.info.rec.id);
  if (b.dataset.go === 'older' && i >= 0 && i < ws.length - 1) load(ws[i + 1].id);
  else if (b.dataset.go === 'newer' && i > 0) load(ws[i - 1].id);
  else if (b.dataset.go === 'png') savePng();
});
document.addEventListener('change', e => { if (e.target.id === 'otv-sel') load(e.target.value); });

if (!URL_) { st.err = '網站設定少了雲端網址，請洽人資。'; render(); }
else if (!/^[0-9a-f]{32}$/.test(T)) { st.err = '這個連結不完整，請向人資重新索取，整段複製貼上。'; render(); }
else load();
})();
