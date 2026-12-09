/* 工作手冊的「水管圖」（v111，2026-12-09 使用者：「幫我把所有工作做成水管圖，我要看是否有可以連接或往下一步的」→「把水管圖放進 APP 裡」）
 * 工作手冊頁上方「工作清單｜水管圖」頁籤的水管圖：5 條水管、每一項工作（或一項工作裡的幾個步驟）是一個圓點，由左往右做。
 *   實線＝看板已經接好（按了就帶到下一步）；點線＝要靠人接（手冊有寫，自己記得做）；金色虛線＋號碼＝可以再接起來（下面列說明）；空心圓＝還沒寫步驟。
 * 圓點對到工作手冊的項目（id）：點了打開那一項。空心圓、「還沒寫步驟」、「還沒放進水管圖」照手冊現在的資料算，
 *   手冊新增的工作沒有放進下面的 ST／OFF，會列在「還沒放進水管圖」（要放進圖裡就在 ST 加一個圓點）。
 * 水管怎麼接、12 個建議（SUG）是 2026-12-09 照手冊和看板現有功能整理的：哪一個做好了，就把那段金色改成實線（PIPES 的 'p'），SUG 拿掉那一則。
 * 只放工作名稱，不放人名、證號。 */
(function(){
'use strict';
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);

const X = [0, 210, 320, 430, 540, 650, 760, 870, 980, 1090, 1200];
const Y = {A:110, B:290, C:470, D:650, E:830};
const LANES = [['A', '人：進來到離開', '招募、報到到離職'], ['B', '員工福利', '新人、壽星、節慶'], ['C', '每月：出勤到發薪', '照每月日期排'], ['D', '每年：申報・續約', '照月份排'], ['E', '每年：訓練・考核', '照月份排']];
const MN = {
  recruit:'mn-af454b092837', stamp:'mn-75e96fd26870', mail:'mn-c6f17198eb57', att:'mn-dbb4594162b7', meet:'mn-528de6d44f28', bday:'mn-03c9e8b1399a',
  pay:'mn-8629480a221b', sched:'mn-c8d8cb4cad14', insDiff:'mn-59b54af51644', esf:'mn-71c71b73e985', filing:'mn-feaac1b33368', patent:'mn-1835fc30e968',
  budget:'mn-ce82a07ca392', apYear:'mn-b53ed44772d8', review:'mn-59a97a449087', train:'mn-76d3d6c35771', welfare:'mn-1c1cc447e2a0', ins:'mn-7ad254a1557c',
  fund:'mn-73e5668ff40b', gov:'mn-63068e9ecdac', renew:'mn-0ee42aa12689', lease:'mn-0fe39cf66c59', keys:'mn-56c8b652113a', elf:'mn-aaefb920da39',
  adult:'mn-e0e560688d03', ttqs:'mn-cb24e0e6560b', leave:'mn-4e9dc886c6a7', peak:'mn-4e149a671c9e', lastAtt:'mn-mx31yfib3cva', sign:'mn-mx31yg65gpn3',
  bank:'mn-mx31ygtvjz9k', remind:'mn-mx31yhi72rl5', anom:'mn-mx31yi6cfmqe'
};
// 圓點 [水管, 第幾格, 什麼時候, 名稱, 小字, 工作手冊的項目, 樣子（s＝出口方塊）, 同一個圓點也算放進圖裡的其他項目]
const ST = [
  ['A',1,'檔期前','檔期夥伴支援','缺人才開職缺','peak'], ['A',2,'每天','招募','履歷→面試→錄取','recruit'], ['A',3,'錄取後','Offer・報到連結','新人上傳證件','recruit'],
  ['A',4,'報到後','Apollo 入職','匯入 Hire','ins'], ['A',5,'到職當天','勞健保加保','匯出加保檔','ins'], ['A',6,'在職','員工名單','班表・排班','sched'],
  ['A',7,'要離職時','離職卡片','最後工作日','ins'], ['A',8,'','簽單・歸還','鑰匙・制服・設備','ins'], ['A',9,'最後工作日','勞健保退保','匯出退保檔','ins'], ['A',10,'','標離職','Apollo・方圓','ins'],
  ['B',1,'不定期','員工福利','健檢・春酒・禮盒','welfare'], ['B',3,'新人報到','方圓員福金','正職1200・兼職600','fund'], ['B',4,'每月 5 號','生日員福','讀 Apollo 壽星','bday'],
  ['B',5,'10 號前','蛋糕建單','付款・銷帳','bday'], ['B',6,'','員福禮券','額度夠不夠','bday'],
  ['C',1,'每週二','出缺勤管理','簽核・補休時數','att'], ['C',2,'25 號','班表作業','送到 Apollo','sched'], ['C',3,'25 號','提醒核對出勤','LINE 自動提醒','remind'],
  ['C',4,'29 號','抓出缺勤異常','發給主管群組','anom'], ['C',5,'1 號','上個月出缺勤','＋表單簽核','lastAtt','',['sign']], ['C',7,'5 號','薪資作業','獎金・移工・結算','pay'],
  ['C',8,'9 號','土銀上傳','','bank'], ['C',9,'20 號','勞健保差異表','核對保費','insDiff'], ['C',10,'','財會','請款・繳款單','','s'],
  ['D',1,'1 月','各類申報','扣繳・二代健保','filing'], ['D',2,'1–3 月','政府相關申報','','gov'], ['D',3,'2・5・8・11 月','就業安定費','印繳款單','esf'],
  ['D',4,'3 月','專利續約','','patent'], ['D',5,'4 月底・10 月','系統續約','Apollo・104','renew'], ['D',6,'到期前 2 個月','租約','東橋・自強廠','lease'],
  ['D',7,'每年至少 2 次','其他保險','雇補・意外・車・火','ins'], ['D',8,'12/3','產品責任險','主動索取','ins'], ['D',10,'','LINE 到期提醒','在例行工作設定','','s'],
  ['E',1,'每年一次','TTQS 評核','大人提的前提','ttqs'], ['E',2,'11 月','教育訓練規劃','','train'], ['E',3,'12 月申請','大人提課程','11/25・12/5 截止','adult'],
  ['E',5,'11–12 月','員工考核','12/20 前','review'], ['E',6,'12 月','預算表','各單位人事費','budget'], ['E',7,'12 月','Apollo 年度設定','行事曆・給假','apYear']
];
const OFF = ['stamp', 'mail', 'meet', 'keys', 'elf', 'leave'];   // 沒畫在圖上：每天、隨時，跟其他工作沒有資料往來
// 水管 [水管, 從, 到, p＝已接好、m＝靠人接、數字＝可以接（SUG 的號碼）]
const PIPES = [
  ['A',1,2,'m'], ['A',2,3,'p'], ['A',3,4,'p'], ['A',4,5,'p'], ['A',5,6,4], ['A',6,7,'m'], ['A',7,8,'p'], ['A',8,9,'p'], ['A',9,10,'p'],
  ['B',4,5,'m'], ['B',5,6,'m'],
  ['C',2,3,'m'], ['C',3,4,'m'], ['C',4,5,'p'], ['C',5,7,1], ['C',7,8,2], ['C',8,9,'m'], ['C',9,10,'m'],
  ['E',1,2,9], ['E',2,3,9]
];
// 跨水管的金色管線 [號碼, 路線, 號碼的位置]（從圓點右邊 55 的地方往下走，剛好在兩個圓點的字中間）
const LINKS = [
  [3, 'M485 110 V240 Q485 250 475 250 H440 Q430 250 430 260 V276', 485, 192],
  [5, 'M925 110 V420 Q925 430 915 430 H880 Q870 430 870 440 V456', 925, 200],
  [6, 'M1145 110 V420 Q1145 430 1135 430 H1100 Q1090 430 1090 440 V456', 1145, 200],
  [8, 'M925 470 V590 Q925 600 915 600 H440 Q430 600 430 610 V636', 700, 600],
  [10, 'M1145 470 V610 Q1145 620 1135 620 H438 A8 8 0 0 0 422 620 H220 Q210 620 210 630 V636', 1010, 620]
];
const PIPE_BADGE = {1:[760,470], 2:[952,470], 4:[705,110], 7:[1090,650], 9:[265,830]};
const ST_BADGE = [[11,'A',6], [11,'E',6], [12,'C',2], [12,'E',7]];
// 可以接的地方（照建議先做的順序）
const SUG = [
  [1, '出缺勤核對做了兩次', '1 號「上個月出缺勤」→ 5 號薪資作業', '1 號已經抓過異常、對過打卡，薪資作業第 4 部分又寫了一樣的兩步。改成 1 號做完，薪資那兩步自動打勾，像「表單簽核」看週二做了沒那樣。', '小改'],
  [2, '9 號「薪資土銀上傳」是空的', '薪資作業第 5 部分「網銀上傳」→ 9 號土銀上傳', '這兩個是同一件事。把薪資第 5 部分的步驟搬過去，薪資簽呈確認後就帶到 9 號這一項。', '小改'],
  [3, '新人資料直接給方圓員福', '報到連結 → 方圓員福金', '報到連結已經收了姓名、手機、私人信箱，就是方圓要的三樣。新人卡片多一步「方圓建檔」：按一下複製三樣，員福金照身分寫好（正職 1200、兼職 600）。離職那邊已經有「方圓移除」可以打勾。', '小改'],
  [4, '新人不用等 25 號才進班表', 'Apollo 入職 → 員工名單', '員工名單現在是 25 號才從 Apollo 讀一次。按「已上傳 APOLLO」之後提醒「從 Apollo 讀員工名單」，新人馬上可以排班。', '小改'],
  [5, '薪資的「離職拋轉」直接看到誰離職', '離職卡片 → 5 號薪資作業', '離職卡片已經有最後工作日。薪資「先做離職拋轉」那一步直接列出上個月離職的人。', '小改'],
  [6, '差異表先列出本月加保、退保的人', '加保檔、退保檔 → 20 號勞健保差異表', '看板匯出加保檔、退保檔時都有紀錄。差異表那一項列出這個月加保、退保的人，對勞保局、健保局的繳款單會比較快。', '中'],
  [7, '有到期日的年度工作接上 LINE', '年度工作的到期日 → LINE 到期提醒', '就業安定費、續約、租約、產品責任險、大人提、員工考核都已經填了到期日，但 LINE「到期提醒」預設是關的。打開就會自動在 LINE 提醒，會用到每月免費 200 則的額度。', '要決定'],
  [8, '移工名單對就業安定費', '移工加班時數（勾的移工名單）→ 就業安定費', '印繳款單那一項顯示目前幾位移工，人數跟繳款單不一樣時一眼就看得出來。', '小改'],
  [9, 'TTQS → 教育訓練規劃 → 大人提是一條', 'TTQS 評核 → 11 月規劃 → 12 月申請大人提', 'TTQS 評核過了才能申請大人提，課程 11/25 前上完、12/5 前核銷。寫成一條水管，前一項做完帶到下一項；這三項大多還沒寫步驟，要先補。', '中'],
  [10, '每月補充保費累積到 1 月申報', '勞健保差異表 → 1 月各類申報', '補充保費每個月記在差異表。1 月申報補充保費時，把 12 個月的數字加總好。', '中'],
  [11, '預算表的各單位人數', '員工名單 → 12 月預算表', '看板員工名單有部門和身分。預算表那一項列出各部門在職人數，正職、兼職分開。', '小改'],
  [12, '年度假日同一份', '12 月 Apollo 年度設定 → 看板班表的國定假日', '12 月在 Apollo 設年度行事曆時，同一份假日也填進看板「班表設定」，排班才不會漏假日。', '小改']
];

const noSteps = i => !(i.parts || []).some(p => String((p && p.steps) || '').trim());
const badge = (n, x, y) => `<g class="wm-bd" data-wm-badge="${n}" tabindex="0" role="button" aria-label="第 ${n} 個可以接的地方：看說明"><circle cx="${x}" cy="${y}" r="11"/><text x="${x}" y="${y + 4.5}">${n}</text></g>`;

function svgHTML(byId){
  const out = ['<defs><marker id="wm-ah" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto"><path class="wm-ah" d="M0 0 L10 5 L0 10z"/></marker></defs>'];
  for (const [id] of LANES) {
    const cs = ST.filter(s => s[0] === id).map(s => s[1]);
    out.push(`<line class="wm-tr" x1="${X[Math.min(...cs)]}" y1="${Y[id]}" x2="${X[Math.max(...cs)]}" y2="${Y[id]}"/>`);
  }
  for (const [id, t, d] of LANES) out.push(`<text class="wm-lt" x="16" y="${Y[id] + 2}">${t}</text><text class="wm-ld" x="16" y="${Y[id] + 22}">${d}</text>`);
  for (const [id, a, b, k] of PIPES) if (typeof k === 'string') out.push(`<line class="wm-${k}" x1="${X[a]}" y1="${Y[id]}" x2="${X[b]}" y2="${Y[id]}"/>`);
  out.push('<path class="wm-p" d="M210 461 V430 Q210 420 220 420 H640 Q650 420 650 430 V461"/><text class="wm-u" x="430" y="411">週二發給執行長了，1 號表單簽核直接打勾</text>');
  const gold = {};
  const add = (n, s) => { (gold[n] = gold[n] || []).push(s); };
  for (const [id, a, b, k] of PIPES) if (typeof k === 'number') add(k, `<line class="wm-gp" x1="${X[a]}" y1="${Y[id]}" x2="${X[b]}" y2="${Y[id]}"/>`);
  add(7, '<line class="wm-gl" x1="210" y1="650" x2="1190" y2="650"/>');
  for (const [n, d] of LINKS) add(n, `<path class="wm-gl" d="${d}" marker-end="url(#wm-ah)"/>`);
  for (const n of Object.keys(gold).sort((a, b) => a - b)) out.push(`<g class="wm-g" data-n="${n}">${gold[n].join('')}</g>`);
  for (const [id, c, w, n, u, key, k] of ST) {
    const x = X[c], y = Y[id], it = key ? byId.get(MN[key]) : null, gone = !!key && !it, hollow = gone || (it && noSteps(it));
    const sub = gone ? '手冊裡沒有這一項' : u || (hollow ? '還沒寫步驟' : '');
    const dot = k === 's' ? `<rect class="wm-sq" x="${x - 10}" y="${y - 10}" width="20" height="20" rx="4"/>` : `<circle class="wm-st${hollow ? ' h' : ''}" cx="${x}" cy="${y}" r="8"/>`;
    const words = `${w ? `<text class="wm-w" x="${x}" y="${y + 27}">${w}</text>` : ''}<text class="wm-n" x="${x}" y="${y + 45}">${n}</text>${sub ? `<text class="wm-u" x="${x}" y="${y + 61}">${sub}</text>` : ''}`;
    const go = it ? ` class="wm-go" data-wm-go="${esc(it.id)}" tabindex="0" role="button" aria-label="${esc(n)}：打開工作手冊「${esc(it.title)}」"`
      : !key && n.startsWith('LINE') ? ` class="wm-go" data-wm-spot="nf" tabindex="0" role="button" aria-label="LINE 到期提醒：到例行工作的 LINE 定時通知"` : '';
    out.push(`<g${go}><rect class="wm-hit" x="${x - 52}" y="${y - 14}" width="104" height="${sub ? 80 : 66}"/>${dot}${words}</g>`);
  }
  for (const [n, d, bx, by] of LINKS) out.push(`<g class="wm-g" data-n="${n}">${badge(n, bx, by)}</g>`);
  for (const n of Object.keys(PIPE_BADGE)) out.push(`<g class="wm-g" data-n="${n}">${badge(n, PIPE_BADGE[n][0], PIPE_BADGE[n][1])}</g>`);
  for (const [n, id, c] of ST_BADGE) out.push(`<g class="wm-g" data-n="${n}">${badge(n, X[c] + 17, Y[id] - 17)}</g>`);
  return out.join('');
}

/** 整個水管圖頁籤的 HTML。items＝工作手冊（cleanManual 過的）。 */
function html(items){
  items = Array.isArray(items) ? items : [];
  const byId = new Map(items.map(i => [i.id, i]));
  const placed = new Set(ST.flatMap(s => [s[5], ...(s[7] || [])]).concat(OFF).filter(Boolean).map(k => MN[k]));
  const chip = i => `<li><button type="button" class="wm-chip" data-wm-go="${esc(i.id)}">${esc(i.title)}</button></li>`;
  const empty = items.filter(noSteps), off = OFF.map(k => byId.get(MN[k])).filter(Boolean), notIn = items.filter(i => !placed.has(i.id));
  const legend = [['<line class="wm-p" x1="5" y1="10" x2="49" y2="10"/>', '看板已經接好：按了就帶到下一步'], ['<line class="wm-m" x1="5" y1="10" x2="49" y2="10"/>', '要靠人接：手冊有寫，要自己記得做'],
    ['<line class="wm-gp" x1="2" y1="10" x2="52" y2="10"/>', '可以接起來（下面的說明）'], ['<circle class="wm-st h" cx="27" cy="10" r="7"/>', '還沒寫步驟']];
  return `<section class="wm" aria-labelledby="wm-h">
    <h2 id="wm-h">全部工作的水管圖</h2>
    <p class="muted wm-intro">工作手冊 ${items.length} 項畫成 5 條水管，由左往右做；圓點是一項工作或一項工作裡的步驟，下面寫什麼時候做。點圓點打開那一項工作。金色是還可以接起來的地方，號碼對應下面的說明：滑過說明，圖上只留那一條。</p>
    <div class="wm-card"><div class="wm-scroll"><svg class="wm-svg" viewBox="0 60 1260 860" role="group" aria-label="5 條工作水管：人進來到離開、員工福利、每月出勤到發薪、每年申報續約、每年訓練考核">${svgHTML(byId)}</svg></div>
      <p class="muted wm-hint">畫面窄的時候可以左右滑動看整張圖。</p>
      <ul class="wm-legend">${legend.map(([s, t]) => `<li><svg viewBox="0 0 54 20" aria-hidden="true">${s}</svg>${t}</li>`).join('')}</ul></div>
    <h3 class="wm-h3">可以接的 ${SUG.length} 個地方</h3>
    <p class="muted">照建議先做的順序排。「小改」是看板或手冊改一點就好；「中」要多做一個畫面或先補步驟。</p>
    <ol class="wm-sug">${SUG.map(([n, t, fl, p, tag]) => `<li id="wm-s${n}" data-wm-pick="${n}" tabindex="0"><span class="wm-num">${n}</span><div><h4>${t}</h4><p class="wm-fl">${fl}</p><p>${p}</p><span class="wm-tag${tag === '要決定' ? ' you' : ''}">${tag}</span></div></li>`).join('')}</ol>
    <div class="wm-three">
      <div><h3 class="wm-h3">最後都流到同一個地方</h3><p><b>請款單給財會：</b>生日蛋糕、移工餐費、薪資、就業安定費、雇補險、其他保險、系統續約，至少 7 項最後都是寫請款單。</p><p><b>用印：</b>文件用印每天做，雇補險、其他保險也要用印。</p></div>
      <div><h3 class="wm-h3">還沒寫步驟的 ${empty.length} 項</h3><p class="muted">手冊裡只有標題或說明、沒有步驟，接不上水管。點了打開那一項。</p>${empty.length ? `<ul class="wm-chips">${empty.map(chip).join('')}</ul>` : '<p class="muted">每一項都寫了步驟。</p>'}</div>
      <div><h3 class="wm-h3">沒畫在圖上的 ${off.length} 項</h3><p class="muted">每天、每週或隨時做的事，跟其他工作沒有資料往來。</p><ul class="wm-chips solid">${off.map(chip).join('')}</ul>
        ${notIn.length ? `<h3 class="wm-h3">還沒放進水管圖的 ${notIn.length} 項</h3><p class="muted">工作手冊後來新增的，要放進圖裡請跟開發的人說。</p><ul class="wm-chips">${notIn.map(chip).join('')}</ul>` : ''}</div>
    </div></section>`;
}

/** 綁一次就好（root 是工作手冊頁裡放水管圖的地方，畫面重畫時不會換掉）。go(id)＝打開工作手冊那一項；spot(k)＝到看板那個位置 */
function bind(root, {go, spot}){
  const pick = n => {
    const svg = root.querySelector('.wm-svg');
    if (!svg) return;
    svg.classList.toggle('pick', !!n);
    svg.querySelectorAll('.wm-g').forEach(g => g.classList.toggle('on', g.dataset.n === n));
    root.querySelectorAll('.wm-sug li').forEach(li => li.classList.toggle('on', li.dataset.wmPick === n));
  };
  const act = t => {
    const g = t.closest('[data-wm-go]');
    if (g) { go(g.dataset.wmGo); return true; }
    const s = t.closest('[data-wm-spot]');
    if (s) { spot(s.dataset.wmSpot); return true; }
    const b = t.closest('[data-wm-badge]');
    if (b) {
      const li = root.querySelector('#wm-s' + b.dataset.wmBadge);
      if (li) { li.scrollIntoView({block:'center', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'}); li.focus({preventScroll:true}); }
      return true;
    }
    return false;
  };
  root.addEventListener('click', e => { act(e.target); });
  root.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('svg') && act(e.target)) e.preventDefault();
  });
  root.addEventListener('mouseover', e => { const li = e.target.closest('[data-wm-pick]'); pick(li ? li.dataset.wmPick : ''); });
  root.addEventListener('mouseleave', () => pick(''));
  root.addEventListener('focusin', e => { const li = e.target.closest('[data-wm-pick]'); pick(li ? li.dataset.wmPick : ''); });
}

window.HRWorkMap = {html, bind, _cfg:{ST, OFF, MN, SUG}};
})();
