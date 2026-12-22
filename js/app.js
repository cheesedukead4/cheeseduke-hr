/*
 * 人事工作看板｜全部畫面
 * ---------------------------------------------------------------
 * 頁面（網址 #overview #cal #recruit #pipeline #routine #apollo #manual #sched #users）：總覽、行事曆、招募、新進人員・勞健保、例行工作、Apollo 相關工作、工作手冊、班表、管理（只有管理員）。
 *   「Apollo 相關工作」（2026-12-06）：要讀 Apollo 的三個工具（Apollo 出勤・簽核、加班補休時數、出缺勤異常）放在同一頁，不跟總覽、例行工作混在一起。
 *   「行事曆」把面試、報到、工作手冊的到期／週期事項、每週例行會議、LINE 定時通知、班表設定的國定假日排在月曆上（只是彙整，不另外存資料）。
 *     v112（2026-12-10）：週／月／年三種檢視（像 Google 日曆）；國定假日加上政府辦公日曆表（js/tw-holidays.js）；工作手冊、例行工作的日子遇到六日或國定假日提前到前一個上班日（workBefore）。
 *   v113（2026-12-14，使用者：頁面更簡單好上手）：管理頁改左邊頁籤（跟 Apollo 相關工作同一套）、例行工作分「打勾清單｜LINE 通知」兩個頁籤；帶過去的連結先換頁籤（apwReveal）。
 *   v115（2026-12-15，使用者：「履歷篩選可以把條件列讓人事自己調整」）：履歷篩選條件（RS、rsBodyHTML）；條件存資料類別 rsrules，雲端後端第 48 版收履歷時照這個評分。
 *   v116（2026-12-16，使用者：「我要做在招募頁」）：履歷篩選條件從管理頁搬到招募頁工具列「篩選條件」（跳出視窗 #rsm，有人事資料編輯權限就能用）。
 *   v119（2026-12-18，使用者：「若有新進人員入職勞保一定要加」「4點前若流程沒完成每30分跳提醒」）：到職日到了、新人流程還沒按「已完成加保」，
 *     看板開著時跳出提醒視窗 #insn，每 30 分鐘一次直到完成（insDue、nagTick）；到職當天下午 4 點是期限。
 *   v120（2026-12-21，使用者：「進入班表可以連結都一樣 但讓他們選門市後輸入密碼進入」）：各門市共用 sched.html，選門市＋輸入密碼（sched-board.js 的 pwRowHTML、
 *     sched-page.js 的 loginHTML）；密碼由人資在「各部門班表」設定（depts.pw），雲端後端第 50 版 schDepts／schAuth_，錯 5 次鎖 15 分鐘。
 *   頁面之間的連動（2026-12-03 整理）：例行工作這一期打勾（rtCheckMap／rtInPeriod）→ 總覽、工作手冊的到期提醒不再出現，行事曆標「已完成」；
 *   總覽、行事曆、工作手冊點例行工作的項目 → 例行工作頁跳到那一項（S.rtFocus：rt:項目 id、nf LINE 定時通知；an 出缺勤異常、ot 加班補休時數、ap 出勤・簽核 是 Apollo 相關工作頁）；
 *   工作手冊「設 LINE 提醒」→ 例行工作頁的 LINE 定時通知帶入那一項（notify.mn 記得是哪一項，工作手冊顯示「LINE 提醒」）。
 *   「班表」頁在 sched-board.js（window.HRSched），格子與工時檢查在 sched-core.js（部門填寫頁 sched.html 共用）。
 * 流程（白板）：Gmail 撈履歷 → AI 篩選 → 邀約（選時 → 人事表）→ 面試（錄／不錄）→ 確認入職（要／不要）→ Offer → 報到 → 證件 → APOLLO → 勞健保。
 *   「招募」頁前三欄（履歷篩選、邀約中、已約面試）是 hr@ 的「履歷篩選」試算表的進度：雲端後端每 10 分鐘讀一次存成 recruit，這裡只能看；
 *   應徵者的人事資料表進來（自動匯入或線上應徵）後才變成看板上的人（hires），從「面試」開始由 App 推進。
 * 資料（HRStore，見 cloud-store.js），每一筆都有 id：
 *   hires     { id, name, position, dept, phone, note, interviewDate, startDate (YYYY-MM-DD),
 *               stage: interview|confirm|offer|docs|apollo_up|apollo_down|insurance|done|rejected|declined, result: pending|hired|rejected,
 *               steps: { 步驟: { at, by } }（完成該步驟的時間與人；退回時刪掉）,
 *               docs: { id_front|id_back|bank|other_*: { id: 雲端檔案 id, mime, at, by } }（檔案在雲端後端「證件照片」資料夾）,
 *               interviewer, rating: A|B|C|D, comment, ivAt, ivBy（面試紀錄）,
 *               form: {...}, formAt, source: 'form'（從「起士公爵人事資料表」回覆匯入；id 是 form-雜湊，重複匯入會略過）,
 *               createdAt, createdBy, updatedAt, updatedBy }
 *   routines  { id, freq: daily|weekly|monthly|yearly, title, due（備註）, order, months（每年：哪幾個月，1–12）, day（最後完成日：每月／每年那個月的幾號）, createdAt, createdBy }
 *             另外 freq: 'sheetcfg' 的紀錄 { id: 'mncfg-工作清冊 id', ref: 工作清冊 id, day } 是看板替工作清冊項目設的最後完成日（試算表不動）
 *   checks    { id: d-YYYY-MM-DD | w-YYYY-Www | m-YYYY-MM | y-YYYY, date: 期間第一天, freq, done: { 項目 id（每年是 id@起始月）: { at, by } } }
 *   jobs      { id, title, keys: 應徵職位關鍵字（逗號分開）, text: 條件（# 段落、- 條件）, order }（職缺條件，管理頁編輯）；hires.crit = { job, ok: [已勾條件的 key] }
 *   manual    （搬到看板前：只能讀，雲端後端從「HR工作清冊」試算表寫；_meta.local 有時間＝已搬到看板，在「工作手冊」頁新增、修改、刪除，
 *              週期性和到期提醒由 js/manual-parse.js 依文字算；2026-12-01 起改成固定欄位：cyc 週期、wd 星期幾、dd 幾號、mos 哪幾個月、
 *              due 日期（不定期／專案），有 cyc 就照欄位，舊資料沒有 cyc 才看週期性文字）{ id, sec, kind: daily|weekly|monthly|yearly|adhoc|project, weekday, day, months, title, owner, parts:[說明、程序、參考…], dues:[到期提醒] }
 *             例行工作清單＝清冊項目（rtItems 的 sheet: true）＋ routines；「工作手冊」頁（#manual）列出全部；總覽提醒 dues。
 *   notify    { id, title, to: sched|通知群組代號, cyc: daily|weekly|monthly|once, wd, dd, date, time, text, on, order }（LINE 定時通知；雲端後端排程照這個發）
 *   links     { id, title, url（https）, note, order, createdAt, createdBy, updatedAt, updatedBy }（工作手冊頁的「常用連結」；有「例行工作設定」權限才能新增、修改、刪除）
 *   events    { id, date, time, title, note, createdAt, createdBy, updatedAt, updatedBy }（行事曆上自己新增的事項；要有人事資料編輯權限才能新增、修改、刪除）
 *   recruit   （只能讀，雲端後端寫）{ id, src: screen 篩選名單 | invite 面試邀約 | result 面試結果追蹤 | meta, name, job, ... }
 *             對到看板上的人：result 用「資料表連結」的文件 id（= hires 的 doc-文件id），其他用姓名＋日期相近（extFor）。
 * 權限（HRAuth.can）：edit 人事資料編輯、pii 查看證件、routine 例行工作設定；管理員全部都有。
 *   這是畫面權限：雲端後端擋的是「不在名單的人」；證件照片另外由後端檢查 pii。例行工作每個人都能打勾。
 */
(function () {
'use strict';
const AU = window.HRAuth, ST = window.HRStore;

/* ================= 定義 ================= */
const STAGES = [
  {key:'x_screen',    board:'recruit',  n:1, title:'履歷篩選',    hint:'104 收到、看板已評分分級的履歷'},
  {key:'x_invite',    board:'recruit',  n:2, title:'邀約中',      hint:'已送出邀約，等應徵者選時間'},
  {key:'x_booked',    board:'recruit',  n:3, title:'已約面試',    hint:'在 104 按「我有興趣」、等選面試時段的人；選好時段後會進「面試」'},
  {key:'interview',   board:'recruit',  n:4, title:'面試',        hint:'面試後決定錄取或不錄取'},
  {key:'confirm',     board:'recruit',  n:5, title:'確認入職',    hint:'錄取後確認要不要來'},
  {key:'offer',       board:'recruit',  n:6, title:'Offer',       hint:'寄 Offer，等報到'},
  {key:'docs',        board:'pipeline', n:1, title:'報到',        hint:'已報到；證件在 Offer 後由新人用報到連結上傳'},
  {key:'apollo_up',   board:'pipeline', n:2, title:'APOLLO 上傳', hint:'人事資料上傳 APOLLO'},
  {key:'apollo_down', board:'pipeline', n:3, title:'APOLLO 下載', hint:'自 APOLLO 下載檔案'},
  {key:'insurance',   board:'pipeline', n:4, title:'勞健保上傳',  hint:'申報勞健保加保'},
  {key:'done',        board:'pipeline', n:0, title:'已完成',      hint:''}
];
const BOARDS = {recruit:STAGES.filter(s => s.board === 'recruit'), pipeline:STAGES.filter(s => s.board === 'pipeline')};
const BOARD_OF = Object.fromEntries(STAGES.map(s => [s.key, s.board]));
const FLOW = ['interview','confirm','offer','docs','apollo_up','apollo_down','insurance','done'];
const EXT = ['x_screen','x_invite','x_booked'];   // 「履歷篩選」試算表的進度（只能看）
const ACTIVE = ['docs','apollo_up','apollo_down','insurance'];
const TITLE = Object.assign(Object.fromEntries(STAGES.map(s => [s.key, s.title])), {rejected:'未錄取', declined:'婉拒入職'});
const STEP_DEFS = [   // 和 FLOW 前 7 步一一對應
  {key:'interview',   label:'面試結果'},
  {key:'confirm',     label:'確認入職'},
  {key:'offer',       label:'Offer・等報到'},
  {key:'docs',        label:'報到'},
  {key:'apollo_up',   label:'APOLLO 上傳'},
  {key:'apollo_down', label:'APOLLO 下載'},
  {key:'insurance',   label:'勞健保上傳（加保）'}
];
const STEP_DONE = {interview:'面試結果：錄取', confirm:'確認入職：要來', offer:'Offer・已報到'};
const STEP_HINT = {
  interview:'確認面試結果後，按「錄取」或「未錄取」。',
  confirm:'和應徵者確認要不要來：要 → 寄 Offer；不要 → 婉拒入職。',
  offer:'在下方「Offer 錄取通知書」填好資料產生 Offer、確認報到日；寄出後傳「報到連結」，新人填入職資料、上傳證件；報到當天按「已報到」。',
  docs:'新人報到。證件在 Offer 後已由新人用報到連結上傳，這裡只要確認，有缺再補。',
  apollo_up:'將新人人事資料上傳至 APOLLO。',
  apollo_down:'自 APOLLO 下載加保所需檔案。',
  insurance:'至勞保局 e 化服務系統申報勞保、就保、健保加保。'
};
const ADV_LABEL = {offer:'已報到 →', docs:'下一步 →', apollo_up:'已上傳 APOLLO', apollo_down:'已下載', insurance:'已完成加保'};
const EMPTY = {
  x_screen:'最近 14 天沒有新的履歷',
  x_invite:'沒有等回覆的邀約',
  x_booked:'沒有按「我有興趣」、還在等選時段的人',
  interview:'人事資料表進來的應徵者會出現在這裡',
  confirm:'錄取的人會出現在這裡',
  offer:'確認要來的人會出現在這裡',
  docs:'按「已報到」的新人會出現在這裡',
  apollo_up:'證件齊全的新人會移到這裡',
  apollo_down:'已上傳 APOLLO 的新人',
  insurance:'等待申報勞健保的新人',
  done:'這個月還沒有人完成加保'
};
const RC_DAYS = {screen:14, invite:21, booked:3, cancel:30, match:45};   // 招募三欄顯示的天數、對人時日期相差幾天內算同一人
const DOC_SLOTS = [   // 和雲端後端 ONB_SLOTS_（報到連結上傳）一樣
  {key:'id_front', label:'身分證／居留證 正面', required:true},
  {key:'id_back',  label:'身分證／居留證 反面', required:true},
  {key:'bank',     label:'存摺封面', required:true},
  {key:'photo',    label:'大頭照', required:true},
  {key:'health',   label:'體檢／健康證明', required:true},
  {key:'cert',     label:'畢業證書／專業證照', required:false}
];
const ALLOWED = ['image/jpeg','image/png','image/webp','application/pdf'];
const RATING = {A:'優秀', B:'良好', C:'尚可', D:'不適合'};
const RATING_KEYS = ['A','B','C','D'];
const FREQS = [
  {key:'daily',   title:'每日', empty:'尚未設定每日項目',     ex:'確認今日到職人員已加保'},
  {key:'weekly',  title:'每週', empty:'尚未設定每週項目',     ex:'核對本週離職人員退保'},
  {key:'monthly', title:'每月', empty:'尚未設定每月固定項目', ex:'核對勞健保繳款單'},
  {key:'yearly',  title:'每年', empty:'這個月沒有每年要做的項目', ex:'年度所得扣繳申報'}   // 只在要處理的月份出現；打勾紀錄以年計
];
const FREQ_KEYS = FREQS.map(f => f.key);
const PERMS = [
  {id:'edit',    label:'人事資料編輯', desc:'填寫評語、錄取與推進流程、面試時段、批次整理、上傳證件'},
  {id:'pii',     label:'查看證件',     desc:'看證件照片與完整身分證字號'},
  {id:'routine', label:'例行工作設定', desc:'新增、修改、刪除每日／每週／每月項目（打勾不需要權限）'},
  {id:'sched',   label:'班表管理',     desc:'匯入員工名單、產生部門填寫連結、修改、鎖定與匯出班表（沒有這個權限只能看班表）'},
  {id:'temp',    label:'檔期臨時工',   desc:'建立檔期與臨時工名單、看簽到、補登修改時間、時薪與應付薪資、匯出（沒有這個權限看不到這一頁）'}   // v124
];
const PERM_LABEL = Object.fromEntries(PERMS.map(p => [p.id, p.label]));
const VIEWS = ['overview','cal','recruit','pipeline','routine','apollo','manual','sched','temp','users'];
const BOX = {overview:'overview', cal:'cal', recruit:'pipeline', pipeline:'pipeline', routine:'routine', apollo:'apollo', manual:'manual', sched:'sched', temp:'temp', users:'users'}; // 招募與新進人員共用同一個看板畫面

/* 起士公爵人事資料表：回覆試算表的標題（去掉空白）→ 欄位，同名欄位依出現順序對應 */
const COLS = {
  '時間戳記':['ts'], 'Timestamp':['ts'],
  '電子郵件地址':['email'], 'Emailaddress':['email'], '電子郵件':['email2'],
  '應徵職務':['position'], '姓名':['name','ecName'],
  '性別':['gender'], '兵役狀況':['military'], '出生年月日':['birth'], '身分證字號':['idNo'], '身分狀態':['identity'],
  '手機號碼':['mobile'], '家電':['homePhone'], '戶籍地址':['addrReg'], '通訊地址':['addrMail'],
  '關係':['ecRel'], '聯絡電話':['ecPhone'],
  '最高學歷':['edu'], '學校名稱與科系':['school'], '畢業狀態':['gradStatus'], '畢業年份':['gradYear'],
  '語言能力-英文':['langEn'], '語言能力-台語':['langTw'], '語言能力-日文':['langJp'],
  '專業證照':['cert'], '電腦技能':['computer'],
  '服務公司與職稱':['job1Co'], '服務公司與職稱-2':['job2Co'], '服務公司與職稱-3':['job3Co'],
  '工作時間(年/月/日~年/月/日)':['job1Time','job2Time','job3Time'], '工作時間':['job3TimeAlt'],
  '服務內容與薪資':['job1Desc','job2Desc','job3Desc'], '離職原因':['job1Leave','job2Leave','job3Leave'],
  '最快可到職時間':['available'], '希望待遇(不低於多少)':['salary'], '個人資料蒐集同意':['consent']
};
const FORM_KEYS = [...new Set(Object.values(COLS).flat())];
const DATE_KEYS = ['birth','available','gradYear'];

/* ================= 工具 ================= */
const $ = s => document.querySelector(s);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2,'0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const today = () => ymd(new Date());
const curMonth = () => today().slice(0,7);
const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const md = s => isDate(s) ? `${+s.slice(5,7)}/${+s.slice(8,10)}` : '';
const dayDiff = (a,b) => Math.round((new Date(b+'T00:00:00') - new Date(a+'T00:00:00')) / 86400000);
const tsDate = ts => (typeof ts === 'number' && isFinite(ts)) ? ymd(new Date(ts)) : '';
const fmtTime = ts => { if (typeof ts !== 'number' || !isFinite(ts)) return ''; const d = new Date(ts); return `${d.getMonth()+1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const fmtDateTime = ts => { const d = new Date(ts); return `${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const str = v => typeof v === 'string' ? v.trim() : '';
const obj = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
const validFileId = a => typeof a === 'string' && /^[A-Za-z0-9_\-]{10,80}$/.test(a);
const validDocKey = k => DOC_SLOTS.some(s => s.key === k) || /^other_[A-Za-z0-9_-]{1,40}$/.test(k);
const nm = h => h.name || '（未填姓名）';
const rid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const isAdmin = () => !!AU && AU.isAdmin();
const canEdit = () => !!AU && AU.can('edit');
const canPii = () => !!AU && AU.can('pii');
const canRoutine = () => !!AU && AU.can('routine');
const canTemp = () => !!AU && AU.can('temp');   // v124 檔期臨時工
const myName = () => (AU && (AU.name() || AU.email())) || '我';

/* ================= 狀態 ================= */
const S = {
  hires:new Map(), routines:new Map(), rtCfg:new Map(), checks:{daily:{done:{}}, weekly:{done:{}}, monthly:{done:{}}, yearly:{done:{}}}, loaded:false,
  month:curMonth(), q:'', tabs:{recruit:'interview', pipeline:'docs'}, open:{}, view:'overview',
  openId:null, creating:false, confirm:null, uploading:{}, pendingSlot:null, showId:false,
  rtEdit:{}, rtConfirm:null, imp:null,
  batch:false, sel:new Set(), batchConfirm:false, batchDate:'', jobs:[],
  mnQ:'', mnOpen:new Set(), mnFocus:'', mnTab:'list', rtTab:'list', rtMn:new Set(), rtFocus:'', pipeJump:null, pipeOn:null, mnEdit:null, mnErr:'',   // 工作手冊：正在新增／修改的項目（{id, d: 草稿}）
  lkEdit:null, lkErr:'',   // 工作手冊「常用連結」：正在新增／修改的連結（{id, title, url, note}）
  calMonth:'', calSel:'', calOff:new Set(), calEdit:null, calErr:'', calView:(() => { try { const v = localStorage.getItem('hr_calView'); return ['week','month','year'].includes(v) ? v : 'month'; } catch { return 'month'; } })(),   // v112：週／月／年   // 行事曆：顯示的月份、選的日期、關掉的類別、正在新增／修改的事項
  outbox:[], tpl:[], cfg:{company:'起士公爵', place:'', contactName:'', contactPhone:'', replyDays:3},
  chat:{unread:0, total:0, items:[]}, chatAll:false
};
const U = {list:null, admins:[], loading:false, error:'', confirm:null, editing:null};
const inMonth = s => !!s && s.slice(0,7) === S.month;

function norm(id, d){
  d = obj(d);
  const stage = (FLOW.includes(d.stage) || d.stage === 'rejected' || d.stage === 'declined') ? d.stage : 'interview';
  const docs = {};
  for (const [k, v] of Object.entries(obj(d.docs))) {
    if (validDocKey(k) && v && typeof v === 'object' && validFileId(v.id)) {
      docs[k] = {id:v.id, mime: ALLOWED.includes(v.mime) ? v.mime : 'image/jpeg', at:v.at, by:str(v.by)};
    }
  }
  return {
    id, name:str(d.name), position:str(d.position), dept:str(d.dept), phone:str(d.phone), note:str(d.note),
    interviewDate: isDate(d.interviewDate) ? d.interviewDate : '', startDate: isDate(d.startDate) ? d.startDate : '',
    interviewTime: /^\d{2}:\d{2}$/.test(d.interviewTime || '') ? d.interviewTime : '', slotId: str(d.slotId), source: str(d.source),
    stage, result: ['hired','rejected'].includes(d.result) ? d.result : 'pending',
    docs, steps:obj(d.steps), createdAt: typeof d.createdAt === 'number' ? d.createdAt : null, createdBy:str(d.createdBy),
    interviewer:str(d.interviewer), rating: RATING_KEYS.includes(d.rating) ? d.rating : '', comment:str(d.comment),
    ivAt: typeof d.ivAt === 'number' ? d.ivAt : null, ivBy:str(d.ivBy),
    form: normForm(d.form), formAt: typeof d.formAt === 'number' ? d.formAt : null,
    docUrl: /^https:\/\/docs\.google\.com\//.test(typeof d.docUrl === 'string' ? d.docUrl : '') ? d.docUrl : '',
    crit: normCrit(d.crit), onb: normOnb(d.onb), offer: d.offer ? normOffer(d.offer) : null,
    ivr: d.ivr && typeof d.ivr === 'object' ? {queued:!!d.ivr.queued, date:str(d.ivr.date).slice(0, 10), ans:['yes', 'no', 'change'].includes(d.ivr.ans) ? d.ivr.ans : '', ansAt:Number(d.ivr.ansAt) || 0, from:str(d.ivr.from).slice(0, 20)} : null,
    ofc: d.ofc && /^[a-f0-9]{32}$/.test(d.ofc.t || '') ? {t:d.ofc.t, ans:['yes', 'change'].includes(d.ofc.ans) ? d.ofc.ans : '', note:str(d.ofc.note).slice(0, 200), want: isDate(d.ofc.want) ? d.ofc.want : '', ansAt:Number(d.ofc.ansAt) || 0} : null,
    withdrawn: !!d.withdrawn,
    ap: d.ap && typeof d.ap === 'object' ? d.ap : null, apHr: d.apHr && typeof d.apHr === 'object' ? d.apHr : null,   // Apollo 入職資料（新人填／人資填）
    apExp: d.apExp && typeof d.apExp === 'object' ? {at:Number(d.apExp.at) || 0, by:str(d.apExp.by).slice(0, 40), n:Number(d.apExp.n) || 0} : null,
    ins: d.ins && typeof d.ins === 'object' ? d.ins : null,   // 勞健保加保（人資填）
    insExp: d.insExp && typeof d.insExp === 'object' ? {at:Number(d.insExp.at) || 0, by:str(d.insExp.by).slice(0, 40), n:Number(d.insExp.n) || 0} : null,
    ofr: d.ofr && /^[a-f0-9]{32}$/.test(d.ofr.t || '') ? {t:d.ofr.t, exp:Number(d.ofr.exp) || 0, job:str(d.ofr.job).slice(0, 80), ans: d.ofr.ans === 'yes' || d.ofr.ans === 'no' ? d.ofr.ans : '', ansAt:Number(d.ofr.ansAt) || 0} : null,
    link104: d.link104 && typeof d.link104 === 'object' ? {inv:str(d.link104.inv).slice(0, 40), cv:httpsUrl(d.link104.cv), ref:str(d.link104.ref).slice(0, 400), job:str(d.link104.job).slice(0, 80), name:str(d.link104.name).slice(0, 40)} : null
  };
}
function normForm(f){
  f = obj(f);
  if (!Object.keys(f).length) return null;
  const out = {};
  for (const k of FORM_KEYS) if (typeof f[k] === 'string') out[k] = f[k].slice(0, 3000);
  out.extra = Array.isArray(f.extra) ? f.extra.filter(e => e && typeof e.k === 'string' && typeof e.v === 'string').slice(0, 30) : [];
  return out;
}
function normRt(id, d){
  d = obj(d);
  if (!FREQ_KEYS.includes(d.freq) || !str(d.title)) return null;
  return {id, freq:d.freq, title:str(d.title), due:str(d.due), order: typeof d.order === 'number' ? d.order : 0,
    months: d.freq === 'yearly' && Array.isArray(d.months) ? [...new Set(d.months.filter(m => Number.isInteger(m) && m >= 1 && m <= 12))].sort((a, b) => a - b) : [],
    day: (d.freq === 'monthly' || d.freq === 'yearly') && Number.isInteger(d.day) && d.day >= 1 && d.day <= 31 ? d.day : 0};
}
/** 看板替工作清冊項目設的最後完成日：工作清冊 id → 幾號 */
const RT_CFG = 'sheetcfg';
function rtCfgMap(){
  const m = new Map();
  for (const r of ST.list('routines')) if (r && r.freq === RT_CFG && r.ref != null && Number.isInteger(r.day) && r.day >= 1 && r.day <= 31) m.set(String(r.ref), r.day);
  return m;
}
/** 月份文字 → [1–12]：「3」「2,5,8,11」「11.12」「1-3」（區間會展開） */
function parseMonths(v){
  const out = new Set();
  String(v || '').replace(/(\d{1,2})\s*[-~～到至]\s*(\d{1,2})/g, (_, a, b) => { for (let m = +a; m <= +b && m <= 12; m++) out.add(m); return ' '; })
    .split(/[^0-9]+/).filter(Boolean).forEach(x => out.add(+x));
  return [...out].filter(m => m >= 1 && m <= 12).sort((a, b) => a - b);
}
/** 連續的月份（例如 11、12 月）算同一次：回傳這一次從幾月開始 */
const runStart = (months, m) => { let s = m; while (s > 1 && months.includes(s - 1)) s--; return s; };
/** 打勾用的代號：每年的項目是「id@這一次的起始月」，同一年的不同次（例如 2、5、8、11 月）分開打勾 */
const ckOf = r => r.ck || r.id;
function pullFromStore(){
  S.hires = new Map(ST.list('hires').map(d => [d.id, norm(d.id, d)]));
  S.routines = new Map(ST.list('routines').map(d => [d.id, normRt(d.id, d)]).filter(([, r]) => r));
  S.rtCfg = rtCfgMap();
  const keys = periodKeys();
  for (const f of FREQS) { const rec = ST.get('checks', keys[f.key]); S.checks[f.key] = {done: rec ? obj(rec.done) : {}, steps: rec ? obj(rec.steps) : {}}; }
  S.jobs = ST.list('jobs').map(normJob).filter(Boolean).sort((a, b) => a.order - b.order || (a.title < b.title ? -1 : 1));
  S.outbox = ST.list('outbox').map(normOb).filter(Boolean);
  const chl = ST.list('chat'), chm = obj(chl.find(x => x && x.id === '_meta'));
  S.chat = {unread: Number(chm.unread) || 0, total: Number(chm.total) || 0, items: chl.filter(x => x && x.id !== '_meta').map(normChat).filter(Boolean)};
  const tp = ST.list('tpl');
  S.cfg = normCfg(tp.find(t => t && t.id === '_cfg'));
  S.tpl = tp.filter(t => t && t.id !== '_cfg').map(normTpl).filter(Boolean).sort((a, b) => a.order - b.order);
  buildRecruit();
  buildManual();
  if (!obFixQueued) { obFixQueued = true; setTimeout(() => { obFixQueued = false; obFixFromChat(); }, 0); }
  S.loaded = !!ST.status().loaded;
}

/* ================= 招募進度（「履歷篩選」試算表，只能看） ================= */
const R = {meta:null, screen:[], invite:[], result:[], byDoc:new Map(), byName:new Map(), hireByName:new Map(), ext:new Map()};
const normName = s => String(s || '').replace(/[\s　]+/g, '').toLowerCase();
const httpsUrl = u => (typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u)) ? u : '';
const isDT = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s);
const isHM = s => typeof s === 'string' && /^\d{2}:\d{2}$/.test(s);
const addDays = (d, n) => ymd(new Date(new Date(d + 'T00:00:00').getTime() + n * 86400000));
const shortDT = s => isDT(s) ? `${md(s.slice(0, 10))} ${s.slice(11)}` : '';
const rowDay = r => r.src === 'invite' ? (isDate(r.ivD) ? r.ivD : (r.at || '').slice(0, 10)) : r.src === 'result' ? r.ivD : (r.at || '').slice(0, 10);
function cleanRow(r){
  const s = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  return {
    id:String(r.id), src:r.src, name:s(r.name, 40), job:s(r.job, 80), plat:s(r.plat, 20), tier:s(r.tier, 10),
    at: isDT(r.at) ? r.at : '', score: typeof r.score === 'number' && isFinite(r.score) ? r.score : null,
    sum:s(r.sum, 300), why:s(r.why, 300), st:s(r.st, 40), type:s(r.type, 20), cv:httpsUrl(r.cv), mail:httpsUrl(r.mail),
    ivD: isDate(r.ivD) ? r.ivD : '', ivT: isHM(r.ivT) ? r.ivT : '', formSt:s(r.formSt, 20), formFill:s(r.formFill, 20), ev:s(r.ev, 20),
    doc: validFileId(r.doc) ? r.doc : '', res:s(r.res, 20), iv2:s(r.iv2, 40), dec:s(r.dec, 20), n104:s(r.n104, 80), offer:s(r.offer, 30),
    start: isDate(r.start) ? r.start : '', startRaw:s(r.startRaw, 30), dept:s(r.dept, 30), title:s(r.title, 40), time:s(r.time, 30),
    place:s(r.place, 60), boss:s(r.boss, 30), pdf:httpsUrl(r.pdf), note:s(r.note, 200)
  };
}
function buildRecruit(){
  const all = ST.list('recruit').filter(r => r && typeof r === 'object' && r.id != null);
  const m = all.find(r => r.id === '_meta');
  R.meta = m ? {lastMail: isDT(m.lastMail) ? m.lastMail : '', mail7: Number(m.mail7) || 0} : null;
  const rows = all.filter(r => ['screen','invite','result'].includes(r.src) && typeof r.name === 'string' && r.name.trim()).map(cleanRow);
  R.screen = rows.filter(r => r.src === 'screen');
  R.invite = rows.filter(r => r.src === 'invite');
  R.result = rows.filter(r => r.src === 'result');
  R.byDoc = new Map(R.result.filter(r => r.doc).map(r => [r.doc, r]));
  R.byName = new Map();
  for (const r of rows) { const k = normName(r.name); if (!R.byName.has(k)) R.byName.set(k, []); R.byName.get(k).push(r); }
  R.hireByName = new Map();
  for (const h of S.hires.values()) { const k = normName(h.name); if (!k) continue; if (!R.hireByName.has(k)) R.hireByName.set(k, []); R.hireByName.get(k).push(h); }
  R.ext = new Map();
}
const hireDay = h => ivDay(h) || today();
const near = (a, b) => isDate(a) && isDate(b) && Math.abs(dayDiff(a, b)) <= RC_DAYS.match;
/** 試算表裡對到這個人的資料 { screen, invite, result }（面試結果用文件 id，其他用姓名＋日期相近） */
function extFor(h){
  if (R.ext.has(h.id)) return R.ext.get(h.id);
  const d = hireDay(h), list = R.byName.get(normName(h.name)) || [];
  const pick = src => {
    const c = list.filter(r => r.src === src && (isDate(rowDay(r)) ? near(rowDay(r), d) : src === 'result'));
    return c.sort((a, b) => (isDate(rowDay(a)) ? Math.abs(dayDiff(rowDay(a), d)) : 999) - (isDate(rowDay(b)) ? Math.abs(dayDiff(rowDay(b), d)) : 999))[0] || null;
  };
  const x = {result: (h.id.startsWith('doc-') && R.byDoc.get(h.id.slice(4))) || pick('result'), invite:pick('invite'), screen:pick('screen')};
  R.ext.set(h.id, x);
  return x;
}
/** 這列試算表資料已經是看板上的人了嗎（姓名相同、日期相近） */
const rowHired = r => (r.ob && [...S.hires.values()].some(h => h.link104 && (h.link104.inv === r.ob.id || (h.link104.ref && h.link104.ref === r.ob.to.ref))))   // 從邀約連結填資料的人（不怕同名）
  || (R.hireByName.get(normName(r.name)) || []).some(h => !isDate(rowDay(r)) || near(hireDay(h), rowDay(r)));
const screenTaken = r => rowHired(r) || R.invite.some(i => (r.cv && i.cv === r.cv) || (normName(i.name) === normName(r.name) && near(rowDay(i), rowDay(r))));
/* 104「聯絡訊息」的事件進度（試算表「面試邀約」的「104事件進度」欄）優先；沒有這一欄或空白時看「邀約結果」 */
const EV_CANCEL = /^(無意願|面試婉拒|面試取消|意願已取消)$/;
const inviteDone = r => /^(感謝函|到職日期提醒)/.test(r.ev);   // 已經過了面試這一關，不放在前三欄
const inviteCancel = r => EV_CANCEL.test(r.ev) || /取消/.test(r.st);
const inviteBooked = r => !inviteCancel(r) && !inviteDone(r) && (r.ev === '面試同意' || /^已預約/.test(r.st));
const obWantsNext = r => /^(有意願|面試同意)$/.test(r.ev);   // 看板邀約的人在 104 按了「我有興趣」→ 往下一欄（等選面試時段）
const inviteWaiting = r => !inviteCancel(r) && !inviteDone(r) && !inviteBooked(r);
const evCls = ev => /同意|有意願/.test(ev) ? 'ok' : /未回覆/.test(ev) ? 'warn' : /婉拒|取消|無意願/.test(ev) ? 'danger' : '';
const evChip = ev => ev ? chip(`104：${ev}`, evCls(ev)) : '';
const TIER_RANK = {'推薦面試':0, '可評估':1, '不推薦':2};   // 和 AI 篩選規則相同：80 分以上、60–79、59 以下
/** 招募前三欄的卡片；useQ＝套用搜尋框 */
function extItems(key, useQ = true){
  const t = today(), q = useQ ? S.q.toLowerCase() : '';
  const vis = r => !q || [r.name, r.job].some(x => x.toLowerCase().includes(q));
  if (key === 'x_screen' || key === 'x_pause') {
    const floor = addDays(t, -RC_DAYS.screen);
    return R.screen.filter(r => (key === 'x_pause') === (r.tier === '不推薦') && rowDay(r) >= floor && !screenTaken(r) && !obDecidedRef(refOf(r)) && vis(r))
      .sort((a, b) => (TIER_RANK[a.tier] ?? 3) - (TIER_RANK[b.tier] ?? 3) || (b.score ?? -1) - (a.score ?? -1) || (a.at < b.at ? 1 : -1));
  }
  if (key === 'x_invite') {
    const floor = addDays(t, -RC_DAYS.invite);
    return R.invite.filter(r => inviteWaiting(r) && rowDay(r) >= floor && !rowHired(r) && vis(r)).concat(obInviteRows(q).filter(r => !r.closed && !obWantsNext(r)))
      .sort((a, b) => (a.at < b.at ? 1 : -1));
  }
  if (key === 'x_booked') {
    return R.invite.filter(r => inviteBooked(r) && !rowHired(r) && vis(r) && (r.ivD ? r.ivD >= addDays(t, -RC_DAYS.booked) : (r.at || '').slice(0, 10) >= addDays(t, -14))).concat(obInviteRows(q).filter(r => !r.closed && obWantsNext(r)))
      .sort((a, b) => ((a.ivD || '9999') + a.ivT) < ((b.ivD || '9999') + b.ivT) ? -1 : 1);
  }
  if (key === 'x_cancel') {
    const floor = addDays(t, -RC_DAYS.cancel);
    return R.invite.filter(r => inviteCancel(r) && rowDay(r) >= floor && vis(r)).concat(obInviteRows(q).filter(r => inviteCancel(r) && rowDay(r) >= floor))
      .sort((a, b) => (a.at < b.at ? 1 : -1));
  }
  return [];
}
/** 預計報到日：看板上填的到職日，沒填就用試算表的預計報到日 */
const planStart = h => h.startDate || (extFor(h).result || {}).start || '';

/* ================= 104 寄件匣（outbox）：看板排入，瀏覽器擴充功能「104 小幫手」在 104 送出；也可以「複製並打開 104」手動送（via: 'manual'）================= */
const OB_TYPES = ['invite', 'thanks', 'message', 'skip', 'chat'];
const OB_ST = ['queued', 'sending', 'sent', 'failed', 'canceled', 'done'];
const OB_LABEL = {invite:'邀約面試', thanks:'感謝函', message:'訊息', skip:'不邀約', chat:'聊聊'};
const TPL_KINDS = [['invite', '邀約面試'], ['thanks', '感謝函／婉拒'], ['message', '一般訊息']];
const RN = {configured:false, lastSeen:0, login:'', version:'', note:'', chatAt:0};   // 自動送出程式的狀態（formSync 帶回）
const AIS = {configured:null, model:''};
/** 小幫手按了確認卻沒等到結果（回報「送出失敗」），但 104 聊聊已經看得到這次的邀約事件 → 其實有送出，改成「已送出」，免得重複邀約 */
let obFixQueued = false;
function obFixFromChat(){
  if (!canEdit() || !S.chat.items.length) return;
  const fix = [];
  for (const o of S.outbox) {
    if (o.type !== 'invite' || o.status !== 'failed') continue;
    const ch = chatFor({name:o.to.name, job:o.to.job});
    if (!ch || ![1, 2].includes(ch.ev)) continue;
    const t = Date.parse(String(ch.time).replace(' ', 'T') + '+08:00');
    if (!(t >= (o.createdAt || 0) - 3 * 3600000)) continue;   // 各台電腦的時鐘可能不準，放寬到 3 小時
    const raw = ST.get('outbox', o.id);
    if (!raw || raw.status !== 'failed') continue;
    fix.push(Object.assign({}, raw, {status:'sent', sentAt: t, result:'104 聊聊看得到這次的邀約（' + chatEv(ch) + '），已改成「已送出」', updatedAt: Date.now(), updatedBy: myName()}));
  }
  if (fix.length) { ST.saveMany('outbox', fix); toast(`${fix.map(x => x.to && x.to.name).join('、')} 的邀約其實已經送出（104 聊聊看得到），已改成「已送出」`); }
}
function normOb(d){
  d = obj(d);
  if (d.id == null || !OB_TYPES.includes(d.type)) return null;
  const to = obj(d.to), op = obj(d.opts), s = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  return {id:String(d.id), type:d.type, status: OB_ST.includes(d.status) ? d.status : 'queued',
    to:{name:s(to.name, 40), job:s(to.job, 80), cv:httpsUrl(to.cv), ref:s(to.ref, 400), room: (rm => rm.jobNo && rm.pId ? {id:s(rm.id, 40), jobNo:s(rm.jobNo, 20), pId:s(rm.pId, 20)} : null)(obj(to.room))}, text:s(d.text, 1000),
    opts:{job:s(op.job, 80), place:s(op.place, 120), contactName:s(op.contactName, 40), contactPhone:s(op.contactPhone, 40), replyDays: Number.isInteger(op.replyDays) ? op.replyDays : 3},
    createdAt: Number(d.createdAt) || 0, createdBy:s(d.createdBy, 40), sentAt: Number(d.sentAt) || 0, via:s(d.via, 10), result:s(d.result, 300), tries: Number(d.tries) || 0,
    reply: d.reply && (d.reply.ans === 'yes' || d.reply.ans === 'no') ? {ans:d.reply.ans, at:Number(d.reply.at) || 0} : null,
    hide: Number(d.hide) || 0};   // 人資在「邀約中／已約面試」按了「移除」
}
function normTpl(d){
  d = obj(d);
  const title = str(d.title).slice(0, 40);
  if (d.id == null || !title) return null;
  return {id:String(d.id), kind: TPL_KINDS.some(k => k[0] === d.kind) ? d.kind : 'message', title, text: typeof d.text === 'string' ? d.text.slice(0, 1000) : '', order: Number(d.order) || 0};
}
function normCfg(d){
  d = obj(d);
  const s = (v, n, dft) => typeof v === 'string' ? v.slice(0, n) : dft;
  return {company:s(d.company, 40, '起士公爵'), place:s(d.place, 120, ''), contactName:s(d.contactName, 40, ''), contactPhone:s(d.contactPhone, 40, ''),
    reportTime:s(d.reportTime, 20, '09:00'), reportPlace:s(d.reportPlace, 120, ''), reportNote:s(d.reportNote, 300, ''),
    replyDays: Number.isInteger(d.replyDays) && d.replyDays >= 1 && d.replyDays <= 14 ? d.replyDays : 3,
    autoYes: d.autoYes !== false, autoNo: d.autoNo !== false, autoRemind: d.autoRemind !== false};
}
/* 應徵者回覆邀約（邀約連結的按鈕；以前 104 詢問意願的按鈕也算）後的自動回覆：雲端後端在小幫手送來聊聊清單時排進寄件匣，範本在「訊息範本」修改 */
const REPLY_TPLS = [{id:'tpl-reply-yes', kind:'message', title:'有興趣後的回覆（自動）', text:"{{姓名}}您好，謝謝您回覆有興趣！\n\n請點下面的連結，選擇方便的面試時段並填寫基本資料：\n{{應徵連結}}\n\n▸ 面試地點：{{面試地點}}\n若時段都無法配合，歡迎直接在這裡回覆方便的時間，我們會協助安排。\n\n{{公司名稱}} 人資"},
  {id:'tpl-offer-notice', kind:'message', title:'Offer 寄出後的聊聊通知', text:"{{姓名}}您好，您的錄取通知書（Offer）已寄到 Email（{{Email}}），請查收。\n\n收到後請點下面的連結，告訴我們是否會準時報到；報到日需要調整，也可以在連結裡選擇想改的日期：\n{{回覆連結}}\n\n期待您的加入！\n{{公司名稱}} 人資"},
  {id:'tpl-iv-remind', kind:'message', title:'面試前一天提醒（自動）', text:"{{姓名}}您好，提醒您明天 {{面試日期}} {{面試時間}} 在{{面試地點}}面試。\n\n請點下面的連結告訴我們：會準時到、要改時間，或不方便來了：\n{{回覆連結}}\n\n期待與您見面！\n{{公司名稱}} 人資"},
  {id:'tpl-thanks-decline', kind:'thanks', title:'婉拒邀約後的感謝函（自動）', text:"您好：\n感謝您撥冗回覆，也謝謝您對{{公司名稱}}「{{職缺}}」職缺的關注。\n我們尊重您的決定，也會妥善保留您的資料；未來若有更合適的機會，期待能再與您聯繫。\n祝 順心"}];
/** 寄件匣用來對人的鍵：104 履歷連結（沒有就用試算表那一列的 id） */
const refOf = r => r.ob ? r.ob.to.ref : (r.cv || ('row:' + r.id));
function obFor(ref){ let best = null; for (const o of S.outbox) if (o.to.ref === ref && (!best || o.createdAt > best.createdAt)) best = o; return best; }
/** 已經決定邀約或不邀約（排隊中、送出中、已送出，或只標記不邀約） */
const obDecided = o => !!o && (o.type === 'skip' || ((o.type === 'invite' || o.type === 'thanks') && ['queued', 'sending', 'sent'].includes(o.status)));
/** 這個人曾經被邀約、寄過感謝函或標記不邀約（最新一筆可能是之後的聊聊，所以要看全部） */
const obDecidedRef = ref => S.outbox.some(o => o.to.ref === ref && obDecided(o));
const rnOnline = () => !!RN.lastSeen && Date.now() - RN.lastSeen < 5 * 60000;
function obChip(o){
  if (!o) return '';
  const what = OB_LABEL[o.type];
  if (o.type === 'skip') return chip('已標記不邀約');
  if (o.status === 'queued') return chip(`${what}・排隊中`, 'warn');
  if (o.status === 'sending') return chip(`${what}・送出中`, 'warn');
  if (o.status === 'sent') return chip(`${what}・${fmtTime(o.sentAt)} ${o.via === 'manual' ? '手動' : ''}已送出`, 'ok');
  if (o.status === 'failed') return chip(`${what}・送出失敗`, 'danger');
  if (o.status === 'canceled') return chip(`${what}・已取消`);
  return '';
}
/** 範本裡的 {{職缺}} 這類欄位換成實際內容；沒有資料的保留原樣，送出前看得到 */
const fillTpl = (text, ctx) => String(text || '').replace(/\{\{\s*([^}]+?)\s*\}\}/g, (m, k) => ctx[k] ? ctx[k] : m);
const obCtx = (row, job) => ({'職缺': job || row.job || '', '姓名': row.name || '', '面試地點': S.cfg.place, '公司名稱': S.cfg.company, '應徵連結': APPLY_URL, '人事資料表單連結': APPLY_URL});
/** 同一位應徵者（姓名＋職缺）：104 上投了好幾次履歷時連結不同，但看板上算同一個人 */
const obPerson = o => normName(o.to.name) + '|' + jobKey(o.to.job);
/** 用 104 聊聊送的邀約（小幫手 1.4.0 起）：訊息上沒有 104 的按鈕，104 聊聊的事件跟這次邀約無關，只看邀約連結的回覆 */
const obViaChat = o => /聊聊/.test(o.result || '') || (o.via === 'manual' && o.createdAt >= Date.parse('2026-11-27T01:00:00+08:00'));
/** 看板上自己邀約、試算表裡還沒有的人（放在「邀約中」；按了有興趣的放「已約面試」）
 *  同一個人只看最新一筆邀約；人資按了「移除」、之後寄過感謝函或標記不邀約（婉拒）的，標 closed 不顯示 */
function obInviteRows(q){
  const seen = new Set(), out = [];
  [...S.outbox].sort((a, b) => b.createdAt - a.createdAt).forEach(o => {
    if (o.type !== 'invite' || !['queued', 'sending', 'sent', 'failed'].includes(o.status)) return;
    const pk = obPerson(o);
    if (seen.has(o.to.ref) || seen.has(pk)) return;
    seen.add(o.to.ref); seen.add(pk);
    if (R.invite.some(i => o.to.cv && i.cv === o.to.cv)) return;
    const r = {id:'ob:' + o.id, src:'outbox', name:o.to.name, job:o.to.job, cv:o.to.cv, at: o.createdAt ? ymd(new Date(o.createdAt)) + 'T' + pad(new Date(o.createdAt).getHours()) + ':' + pad(new Date(o.createdAt).getMinutes()) : '',
      ob:o, st:'', ev:'', ivD:'', ivT:'', plat:'看板邀約', formSt:'', formFill:'', mail:'', sum:'', why:'', tier:'', score:null, type:''};
    const ch = o.status === 'sent' && !obViaChat(o) ? chatFor(r) : null, chT = ch ? Date.parse(String(ch.time).replace(' ', 'T') + '+08:00') : 0;
    if (ch && chT >= (o.sentAt || o.createdAt || 0) - 10 * 60000) r.ev = chatEv(ch);
    if (o.reply) r.ev = o.reply.ans === 'yes' ? '有意願' : '無意願';   // 應徵者在邀約連結頁按的（比 104 的按鈕優先）
    r.closed = !!o.hide || inviteCancel(r) || inviteDone(r)
      || S.outbox.some(x => (x.type === 'thanks' || x.type === 'skip') && obPerson(x) === pk && x.createdAt >= o.createdAt && !['canceled', 'failed'].includes(x.status));
    if (rowHired(r) || (q && ![r.name, r.job].some(x => x.toLowerCase().includes(q)))) return;
    out.push(r);
  });
  return out;
}
/* ---------- 104 聊聊：104 小幫手每分鐘讀 104 的對話清單（不打開對話，104 的未讀不會變已讀），只能看；回覆走寄件匣 type chat ---------- */
function normChat(d){
  d = obj(d);
  const s = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  if (d.id == null || !d.jobNo || !d.pId) return null;
  return {id:String(d.id), name:s(d.name, 40), job:s(d.job, 120), jobNo:s(d.jobNo, 20), pId:s(d.pId, 20), last:s(d.last, 160),
    from: d.from === 'us' ? 'us' : 'them', unread: !!d.unread, time:s(d.time, 19), ev: Number(d.ev) || 0,
    evs: Number.isFinite(Number(d.evs)) && d.evs !== null && d.evs !== '' ? Number(d.evs) : -1};
}
/* 104 聊聊的事件進度（104 網頁的對照：eventType 1 面試邀約、2 詢問意願、4 感謝函、5 到職日期提醒；eventStatus 1 同意、2 婉拒、3 未回覆、4／5 過期或取消）
   看板的「邀約」2026-11-27 起改用 104 聊聊文字＋邀約連結；以前用 104「詢問意願」送的：按「我有興趣」＝有意願、按「婉拒」＝無意願 */
const EV_NAMES = {1:{1:'面試同意', 2:'面試婉拒', 3:'面試未回覆', 4:'面試取消', 5:'面試取消'}, 2:{1:'有意願', 2:'無意願', 3:'意願未回覆', 4:'意願已過期', 5:'意願已取消'},
  5:{1:'到職日期提醒同意', 2:'到職日期提醒婉拒', 3:'到職日期提醒未回覆', 4:'到職日期提醒取消', 5:'到職日期提醒取消'}};
const chatEv = c => !c ? '' : c.ev === 4 ? '感謝函' : (EV_NAMES[c.ev] || {})[c.evs] || '';
const jobKey = s => String(s || '').replace(/【[^】]*】/g, '').replace(/[\s()（）<>＜＞_\-－—–・·,，/、|]/g, '').toLowerCase();
/** 這位應徵者在 104 聊聊的對話（姓名相同；同名的再看職缺） */
function chatFor(r){
  if (!r || !S.chat.items.length) return null;
  const same = S.chat.items.filter(c => normName(c.name) === normName(r.name));
  if (same.length <= 1) return same[0] || null;
  const j = jobKey(r.job);
  return same.find(c => j && (jobKey(c.job).includes(j) || j.includes(jobKey(c.job)))) || same[0];
}
const chatWhen = t => t && t.length >= 16 ? `${+t.slice(5, 7)}/${+t.slice(8, 10)} ${t.slice(11, 16)}` : '';
/** 聊聊對話 → 編寫視窗用的資料列（找得到看板上的同一個人就帶 104 履歷連結） */
function chatRow(c){
  const rs = [...R.screen, ...R.invite].filter(x => normName(x.name) === normName(c.name));
  const withCv = rs.filter(x => x.cv);
  const hit = withCv.find(x => jobKey(x.job) && (jobKey(c.job).includes(jobKey(x.job)) || jobKey(x.job).includes(jobKey(c.job)))) || (withCv.length === 1 ? withCv[0] : null);
  return {id:'chat:' + c.id, name:c.name, job: c.job.replace(/【[^】]*】/g, '').trim() || (hit ? hit.job : ''), cv: hit ? hit.cv : '', chat:c};
}
function chatPanelHTML(){
  const items = S.chat.items, unread = items.filter(c => c.unread);
  // 小幫手每分鐘讀一次，沒變就不重送；最近 15 分鐘有送過，就用小幫手最後連線的時間當「檢查」時間
  const ckAt = RN.chatAt && Date.now() - RN.chatAt < 15 * 60000 ? Math.max(RN.chatAt, RN.lastSeen) : RN.chatAt;
  const upd = ckAt ? `${new Date(ckAt).toLocaleTimeString('zh-TW', {hour:'2-digit', minute:'2-digit'})} 檢查` : '';
  if (!items.length) return `<div class="chat-h"><b>104 聊聊</b><span class="muted">${RN.chatAt ? `目前沒有對話・${esc(upd)}` : '104 小幫手讀到聊聊後會顯示在這裡（每分鐘更新）'}</span></div>`;
  const list = S.chatAll ? items.slice(0, 30) : unread.slice(0, 8);
  const rows = list.map(c => {
    const r = chatRow(c);
    return `<li class="chat-row${c.unread ? ' unread' : ''}">
      <div class="chat-who"><span class="c-name">${esc(c.name)}</span>${c.unread ? chip('未讀', 'warn') : ''}<span class="chat-job">${esc(r.job)}</span></div>
      <p class="chat-last"><span class="chat-from">${c.from === 'us' ? '我們' : '對方'}：</span>${esc(c.last || '（檔案或系統訊息）')}</p>
      <div class="chat-meta"><span class="muted">${esc(chatWhen(c.time))}</span>${r.cv ? extLink(r.cv, '104 履歷') : ''}${canEdit() ? `<button class="btn sm" type="button" data-chat-reply="${esc(c.id)}">回覆</button>` : ''}</div>
    </li>`;
  }).join('');
  return `<div class="chat-h"><b>104 聊聊</b>${S.chat.unread ? chip(`未讀 ${S.chat.unread}`, 'warn') : chip('沒有未讀', 'ok')}<span class="muted">${esc(upd)}</span><span class="sp"></span>
      <button class="btn sm ghost" type="button" data-chat-all="1" aria-pressed="${S.chatAll}">${S.chatAll ? '只看未讀' : `全部對話（${items.length}）`}</button></div>
    ${rows ? `<ul class="chat-list">${rows}</ul>` : `<p class="muted chat-empty">沒有未讀的聊聊。</p>`}`;
}
function renderChat(){
  const el = $('#chat-panel'); if (!el) return;
  const show = curBoard() === 'recruit' && S.loaded && (RN.configured || S.chat.items.length > 0);
  el.hidden = !show;
  if (show) el.innerHTML = chatPanelHTML();
}
/* ---------- 報到連結：新人自己用手機上傳報到文件（onboard.html#t=代碼；104 小幫手用聊聊送連結）---------- */
const ONB_DAYS = 14;
function normOnb(d){
  d = obj(d);
  if (!/^[a-f0-9]{32}$/.test(d.t || '')) return null;
  const i = obj(d.info), s = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  return {t:d.t, exp: Number(d.exp) || 0, at: Number(d.at) || 0, by:s(d.by, 40), n: Number(d.n) || 0, last: Number(d.last) || 0,
    info:{date:s(i.date, 10), time:s(i.time, 20), place:s(i.place, 120), note:s(i.note, 500)}};
}
const onbLive = h => !!(h && h.onb && h.onb.exp > Date.now());
const onbLink = h => h && h.onb ? `${ONBOARD_URL}#t=${h.onb.t}` : '';
function onbToken(){ const a = new Uint8Array(16); crypto.getRandomValues(a); return [...a].map(b => b.toString(16).padStart(2, '0')).join(''); }
/** 沒有連結、過期或要換新 → 產生新的代碼（舊代碼馬上失效）；報到日期用看板上的預計報到日，時間、地點、提醒用管理頁的預設值 */
function onbEnsure(id, fresh){
  const h = S.hires.get(id); if (!h || !canEdit()) return null;
  if (onbLive(h) && !fresh) return h;
  const info = {date: planStart(h) || '', time: S.cfg.reportTime, place: S.cfg.reportPlace || S.cfg.place, note: S.cfg.reportNote};
  if (!saveHire(id, r => { r.onb = {t: onbToken(), exp: Date.now() + ONB_DAYS * 86400000, info, at: Date.now(), by: myName()}; })) return null;
  pullFromStore();
  return S.hires.get(id);
}
function onbText(h){
  const i = h.onb.info;
  const when = i.date ? [slash(i.date), i.time].filter(Boolean).join(' ') : `日期另行通知${i.time ? `（當天 ${i.time}）` : ''}`;
  return `${h.name}您好，歡迎加入起士公爵！\n\n【報到資訊】\n▸ 報到時間：${when}\n▸ 報到地點：${i.place || '另行通知'}${i.note ? `\n▸ 提醒：${i.note}` : ''}\n\n`
    + `請在報到前用手機打開下面的連結，上傳報到需要的文件（身分證正反面、存摺封面、大頭照、體檢／健康證明、畢業證書或專業證照），報到當天就不用再準備影本：\n${onbLink(h)}\n\n`
    + `連結 ${ONB_DAYS} 天內有效，只限您本人使用。有任何問題，歡迎直接在這裡回覆我們。`;
}
function onbHTML(h){
  if (['interview', 'rejected', 'declined', 'done'].includes(h.stage)) return '';
  const c = docCount(h), live = onbLive(h), x = hire104(h), ch = x.ch || is104(x.cv);
  const day = ts => { const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const status = !h.onb ? '還沒傳報到連結。錄取、確定要來之後，按下面的按鈕把報到資訊和上傳連結傳給新人。'
    : !live ? `報到連結已經過期（${day(h.onb.exp)}），要再傳請按「換新連結」。`
    : `報到連結 ${fmtTime(h.onb.at)} 產生、${day(h.onb.exp)} 前有效${h.onb.last ? `・新人最後上傳 ${fmtTime(h.onb.last)}` : '・新人還沒上傳'}`;
  const btns = !canEdit() ? [] : [
    ch ? `<button class="btn sm primary" type="button" data-act="onb-send">${h.onb && live ? '再傳一次（104）' : '傳報到連結（104）'}</button>` : '',
    `<button class="btn sm" type="button" data-act="onb-copy">複製報到訊息</button>`,
    h.onb ? `<button class="btn sm ghost" type="button" data-act="onb-new">換新連結</button>` : ''].filter(Boolean);
  return `<section class="sec"><h3>報到連結 <span class="h-count">必要文件 ${c.have}/${c.need}</span></h3>
    <p class="muted">${esc(status)}</p>
    ${canEdit() && !ch ? '<p class="note">找不到這位的 104 履歷或聊聊對話：請按「複製報到訊息」，用 LINE 或簡訊傳給新人。</p>' : ''}
    ${btns.length ? `<div class="fl-row">${btns.join('')}</div>` : ''}</section>`;
}
/* ---------- Apollo 入職資料：新人在報到連結填（hires.ap，雲端後端存）；人資在這裡補職位資料（hires.apHr）、匯出 Hire 批次匯入檔＋證件照片 ---------- */
const HL = window.HIRE_LISTS || {};
const AP_STAGES = ['offer', 'docs', 'apollo_up', 'apollo_down', 'insurance', 'done'];
const AP_REQ = {idType:'身分證件類型', idNo:'身分證件號碼', last:'姓', first:'名', gender:'性別', birth:'生日', nat:'國籍', mobile:'手機', addrReg:'戶籍地址', addrMail:'聯絡地址'};
const AP_EDU_REQ = {cat:'學歷類別', top:'是否最高學歷', school:'學校名稱', majorCat:'科系類別', major:'科系名稱', status:'就學狀態', from:'就學期間（起）', to:'就學期間（迄）'};
const AP_JOB_REQ = {co:'公司名稱', ind:'產業別', type:'職務類別', title:'職稱', from:'任職期間（起）', to:'任職期間（迄）'};
const AP_HR_REQ = {title:'職稱', empType:'身分類別', dept:'所屬單位（部門代碼）', boss:'直屬主管（工號）', region:'地區'};
/* 部門代碼（來自人員組成表 2026-10-28）：所屬單位要填代碼 */
const AP_DEPTS = [['A01', '管理部'], ['A03', '物管組'], ['A04', '生產組'], ['002', '客服'], ['005', '通路'], ['006', '電商'], ['016', '京站百貨'], ['020', '永康東橋'], ['024', '行銷部(新)'], ['036', '新光A11']];
const AP = {msg:'', msgId:'', busy:false, missing:null, hire:null};   // hire：送到 Apollo（小幫手 1.9.0）的狀態，見 apHireHTML
const apStart = h => (h.offer && isDate(h.offer.f.date) && h.offer.f.date) || (isDate(h.startDate) && h.startDate) || '';
/** 還沒填的必填（新人的、人資的分開）：規則和雲端後端 apMissing_ 相同 */
function apMiss(h){
  const ap = h.ap || {}, hr = h.apHr || {}, a = [];
  for (const [k, t] of Object.entries(AP_REQ)) if (!ap[k]) a.push(t);
  if (ap.idType && ap.idType !== '台灣身分證' && !ap.idExp) a.push('身分證件到期日');
  (ap.edu || []).forEach((e, i) => { for (const [k, t] of Object.entries(AP_EDU_REQ)) if (!e[k]) a.push(`學歷 ${i + 1}：${t}`); });
  (ap.jobs || []).forEach((e, i) => { for (const [k, t] of Object.entries(AP_JOB_REQ)) if (!e[k]) a.push(`工作經歷 ${i + 1}：${t}`); });
  (ap.certs || []).forEach((e, i) => { if (!e.name) a.push(`證照 ${i + 1}：證照名稱`); });
  const r = Object.entries(AP_HR_REQ).filter(([k]) => !hr[k]).map(([, t]) => t);
  if (!apStart(h)) r.push('報到日期（Offer 或預計報到日）');
  return {ap: h.ap ? a : ['新人還沒填入職資料'], hr: r};
}
const apMask = v => !v ? '' : canPii() ? v : maskId(v);
function apolloHTML(h){
  if (!AP_STAGES.includes(h.stage)) return '';
  const ap = h.ap, hr = h.apHr || {}, m = apMiss(h), ed = canEdit();
  const sel = (k, list, v) => `<select class="inp" id="aph-${k}" data-aph="${k}"${ed ? '' : ' disabled'}><option value="">請選擇</option>${(HL[list] || []).map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  const inp = (k, v, attrs = '') => `<input class="inp" id="aph-${k}" data-aph="${k}" value="${esc(v || '')}" ${attrs}${ed ? '' : ' disabled'}>`;
  const f = (k, label, html, req) => `<div class="f"><label for="aph-${k}">${label}${req ? ' *' : ''}</label>${html}</div>`;
  const staff = (ST.list('staff') || []).filter(x => x && x.no && x.on !== false);
  const sum = ap ? [['姓名', `${ap.last || ''}${ap.first || ''}${ap.en ? `（${ap.en}）` : ''}`], ['證件', `${ap.idType || ''} ${apMask(ap.idNo)}`], ['生日', ap.birth ? slash(ap.birth) : ''],
    ['手機', ap.mobile], ['戶籍地址', ap.addrReg], ['學歷／經歷／證照', `${(ap.edu || []).length}／${(ap.jobs || []).length}／${(ap.certs || []).length} 筆`], ['健保眷屬', `${(ap.deps || []).length} 位`]]
    .map(([k, v]) => `<div class="k">${k}</div><div>${esc(v || '—')}</div>`).join('') : '';
  const exp = h.apExp ? `已在 ${fmtTime(h.apExp.at)} 匯出${h.apExp.by ? `（${esc(h.apExp.by)}）` : ''}` : '';
  const ready = !m.ap.length && !m.hr.length;
  const others = canPii() ? [...S.hires.values()].filter(x => x.id !== h.id && AP_STAGES.includes(x.stage) && !x.apExp && !apMiss(x).ap.length && !apMiss(x).hr.length) : [];
  return `<section class="sec"><h3>Apollo 入職資料 <span class="h-count">${ready ? '可以匯出' : '還沒齊'}</span></h3>
    <p class="muted">新人在報到連結的同一頁填入職資料、拍照上傳證件（面試前填過的會先帶入）；人資在下面補職位資料，齊了就能匯出 Apollo「Hire 批次匯入」檔，證件照片一起打包。</p>
    ${ap ? `<div class="ap-sum">${sum}</div><p class="muted">新人 ${fmtTime(ap.at)} 儲存${h.onb && onbLive(h) ? `・<a href="${esc(onbLink(h))}" target="_blank" rel="noopener">打開新人填寫頁（可以幫忙修改）</a>` : ''}</p>`
      : `<p class="note">新人還沒填入職資料。${h.onb ? '報到連結已經傳了，新人填好會出現在這裡。' : '按「報到連結」的「傳報到連結（104）」，新人會在同一頁填資料、上傳證件。'}</p>`}
    ${m.ap.length && ap ? `<p class="imp-msg">新人還缺：${esc(m.ap.slice(0, 10).join('、'))}${m.ap.length > 10 ? '…' : ''}</p>` : ''}
    <h4 class="ap-h4">職位資料（人資填）</h4>
    <div class="grid2">
      ${f('title', '職稱', sel('title', 'title', hr.title), 1)}
      ${f('empType', '身分類別', sel('empType', 'empType', hr.empType), 1)}
      ${f('dept', '所屬單位（部門代碼）', inp('dept', hr.dept, 'list="aph-dl-dept" maxlength="20" placeholder="例如：020"'), 1)}
      ${f('boss', '直屬主管（工號）', inp('boss', hr.boss, 'list="aph-dl-boss" maxlength="20" placeholder="例如：P0685"'), 1)}
      ${f('region', '地區', sel('region', 'region', hr.region), 1)}
      ${f('grade', '職等', sel('grade', 'grade', hr.grade))}
      ${f('level', '職級', sel('level', 'level', hr.level))}
      ${f('compMail', '公司信箱（Apollo 登入用）', inp('compMail', hr.compMail, 'type="email" maxlength="120"'))}
      ${f('workMobile', '公務手機', inp('workMobile', hr.workMobile, 'type="tel" maxlength="20"'))}
      ${f('inDays', '承認內部年資（天）', inp('inDays', hr.inDays, 'inputmode="decimal" maxlength="6" placeholder="0"'))}
      ${f('workY', '工作年資（年）', inp('workY', hr.workY, 'inputmode="decimal" maxlength="4" placeholder="0"'))}
      ${f('proY', '專業年資（年）', inp('proY', hr.proY, 'inputmode="decimal" maxlength="4" placeholder="0"'))}
      ${f('gradeY', '承認職等年資（年）', inp('gradeY', hr.gradeY, 'inputmode="decimal" maxlength="4" placeholder="0"'))}
    </div>
    <datalist id="aph-dl-dept">${AP_DEPTS.map(([c, n]) => `<option value="${c}">${esc(n)}</option>`).join('')}</datalist>
    <datalist id="aph-dl-boss">${staff.map(x => `<option value="${esc(x.no)}">${esc(x.name)}${x.dept ? '・' + esc(x.dept) : ''}</option>`).join('')}</datalist>
    ${m.hr.length ? `<p class="muted">人資還缺：${esc(m.hr.join('、'))}</p>` : ''}
    ${exp ? `<p class="muted">${exp}</p>` : ''}
    ${AP.msg && AP.msgId === h.id ? `<p class="imp-msg${AP.err ? ' err' : ''}" role="status">${esc(AP.msg)}</p>` : ''}
    <div class="fl-row">
      ${ed ? '<button class="btn sm" type="button" data-act="ap-hr-save">儲存職位資料</button>' : ''}
      ${canPii() ? `<button class="btn sm primary" type="button" data-act="ap-export"${ready && !AP.busy ? '' : ' disabled'}>${AP.busy ? '匯出中…' : '匯出 Apollo 入職檔（含照片）'}</button>` : '<span class="muted">要有「查看證件」權限才能匯出</span>'}
      ${ready && others.length && !AP.busy ? `<button class="btn sm" type="button" data-act="ap-export-all">連同其他 ${others.length} 位一起匯出</button>` : ''}
    </div>
    ${canPii() && ready ? `<div class="fl-row"><button class="btn sm" type="button" data-act="ap-hire"${apHireBusy() || AP.busy ? ' disabled' : ''}>送到 Apollo（先檢查）</button>${others.length ? `<button class="btn sm" type="button" data-act="ap-hire-all"${apHireBusy() || AP.busy ? ' disabled' : ''}>連同其他 ${others.length} 位送 Apollo</button>` : ''}<span class="muted">要用裝了 104 小幫手 1.9.0 以上、登入 Apollo 的 Chrome；先讓 Apollo 檢查，你看過結果按「確認匯入」才會寫進 Apollo。</span></div>` : ''}
    ${apHireHTML(h)}</section>`;
}
/* ---------- 新人入職直接送 Apollo（小幫手 1.9.0，試用）----------
 * 看板 → 小幫手 { cdApollo:1, id, t:'hire', mode, file:{name, b64}, replace }：
 *   check＝把上面「匯出」的同一份 Hire 批次匯入 xlsx 上傳到 Apollo 檢查，不匯入（Apollo 留一份暫存）→ { ok, stage:'hireChecked', summary:{pending, status, busy, counts, errors:[{name,row,why}]}, result:原始 JSON, message }
 *   import＝人資看完檢查結果按「確認匯入」才送（小幫手會再讀一次，有錯、沒有暫存、還在檢查都不匯入）→ { ok, stage:'hireImported', message }
 *   status＝再看一次檢查結果；cancel＝取消 Apollo 上的暫存。失敗 { ok:false, need: pending｜slow｜errors｜nothing｜uncertain｜login｜busy…, message, steps, summary }
 * errors 是小幫手猜欄位整理的：原始 result 一定放在「詳細」給人資看；errors 有東西就不給「確認匯入」。照片 Apollo 批次匯入沒有欄位，照舊下載 zip 自己補。 */
const AP_HIRE_VER = '1.9.0';
const apHireBusy = () => !!(AP.hire && AP.hire.st === 'busy');
/** 畫面上改了職位資料還沒按儲存：先存（匯出、送 Apollo 共用） */
async function apPresave(id){
  const h = S.hires.get(id);
  if (!h || !canEdit() || !document.querySelector('[data-aph]')) return;
  const hr = apHrRead(), old = h.apHr || {};
  if (['title', 'empType', 'dept', 'boss', 'region', 'grade', 'level', 'compMail', 'workMobile', 'inDays', 'workY', 'proY', 'gradeY'].some(k => (hr[k] || '') !== (old[k] || ''))) { apHrSave(id); await ST.syncNow(); }
}
const apReady = x => AP_STAGES.includes(x.stage) && !apMiss(x).ap.length && !apMiss(x).hr.length;
function apHireProg(t){ if (AP.hire) AP.hire.prog = t; const el = document.getElementById('ap-hire-prog'); if (el) el.textContent = t; }
/** 小幫手的 hire 回應 → 畫面狀態 */
function apHireSet(r, mode){
  const H = AP.hire; if (!H) return;
  const sm = r && r.summary && typeof r.summary === 'object' ? r.summary : null;
  const base = {r, sm, result:r && typeof r.result === 'string' ? r.result.slice(0, 20000) : (H.result || ''), at:Date.now(), prog:''};
  let st;
  if (!r) st = 'err';
  else if (r.ok && (r.stage === 'hireChecked' || r.stage === 'hireStatus')) st = sm && sm.pending === false ? 'none' : sm && sm.busy ? 'slow' : 'checked';
  else if (r.ok && r.stage === 'hireImported') st = 'imported';
  else if (r.ok && r.stage === 'hireCanceled') st = 'canceled';
  else st = {pending:'pending', slow:'slow', errors:'checked', nothing:'none', uncertain:'uncertain'}[r.need] || 'err';
  Object.assign(H, base, {st, mode});
}
async function apHireCheck(id, all, replace, ids0){
  if (!canPii() || AP.busy || apHireBusy()) return;
  const keep = AP.hire && AP.hire.file && replace ? AP.hire : null;   // 取代上次的上傳：用同一份檔案
  const hid = keep ? keep.id : id;
  AP.hire = Object.assign(keep || {id:hid, ids:[], file:null, zip:null}, {st:'busy', prog:'找小幫手…', r:null, sm:null, result:''});
  AP.msg = ''; refreshDrawer();
  try {
    let p;
    try { p = await apPing(() => {}); } catch { throw AP_NOEXT(); }
    if (anVer(p.version) < anVer(AP_HIRE_VER)) throw Object.assign(new Error(`小幫手是 ${p.version || '舊版'}，要 ${AP_HIRE_VER} 以上才能把新人送到 Apollo。`), {steps:['到 chrome://extensions 把小幫手換成新版（解壓縮覆蓋資料夾）再按「重新載入」，然後重新整理看板。', '還沒換之前，可以按「匯出 Apollo 入職檔」到 Apollo 手動匯入。']});
    if (!AP.hire.file) {
      await apPresave(hid);
      const ids = ids0 && ids0.length ? ids0.slice(0, 10) : [hid].concat(all ? [...S.hires.values()].filter(x => x.id !== hid && !x.apExp && apReady(x)).map(x => x.id) : []).slice(0, 10);   // 重新上傳：同一批人（匯出過的會標 apExp）
      apHireProg('產生 Apollo 入職檔（約 30 秒）…');
      await ST.syncNow();
      const j = await AU.api('hireExport', {ids});
      if (!j.ok) {
        const miss = j.missing;
        throw new Error(miss ? `還不能送：${miss.map(x => `${x.name}（${x.miss.slice(0, 4).join('、')}${x.miss.length > 4 ? '…' : ''}）`).join('；')}` : (j.message || '產生 Apollo 入職檔失敗'));
      }
      const JSZip = await loadJSZip(), zip = await JSZip.loadAsync(j.data, {base64:true});
      const f = Object.values(zip.files).find(x => !x.dir && /\.xlsx$/i.test(x.name) && !/\//.test(x.name)) || Object.values(zip.files).find(x => !x.dir && /\.xlsx$/i.test(x.name));
      if (!f) throw new Error('入職檔裡找不到 Excel，請再試一次');
      AP.hire.file = {name:f.name.split('/').pop(), b64:await f.async('base64')};
      AP.hire.zip = {data:j.data, name:j.name, photos:Number(j.photos) || 0};
      AP.hire.ids = ids; AP.hire.n = Number(j.n) || ids.length;
      ST.syncNow();
    }
    apHireProg(replace ? '小幫手取消 Apollo 上次的上傳、重新上傳檢查…' : '小幫手上傳到 Apollo 檢查（不會匯入）…');
    const r = await apHelper({t:'hire', mode:'check', file:AP.hire.file, replace:!!replace}, 4 * 60000, apHireProg).catch(() => ({ok:false, need:'slow', message:'小幫手 4 分鐘沒有回應。', steps:['按「再看一次檢查結果」看 Apollo 檢查好了沒有。']}));
    apHireSet(r, 'check');
  } catch (e) {
    Object.assign(AP.hire, {st:'err', r:{ok:false, message:e.message || '沒有完成', steps:e.steps || []}, prog:''});
  }
  refreshDrawer();
}
async function apHireDo(mode){
  const H = AP.hire;
  if (!canPii() || !H || apHireBusy()) return;
  if (mode === 'import' && !(H.st === 'checked' && apHireOk(H))) return;
  const prog = {import:'小幫手再讀一次 Apollo 的檢查結果，沒有錯才匯入…', status:'小幫手在 Apollo 看檢查結果…', cancel:'小幫手取消 Apollo 上的暫存…'}[mode];
  Object.assign(H, {st:'busy', prog}); refreshDrawer();
  let r;
  try { r = await apHelper({t:'hire', mode}, (mode === 'import' ? 5 : 3) * 60000, apHireProg); }
  catch { r = mode === 'import' ? {ok:false, need:'uncertain', message:'小幫手 5 分鐘沒有回應，不確定有沒有匯入。', steps:['到 Apollo Foundation → Hire 的「未報到」看這幾位有沒有進去。', '沒有的話按「再看一次檢查結果」。']} : {ok:false, message:'小幫手沒有回應', steps:['看一下小幫手打開的 Apollo 分頁停在哪裡，再按一次。']}; }
  apHireSet(r, mode);
  if (H.st === 'imported') toast('已匯入 Apollo，人員在 Hire 的「未報到」');
  refreshDrawer();
}
const apHireOk = H => !!H.sm && !(Array.isArray(H.sm.errors) && H.sm.errors.length) && !H.sm.busy && !(H.r && H.r.need === 'errors');
const AP_CNT = [[/^total/i, '總筆數'], [/success|valid(?!.*in)|pass|ok/i, '可以匯入'], [/error|fail|invalid|wrong/i, '有錯'], [/warn/i, '警告'], [/new|insert|add/i, '新增'], [/update|modify/i, '更新'], [/dup|repeat/i, '重複']];
function apCounts(c){
  if (!c || typeof c !== 'object') return '';
  return Object.entries(c).filter(([, v]) => typeof v === 'number' || /^\d+$/.test(String(v))).slice(0, 12).map(([k, v]) => { const m = AP_CNT.find(([re]) => re.test(k)); return `${m ? m[1] : esc(k)} ${Number(v)}`; }).join('、');
}
function apHireHTML(h){
  const H = AP.hire;
  if (!H || H.id !== h.id) return '';
  const sm = H.sm || {}, r = H.r || {}, errs = Array.isArray(sm.errors) ? sm.errors : [], cnt = apCounts(sm.counts);
  const x = H.st === 'busy' ? '' : `<button class="btn icon" type="button" data-act="ap-hire-x" aria-label="關閉送到 Apollo">✕</button>`;
  const who = H.n ? `（${H.n} 位）` : '';
  const raw = H.result ? `<details class="ap-raw"><summary>詳細：Apollo 原始檢查結果</summary><p class="muted">上面的整理是照猜的欄位做的；和這裡或 Apollo 畫面不一樣時，以 Apollo 為準。</p><pre>${esc(H.result)}</pre></details>` : '';
  const steps = Array.isArray(r.steps) && r.steps.length ? `<ol>${r.steps.map(t => `<li>${esc(t)}</li>`).join('')}</ol>` : '';
  const zip = H.zip ? `<button class="btn sm" type="button" data-act="ap-hire-zip">下載入職檔＋證件照片 zip（${H.zip.photos} 個證件檔）</button>` : '';
  const box = (cls, inner) => `<div class="ap-hire${cls ? ' ' + cls : ''}" role="region" aria-label="送到 Apollo">${x}<h4 class="ap-h4">送到 Apollo${who}</h4>${inner}</div>`;
  const btns = b => `<div class="fl-row">${b.filter(Boolean).join('')}</div>`;
  const bt = (act, label, pri) => `<button class="btn sm${pri ? ' primary' : ''}" type="button" data-act="${act}">${label}</button>`;
  switch (H.st) {
    case 'busy': return box('', `<p role="status" aria-live="polite"><b>處理中：</b><span id="ap-hire-prog">${esc(H.prog || '')}</span></p><p class="muted">請不要關掉這個頁面和小幫手打開的 Apollo 分頁。</p>`);
    case 'checked':
      if (!apHireOk(H)) return box('need', `<p role="status"><b>Apollo 檢查出${errs.length ? ` ${errs.length} 個` : ''}錯誤，這次不能匯入。</b>${cnt ? `（${cnt}）` : ''}</p>${errs.length ? `<ul>${errs.slice(0, 50).map(e => `<li><b>${esc(e.name || '')}</b>${e.row ? `（第 ${esc(e.row)} 列）` : ''}：${esc(e.why || '')}</li>`).join('')}</ul>` : `<p>${esc(r.message || '')}</p>`}<p class="muted">到這位新人的入職資料改好、儲存後，按「改好了，重新上傳檢查」（會取代 Apollo 上這次的上傳）。</p>${raw}${btns([bt('ap-hire-recheck', '改好了，重新上傳檢查', true), bt('ap-hire-cancel', '取消這次上傳')])}`);
      return box('', `<p role="status"><b>Apollo 檢查完成，沒有錯誤。</b>${cnt ? `（${cnt}）` : ''}</p>${r.message ? `<p class="muted">${esc(r.message)}</p>` : ''}<p>按「確認匯入 Apollo」才會寫進 Apollo（人員會出現在 Foundation → Hire 的「未報到」）。不要匯入的話按「取消這次上傳」。</p>${raw}${btns([bt('ap-hire-import', '確認匯入 Apollo', true), bt('ap-hire-cancel', '取消這次上傳')])}`);
    case 'pending': return box('need', `<p role="status"><b>Apollo 上已經有一份還沒處理的批次匯入上傳。</b>${cnt ? `（${cnt}）` : ''}</p><p>可能是上次從看板送的，或有人直接在 Apollo 上傳的。按「取代上次的上傳」會先取消那一份，再上傳這次的檢查。</p>${raw}${btns([bt('ap-hire-replace', '取代上次的上傳', true), bt('ap-hire-x', '先不要')])}`);
    case 'slow': return box('', `<p role="status"><b>Apollo 還在檢查</b>（超過 2 分鐘）。</p><p class="muted">過一下再按「再看一次檢查結果」。</p>${raw}${btns([bt('ap-hire-status', '再看一次檢查結果', true), bt('ap-hire-cancel', '取消這次上傳')])}`);
    case 'none': return box('', `<p role="status"><b>Apollo 上沒有這次的上傳</b>（可能已經取消或匯入過了）。</p>${r.message ? `<p class="muted">${esc(r.message)}</p>` : ''}${btns([bt('ap-hire-recheck', '重新上傳檢查', true)])}`);
    case 'imported': return box('ok', `<p role="status"><b>✓ ${esc(r.message || '已匯入 Apollo')}</b></p><p>人員在 Apollo Foundation → Hire 的「未報到」，請到 Apollo 確認後辦報到。Apollo 批次匯入沒有照片欄位：證件照片請下載 zip，到 Apollo 自己補。</p>${btns([zip])}`);
    case 'canceled': return box('', `<p role="status"><b>已取消這次上傳</b>，Apollo 上的暫存刪掉了，沒有匯入。</p>`);
    case 'uncertain': return box('need', `<p role="status"><b>${esc(r.message || '連線中斷，不確定有沒有匯入。')}</b></p>${steps || '<ol><li>到 Apollo Foundation → Hire 的「未報到」看這幾位有沒有進去。</li></ol>'}${btns([bt('ap-hire-status', '再看一次檢查結果')])}`);
    default: return box('need', `<p role="status"><b>${esc(r.message || '沒有完成')}</b></p>${steps}${raw}${btns([bt(H.file ? 'ap-hire-recheck' : 'ap-hire', '再試一次')])}`);
  }
}
function apHrRead(){
  const hr = {};
  document.querySelectorAll('[data-aph]').forEach(el => { const v = String(el.value || '').trim(); if (v) hr[el.dataset.aph] = v; });
  return hr;
}
function apHrSave(id){
  const h = S.hires.get(id); if (!h || !canEdit()) return;
  const hr = apHrRead();
  for (const k of ['inDays', 'workY', 'proY', 'gradeY']) if (hr[k] && !/^\d+(\.\d+)?$/.test(hr[k])) { AP.msg = '年資請填數字（例如 0、1.5）'; AP.err = true; AP.msgId = id; refreshDrawer(); return; }
  saveHire(id, r => { r.apHr = Object.assign({}, hr, {at:Date.now(), by:myName()}); });
  pullFromStore(); AP.msg = '已儲存職位資料'; AP.err = false; AP.msgId = id; refreshDrawer();
}
function apHireZip(){
  const z = AP.hire && AP.hire.zip; if (!z) return;
  const bin = atob(z.data), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([arr], {type:'application/zip'})), a = document.createElement('a');
  a.href = url; a.download = z.name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
async function apExport(id, all){
  const h = S.hires.get(id); if (!h || !canPii() || AP.busy) return;
  await apPresave(id);
  const ids = [id].concat(all ? [...S.hires.values()].filter(x => x.id !== id && AP_STAGES.includes(x.stage) && !x.apExp && !apMiss(x).ap.length && !apMiss(x).hr.length).map(x => x.id) : []).slice(0, 10);
  AP.busy = true; AP.msg = '正在產生 Apollo 檔、打包證件照片（約 30 秒）…'; AP.err = false; AP.msgId = id; refreshDrawer();
  try {
    await ST.syncNow();
    const j = await AU.api('hireExport', {ids});
    if (!j.ok) throw Object.assign(new Error(j.message || '匯出失敗'), {j});
    const bin = atob(j.data), arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([arr], {type:'application/zip'})), a = document.createElement('a');
    a.href = url; a.download = j.name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    AP.msg = `已下載 ${j.name}（${j.n} 位、${j.photos} 個證件檔）。解壓縮後把 xlsx 匯入 Apollo「Hire 批次匯入」，照片在「照片」資料夾。`;
    ST.syncNow();
  } catch (e) {
    const miss = e.j && e.j.missing;
    AP.msg = miss ? `還不能匯出：${miss.map(x => `${x.name}（${x.miss.slice(0, 4).join('、')}${x.miss.length > 4 ? '…' : ''}）`).join('；')}` : (e.message || '匯出失敗，請再試一次');
    AP.err = true;
  }
  AP.busy = false; refreshDrawer();
}
/* ---------- 勞健保加保申報檔（勞保局「批次加保」三合一／二合一）：人資在這裡填月薪資、健保投保金額，匯出 xlsx 到勞保局 e 化服務系統上傳 ---------- */
const INS_GRP = [['1', '台北業務組'], ['2', '北區業務組'], ['3', '中區業務組'], ['4', '南區業務組'], ['5', '高屏業務組'], ['6', '東區業務組']];
const INS_SP = [['', '一般（不是特殊身分）'], ['1', '部分工時人員'], ['2', '職業工會低收入戶'], ['3', '董事（實際從事勞動）'], ['4', '受委任工作者（如委任經理人）'], ['5', '雇主（單位負責人）'], ['6', '上岸候船'],
  ['7', '庇護性身心障礙就業者'], ['8', '部分工時及庇護性身心障礙就業者'], ['A', '公法救助及部分工時人員'], ['B', '公法救助'], ['S', '建教生及部分工時人員'], ['T', '建教生']];
const INS_FR = [['auto', '依國籍自動判斷'], ['', '本國籍'], ['Y', '外籍'], ['1', '外籍配偶（含港澳配偶）'], ['2', '大陸配偶'], ['L', '永居外專']];
const INS_CT = [['auto', '自動（本國強制提繳）'], ['1', '強制提繳對象'], ['2', '自願提繳對象'], ['3', '雇主自願提繳'], ['', '不提繳勞退']];
const INS_OCC = [['', '一般（勞保＋就保）'], ['1', '僅參加災保：已領勞保老年給付'], ['2', '僅參加災保：未領老年給付且年逾 65 歲']];
const INS = {msg:'', msgId:'', err:false, busy:false, coEdit:false};
const insCo = () => { const c = (ST.get('tpl', '_cfg') || {}).ins; return c && typeof c === 'object' ? c : {}; };
const offerWage = h => { const m = String((h.offer && h.offer.f.pay) || '').replace(/,/g, '').match(/月薪\D{0,4}(\d{4,6})/); return m ? m[1] : ''; };
const insForeign = h => { const i = h.ins || {}; return typeof i.foreign === 'string' ? i.foreign : (h.ap && h.ap.nat && h.ap.nat !== '台灣' ? 'Y' : ''); };
/** 健保眷屬（新人在報到連結填 h.ap.deps）還缺什麼：規則和雲端後端 apDepMissing_ 相同 */
const DEP_ADULT = /^(子女|孫子女|外孫子女)$/;
const ageOn = (b, on) => { if (!isDate(b || '') || !isDate(on || '')) return 0; const y = +on.slice(0, 4) - +b.slice(0, 4); return on.slice(5) < b.slice(5) ? y - 1 : y; };
function depMiss(h){
  const on = apStart(h) || today(), m = [];
  ((h.ap && h.ap.deps) || []).forEach((d, i) => {
    const p = `眷屬 ${i + 1}：`;
    for (const [k, t] of [['rel', '稱謂'], ['name', '姓名'], ['idNo', '身分證號'], ['birth', '生日']]) if (!d[k]) m.push(p + t);
    if (d.idNo && !/^[A-Z][12]\d{8}$/.test(d.idNo)) m.push(p + '身分證號格式不對（限本國籍）');
    if (DEP_ADULT.test(d.rel || '') && ageOn(d.birth, on) >= 20 && !d.why) m.push(p + '滿 20 歲的加保原因');
  });
  return m;
}
/** 還缺什麼：規則和雲端後端 insMissing_ 相同 */
function insMiss(h){
  const co = insCo(), ap = h.ap || {}, i = h.ins || {}, t = i.type === '2' ? '2' : '3', m = [];
  if (!/^\d{8}$/.test(co.no || '')) m.push('公司保險證號（8 位數字）');
  if (!/^[A-Z]$/.test(String(co.chk || '').toUpperCase())) m.push('保險證號檢查碼');
  if (t === '3' && !/^\d{9}$/.test(co.nhi || '')) m.push('健保投保單位代號（9 位數字）');
  if (t === '3' && !/^[1-6]$/.test(co.grp || '')) m.push('健保業務組別');
  if (!ap.idNo) m.push('身分證號');
  if (!(ap.last || ap.first || ap.en)) m.push('姓名');
  if (!isDate(ap.birth || '')) m.push('生日');
  if (!/^\d+$/.test(String(i.wage || ''))) m.push('月薪資總額');
  if (t === '3' && !/^\d+$/.test(String(i.nhi || ''))) m.push('健保投保金額');
  if (t === '3' && insForeign(h)) m.push('外籍同仁要用二合一（健保另外向健保署申報）');
  if (!apStart(h)) m.push('報到日期');
  if (t === '3') m.push(...depMiss(h));   // 三合一連健保眷屬一起加保
  return m;
}
function insHTML(h){
  if (!AP_STAGES.includes(h.stage) || h.stage === 'offer') return '';
  const co = insCo(), i = h.ins || {}, ed = canEdit(), t = i.type === '2' ? '2' : '3', miss = insMiss(h), deps = (h.ap && h.ap.deps) || [];
  const opt = (list, v) => list.map(([k, n]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(n)}</option>`).join('');
  const sel = (k, list, v) => `<select class="inp" id="ins-${k}" data-ins="${k}"${ed ? '' : ' disabled'}>${opt(list, v)}</select>`;
  const inp = (k, v, attrs = '') => `<input class="inp" id="ins-${k}" data-ins="${k}" value="${esc(v || '')}" ${attrs}${ed ? '' : ' disabled'}>`;
  const f = (k, label, html, req) => `<div class="f"><label for="ins-${k}">${label}${req ? ' *' : ''}</label>${html}</div>`;
  const coOk = /^\d{8}$/.test(co.no || '') && /^[A-Za-z]$/.test(co.chk || '') && /^\d{9}$/.test(co.nhi || '') && /^[1-6]$/.test(co.grp || '');
  const coForm = INS.coEdit || !coOk ? `<div class="grid2">
      ${f('co-no', '保險證號（8 位數字）', `<input class="inp" id="ins-co-no" data-insco="no" value="${esc(co.no || '')}" inputmode="numeric" maxlength="8"${ed ? '' : ' disabled'}>`, 1)}
      ${f('co-chk', '保險證號檢查碼（第 9 碼英文）', `<input class="inp" id="ins-co-chk" data-insco="chk" value="${esc(co.chk || '')}" maxlength="1"${ed ? '' : ' disabled'}>`, 1)}
      ${f('co-nhi', '健保投保單位代號（9 位數字）', `<input class="inp" id="ins-co-nhi" data-insco="nhi" value="${esc(co.nhi || '')}" inputmode="numeric" maxlength="9"${ed ? '' : ' disabled'}>`, 1)}
      ${f('co-grp', '健保業務組別', `<select class="inp" id="ins-co-grp" data-insco="grp"${ed ? '' : ' disabled'}><option value="">請選擇</option>${opt(INS_GRP, co.grp || '')}</select>`, 1)}
    </div>${ed ? '<div class="fl-row"><button class="btn sm" type="button" data-act="ins-co-save">儲存公司投保資料</button></div>' : ''}`
    : `<p class="muted">公司：保險證號 ${esc(co.no)}${esc(String(co.chk).toUpperCase())}・健保投保單位 ${esc(co.nhi)}・${esc((INS_GRP.find(g => g[0] === co.grp) || [])[1] || '')}${ed ? ' <button class="link" type="button" data-act="ins-co-edit">修改</button>' : ''}</p>`;
  const wage = i.wage || offerWage(h);
  const ex = h.insExp ? `<p class="muted">已在 ${fmtTime(h.insExp.at)} 匯出加保檔${h.insExp.by ? `（${esc(h.insExp.by)}）` : ''}</p>` : '';
  const others = canPii() ? [...S.hires.values()].filter(x => x.id !== h.id && AP_STAGES.includes(x.stage) && x.stage !== 'offer' && !x.insExp && x.ins && !insMiss(x).length) : [];
  return `<section class="sec"><h3>勞健保加保 <span class="h-count">${miss.length ? '還沒齊' : '可以匯出'}</span></h3>
    <p class="muted">匯出勞保局 e 化服務系統的「批次加保」檔（xlsx），到「批次申報」上傳。一般同仁用三合一（勞保／就保／災保／勞退／健保）；健保在別處保的兼職、外籍同仁用二合一（勞保／就保／災保／勞退）。</p>
    ${coForm}
    <div class="grid2">
      ${f('type', '加保格式', sel('type', [['3', '三合一（含健保）'], ['2', '二合一（不含健保）']], t), 1)}
      ${f('wage', '月薪資總額', inp('wage', wage, 'inputmode="numeric" maxlength="7" placeholder="例如：32000"'), 1)}
      ${t === '3' ? f('nhi', '健保投保金額', inp('nhi', i.nhi || '', 'inputmode="numeric" maxlength="7" placeholder="照健保投保金額分級表"'), 1) : ''}
      ${f('special', '特殊身分別', sel('special', INS_SP, i.special || ''))}
      ${f('foreign', '外籍別', sel('foreign', INS_FR, typeof i.foreign === 'string' ? i.foreign : 'auto'))}
      ${f('contrib', '勞退提繳身分', sel('contrib', INS_CT, typeof i.contrib === 'string' ? i.contrib : 'auto'))}
      ${f('rate', '雇主提繳率（%）', inp('rate', i.rate || '6', 'inputmode="decimal" maxlength="3"'))}
      ${f('occ', '僅參加災保條件', sel('occ', INS_OCC, i.occ || ''))}
    </div>
    <p class="muted">勞退自願提繳率（新人在報到連結選）：${h.ap && h.ap.selfRate ? esc(h.ap.selfRate) + '%' : '還沒選（當 0%）'}。月薪資總額未達基本工資的部分工時人員，特殊身分別請選「部分工時人員」。</p>
    ${deps.length ? `<p class="muted" id="ins-deps">健保眷屬（新人在報到連結填）：${esc(deps.map(d => `${d.rel || '稱謂？'} ${d.name || '姓名？'}`).join('、'))}。${t === '3' ? '匯出三合一會一起加健保（眷屬一人一列）。' : '二合一不含健保，眷屬的健保要另外申報。'}</p>`
      : '<p class="muted" id="ins-deps">健保眷屬：新人沒有填。有家人要一起在公司加健保的話，請新人在報到連結的「健保眷屬」填。</p>'}
    ${miss.length ? `<p class="muted">還缺：${esc(miss.join('、'))}</p>` : ''}
    ${ex}
    ${INS.msg && INS.msgId === h.id ? `<p class="imp-msg${INS.err ? ' err' : ''}" role="status">${esc(INS.msg)}</p>` : ''}
    <div class="fl-row">
      ${ed ? '<button class="btn sm" type="button" data-act="ins-save">儲存勞健保資料</button>' : ''}
      ${canPii() ? `<button class="btn sm primary" type="button" data-act="ins-export"${!miss.length && !INS.busy ? '' : ' disabled'}>${INS.busy ? '匯出中…' : '匯出加保檔'}</button>` : '<span class="muted">要有「查看證件」權限才能匯出</span>'}
      ${!miss.length && others.length && !INS.busy ? `<button class="btn sm" type="button" data-act="ins-export-all">連同其他 ${others.length} 位一起匯出</button>` : ''}
    </div></section>`;
}
function insRead(){
  const i = {};
  document.querySelectorAll('[data-ins]').forEach(el => { const k = el.dataset.ins, v = String(el.value || '').trim(); if ((k === 'foreign' || k === 'contrib') && v === 'auto') return; if (v || k === 'foreign' || k === 'contrib' || k === 'special' || k === 'occ') i[k] = v; });
  return i;
}
function insSave(id, quiet){
  const h = S.hires.get(id); if (!h || !canEdit()) return false;
  const i = insRead();
  if (i.rate && !/^\d+(\.\d+)?$/.test(i.rate)) { INS.msg = '雇主提繳率請填數字（例如 6）'; INS.err = true; INS.msgId = id; refreshDrawer(); return false; }
  saveHire(id, r => { r.ins = Object.assign({}, i, {at:Date.now(), by:myName()}); });
  pullFromStore(); if (!quiet) { INS.msg = '已儲存勞健保資料'; INS.err = false; INS.msgId = id; } refreshDrawer();
  return true;
}
function insCoSave(id){
  if (!canEdit()) return;
  const v = k => String((document.querySelector(`[data-insco="${k}"]`) || {}).value || '').trim();
  const c = {no:v('no'), chk:v('chk').toUpperCase(), nhi:v('nhi'), grp:v('grp')};
  const bad = !/^\d{8}$/.test(c.no) ? '保險證號要 8 位數字' : !/^[A-Z]$/.test(c.chk) ? '檢查碼是 1 個英文字母' : !/^\d{9}$/.test(c.nhi) ? '健保投保單位代號要 9 位數字' : !c.grp ? '請選健保業務組別' : '';
  if (bad) { INS.msg = bad; INS.err = true; INS.msgId = id; refreshDrawer(); return; }
  const cur = ST.get('tpl', '_cfg');
  ST.save('tpl', Object.assign(cur ? JSON.parse(JSON.stringify(cur)) : {id:'_cfg'}, {ins: Object.assign({}, c, {at:Date.now(), by:myName()}), updatedAt:Date.now(), updatedBy:myName()}));
  INS.coEdit = false; INS.msg = '已儲存公司投保資料（之後每個人都會用這份）'; INS.err = false; INS.msgId = id; pullFromStore(); refreshDrawer();
}
async function insExport(id, all){
  const h = S.hires.get(id); if (!h || !canPii() || INS.busy) return;
  if (canEdit() && document.querySelector('[data-ins]') && !insSave(id, true)) return;
  const ids = [id].concat(all ? [...S.hires.values()].filter(x => x.id !== id && AP_STAGES.includes(x.stage) && x.stage !== 'offer' && !x.insExp && x.ins && !insMiss(x).length).map(x => x.id) : []).slice(0, 30);
  INS.busy = true; INS.msg = '正在產生勞保局加保檔（約 20 秒）…'; INS.err = false; INS.msgId = id; refreshDrawer();
  try {
    await ST.syncNow();
    const j = await AU.api('insExport', {ids});
    if (!j.ok) throw Object.assign(new Error(j.message || '匯出失敗'), {j});
    const bin = atob(j.data), arr = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
    const url = URL.createObjectURL(new Blob([arr], {type:j.mime})), a = document.createElement('a');
    a.href = url; a.download = j.name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    INS.msg = `已下載 ${j.name}（三合一 ${j.three} 位、二合一 ${j.two} 位${j.deps ? `、健保眷屬 ${j.deps} 位` : ''}）。到勞保局 e 化服務系統「批次申報」上傳，三合一、二合一要分開上傳。`;
    ST.syncNow();
  } catch (e) {
    const miss = e.j && e.j.missing;
    INS.msg = miss ? `還不能匯出：${miss.map(x => `${x.name}（${x.miss.slice(0, 4).join('、')}${x.miss.length > 4 ? '…' : ''}）`).join('；')}` : (e.message || '匯出失敗，請再試一次');
    INS.err = true;
  }
  INS.busy = false; refreshDrawer();
}
/* ---------- Offer 錄取通知書：看板填好排隊，hr@ 的履歷篩選程式約 5 分鐘內用部門範本產生 PDF、用 hr@ 寄出，PDF 傳回看板 ---------- */
const OFFER_FORMAL = true;    // 2026-11-26 測試成功後打開：可以正式寄給新人（寄出前再確認一次），寄出後可用 104 聊聊通知
const OFFER_DEPTS = [['直營部', '直營部（門市部範本）'], ['生產部', '生產部'], ['物管部', '物管部']];
const OFFER_NO_TPL = ['管理部', '通路部', '電商部'];
const OFFER_TITLES = ['甜點專櫃服務員', '包裝出貨人員', '行政人員', '生產廚務助理'];
const OFFER_TIMES = ['09:30', '10:00', '11:00', '14:00'];
const OFFER_PLACES = ['台南市永康區自強路32號', '新光西門', '永康東橋', '新光A11', '京站'];
const OFFER_KEYS = ['sal', 'email', 'dept', 'title', 'date', 'time', 'pay', 'place', 'boss'];
const OF = {drafts:{}, err:'', errId:'', confirmId:'', confirmTo:''};
function normOffer(d){
  d = obj(d);
  const f = obj(d.f), s = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  const out = {f:{sal:s(f.sal, 10), email:s(f.email, 120), dept:s(f.dept, 20), title:s(f.title, 40), date: isDate(f.date) ? f.date : '', time:s(f.time, 20), pay:s(f.pay, 60), place:s(f.place, 80), boss:s(f.boss, 30)},
    st: ['queued', 'working', 'done', 'failed', 'canceled'].includes(d.st) ? d.st : '', msg:s(d.msg, 300), to:s(d.to, 120),
    sentAt: Number(d.sentAt) || 0, sentMode: d.sentMode === 'formal' ? 'formal' : d.sentMode === 'test' ? 'test' : '',
    pdf: d.pdf && validFileId(d.pdf.id) ? {id:d.pdf.id, at:Number(d.pdf.at) || 0} : null};
  const r = obj(d.req);
  out.req = r.id ? {id:String(r.id), mode: r.mode === 'formal' ? 'formal' : 'test', at:Number(r.at) || 0, by:s(r.by, 40)} : null;
  return out;
}
/** 欄位預設值：還沒送出的修改 → 已存的 Offer 資料 → 人事資料表（性別、Email）→ 看板（應徵職位、預計報到日）→ 管理頁報到預設值 */
function offerVals(h){
  const d = OF.drafts[h.id], f = h.offer ? h.offer.f : null, F = h.form || {};
  const def = {sal: /女/.test(F.gender || '') ? '小姐' : /男/.test(F.gender || '') ? '先生' : '', email: F.email || F.email2 || '', dept:'',
    title: OFFER_TITLES.find(t => (h.position || '').includes(t)) || (h.position || '').replace(/【[^】]*】/g, '').split(/[_＿(（<＜]/)[0].trim().slice(0, 40),
    date: planStart(h) || '', time: S.cfg.reportTime || '', pay:'', place: S.cfg.reportPlace || S.cfg.place || '', boss:''};
  const out = {};
  for (const k of OFFER_KEYS) out[k] = d && k in d ? d[k] : f && f[k] ? f[k] : def[k];
  return out;
}
function offerStatus(o){
  if (!o || !o.st) return '';
  const where = o.req && o.req.mode === 'formal' ? '寄給新人' : '測試寄到 hr@';
  if (o.st === 'queued') return `排隊中：hr@ 的履歷篩選程式約 5 分鐘內產生 PDF 並${where}`;
  if (o.st === 'working') return `產生中：hr@ 的履歷篩選程式正在產生 PDF 並${where}`;
  if (o.st === 'done') return `${o.sentMode === 'formal' ? 'Offer' : '測試信'}已在 ${fmtTime(o.sentAt)} 寄到 ${o.to || '—'}`;
  if (o.st === 'failed') return `沒有寄出：${o.msg || '原因不明'}`;
  if (o.st === 'canceled') return '已取消排隊';
  return '';
}
function offerHTML(h){
  if (!['confirm', 'offer', 'docs'].includes(h.stage)) return '';
  const o = h.offer, v = offerVals(h), ed = canEdit() && h.stage !== 'docs', busy = !!o && ['queued', 'working'].includes(o.st);
  const dis = ed && !busy ? '' : ' disabled';
  const inp = (k, label, attrs = '') => `<div class="f"><label for="of-${k}">${label}</label><input class="inp" id="of-${k}" data-of="${k}" value="${esc(v[k])}" ${attrs}${dis}></div>`;
  const deptOpts = '<option value="">請選擇</option>' + OFFER_DEPTS.map(([k, t]) => `<option value="${k}"${v.dept === k ? ' selected' : ''}>${esc(t)}</option>`).join('')
    + OFFER_NO_TPL.map(k => `<option value="${k}" disabled>${k}（還沒有範本）</option>`).join('');
  const st = offerStatus(o), cls = !o ? '' : o.st === 'failed' ? ' err' : '';
  let pdf = '';
  if (o && o.pdf) {
    if (!canPii()) pdf = '<span class="muted">已產生 PDF（需要「查看證件」權限才能看）</span>';
    else { const p = PH.get(o.pdf.id); pdf = p && p.state === 'ok' ? `<button class="btn sm" type="button" data-act="pdf" data-fid="${esc(o.pdf.id)}">打開 Offer PDF</button>` : p && p.state === 'loading' ? '<span class="muted">讀取 PDF 中…</span>' : `<button class="btn sm" type="button" data-act="offer-pdf" data-fid="${esc(o.pdf.id)}">看 Offer PDF</button>`; }
  }
  const ask = ed && !busy && OF.confirmId === h.id;
  const btns = !ed ? [] : busy ? (o.st === 'queued' ? ['<button class="btn sm ghost" type="button" data-act="offer-cancel">取消排隊</button>'] : [])
    : ask ? [`<span class="confirm-q" style="width:auto">確定把 Offer 正式寄給 ${esc(OF.confirmTo)}？寄出後無法收回。</span>`, '<button class="btn sm danger-solid" type="button" data-act="offer-formal-yes">確定寄出</button>', '<button class="btn sm ghost" type="button" data-act="offer-formal-no">不要</button>']
    : [
    OFFER_FORMAL ? `<button class="btn sm primary" type="button" data-act="offer-formal">${o && o.st === 'done' && o.sentMode === 'formal' ? '重新寄給新人' : '正式寄給新人'}</button>` : '',
    `<button class="btn sm${OFFER_FORMAL ? '' : ' primary'}" type="button" data-act="offer-test">${o && o.st === 'done' ? '重新產生（測試寄到 hr@）' : '產生 Offer（測試寄到 hr@）'}</button>`].filter(Boolean);
  const x = OFFER_FORMAL && o && o.st === 'done' && o.sentMode === 'formal' && canEdit() ? hire104(h) : null;
  if (x && (x.ch || is104(x.cv))) btns.push('<button class="btn sm" type="button" data-act="offer-chat">用 104 通知新人</button>');
  return `<section class="sec"><h3>Offer 錄取通知書 <span class="h-count">${OFFER_FORMAL ? '' : '測試模式'}</span></h3>
    <p class="muted">填好後按「產生 Offer」：hr@ 的履歷篩選程式約 5 分鐘內用部門的 Google 文件範本產生 PDF、用 hr@ 寄出，PDF 會傳回這裡。${OFFER_FORMAL ? '「正式寄給新人」寄到上面填的 Email（寄出前會再確認一次），寄出後可以按「用 104 通知新人」；想先看 PDF 可以按「測試寄到 hr@」。' : '目前是測試模式：信寄到 hr@cheeseduke.com.tw（標題有［測試］），不會寄給新人，也不會傳 104 聊聊。'}</p>
    <div class="grid2">
      <div class="f"><label for="of-sal">稱謂</label><select class="inp" id="of-sal" data-of="sal"${dis}><option value="">請選擇</option>${['小姐', '先生'].map(x => `<option${v.sal === x ? ' selected' : ''}>${x}</option>`).join('')}</select></div>
      ${inp('email', 'Email', 'type="email" maxlength="120"')}
      <div class="f"><label for="of-dept">報到部門</label><select class="inp" id="of-dept" data-of="dept"${dis}>${deptOpts}</select></div>
      ${inp('title', 'Offer 職稱', 'list="of-titles" maxlength="40"')}
      ${inp('date', '報到日期', 'type="date"')}
      ${inp('time', '報到時間', 'list="of-times" maxlength="20" placeholder="例如：09:30"')}
      ${inp('pay', '薪資', 'maxlength="60" placeholder="例如：時薪 200 元、月薪 32,000 元"')}
      ${inp('place', '報到地點', 'list="of-places" maxlength="80"')}
      ${inp('boss', '報到主管', 'maxlength="30"')}
    </div>
    <datalist id="of-titles">${OFFER_TITLES.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
    <datalist id="of-times">${OFFER_TIMES.map(t => `<option value="${t}">`).join('')}</datalist>
    <datalist id="of-places">${OFFER_PLACES.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
    ${st ? `<p class="imp-msg${cls}" role="status">${esc(st)}</p>` : ''}
    ${OF.err && OF.errId === h.id ? `<p class="imp-msg err" role="alert">${esc(OF.err)}</p>` : ''}
    ${btns.length || pdf ? `<div class="fl-row">${btns.join('')}${pdf}</div>` : ''}
  </section>`;
}
function offerRead(){
  const f = {};
  for (const k of OFFER_KEYS) { const el = $('#of-' + k); f[k] = el ? String(el.value || '').trim() : ''; }
  return f;
}
function offerQueue(id, mode, confirmed){
  const h = S.hires.get(id); if (!h || !canEdit()) return;
  const f = offerRead(), miss = [];
  const L = {sal:'稱謂', email:'Email', dept:'報到部門', title:'Offer 職稱', date:'報到日期', time:'報到時間', pay:'薪資', place:'報到地點', boss:'報到主管'};
  for (const k of OFFER_KEYS) if (!f[k]) miss.push(L[k]);
  OF.errId = id;
  if (miss.length) { OF.err = `還沒填：${miss.join('、')}`; refreshDrawer(); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) { OF.err = 'Email 格式不對'; refreshDrawer(); return; }
  if (!OFFER_DEPTS.some(([k]) => k === f.dept)) { OF.err = `「${f.dept}」還沒有 Offer 範本`; refreshDrawer(); return; }
  OF.err = '';
  if (mode === 'formal' && !confirmed) { OF.confirmId = id; OF.confirmTo = f.email; OF.drafts[id] = Object.assign({}, OF.drafts[id], f); refreshDrawer(); return; }
  OF.confirmId = '';
  saveHire(id, r => { const old = obj(r.offer); r.offer = {f, req:{id: rid('of'), mode, at:Date.now(), by:myName()}, st:'queued', tries:0, pdf: old.pdf || null}; if (!r.startDate) r.startDate = f.date; });
  delete OF.drafts[id];
  pullFromStore(); refreshDrawer();
  toast(mode === 'formal' ? '已排入：約 5 分鐘內由 hr@ 寄給新人' : '已排入：約 5 分鐘內由 hr@ 產生 Offer，測試寄到 hr@cheeseduke.com.tw');
}
/** Offer 寄出後用 104 聊聊通知新人：用自己的範本 tpl-offer-notice（不再借用「錄取通知」，免得又問一次要不要接受錄取） */
const OFFER_NOTICE_TEXT = REPLY_TPLS.find(t => t.id === 'tpl-offer-notice').text;
function offerChatText(h){
  const f = h.offer.f, t = (S.tpl.find(x => x.id === 'tpl-offer-notice') || {}).text || OFFER_NOTICE_TEXT;
  const link = h.ofc ? `${OK_URL}#t=${h.ofc.t}` : '';
  const ctx = {'職缺': f.title, '姓名': (h.link104 && h.link104.name) || h.name, '公司名稱': S.cfg.company, '報到日期': f.date ? slash(f.date) : '', '報到時間': f.time, 'Email': f.email, '回覆連結': link};
  let text = fillTpl(t, ctx);
  if (!link) text = text.split('\n').filter(l => !/\{\{\s*回覆連結\s*\}\}|收到後請點下面的連結/.test(l)).join('\n');   // 舊的 Offer 沒有確認連結
  else if (!text.includes(link)) text += `\n\n收到後請點下面的連結，告訴我們是否會準時報到：\n${link}`;
  return text.replace(/\n{3,}/g, '\n\n');
}
function rowById(id){
  if (String(id).startsWith('ob:')) return obInviteRows('').find(r => r.id === id) || null;
  return R.screen.find(r => r.id === id) || R.invite.find(r => r.id === id) || null;
}

/* ================= 工作清冊（「HR工作清冊」試算表，只能看）：例行工作項目、工作手冊、到期提醒 ================= */
const M = {meta:null, items:[], byId:new Map()};
const MN_KINDS = ['daily','weekly','monthly','yearly','adhoc','project'];
const MN_GROUPS = [['daily','每日'],['weekly','每週'],['monthly','每月'],['yearly','每年'],['adhoc','不定期'],['project','專案性']];
function cleanManual(d){
  const s = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
  const parts = (Array.isArray(d.parts) ? d.parts : []).slice(0, 20).map(p => { p = obj(p); return {desc:s(p.desc, 2000), steps:s(p.steps, 2000), ref:s(p.ref, 2000), file:s(p.file, 600), teachFile:s(p.teachFile, 200), teachVideo:s(p.teachVideo, 400)}; });
  const dues = (Array.isArray(d.dues) ? d.dues : []).slice(0, 10).map(obj)
    .filter(x => (x.type === 'date' && isDate(x.date)) || (x.type === 'md' && /^\d{2}-\d{2}$/.test(x.md || '')) || ((x.type === 'mstart' || x.type === 'mend') && Number.isInteger(x.month) && x.month >= 1 && x.month <= 12)
      || (x.type === 'mday' && Number.isInteger(x.day) && x.day >= 1 && x.day <= 31))
    .map(x => ({type:x.type, date:x.date || '', md:x.md || '', month:x.month || 0, day:x.day || 0, label:s(x.label, 60), lead:Math.min(Math.max(Number(x.lead) || 30, 1), 400)}));
  return {id:String(d.id), sec: d.sec === 'project' ? 'project' : 'routine', kind: MN_KINDS.includes(d.kind) ? d.kind : 'adhoc', freqRaw:s(d.freqRaw, 40), title:s(d.title, 80),
    weekday: Number.isInteger(d.weekday) ? d.weekday : -1, day: Number.isInteger(d.day) ? d.day : 0,
    months: Array.isArray(d.months) ? d.months.filter(m => Number.isInteger(m) && m >= 1 && m <= 12) : [],
    owner:s(d.owner, 40), taught:s(d.taught, 40), duration:s(d.duration, 40), parts, dues,
    cyc: MN_KINDS.includes(d.cyc) ? d.cyc : '', due: isDate(d.due) ? d.due : '',
    fin: d.fin && typeof d.fin === 'object' && Number(d.fin.at) > 0 ? {at:Number(d.fin.at), by:s(d.fin.by, 40), due:isDate(d.fin.due) ? d.fin.due : ''} : null};
}
function buildManual(){
  const all = ST.list('manual').filter(r => r && typeof r === 'object' && r.id != null);
  const m = all.find(r => r.id === '_meta');
  M.meta = m ? {sheet: typeof m.sheet === 'string' ? m.sheet : ''} : null;
  M.local = m && Number(m.local) > 0 ? {at:Number(m.local), by:typeof m.localBy === 'string' ? m.localBy : '', from:typeof m.from === 'string' ? m.from : 'HR工作清冊'} : null;
  const rows = all.filter(r => r.id !== '_meta' && typeof r.title === 'string' && r.title.trim());
  M.items = (M.local && window.HRManualParse ? rows.map(r => Object.assign({}, r, mnDerive(r))) : rows).map(cleanManual);
  M.byId = new Map(M.items.map(i => [i.id, i]));
}
/** 搬到看板後：依週期性和說明文字算出 kind、weekday、day、months、dues（規則和雲端後端相同，見 js/manual-parse.js） */
function mnDerive(r){
  const P = window.HRManualParse, sec = r.sec === 'project' ? 'project' : 'routine';
  const cyc = MN_KINDS.includes(r.cyc) ? r.cyc : '';
  let f;
  if (cyc) {   // 固定欄位（2026-12-01 起）：週期、星期幾、幾號、哪幾個月是選的，不再看週期性文字
    const mos = Array.isArray(r.mos) ? [...new Set(r.mos.filter(m => Number.isInteger(m) && m >= 1 && m <= 12))].sort((a, b) => a - b) : [];
    const dd = Number.isInteger(r.dd) && r.dd >= 1 && r.dd <= 31 ? r.dd : 0;
    f = {kind:cyc, weekday: cyc === 'weekly' && Number.isInteger(r.wd) && r.wd >= 0 && r.wd <= 6 ? r.wd : -1, day: cyc === 'monthly' || cyc === 'yearly' ? dd : 0, months: cyc === 'yearly' ? mos : []};
    if (cyc === 'yearly' && !mos.length) f.kind = 'adhoc';   // 每年卻沒選月份：當不定期
  } else f = Object.assign({weekday:-1, day:0, months:[]}, P.freq(sec, r.freqRaw || ''));
  const parts = Array.isArray(r.parts) ? r.parts.map(obj) : [];
  const dues = P.dues({title:String(r.title || ''), parts, kind:f.kind, months:f.months, day:f.kind === 'monthly' ? f.day : 0});
  const due = (f.kind === 'adhoc' || f.kind === 'project') && isDate(r.due) ? r.due : '';
  if (due && !dues.some(x => x.type === 'date' && x.date === due)) dues.unshift({type:'date', date:due, label:`${String(r.title || '').slice(0, 40)}（最後完成日）`, lead:14});
  return Object.assign(f, {dues:dues.slice(0, 10)});
}
/** 週期、最後完成日的文字（工作手冊固定版面、表單下方預覽用） */
function mnCycText(i){
  if (i.kind === 'project') return `專案性${i.freqRaw ? '・' + i.freqRaw : ''}`;
  const g = MN_GROUPS.find(x => x[0] === i.kind);
  return (g ? g[1] : '不定期') + (i.kind === 'yearly' && i.months.length ? `（${i.months.join('、')} 月）` : '');
}
function mnDeadlineText(i){
  if (i.kind === 'daily') return '當天';
  if (i.kind === 'weekly') return i.weekday >= 0 ? `每週${WD7[i.weekday]}` : '';
  const dd = mnDay(i);
  if (i.kind === 'monthly') return dd ? `每月 ${dd} 號` : '';
  if (i.kind === 'yearly') return dd ? `每年 ${i.months.filter(m => !i.months.includes(m + 1)).join('、')} 月 ${dd} 號` : '';
  return i.due ? i.due.replace(/-/g, '/') : '';
}
const WD7 = '日一二三四五六';
function mnDue(i){
  if (i.kind === 'weekly') return i.weekday >= 0 ? `每週${WD7[i.weekday]}` : '';
  if (i.kind === 'monthly') return i.day ? `每月 ${i.day} 號` : '';
  if (i.kind === 'yearly') return `每年 ${i.months.join('、')} 月`;
  return '';
}
/** 工作清冊裡這個期間要做的項目（每年的項目只在要處理的月份出現在「每年」） */
function mnRoutineItems(freq){
  const month = new Date().getMonth() + 1;
  return M.items.filter(i => i.sec === 'routine' && i.kind === freq && (freq !== 'yearly' || i.months.includes(month)))
    .map((i, n) => ({id:i.id, freq, title:i.title, due:mnDue(i), order:n, sheet:true, months:i.months, day:mnDay(i), weekday:i.weekday, sheetDay: i.kind === 'monthly' ? i.day : 0,
      ...(freq === 'yearly' ? {ck:`${i.id}@${runStart(i.months, month)}`} : {})}));
}
/** 工作清冊項目的最後完成日：看板設的優先，沒有就用週期性寫的「每月幾號」 */
const mnDay = i => (!M.local && S.rtCfg.get(i.id)) || (i.kind === 'monthly' || i.kind === 'yearly' ? i.day : 0);   // 搬到看板後，日期直接在工作手冊的週期性改
/** 最後完成日在 ym 這個月的哪一天：每月 → 那個月的 N 號；每年 → 連續月份的最後一個月的 N 號（不是就回傳 ''） */
function rtDueIn(x, ym){
  if (!x.day) return '';
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7);
  if (x.freq === 'monthly') return mdayOf(x, y, m);
  if (x.freq === 'yearly' && (x.months || []).includes(m) && !(x.months || []).includes(m + 1)) return mdayOf(x, y, m);
  return '';
}
/** 這一次的最後完成日（每年：這一次最後一個月的 N 號）；遇到放假日提前到前一個上班日 */
function rtDeadline(r){ return workBefore(rtDeadlineRaw(r)); }
function rtDeadlineRaw(r){
  const d = new Date();
  if (r.freq === 'weekly') {   // 每週：這週（週一到週日）的星期幾
    if (!(r.weekday >= 0)) return '';
    const mon = mondayOf(d);
    return ymd(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + (r.weekday + 6) % 7));
  }
  if (!r.day || (r.freq !== 'monthly' && r.freq !== 'yearly')) return '';
  const y = d.getFullYear(); let m = d.getMonth() + 1;
  if (r.freq === 'yearly') { const ms = r.months || []; while (m < 12 && ms.includes(m + 1)) m++; }
  return mdayOf(r, y, m);
}
/** 有最後完成日的每月／每年工作（工作清冊＋App 新增），給行事曆用 */
function rtWithDay(){
  return M.items.filter(i => i.sec === 'routine' && (i.kind === 'monthly' || i.kind === 'yearly')).map(i => ({title:i.title, freq:i.kind, months:i.months, day:mnDay(i), mn:i.id}))
    .concat([...S.routines.values()].filter(r => r.freq === 'monthly' || r.freq === 'yearly').map(r => ({id:r.id, title:r.title, freq:r.freq, months:r.months, day:r.day, note:r.due})))
    .filter(x => x.day);
}
/** 快到（3 天內）或過了最後完成日、還沒打勾的例行工作（總覽「需要處理」） */
function rtDueAlerts(){
  const t = today(), out = [];
  for (const f of ['weekly', 'monthly', 'yearly']) {
    const done = S.checks[f].done;
    for (const r of rtItems(f)) {
      const dl = rtDeadline(r), st = done[ckOf(r)];
      if (!dl || (st && st.at)) continue;
      const n = dayDiff(t, dl);
      if (n <= 3) out.push({r, dl, n});
    }
  }
  return out.sort((a, b) => a.n - b.n);
}
/** 到期提醒：下一次的日期（每年的日期過了 14 天就算明年的；每月幾號過了 3 天就算下個月的） */
const dueGrace = d => d.type === 'date' ? 30 : d.type === 'mday' ? 3 : 14;
const mdayOf = (d, y, m) => { const last = new Date(y, m, 0).getDate(); return `${y}-${pad(m)}-${pad(Math.min(d.day, last))}`; };   // m：1–12
/* ---------- 放假日提前（v112，2026-12-10 使用者：「行事曆上有遇到六日及國定假日則提前」） ----------
 * 放假日＝週六日、政府辦公日曆表的放假日（js/tw-holidays.js）、班表「每月設定」填的國定假日。
 * 工作手冊的到期日、例行工作的最後完成日（含每週的）遇到放假日，提前到前一個上班日：行事曆、總覽提醒、例行工作、工作手冊、LINE 到期提醒都照提前後的日子。
 * 「這一期打勾了沒」還是看原本的日子（例：1/1 的提前到 12/31，還是算 1 月那一期）。面試、報到、自訂事項、LINE 定時通知不動。 */
const TWH = () => (window.HRHol && HRHol.names) || {};
function schedHol(ym){ const h = obj(ST.get('sched', ym + '|_m')).hol; return Array.isArray(h) ? h.map(d => parseInt(d, 10)).filter(n => n >= 1 && n <= 31) : []; }
const wdOf = x => new Date(x + 'T00:00:00').getDay();
function isOffDay(x){ const w = wdOf(x); return w === 0 || w === 6 || !!TWH()[x] || schedHol(x.slice(0, 7)).includes(+x.slice(8, 10)); }
const workBefore = x => { if (!isDate(x)) return x; let k = 0; while (k++ < 21 && isOffDay(x)) x = addDays(x, -1); return x; };
const ymShift = (ym, k) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + k, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
/** 提前的說明：原本 5/1（六・勞動節）放假，提前到這天 */
function movedTxt(raw){ const w = wdOf(raw), n = TWH()[raw] || (w === 0 || w === 6 ? '' : '國定假日'); return `原本 ${md(raw)}（${WD7[w]}${n ? '・' + n : ''}）放假，提前到這天`; }
function dueNext(d, t){
  if (d.type === 'date') return d.date;
  const y = +t.slice(0, 4);
  if (d.type === 'mday') {
    const m = +t.slice(5, 7), x = mdayOf(d, y, m);
    return dayDiff(t, x) < -3 ? (m === 12 ? mdayOf(d, y + 1, 1) : mdayOf(d, y, m + 1)) : x;
  }
  const mk = yy => d.type === 'md' ? `${yy}-${d.md}` : d.type === 'mstart' ? `${yy}-${pad(d.month)}-01` : ymd(new Date(yy, d.month, 0));
  let x = mk(y);
  if (dayDiff(t, x) < -14) x = mk(y + 1);
  return x;
}
/** 例行工作這一期的打勾狀態：項目 id（工作手冊的項目 id 或 App 新增的 id）→ { r, freq, st：打勾紀錄（沒打勾是 null）}（2026-12-03：到期提醒、工作手冊、行事曆都看這個） */
function rtCheckMap(){
  const out = new Map();
  for (const f of ['daily', 'weekly', 'monthly', 'yearly']) {
    const done = S.checks[f].done;
    for (const r of rtItems(f)) { const st = done[ckOf(r)]; out.set(r.id, {r, freq:f, st:st && st.at ? st : null}); }
  }
  return out;
}
/** date 在不在這一期裡（每日＝今天、每週＝這週一到週日、每月＝這個月、每年＝這一次的那幾個月） */
function rtInPeriod(c, date){
  if (!c || !isDate(date)) return false;
  const t = today();
  if (c.freq === 'daily') return date === t;
  if (c.freq === 'weekly') { const mon = mondayOf(new Date()); return date >= ymd(mon) && date <= ymd(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6)); }
  if (c.freq === 'monthly') return date.slice(0, 7) === t.slice(0, 7);
  if (c.freq === 'yearly') { const ms = c.r.months || [], m = +date.slice(5, 7); return date.slice(0, 4) === t.slice(0, 4) && ms.includes(m) && runStart(ms, m) === runStart(ms, +t.slice(5, 7)); }
  return false;
}
function mnReminders(){
  const t = today(), out = [], ck = rtCheckMap();
  for (const i of M.items) {
    const c = ck.get(i.id);
    for (const d of i.dues) {
      if (d.type === 'mday' && i.sec === 'routine' && mnDay(i)) continue;   // 例行工作有最後完成日：由例行工作提醒（打勾後就不提醒）
      const raw = dueNext(d, t), date = workBefore(raw), n = dayDiff(t, date);   // date：遇到放假日提前後
      if (c && c.st && rtInPeriod(c, raw)) continue;      // 例行工作這一期已經打勾了（期間看原本的日子）
      if (mnFinCovers(i, d, date)) continue;              // 不定期、專案性的工作打勾完成了
      if (isFinite(n) && n <= d.lead && n >= -dueGrace(d)) out.push({i, d, date, raw, n, c});
    }
  }
  return out.sort((a, b) => a.n - b.n);
}
/* 不定期、專案性的工作打勾完成（2026-12-03）：存在工作手冊那一項的 fin { at, by, due＝打勾時的最後完成日 }。
 * 最後完成日改了＝新的一次，又變成沒完成（舊的顯示「上次完成」）；說明裡讀出來的其他日期，在打勾之後才進入提醒期間的，也算新的一次。
 * 都沒有日期的，打勾後一直是完成，直到取消。
 * 完成後，最後完成日的提醒不再出現；其他從說明讀出來的日期，打勾時已經進入提醒期間（或過了）的也不再出現，之後的照常提醒。 */
const mnOneOff = i => i.kind === 'adhoc' || i.kind === 'project';
function mnFin(i){
  if (!mnOneOff(i) || !i.fin || (i.fin.due || '') !== (i.due || '')) return null;
  const fd = ymd(new Date(i.fin.at)), t = today();
  for (const d of i.dues) {   // 打勾之後，說明裡的另一個日期又進入提醒期間：算新的一次
    if (d.type === 'date' && d.date === i.due) continue;
    const x = workBefore(dueNext(d, t));
    if (dayDiff(fd, x) > d.lead && dayDiff(t, x) <= d.lead) return null;
  }
  return i.fin;
}
const canFin = () => !!M.local && S.loaded;
function mnFinCovers(i, d, date){
  const f = mnFin(i);
  if (!f) return false;
  if (d.type === 'date' && d.date === i.due) return true;
  return dayDiff(ymd(new Date(f.at)), date) <= d.lead;
}
function mnSetFin(id, on){
  const old = ST.get('manual', id), i = M.byId.get(id);
  if (!old || !i || !mnOneOff(i) || !canFin()) return;
  ST.save('manual', Object.assign({}, old, {fin: on ? {at:Date.now(), by:myName(), due:i.due || ''} : null}));
  pullFromStore(); render();
  toast(on ? `已完成：${i.title}` : `已取消完成：${i.title}`, () => mnSetFin(id, !on));
}
const dueText = n => n > 0 ? `還有 ${n} 天` : n === 0 ? '今天' : `已過 ${-n} 天`;
const lineHTML = t => esc(t).replace(/\n/g, '<br>');
/** 參考事項：Z 槽等路徑可以複製、https 連結可以點 */
function refHTML(t){
  return String(t).split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    if (/^[A-Za-z]:\\|^\\\\/.test(l)) return `<div class="mn-path"><code>${esc(l)}</code><button class="btn sm ghost" type="button" data-copy="${esc(l)}">複製</button></div>`;
    const u = l.match(/https:\/\/[^\s"'<>，。]+/);
    if (u) { const k = l.indexOf(u[0]); return `<div>${esc(l.slice(0, k))}<a class="link" href="${esc(u[0])}" target="_blank" rel="noopener">${esc(u[0].length > 64 ? u[0].slice(0, 61) + '…' : u[0])}</a>${esc(l.slice(k + u[0].length))}</div>`; }
    return `<div>${esc(l)}</div>`;
  }).join('');
}
/* ---------- 程序裡提到的看板位置、按鈕：變成可以點的連結（2026-12-06 使用者：已經在看板上做好的工作、可以按的按鈕，步驟裡要可以點，不要只有文字還要自己去找） ----------
 * 照工作手冊「程序」的寫法找「」裡的字：「Apollo 相關工作 → 出缺勤異常」這種位置、「從 Apollo 更新」這種按鈕名稱。
 * 2026-12-06 三個 Apollo 工具搬到「Apollo 相關工作」頁：舊的寫法（「總覽 → Apollo 出勤・簽核」「例行工作 → 出缺勤異常／加班補休時數」）也認得，工作手冊還沒改的話一樣帶到新的頁面。
 * 點了到那個頁面、打開那一段、按鈕閃一下；不會幫你按（寫進 Apollo、發 LINE 的按鈕都要自己按）。
 * 「發給主管群組」兩個工具都有：照同一行前面提到的位置，沒有的話照這一項跟哪個工具有關（RT_HOST）。 */
const SPOTS = {
  an:{v:'apollo', f:'an', first:'[data-an="fetch"]', area:'section[aria-labelledby="an-h"]', res:'.an-res'}, ot:{v:'apollo', f:'ot', first:'[data-ot="fetch"]', area:'.ot-card', res:'.ot-wrap'}, nf:{v:'routine', f:'nf', area:'.nf-card'},   // first：要找的按鈕還沒出現時改閃這個；area／res：水管圖框起來的範圍（整個工具／抓回來的結果）
  ap:{v:'apollo', f:'ap', sel:'section[aria-labelledby="ap-h"]', first:'[data-ap="fetch"]'}, apw:{v:'apollo', sel:'.apw-tabs'},
  mw:{v:'apollo', f:'mw', first:'[data-mw="fetch"]', area:'section[aria-labelledby="mw-h"]', res:'.mw-res'},
  bd:{v:'apollo', f:'bd', first:'[data-bd="fetch"]', area:'section[aria-labelledby="bd-h"]', res:'.bd-res'},   // v109：本月壽星
  screen:{v:'recruit', tab:'x_screen', sel:'section[aria-labelledby="col-x_screen"]'}, interview:{v:'recruit', tab:'interview', sel:'section[aria-labelledby="col-interview"]'},
  chat:{v:'recruit', sel:'#chat-panel'}, slots:{v:'recruit', fn:() => openSlots()},
  sched:{v:'sched', sel:'#sc-depts'}, staff:{v:'sched', sel:'#sc-staff'}, apx:{v:'sched', sel:'#sc-apx'},
  off:{v:'pipeline', fn:() => window.HROff && HROff.show(), sel:'#off-panel'}   // v106：新進人員・勞健保 → 離職
};
const SPOT_PLACE = [[/^Apollo 相關工作 → 移工加班時數/, 'mw'], [/^Apollo 相關工作 → 本月壽星/, 'bd'], [/^(Apollo 相關工作|例行工作) → 出缺勤異常/, 'an'], [/^(Apollo 相關工作|例行工作) → 加班補休時數/, 'ot'], [/^例行工作 → LINE 定時通知/, 'nf'], [/^(Apollo 相關工作|總覽) → Apollo 出勤・簽核/, 'ap'], [/^Apollo 相關工作$/, 'apw'],
  [/^(招募 → )?① 履歷篩選/, 'screen'], [/^(招募 → )?④ 面試$/, 'interview'], [/^招募 → 面試時段/, 'slots'], [/^招募 → 104 聊聊/, 'chat'],
  [/^班表 → 員工名單/, 'staff'], [/^班表$/, 'sched'], [/^Apollo 假單、打卡對照/, 'apx'], [/^新進人員(・勞健保)? → 離職/, 'off']];
const SPOT_BTN = [[/^從 Apollo 更新$/, 'ap', '[data-ap="fetch"]'], [/^發給執行長$/, 'ap', '[data-ap="send"]'], [/^還沒簽完的表單$/, 'ap', ''],
  [/^從 Apollo 讀員工名單$/, 'staff', '[data-sc="ap-staff"]'], [/^(開啟班表|鎖定|送到 Apollo|匯出 Apollo 匯入檔)$/, 'sched', ''],
  [/^(讀 \S+ 月核准的假單|對照 \S+ 月打卡|套用勾選的|下載 CSV)$/, 'apx', ''],
  [/^(＋ 加群組／私訊|核對出勤表單)$/, 'nf', ''],
  [/^從 Apollo 抓異常$/, 'an', '[data-an="fetch"]'], [/^上個月$/, 'an', '[data-an="m1"]'], [/^只列還沒補單的$/, 'an', '#an-noform'],
  [/^從 Apollo 讀加班時數$/, 'mw', '[data-mw="fetch"]'],
  [/^從 Apollo 讀壽星$/, 'bd', '[data-bd="fetch"]'], [/^複製名單$/, 'bd', '[data-bd="copy"]'],
  [/^從 Apollo 讀補休時數$/, 'ot', '[data-ot="fetch"]'], [/^選 Excel 檔$/, 'ot', '[data-ot="file"]'], [/^下載圖片（\.png）$/, 'ot', '[data-ot="png"]'], [/^產生主管連結$/, 'ot', ''],
  [/^＋ 新增離職人員$/, 'off', '[data-ob-act="add-open"]'], [/^(匯出退保檔|在員工名單標成離職)$/, 'off', '']];
const SPOT_CTX = {'發給主管群組':{an:'[data-an="send"]', ot:'[data-ot="send"]'}, '上個月':{an:'[data-an="m1"]', mw:'[data-mw="m1"]'}};   // 同一個按鈕名稱兩個工具都有：照前面提到的位置
const spotOk = k => !!SPOTS[k] && (!['routine', 'apollo'].includes(SPOTS[k].v) || canRoutine());
/** 「」裡的字 → {k:看板位置, btn:要閃的按鈕, place:是不是位置}；ctx＝同一行前面提到的位置，沒有的話是這一項步驟裡放的工具 */
function spotOf(q, ctx){
  const pl = SPOT_PLACE.find(([re]) => re.test(q));
  if (pl) return {k:pl[1], btn:'', place:true};
  if (SPOT_CTX[q] && SPOT_CTX[q][ctx]) return {k:ctx, btn:SPOT_CTX[q][ctx]};   // 例如「Apollo 相關工作 → 移工加班時數」後面的「上個月」
  const b = SPOT_BTN.find(([re]) => re.test(q));
  if (b) return {k:b[1], btn:b[2]};
  return SPOT_CTX[q] && SPOT_CTX[q][ctx] ? {k:ctx, btn:SPOT_CTX[q][ctx]} : null;
}
/** 這一項（工作手冊項目）跟哪個工具有關：an／ot／''（程序裡「發給主管群組」指哪一個） */
function mnHost(i){
  if (!RT_HOST.an && !RT_HOST.ot) RT_HOST = rtToolHost();   // 還沒畫過例行工作頁（直接開工作手冊）
  return i ? (RT_HOST.an === i.id ? 'an' : RT_HOST.ot === i.id ? 'ot' : '') : '';
}
/** 一行程序 → HTML：認得的「」變成連結（pill＝水管圖裡的按鈕樣式，不顯示「」） */
function spotLine(line, host, pill){
  let ctx = host;
  return esc(line).replace(/「([^「」]{1,40})」/g, (m, q) => {
    const s = spotOf(q, ctx);
    if (s && s.place) ctx = s.k;
    if (!s || !spotOk(s.k)) return m;
    return `<button class="mn-go${pill ? ' pill' : ''}" type="button" data-spot="${s.k}"${s.btn ? ` data-spot-btn="${esc(s.btn)}"` : ''} title="到看板的這裡">${pill ? q : m}</button>`;
  });
}
/** 一行程序裡認得的看板位置、按鈕（spotOf 的結果，照順序） */
function spotsIn(line, host){
  let ctx = host; const out = [];
  String(line).replace(/「([^「」]{1,40})」/g, (m, q) => { const s = spotOf(q, ctx); if (s && s.place) ctx = s.k; if (s) out.push(s); return m; });
  return out;
}
/** 一行程序裡提到的看板按鈕（selector），水管圖自動記「做完了」用 */
const spotActs = (line, host) => spotsIn(line, host).filter(s => s.btn).map(s => s.btn);
/* ---------- 程序的水管圖（2026-12-06 使用者：每一個步驟的按鈕做成水管圖，這個步驟做完會往下一個步驟跳） ----------
 * 程序裡「1.」「2、」開頭的行是一步（沒有編號的行接在上一步後面，第一個編號前面的字當開頭說明）；兩步以上才畫成水管圖。
 * 例行工作的「步驟」裡：每一步有「這一步做完了」，按了記在這一期的打勾紀錄（checks 的 steps[項目][部分-第幾步]＝{at, by}，大家共用，下一期重新開始）；最後一步做完＝連這一項一起打勾。工作手冊頁只畫水管圖，不記進度。
 * 正在做的那一項（S.pipeOn：打開步驟、按水管圖的按鈕、工具做完自動記的那一項）：現在這一步要按的地方用金色框起來（pipeMark，每次畫完都框；第一個標「項目・第幾步」），
 *   做完一步就直接帶到下一步要按的地方（pipeGo：換頁、捲過去、閃一下）。工具做完自動記的：下一步在同一頁就捲過去，在別頁就在提示裡放「到第幾步」的按鈕。
 *   （2026-12-06 使用者：這一步點完要直接帶到下一步要按的地方，或把下一步要做的地方框起來，不要靠人自己知道下一步要做什麼）
 * 看板上的工具做完也會自動記（pipeAuto）：「發給主管群組」「下載圖片」做完＝那一步做完；只有抓資料按鈕（「從 Apollo 抓異常」「從 Apollo 讀補休時數」「選 Excel 檔」「從 Apollo 更新」）的那一步，抓完就算做完。 */
function mnStepList(t){
  const pre = [], steps = [];
  for (const line of String(t).split('\n')) {
    const m = line.match(/^\s*\d{1,2}\s*[.、．)）]\s*(.*)$/);
    if (m) steps.push([m[1]]);
    else if (steps.length) steps[steps.length - 1].push(line);
    else pre.push(line);
  }
  return {pre:pre.filter(x => x.trim()), steps};
}
/** 例行工作這一期的步驟進度：{freq, ck, id, st:{部分-第幾步:{at,by}}, keys:[依序], cur:現在這一步（全部做完＝'end'）, last:畫「完成」的那一部分, item:這一項的打勾}
 *  現在這一步＝最後做完的那一步後面第一個還沒做的（2026-12-06：先做第 3 步就接第 4 步，不要被拉回第 1 步）；後面都做完了才回到前面還沒做的。 */
function pipeCtx(i, r){
  const keys = []; let last = -1;
  i.parts.forEach((p, n) => { const s = p.steps ? mnStepList(p.steps).steps : []; if (s.length >= 2) { s.forEach((x, j) => keys.push(`${n}-${j + 1}`)); last = n; } });
  if (!keys.length || !S.checks[r.freq]) return null;
  const ck = ckOf(r), c = S.checks[r.freq], st = obj((c.steps || {})[ck]), item = c.done[ck] && c.done[ck].at ? c.done[ck] : null;
  const done = keys.filter(k => st[k]), recent = done.length ? done.reduce((a, k) => (Number(st[k].at) || 0) >= (Number(st[a].at) || 0) ? k : a) : '';
  const cur = done.length === keys.length ? 'end' : (recent && keys.slice(keys.indexOf(recent) + 1).find(k => !st[k])) || keys.find(k => !st[k]);
  return {freq:r.freq, ck, id:r.id, st, keys, cur, last, item};
}
/** 程序文字 → HTML（換行、「」裡認得的位置和按鈕變成連結；兩步以上畫成水管圖）。n＝第幾部分，pv＝pipeCtx（工作手冊頁沒有） */
function mnStepsHTML(t, i, n, pv){
  const host = mnHost(i), L = mnStepList(t);
  if (L.steps.length < 2) return String(t).split('\n').map(l => spotLine(l, host)).join('<br>');
  const who = d => `${fmtTime(d.at)}${d.by ? '・' + esc(d.by) : ''}`;
  const rest = pv ? pv.keys.filter(k => !pv.st[k]) : [];
  const items = L.steps.map((lines, j) => {
    const k = `${n}-${j + 1}`, d = pv && pv.st[k], state = !pv ? '' : d ? 'done' : pv.cur === k ? 'cur' : 'todo';
    const last = !d && rest.length === 1 && !pv.item;   // 剩這一步：做完連這一項一起打勾
    const act = !pv ? '' : d ? `<div class="pipe-m"><span>✓ ${who(d)} 做完</span><button class="pipe-x" type="button" data-pipe="undo" data-k="${k}">還沒做完</button></div>`
      : state === 'cur' ? `<div class="pipe-a"><button class="btn sm primary" type="button" data-pipe="done" data-k="${k}"${last ? ' data-last="1"' : ''}>${last ? '做完了，這一項打勾 ✓' : '這一步做完了，下一步 ↓'}</button></div>`
      : `<div class="pipe-a"><button class="pipe-x" type="button" data-pipe="done" data-k="${k}"${last ? ' data-last="1"' : ''}>這一步先做完了</button></div>`;
    return `<li class="pipe-s${state ? ' ' + state : ''}" data-pipe-k="${k}"><span class="pipe-n" aria-hidden="true">${d ? '✓' : j + 1}</span><div class="pipe-b"><div class="pipe-t"><span class="vh">第 ${j + 1} 步${d ? '（做完了）' : state === 'cur' ? '（現在這一步）' : ''}：</span>${lines.map(l => spotLine(l, host, true)).join('<br>')}</div>${act}</div></li>`;
  });
  if (pv && pv.last === n) {
    const e = pv.item ? 'done' : pv.cur === 'end' ? 'cur' : 'todo';
    items.push(`<li class="pipe-s pipe-end ${e}" data-pipe-k="end"><span class="pipe-n" aria-hidden="true">${e === 'done' ? '✓' : '完'}</span><div class="pipe-b"><div class="pipe-t"><b>完成</b></div>
      ${e === 'done' ? `<div class="pipe-m"><span>已打勾・${who(pv.item)}</span></div>` : e === 'cur' ? '<div class="pipe-a"><button class="btn sm primary" type="button" data-pipe="check">每一步都做完了，這一項打勾 ✓</button></div>' : '<div class="pipe-m"><span>每一步都做完，這一項就打勾</span></div>'}</div></li>`);
  }
  return (L.pre.length ? `<div class="pipe-pre">${L.pre.map(l => spotLine(l, host)).join('<br>')}</div>` : '')
    + `<ol class="pipe"${pv ? ` data-pipe-rt data-freq="${esc(pv.freq)}" data-ck="${esc(pv.ck)}"` : ''}>${items.join('')}</ol>`;
}
/** 記下／取消步驟做完（check＝順便把這一項打勾）；跟打勾存在同一筆紀錄 */
function pipeSave(freq, ck, ks, on, check){
  if (!FREQ_KEYS.includes(freq)) return false;
  const key = periodKeys()[freq], cur = ST.get('checks', key);
  const rec = cur ? JSON.parse(JSON.stringify(cur)) : {id:key, date:periodStart(freq), freq, done:{}};
  rec.done = obj(rec.done); rec.steps = obj(rec.steps);
  const m = obj(rec.steps[ck]), now = {at:Date.now(), by:myName()};
  let ch = false;
  for (const k of ks) { if (on && !m[k]) { m[k] = now; ch = true; } else if (!on && m[k]) { delete m[k]; ch = true; } }
  if (check && !(rec.done[ck] && rec.done[ck].at)) { rec.done[ck] = now; ch = true; }
  if (!ch) return false;
  if (Object.keys(m).length) rec.steps[ck] = m; else delete rec.steps[ck];
  ST.save('checks', rec);
  return true;
}
const pipeFind = (freq, ck) => { const r = FREQ_KEYS.includes(freq) ? rtItems(freq).find(x => ckOf(x) === ck) : null, i = r && r.sheet ? M.byId.get(r.id) : null; return i ? {r, i, pv:pipeCtx(i, r)} : null; };
/** 水管圖的按鈕：這一步做完了（跳到下一步）／還沒做完／每一步都做完了打勾 */
function pipeClick(b){
  const ol = b.closest('[data-pipe-rt]'), f = ol && pipeFind(ol.dataset.freq, ol.dataset.ck);
  if (!f || !f.pv) return;
  const {r, pv} = f, a = b.dataset.pipe, k = b.dataset.k;
  S.pipeOn = {freq:pv.freq, ck:pv.ck};
  if (a === 'undo') { pipeSave(pv.freq, pv.ck, [k], false); return; }
  if (a === 'check') { if (pipeSave(pv.freq, pv.ck, [], true, true)) { toast(`已完成：${r.title}`); S.pipeJump = {ck:pv.ck, k:'end'}; renderRoutine(); } return; }
  if (a !== 'done' || !pv.keys.includes(k)) return;
  const rest = pv.keys.filter(x => !pv.st[x] && x !== k);
  const check = !rest.length && b.dataset.last === '1';
  if (!pipeSave(pv.freq, pv.ck, [k], true, check)) return;   // 存檔馬上更新 S.checks（ST 的 change 是同步的）
  if (check) { toast(`已完成：${r.title}`); S.pipeJump = {ck:pv.ck, k:'end'}; renderRoutine(); return; }
  pipeGo(true);
}
/** 某一步要按的地方（程序裡「」認得的位置、按鈕） */
function pipeStepSpots(i, key){
  const [n, j] = String(key).split('-').map(Number), p = i.parts[n];
  const lines = p && p.steps ? mnStepList(p.steps).steps[j - 1] : null;
  if (!lines) return [];
  const host = mnHost(i);
  return lines.flatMap(l => spotsIn(l, host)).filter(s => spotOk(s.k));
}
/** 這一步要按的地方在哪一頁（沒有認得的位置＝例行工作頁的水管圖） */
function pipeView(i, key){
  if (key === 'end') return 'routine';
  const sp = pipeStepSpots(i, key), s = sp.find(x => x.btn) || sp[0];
  return s ? SPOTS[s.k].v : 'routine';
}
/** 現在這一步要框起來的元素：[{el, k}]，第一個是要帶過去的地方。
 *  按鈕 → 框按鈕（勾選框框它的 label）；只有勾選框（例如「只列還沒補單的」）→ 連抓回來的結果一起框（還沒抓＝框抓資料的按鈕）；
 *  按鈕還沒出現（還沒抓資料）→ 框那個工具第一步的按鈕；只寫位置 → 框那一段；什麼都沒有 → 框水管圖上「這一步做完了」 */
function pipeEls(i, pv){
  const rt = document.getElementById('routine-view'), els = [];
  const node = k => [...rt.querySelectorAll('ol[data-pipe-rt]')].filter(o => o.dataset.ck === pv.ck).map(o => o.querySelector(`[data-pipe-k="${CSS.escape(k)}"] .pipe-a .btn`)).find(Boolean);
  if (pv.cur === 'end') { const b = node('end'); return b ? [{el:b, k:'routine'}] : []; }
  const sp = pipeStepSpots(i, pv.cur), btns = sp.filter(s => s.btn);
  const q = (s, sel) => { if (!sel) return null; const root = document.getElementById(SPOTS[s.k].v + '-view'); return root ? root.querySelector(sel) : null; };
  const add = (el, s) => { if (!el) return; if (el.matches('input')) el = el.closest('label') || el; if (!els.some(x => x.el === el)) els.push({el, k:s.k}); };
  if (btns.length && btns.every(s => s.btn.startsWith('#'))) btns.forEach(s => add(q(s, SPOTS[s.k].res) || q(s, SPOTS[s.k].first), s));   // 還沒抓資料就沒有結果：先框抓資料的按鈕
  btns.forEach(s => add(q(s, s.btn), s));
  if (!els.length) btns.forEach(s => add(q(s, SPOTS[s.k].first), s));
  if (!els.length) sp.filter(s => s.place).forEach(s => add(q(s, SPOTS[s.k].area || SPOTS[s.k].sel), s));
  if (!els.length) { const b = node(pv.cur); if (b) els.push({el:b, k:'routine'}); }
  return els;
}
/** 把正在做的那一項現在這一步要按的地方框起來（每次畫完都叫；回傳框起來的元素） */
function pipeMark(){
  document.querySelectorAll('.pipe-here').forEach(e => { e.classList.remove('pipe-here', 'pipe-here1'); e.removeAttribute('data-pipe-n'); });
  if (!S.pipeOn || !S.loaded) return [];
  const f = pipeFind(S.pipeOn.freq, S.pipeOn.ck);
  if (!f || !f.pv || f.pv.item) { S.pipeOn = null; return []; }
  let els = pipeEls(f.i, f.pv);
  const n = f.pv.cur === 'end' ? '完成，按這裡打勾' : `第 ${f.pv.keys.indexOf(f.pv.cur) + 1} 步`;
  const v = f.pv.cur === 'end' ? 'routine' : pipeView(f.i, f.pv.cur);
  if (S.view === 'routine' && v !== 'routine') {   // 要按的地方在別頁（例如 Apollo 相關工作）：例行工作頁框水管圖上那一步的連結（點了帶過去），標「第幾步」；那一頁還沒畫過也一樣
    const li = [...document.querySelectorAll('#routine-view ol[data-pipe-rt]')].filter(o => o.dataset.ck === f.pv.ck).map(o => o.querySelector(`[data-pipe-k="${CSS.escape(f.pv.cur)}"]`)).find(Boolean);
    const ks = new Set(pipeStepSpots(f.i, f.pv.cur).filter(s => SPOTS[s.k].v === v).map(s => s.k)), pills = li ? [...li.querySelectorAll('.mn-go.pill[data-spot]')].filter(b => ks.has(b.dataset.spot)) : [];
    const pill = pills.find(b => b.dataset.spotBtn) || pills[0];
    if (pill) els = [{el:pill, k:'routine'}].concat(els.filter(x => x.el.closest('[hidden]')));   // 別頁的也框著（換過去就看得到），不框例行工作頁的「這一步做完了」
  }
  els.forEach((x, k) => { x.el.classList.add('pipe-here'); if (!k) { x.el.classList.add('pipe-here1'); x.el.setAttribute('data-pipe-n', `${f.r.title}・${n}`); } });
  return els;
}
/** 帶到正在做的那一項現在這一步要按的地方：換到那一頁、打開、捲過去、閃一下（focus＝游標也放過去） */
function pipeGo(focus){
  const f = S.pipeOn && pipeFind(S.pipeOn.freq, S.pipeOn.ck);
  if (!f || !f.pv || f.pv.item) return;
  const v = pipeView(f.i, f.pv.cur);
  if (v === 'routine') S.rtMn.add(f.r.id);
  const sp = pipeStepSpots(f.i, f.pv.cur).find(x => x.btn) || pipeStepSpots(f.i, f.pv.cur)[0], s = sp && SPOTS[sp.k];
  if (s && s.tab && BOARD_OF[s.tab]) S.tabs[BOARD_OF[s.tab]] = s.tab;
  if (S.view !== v) setView(v); else if (v === 'routine') renderRoutine(); else render();
  if (s && s.fn) s.fn();
  setTimeout(() => {
    let els = pipeMark(), el = els.length ? els[0].el : null;
    if (!el) return;
    if (apwReveal(el)) { els = pipeMark(); el = els.length ? els[0].el : el; }
    const d = el.closest('details') || (el.matches('details') ? el : null);
    if (d) d.open = true;
    el.scrollIntoView({block:'center'});
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 2400);
    if (focus) { const b = el.matches('button, input, select, textarea') ? el : el.querySelector('button:not(:disabled), input, select'); if (b) b.focus({preventScroll:true}); }
  }, 80);
}
/** 打開／收起例行工作某一項的步驟：打開＝正在做這一項（有水管圖、還沒打勾的話），收起＝不再框 */
function pipeOpen(id, open){
  const r = FREQS.flatMap(f => rtItems(f.key)).find(x => x.id === id), i = r && r.sheet ? M.byId.get(id) : null, pv = i && pipeCtx(i, r);
  if (!pv) return;
  if (open && !pv.item) S.pipeOn = {freq:pv.freq, ck:pv.ck};
  else if (!open && S.pipeOn && S.pipeOn.freq === pv.freq && S.pipeOn.ck === pv.ck) S.pipeOn = null;
}
/** 看板上的工具做完了（sel＝那個按鈕）：例行工作這一期寫到這個按鈕的那一步自動記成做完 */
const PIPE_MAIN = ['[data-an="send"]', '[data-ot="send"]', '[data-ot="png"]'];
function pipeAuto(sel){
  if (!S.loaded) return;
  const msgs = [];
  let nx = null;
  for (const f of FREQS) for (const r of rtItems(f.key)) {
    const i = r.sheet && M.byId.get(r.id), pv = i && pipeCtx(i, r);
    if (!pv || pv.item) continue;
    const host = mnHost(i), ks = [];
    i.parts.forEach((p, n) => {
      const L = p.steps ? mnStepList(p.steps).steps : [];
      if (L.length < 2) return;
      L.forEach((lines, j) => {
        const acts = lines.flatMap(l => spotActs(l, host)), k = `${n}-${j + 1}`;
        if (pv.st[k] || !acts.includes(sel) || (!PIPE_MAIN.includes(sel) && acts.some(a => PIPE_MAIN.includes(a)))) return;
        ks.push(k);
      });
    });
    if (!ks.length || !pipeSave(f.key, pv.ck, ks, true)) continue;
    const pv2 = pipeCtx(i, r), next = pv2 ? pv2.cur : 'end', no = pv.keys.indexOf(next) + 1;   // 存檔後 S.checks 已經更新
    const nos = ks.map(k => pv.keys.indexOf(k) + 1), tail = next !== 'end' ? `，下一步：第 ${no} 步` : '，每一步都做完了，記得打勾';
    msgs.push(`「${r.title}」第 ${nos.join('、')} 步做完了${tail}`);
    if (APW.pq) { const e = APW.pq.items[f.key + '|' + pv.ck] || (APW.pq.items[f.key + '|' + pv.ck] = {title:r.title, nos:[]}); e.nos.push(...nos); e.tail = tail; }   // 一次讀完：同一項合在一起說
    S.pipeOn = {freq:f.key, ck:pv.ck};
    nx = {i, key:next, n:next !== 'end' ? `到第 ${no} 步 →` : '到「完成」打勾 →'};
  }
  if (!msgs.length) return;
  if (APW.pq) { if (nx) APW.pq.nx = nx; return; }   // 「一次從 Apollo 讀完」：讀完再一起提示、帶過去
  pipeAfter(msgs, nx);
}
/** 自動記完之後：下一步在同一頁就捲過去，在別頁就在提示裡放「到第幾步 →」 */
function pipeAfter(msgs, nx){
  if (nx && pipeView(nx.i, nx.key) === S.view) { toast(msgs.join('；'), null, 6000); setTimeout(() => pipeGo(false), 0); }   // 下一步在同一頁：等畫完再捲過去
  else toast(msgs.join('；'), null, nx ? 12000 : 6000, nx ? {label:nx.n, fn:() => pipeGo(true)} : null);
}
/** 點程序裡的連結：到那個頁面、打開那一段，按鈕閃一下（按鈕還沒出現就閃那個工具第一步的按鈕） */
function goSpot(k, btn){
  const s = SPOTS[k];
  if (!s || !spotOk(k)) return;
  if (s.tab && BOARD_OF[s.tab]) S.tabs[BOARD_OF[s.tab]] = s.tab;
  S.rtFocus = s.f || '';
  if (S.view === s.v && (s.v === 'routine' || s.v === 'apollo')) render(); else setView(s.v);
  if (s.fn) s.fn();
  const sel = btn || s.sel;
  if (!sel) return;
  setTimeout(() => {
    const root = document.getElementById(s.v + '-view'), q = x => x ? (root && root.querySelector(x)) || document.querySelector(x) : null;
    const el = q(sel) || (btn ? q(s.first) : null);   // 例如還沒「從 Apollo 抓異常」就沒有「發給主管群組」：閃第一步的按鈕
    if (!el) return;
    apwReveal(el);
    const d = el.closest('details');
    if (d) d.open = true;
    el.scrollIntoView({block:'center'});
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 2400);
  }, 80);
}
/** 工作手冊項目的說明；r＝例行工作的項目（有的話程序的水管圖會記這一期的進度） */
function mnDetailHTML(i, r){
  const multi = i.parts.length > 1, pv = r ? pipeCtx(i, r) : null;
  const parts = i.parts.map((p, n) => {
    const f = (label, html) => html ? `<div class="mn-f"><span>${label}</span><div>${html}</div></div>` : '';
    const body = f('工作說明', p.desc && lineHTML(p.desc)) + f('程序', p.steps && mnStepsHTML(p.steps, i, n, pv)) + f('參考事項', p.ref && refHTML(p.ref))
      + f('檔案', p.file && lineHTML(p.file)) + f('教學', (p.teachFile || p.teachVideo) && refHTML([p.teachFile, p.teachVideo].filter(Boolean).join('\n')));
    return body ? `<div class="mn-part">${multi ? `<b class="mn-pn">${n + 1}</b>` : ''}<div>${body}</div></div>` : '';
  }).join('');
  const spec = [['週期', mnCycText(i)], ['最後完成日', mnDeadlineText(i)], ['建議執行人', i.owner], ['時間', i.duration], ['教學時間', i.taught]];
  return `<dl class="mn-spec">${spec.map(([k, v]) => `<div><dt>${k}</dt><dd>${v ? esc(v) : '<span class="muted">—</span>'}</dd></div>`).join('')}</dl>${parts || '<p class="muted">還沒有寫說明。</p>'}`;
}

/* ================= 職缺條件（面試時對照；資料類別 jobs，管理頁編輯） ================= */
function normJob(d){
  d = obj(d);
  const title = str(d.title).slice(0, 60);
  if (!title || d.id == null) return null;
  return {id:String(d.id), title, keys:str(d.keys).slice(0, 200), text: typeof d.text === 'string' ? d.text.slice(0, 8000) : '', order: typeof d.order === 'number' ? d.order : 0};
}
function normCrit(c){
  c = obj(c);
  return {job: typeof c.job === 'string' ? c.job.slice(0, 60) : '', ok: Array.isArray(c.ok) ? c.ok.filter(k => typeof k === 'string' && /^[0-9a-f]{6,16}$/.test(k)).slice(0, 300) : []};
}
const JOB_PARSE = new Map();
/** 條件文字 → [{title, warn, notes, items:[{key, text}]}]：「#」開頭是段落、「-」開頭是一項條件，其他文字是段落說明；段落名稱有「不符合」的只提醒、不勾選 */
function parseJob(text){
  if (JOB_PARSE.has(text)) return JOB_PARSE.get(text);
  const secs = []; let cur = null;
  const open = t => { cur = {title:t || '條件', warn:/不符合|淘汰/.test(t), notes:[], items:[]}; secs.push(cur); };
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#')) { open(line.replace(/^#+\s*/, '')); continue; }
    if (!cur) open('條件');
    const m = line.match(/^[-－–•・*]\s*(.*)$/);
    if (m) { if (m[1]) cur.items.push({key:hashStr(cur.title + '|' + m[1]).slice(0, 12), text:m[1]}); }
    else cur.notes.push(line);
  }
  const out = secs.filter(s => s.items.length || s.notes.length);
  if (JOB_PARSE.size > 50) JOB_PARSE.clear();
  JOB_PARSE.set(text, out);
  return out;
}
const normPos = s => String(s || '').replace(/烘培/g, '烘焙').replace(/[\s　]+/g, '').toLowerCase();
const jobKeys = j => j.keys.split(/[,，、;；\s]+/).map(normPos).filter(Boolean);
/** 這個人要對照哪個職缺：面試畫面選過的優先，否則依應徵職位（看板、人事資料表、試算表）裡的關鍵字 */
function jobFor(h){
  if (h.crit.job) { const j = S.jobs.find(x => x.id === h.crit.job); if (j) return j; }
  const x = R.meta ? extFor(h) : {};
  for (const p of [h.position, h.form && h.form.position, x.result && x.result.job, x.invite && x.invite.job, x.screen && x.screen.job]) {
    const n = normPos(p);
    const j = n && S.jobs.find(jb => jobKeys(jb).some(k => n.includes(k)));
    if (j) return j;
  }
  return null;
}
/** 已勾的項目數（不含「不符合」段落） */
function critCount(h, j){
  const ok = new Set(h.crit.ok), items = parseJob(j.text).filter(s => !s.warn).flatMap(s => s.items);
  return {n: items.filter(i => ok.has(i.key)).length, of: items.length};
}
function jobHTML(h){
  const canW = canEdit();
  if (!S.jobs.length) return `<h3>職缺條件</h3><p class="note lead">${isAdmin() ? '還沒有設定職缺條件。到「管理」頁的「職缺條件」新增後，面試時這裡會出現該職缺的條件，可以逐項勾選對照。' : '管理員還沒有設定職缺條件。'}</p>`;
  const j = jobFor(h), auto = h.crit.job ? jobFor(Object.assign({}, h, {crit:{job:'', ok:h.crit.ok}})) : j;
  const sel = `<select class="inp" id="job-sel" aria-label="對照的職缺"${canW ? '' : ' disabled'}><option value="">${auto ? `依應徵職位自動判斷（${esc(auto.title)}）` : '選擇職缺…'}</option>${S.jobs.map(x => `<option value="${esc(x.id)}"${h.crit.job === x.id ? ' selected' : ''}>${esc(x.title)}</option>`).join('')}</select>`;
  if (!j) return `<h3>職缺條件</h3><div class="job-head">${sel}</div><p class="note lead">看不出應徵職位「${esc(h.position || '未填')}」對應哪個職缺，請在上面選擇。</p>`;
  const ok = new Set(h.crit.ok), c = critCount(h, j);
  const body = parseJob(j.text).map(s => {
    const n = s.items.filter(i => ok.has(i.key)).length;
    const list = !s.items.length ? '' : s.warn
      ? `<ul class="job-list warn">${s.items.map(i => `<li>${esc(i.text)}</li>`).join('')}</ul>`
      : `<ul class="job-list">${s.items.map(i => `<li><input type="checkbox" id="jc-${i.key}" data-crit="${i.key}"${ok.has(i.key) ? ' checked' : ''}${canW ? '' : ' disabled'}><label for="jc-${i.key}">${esc(i.text)}</label></li>`).join('')}</ul>`;
    return `<div class="job-sec"><h4>${esc(s.title)}${s.items.length && !s.warn ? `<span class="h-count">${n}/${s.items.length}</span>` : ''}</h4>${s.notes.map(t => `<p class="job-note">${esc(t)}</p>`).join('')}${list}</div>`;
  }).join('');
  return `<h3>職缺條件 <span class="h-count">勾選符合的項目・${c.n}/${c.of}</span></h3><div class="job-head"><b>${esc(j.title)}</b>${sel}</div>${body}`;
}

const docsReady = h => DOC_SLOTS.filter(s => s.required).every(s => h.docs[s.key]);
const docCount = h => { const req = DOC_SLOTS.filter(s => s.required); return {have:req.filter(s => h.docs[s.key]).length, need:req.length}; };
const doneDate = h => tsDate(obj(h.steps.insurance).at);
const cmpDate = (a,b) => (a||'9999') < (b||'9999') ? -1 : (a||'9999') > (b||'9999') ? 1 : 0;
const ivDay = h => h.interviewDate || tsDate(h.formAt) || tsDate(h.createdAt);
function visible(h){
  if (!S.q) return true;
  const q = S.q.toLowerCase();
  return [h.name,h.position,h.dept].some(x => x.toLowerCase().includes(q));
}
function columnItems(key){
  const all = [...S.hires.values()].filter(visible);
  if (key === 'done') return all.filter(h => h.stage === 'done' && inMonth(doneDate(h))).sort((a,b) => (obj(b.steps.insurance).at||0) - (obj(a.steps.insurance).at||0));
  const items = all.filter(h => h.stage === key);
  if (key === 'interview') return items.sort((a,b) => cmpDate(a.interviewDate, b.interviewDate));
  if (key === 'confirm') return items.sort((a,b) => (obj(a.steps.interview).at || 0) - (obj(b.steps.interview).at || 0));
  if (key === 'offer') return items.sort((a,b) => cmpDate(planStart(a), planStart(b)));
  return items.sort((a,b) => cmpDate(a.startDate, b.startDate));
}
const rejectedItems = () => [...S.hires.values()].filter(visible).filter(h => h.stage === 'rejected' && inMonth(ivDay(h)));
const declinedItems = () => [...S.hires.values()].filter(visible).filter(h => h.stage === 'declined' && inMonth(tsDate(obj(h.steps.confirm).at) || ivDay(h)));
function dueInfo(h){
  if (!h.startDate) return {text:'未填到職日', cls:''};
  const d = dayDiff(today(), h.startDate);
  if (d > 3) return {text:`到職 ${md(h.startDate)}・${d} 天後`, cls:''};
  if (d > 0) return {text:`到職 ${md(h.startDate)}・${d} 天後`, cls:'warn'};
  if (d === 0) return {text:'今日到職・須當日加保', cls:'warn'};
  return {text:`已到職 ${-d} 天・未加保`, cls:'danger'};
}

/* ================= 寫入（本機先存，背景同步到雲端） ================= */
function saveHire(id, mutate){
  const cur = ST.get('hires', id);
  if (!cur) return false;
  const rec = JSON.parse(JSON.stringify(cur));
  mutate(rec);
  rec.updatedAt = Date.now(); rec.updatedBy = myName();
  ST.save('hires', rec);
  return true;
}
function decide(id, hired){
  const h = S.hires.get(id); if (!h || !canEdit()) return;
  saveHire(id, r => { r.stage = hired ? 'confirm' : 'rejected'; r.result = hired ? 'hired' : 'rejected'; r.steps = obj(r.steps); r.steps.interview = {at:Date.now(), by:myName()}; });
  toast(hired ? `${nm(h)} 已錄取，移到「確認入職」` : `${nm(h)} 已標記為未錄取`, () => backTo(id, 'interview'));
  if (hired) { pullFromStore(); hireLetter(id); }   // 錄取後馬上打開錄取通知（帶好「錄取通知」範本），確認後由 104 小幫手送出
  else { pullFromStore(); rejectLetter(id); }       // 未錄取：打開「面試後婉拒通知」（104 感謝函），不想送可以取消或改「只標記」
}
/** 新人在 104 的姓名、職缺、履歷連結和聊聊對話（新人自己填的姓名可能跟 104 不同，用 104 上的找） */
function hire104(h){
  const name = (h.link104 && h.link104.name) || h.name, job = (h.link104 && h.link104.job) || h.position || '', cv = (h.link104 && h.link104.cv) || '';
  return {name, job, cv, ch: chatFor({name, job})};
}
/** 用 104 傳文字給新人：有聊聊對話就回那則對話；沒有就用 104 履歷開聊聊（小幫手 1.4.0 起）；都沒有回傳 false */
function hireSend(h, text){
  const x = hire104(h), row = {id:'hire:' + h.id, name:x.name, job:x.job, cv:x.cv, preset:text};
  if (x.ch) { openOb('chat', Object.assign(row, {chat:x.ch})); return true; }
  if (is104(x.cv)) { openOb('message', row); return true; }
  return false;
}
/** 未錄取的通知：104 感謝函帶「面試後婉拒通知」範本；沒有 104 履歷連結但有聊聊對話就用聊聊；都沒有就複製文字 */
function rejectLetter(id){
  const h = S.hires.get(id); if (!h || !canEdit()) return;
  const x = hire104(h), tpl = S.tpl.find(t => t.id === 'tpl-thanks-interview') || tplOf('thanks')[0];
  if (is104(x.cv)) { openOb('reject', {id:'hire:' + id, name:x.name, job:x.job, cv:x.cv, tplId: tpl ? tpl.id : ''}); return; }
  const text = tpl ? fillTpl(tpl.text, obCtx({name:x.name, job:x.job}, x.job)) : '';
  if (x.ch && text) { openOb('chat', {id:'hire:' + id, name:x.name, job:x.job, cv:'', chat:x.ch, preset:text}); return; }
  if (text) { copyText(text); toast(`找不到 ${x.name} 的 104 履歷或聊聊：「${tpl.title}」已複製，可以用 LINE 或簡訊傳`, null, 8000); }
}
/* ---------- 錄取通知：用 104 聊聊（找不到聊聊就用 104 訊息；都沒有就複製）傳「錄取通知」範本 ---------- */
function hireLetterRef(h){ return (h.link104 && h.link104.cv) || ('row:hire:' + h.id); }
/** 錄取回覆連結（reply.html#t=代碼，14 天有效）：沒有或過期就產生新的 */
function ofrEnsure(id){
  const h = S.hires.get(id); if (!h || !canEdit()) return null;
  if (h.ofr && h.ofr.exp > Date.now() && !h.ofr.ans) return h;
  const job = ((h.link104 && h.link104.job) || h.position || '').replace(/【[^】]*】/g, '').trim().slice(0, 80);
  if (!saveHire(id, r => { r.ofr = {t: onbToken(), exp: Date.now() + ONB_DAYS * 86400000, at: Date.now(), by: myName(), job}; })) return null;
  pullFromStore();
  return S.hires.get(id);
}
function hireLetterText(h){
  const t = (S.tpl.find(x => x.id === 'tpl-offer') || {}).text || '{{姓名}}您好：\n恭喜您！經過面試評估後，我們很高興通知您，您已通過本次甄選，誠摯邀請您加入{{公司名稱}}團隊。\n\n【錄取資訊】\n職務：{{職缺}}\n報到日期：{{報到日期}}\n報到時間：{{報到時間}}\n請於收到通知後回覆是否接受錄取，以利後續報到安排。';
  const name = (h.link104 && h.link104.name) || h.name, job = ((h.link104 && h.link104.job) || h.position || '').replace(/【[^】]*】/g, '').trim();
  const ps = planStart(h);
  const link = h.ofr ? `${REPLY_URL}#t=${h.ofr.t}` : '';
  let text = fillTpl(t, {'姓名': name, '職缺': job, '公司名稱': S.cfg.company, '報到日期': ps ? slash(ps) : '', '報到時間': ps ? S.cfg.reportTime : '', '面試地點': S.cfg.place, '回覆連結': link});
  if (link && !text.includes(link)) text += `\n\n請點下面的連結，按「接受錄取」或「婉拒」回覆我們：\n${link}`;   // 範本沒有 {{回覆連結}} 就加在最後
  return text;
}
function hireLetter(id){
  const h = ofrEnsure(id); if (!h) return;
  const name = (h.link104 && h.link104.name) || h.name, job = (h.link104 && h.link104.job) || h.position || '', cv = (h.link104 && h.link104.cv) || '';
  const ch = chatFor({name, job}), text = hireLetterText(h);
  const row = {id:'hire:' + id, name, job, cv, preset:text};
  if (ch) openOb('chat', Object.assign(row, {chat:ch}));
  else if (is104(cv)) openOb('message', row);
  else { copyText(text); toast(`找不到 ${name} 的 104 聊聊或履歷：錄取通知已複製，請用 LINE 或簡訊傳`, null, 8000); }
}
/** 錄取後確認要不要來：要 → Offer；不要 → 婉拒入職 */
function confirmJoin(id, yes){
  const h = S.hires.get(id); if (!h || !canEdit() || h.stage !== 'confirm') return;
  saveHire(id, r => { r.stage = yes ? 'offer' : 'declined'; r.steps = obj(r.steps); r.steps.confirm = {at:Date.now(), by:myName()}; });
  toast(yes ? `${nm(h)} 要來，移到「Offer」` : `${nm(h)} 婉拒入職`, () => backTo(id, 'confirm'));
}
function advance(id){
  const h = S.hires.get(id); if (!h || !canEdit()) return;
  if (h.stage === 'confirm') { confirmJoin(id, true); return; }
  const i = FLOW.indexOf(h.stage);
  if (i < 1 || i >= FLOW.length - 1) return;
  // 報到不用再拍證件：證件在 Offer 後由新人用報到連結上傳（2026-11-27 使用者確認），缺的在詳細資料補
  const cur = h.stage, next = FLOW[i + 1];
  if (cur === 'offer') {   // 已報到：沒填到職日就記下（試算表的預計報到日已到就用它，否則用今天）
    const t = today(), plan = (extFor(h).result || {}).start || '';
    const start = h.startDate || (isDate(plan) && plan <= t ? plan : t), setStart = !h.startDate;
    saveHire(id, r => { r.stage = next; r.steps = obj(r.steps); r.steps.offer = {at:Date.now(), by:myName()}; if (setStart) r.startDate = start; });
    toast(`${nm(h)} 已報到，移到「新進人員・勞健保」${setStart ? `，到職日記為 ${md(start)}` : ''}`,
      () => saveHire(id, r => { r.stage = 'offer'; r.steps = obj(r.steps); delete r.steps.offer; if (setStart) r.startDate = ''; }));
    return;
  }
  saveHire(id, r => { r.stage = next; r.steps = obj(r.steps); r.steps[cur] = {at:Date.now(), by:myName()}; });
  toast(next === 'done' ? `${nm(h)} 已完成勞健保加保` : `${nm(h)} 移到「${TITLE[next]}」`, () => backTo(id, cur));
}
function backTo(id, target){
  saveHire(id, r => { r.stage = target; r.steps = obj(r.steps); delete r.steps[target]; if (target === 'interview') r.result = 'pending'; });
}
function stepBack(id){
  const h = S.hires.get(id); if (!h || !canEdit()) return;
  const target = h.stage === 'rejected' ? 'interview' : h.stage === 'declined' ? 'confirm' : FLOW[FLOW.indexOf(h.stage) - 1];
  if (!target) return;
  backTo(id, target);
  toast(`${nm(h)} 退回「${TITLE[target]}」`);
}

/* ================= 證件照片 ================= */
const PH = new Map(); // 檔案 id → { state: loading|ok|err, url, mime, msg }（只存在記憶體，關掉 App 就清掉）
function b64ToBlob(b64, mime){
  const bin = atob(b64), u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new Blob([u], {type:mime});
}
function blobToB64(blob){
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1] || ''); r.onerror = () => rej(new Error('讀不到檔案')); r.readAsDataURL(blob); });
}
function photoOf(fid){
  let p = PH.get(fid);
  if (p) return p;
  p = {state:'loading'};
  PH.set(fid, p);
  AU.api('photo', {id:fid}).then(j => {
    p.state = 'ok'; p.mime = j.mime; p.url = URL.createObjectURL(b64ToBlob(j.data, j.mime));
    refreshDrawer();
  }).catch(e => { p.state = 'err'; p.msg = e.message; refreshDrawer(); });
  return p;
}
async function prepare(file){
  if (file.type === 'application/pdf') return file;
  let url;
  try {
    url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    await img.decode();
    const w = img.naturalWidth, hgt = img.naturalHeight;
    const sc = Math.min(1, 1800 / Math.max(w, hgt));
    if (sc === 1 && file.size < 1.2e6 && ALLOWED.includes(file.type)) return file;
    const c = document.createElement('canvas');
    c.width = Math.round(w * sc); c.height = Math.round(hgt * sc);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85));
    return b || file;
  } catch { return file; }
  finally { if (url) URL.revokeObjectURL(url); }
}
async function uploadOne(id, key, file, label){
  if (navigator.onLine === false) { toast('目前沒有網路，連上網路後才能上傳證件'); return; }
  const tag = id + ':' + key;
  S.uploading[tag] = true; refreshDrawer();
  try {
    const blob = await prepare(file);
    const type = blob.type || file.type;
    if (!ALLOWED.includes(type)) throw new Error('證件只能是 JPG、PNG、WebP 或 PDF');
    if (blob.size > 2000000) throw new Error('檔案太大（約 2MB 以內），請重新拍攝');
    const h0 = S.hires.get(id);
    const ext = type === 'application/pdf' ? 'pdf' : type.split('/')[1].replace('jpeg', 'jpg');
    const j = await AU.api('photoUp', {image:{mime:type, name:`${(h0 && h0.name) || '未命名'}_${label}.${ext}`, data:await blobToB64(blob)}});
    PH.set(j.photo.id, {state:'ok', mime:type, url:URL.createObjectURL(blob)});
    let old = null;
    const ok = saveHire(id, r => { r.docs = obj(r.docs); old = r.docs[key] && r.docs[key].id; r.docs[key] = {id:j.photo.id, mime:type, at:Date.now(), by:myName()}; });
    if (!ok) { AU.api('photoDel', {id:j.photo.id}).catch(() => {}); return; }
    if (old && old !== j.photo.id) AU.api('photoDel', {id:old}).catch(() => {});
    toast(`已上傳：${label}`);
  } catch (e) { toast((e && e.message) || '上傳失敗，請再試一次'); }
  finally { delete S.uploading[tag]; refreshDrawer(); }
}
async function handleFiles(input){
  const slot = S.pendingSlot; S.pendingSlot = null;
  const files = [...(input.files || [])];
  input.value = '';
  if (!slot || !files.length || !canEdit()) return;
  if (slot.key === 'other_new') {
    S.uploading[slot.id + ':other_new'] = true; refreshDrawer();
    for (let i = 0; i < files.length; i++) await uploadOne(slot.id, `other_${Date.now()}_${i}`, files[i], '其他文件');
    delete S.uploading[slot.id + ':other_new']; refreshDrawer();
  } else {
    const def = DOC_SLOTS.find(s => s.key === slot.key);
    await uploadOne(slot.id, slot.key, files[0], def ? def.label : '其他文件');
  }
}
function deletePhoto(id, key){
  const h = S.hires.get(id); if (!h || !h.docs[key] || !canEdit()) return;
  const fid = h.docs[key].id;
  S.confirm = null;
  saveHire(id, r => { r.docs = obj(r.docs); delete r.docs[key]; });
  AU.api('photoDel', {id:fid}).catch(() => {});
  toast('已刪除證件');
}
function deleteRecord(id){
  const h = S.hires.get(id); if (!h || !canEdit()) return;
  const files = Object.values(h.docs).map(d => d.id).concat(h.offer && h.offer.pdf ? [h.offer.pdf.id] : []);   // 證件照片和 Offer PDF 一起丟垃圾桶
  closeDrawer(true);
  ST.remove('hires', id);
  files.forEach(fid => AU.api('photoDel', {id:fid}).catch(() => {}));
  toast(`已刪除 ${nm(h)} 的資料`);
}

/* ================= 頁首、頁尾、同步狀態 ================= */
function renderViews(){
  const all = [...S.hires.values()];
  const inRecruit = all.filter(h => ['interview','confirm','offer'].includes(h.stage)).length;
  const inFlow = all.filter(h => ACTIVE.includes(h.stage)).length;
  let left = 0;
  for (const f of FREQS) { const d = S.checks[f.key].done; left += rtItems(f.key).filter(r => !(d[ckOf(r)] && d[ckOf(r)].at)).length; }
  const urgent = S.loaded ? overviewAlerts().filter(a => a.sev >= 2).length + (window.HROff ? HROff.urgent() : 0) : 0;
  const remN = M.meta ? mnReminders().length : 0;
  const tabs = [
    ['overview', '總覽', urgent ? `${urgent} 項緊急` : ''],
    ['cal', '行事曆', ''],
    ['recruit', '招募', S.loaded ? `${inRecruit} 人` : ''],
    ['pipeline', '新進人員<span class="vl">・勞健保</span>', S.loaded ? `${inFlow} 人` : ''],
    ['routine', '例行工作', S.loaded && left ? `未完成 ${left}` : ''],
    ...(canRoutine() ? [['apollo', 'Apollo<span class="vl"> 相關工作</span>', '']] : []),   // 2026-12-06：要讀 Apollo 的工具放在這一頁（手機只寫「Apollo」）
    ['manual', '工作手冊', S.loaded && M.meta && remN ? `${remN} 項到期` : ''],
    ['sched', '班表', S.loaded && window.HRSched && HRSched.badge() ? `${HRSched.badge()} 部門待確認` : ''],
    ...(canTemp() ? [['temp', '<span class="vl">檔期</span>臨時工', S.loaded && window.HRTemp && HRTemp.badge() ? `${HRTemp.badge()} 人上班中` : '']] : [])   // v124：有「檔期臨時工」權限才看得到（手機只寫「臨時工」）
  ];
  if (isAdmin()) tabs.push(['users', '管理', '']);
  // 徽章：桌機整句（未完成 7），手機只留數字和短字（7）；手機兩排排滿（css .views）
  const short = b => { const m = /\d+/.exec(b); return m ? m[0] : b; };
  $('#views').style.setProperty('--vc', Math.min(5, Math.max(4, Math.ceil(tabs.length / 2))));   // 手機兩排：8 個以內一排 4 個，9、10 個一排 5 個
  $('#views').innerHTML = tabs.map(([k, t, b]) =>
    `<button class="view-btn" type="button" aria-selected="${S.view === k}" data-view="${k}"><span class="vt">${t}</span>${b ? `<span class="badge"><span class="vl">${esc(b)}</span><span class="vs">${esc(short(b))}</span></span>` : ''}</button>`).join('');
}
function renderBanner(){
  const msgs = [];
  if (!((window.HR_CLOUD || {}).url || '').trim()) msgs.push('尚未設定雲端網址（config.js 的 HR_CLOUD.url），資料只存在這台裝置。');
  if (AU && AU.user() && !canEdit() && ['recruit','pipeline','overview'].includes(S.view)) msgs.push('你目前只能查看人事資料；需要修改請向管理員申請「人事資料編輯」權限。');
  const b = $('#banner');
  b.textContent = msgs.join(' ');
  b.hidden = !msgs.length;
}
function renderSync(){
  const st = ST.status(), el = $('#sync');
  const map = {loading:['busy','讀取中…'], syncing:['busy','同步中…'], pending:['busy','等待上傳'], synced:['ok','已同步'], offline:['warn','離線'], error:['bad','連線失敗']};
  const [cls, txt] = map[st.state] || ['', st.state];
  el.className = 'sync ' + cls;
  el.querySelector('span').textContent = txt;
  el.title = (st.detail ? st.detail + '。' : '') + (st.lastSync ? '上次同步 ' + new Date(st.lastSync).toLocaleTimeString('zh-TW', {hour:'2-digit', minute:'2-digit'}) + '。' : '') + '按一下立即同步';
}
function renderFoot(){
  const u = AU && AU.user();
  const me = u ? `<span>登入：<b>${esc(myName())}</b>${isAdmin() ? '（管理員）' : canEdit() ? '' : '（只能查看）'} <button type="button" class="link" data-act="logout">登出</button></span>` : '';
  const n = S.hires.size;
  let rt = 0; try { rt = FREQS.reduce((x, f) => x + rtItems(f.key, true).length, 0); } catch { rt = S.routines.size; }
  $('#foot').innerHTML = `${me}<span>${n} 筆人事資料 · ${rt} 項例行工作</span>`;
}
function showView(){
  for (const k of ['overview','cal','pipeline','routine','apollo','manual','sched','temp','users']) $('#' + k + '-view').hidden = BOX[S.view] !== k;
}

/* ================= 招募／新進人員・勞健保（同一個看板畫面，欄位不同） ================= */
const curBoard = () => S.view === 'pipeline' ? 'pipeline' : 'recruit';
const batchOn = () => S.batch && S.view === 'recruit';
function curTab(){ const b = curBoard(), t = S.tabs[b]; return BOARDS[b].some(s => s.key === t) ? t : BOARDS[b][0].key; }
const colItems = (key, useQ) => EXT.includes(key) ? extItems(key, useQ) : columnItems(key);
function renderToolbar(){
  const [y, m] = S.month.split('-'), rec = curBoard() === 'recruit', canW = canEdit();
  $('#m-label').textContent = `${y} 年 ${+m} 月`;
  $('#m-next').disabled = S.month >= curMonth();
  $('#q').placeholder = rec ? '搜尋姓名、職缺' : '搜尋姓名、職位、部門';
  $('#slot-btn').hidden = !canW || !rec;
  $('#rs-btn').hidden = !canW || !rec;
  const bb = $('#batch-btn');
  bb.hidden = !canW || !rec;
  bb.classList.toggle('on', S.batch);
  bb.setAttribute('aria-pressed', String(S.batch));
  bb.textContent = S.batch ? '結束批次整理' : '批次整理';
  $('#ins-note').hidden = rec;
  $('#rc-note').hidden = !rec;
  const rn = $('#rn-note'); rn.hidden = !rec || !canEdit(); rn.textContent = `104 小幫手：${rnLine()}`;
}
function renderStats(){
  const all = [...S.hires.values()];
  const mLabel = `${+S.month.slice(5)} 月`;
  const v = n => S.loaded ? n : '–';
  let items;
  if (curBoard() === 'recruit') {
    const interviewed = all.filter(h => inMonth(ivDay(h)));
    const hired = interviewed.filter(h => h.result === 'hired' || ACTIVE.includes(h.stage) || h.stage === 'done');
    const rejected = interviewed.filter(h => h.stage === 'rejected');
    const decided = hired.length + rejected.length;
    const rate = decided ? Math.round(hired.length / decided * 100) + '%' : '—';
    const scr = R.meta ? extItems('x_screen', false) : null, inv = R.meta ? extItems('x_invite', false) : null;
    const waiting = all.filter(h => h.stage === 'offer');
    items = [
      ['新履歷', scr ? v(scr.length) : '–', scr ? `近 ${RC_DAYS.screen} 天・推薦面試 ${scr.filter(r => r.tier === '推薦面試').length} 位` : '還沒有履歷', ''],
      ['邀約中', inv ? v(inv.length) : '–', inv ? '等應徵者選時間' : '尚未連結', ''],
      ['面試人數', v(interviewed.length), `${mLabel}面試`, ''],
      ['錄取人數', v(hired.length), `錄取率 ${S.loaded ? rate : '—'}`, ''],
      ['等報到', v(waiting.length), '已確認要來', '']
    ];
  } else {
    const active = all.filter(h => ACTIVE.includes(h.stage));
    const t = today();
    const late = active.filter(h => h.startDate && h.startDate <= t);
    const joined = all.filter(h => (ACTIVE.includes(h.stage) || h.stage === 'done') && inMonth(h.startDate));
    const done = all.filter(h => h.stage === 'done' && inMonth(doneDate(h)));
    items = [
      ['本月到職', v(joined.length), `${mLabel}報到`, ''],
      ['辦理中', v(active.length), '報到至勞健保之間', ''],
      ['已到職未加保', v(late.length), late.length ? '請立即申報加保' : '目前沒有', late.length ? 'alert' : ''],
      ['完成加保', v(done.length), `${mLabel}完成`, '']
    ];
  }
  $('#stats').innerHTML = items.map(([k, val, s, cls]) =>
    `<div class="stat ${cls}"><div class="k">${k}</div><div class="v">${val}</div><div class="s">${esc(s)}</div></div>`).join('');
}
function renderTabs(){
  const tab = curTab();
  $('#tabs').innerHTML = BOARDS[curBoard()].map(st =>
    `<button class="tab" type="button" role="tab" aria-selected="${tab === st.key}" data-tab="${st.key}">${st.title}<span>${S.loaded && (!EXT.includes(st.key) || R.meta) ? colItems(st.key).length : ''}</span></button>`).join('');
}
const chip = (text, cls) => `<span class="chip ${cls || ''}">${esc(text)}</span>`;
/* 說明收合（2026-12-03 排版整理）：short＝一直看得到的一行（HTML），long＝點「說明」才展開（HTML）。班表頁也用（window.cdHint） */
const HINT_OPEN = new Set();
const hint = (key, short, long) => `<details class="hint" data-hint="${esc(key)}"${HINT_OPEN.has(key) ? ' open' : ''}><summary>${short ? `<span class="hint-s">${short}</span>` : ''}<span class="hint-more">說明</span></summary><div class="hint-b">${long}</div></details>`;
window.cdHint = hint;
document.addEventListener('toggle', e => { const d = e.target; if (d && d.matches && d.matches('details[data-hint]')) { if (d.open) HINT_OPEN.add(d.dataset.hint); else HINT_OPEN.delete(d.dataset.hint); } }, true);
const extLink = (u, t) => httpsUrl(u) ? `<a class="link" href="${esc(u)}" target="_blank" rel="noopener">${esc(t)} ↗</a>` : '';
const decCls = s => /確認錄取|^錄取/.test(s) ? 'ok' : /不錄取|婉拒|取消/.test(s) ? 'danger' : '';
/** 試算表的面試結果／錄取決策，放在卡片上提醒 */
function sheetDecChip(h){
  const rs = extFor(h).result;
  const s = rs && (rs.dec || rs.res);
  return s ? chip(`舊紀錄：${s}`, decCls(s)) : '';
}
function startChip(h){
  const d = planStart(h);
  if (!isDate(d)) return chip('還沒有報到日');
  const n = dayDiff(today(), d);
  return n === 0 ? chip('今天報到', 'warn') : n < 0 ? chip(`預計 ${md(d)} 報到・已過`, 'warn') : chip(`預計 ${md(d)} 報到`);
}
/** 招募前三欄（試算表資料，只能看）的卡片 */
function extCardHTML(r, key){
  const chips = [], t = today();
  let text = '';
  if (key === 'x_screen') {
    chips.push(chip(r.tier + (r.score != null ? ` ${r.score} 分` : ''), r.tier === '推薦面試' ? 'ok' : ''));
    if (r.at) chips.push(chip(`${shortDT(r.at)} 收到`));
    if (r.st && r.st !== '未處理') chips.push(chip(r.st, 'warn'));
    if (r.type) chips.push(chip(r.type));
    const why = r.why.replace(/^[^：:]{0,40}[：:]\s*評分\s*\d+\s*分[，,。]?\s*/, '');
    text = [r.sum, why].filter(Boolean).map(s => `<span>${esc(s)}</span>`).join('');
  } else {
    if (r.ivD) chips.push(r.ivD === t ? chip(`今天 ${r.ivT} 面試`, 'warn') : chip(`面試 ${md(r.ivD)}${r.ivT ? ' ' + r.ivT : ''}`, r.ivD < t ? 'warn' : ''));
    else if (r.at && r.src !== 'outbox') chips.push(chip(`${shortDT(r.at)} 送出邀約`));
    if (r.ev) chips.push(evChip(r.ev));
    if (key === 'x_booked' && r.src === 'outbox') chips.push(chip('等選面試時段', 'warn'));
    else if (key === 'x_booked') chips.push(r.formFill === '已填寫' ? chip('人事表已填', 'ok') : r.formSt === '已發送' ? chip('人事表已發送') : chip(r.formSt ? `人事表${r.formSt}` : '人事表未發送', 'warn'));
    if (r.plat) chips.push(chip(r.plat));
  }
  const o = r.ob || obFor(refOf(r)), acts = [], ch = chatFor(r);
  if (o) chips.push(obChip(o));
  if (ch && ch.unread) chips.push(chip('聊聊未讀', 'warn'));
  if (canEdit()) {
    const rid_ = esc(r.id);
    const chatBtn = ch ? `<button class="btn sm${ch.unread ? ' primary' : ''}" type="button" data-ob="chat" data-row="${rid_}" data-room="${esc(ch.id)}">${ch.unread ? '回覆聊聊' : '傳聊聊'}</button>` : '';
    if (key === 'x_screen') { acts.push(`<button class="btn sm primary" type="button" data-ob="invite" data-row="${rid_}">邀約</button>`, `<button class="btn sm" type="button" data-ob="reject" data-row="${rid_}">不邀約</button>`); if (ch && ch.unread) acts.push(chatBtn); }
    else acts.push(chatBtn || `<button class="btn sm" type="button" data-ob="message" data-row="${rid_}">傳訊息</button>`);
    if (o && o.status === 'failed') acts.push(`<button class="btn sm" type="button" data-ob="retry" data-ob-id="${esc(o.id)}">重送</button>`);
    if (o && o.status === 'failed' && o.text && is104(o.to.cv)) acts.push(`<button class="btn sm" type="button" data-ob="manual" data-ob-id="${esc(o.id)}">改手動送</button>`);
    if (o && o.status === 'queued') acts.push(`<button class="btn sm ghost" type="button" data-ob="cancel" data-ob-id="${esc(o.id)}">取消送出</button>`);
    if (r.src === 'outbox' && (key === 'x_invite' || key === 'x_booked')) acts.push(`<button class="btn sm ghost" type="button" data-ob="hide" data-row="${rid_}">移除</button>`);
  }
  const links = [extLink(r.cv, '104 履歷'), extLink(r.mail, 'Gmail')].filter(Boolean).join('');
  return `<article class="card ext">
    <div class="c-head"><span class="c-name">${esc(r.name)}</span>${r.job ? `<span class="c-role">${esc(r.job)}</span>` : ''}</div>
    ${text ? `<p class="c-why">${text}</p>` : ''}
    <div class="chips">${chips.join('')}</div>
    ${o && o.status === 'failed' && o.result ? `<p class="c-why"><span class="ob-err">送出失敗：${esc(o.result)}</span></p>` : ''}
    ${links ? `<div class="c-links">${links}</div>` : ''}
    ${acts.length ? `<div class="c-act">${acts.join('')}</div>` : ''}
  </article>`;
}
function cardHTML(h){
  const id = esc(h.id), canW = canEdit();
  const chips = [], acts = [];
  // 從看板邀約連結填資料的人：填的姓名和 104 不一樣時標出來；面試到 Offer 都留著「104 履歷」
  if (h.link104 && h.link104.name && normName(h.link104.name) !== normName(h.name)) chips.push(chip(`104 上的姓名：${h.link104.name}`, 'warn'));
  if (h.link104 && h.link104.cv && ['interview', 'confirm', 'offer'].includes(h.stage)) acts.push(`<a class="btn sm ghost" href="${esc(h.link104.cv)}" target="_blank" rel="noopener">104 履歷 ↗</a>`);
  if (h.stage === 'interview') {
    const inv = extFor(h).invite, ivD = h.interviewDate || (inv && inv.ivD) || '', ivT = h.interviewDate ? h.interviewTime : (inv && inv.ivT) || '';
    if (ivD) chips.push(ivD === today() ? chip(`今天 ${ivT} 面試`, 'warn') : chip(`面試 ${md(ivD)}${ivT ? ' ' + ivT : ''}`));
    if (h.source === 'web') chips.push(chip(h.link104 ? '線上應徵・104 邀約' : '線上應徵', 'ok'));
    if (h.ivr && h.ivr.ans === 'yes') chips.push(chip('已確認會到', 'ok'));
    else if (h.ivr && h.ivr.ans === 'change') chips.push(chip(`應徵者改了時間${h.ivr.from ? `（原 ${md(h.ivr.from.slice(0, 10))}）` : ''}`, 'warn'));
    else if (h.ivr && h.ivr.queued && h.ivr.date === h.interviewDate) chips.push(chip('已傳面試提醒・等回覆'));
    else if (h.formAt) chips.push(chip(`填表 ${md(tsDate(h.formAt))}`));
    if (h.rating) chips.push(chip(`評分：${RATING[h.rating]}`, h.rating === 'D' ? 'danger' : (h.rating === 'A' || h.rating === 'B') ? 'ok' : ''));
    else if (h.comment) chips.push(chip('已填評語'));
    const dc = sheetDecChip(h); if (dc) chips.push(dc);
    const iev = (extFor(h).invite || {}).ev || ''; if (/婉拒|取消|無意願/.test(iev)) chips.push(evChip(iev));
    const jb = h.crit.ok.length ? jobFor(h) : null;
    if (jb) { const c = critCount(h, jb); chips.push(chip(`條件 ${c.n}/${c.of}`, c.of && c.n / c.of >= 0.8 ? 'ok' : '')); }
    if (canW) acts.push(
      `<button class="btn sm" type="button" data-act="comment" data-id="${id}">${h.comment ? '查看評語' : '填寫評語'}</button>`,
      `<button class="btn sm primary" type="button" data-act="hire" data-id="${id}">錄取</button>`,
      `<button class="btn sm" type="button" data-act="reject" data-id="${id}">未錄取</button>`);
  } else if (h.stage === 'confirm') {
    const s = obj(h.steps.interview);
    if (s.at) chips.push(chip(`${md(tsDate(s.at))} 錄取`));
    const dc = sheetDecChip(h); if (dc) chips.push(dc);
    if (planStart(h)) chips.push(startChip(h));
    const lo = obFor(hireLetterRef(h)); if (lo && lo.createdAt >= (s.at || 0) - 60000 && lo.type !== 'skip') chips.push(chip(`錄取通知・${{queued:'排隊中', sending:'送出中', sent:'已送出', failed:'送出失敗', canceled:'已取消'}[lo.status] || ''}`, lo.status === 'sent' ? 'ok' : lo.status === 'failed' ? 'danger' : 'warn'));
    if (h.ofr && !h.ofr.ans) chips.push(chip('等新人按接受／婉拒', 'warn'));
    const sentLetter = lo && lo.createdAt >= (s.at || 0) - 60000 && ['queued', 'sending', 'sent'].includes(lo.status);
    if (canW && (!sentLetter || !h.ofr)) acts.push(`<button class="btn sm" type="button" data-act="hire-letter" data-id="${id}">${sentLetter ? '補傳接受／婉拒按鈕' : '傳錄取通知'}</button>`);   // 舊版錄取通知沒有回覆連結，可以補傳
    if (canW) acts.push(
      `<button class="btn sm primary" type="button" data-act="join-yes" data-id="${id}">要，寄 Offer</button>`,
      `<button class="btn sm" type="button" data-act="join-no" data-id="${id}">不要</button>`);
  } else if (h.stage === 'offer') {
    const rs = extFor(h).result;
    chips.push(startChip(h));
    if (h.ofr && h.ofr.ans === 'yes') chips.push(chip(`新人已接受錄取 ${md(tsDate(h.ofr.ansAt))}`, 'ok'));
    if (h.onb) { const dc = docCount(h); chips.push(chip(`證件 ${dc.have}/${dc.need}`, dc.have >= dc.need ? 'ok' : '')); if (h.ap) chips.push(chip('入職資料已填', 'ok')); }   // 報到連結：新人上傳的證件、入職資料
    if (h.ofc && h.ofc.ans === 'yes') chips.push(chip('新人確認會準時報到', 'ok'));
    else if (h.ofc && h.ofc.ans === 'change') chips.push(chip(`報到日要調整${h.ofc.want ? '：想改到 ' + md(h.ofc.want) : ''}${h.ofc.note ? '（' + h.ofc.note + '）' : ''}`, 'warn'));
    const oev = (extFor(h).invite || {}).ev || ''; if (/^到職日期提醒/.test(oev)) chips.push(chip(`104 報到：${oev.replace('到職日期提醒', '')}`, evCls(oev)));
    if (rs && rs.offer) chips.push(chip(`Offer ${rs.offer}`, rs.offer === '已寄出' ? 'ok' : /未寄送/.test(rs.offer) ? 'warn' : ''));
    if (rs && rs.pdf) acts.push(`<a class="btn sm" href="${esc(rs.pdf)}" target="_blank" rel="noopener">Offer PDF ↗</a>`);
    if (canW) acts.push(`<button class="btn sm primary" type="button" data-act="advance" data-id="${id}">${ADV_LABEL.offer}</button>`);
  } else if (h.stage === 'done') {
    if (h.startDate) chips.push(chip(`到職 ${md(h.startDate)}`));
    const dd = doneDate(h); if (dd) chips.push(chip(`加保 ${md(dd)}`, 'ok'));
  } else {
    const due = dueInfo(h);
    chips.push(chip(due.text, due.cls));
    if (h.stage === 'docs') {
      const c = docCount(h);
      chips.push(chip(`證件 ${c.have}/${c.need}`, c.have >= c.need ? 'ok' : 'warn'));
      if (canW) {
        if (c.have) acts.push(`<button class="btn sm" type="button" data-act="open" data-id="${id}">查看證件</button>`);
        acts.push(`<button class="btn sm primary" type="button" data-act="advance" data-id="${id}">下一步 →</button>`);
      }
    } else if (canW) {
      acts.push(`<button class="btn sm primary" type="button" data-act="advance" data-id="${id}">${ADV_LABEL[h.stage]}</button>`);
    }
  }
  const role = [h.position, h.dept].filter(Boolean).join('・');
  const batch = batchOn(), picked = batch && S.sel.has(h.id);
  return `<article class="card${h.stage === 'done' ? ' is-done' : ''}${batch ? ' is-batch' : ''}${picked ? ' picked' : ''}">
    ${batch ? `<label class="pick"><input type="checkbox" data-pick="${id}"${picked ? ' checked' : ''} aria-label="選取 ${esc(nm(h))}"></label>` : ''}
    ${h.stage === 'done' ? '<span class="stamp" aria-hidden="true">已加保</span>' : ''}
    <button class="card-open" type="button" data-act="open" data-id="${id}"><span class="c-name">${esc(nm(h))}</span>${role ? `<span class="c-role">${esc(role)}</span>` : ''}</button>
    ${chips.length ? `<div class="chips">${chips.join('')}</div>` : ''}
    ${acts.length && !batch ? `<div class="c-act">${acts.join('')}</div>` : ''}
  </article>`;
}
/** 欄位最下面可展開的清單（未錄取、婉拒入職、暫緩、應徵者取消） */
/** 收合區裡放完整卡片（不推薦的人也要能邀約、不邀約） */
function foldCardsHTML(key, summary, cards){
  if (!cards.length) return '';
  return `<details class="rej" data-fold="${key}"${S.open[key] ? ' open' : ''}><summary>${esc(summary)}</summary><div class="fold-cards">${cards.join('')}</div></details>`;
}
function foldHTML(key, summary, lis){
  if (!lis.length) return '';
  const open = S.open[key] || (key === 'rej' && batchOn());
  return `<details class="rej" data-fold="${key}"${open ? ' open' : ''}><summary>${esc(summary)}</summary><ul>${lis.join('')}</ul></details>`;
}
const hireLi = h => batchOn()
  ? `<li><label><input type="checkbox" class="pick-r" data-pick="${esc(h.id)}"${S.sel.has(h.id) ? ' checked' : ''}><span class="link">${esc(nm(h))}</span></label><span>${esc(h.position)}</span></li>`
  : `<li><button class="link" type="button" data-act="open" data-id="${esc(h.id)}">${esc(nm(h))}</button><span>${esc((h.withdrawn ? '應徵者取消面試・' : '') + h.position)}</span></li>`;
const extLi = (r, note) => `<li>${r.cv ? `<a class="link" href="${esc(r.cv)}" target="_blank" rel="noopener">${esc(r.name)}</a>` : `<b>${esc(r.name)}</b>`}<span>${esc(note || r.job)}</span></li>`;
function colExtraHTML(key, mNum){
  if (key === 'interview') { const rej = rejectedItems(); return foldHTML('rej', `未錄取・${mNum} 月 ${rej.length} 位`, rej.map(hireLi)); }
  if (key === 'confirm') { const dec = declinedItems(); return foldHTML('dec', `婉拒入職・${mNum} 月 ${dec.length} 位`, dec.map(hireLi)); }
  if (key === 'x_screen' && R.meta) {
    const p = extItems('x_pause');
    const nd = R.screen.filter(r => { const ref = refOf(r), o = obFor(ref); return o && (o.type === 'skip' || o.type === 'thanks') && obDecided(o) && !S.outbox.some(x => x.to.ref === ref && x.type === 'invite' && obDecided(x)); });
    return foldCardsHTML('pause', `不推薦・近 ${RC_DAYS.screen} 天 ${p.length} 位`, p.map(r => extCardHTML(r, 'x_screen')))
      + foldHTML('noinv', `已決定不邀約・${nd.length} 位`, nd.map(r => extLi(r, obFor(refOf(r)).type === 'skip' ? '只標記不邀約' : '感謝函' + ({queued:'排隊中', sending:'送出中', sent:'已送出'}[obFor(refOf(r)).status] || ''))));
  }
  // 邀約中：應徵者婉拒就直接拿掉，不另外列「婉拒或取消」（2026-11-27 使用者要求）
  return '';
}
function renderBoard(){
  const mNum = +S.month.slice(5), stages = BOARDS[curBoard()], tab = curTab(), board = $('#board');
  board.style.setProperty('--cols', stages.length);
  board.innerHTML = stages.map(st => {
    const ext = EXT.includes(st.key);
    const items = S.loaded && (!ext || R.meta) ? colItems(st.key) : [];
    let body;
    if (!S.loaded) body = '<div class="col-empty">讀取中…</div>';
    else if (ext && !R.meta) body = `<div class="col-empty">${st.key === 'x_screen' ? '104 應徵履歷進來後會出現在這裡（hr@ 的履歷篩選程式每 5 分鐘送一次，看板自動評分）。' : '還沒有資料'}</div>`;
    else if (!items.length) body = `<div class="col-empty">${esc(S.q ? '沒有符合搜尋的人' : EMPTY[st.key])}</div>`;
    else body = items.map(x => ext ? extCardHTML(x, st.key) : cardHTML(x)).join('');
    const extra = S.loaded ? colExtraHTML(st.key, mNum) : '';
    let hint = st.key === 'done' ? `${mNum} 月完成加保` : st.hint;
    if (st.key === 'x_screen' && R.meta && R.meta.lastMail) hint = `上次收信 ${shortDT(R.meta.lastMail)}・7 天內 ${R.meta.mail7} 封`;
    const allPicked = items.length && items.every(h => S.sel.has(h.id));
    const colPick = batchOn() && !ext && items.length ? `<button class="col-pick" type="button" data-pick-col="${st.key}">${allPicked ? '取消全選' : '全選'}</button>` : '';
    return `<section class="col${tab === st.key ? ' is-tab' : ''}${ext ? ' is-ext' : ''}" aria-labelledby="col-${st.key}">
      <header class="col-h">${st.n ? `<span class="col-n">${st.n}</span>` : '<span class="col-n fin">✓</span>'}<h2 class="col-t" id="col-${st.key}">${st.title}</h2><span class="col-c">${S.loaded && (!ext || R.meta) ? items.length : ''}</span>${colPick}</header>
      <p class="col-hint">${esc(hint)}</p>
      <div class="col-body">${body}${extra}</div>
    </section>`;
  }).join('');
  board.querySelectorAll('details[data-fold]').forEach(det => det.addEventListener('toggle', () => { S.open[det.dataset.fold] = det.open; }));
}

/* ================= 面試時段（線上應徵表單 apply.html 讓應徵者選） =================
 * 像 Google 日曆的預約時間表：設定每週固定可以面試的時間（slots 裡 id '_week' 的一筆），
 * 系統自動產生未來幾天的時段（id 'w日期T時間'）；某個時段不要了就「關閉」（存一筆同 id、closed 的紀錄蓋過去）。
 * 另外也可以加開單次時段（隨機 id，照舊）。產生規則和雲端後端 Code.gs 的 slotExpand_ 相同，改一邊要改另一邊。 */
const APPLY_URL = new URL('apply.html', location.href).href.replace(/[?#].*$/, '');
const ONBOARD_URL = new URL('onboard.html', location.href).href.replace(/[?#].*$/, '');
const INVITE_URL = new URL('invite.html', location.href).href.replace(/[?#].*$/, '');
const OK_URL = new URL('ok.html', location.href).href.replace(/[?#].*$/, '');
const REPLY_URL = new URL('reply.html', location.href).href.replace(/[?#].*$/, '');
const SL = {confirm:null, msg:'', msgErr:false, wk:null, dirty:false, copyFrom:null};
const WD_ = '日一二三四五六';
const SL_DURS = [15, 20, 30, 45, 60, 90, 120];
const SL_AHEAD = [7, 14, 21, 30, 60];
const SL_NOTICE = [0, 1, 2, 3, 4, 6, 12, 24, 48];
const dayLabel = s => { const d = new Date(s + 'T00:00:00'); return `${d.getMonth() + 1}/${d.getDate()}（${WD_[d.getDay()]}）`; };
const slHm = s => { const m = /^(\d{2}):(\d{2})$/.exec(String(s || '')); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : -1; };
const slFmt = n => pad(Math.floor(n / 60)) + ':' + pad(n % 60);
const slNum = (v, lo, hi, dft) => { const n = Number(v); return v !== '' && v != null && Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : dft; };
/** 每週規則（存的格式：days 的值是 [['15:00','16:30'], …]） */
function slWeekNorm(w){
  if (!w || typeof w !== 'object') return null;
  const days = {};
  for (let d = 0; d < 7; d++) days[d] = (w.days && Array.isArray(w.days[d]) ? w.days[d] : [])
    .filter(r => Array.isArray(r) && slHm(r[0]) >= 0 && slHm(r[1]) > slHm(r[0])).map(r => [r[0], r[1]]).slice(0, 12);
  return {on: w.on !== false, dur: SL_DURS.includes(Number(w.dur)) ? Number(w.dur) : 30, cap: slNum(w.cap, 1, 20, 1), ahead: slNum(w.ahead, 1, 90, 14), notice: slNum(w.notice, 0, 72, 2), days};
}
const slWeekStored = () => slWeekNorm(ST.get('slots', '_week'));
const slNowStr = () => { const d = new Date(); return today() + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
/** 最晚可以預約的時間點（現在＋notice 小時） */
const slCut = week => { const d = new Date(Date.now() + (week ? week.notice : 0) * 3600000); return ymd(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
/** 單次時段＋每週規則產生的時段（和 Code.gs slotExpand_ 相同） */
function slotExpand(week){
  const out = [], seen = new Set();
  ST.list('slots').forEach(s => {
    if (!s || s.id === '_week' || !isDate(s.date) || slHm(s.time) < 0) return;
    out.push({id:String(s.id), date:s.date, time:s.time, cap:Math.max(1, Number(s.cap) || 1), closed:!!s.closed, rec:true, ovr:!!s.gen});
    seen.add(String(s.id)); seen.add(s.date + 'T' + s.time);
  });
  if (week && week.on) {
    const t0 = today();
    for (let i = 0; i < week.ahead; i++) {
      const date = addDays(t0, i), wd = new Date(date + 'T00:00:00').getDay();
      week.days[wd].forEach(r => {
        for (let t = slHm(r[0]); t + week.dur <= slHm(r[1]); t += week.dur) {
          const time = slFmt(t), id = 'w' + date + 'T' + time;
          if (seen.has(id) || seen.has(date + 'T' + time)) continue;
          seen.add(id); seen.add(date + 'T' + time);
          out.push({id, date, time, cap:week.cap, closed:false, gen:true});
        }
      });
    }
  }
  return out;
}
function slotList(){ return slotExpand(slWeekStored()).sort((a, b) => (a.date + a.time) < (b.date + b.time) ? -1 : 1); }
function slotBookings(){
  const m = new Map();
  for (const h of S.hires.values()) if (h.slotId) { if (!m.has(h.slotId)) m.set(h.slotId, []); m.get(h.slotId).push(h); }
  return m;
}
const slEmptyWeek = () => ({on:true, dur:30, cap:1, ahead:14, notice:2, days:{0:[], 1:[], 2:[], 3:[], 4:[], 5:[], 6:[]}});
function openSlots(){
  if (!canEdit()) return;
  SL.confirm = null; SL.msg = ''; SL.copyFrom = null;
  if (!SL.dirty) SL.wk = JSON.parse(JSON.stringify(slWeekStored() || slEmptyWeek()));   // 上次沒儲存的變更還留著
  renderSlots(); $('#slm').hidden = false; document.documentElement.classList.add('lock');
}
function closeSlots(){
  if (SL.dirty && $('#sw-on')) { slReadWeek(); toast('每週時間還沒儲存，再打開「面試時段」還在'); }
  $('#slm').hidden = true; if ($('#drawer').hidden) document.documentElement.classList.remove('lock');
}
/** 依目前編輯中的每週設定，未來幾天會有幾個時段 */
function slWeekCount(w){
  let n = 0;
  for (let i = 0; i < w.ahead; i++) {
    const wd = new Date(addDays(today(), i) + 'T00:00:00').getDay();
    w.days[wd].forEach(r => { const a = slHm(r[0]), b = slHm(r[1]); if (a >= 0 && b > a) n += Math.floor((b - a) / w.dur); });
  }
  return n;
}
function slWeekHTML(){
  const w = SL.wk, opt = (list, v, f) => list.map(x => `<option value="${x}"${x === v ? ' selected' : ''}>${f(x)}</option>`).join('');
  const rows = [0, 1, 2, 3, 4, 5, 6].map(d => {
    const rs = w.days[d];
    const ranges = rs.length ? rs.map((r, i) => `<div class="sw-rg">
        <input type="time" step="300" class="sw-t" data-d="${d}" data-i="${i}" data-k="0" value="${esc(r[0])}" aria-label="週${WD_[d]}第 ${i + 1} 段開始">
        <span aria-hidden="true">–</span>
        <input type="time" step="300" class="sw-t" data-d="${d}" data-i="${i}" data-k="1" value="${esc(r[1])}" aria-label="週${WD_[d]}第 ${i + 1} 段結束">
        <button class="btn sm ghost icon-txt" type="button" data-sl="rg-del" data-d="${d}" data-i="${i}" aria-label="刪除週${WD_[d]}這一段" title="刪除這一段">⊘</button>
      </div>`).join('') : '<p class="sw-off">不開放預約</p>';
    const copy = SL.copyFrom === d ? `<div class="sw-copy" role="group" aria-label="把週${WD_[d]}的時間複製到">
        <span>複製到：</span>${[0, 1, 2, 3, 4, 5, 6].filter(x => x !== d).map(x => `<label><input type="checkbox" class="sw-cp" value="${x}">週${WD_[x]}</label>`).join('')}
        <button class="btn sm primary" type="button" data-sl="cp-yes" data-d="${d}">套用</button><button class="btn sm ghost" type="button" data-sl="cp-no">取消</button></div>` : '';
    return `<div class="sw-day"><span class="sw-dn">週${WD_[d]}</span><div class="sw-rgs">${ranges}${copy}</div>
      <span class="sw-acts"><button class="btn sm ghost" type="button" data-sl="rg-add" data-d="${d}" aria-label="週${WD_[d]}加一段時間" title="加一段時間">＋</button>${rs.length ? `<button class="btn sm ghost" type="button" data-sl="cp" data-d="${d}" aria-label="把週${WD_[d]}的時間複製到其他天" title="複製到其他天">複製</button>` : ''}</span></div>`;
  }).join('');
  const bad = [0, 1, 2, 3, 4, 5, 6].some(d => w.days[d].some(r => !(slHm(r[0]) >= 0 && slHm(r[1]) > slHm(r[0]))));
  return `<section class="sw" aria-labelledby="sw-h">
    <div class="sw-head"><h3 id="sw-h">每週可預約時間</h3>
      <label class="sw-on"><input type="checkbox" id="sw-on"${w.on ? ' checked' : ''}> 開放每週預約</label></div>
    <p class="note lead">像 Google 日曆的預約時間表：設定每週固定可以面試的時間，系統自動切成一個個時段讓應徵者選。某一天不行，就在下面的時段清單按「關閉」。</p>
    <div class="sw-opts">
      <div class="f"><label for="sw-dur">預約時間長度</label><select class="inp" id="sw-dur">${opt(SL_DURS, w.dur, x => x + ' 分鐘')}</select></div>
      <div class="f"><label for="sw-cap">每個時段幾人</label><input id="sw-cap" type="number" min="1" max="20" value="${esc(String(w.cap))}"></div>
      <div class="f"><label for="sw-ahead">開放預約</label><select class="inp" id="sw-ahead">${opt(SL_AHEAD.includes(w.ahead) ? SL_AHEAD : [...SL_AHEAD, w.ahead].sort((a, b) => a - b), w.ahead, x => `未來 ${x} 天`)}</select></div>
      <div class="f"><label for="sw-notice">最晚預約</label><select class="inp" id="sw-notice">${opt(SL_NOTICE.includes(w.notice) ? SL_NOTICE : [...SL_NOTICE, w.notice].sort((a, b) => a - b), w.notice, x => x ? `面試前 ${x} 小時` : '開始前都可以')}</select></div>
    </div>
    <div class="sw-days">${rows}</div>
    <div class="sw-foot">
      <span class="sw-sum" id="sw-sum">${bad ? '<span class="ob-err">有時間段的結束早於開始，請修正。</span>' : w.on ? `依這個設定，未來 ${w.ahead} 天共 ${slWeekCount(w)} 個時段。` : '目前不開放每週預約（只有另外加開的單次時段）。'}${SL.dirty ? '<b>（還沒儲存）</b>' : ''}</span>
      ${SL.dirty ? '<button class="btn sm ghost" type="button" data-sl="wk-reset">還原</button>' : ''}
      <button class="btn sm primary" type="button" data-sl="wk-save"${SL.dirty && !bad ? '' : ' disabled'}>儲存每週時間</button>
    </div>
  </section>`;
}
function renderSlots(){
  const root = $('#sl-body'), t = today();
  if (!SL.wk) SL.wk = JSON.parse(JSON.stringify(slWeekStored() || slEmptyWeek()));
  if (!SL.dirty) { const st = slWeekStored(); if (st) SL.wk = JSON.parse(JSON.stringify(st)); }   // 別人改了、自己沒在改 → 跟著更新
  const keep = {}; root.querySelectorAll('.sl-add input').forEach(i => { if (i.id) keep[i.id] = i.value; });
  const cut = slCut(slWeekStored()), books = slotBookings();
  const all = slotList(), have = new Set(all.map(s => s.id));
  // 有人預約、但已經不在規則裡的時段（例如改了每週時間），照樣列出來
  for (const [id, hs] of books) if (!have.has(id)) { const h = hs[0]; if (isDate(h.interviewDate) && h.interviewDate >= t) all.push({id, date:h.interviewDate, time:h.interviewTime || '', cap:hs.length, closed:false, orphan:true}); }
  all.sort((a, b) => (a.date + a.time) < (b.date + b.time) ? -1 : 1);
  const upcoming = all.filter(s => s.date >= t);
  const byDay = new Map();
  upcoming.forEach(s => { if (!byDay.has(s.date)) byDay.set(s.date, []); byDay.get(s.date).push(s); });
  const days = [...byDay.entries()].map(([d, list]) => {
    const anyOpen = list.some(s => !s.closed && !s.orphan);
    return `<section class="sl-day"><h3>${dayLabel(d)}<button class="btn sm ghost" type="button" data-sl="${anyOpen ? 'day-close' : 'day-open'}" data-date="${esc(d)}">${anyOpen ? '關閉這一天' : '重新開放這一天'}</button></h3>${list.map(s => {
      const who = books.get(s.id) || [], full = who.length >= s.cap, sid = esc(s.id), late = (s.date + 'T' + s.time) <= cut;
      const acts = s.orphan ? '' : SL.confirm === s.id
        ? `<button class="btn sm danger-solid" type="button" data-sl="del-yes" data-id="${sid}">確定刪除</button><button class="btn sm ghost" type="button" data-sl="cancel">取消</button>`
        : `<button class="btn sm ghost" type="button" data-sl="toggle" data-id="${sid}">${s.closed ? '重新開放' : '關閉'}</button>${who.length || s.gen || s.ovr ? '' : `<button class="btn sm ghost danger" type="button" data-sl="del" data-id="${sid}">刪除</button>`}`;
      const cnt = s.orphan ? '已不在每週時間內' : s.closed ? '已關閉' : full ? `<b>額滿</b> ${who.length}/${s.cap}` : late ? `${who.length}/${s.cap}・已截止預約` : `${who.length}/${s.cap} 人`;
      return `<div class="sl-row${s.closed ? ' closed' : ''}"><span class="sl-time">${esc(s.time)}</span>
        <span class="sl-cnt">${cnt}${s.rec && !s.ovr ? '<span class="sl-tag">單次</span>' : ''}</span>
        <span class="sl-who">${who.map(h => `<button class="link" type="button" data-sl="open" data-id="${esc(h.id)}">${esc(nm(h))}</button>`).join('') || '<span class="muted">還沒有人預約</span>'}</span>
        <span class="sl-acts">${acts}</span></div>`;
    }).join('')}</section>`;
  }).join('');
  root.innerHTML = `
    <div class="f"><span class="lbl">應徵連結（傳給應徵者，不用登入）</span>
      <div class="sl-link"><input id="sl-url" readonly value="${esc(APPLY_URL)}" aria-label="應徵連結"><button class="btn sm" type="button" data-sl="copy">複製</button><a class="btn sm" href="${esc(APPLY_URL)}" target="_blank" rel="noopener">開啟</a></div>
      <p class="note lead" style="margin-top:6px">應徵者打開連結，先選一個還有空位的時段，再填人事資料表；送出後直接出現在「招募」頁的「面試」，面試日期和時間都會帶入。用 LINE 傳時在網址後面加 <code>?openExternalBrowser=1</code>。</p></div>
    ${slWeekHTML()}
    <details class="sl-more"${keep['sl-date'] || keep['sl-times'] ? ' open' : ''}><summary>另外加開單次時段</summary>
      <form class="sl-add" id="sl-form" novalidate>
        <div class="f"><label for="sl-date">日期</label><input id="sl-date" type="date" value="${esc(keep['sl-date'] || '')}"></div>
        <div class="f"><label for="sl-times">時間（可以一次填多個，用空白或逗號分開）</label><input id="sl-times" placeholder="例如 10:00 10:30 14:00" value="${esc(keep['sl-times'] || '')}"></div>
        <div class="f"><label for="sl-cap">每個時段幾人</label><input id="sl-cap" type="number" min="1" max="20" value="${esc(keep['sl-cap'] || '1')}"></div>
        <button class="btn primary" type="submit">新增時段</button>
      </form>
    </details>
    <p class="imp-msg${SL.msgErr ? ' err' : ''}" id="sl-msg" role="status">${esc(SL.msg)}</p>
    <h3 class="sl-list-h">接下來的時段</h3>
    ${days || '<p class="rt-empty">還沒有今天以後的面試時段。設定上面的「每週可預約時間」後按「儲存每週時間」，或另外加開單次時段。</p>'}`;
}
/** 編輯中的每週設定：讀畫面上的欄位（不重畫，免得游標跳走） */
function slReadWeek(){
  const w = SL.wk;
  w.on = $('#sw-on').checked;
  w.dur = Number($('#sw-dur').value) || 30;
  w.cap = slNum($('#sw-cap').value, 1, 20, 1);
  w.ahead = Number($('#sw-ahead').value) || 14;
  w.notice = Number($('#sw-notice').value) || 0;
  document.querySelectorAll('#sl-body .sw-t').forEach(i => { const r = w.days[i.dataset.d][i.dataset.i]; if (r) r[+i.dataset.k] = i.value; });
}
function slWeekEdited(full){
  slReadWeek(); SL.dirty = true;
  if (full) renderSlots();
  else { const tmp = document.createElement('div'); tmp.innerHTML = slWeekHTML(); $('#sw-sum').parentElement.replaceWith(tmp.querySelector('.sw-foot')); }
}
function slSaveWeek(){
  slReadWeek();
  const w = SL.wk, days = {};
  for (let d = 0; d < 7; d++) {
    days[d] = w.days[d].filter(r => r[0] || r[1]);
    if (days[d].some(r => !(slHm(r[0]) >= 0 && slHm(r[1]) > slHm(r[0])))) { SL.msg = `週${WD_[d]}有一段時間的結束早於開始（或沒填完整），請修正。`; SL.msgErr = true; renderSlots(); return; }
    days[d].sort((a, b) => slHm(a[0]) - slHm(b[0]));
  }
  ST.save('slots', {id:'_week', on:w.on, dur:w.dur, cap:w.cap, ahead:w.ahead, notice:w.notice, days, updatedAt:Date.now(), updatedBy:myName()});
  SL.wk = JSON.parse(JSON.stringify(slWeekNorm(ST.get('slots', '_week'))));
  SL.dirty = false; SL.copyFrom = null;
  SL.msg = w.on ? `已儲存每週時間，未來 ${w.ahead} 天共 ${slWeekCount(SL.wk)} 個時段，應徵連結上馬上看得到。` : '已儲存：不開放每週預約。'; SL.msgErr = false;
  renderSlots();
}
/** 關閉／重新開放一個時段：產生的時段用一筆同 id 的紀錄蓋過去，重新開放就刪掉那筆 */
function slToggle(s, close){
  const cur = ST.get('slots', s.id);
  if (s.gen && close) ST.save('slots', {id:s.id, date:s.date, time:s.time, cap:s.cap, closed:true, gen:true, createdAt:Date.now(), createdBy:myName()});
  else if (s.ovr && !close) ST.remove('slots', s.id);
  else if (cur) ST.save('slots', Object.assign(JSON.parse(JSON.stringify(cur)), {closed:close}));
}
function addSlots(){
  const date = $('#sl-date').value, cap = Math.min(20, Math.max(1, parseInt($('#sl-cap').value, 10) || 1));
  const fail = t => { SL.msg = t; SL.msgErr = true; renderSlots(); };
  const times = [...new Set(($('#sl-times').value.match(/\d{1,2}[:：]\d{2}/g) || []).map(x => { const [h, m] = x.replace('：', ':').split(':'); return pad(+h) + ':' + m; }))].filter(x => /^([01]\d|2[0-3]):[0-5]\d$/.test(x));
  if (!isDate(date)) return fail('請選日期。');
  if (date < today()) return fail('不能新增過去的日期。');
  if (!times.length) return fail('請填時間，例如 10:00 14:30。');
  const have = new Set(slotList().filter(s => s.date === date && !s.gen).map(s => s.time));
  const fresh = times.filter(x => !have.has(x)), now = Date.now(), by = myName();
  if (fresh.length) ST.saveMany('slots', fresh.map(time => ({id:rid('s'), date, time, cap, closed:false, createdAt:now, createdBy:by})));
  $('#sl-times').value = '';
  SL.msg = `已新增 ${dayLabel(date)} ${fresh.length} 個時段${times.length > fresh.length ? `（${times.length - fresh.length} 個已經有了）` : ''}。`; SL.msgErr = false;
  renderSlots();
}

/* ================= 批次整理（勾選多人一次錄取、未錄取、刪除） ================= */
const defaultBatchDate = () => ymd(new Date(Date.now() - 30 * 86400000));
function setBatch(on){
  S.batch = !!on && canEdit(); S.sel.clear(); S.batchConfirm = false;
  render();
}
function togglePick(id, on){
  if (on === undefined) on = !S.sel.has(id);
  if (on) S.sel.add(id); else S.sel.delete(id);
  S.batchConfirm = false;
  renderBoard(); renderBatchBar();
}
function togglePickCol(key){
  const items = columnItems(key), all = items.length && items.every(h => S.sel.has(h.id));
  items.forEach(h => { if (all) S.sel.delete(h.id); else S.sel.add(h.id); });
  S.batchConfirm = false;
  renderBoard(); renderBatchBar();
}
function pickBefore(date){
  if (!isDate(date)) { toast('請先選日期'); return; }
  const list = [...S.hires.values()].filter(visible).filter(h => h.stage === 'interview' && ivDay(h) && ivDay(h) <= date);
  list.forEach(h => S.sel.add(h.id));
  S.batchConfirm = false;
  renderBoard(); renderBatchBar();
  toast(list.length ? `選取了 ${list.length} 位 ${md(date)} 前（含當天）填表的面試者` : `沒有 ${md(date)} 前填表、還在「面試」的人`);
}
function batchPhotoCount(){ let n = 0; S.sel.forEach(id => { const h = S.hires.get(id); if (h) n += Object.keys(h.docs).length; }); return n; }
function renderBatchBar(){
  const bar = $('#batch-bar'), pv = $('#pipeline-view');
  if (!batchOn()) { bar.hidden = true; pv.classList.remove('batching'); return; }
  for (const id of [...S.sel]) if (!S.hires.has(id)) S.sel.delete(id);
  const n = S.sel.size, dis = n ? '' : ' disabled', photos = batchPhotoCount();
  bar.hidden = false; pv.classList.add('batching');
  bar.innerHTML = `<div class="batch-in">
    <span class="batch-n">已選 <b>${n}</b> 人</span>
    ${S.batchConfirm
      ? `<span class="batch-confirm">確定刪除這 ${n} 人的所有資料？${photos ? `${photos} 份證件照片會一併刪除（雲端硬碟垃圾桶保留 30 天）。` : ''}刪除後不會再被表單自動匯入加回來。</span><button class="btn sm danger-solid" type="button" data-b="del-yes">確定刪除</button><button class="btn sm ghost" type="button" data-b="del-no">取消</button>`
      : `<button class="btn sm primary" type="button" data-b="hire"${dis}>錄取</button><button class="btn sm" type="button" data-b="reject"${dis}>未錄取</button><button class="btn sm ghost danger" type="button" data-b="del"${dis}>刪除</button><button class="btn sm ghost" type="button" data-b="clear"${dis}>清除選取</button>`}
    <span class="batch-date"><label for="batch-date">選取</label><input type="date" id="batch-date" value="${esc(S.batchDate || defaultBatchDate())}"><span>前（含當天）填表、還在「面試」這一步的人</span><button class="btn sm" type="button" data-b="pick-date">選取</button></span>
    <span class="sp"></span><button class="btn sm" type="button" data-b="done">結束批次整理</button>
  </div>`;
}
function batchStage(hired){
  if (!canEdit()) return;
  const recs = [], before = []; let skipped = 0;
  const now = Date.now(), by = myName();
  S.sel.forEach(id => {
    const h = S.hires.get(id), cur = ST.get('hires', id);
    if (!h || !cur) return;
    if (h.stage !== 'interview') { if (!(h.stage === 'rejected' && !hired)) skipped++; return; }
    before.push(JSON.parse(JSON.stringify(cur)));
    const r = JSON.parse(JSON.stringify(cur));
    r.stage = hired ? 'confirm' : 'rejected'; r.result = hired ? 'hired' : 'rejected';
    r.steps = obj(r.steps); r.steps.interview = {at:now, by};
    r.updatedAt = now; r.updatedBy = by;
    recs.push(r);
  });
  if (recs.length) ST.saveMany('hires', recs);
  S.sel.clear(); S.batchConfirm = false;
  const skip = skipped ? `（${skipped} 人不在「面試」這一步，沒有改）` : '';
  toast(recs.length ? `${recs.length} 人${hired ? '已錄取，移到「確認入職」' : '已標記為未錄取'}${skip}` : `沒有可以改的人${skip}`, recs.length ? () => ST.saveMany('hires', before) : null);
  render();
}
function batchDelete(){
  if (!canEdit()) return;
  const ids = [...S.sel].filter(id => S.hires.has(id));
  const files = [], before = [];
  ids.forEach(id => { const h = S.hires.get(id); Object.values(h.docs).forEach(d => files.push(d.id)); if (h.offer && h.offer.pdf) files.push(h.offer.pdf.id); const cur = ST.get('hires', id); if (cur) before.push(JSON.parse(JSON.stringify(cur))); });
  ST.removeMany('hires', ids);
  files.forEach(fid => AU.api('photoDel', {id:fid}).catch(() => {}));
  S.sel.clear(); S.batchConfirm = false;
  toast(`已刪除 ${ids.length} 人的資料`, files.length ? null : () => ST.saveMany('hires', before));
  render();
}

/* ================= 總覽 ================= */
function overviewAlerts(){
  const t = today(), out = [];
  for (const h of S.hires.values()) {
    if (h.stage === 'offer') {   // 等報到：報到日到了提醒按「已報到」
      const p = planStart(h);
      if (isDate(p)) { const d = dayDiff(t, p); if (d < 0) out.push({h, sev:1, text:`預計 ${md(p)} 報到・還沒按已報到`, cls:'warn', d:p}); else if (d === 0) out.push({h, sev:1, text:'今天報到', cls:'warn', d:p}); }
      continue;
    }
    if (!ACTIVE.includes(h.stage)) continue;
    if (!h.startDate) { out.push({h, sev:0, text:'未填到職日', cls:''}); continue; }
    const d = dayDiff(t, h.startDate);
    if (d < 0) out.push({h, sev:3, text:`已到職 ${-d} 天・未加保`, cls:'danger'});
    else if (d === 0) out.push({h, sev:2, text:'今日到職・須當日加保', cls:'warn'});
    else if (d <= 3) out.push({h, sev:1, text:`${d} 天後到職`, cls:'warn'});
  }
  return out.sort((a, b) => b.sev - a.sev || cmpDate(a.d || a.h.startDate, b.d || b.h.startDate));
}
function renderOverview(){
  const root = $('#overview-view');
  const act = document.activeElement, aid = act && root.contains(act) ? act.id : null;
  let sel = null;
  try { if (aid && typeof act.selectionStart === 'number') sel = [act.selectionStart, act.selectionEnd]; } catch {}
  const d = new Date();
  const dateLabel = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}（${'日一二三四五六'[d.getDay()]}）`;
  let alertBody;
  if (!S.loaded) alertBody = '<p class="rt-empty">讀取中…</p>';
  else {
    const rows = overviewAlerts().map(a =>
      `<li><button class="ov-row" type="button" data-open="${esc(a.h.id)}"><span class="ov-who"><span class="ov-name">${esc(nm(a.h))}</span><span class="ov-sub">${esc([a.h.position, '目前：' + TITLE[a.h.stage]].filter(Boolean).join('・'))}</span></span>${chip(a.text, a.cls)}</button></li>`).join('');
    const cnt = st => [...S.hires.values()].filter(h => h.stage === st).length;
    const pending = cnt('interview'), confirming = cnt('confirm');
    const docsMissing = [...S.hires.values()].filter(h => h.stage === 'docs' && !docsReady(h)).length;
    const fresh = R.meta ? extItems('x_screen', false) : [], top = fresh.filter(r => r.tier === '推薦面試').length;
    const remRows = (M.meta ? mnReminders() : []).map(x => `<li${!x.c && mnOneOff(x.i) && canFin() ? ` class="ov-chk"><input type="checkbox" class="mn-fin" data-mn-fin="${esc(x.i.id)}" aria-label="標示完成：${esc(x.i.title)}">` : '>'}<button class="ov-row" type="button" ${x.c ? `data-go="routine" data-focus="rt:${esc(x.i.id)}"` : `data-mn-go="${esc(x.i.id)}"`}><span class="ov-who"><span class="ov-name">${esc(x.d.label || x.i.title)}</span><span class="ov-sub">${esc(x.i.title)}${x.c ? '・例行工作' : '・工作手冊'}・${x.date.replace(/-/g, '/')}</span></span>${chip(dueText(x.n), x.n <= 7 ? 'warn' : '')}</button></li>`).join('');
    const rtRows = rtDueAlerts().map(x => `<li><button class="ov-row" type="button" data-go="routine" data-focus="rt:${esc(x.r.id)}"><span class="ov-who"><span class="ov-name">${esc(x.r.title)}</span><span class="ov-sub">例行工作・最後完成日 ${x.dl.replace(/-/g, '/')}${x.r.due && !x.r.sheet ? '・' + esc(x.r.due) : ''}</span></span>${chip(x.n < 0 ? `已過 ${-x.n} 天・還沒打勾` : dueText(x.n), 'warn')}</button></li>`).join('');
    const nfFail = new Map();   // 同一則通知、同一個對象合併（次數、最近一次）
    for (const l of (canRoutine() && NF.st && Array.isArray(NF.st.log) ? NF.st.log : [])) {
      if (!l || l.ok || !(Date.now() - Number(l.at) < 3 * 86400000)) continue;
      const k = (l.title || '') + '\u0001' + (l.to || ''), g = nfFail.get(k);
      if (g) { g.n++; if (Number(l.at) > Number(g.at)) g.at = l.at; } else nfFail.set(k, {title:l.title, to:l.to, at:l.at, n:1});
    }
    const nfRows = [...nfFail.values()].sort((a, b) => Number(b.at) - Number(a.at)).slice(0, 3)
      .map(l => `<li><button class="ov-row" type="button" data-go="routine" data-focus="nf"><span class="ov-who"><span class="ov-name">LINE 通知沒發出去：${esc(l.title)}</span><span class="ov-sub">${esc(l.to)}・${l.n > 1 ? '最近一次 ' : ''}${esc(new Date(l.at).toLocaleString('zh-TW', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'}))}</span></span>${chip(l.n > 1 ? `沒發出去 ${l.n} 次` : '沒發出去', 'warn')}</button></li>`).join('');
    const offRows = window.HROff ? HROff.alertRows() : '';   // v106：離職的人到最後工作日還沒退保
    alertBody = (rows || offRows || rtRows || nfRows || remRows ? `<ul class="ov-list">${rows}${offRows}${rtRows}${nfRows}${remRows}</ul>` : '<p class="rt-empty">目前沒有報到、加保或到期事項需要處理。</p>')
      + (docsMissing ? `<button class="ov-more" type="button" data-go="pipeline" data-tab="docs">已報到、證件還沒上傳 ${docsMissing} 位 →</button>` : '')
      + (window.HRSched && HRSched.badge() ? `<button class="ov-more" type="button" data-go="sched">班表：${HRSched.badge()} 個部門送出了，等你確認鎖定 →</button>` : '')
      + (S.chat.unread ? `<button class="ov-more" type="button" data-go="recruit" data-tab="x_screen">104 聊聊未讀 ${S.chat.unread} 則 →</button>` : '')
      + (S.outbox.some(o => o.status === 'failed') ? `<button class="ov-more" type="button" data-go="recruit" data-tab="x_screen">104 送出失敗 ${S.outbox.filter(o => o.status === 'failed').length} 筆 →</button>` : '')
      + (confirming ? `<button class="ov-more" type="button" data-go="recruit" data-tab="confirm">錄取待確認入職 ${confirming} 位 →</button>` : '')
      + (pending ? `<button class="ov-more" type="button" data-go="recruit" data-tab="interview">面試待決定 ${pending} 位 →</button>` : '')
      + (fresh.length ? `<button class="ov-more" type="button" data-go="recruit" data-tab="x_screen">新履歷 ${fresh.length} 位${top ? `（推薦面試 ${top} 位）` : ''} →</button>` : '');
  }
  const fm = s => {
    const n = !S.loaded ? '–' : EXT.includes(s.key) ? (R.meta ? extItems(s.key, false).length : '–') : [...S.hires.values()].filter(h => h.stage === s.key).length;
    return `<button class="fm" type="button" data-go="${s.board}" data-tab="${s.key}"><span class="fm-n">${n}</span><span class="fm-t">${s.title}</span></button>`;
  };
  const pl = BOARDS.pipeline.filter(s => s.key !== 'done');
  const flow = `<h3 class="fm-h">招募</h3><div class="flow-mini fm-row" style="--n:${BOARDS.recruit.length}">${BOARDS.recruit.map(fm).join('')}</div>`
    + `<h3 class="fm-h">新進人員・勞健保</h3><div class="flow-mini fm-row" style="--n:${pl.length}">${pl.map(fm).join('')}</div>`;
  const t0 = today();
  // 近期面試：看板上的人（面試日期沒填就用試算表的面試時間）＋試算表裡已約、還沒填人事資料表的人
  const ups = [...S.hires.values()].filter(h => h.stage === 'interview').map(h => {
    const inv = h.interviewDate ? null : extFor(h).invite;
    return {h, d:h.interviewDate || (inv && inv.ivD) || '', t:h.interviewDate ? h.interviewTime : (inv && inv.ivT) || '', sub:[h.position, h.source === 'web' ? '線上應徵' : ''].filter(Boolean).join('・')};
  }).concat(R.meta ? extItems('x_booked', false).map(r => ({r, d:r.ivD, t:r.ivT, sub:[r.job, r.formFill === '已填寫' ? '人事表已填' : '人事表未填'].filter(Boolean).join('・')})) : [])
    .filter(x => isDate(x.d) && x.d >= t0)
    .sort((a, b) => (a.d + (a.t || '99:99')) < (b.d + (b.t || '99:99')) ? -1 : 1);
  const upRow = x => `<li><button class="ov-row" type="button" ${x.h ? `data-open="${esc(x.h.id)}"` : 'data-go="recruit" data-tab="x_booked"'}><span class="ov-who"><span class="ov-name">${esc(x.h ? nm(x.h) : x.r.name)}</span><span class="ov-sub">${esc(x.sub)}</span></span>${chip((x.d === t0 ? '今天' : dayLabel(x.d)) + (x.t ? ' ' + x.t : ''), x.d === t0 ? 'warn' : '')}</button></li>`;
  const upHTML = !S.loaded ? '<p class="rt-empty">讀取中…</p>' : ups.length
    ? `<ul class="ov-list">${ups.slice(0, 8).map(upRow).join('')}</ul>${ups.length > 8 ? `<button class="ov-more" type="button" data-go="recruit" data-tab="interview">還有 ${ups.length - 8} 位 →</button>` : ''}`
    : '<p class="rt-empty">接下來沒有排定的面試。</p>';
  root.innerHTML = `<p class="ov-date">今天 ${dateLabel}</p>
    <div class="ov-grid">
      <div class="ov-col">
        <section class="ov-card" aria-labelledby="ov-alert-h"><header class="ov-h"><h2 id="ov-alert-h">需要處理</h2></header>${alertBody}</section>
        <section class="ov-card${S.loaded && !ups.length ? ' ov-slim' : ''}" aria-labelledby="ov-up-h"><header class="ov-h"><h2 id="ov-up-h">近期面試</h2>${S.loaded && !ups.length ? '<span class="muted">接下來沒有排定的面試</span><span class="sp"></span>' : ''}${canEdit() ? '<button class="link" type="button" data-slots="1">面試時段 →</button>' : ''}</header>${S.loaded && !ups.length ? '' : upHTML}</section>
      </div>
      <div class="ov-col">
        <section class="ov-card" aria-labelledby="ov-flow-h"><header class="ov-h"><h2 id="ov-flow-h">招募・新進人員</h2><button class="link" type="button" data-go="recruit">開啟招募 →</button></header>${flow}</section>
      </div>
    </div>`;   // 例行工作不放總覽（2026-11-30 使用者要求），在「例行工作」頁打勾；Apollo 出勤・簽核 2026-12-06 搬到「Apollo 相關工作」頁
  if (aid) { const el = document.getElementById(aid); if (el) { el.focus({preventScroll:true}); if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch {} } }
}

/* ================= 例行工作 ================= */
function isoWeek(d){
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = t.getUTCFullYear();
  return {y, w:Math.ceil(((t - Date.UTC(y, 0, 1)) / 86400000 + 1) / 7)};
}
const mondayOf = d => new Date(d.getFullYear(), d.getMonth(), d.getDate() - (d.getDay() + 6) % 7);
function periodKeys(){
  const d = new Date(), wk = isoWeek(d);
  return {daily:'d-' + ymd(d), weekly:`w-${wk.y}-W${pad(wk.w)}`, monthly:'m-' + ymd(d).slice(0, 7), yearly:'y-' + d.getFullYear()};
}
function periodStart(freq){
  const d = new Date();
  if (freq === 'daily') return ymd(d);
  if (freq === 'weekly') return ymd(mondayOf(d));
  if (freq === 'yearly') return d.getFullYear() + '-01-01';
  return ymd(d).slice(0, 7) + '-01';
}
function periodLabel(freq){
  const d = new Date();
  if (freq === 'daily') return `${d.getMonth() + 1}/${d.getDate()}（${'日一二三四五六'[d.getDay()]}）`;
  if (freq === 'weekly') {
    const mon = mondayOf(d), sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
    return `${mon.getMonth() + 1}/${mon.getDate()}–${sun.getMonth() + 1}/${sun.getDate()}`;
  }
  if (freq === 'yearly') return `${d.getMonth() + 1} 月要做的`;
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月`;
}
/** 例行工作清單：工作清冊的項目（sheet: true，只能在試算表改）＋在 App 裡新增的項目。
 *  每年的項目只在要處理的月份出現（all: true 時列出 App 新增的全部每年項目，給「編輯」用） */
const rtItems = (freq, all) => {
  const month = new Date().getMonth() + 1;
  const own = [...S.routines.values()].filter(r => r.freq === freq && (freq !== 'yearly' || all || r.months.includes(month))).sort((a, b) => a.order - b.order)
    .map(r => freq === 'yearly' && r.months.includes(month) ? Object.assign({}, r, {ck:`${r.id}@${runStart(r.months, month)}`, when:`每年 ${r.months.join('、')} 月`}) : r);
  const list = mnRoutineItems(freq).concat(own);
  if (freq === 'daily') return list;
  const key = r => rtDeadline(r) || '9999';   // 有最後完成日的照日期排前面
  return list.map((r, i) => ({r, i, k:key(r)})).sort((a, b) => a.k < b.k ? -1 : a.k > b.k ? 1 : a.i - b.i).map(x => x.r);
};
/** 每年：下一個有新工作開始的月份（顯示「下一批」） */
function rtYearNext(){
  const m0 = new Date().getMonth() + 1;
  for (let k = 1; k <= 12; k++) {
    const m = (m0 + k - 1) % 12 + 1, starts = ms => ms.includes(m) && runStart(ms, m) === m;
    const ts = M.items.filter(i => i.sec === 'routine' && i.kind === 'yearly' && starts(i.months)).map(i => i.title)
      .concat([...S.routines.values()].filter(r => r.freq === 'yearly' && starts(r.months)).map(r => r.title));
    if (ts.length) return {m, ts};
  }
  return null;
}
/** 例行工作哪一項跟出缺勤異常、加班補休時數有關（程序裡「發給主管群組」指哪一個工具；沒寫位置時用這個）。
 *  照工作手冊項目的名稱找：有「出缺勤異常」→ 出缺勤異常；有「補休」「加班」→ 加班補休時數，沒有就找「出缺勤管理」（每週二，後兩步是補休時數表格）。
 *  工具本身 2026-12-06 起放在「Apollo 相關工作」頁（之前放在那一項的「步驟」裡）。renderRoutine 每次畫之前算一次。 */
let RT_HOST = {an:'', ot:''};
function rtToolHost(){
  if (!S.loaded || !canRoutine()) return {an:'', ot:''};
  const all = FREQS.flatMap(f => rtItems(f.key)).filter(r => r.sheet && M.byId.get(r.id));
  const find = re => (all.find(r => re.test(r.title)) || {}).id || '';
  return {an:find(/出缺勤異常/), ot:find(/補休|加班/) || find(/出缺勤管理/)};
}
function rtItemHTML(r, st){
  const checked = !!(st && st.at);
  const ck = ckOf(r), cid = esc(`chk-${r.freq}-${ck}`), mi = r.sheet ? M.byId.get(r.id) : null, open = !!mi && S.rtMn.has(r.id);
  const dlRaw = rtDeadlineRaw(r), dl = workBefore(dlRaw), n = dl ? dayDiff(today(), dl) : NaN, urgent = dl && !checked && n <= 3;
  const sched = r.sheet ? ((r.freq === 'monthly' || r.freq === 'weekly') && dl ? '' : r.due) : (r.when || '');   // 工作手冊的週期文字；每週／每月有最後完成日就不用再寫
  const dlTxt = dl ? `最後完成日 ${dayLabel(dl)}${dl !== dlRaw ? `（${md(dlRaw)} 放假，提前）` : ''}${checked ? '' : n < 0 ? `・已過 ${-n} 天` : n === 0 ? '・今天' : n <= 3 ? `・還有 ${n} 天` : ''}` : '';
  const due = [sched, dlTxt].filter(Boolean).join('・'), note = r.sheet ? '' : r.due;
  return `<li class="rt-item${checked ? ' checked' : ''}" data-rt-id="${esc(r.id)}"><input type="checkbox" id="${cid}" data-rt="check" data-id="${esc(ck)}" data-freq="${r.freq}"${checked ? ' checked' : ''}>
    <label for="${cid}"><span class="rt-t">${esc(r.title)}</span>${due ? `<span class="rt-due${urgent ? ' urgent' : ''}">${esc(due)}</span>` : ''}${note ? `<span class="rt-note">${esc(note)}</span>` : ''}${checked ? `<span class="rt-by">${fmtTime(st.at)}${st.by ? '・' + esc(st.by) : ''}</span>` : ''}</label>
    ${mi ? `<button class="rt-more" type="button" data-mn-open="${esc(r.id)}" aria-expanded="${open}">${open ? '收起' : (pv => pv && !checked && pv.keys.some(k => pv.st[k]) ? `步驟 ${pv.keys.filter(k => pv.st[k]).length}/${pv.keys.length}` : '步驟')(pipeCtx(mi, r))}</button>` : ''}
    ${open ? `<div class="rt-detail">${mnDetailHTML(mi, r)}</div>` : ''}</li>`;
}
function rtEditRow(r){
  const md2 = r.freq === 'monthly' || r.freq === 'yearly';
  if (r.sheet && M.local) return `<div class="rt-edit locked"><span class="t">${esc(r.title)}</span><button class="btn sm ghost" type="button" data-mn-go2="${esc(r.id)}">到工作手冊改</button></div>`;
  if (r.sheet) {
    const id = esc(r.id), own = S.rtCfg.get(r.id) || '';
    return `<div class="rt-edit locked${md2 ? ' d' : ''}"><span class="t">${esc(r.title)}</span>${md2 ? `<input class="inp dd" type="number" min="1" max="31" inputmode="numeric" id="rt-dd-${id}" data-rt-cfg="${id}" value="${own}" placeholder="${r.sheetDay || '幾號'}" aria-label="${esc(r.title)} 的最後完成日（幾號）">` : ''}<span class="muted">工作清冊</span></div>`;
  }
  const confirming = S.rtConfirm === r.id, id = esc(r.id), y = r.freq === 'yearly';
  return `<div class="rt-edit${y ? ' y' : md2 ? ' m' : ''}"><input class="inp t" id="rt-t-${id}" data-rt-field="title" data-id="${id}" value="${esc(r.title)}" maxlength="80" aria-label="項目名稱">
    ${y ? `<input class="inp mo" id="rt-m-${id}" data-rt-field="months" data-id="${id}" value="${esc(r.months.join(','))}" maxlength="40" placeholder="幾月" aria-label="哪幾個月（例：3 或 2,5,8,11）">` : ''}
    ${md2 ? `<input class="inp dd" type="number" min="1" max="31" inputmode="numeric" id="rt-dd-${id}" data-rt-field="day" data-id="${id}" value="${r.day || ''}" placeholder="幾號" aria-label="最後完成日（幾號）">` : ''}
    <input class="inp due" id="rt-d-${id}" data-rt-field="due" data-id="${id}" value="${esc(r.due)}" maxlength="40" placeholder="備註（選填）" aria-label="備註">
    <button class="btn sm ${confirming ? 'danger-solid' : 'ghost danger'}" type="button" data-rt="${confirming ? 'del-yes' : 'del'}" data-id="${id}">${confirming ? '確定刪除' : '刪除'}</button></div>`;
}
/** 這一項的程序有畫成水管圖（兩步以上） */
const rtPiped = r => { const i = r.sheet && M.byId.get(r.id); return !!i && i.parts.some(p => p.steps && mnStepList(p.steps).steps.length >= 2); };
function rtColHTML(f){
  const items = rtItems(f.key), done = S.checks[f.key].done, y = f.key === 'yearly', md2 = y || f.key === 'monthly';
  const n = items.filter(r => done[ckOf(r)] && done[ckOf(r)].at).length;
  const manage = canRoutine();
  const editing = !!S.rtEdit[f.key] && manage;
  let list;
  if (!S.loaded) list = '<p class="rt-empty">讀取中…</p>';
  else if (editing) list = rtItems(f.key, true).map(rtEditRow).join('') +
    `<form class="rt-add${y ? ' y' : md2 ? ' m' : ''}" data-freq="${f.key}"><input class="inp t" id="rt-new-${f.key}" maxlength="80" placeholder="例如：${esc(f.ex)}" aria-label="新增${f.title}項目">
      ${y ? '<input class="inp mo" id="rt-newmo-yearly" maxlength="40" placeholder="幾月" aria-label="哪幾個月（例：3 或 2,5,8,11）">' : ''}
      ${md2 ? `<input class="inp dd" type="number" min="1" max="31" inputmode="numeric" id="rt-newday-${f.key}" placeholder="幾號" aria-label="最後完成日（幾號，可不填）">` : ''}
      <input class="inp due" id="rt-newdue-${f.key}" maxlength="40" placeholder="備註（選填）" aria-label="備註"><button class="btn sm primary" type="submit">新增</button></form>
      ${md2 ? `<p class="rt-hint">${y ? '每年的項目只在填的月份出現在清單上；連續的月份（例如 11,12）算同一次，打一次勾就好。' : ''}「幾號」是最後完成日，清單依日期排序，快到（3 天內）或過了還沒打勾會出現在總覽「需要處理」。${M.local ? '工作手冊的項目要改日期，到工作手冊按「修改」設最後完成日。' : '工作清冊的項目也可以在這裡設最後完成日（試算表不會改）。'}</p>` : ''}`;
  else if (!items.length) list = `<p class="rt-empty">${f.empty}${manage ? '，按「編輯」新增項目。' : '。'}</p>`;
  else list = `<ul class="rt-list">${items.map(r => rtItemHTML(r, done[ckOf(r)])).join('')}</ul>`;
  if (y && !editing && S.loaded) { const nx = rtYearNext(); if (nx) list += `<p class="rt-next">下一批：${nx.m} 月・${esc(nx.ts.slice(0, 4).join('、'))}${nx.ts.length > 4 ? ` 等 ${nx.ts.length} 項` : ''}</p>`; }
  const pct = items.length ? Math.round(n / items.length * 100) : 0;
  const wide = !editing && items.some(r => S.rtMn.has(r.id) && rtPiped(r));   // 打開了畫成水管圖的步驟：四欄改成上下排（順序不變），水管圖才有整列的寬度
  return `<section class="rt-col${wide ? ' wide' : ''}" aria-labelledby="rt-${f.key}">
    <header class="rt-h"><h2 id="rt-${f.key}">${f.title}</h2><span class="rt-period">${periodLabel(f.key)}</span><span class="rt-prog">${items.length ? `${n}/${items.length}` : ''}</span>${manage && S.loaded ? `<button class="btn sm ghost" type="button" data-rt="edit" data-freq="${f.key}">${editing ? '完成' : '編輯'}</button>` : ''}</header>
    ${items.length && !editing ? `<div class="rt-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>` : ''}
    ${list}
  </section>`;
}
/* ---------- 出缺勤異常（Apollo 相關工作頁，2026-12-06 前在例行工作；人資按一下：小幫手在已登入的 Apollo 讀異常紀錄 → 依部門列出 → 確認後發到 LINE 主管群組） ---------- */
// 看板 ↔ 小幫手（104小幫手擴充功能 apolloBridge.js，1.6.0 起）：{ cdApollo:1, id, t:'anomaly', from, to, noForm } → { cdApolloExt:1, id, t:'result', r }
//   r 成功＝{ ok, rows:[{ no, name, dept, date, kind, detail, reason（Apollo 原文）, forms:[已申請表單] }], total, people, truncated }；
//   失敗＝{ ok:false, need, message, steps }。Apollo 用「打卡紀錄維護 → 異常紀錄」（mCheckinRecords/excpetion，區間最多 180 天；noForm＝只要沒有申請表單的）。
// 只列 Apollo 的資料（2026-12-05 使用者：出缺勤異常是抓 Apollo 的資料，不用跟看板班表對照；12-03 加的「對照看板班表」拿掉了）。
// 發給主管群組＝LINE 表格卡片（2026-12-06 使用者：要跟加班補休時數一樣的表；an-line.js HRAn.flex，notifySend 的 flex，雲端後端第 44 版起）。
//   前面可以附一句 note；沒有異常也是一張卡片。雲端後端是舊版（回傳沒有 flex:true）時它只會發 text＝anText() 的文字。
//   下載 Excel 拿掉了（2026-12-06 使用者：所有要給主管的都做成表傳到 LINE，不要下載 Excel）。
// v104（2026-12-07 使用者：遲到不需要、公事加班無對應加班單不需要；打卡異常還要去抓他是否有請假，去做核對）：
//   抓回來先拿掉「遲到N分鐘」「公事加班無對應加班單」（HRAn.skip，結果上寫拿掉幾筆）；
//   剩下的用小幫手 1.9.0 { t:'leaves', status:'' } 讀同一段期間的假單對照（HRAn.check）：當天有請假的標出假別和時間（列表、LINE 都寫），請人資核對；
//   打卡異常當天有請假的，再用 { t:'punches' } 讀打卡時間：晚打上班卡／提早打下班卡少掉的那一段整段在已核准的假裡 → 收到「請假時間蓋過的」（不用處理、不發 LINE）。
//   還是只用 Apollo 的資料（假單、打卡也是 Apollo 的），不對照看板班表。
// v105（2026-12-07 使用者：「可以自動核對嗎」）：小幫手 1.12.0 的 { t:'anomaly', work:true } 每列多帶 Apollo 當天的班表時間（上下班、休息），
//   HRAn.check 用它自動判斷：休息未打卡（休息前或後整段請假）、上下班未打卡／曠職（整天請假）、打卡異常（缺的那段＋休息時間在假裡）。
//   蓋過的收起來；沒蓋過的寫差哪一段（miss）；看不出來的（假還在簽核、沒有班表時間）才請人資核對。小幫手 1.12.0 以前照 v104。
const AN = {from:'', to:'', noForm:true, busy:false, prog:'', res:null, err:'', steps:[], note:'', target:'', sent:''};
function apHelper(msg, ms, onProg){
  return new Promise((resolve, reject) => {
    const id = 'an' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const done = () => { window.removeEventListener('message', on); clearTimeout(tm); };
    const on = e => {
      if (e.source !== window || e.origin !== location.origin || !e.data || e.data.cdApolloExt !== 1 || e.data.id !== id) return;
      if (e.data.t === 'progress') { (onProg || (x => { AN.prog = x; renderApollo(); }))(String(e.data.text || '')); return; }
      done(); resolve(e.data.r || {});
    };
    const tm = setTimeout(() => { done(); reject(new Error(msg.t === 'ping' ? 'noext' : 'timeout')); }, ms);
    window.addEventListener('message', on);
    window.postMessage(Object.assign({cdApollo:1}, msg, {id}), location.origin);
  });
}
/** 問小幫手在不在（v102）：第一次沒回應就再問一次。看板直接打開在 Apollo 相關工作時，小幫手的橋接程式（document_idle 才載入）還沒準備好、
 *  或 Chrome 讓小幫手睡著了，第一次的 ping 常常收不到，之前就會顯示「找不到小幫手」，要按「重新檢查」才正常。 */
async function apPing(onProg){
  try { return await apHelper({t:'ping'}, 2500, onProg); }
  catch { await new Promise(r => setTimeout(r, 1200)); return apHelper({t:'ping'}, 4000, onProg); }
}
const anVer = v => String(v || '0').split('.').map(Number).reduce((a, n, i) => a + (n || 0) * [1e6, 1e3, 1][i], 0);
/** 小幫手回來的異常整理成固定格式（最多 1000 筆） */
const anRows = r => (Array.isArray(r.rows) ? r.rows : []).filter(x => x && typeof x === 'object').slice(0, 1000).map(x => ({no:String(x.no || '').slice(0, 20), name:String(x.name || '').slice(0, 30), dept:String(x.dept || '（未分部門）').slice(0, 30),
  date:isDate(x.date) ? x.date : '', kind:String(x.kind || '異常').slice(0, 30), detail:String(x.detail || '').slice(0, 80),
  forms:(Array.isArray(x.forms) ? x.forms : []).map(f => String(f).slice(0, 30)).filter(Boolean).slice(0, 5), work:anWork(x.work)}));
/** 小幫手 1.12.0 帶的當天班表時間 { on, off, rest:[[s, e]] }（'YYYY-MM-DD HH:MM'）；格式不對就不要 */
function anWork(w){
  const dt = v => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(String(v || ''));
  if (!w || typeof w !== 'object' || !dt(w.on) || !dt(w.off)) return undefined;
  return {on:w.on, off:w.off, rest:(Array.isArray(w.rest) ? w.rest : []).filter(r => Array.isArray(r) && dt(r[0]) && dt(r[1])).slice(0, 4).map(r => [r[0], r[1]])};
}
function anRes(r, rows, noForm, from, to){
  const k = window.HRAn && HRAn.skip ? HRAn.skip(rows) : {rows, skip:[]};
  return anDone({rows:k.rows, skip:k.skip, ok:[], lvChecked:false, lvNote:'', all:Number(r.total) || rows.length, raw:rows.length, truncated:!!r.truncated, noForm, from, to, at:Date.now()});
}
/** 拿掉、收起來之後重算：total＝Apollo 的筆數扣掉不列的（小幫手只帶回前 1000 筆時，後面的也算進來）、people＝列出來的人數 */
function anDone(res){
  res.total = Math.max(res.rows.length, res.all - (res.raw - res.rows.length));
  res.people = new Set(res.rows.map(x => x.no || x.name)).size;
  return res;
}
/** 讀異常＋對照請假（v104）。p＝小幫手 ping 的回應（看版本），prog＝進度文字 */
async function anLoad(from, to, noForm, p, prog){
  prog('小幫手在 Apollo 讀異常紀錄…');
  const r = await apHelper({t:'anomaly', from, to, noForm, work:true}, 180000, prog).catch(() => { throw new Error('小幫手 3 分鐘沒有回應，請再按一次。'); });
  if (!r.ok) throw Object.assign(new Error(r.message || 'Apollo 沒有回應'), {steps:Array.isArray(r.steps) ? r.steps : []});
  const res = anRes(r, anRows(r), noForm, from, to);
  res.work = anVer(p.version) >= anVer('1.12.0');   // 有班表時間：自動核對（v105）
  if (!res.rows.length || !window.HRAn || !HRAn.check) return res;
  if (anVer(p.version) < anVer('1.9.0')) { res.lvNote = `沒有對照請假：小幫手要 1.9.0 以上才讀得到假單（現在是 ${p.version || '舊版'}）。`; return res; }
  prog('小幫手在 Apollo 讀假單，對照有沒有請假…');
  const l = await apHelper({t:'leaves', from, to, status:''}, 180000, prog).catch(() => ({ok:false, message:'小幫手 3 分鐘沒有回應'}));
  if (!l.ok) { res.lvNote = `沒有對照請假：假單沒讀到（${l.message || 'Apollo 沒有回應'}），要對照的話再按一次。`; return res; }
  const leaves = (Array.isArray(l.rows) ? l.rows : []).filter(x => x && typeof x === 'object');
  let punches = null;
  if (HRAn.needPunch(res.rows, leaves)) {
    if (dayDiff(from, to) > 61) res.lvNote = '日期超過 62 天，打卡異常沒有對照打卡時間：當天有請假的都標出來，請自己核對。';
    else {
      prog('小幫手在 Apollo 讀打卡時間，看請假有沒有蓋過打卡異常…');
      const pu = await apHelper({t:'punches', from, to}, 180000, prog).catch(() => ({ok:false, message:'小幫手 3 分鐘沒有回應'}));
      if (pu.ok) punches = (Array.isArray(pu.rows) ? pu.rows : []).filter(x => x && typeof x === 'object');
      else res.lvNote = `打卡時間沒讀到（${pu.message || 'Apollo 沒有回應'}）：當天有請假的都標出來，請自己核對。`;
    }
  }
  const c = HRAn.check(res.rows, leaves, punches);
  res.rows = c.rows; res.ok = c.ok; res.lvChecked = true;
  if (!res.work && res.rows.some(x => (x.lv || []).length && !x.miss)) res.lvNote = (res.lvNote ? res.lvNote + ' ' : '') + `小幫手更新到 1.12.0 以上，休息未打卡、上下班未打卡也會自動用 Apollo 班表核對（現在是 ${p.version || '舊版'}）。`;
  if (l.truncated) res.lvNote = (res.lvNote ? res.lvNote + ' ' : '') + '假單太多，小幫手只讀了一部分：沒標「當天有請假」的也可能有請假。';
  return anDone(res);
}
/** LINE 表格最下面的說明（v104） */
const anSkipNote = res => '不含遲到、公事加班無對應加班單' + (res && res.ok && res.ok.length ? `；請假蓋過的 ${res.ok.length} 筆也沒有列` : '') + '。';
/** 快速選日期（v99）：0＝本月 1 號到今天、1＝上個月 1 號到月底 */
function anRange(k){
  const t = today();
  if (!k) return [t.slice(0, 8) + '01', t];
  const [y, m] = t.split('-').map(Number), f = new Date(y, m - 2, 1), l = new Date(y, m - 1, 0), ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return [ymd(f), ymd(l)];
}
const anRg = () => AN.res && AN.res.from ? AN.res : AN;   // 發 LINE、結果上寫的日期：抓的時候的區間（之後改了日期也不會寫錯）
const AP_NOEXT = () => Object.assign(new Error('這個瀏覽器沒有 104 小幫手（或小幫手沒有開）。'), {steps:['用裝了 104 小幫手的 Chrome 打開看板再按一次。', '剛裝好或剛更新小幫手的話，先重新整理這個看板頁面。']});
async function anFetch(){
  if (AN.busy) return;
  if (!(isDate(AN.from) && isDate(AN.to) && AN.from <= AN.to)) { AN.err = '日期區間不對。'; AN.steps = []; renderApollo(); return; }
  if (dayDiff(AN.from, AN.to) > 179) { AN.err = 'Apollo 一次最多查 180 天，請把區間縮短。'; AN.steps = []; renderApollo(); return; }
  AN.busy = true; AN.err = ''; AN.steps = []; AN.prog = '找小幫手…'; AN.res = null; AN.sent = ''; renderApollo();
  const from = AN.from, to = AN.to;
  try {
    let p;
    try { p = await apPing(); }
    catch { throw AP_NOEXT(); }
    if (anVer(p.version) < anVer('1.6.0')) throw Object.assign(new Error(`小幫手是 ${p.version || '舊版'}，要 1.6.0 以上才能讀 Apollo 異常紀錄。`), {steps:['到 chrome://extensions 把小幫手換成新版（解壓縮覆蓋資料夾）再按「重新載入」，然後重新整理看板。']});
    AN.res = await anLoad(from, to, AN.noForm, p, x => { AN.prog = x; renderApollo(); });
  } catch (e) { AN.err = e.message; AN.steps = e.steps || []; }
  AN.busy = false; AN.prog = '';
  if (AN.res && !AN.err) pipeAuto('[data-an="fetch"]');
  apwStale(); renderApollo();
}
/** 依部門整理；同一個人同一天幾種異常合併 */
function anGroups(){
  const g = new Map();
  for (const x of (AN.res ? AN.res.rows : []).slice().sort((a, b) => (a.dept + a.name + a.date) < (b.dept + b.name + b.date) ? -1 : 1)) {
    if (!g.has(x.dept)) g.set(x.dept, []);
    g.get(x.dept).push(x);
  }
  return [...g.entries()];
}
/** 發給主管群組的文字（雲端後端是舊版、不會發表格時發這個）；LINE 一則最多 4900 字 */
function anText(){
  const rg = anRg(), head = `【出缺勤異常】${md(rg.from)}～${md(rg.to)}\n請各部門主管協助確認，需要補單的請提醒同仁補單：`;
  let out = head, n = 0, all = AN.res ? AN.res.rows.length : 0;
  for (const [dept, list] of anGroups()) {
    const block = `\n\n▍${dept}（${list.length} 筆）\n` + list.map(x => `・${x.name} ${md(x.date)} ${x.kind}${x.detail ? `（${x.detail}）` : ''}${x.forms.length ? `［已申請：${x.forms.join('、')}］` : ''}${(x.lv || []).length ? `［當天有請假：${x.lv.join('、')}${x.miss ? `，${x.miss}` : ''}］` : ''}`).join('\n');
    if ((out + block).length > 4700) { out += `\n\n…還有 ${all - n} 筆，請看 Apollo「打卡紀錄維護 → 異常紀錄」。`; break; }
    out += block; n += list.length;
  }
  return (all ? out : `【出缺勤異常】${md(rg.from)}～${md(rg.to)}\n這段期間 Apollo 沒有${AN.res && AN.res.noForm ? '還沒補單的' : ''}出缺勤異常。`) + `\n※ ${anSkipNote(AN.res)}`;
}
async function anSend(){
  const res = AN.res;
  if (AN.busy || !AN.target || !res) return;
  const note = AN.note.trim(), groups = anGroups();
  let flex = [];
  try { flex = window.HRAn ? HRAn.flex(groups, {from:anRg().from, to:anRg().to, noForm:res.noForm, people:res.people, total:res.total, skipNote:anSkipNote(res)}) : []; }
  catch (e) { AN.err = e.message; AN.steps = []; AN.sent = ''; renderApollo(); return; }
  AN.busy = true; AN.err = ''; AN.sent = ''; renderApollo();
  try {
    const text = (note ? note + '\n\n' : '') + anText();
    const j = await AU.api('notifySend', flex.length ? {to:AN.target, title:'出缺勤異常', note, flex, text} : {to:AN.target, title:'出缺勤異常', text});
    NF.st = j.notify || NF.st;
    AN.sent = j.flex ? `已把表格發到${nfTargetName(AN.target)}。`
      : `已發到${nfTargetName(AN.target)}，但雲端後端還是舊版，這次發的是文字；請更新雲端後端（第 44 版），之後才會發表格。`;
    pipeAuto('[data-an="send"]');
  } catch (e) { AN.err = e.message; AN.steps = []; }
  AN.busy = false; renderApollo();
}
function anHTML(){
  if (!canRoutine()) return '';
  if (!AN.from) [AN.from, AN.to] = anRange(+today().slice(8) <= 5 ? 1 : 0);   // 1～5 號預設上個月（月初抓上個月、做薪資）
  const qk = [0, 1].find(k => { const [f, t] = anRange(k); return AN.from === f && AN.to === t; });
  const tg = nfTargets();
  const dmK = new Set(((NF.st && NF.st.groups) || []).filter(g => g.type === 'user').map(g => g.k));   // 預設發到群組，不是私訊
  if (!AN.target || !tg.some(([k]) => k === AN.target)) AN.target = (tg.find(([k]) => k !== 'sched' && !dmK.has(k)) || tg.find(([k]) => k !== 'sched') || tg[0] || [''])[0];
  const res = AN.res;
  const rowHTML = x => `<li><b>${esc(x.name)}</b>${x.no ? `<span class="muted"> ${esc(x.no)}</span>` : ''} ${esc(md(x.date))} ${chip(x.kind, 'warn')}${x.detail ? ` <span class="muted">${esc(x.detail)}</span>` : ''}${x.forms.length ? ` ${chip('已申請：' + x.forms.join('、'), 'ok')}` : ''}${(x.lv || []).length ? ` <span class="an-lv">${chip('當天有請假', '')} ${esc(x.lv.join('、'))}${x.miss ? `；<b>${esc(x.miss)}</b>` : '，請核對'}</span>` : ''}</li>`;
  const okL = res && res.ok.length ? `<details class="an-ok"><summary>請假蓋過的異常 ${res.ok.length} 筆（不用處理，不會發到 LINE）</summary><ul>${res.ok.map(x => `<li><b>${esc(x.name)}</b> ${esc(md(x.date))} ${esc(x.kind)} <span class="muted">${esc(x.detail)}</span> ${chip(x.lv.join('、'), 'ok')} <span class="muted">${esc(x.why)}</span></li>`).join('')}</ul></details>` : '';
  const list = res ? `<div class="an-res">${res.rows.length ? anGroups().map(([dept, l]) => `<div class="an-dept"><h3>${esc(dept)}<span class="h-count">${l.length}</span></h3><ul>${l.map(rowHTML).join('')}</ul></div>`).join('') : `<p class="nf-ok">這段期間 Apollo 沒有${res.noForm ? '還沒補單的' : ''}出缺勤異常${res.skip.length || res.ok.length ? '要處理' : ''}。</p>`}${okL}</div>` : '';
  const nMiss = res ? res.rows.filter(x => (x.lv || []).length && x.miss).length : 0, nAsk = res ? res.rows.filter(x => (x.lv || []).length && !x.miss).length : 0;
  const lvParts = res ? [res.ok.length ? `${res.ok.length} 筆請假蓋過，不用處理（收在最下面）` : '', nMiss ? `${nMiss} 筆當天有請假但沒蓋過（寫了差哪一段）` : '', nAsk ? `${nAsk} 筆當天有請假，看不出來有沒有蓋過，請核對` : ''].filter(Boolean) : [];
  const lvT = !res ? '' : (res.skip.length ? `沒有列：${res.skip.map(([k, n]) => `${k} ${n} 筆`).join('、')}（不用處理）。` : '')
    + (res.lvChecked ? `已對照 Apollo 假單${res.work ? '和班表' : ''}：${lvParts.length ? lvParts.join('；') : '列出來的異常當天都沒有請假'}。` : '')
    + (res.lvNote ? ' ' + res.lvNote : '');
  const send = res ? `<div class="an-send">
      <div class="f"><label for="an-target">發到哪個群組</label><select id="an-target">${tg.length ? tg.map(([k, n]) => `<option value="${esc(k)}"${AN.target === k ? ' selected' : ''}>${esc(n)}</option>`).join('') : '<option value="">還沒有群組</option>'}</select></div>
      <div class="f"><label for="an-note">先發一句話（可不填）</label><input id="an-note" type="text" maxlength="500" value="${esc(AN.note)}" placeholder="例如：各位主管好，這個月的出缺勤異常如下"></div>
      <p class="muted">${res.rows.length ? `會發一張表格到 LINE（${res.rows.length} 筆、${res.people} 人，依部門列出姓名、日期、異常，當天有請假的寫上假別和時間，沒有員工編號；多的會分成幾張左右滑）。` : '會發一張表格到 LINE：這段期間沒有異常。'}</p>
      <div class="cal-fa"><button class="btn sm primary" type="button" data-an="send"${AN.busy || !tg.length || !AN.target ? ' disabled' : ''}>發給主管群組</button>${AN.sent ? `<span class="nf-ok" role="status">${esc(AN.sent)}</span>` : ''}</div>
      ${tg.some(([k]) => k !== 'sched') ? '' : '<p class="muted">還沒有主管群組：把 LINE 機器人加進主管群組，到「<button class="link" type="button" data-go="routine" data-focus="nf">例行工作 → LINE 定時通知</button>」按「＋ 加群組／私訊」綁定。</p>'}
    </div>` : '';
  return `<section class="ov-card an-card" aria-labelledby="an-h"><header class="ov-h"><h2 id="an-h">出缺勤異常（Apollo）</h2></header>
    <p class="muted">每月 29 號抓本月、月初抓上個月（1～5 號打開就是上個月）：按「從 Apollo 抓異常」，小幫手會在你已登入的 Apollo 讀異常紀錄、假單和當天班表（只讀），依部門列出；遲到、公事加班無對應加班單不列，請假蓋過的收起來，當天有請假但沒蓋過的寫差哪一段。看過沒問題再發給主管群組。要用裝了 104 小幫手的 Chrome。</p>
    <div class="an-bar"><div class="an-q" role="group" aria-label="快速選日期">${['本月', '上個月'].map((t, k) => `<button class="btn sm" type="button" data-an="m${k}" aria-pressed="${qk === k}">${t}</button>`).join('')}</div><div class="f"><label for="an-from">從</label><input id="an-from" type="date" value="${esc(AN.from)}"></div><div class="f"><label for="an-to">到</label><input id="an-to" type="date" value="${esc(AN.to)}"></div>
      <label class="nf-on an-nf"><input type="checkbox" id="an-noform"${AN.noForm ? ' checked' : ''}> 只列還沒補單的（Apollo 沒有申請表單）</label>
      <button class="btn primary" type="button" data-an="fetch"${AN.busy ? ' disabled' : ''}>從 Apollo 抓異常</button>${AN.busy && AN.prog ? `<span class="muted" role="status">${esc(AN.prog)}</span>` : ''}</div>
    ${AN.err ? `<div class="cal-err" role="alert"><p>${esc(AN.err)}</p>${AN.steps.length ? `<ol>${AN.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}</div>` : ''}
    ${res ? `<p class="muted">${esc(md(anRg().from))}～${esc(md(anRg().to))} ${res.noForm ? '還沒補單的' : ''}異常共 ${res.rows.length} 筆、${res.people} 人${res.truncated || res.total > res.rows.length ? `（Apollo 有 ${res.total} 筆，只列前 ${res.rows.length} 筆）` : ''}。${res.from && (res.from !== AN.from || res.to !== AN.to) ? '上面的日期改了：要看新的區間，再按一次「從 Apollo 抓異常」。' : ''}</p>${lvT ? `<p class="muted an-sum">${esc(lvT)}</p>` : ''}` : ''}
    ${list}${send}</section>`;
}
/* ---------- 移工加班時數（Apollo 相關工作頁，2026-12-06 v101，使用者選「移工加班時數檢查」）----------
 * 工作手冊「薪資作業 → 移工薪資」：移工加班系統時數不可以超過 46 小時；超過的截圖、在 Apollo 刪掉、手動寫在紙本（算達標獎金）；下班超過 17:30 可以申請餐費（要請款）。
 * 小幫手 1.11.0 { cdApollo:1, id, t:'overtime', from, to } → r＝{ ok, rows:[{ no, name, dept, date, cat, pay, approving, approved, confirming, payment, actual }], total, truncated }
 *   （Apollo「表單紀錄管理 → 加班統計」，一列＝一個人一天一種給付方式）；再用 1.9.0 { t:'punches', from, to } 看下班時間（打卡沒讀到也照樣列加班時數）。
 * 只讀 Apollo，讀到的不存。誰是移工存在 ot 的 { id:'_mw', list:[{ no, name }], at, by }（ot 的週報清單、主管唯讀連結都只看日期 id，讀不到這筆）。
 *   第一次（名單是空的）從讀到的人裡勾；看板先勾姓名是英文的人。
 * 加班時數＝已核准＋簽核中＋待確認（系統裡有的都算，分開寫）；超過 46 小時寫出哪一天累計超過。下班時間晚於 17:30（或隔天才下班）的日子列出來（餐費）。
 * 不是移工但也超過 46 小時的人另外列一段。 */
const MW_CAP = 46, MW_MEAL = '17:30';
const MW = {from:'', to:'', busy:false, prog:'', res:null, err:'', steps:[], edit:false, pick:null, msg:''};
const mwH = n => Math.round((Number(n) || 0) * 100) / 100;
const mwNum = v => { const n = Number(v); return Number.isFinite(n) && n >= 0 && n < 1000 ? mwH(n) : 0; };
const mwKey = x => x.no ? x.no : 'n:' + x.name;
function mwList(){
  const r = ST.get('ot', '_mw');
  return r && Array.isArray(r.list) ? r.list.filter(x => x && (x.no || x.name)).slice(0, 300).map(x => ({no:String(x.no || '').slice(0, 20), name:String(x.name || '').slice(0, 40)})) : [];
}
/** 第一次勾移工時先勾誰（v102）：姓名是英文的人，或越南的漢字名字（第二個字是「氏」，例如 2026-12-07 正式資料裡的移工）；只是先勾，使用者確認了才存 */
const mwGuess = x => (/[A-Za-z]{2,}/.test(x.name) && !/[\u4e00-\u9fff]/.test(x.name)) || (x.name.length >= 3 && x.name[1] === '氏');
/** 小幫手回來的加班統計、打卡整理成固定格式 */
const mwOtRows = r => (Array.isArray(r.rows) ? r.rows : []).filter(x => x && typeof x === 'object').slice(0, 6000).map(x => ({no:String(x.no || '').slice(0, 20), name:String(x.name || '').slice(0, 40), dept:String(x.dept || '').slice(0, 30),
  date:isDate(x.date) ? x.date : '', cat:String(x.cat || '').slice(0, 20), pay:String(x.pay || '').slice(0, 20), ok:mwNum(x.approved), ing:mwNum(x.approving), cf:mwNum(x.confirming)})).filter(x => (x.no || x.name) && x.date);
const mwPcRows = r => (Array.isArray(r.rows) ? r.rows : []).filter(x => x && typeof x === 'object').slice(0, 8000).map(x => ({no:String(x.no || '').slice(0, 20), name:String(x.name || '').slice(0, 40), dept:String(x.dept || '').slice(0, 30),
  date:isDate(x.date) ? x.date : '', out:/^\d{2}:\d{2}$/.test(x.out || '') ? x.out : '', outDay:String(x.outAt || '').slice(0, 10)})).filter(x => (x.no || x.name) && x.date);
/** 下班晚於 17:30（隔天才下班也算） */
const mwLate = x => !!x.out && ((isDate(x.outDay) && x.outDay > x.date) || x.out > MW_MEAL);
async function mwFetch(){
  if (MW.busy) return;
  if (!(isDate(MW.from) && isDate(MW.to) && MW.from <= MW.to)) { MW.err = '日期區間不對。'; MW.steps = []; renderApollo(); return; }
  if (dayDiff(MW.from, MW.to) > 61) { MW.err = '一次最多查 62 天，請把區間縮短。'; MW.steps = []; renderApollo(); return; }
  MW.busy = true; MW.err = ''; MW.steps = []; MW.prog = '找小幫手…'; MW.res = null; renderApollo();
  const from = MW.from, to = MW.to, prog = x => { MW.prog = x; renderApollo(); };
  try {
    let p;
    try { p = await apPing(); }
    catch { throw AP_NOEXT(); }
    if (anVer(p.version) < anVer('1.11.0')) throw Object.assign(new Error(`小幫手是 ${p.version || '舊版'}，要 1.11.0 以上才能讀 Apollo 的加班統計。`), {steps:['到 chrome://extensions 把小幫手換成新版（解壓縮覆蓋資料夾）再按「重新載入」，然後重新整理看板。']});
    prog('小幫手在 Apollo 讀加班統計…');
    const r = await apHelper({t:'overtime', from, to}, 180000, prog).catch(() => { throw new Error('小幫手 3 分鐘沒有回應，請再按一次。'); });
    if (!r.ok) throw Object.assign(new Error(r.message || 'Apollo 沒有回應'), {steps:Array.isArray(r.steps) ? r.steps : []});
    prog('小幫手在 Apollo 讀上下班打卡…');
    const q = await apHelper({t:'punches', from, to}, 180000, prog).catch(() => ({ok:false, message:'小幫手 3 分鐘沒有回應'}));
    MW.res = {ot:mwOtRows(r), pc:q.ok ? mwPcRows(q) : [], pcErr:q.ok ? '' : String(q.message || '打卡沒讀到').slice(0, 200), truncated:!!r.truncated || !!(q.ok && q.truncated), from, to, at:Date.now()};
  } catch (e) { MW.err = e.message; MW.steps = e.steps || []; }
  MW.busy = false; MW.prog = '';
  if (MW.res && !MW.err) pipeAuto('[data-mw="fetch"]');
  apwStale(); renderApollo();
}
/** 每個人：加班時數（已核准、簽核中、待確認）、每天的加班和累計、哪一天累計超過 46 小時、下班晚於 17:30 的日子 */
function mwPeople(res){
  const P = new Map();
  const one = x => {
    const k = mwKey(x);
    let p = P.get(k);
    if (!p) P.set(k, p = {no:x.no, name:x.name, dept:x.dept, ok:0, ing:0, cf:0, days:new Map(), outs:new Map()});
    if (!p.dept && x.dept) p.dept = x.dept;
    return p;
  };
  for (const x of res.ot) {
    const p = one(x), d = p.days.get(x.date) || {h:0, pend:0, kinds:[]}, kd = [x.cat, x.pay].filter(Boolean).join('・');
    p.ok += x.ok; p.ing += x.ing; p.cf += x.cf; d.h += x.ok + x.ing + x.cf; d.pend += x.ing + x.cf;
    if (kd && !d.kinds.includes(kd)) d.kinds.push(kd);
    p.days.set(x.date, d);
  }
  for (const x of res.pc) one(x).outs.set(x.date, x);
  for (const p of P.values()) {
    p.ok = mwH(p.ok); p.ing = mwH(p.ing); p.cf = mwH(p.cf); p.tot = mwH(p.ok + p.ing + p.cf);
    let cum = 0;
    p.cross = ''; p.crossCum = 0;
    const dates = [...new Set([...p.days.keys(), ...[...p.outs.values()].filter(mwLate).map(x => x.date)])].sort();
    p.dayList = dates.map(date => {
      const d = p.days.get(date), o = p.outs.get(date);
      if (d) cum = mwH(cum + d.h);
      if (d && !p.cross && cum > MW_CAP) { p.cross = date; p.crossCum = cum; }
      return {date, h:d ? mwH(d.h) : 0, pend:d ? mwH(d.pend) : 0, kinds:d ? d.kinds : [], cum, over:!!d && cum > MW_CAP, out:o ? o.out + (isDate(o.outDay) && o.outDay > date ? '（隔天）' : '') : '', late:!!o && mwLate(o)};
    });
    p.late = p.dayList.filter(d => d.late);
  }
  return P;
}
/** 名單裡的一個人對到讀到的資料（有員工編號用編號，沒有用姓名） */
const mwFind = (P, m) => (m.no && P.get(m.no)) || [...P.values()].find(p => p.name && p.name === m.name) || null;
const mwHrs = p => [['已核准', p.ok], ['簽核中', p.ing], ['待確認', p.cf]].filter(([, n]) => n).map(([t, n]) => `${t} ${n}`).join('、');
function mwPersonHTML(m, p, pcErr){
  if (!p) return `<div class="mw-p"><div class="mw-ph"><b>${esc(m.name || m.no)}</b>${m.no ? `<span class="muted"> ${esc(m.no)}</span>` : ''}</div><p class="muted">這段期間 Apollo 沒有加班紀錄，也沒有打卡。</p></div>`;
  const over = p.tot > MW_CAP, late = p.late;
  const tbl = p.dayList.length ? `<details class="mw-days"><summary>每天的加班和下班時間（${p.dayList.length} 天）</summary><div class="mw-tw"><table class="mw-tbl"><thead><tr><th scope="col">日期</th><th scope="col">加班（小時）</th><th scope="col">累計</th><th scope="col">下班</th></tr></thead><tbody>
    ${p.dayList.map(d => `<tr${d.over ? ' class="over"' : ''}><td>${esc(md(d.date))}（${esc(WD7[new Date(d.date + 'T00:00:00').getDay()])}）</td><td>${d.h ? `${d.h}${d.pend ? `<span class="muted">（還沒核准 ${d.pend}）</span>` : ''}${d.kinds.length ? `<span class="muted mw-k">${esc(d.kinds.join('、'))}</span>` : ''}` : '<span class="muted">－</span>'}</td><td>${d.h ? `${d.cum}${d.over ? ' ' + chip('超過 46', 'warn') : ''}` : ''}</td><td>${d.out ? esc(d.out) + (d.late ? ' ' + chip('17:30 後', '') : '') : '<span class="muted">－</span>'}</td></tr>`).join('')}
    </tbody></table></div></details>` : '';
  return `<div class="mw-p${over ? ' over' : ''}"><div class="mw-ph"><b>${esc(p.name || m.name)}</b><span class="muted"> ${esc([p.no || m.no, p.dept].filter(Boolean).join('・'))}</span></div>
    <p>加班 <b>${p.tot}</b> 小時${mwHrs(p) && (p.ing || p.cf) ? `（${esc(mwHrs(p))}）` : ''} ${over ? chip(`超過 46 小時・多 ${mwH(p.tot - MW_CAP)} 小時`, 'warn') : chip('沒超過 46 小時', 'ok')}</p>
    ${p.cross ? `<p>${esc(md(p.cross))} 那天累計 ${p.crossCum} 小時，超過 46 小時：超過的部分在 Apollo 截圖、刪掉，手動寫在紙本（算達標獎金）。</p>` : ''}
    <p>下班超過 17:30：${late.length ? `<b>${late.length} 天</b>（${esc(late.map(d => md(d.date)).join('、'))}），可以申請餐費` : pcErr ? '<span class="muted">打卡沒讀到</span>' : '沒有'}</p>${tbl}</div>`;
}
/** 勾選誰是移工：這次讀到的人＋名單上的人，依部門 */
function mwPickHTML(list, P){
  const L = new Map();
  for (const p of (P ? P.values() : [])) L.set(mwKey(p), {no:p.no, name:p.name, dept:p.dept || '（未分部門）'});
  for (const m of list) if (!L.has(mwKey(m)) && !(P && mwFind(P, m))) L.set(mwKey(m), {no:m.no, name:m.name, dept:'（這段期間沒有資料）'});
  if (!L.size) return `<p class="muted">先按「從 Apollo 讀加班時數」：讀完會列出這段期間有加班或打卡的人，勾選哪些人是移工。</p>`;
  if (!MW.pick) MW.pick = new Set(list.length ? [...L.values()].filter(x => list.some(m => (m.no && m.no === x.no) || (!m.no && m.name === x.name))).map(mwKey)   // 有人可以勾了才決定預設勾誰
    : [...L.values()].filter(mwGuess).map(mwKey));
  const g = new Map();
  for (const x of [...L.values()].sort((a, b) => a.dept.localeCompare(b.dept, 'zh-Hant') || (a.no || a.name).localeCompare(b.no || b.name, 'en', {numeric:true}))) { if (!g.has(x.dept)) g.set(x.dept, []); g.get(x.dept).push(x); }
  return `<fieldset class="mw-pick"><legend>勾選哪些人是移工（${MW.pick.size} 人）</legend>${list.length ? '' : [...L.values()].some(mwGuess) ? '<p class="muted">看板先勾了姓名是英文、或第二個字是「氏」的人，請確認一下；沒勾到的移工自己勾。</p>' : '<p class="muted">勾選哪些人是移工，再按「存移工名單」。</p>'}
    ${[...g.entries()].map(([d, l]) => `<div class="mw-pg"><span class="mw-pd">${esc(d)}</span>${l.map(x => `<label class="mw-pi"><input type="checkbox" data-mw-k="${esc(mwKey(x))}" data-no="${esc(x.no)}" data-name="${esc(x.name)}"${MW.pick.has(mwKey(x)) ? ' checked' : ''}> ${esc(x.name)}${x.no ? `<span class="muted"> ${esc(x.no)}</span>` : ''}</label>`).join('')}</div>`).join('')}
    <div class="cal-fa"><button class="btn sm primary" type="button" data-mw="save">存移工名單</button>${list.length ? '<button class="btn sm ghost" type="button" data-mw="cancel">取消</button>' : ''}</div></fieldset>`;
}
function mwSave(){
  const seen = new Set(), list = [...$('#apollo-view').querySelectorAll('[data-mw-k]')].filter(c => c.checked).map(c => ({no:c.dataset.no || '', name:c.dataset.name || ''})).filter(x => (x.no || x.name) && !seen.has(mwKey(x)) && seen.add(mwKey(x)));
  ST.save('ot', {id:'_mw', list, at:Date.now(), by:myName()});
  MW.edit = false; MW.pick = null; MW.msg = list.length ? `已存移工名單（${list.length} 人）。` : '移工名單是空的：勾選哪些人是移工再存。';
  renderApollo();
}
function mwHTML(){
  if (!canRoutine()) return '';
  if (!MW.from) [MW.from, MW.to] = anRange(+today().slice(8) <= 10 ? 1 : 0);   // 1～10 號預設上個月（做薪資）
  const qk = [0, 1].find(k => { const [f, t] = anRange(k); return MW.from === f && MW.to === t; });
  const list = mwList(), res = MW.res, P = res ? mwPeople(res) : null, meta = ST.get('ot', '_mw');
  const mine = P ? list.map(m => [m, mwFind(P, m)]) : [], mk = new Set(mine.filter(([, p]) => p).map(([, p]) => mwKey(p)));
  const others = P ? [...P.values()].filter(p => !mk.has(mwKey(p)) && p.tot > MW_CAP).sort((a, b) => b.tot - a.tot) : [];
  const nOver = mine.filter(([, p]) => p && p.tot > MW_CAP).length, nLate = mine.reduce((a, [, p]) => a + (p ? p.late.length : 0), 0);
  const editing = !list.length || MW.edit;
  const who = editing ? `<div class="mw-who"><h3>誰是移工</h3>${mwPickHTML(list, P)}</div>`
    : `<div class="mw-who"><p><b>移工名單（${list.length} 人）</b>：${esc(list.map(m => m.name || m.no).join('、'))} <button class="btn sm ghost" type="button" data-mw="edit">改名單</button>${meta && meta.at ? `<span class="muted">（${esc(fmtTime(meta.at))}${meta.by ? ' ' + esc(meta.by) : ''} 改的）</span>` : ''}</p></div>`;
  const body = res ? `<p class="muted">${esc(md(res.from))}～${esc(md(res.to))}：${list.length ? `移工 ${list.length} 人，超過 46 小時 ${nOver} 人，下班超過 17:30 共 ${nLate} 天。` : '還沒設定誰是移工（下面勾選）。'}${res.truncated ? 'Apollo 的筆數太多，只讀了前面一部分。' : ''}${res.from !== MW.from || res.to !== MW.to ? '上面的日期改了：要看新的區間，再按一次「從 Apollo 讀加班時數」。' : ''}</p>
    ${res.pcErr ? `<p class="cal-err" role="alert">上下班打卡沒讀到（${esc(res.pcErr)}）：下班時間、餐費這次看不到，加班時數照樣列。</p>` : ''}
    ${list.length ? `<div class="mw-res">${mine.map(([m, p]) => mwPersonHTML(m, p, res.pcErr)).join('')}</div>` : ''}
    ${mine.some(([, p]) => p && (p.ing || p.cf)) ? '<p class="muted">加班時數包含還沒核准的（簽核中、待確認），系統裡有的都算。</p>' : ''}
    <div class="mw-others">${others.length ? `<h3>其他同仁超過 46 小時（${others.length} 人）</h3><ul>${others.map(p => `<li><b>${esc(p.name)}</b><span class="muted"> ${esc([p.no, p.dept].filter(Boolean).join('・'))}</span>：${p.tot} 小時${p.ing || p.cf ? `（${esc(mwHrs(p))}）` : ''} ${chip(`多 ${mwH(p.tot - MW_CAP)} 小時`, 'warn')}</li>`).join('')}</ul>` : `<p class="muted">其他同仁${P.size ? '' : '這段期間'}沒有人超過 46 小時。</p>`}</div>` : '';
  return `<section class="ov-card an-card mw-card" aria-labelledby="mw-h"><header class="ov-h"><h2 id="mw-h">移工加班時數（Apollo）</h2></header>
    <p class="muted">每月做薪資前：按「上個月」→「從 Apollo 讀加班時數」。小幫手在你已登入的 Apollo 讀「加班統計」和上下班打卡（只讀），列出每位移工的加班時數、有沒有超過 46 小時、從哪一天開始超過，還有下班超過 17:30 的日子（可以申請餐費）。超過 46 小時的部分照舊在 Apollo 截圖、刪掉，手動寫在紙本。要用裝了 104 小幫手（1.11.0 以上）的 Chrome。</p>
    <div class="an-bar"><div class="an-q" role="group" aria-label="快速選日期">${['本月', '上個月'].map((t, k) => `<button class="btn sm" type="button" data-mw="m${k}" aria-pressed="${qk === k}">${t}</button>`).join('')}</div><div class="f"><label for="mw-from">從</label><input id="mw-from" type="date" value="${esc(MW.from)}"></div><div class="f"><label for="mw-to">到</label><input id="mw-to" type="date" value="${esc(MW.to)}"></div>
      <button class="btn primary" type="button" data-mw="fetch"${MW.busy ? ' disabled' : ''}>從 Apollo 讀加班時數</button>${MW.busy && MW.prog ? `<span class="muted" role="status">${esc(MW.prog)}</span>` : ''}</div>
    ${MW.err ? `<div class="cal-err" role="alert"><p>${esc(MW.err)}</p>${MW.steps.length ? `<ol>${MW.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}</div>` : ''}
    ${body}${who}${MW.msg ? `<p class="nf-ok" role="status">${esc(MW.msg)}</p>` : ''}</section>`;
}
/* ---------- 本月壽星（Apollo 相關工作頁，2026-12-08 v109，使用者：生日員福的每月生日人數、姓名統計做進看板）----------
 * 工作手冊「生日員福作業」（每月 10 號前）第 1 步「查看當月壽星有幾位」，接著跟排單人員確認蛋糕、看員福禮券額度。
 * 小幫手 1.13.0 { cdApollo:1, id, t:'bday', month:'YYYY-MM' } → r＝{ ok, month, rows:[{ no, name, dept, md:'MM-DD' }], n（在職人數）, miss（讀不到生日的人數） }
 *   （Apollo 在職名單＋People+ 搜尋；小幫手在 Apollo 頁面裡就只留月日，不帶出生年、身分證）。
 * 讀到的存在資料類別 bday，一個月一筆 { id:'YYYY-MM', rows, n, miss, at, by }：別台電腦、同一個月再打開都看得到；只留最近 13 個月。
 * 身分（正職／兼職／工讀）照看板員工名單（班表 → 員工名單）的工號對，對不到就空白。 */
const BD = {month:'', busy:false, prog:'', err:'', steps:[], msg:''};
const BD_KEEP = 13;
const bdAdd = (m, k) => { const [y, mo] = m.split('-').map(Number), d = new Date(y, mo - 1 + k, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const bdNext = m => bdAdd(m, 1);
const BD_BACK = 6, BD_AHEAD = 12;   // v110：月份下拉選單從 6 個月前到 12 個月後，人資自己選
const bdOk = m => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m || ''));
const bdMd = s => /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(String(s || ''));
const bdDay = s => `${+s.slice(0, 2)}/${+s.slice(3)}`;
const bdRows = r => (Array.isArray(r.rows) ? r.rows : []).filter(x => x && typeof x === 'object' && bdMd(x.md)).slice(0, 500)
  .map(x => ({no:String(x.no || '').slice(0, 20), name:String(x.name || '').slice(0, 40), dept:String(x.dept || '').slice(0, 30), md:x.md})).filter(x => x.no || x.name);
function bdRec(m){ const r = ST.get('bday', m); return r && Array.isArray(r.rows) ? r : null; }
async function bdFetch(){
  if (BD.busy) return;
  const month = BD.month;
  if (!bdOk(month)) { BD.err = '月份不對。'; BD.steps = []; renderApollo(); return; }
  BD.busy = true; BD.err = ''; BD.steps = []; BD.msg = ''; BD.prog = '找小幫手…'; renderApollo();
  const prog = x => { BD.prog = x; renderApollo(); };
  try {
    let p;
    try { p = await apPing(); }
    catch { throw AP_NOEXT(); }
    if (anVer(p.version) < anVer('1.13.0')) throw Object.assign(new Error(`小幫手是 ${p.version || '舊版'}，要 1.13.0 以上才能讀 Apollo 的生日。`), {steps:['到 chrome://extensions 把小幫手換成新版（解壓縮覆蓋資料夾）再按「重新載入」，然後重新整理看板。']});
    prog('小幫手在 Apollo 讀生日…');
    const r = await apHelper({t:'bday', month}, 180000, prog).catch(() => { throw new Error('小幫手 3 分鐘沒有回應，請再按一次。'); });
    if (!r.ok) throw Object.assign(new Error(r.message || 'Apollo 沒有回應'), {steps:Array.isArray(r.steps) ? r.steps : []});
    if (r.month !== month) throw new Error('小幫手回來的月份不對，請再按一次。');
    ST.save('bday', {id:month, rows:bdRows(r), n:Number(r.n) || 0, miss:Number(r.miss) || 0, at:Date.now(), by:myName()});
    const old = (ST.list('bday') || []).map(x => x && x.id).filter(id => /^\d{4}-\d{2}$/.test(id || '')).sort().reverse().slice(BD_KEEP);
    old.forEach(id => ST.remove('bday', id));
  } catch (e) { BD.err = e.message; BD.steps = e.steps || []; }
  BD.busy = false; BD.prog = '';
  if (!BD.err) pipeAuto('[data-bd="fetch"]');
  apwStale(); renderApollo();
}
/** 複製給排單人員、LINE 用的一段文字：「12 月壽星 3 位：12/3 佳佳（營業部）、…」 */
function bdText(m, rec){
  const rows = rec.rows.filter(x => x && bdMd(x.md));
  return `${+m.slice(5)} 月壽星 ${rows.length} 位${rows.length ? '：' + rows.map(x => `${bdDay(x.md)} ${x.name || x.no}${x.dept ? `（${x.dept}）` : ''}`).join('、') : ''}`;
}
async function bdCopy(){
  const rec = bdRec(BD.month);
  if (!rec) return;
  try { await navigator.clipboard.writeText(bdText(BD.month, rec)); BD.msg = '已複製名單，可以貼到 LINE 或給排單人員。'; }
  catch { BD.msg = '這個瀏覽器不讓看板複製：請自己選取上面的名單複製。'; }
  renderApollo();
}
function bdHTML(){
  if (!canRoutine()) return '';
  const cm = curMonth(), nm = bdNext(cm);
  if (!bdOk(BD.month)) BD.month = cm;
  const m = BD.month, y = m.slice(0, 4), ml = `${y === cm.slice(0, 4) ? '' : y + ' 年 '}${+m.slice(5)} 月`, rec = bdRec(m), td = today();
  const opts = Array.from({length:BD_BACK + BD_AHEAD + 1}, (_, i) => bdAdd(cm, i - BD_BACK));
  if (!opts.includes(m)) opts.push(m);
  const optHTML = opts.map(v => `<option value="${v}"${v === m ? ' selected' : ''}>${v.slice(0, 4)} 年 ${+v.slice(5)} 月${v === cm ? '（本月）' : v === nm ? '（下個月）' : ''}${bdRec(v) ? '・讀過' : ''}</option>`).join('');
  const staff = new Map((ST.list('staff') || []).filter(s => s && s.no).map(s => [s.no, s])), kindOf = no => { const s = staff.get(no); return s && s.kind ? s.kind : ''; };
  const rows = rec ? rec.rows.filter(x => x && bdMd(x.md)) : [];
  const tbl = rows.length ? `<div class="mw-tw"><table class="mw-tbl bd-tbl"><thead><tr><th scope="col">生日</th><th scope="col">姓名</th><th scope="col">部門</th><th scope="col">身分</th></tr></thead><tbody>
    ${rows.map(x => { const d = `${y}-${x.md}`, ok = isDate(d), past = ok && d < td;
      return `<tr${past ? ' class="bd-past"' : ''}><td>${bdDay(x.md)}${ok ? `（${WD7[new Date(d + 'T00:00:00').getDay()]}）` : ''}${d === td ? ' ' + chip('今天', 'ok') : ''}</td><td>${esc(x.name || x.no)}${x.no && x.name ? `<span class="muted"> ${esc(x.no)}</span>` : ''}</td><td>${esc(x.dept)}</td><td>${esc(kindOf(x.no))}</td></tr>`; }).join('')}
    </tbody></table></div>` : '';
  const body = rec ? `<div class="bd-res"><p class="bd-sum"><b>${ml}壽星 ${rows.length} 位</b> <span class="muted">（Apollo 在職 ${rec.n} 人${rec.miss ? `，其中 ${rec.miss} 人讀不到生日` : ''}・${esc(fmtTime(rec.at))}${rec.by ? ' ' + esc(rec.by) : ''} 讀的）</span></p>
    ${rows.length ? tbl : `<p class="muted">${ml}沒有在職同仁生日。</p>`}
    ${rec.miss ? `<p class="muted">讀不到生日的人：Apollo 的 People+ 可能沒填生日，要的話到 People+ 補上再讀一次。</p>` : ''}
    <div class="cal-fa"><button class="btn sm" type="button" data-bd="copy">複製名單</button></div></div>`
    : `<p class="muted">${ml}還沒從 Apollo 讀過：按「從 Apollo 讀壽星」。</p>`;
  return `<section class="ov-card an-card bd-card" aria-labelledby="bd-h"><header class="ov-h"><h2 id="bd-h">本月壽星（Apollo）</h2></header>
    <p class="muted">每月 10 號前「生日員福作業」：先選月份（預設本月，也可以選之後或之前的月份），按「從 Apollo 讀壽星」，小幫手在你已登入的 Apollo 讀在職同仁的生日（只讀），列出那個月生日的人數和姓名，再跟排單人員確認蛋糕、看員福禮券額度夠不夠。看板只存姓名、部門和幾月幾號，不存出生年、身分證。要用裝了 104 小幫手（1.13.0 以上）的 Chrome。</p>
    <div class="an-bar"><div class="an-q" role="group" aria-label="快速選月份">${[['m0', '本月', cm], ['m1', '下個月', nm]].map(([k, t, v]) => `<button class="btn sm" type="button" data-bd="${k}" aria-pressed="${m === v}"${BD.busy ? ' disabled' : ''}>${t}（${+v.slice(5)} 月）</button>`).join('')}</div><div class="f"><label for="bd-month">月份</label><select id="bd-month"${BD.busy ? ' disabled' : ''}>${optHTML}</select></div>
      <button class="btn primary" type="button" data-bd="fetch"${BD.busy ? ' disabled' : ''}>從 Apollo 讀壽星</button>${BD.busy && BD.prog ? `<span class="muted" role="status">${esc(BD.prog)}</span>` : ''}</div>
    ${BD.err ? `<div class="cal-err" role="alert"><p>${esc(BD.err)}</p>${BD.steps.length ? `<ol>${BD.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}</div>` : ''}
    ${body}${BD.msg ? `<p class="nf-ok" role="status">${esc(BD.msg)}</p>` : ''}</section>`;
}
/* ---------- 加班補休時數（Apollo 相關工作頁，2026-12-06 前在例行工作；每週二。2026-12-04 從「每週加班補休時數自動統計工作台」Apps Script 搬進看板）----------
 * 計算在 ot-hours.js（HROt）。來源：小幫手 1.10.1 { cdApollo:1, id, t:'otHours' }（1.10.0 打到 Apollo 主管端的報表，人資帳號都「查無資料」，所以要 1.10.1） → r = { ok, file:{ name, b64 }, leave }（Apollo「報表中心 → 假別時數」補休報表 xlsx），
 * 或人資自己選 Apollo 下載的 Excel（#ot-file）。算好就存成今天的週報（資料類別 ot，id＝統計日 YYYY-MM-DD，同一天再讀會蓋掉；最多留 104 週）。
 * 給主管：把表格卡片發到 LINE 主管群組（notifySend 的 flex＝HROt.flex，2026-12-05 起；下載 Excel 2026-12-06 拿掉了，圖片還可以下載。前面可以附一句 note；
 *   雲端後端還是第 43 版以前的話只會發 text＝原本的文字，回傳沒有 flex:true，畫面會說）；或給主管唯讀連結 ot.html#t=代碼（雲端後端 otInfo，不用登入、只能看），
 * 代碼存在同一類資料的 { id:'_link', t, on }（不是日期，otList 不會列出）；換新連結＝新代碼，舊的馬上失效。 */
const OT = {busy:false, prog:'', err:'', steps:[], heads:null, sel:'', label:'', target:'', note:'', forId:'', sent:'', del:'', ask:''};
const OT_KEEP = 104;
function otList(){
  return ST.list('ot').filter(r => r && typeof r.id === 'string' && isDate(r.id) && Array.isArray(r.rows) && Array.isArray(r.tot) && r.tot.length === 4 && /^\d{4}-\d{2}$/.test(r.month || '') && /^\d{4}-\d{2}$/.test(r.prev || ''))
    .map(r => Object.assign({}, r, {label:String(r.label || r.id).slice(0, 40), src:String(r.src || ''), by:String(r.by || ''), notes:(Array.isArray(r.notes) ? r.notes : []).map(String).slice(0, 10),
      rows:r.rows.filter(x => Array.isArray(x) && x.length >= 7).map(x => [String(x[0]).slice(0, 20), String(x[1]).slice(0, 20), String(x[2]).slice(0, 30)].concat(x.slice(3, 7).map(n => Number(n) || 0)))}))
    .sort((a, b) => (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
}
const otLink = () => { const l = ST.get('ot', '_link'); return l && l.on !== false && /^[0-9a-f]{32}$/.test(l.t || '') ? l : null; };
const otLinkUrl = t => new URL('ot.html#t=' + t, location.href.replace(/#.*$/, '')).href;
/** 雲端後端還是舊版（不會發表格卡片）時發的文字：有主管連結就附在最後 */
function otText(rec){ const l = otLink(); return HROt.lineText(rec) + (l ? `\n\n完整的表（可以看以前的週報）：${otLinkUrl(l.t)}` : ''); }
/** 產生／換新／停用主管連結（發 LINE 時表格下面的按鈕跟著換） */
function otSetLink(on){
  ST.save('ot', on ? {id:'_link', t:onbToken(), on:true, at:Date.now(), by:myName()} : Object.assign({}, ST.get('ot', '_link') || {id:'_link'}, {on:false, at:Date.now(), by:myName()}));
  OT.ask = '';
  toast(on ? '已產生主管連結（舊的連結失效）' : '已停用主管連結，主管打不開了');
  renderApollo();
}
const otNow = () => { const d = new Date(); return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
function otParseErr(p){
  const msg = {nohead:'這個檔案找不到標題列（要有「姓名」和「時數」的那一列）。', nocol:`這個檔案少了「${(p.missing || []).join('」「')}」欄。`,
    nodate:'這個檔案找不到每一筆補休的給予日期（要知道是哪個月加班的）。', notot:`這個檔案裡沒有補休${p.leaves && p.leaves.length ? `（有的是：${p.leaves.join('、')}）` : ''}。`, empty:'這個檔案沒有資料。'}[p.err] || '這個檔案看不懂。';
  const steps = p.err === 'notot' ? ['到 Apollo「Attendance → 報表中心 → 假別時數」，假別選「補休」再下載。']
    : ['確認是 Apollo「Attendance → 報表中心 → 假別時數」假別選「補休」下載的報表（「欄位」勾有效期限、可用時數、已用時數、結算狀態）。', '還是不行的話，把這個畫面截圖給負責看板的人（下面是檔案的標題列）。'];
  return Object.assign(new Error(msg), {steps, heads:p.headers || null});
}
function otNotes(rep, p){
  const ym = s => `${+s.slice(0, 4)}/${+s.slice(5, 7)}`, f = HROt.fmt, L = [];
  if (rep.older.length) L.push(`${ym(HROt.prevMonth(rep.prev))} 和更早的補休還有剩：${rep.older.slice(0, 8).map(x => `${x.name} ${f(x.h)}`).join('、')}${rep.older.length > 8 ? ` 等 ${rep.older.length} 人` : ''}（小時，沒有算進表裡）`);
  if (rep.unknown.length) L.push(`這些部門不在原本工作台的部門裡，排在最後：${rep.unknown.join('、')}`);
  if (rep.settled) L.push(`${rep.settled} 筆補休 Apollo 已結算，剩餘算 0`);
  if (rep.noDate) L.push(`${rep.noDate} 筆補休沒有給予日期，沒有算進表裡`);
  if (rep.future) L.push(`${rep.future} 筆補休的給予日在 ${ym(rep.month)} 以後，沒有算進表裡`);
  if (p.other) L.push(`檔案裡另有 ${p.other} 筆不是補休，沒有算`);
  return L;
}
async function otRun(getBytes){
  if (OT.busy) return;
  OT.busy = true; OT.err = ''; OT.steps = []; OT.heads = null; OT.sent = ''; OT.del = ''; renderApollo();
  try {
    const got = await getBytes();
    OT.prog = '讀 Excel、計算…'; renderApollo();
    let aoa;
    try { aoa = await HROt.readXlsx(got.buf, await loadJSZip()); }
    catch { throw Object.assign(new Error('這個檔案讀不出來（不是 Apollo 下載的 .xlsx，或 Excel 元件載入失敗）。'), {steps:['到 Apollo「Attendance → 報表中心 → 假別時數」，假別選「補休」，按「下載報表」，再選那個檔案。', '確認網路正常後再試一次。']}); }
    const p = HROt.parse(aoa);
    if (p.err) throw otParseErr(p);
    const asOf = today(), rep = HROt.compute(p.rows, asOf);
    const rec = HROt.record(rep, {id:asOf, label:OT.label.trim().slice(0, 40) || otNow(), at:Date.now(), by:myName(), src:got.src, notes:otNotes(rep, p)});
    ST.save('ot', rec);
    const old = otList().slice(OT_KEEP).map(r => r.id);
    if (old.length) ST.removeMany('ot', old);
    OT.sel = rec.id; OT.label = '';
    const el = document.getElementById('ot-label'); if (el) el.value = '';
    toast(`已算好，存成 ${md(asOf)} 的週報（${rec.rows.length} 人）`);
    pipeAuto(got.file ? '[data-ot="file"]' : '[data-ot="fetch"]');
  } catch (e) { OT.err = e.message; OT.steps = e.steps || []; OT.heads = e.heads || null; }
  OT.busy = false; OT.prog = ''; apwStale(); renderApollo();
}
function otFromApollo(){
  return otRun(async () => {
    OT.prog = '找小幫手…'; renderApollo();
    let p;
    try { p = await apPing(); } catch { throw AP_NOEXT(); }
    if (anVer(p.version) < anVer('1.10.1')) throw Object.assign(new Error(`小幫手是 ${p.version || '舊版'}，要 1.10.1 以上才能從 Apollo 讀補休時數${p.version === '1.10.0' ? '（1.10.0 會顯示「查無資料」）' : ''}。`),
      {steps:['到 chrome://extensions 把小幫手換成新版（解壓縮覆蓋資料夾）再按「重新載入」，然後重新整理看板。', '換之前也可以：到 Apollo「報表中心 → 假別時數」下載補休的 Excel，按「選 Excel 檔」。']});
    OT.prog = '小幫手在 Apollo 下載補休的假別時數報表…'; renderApollo();
    const r = await apHelper({t:'otHours'}, 180000, x => { OT.prog = x; renderApollo(); }).catch(() => { throw new Error('小幫手 3 分鐘沒有回應，請再按一次。'); });
    if (!r.ok) throw Object.assign(new Error(r.message || 'Apollo 沒有回應'), {steps:Array.isArray(r.steps) ? r.steps : []});
    if (!r.file || typeof r.file.b64 !== 'string' || !r.file.b64) throw new Error('小幫手沒有帶回 Excel 檔，請再按一次。');
    const bin = atob(r.file.b64), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return {buf:u8, src:`Apollo（小幫手 ${p.version}）`};
  });
}
function otFromFile(f){
  if (!f) return;
  if (!/\.xlsx$/i.test(f.name) || f.size > 8 * 1024 * 1024) { OT.err = '請選 Apollo 下載的 .xlsx 檔（8 MB 以內）。'; OT.steps = []; OT.heads = null; renderApollo(); return; }
  otRun(async () => ({buf:new Uint8Array(await f.arrayBuffer()), src:'檔案 ' + f.name.slice(0, 60), file:true}));
}
function otSave(name, blob){
  if (window.HRSched && HRSched.saveBlob) return HRSched.saveBlob(name, blob);
  const a = document.createElement('a'), url = URL.createObjectURL(blob);
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const otCur = () => otList().find(r => r.id === OT.sel) || null;
async function otPng(){
  const rec = otCur(); if (!rec) return;
  try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch {}
  const cv = HROt.drawPng(rec, document), name = `每週加班補休時數統計_${rec.id.replace(/-/g, '')}.png`;
  cv.toBlob(b => { if (b) { otSave(name, b); toast(`已下載 ${name}`); pipeAuto('[data-ot="png"]'); } }, 'image/png');
}
/** 發給主管群組：表格卡片（HROt.flex），前面可以附一句話；雲端後端還是舊版的話它只認得 text，會發原本的文字 */
async function otSend(){
  const rec = otCur();
  if (OT.busy || !OT.target || !rec) return;
  const l = otLink(), note = OT.note.trim();
  let flex;
  try { flex = HROt.flex(rec, {url:l ? otLinkUrl(l.t) : ''}); }
  catch (e) { OT.err = e.message; OT.steps = []; OT.heads = null; OT.sent = ''; renderApollo(); return; }
  OT.busy = true; OT.err = ''; OT.steps = []; OT.heads = null; OT.sent = ''; renderApollo();
  try {
    const j = await AU.api('notifySend', {to:OT.target, title:'加班補休時數', note, flex, text:(note ? note + '\n\n' : '') + otText(rec)});
    NF.st = j.notify || NF.st;
    OT.sent = j.flex ? `已把表格發到${nfTargetName(OT.target)}。`
      : `已發到${nfTargetName(OT.target)}，但雲端後端還是舊版，這次發的是文字；請更新雲端後端（第 44 版），之後才會發表格。`;
    pipeAuto('[data-ot="send"]');
  } catch (e) { OT.err = e.message; }
  OT.busy = false; renderApollo();
}
function otClick(a){
  const list = otList(), i = list.findIndex(r => r.id === OT.sel);
  if (a === 'fetch') otFromApollo();
  else if (a === 'file') { const f = document.getElementById('ot-file'); if (f && !OT.busy) f.click(); }
  else if (a === 'older' && i >= 0 && i < list.length - 1) { OT.sel = list[i + 1].id; OT.del = ''; renderApollo(); }
  else if (a === 'newer' && i > 0) { OT.sel = list[i - 1].id; OT.del = ''; renderApollo(); }
  else if (a === 'png') otPng();
  else if (a === 'send') otSend();
  else if (a === 'link-new') { if (otLink()) { OT.ask = 'new'; renderApollo(); } else otSetLink(true); }
  else if (a === 'link-off') { OT.ask = 'off'; renderApollo(); }
  else if (a === 'link-yes') otSetLink(OT.ask === 'new');
  else if (a === 'link-no') { OT.ask = ''; renderApollo(); }
  else if (a === 'link-copy') {
    const inp = document.getElementById('ot-url');
    if (inp) Promise.resolve(navigator.clipboard && navigator.clipboard.writeText(inp.value)).then(() => toast('已複製主管連結')).catch(() => { inp.select(); toast('請按 Ctrl+C 複製'); });
  }
  else if (a === 'del') { OT.del = OT.sel; renderApollo(); }
  else if (a === 'del-no') { OT.del = ''; renderApollo(); }
  else if (a === 'del-yes' && OT.del) {
    const old = ST.get('ot', OT.del); OT.del = '';
    if (old) { ST.remove('ot', old.id); OT.sel = ''; toast(`已刪除 ${old.label || old.id} 的週報`, () => { ST.save('ot', old); OT.sel = old.id; renderApollo(); }, 10000); }
    renderApollo();
  }
}
function otTableHTML(rec){
  const t = HROt.table(rec), n = t.length, f = HROt.fmt, tot = t[n - 1];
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
    <tfoot><tr><th scope="row" colspan="2">總計</th>${[2, 3, 4, 5].map(c => `<td class="num${c === 4 ? ' ot-pay' : ''}">${f(tot[c])}</td>`).join('')}</tr></tfoot></table></div>
    <p class="ot-stamp">以上資料統計至 ${esc(rec.label)}</p>`;
}
function otHTML(){
  if (!canRoutine() || !window.HROt) return '';
  const list = otList();
  if (!OT.sel || !list.some(r => r.id === OT.sel)) OT.sel = list.length ? list[0].id : '';
  const i = list.findIndex(r => r.id === OT.sel), rec = i >= 0 ? list[i] : null;
  const tg = nfTargets(), dmK = new Set(((NF.st && NF.st.groups) || []).filter(g => g.type === 'user').map(g => g.k));
  if (!OT.target || !tg.some(([k]) => k === OT.target)) OT.target = (tg.find(([k]) => k !== 'sched' && !dmK.has(k)) || tg.find(([k]) => k !== 'sched') || tg[0] || [''])[0];
  if (rec && OT.forId !== rec.id) { OT.forId = rec.id; OT.sent = ''; }
  const del = rec && OT.del === rec.id;
  const shown = rec ? `
    <div class="ot-hist"><div class="f"><label for="ot-sel">週報紀錄（共 ${list.length} 週）</label><select id="ot-sel">${list.map((r, k) => `<option value="${esc(r.id)}"${r.id === rec.id ? ' selected' : ''}>${k === 0 ? '【最新】' : ''}${esc(r.label)}</option>`).join('')}</select></div>
      <button class="btn sm ghost" type="button" data-ot="older"${i >= list.length - 1 ? ' disabled' : ''}>◀ 上一週</button><button class="btn sm ghost" type="button" data-ot="newer"${i <= 0 ? ' disabled' : ''}>下一週 ▶</button></div>
    <p class="muted">${esc(md(rec.id))} 讀的${rec.src ? `・${esc(rec.src)}` : ''}${rec.by ? `・${esc(rec.by)}` : ''}・${rec.rows.length} 人</p>
    ${rec.notes.length ? `<ul class="ot-notes">${rec.notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${otTableHTML(rec)}
    <div class="cal-fa"><button class="btn sm" type="button" data-ot="png">下載圖片（.png）</button><span class="sp"></span>
      ${del ? `<span class="muted">刪掉 ${esc(rec.label)} 這週的紀錄？</span><button class="btn sm danger-solid" type="button" data-ot="del-yes">確定刪除</button><button class="btn sm ghost" type="button" data-ot="del-no">取消</button>`
        : '<button class="btn sm ghost danger" type="button" data-ot="del">刪除這週的紀錄</button>'}</div>
    <div class="an-send">
      <div class="f"><label for="ot-target">發到哪個群組</label><select id="ot-target">${tg.length ? tg.map(([k, n]) => `<option value="${esc(k)}"${OT.target === k ? ' selected' : ''}>${esc(n)}</option>`).join('') : '<option value="">還沒有群組</option>'}</select></div>
      <div class="f"><label for="ot-note">先發一句話（可不填）</label><input id="ot-note" type="text" maxlength="500" value="${esc(OT.note)}" placeholder="例如：各位主管好，這週的加班補休時數如下"></div>
      <p class="muted">會發一張表格到 LINE（${rec.rows.length} 人，跟上面的表一樣，沒有員工編號；人多會分成幾張左右滑）${otLink() ? '，最下面有「看完整的表、以前的週報」按鈕（主管唯讀連結）' : ''}。</p>
      <div class="cal-fa"><button class="btn sm primary" type="button" data-ot="send"${OT.busy || !tg.length || !OT.target ? ' disabled' : ''}>發給主管群組</button>${OT.sent ? `<span class="nf-ok" role="status">${esc(OT.sent)}</span>` : ''}</div>
      ${tg.some(([k]) => k !== 'sched') ? '' : '<p class="muted">還沒有主管群組：把 LINE 機器人加進主管群組，到「<button class="link" type="button" data-go="routine" data-focus="nf">例行工作 → LINE 定時通知</button>」按「＋ 加群組／私訊」綁定。</p>'}
    </div>` : `<p class="muted">還沒有週報紀錄。${S.loaded ? '' : '（讀取中…）'}</p>`;
  return `<section class="ov-card an-card ot-card" aria-labelledby="ot-h"><header class="ov-h"><h2 id="ot-h">加班補休時數（Apollo）</h2></header>
    <p class="muted">每週二：按「從 Apollo 讀補休時數」，小幫手會在你已登入的 Apollo 下載「報表中心 → 假別時數」的補休報表（只讀），看板算出每個人這個月、上個月的加班和剩餘時數，存成今天的週報（同一天再讀會蓋掉）。沒裝小幫手的電腦：自己在 Apollo 下載補休的 Excel，按「選 Excel 檔」。</p>
    <div class="an-bar"><div class="f ot-lb"><label for="ot-label">統計時間（可不填，預設現在）</label><input class="inp" id="ot-label" maxlength="40" placeholder="例：2026.12.08 14:15" value="${esc(OT.label)}"></div>
      <button class="btn primary" type="button" data-ot="fetch"${OT.busy ? ' disabled' : ''}>從 Apollo 讀補休時數</button><button class="btn" type="button" data-ot="file"${OT.busy ? ' disabled' : ''}>選 Excel 檔</button>${OT.busy && OT.prog ? `<span class="muted" role="status">${esc(OT.prog)}</span>` : ''}</div>
    ${OT.err ? `<div class="cal-err" role="alert"><p>${esc(OT.err)}</p>${OT.steps.length ? `<ol>${OT.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}${OT.heads && OT.heads.length ? `<p class="ot-heads">標題列：${OT.heads.filter(Boolean).map(h => `「${esc(h)}」`).join('')}</p>` : ''}</div>` : ''}
    ${shown}${otLinkHTML()}</section>`;
}
function otLinkHTML(){
  const l = otLink(), ask = OT.ask && l ? OT.ask : '';
  const conf = ask ? `<div class="cal-fa"><span class="muted">${ask === 'new' ? '換新連結後，舊的連結馬上打不開，要把新連結再給主管一次。確定？' : '停用後主管打不開這個連結（之後可以再產生新的）。確定？'}</span>
      <button class="btn sm danger-solid" type="button" data-ot="link-yes">${ask === 'new' ? '確定換新' : '確定停用'}</button><button class="btn sm ghost" type="button" data-ot="link-no">取消</button></div>` : '';
  return `<div class="ot-link"><h3 class="ot-lh">主管唯讀連結</h3>
    <p class="muted">主管用手機或電腦打開就能看最新的週報、往前翻、下載圖片，<b>不用登入、不能改</b>（看不到員工編號和上面的提醒）。連結等於鑰匙，只給主管；外流了就按「換新連結」。</p>
    ${l ? `<div class="sl-link"><input id="ot-url" readonly value="${esc(otLinkUrl(l.t))}" aria-label="主管唯讀連結"><button class="btn sm" type="button" data-ot="link-copy">複製</button><a class="btn sm" href="${esc(otLinkUrl(l.t))}" target="_blank" rel="noopener">開啟</a></div>
      ${ask ? conf : `<div class="cal-fa"><button class="btn sm ghost" type="button" data-ot="link-new">換新連結</button><button class="btn sm ghost danger" type="button" data-ot="link-off">停用連結</button></div>`}`
      : `<div class="cal-fa"><button class="btn sm" type="button" data-ot="link-new">產生主管連結</button></div>`}
  </div>`;
}
/* ---------- 「Apollo 出勤・簽核」（2026-12-03 放在總覽，12-06 搬到 Apollo 相關工作頁）：小幫手讀本月還沒補單的異常＋全公司還沒簽完的表單 → 人資看過按一下私訊提醒執行長 ---------- */
// 表單：小幫手 1.7.0 起 { cdApollo:1, id, t:'forms' } → r = { ok, total, byKind:[{ kind, n }], byApprover:[{ name, n }], oldest, rows, truncated }。
// 上次讀到的數字（只有統計，不含明細）存在這個瀏覽器（localStorage cd_ap_sum），下次打開還看得到。
const OA = {busy:false, prog:'', err:'', steps:[], sum:null, note:'', target:'', sent:''};
const AP_KEY = 'cd_ap_sum';
try { const j = JSON.parse(localStorage.getItem(AP_KEY) || 'null'); if (j && j.at && j.an) OA.sum = j; } catch {}
/** [[名稱, 數量]]，大到小；小幫手沒給統計就從明細數 */
function apTally(list, key, rows){
  let t = (Array.isArray(list) ? list : []).filter(x => x && typeof x === 'object').map(x => [String(x[key] || '').slice(0, 30) || '（未註明）', Math.max(0, Math.round(Number(x.n) || 0))]).filter(x => x[1] > 0);
  if (!t.length && Array.isArray(rows)) { const m = new Map(); for (const r of rows) if (r && typeof r === 'object') { const k = String(r[key === 'name' ? 'approver' : key] || '').slice(0, 30); if (k) m.set(k, (m.get(k) || 0) + 1); } t = [...m.entries()]; }
  return t.sort((a, b) => b[1] - a[1]).slice(0, 20);
}
async function apRefresh(){
  if (OA.busy) return;
  const to = today(), from = to.slice(0, 8) + '01', prog = x => { OA.prog = x; renderApollo(); };
  OA.busy = true; OA.err = ''; OA.steps = []; OA.sent = ''; OA.prog = '找小幫手…'; renderApollo();
  try {
    let p;
    try { p = await apPing(); } catch { throw AP_NOEXT(); }
    if (anVer(p.version) < anVer('1.6.0')) throw Object.assign(new Error(`小幫手是 ${p.version || '舊版'}，要 1.6.0 以上才能讀 Apollo。`), {steps:['到 chrome://extensions 把小幫手換成新版（解壓縮覆蓋資料夾）再按「重新載入」，然後重新整理看板。']});
    const res = await anLoad(from, to, true, p, prog);   // v104：一樣拿掉遲到、公事加班無對應加班單，對照請假
    Object.assign(AN, {from, to, noForm:true, res, err:'', steps:[], sent:''});   // 明細也放到同一頁的「出缺勤異常」
    const sum = {at:Date.now(), from, to, an:{n:AN.res.rows.length, total:AN.res.total, people:AN.res.people, depts:anGroups().map(([d, l]) => [d, l.length])}, fm:null, fmNote:''};
    if (anVer(p.version) >= anVer('1.7.0')) {
      prog('小幫手在 Apollo 讀還沒簽完的表單…');
      const f = await apHelper({t:'forms'}, 180000, prog).catch(() => ({ok:false, message:'小幫手 3 分鐘沒有回應'}));
      if (f && f.ok) {
        const rows = Array.isArray(f.rows) ? f.rows : [];
        sum.fm = {total:Math.max(0, Math.round(Number(f.total) || rows.length)), byKind:apTally(f.byKind, 'kind', rows), byApprover:apTally(f.byApprover, 'name', rows), oldest:isDate(f.oldest) ? f.oldest : '', truncated:!!f.truncated};
      } else sum.fmNote = `還沒簽完的表單沒讀到：${(f && f.message) || 'Apollo 沒有回應'}`;
    } else sum.fmNote = `還沒簽完的表單要小幫手 1.7.0 以上才讀得到（現在是 ${p.version}）。`;
    OA.sum = sum;
    try { localStorage.setItem(AP_KEY, JSON.stringify(sum)); } catch {}
    pipeAuto('[data-ap="fetch"]');
  } catch (e) { OA.err = e.message; OA.steps = e.steps || []; }
  OA.busy = false; OA.prog = ''; apwStale(); renderApollo();
}
/** 給執行長的文字（雲端後端是舊版、不會發表格時發這個） */
function apText(){
  const s = OA.sum; if (!s) return '';
  const d = new Date(), L = [`【人事提醒】${d.getMonth() + 1}/${d.getDate()}（${WD7[d.getDay()]}）`];
  if (s.fm) {
    if (s.fm.total) {
      L.push(`Apollo 還有 ${s.fm.total} 張表單沒簽完${s.fm.byKind.length ? '：' + s.fm.byKind.map(([k, n]) => `${k} ${n} 張`).join('、') : ''}。`);
      if (s.fm.byApprover.length) L.push(`目前在：${s.fm.byApprover.slice(0, 8).map(([k, n]) => `${k} ${n} 張`).join('、')}${s.fm.byApprover.length > 8 ? '…' : ''}。`);
      if (s.fm.oldest) L.push(`最早一張是 ${md(s.fm.oldest)} 送出的。`);
    } else L.push('Apollo 目前沒有還沒簽完的表單。');
  }
  L.push(s.an.n ? `本月（${md(s.from)}～${md(s.to)}）還沒補單的出缺勤異常：${s.an.n} 筆、${s.an.people} 人。` : `本月（${md(s.from)}～${md(s.to)}）沒有還沒補單的出缺勤異常。`);
  if (s.fm && s.fm.total) L.push('麻煩撥空到 Apollo 簽核，謝謝！');
  return L.join('\n');
}
/** 發給執行長：表格卡片（HRAn.ap，2026-12-06 起；原本是可以改的一段文字），前面可以附一句話；雲端後端是舊版的話它只會發 text＝apText() */
async function apSend(){
  if (OA.busy || !OA.target || !OA.sum) return;
  const note = OA.note.trim();
  let flex = [];
  try { flex = window.HRAn && HRAn.ap ? HRAn.ap(OA.sum) : []; } catch (e) { OA.err = e.message; OA.steps = []; renderApollo(); return; }
  OA.busy = true; OA.err = ''; OA.steps = []; OA.sent = ''; renderApollo();
  try {
    const text = (note ? note + '\n\n' : '') + apText();
    const j = await AU.api('notifySend', flex.length ? {to:OA.target, title:'提醒執行長', note, flex, text} : {to:OA.target, title:'提醒執行長', text});
    NF.st = j.notify || NF.st;
    OA.sent = j.flex ? `已把表格發給${nfTargetName(OA.target)}。` : `已發給${nfTargetName(OA.target)}，但雲端後端還是舊版，這次發的是文字；請更新雲端後端（第 44 版），之後才會發表格。`;
    pipeAuto('[data-ap="send"]');
  } catch (e) { OA.err = e.message; }
  OA.busy = false; renderApollo();
}
function apHTML(){
  if (!canRoutine()) return '';
  if (!NF.st && !NF.busy && !NF.err && S.loaded) setTimeout(() => { if (!NF.st && !NF.busy) nfCall('notifyStatus'); }, 0);
  const s = OA.sum, tg = nfTargets(), dm = ((NF.st && NF.st.groups) || []).filter(g => g.type === 'user');
  if (!OA.target || !tg.some(([k]) => k === OA.target)) OA.target = dm.length ? dm[0].k : '';
  const at = s ? new Date(s.at).toLocaleString('zh-TW', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'}) : '';
  const chips = (l, cls) => l.map(([k, n]) => chip(`${k} ${n}`, cls || '')).join('');
  const body = !s ? '<p class="muted">按「從 Apollo 更新」，小幫手會在你已登入的 Apollo 讀本月還沒補單的出缺勤異常、全公司還沒簽完的表單（只讀，不會改 Apollo）。要用裝了 104 小幫手的 Chrome。</p>'
    : `<div class="flow-mini ap-stats">
        <button class="fm" type="button" data-go="apollo" data-focus="an"><span class="fm-n">${s.an.n}</span><span class="fm-t">本月還沒補單的異常・${s.an.people} 人</span></button>
        <div class="fm ap-fm"><span class="fm-n">${s.fm ? s.fm.total : '–'}</span><span class="fm-t">還沒簽完的表單</span></div></div>
      ${s.an.depts.length ? `<div class="ap-row"><span class="muted">異常</span><span class="chips">${chips(s.an.depts, 'warn')}</span></div>` : ''}
      ${s.fm && s.fm.byKind.length ? `<div class="ap-row"><span class="muted">表單</span><span class="chips">${chips(s.fm.byKind)}</span></div>` : ''}
      ${s.fm && s.fm.byApprover.length ? `<div class="ap-row"><span class="muted">在誰那裡</span><span class="chips">${chips(s.fm.byApprover)}</span></div>` : ''}
      ${s.fm && s.fm.oldest ? `<p class="muted">最早一張還沒簽完的是 ${esc(md(s.fm.oldest))} 送出的${s.fm.truncated ? '（表單太多，小幫手只讀了一部分）' : ''}。</p>` : ''}
      ${s.fmNote ? `<p class="muted">${esc(s.fmNote)}</p>` : ''}
      ${AN.res && s.an.n ? '<button class="ov-more" type="button" data-go="apollo" data-focus="an">看異常明細、發給主管群組 →</button>' : ''}`;
  const send = s ? `<div class="an-send">
      <div class="f"><label for="ap-target">發給</label><select id="ap-target">${dm.length ? '' : '<option value="">— 請選 —</option>'}${tg.map(([k, n]) => `<option value="${esc(k)}"${OA.target === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
      <div class="f"><label for="ap-note">先發一句話（可不填）</label><input id="ap-note" type="text" maxlength="500" value="${esc(OA.note)}" placeholder="例如：執行長好，這週還沒簽完的表單如下"></div>
      <p class="muted">會發一張表格：還沒簽完的表單（哪幾種、在誰那裡、最早一張）和本月還沒補單的出缺勤異常（各部門幾筆）。</p>
      <div class="cal-fa"><button class="btn sm primary" type="button" data-ap="send"${OA.busy || !OA.target ? ' disabled' : ''}>發給執行長</button>${OA.sent ? `<span class="nf-ok" role="status">${esc(OA.sent)}</span>` : ''}</div>
      ${dm.length ? '' : '<p class="muted">還沒綁定執行長的 LINE 私訊：請執行長加 LINE 機器人好友；你到「<button class="link" type="button" data-go="routine" data-focus="nf">例行工作 → LINE 定時通知</button>」按「＋ 加群組／私訊」產生綁定碼，請執行長私訊機器人傳「通知綁定 六位數字」。</p>'}
    </div>` : '';
  return `<section class="ov-card ap-card" aria-labelledby="ap-h"><header class="ov-h"><h2 id="ap-h">Apollo 出勤・簽核</h2>${at ? `<span class="muted">${esc(at)} 更新</span>` : ''}<span class="sp"></span><button class="btn sm" type="button" data-ap="fetch"${OA.busy ? ' disabled' : ''}>從 Apollo 更新</button></header>
    ${OA.busy && OA.prog ? `<p class="muted" role="status">${esc(OA.prog)}</p>` : ''}
    ${OA.err ? `<div class="cal-err" role="alert"><p>${esc(OA.err)}</p>${OA.steps.length ? `<ol>${OA.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : ''}</div>` : ''}
    ${body}${send}</section>`;
}
/* ---------- LINE 定時通知（例行工作頁最下面；資料類別 notify，雲端後端每 15 分鐘看一次、時間到就在群組發） ---------- */
const NF = {st:null, busy:false, msg:'', err:false, edit:null, unbind:''};
const NF_CYC = [['monthly','每月'],['weekly','每週'],['daily','每天'],['once','只發一次']];
function nfList(){
  return ST.list('notify').filter(r => r && r.id != null && typeof r.title === 'string' && !r.auto).map(r => ({   // auto：到期提醒自動排的（下面另外列）id:String(r.id), title:r.title.slice(0, 40), to:String(r.to || ''), cyc:NF_CYC.some(([k]) => k === r.cyc) ? r.cyc : 'monthly',
    wd:Number.isInteger(r.wd) ? r.wd : 1, dd:Number.isInteger(r.dd) ? r.dd : 1, date:isDate(r.date) ? r.date : '', time:/^\d{2}:\d{2}$/.test(r.time || '') ? r.time : '09:00', text:typeof r.text === 'string' ? r.text.slice(0, 1000) : '', on:r.on !== false, order:Number(r.order) || 0, mn:typeof r.mn === 'string' ? r.mn.slice(0, 40) : ''}))
    .sort((a, b) => a.order - b.order);
}
const nfWhen = x => (x.cyc === 'daily' ? '每天' : x.cyc === 'weekly' ? `每週${WD7[x.wd]}` : x.cyc === 'monthly' ? `每月 ${x.dd} 號` : x.date.replace(/-/g, '/')) + ' ' + x.time;
function nfTargets(){ const st = NF.st || {}; return (st.sched ? [['sched', `改班表的群組「${st.sched.name}」`]] : []).concat((st.groups || []).map(g => [g.k, g.type === 'user' ? `私訊「${g.name}」` : `「${g.name}」`])); }
function nfRender(){ renderRoutine(); if (S.view === 'apollo') renderApollo(); }   // 發 LINE 的群組清單（Apollo 相關工作頁）也要跟著更新
const nfTargetName = to => { const t = nfTargets().find(([k]) => k === to); return t ? t[1] : '（群組不見了，請重新選）'; };
async function nfCall(action, payload, okMsg){
  NF.busy = true; nfRender();
  try {
    const j = await Promise.race([AU.api(action, payload || {}), new Promise((_, no) => setTimeout(() => no(new Error('連不到雲端（30 秒沒有回應），請按「重新整理」再試一次。')), 30000))]);
    NF.st = j.notify || NF.st; NF.msg = typeof okMsg === 'function' ? okMsg(j) : (okMsg || ''); NF.err = false;
  }
  catch (e) { NF.msg = e.message; NF.err = true; if (e.data && e.data.notify) NF.st = e.data.notify; }
  NF.busy = false; nfRender();
}
/** 從工作手冊帶入：每週、每月有最後完成日的工作 */
function nfFromManual(id){
  const i = M.byId.get(id), d = NF.edit;
  if (!i || !d) return;
  d.title = i.title.slice(0, 40);
  if (i.kind === 'weekly' && i.weekday >= 0) { d.cyc = 'weekly'; d.wd = i.weekday; }
  else if (i.kind === 'monthly' && mnDay(i)) { d.cyc = 'monthly'; d.dd = mnDay(i); }
  d.text = `【提醒】今天（{日期}）要完成：${i.title}`;
  d.mn = i.id;   // 記得是哪一項：工作手冊會顯示「LINE 提醒」
}
function nfFormHTML(){
  const d = NF.edit, tg = nfTargets();
  const src = M.items.filter(i => (i.kind === 'weekly' && i.weekday >= 0) || (i.kind === 'monthly' && mnDay(i)));
  const when = d.cyc === 'weekly' ? `<div class="f"><label for="nff-wd">星期幾</label><select id="nff-wd">${[1, 2, 3, 4, 5, 6, 0].map(w => `<option value="${w}"${d.wd === w ? ' selected' : ''}>星期${WD7[w]}</option>`).join('')}</select></div>`
    : d.cyc === 'monthly' ? `<div class="f"><label for="nff-dd">每月幾號</label><input id="nff-dd" type="number" min="1" max="31" inputmode="numeric" value="${d.dd}"></div>`
    : d.cyc === 'once' ? `<div class="f"><label for="nff-date">日期</label><input id="nff-date" type="date" value="${esc(d.date)}"></div>` : '';
  return `<form class="nf-form" id="nf-form" novalidate aria-label="${d.id ? '修改通知' : '新增通知'}">
    ${!d.id && src.length ? `<div class="f wide"><label for="nff-src">從工作手冊帶入（可不選）</label><select id="nff-src"><option value="">—</option>${src.map(i => `<option value="${esc(i.id)}">${esc(i.title)}（${esc(mnDeadlineText(i))}）</option>`).join('')}</select></div>` : ''}
    <div class="f"><label for="nff-title">名稱 *</label><input id="nff-title" maxlength="40" value="${esc(d.title)}" placeholder="例：核對出勤表單"></div>
    <div class="f"><label for="nff-to">發到哪個群組 *</label><select id="nff-to">${tg.length ? tg.map(([k, n]) => `<option value="${esc(k)}"${d.to === k ? ' selected' : ''}>${esc(n)}</option>`).join('') : '<option value="">還沒有群組</option>'}</select></div>
    <div class="f"><label for="nff-cyc">多久一次</label><select id="nff-cyc">${NF_CYC.map(([k, l]) => `<option value="${k}"${d.cyc === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    ${when}
    <div class="f"><label for="nff-time">幾點</label><input id="nff-time" type="time" value="${esc(d.time)}"></div>
    <div class="f wide"><label for="nff-text">要發的內容 *</label><textarea id="nff-text" rows="3" maxlength="1000" placeholder="例：{月} 月的出勤表單請在今天核對完">${esc(d.text)}</textarea><span class="mn-parse">可以寫 {日期}（12/25（五））、{月}、{下個月}，發的時候會換成當天的日期。</span></div>
    <label class="nf-on"><input type="checkbox" id="nff-on"${d.on ? ' checked' : ''}> 啟用</label>
    ${NF.msg ? `<p class="${NF.err ? 'cal-err' : 'nf-ok'}" role="${NF.err ? 'alert' : 'status'}">${esc(NF.msg)}</p>` : ''}
    <div class="cal-fa"><button class="btn sm primary" type="submit"${NF.busy ? ' disabled' : ''}>${d.id ? '儲存' : '新增'}</button><button class="btn sm" type="button" data-nf="cancel">取消</button>
      <button class="btn sm ghost" type="button" data-nf="test"${NF.busy || !tg.length ? ' disabled' : ''}>現在發一則試試</button>${d.id ? '<span class="sp"></span><button class="btn sm danger" type="button" data-nf="del">刪除</button>' : ''}</div>
  </form>`;
}
function nfHTML(){
  if (!canRoutine()) return '';
  if (!NF.st && !NF.busy && !NF.err && S.loaded) setTimeout(() => { if (!NF.st && !NF.busy) nfCall('notifyStatus'); }, 0);
  const st = NF.st, list = nfList(), e = NF.edit;
  let body;
  if (!st) body = `<p class="muted">${NF.err ? esc(NF.msg) : '讀取中…'} <button class="btn sm ghost" type="button" data-nf="refresh"${NF.busy ? ' disabled' : ''}>重新整理</button></p>`;
  else if (!st.token) body = '<p>還沒有設定 LINE 機器人：先到「班表」頁的「LINE 群組改班表」貼 LINE 金鑰，再回來設定定時通知。</p>';
  else {
    const groups = (st.sched ? [`<span class="chip">改班表的群組「${esc(st.sched.name)}」</span>`] : []).concat((st.groups || []).map(g => NF.unbind === g.k
      ? `<span class="chip warn">確定不再發到${g.type === 'user' ? '私訊' : ''}「${esc(g.name)}」？<button class="link" type="button" data-nf="unbind-yes" data-k="${esc(g.k)}">確定</button> <button class="link" type="button" data-nf="unbind-no">不要</button></span>`
      : `<span class="chip">${g.type === 'user' ? '私訊' : ''}「${esc(g.name)}」<button class="nf-x" type="button" data-nf="unbind" data-k="${esc(g.k)}" aria-label="不再發到${g.type === 'user' ? '私訊' : ''}「${esc(g.name)}」">✕</button></span>`)).join('');
    const code = st.code ? `<p class="nf-code" role="status">把 LINE 機器人加進要收通知的群組，在群組裡傳：<b>通知綁定 ${esc(st.code.c)}</b>（${new Date(st.code.x).toLocaleTimeString('zh-TW', {hour:'2-digit', minute:'2-digit'})} 前有效）。要私訊給某個人（例如執行長）：請他先加機器人好友，再私訊機器人傳同一句。綁好後按「重新整理」。</p>` : '';
    const row = x => e && e.id === x.id ? `<li class="nf-edit">${nfFormHTML()}</li>`
      : `<li class="nf-row${x.on ? '' : ' off'}"><label class="nf-sw"><input type="checkbox" data-nf="on" data-id="${esc(x.id)}"${x.on ? ' checked' : ''} aria-label="啟用「${esc(x.title)}」"></label>
        <span class="nf-main"><b>${esc(x.title)}</b><span class="nf-sub">${esc(nfWhen(x))} → ${esc(nfTargetName(x.to))}</span><span class="nf-text">${lineHTML(x.text)}</span></span>
        <button class="btn sm ghost" type="button" data-nf="edit" data-id="${esc(x.id)}">修改</button></li>`;
    const log = (st.log || []).slice(0, 6).map(l => `<li>${chip(l.ok ? '已發' : '沒發出去', l.ok ? 'ok' : 'warn')} ${esc(new Date(l.at).toLocaleString('zh-TW', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'}))}・${esc(l.title)} → ${esc(l.to)}${l.ok ? '' : `（${esc(String(l.code))}）`}</li>`).join('');
    body = `<div class="nf-groups"><span class="muted">發到：</span>${groups || '<span class="muted">還沒有群組</span>'}<button class="btn sm" type="button" data-nf="code"${NF.busy ? ' disabled' : ''}>＋ 加群組／私訊</button><button class="btn sm ghost" type="button" data-nf="refresh"${NF.busy ? ' disabled' : ''}>重新整理</button></div>${code}
      ${list.length || e ? `<ul class="nf-list">${list.map(row).join('')}${e && !e.id ? `<li class="nf-edit">${nfFormHTML()}</li>` : ''}</ul>` : '<p class="muted">還沒有定時通知。按「＋ 新增通知」，可以直接從工作手冊帶入有最後完成日的工作。</p>'}
      ${NF.msg && !NF.err && !e ? `<p class="muted" role="status">${esc(NF.msg)}</p>` : ''}
      ${dueHTML()}
      ${log ? `<details class="nf-log"><summary>最近發送紀錄</summary><ul>${log}</ul></details>` : ''}`;
  }
  const q = st && st.quota ? `<span class="muted">本月 LINE 已用 ${st.quota.used} 則${st.quota.limit ? `／上限 ${st.quota.limit}` : ''}（群組訊息依收到的人數計算）</span>` : '';
  return `<section class="ov-card nf-card" aria-labelledby="nf-h"><header class="ov-h"><h2 id="nf-h">LINE 定時通知</h2>${q}<span class="sp"></span>${st && st.token ? `<button class="btn sm primary" type="button" data-nf="add"${e && !e.id ? ' disabled' : ''}>＋ 新增通知</button>` : ''}</header>
    <p class="muted">時間到了，LINE 機器人自動在群組發提醒（每 15 分鐘檢查一次，最多晚 15 分鐘；超過 3 小時沒發就不補）。</p>${body}</section>`;
}
function nfStart(id){
  NF.msg = ''; NF.err = false;
  if (!id) { const tg = nfTargets(); NF.edit = {id:'', title:'', to:tg.length ? tg[0][0] : '', cyc:'monthly', wd:2, dd:25, date:'', time:'09:00', text:'', on:true}; }
  else { const x = nfList().find(r => r.id === id); if (!x) return; NF.edit = Object.assign({}, x); }
  S.rtTab = 'nf';
  renderRoutine();
  const el = $('#nff-title'); if (el) { el.focus(); el.closest('.nf-card').scrollIntoView({block:'nearest'}); }
}
function nfStop(){ NF.edit = null; NF.msg = ''; NF.err = false; renderRoutine(); }
function nfItem(d){ return {id:d.id || rid('nf'), title:d.title.trim().slice(0, 40), to:d.to, cyc:d.cyc, ...(d.cyc === 'weekly' ? {wd:d.wd} : d.cyc === 'monthly' ? {dd:d.dd} : d.cyc === 'once' ? {date:d.date} : {}), time:d.time, text:d.text.trim().slice(0, 1000), on:d.on, ...(d.mn ? {mn:String(d.mn).slice(0, 40)} : {})}; }
function nfCheck(d){
  if (!d.title.trim()) return ['請填名稱。', '#nff-title'];
  if (!d.to) return ['請選要發到哪個群組（先按「加群組／私訊」綁定）。', '#nff-to'];
  if (d.cyc === 'monthly' && !(d.dd >= 1 && d.dd <= 31)) return ['每月幾號要填 1–31。', '#nff-dd'];
  if (d.cyc === 'once' && !isDate(d.date)) return ['請選日期。', '#nff-date'];
  if (!/^\d{2}:\d{2}$/.test(d.time)) return ['請選時間。', '#nff-time'];
  if (!d.text.trim()) return ['請填要發的內容。', '#nff-text'];
  return null;
}
function nfSave(){
  const d = NF.edit; if (!d || !canRoutine()) return;
  const bad = nfCheck(d);
  if (bad) { NF.msg = bad[0]; NF.err = true; renderRoutine(); const el = $(bad[1]); if (el) el.focus(); return; }
  const old = d.id ? ST.get('notify', d.id) : null, now = Date.now(), list = nfList();
  const rec = Object.assign({}, old || {createdAt:now, createdBy:myName(), order:(list.length ? Math.max(...list.map(x => x.order)) : 0) + 1}, nfItem(d), {updatedAt:now, updatedBy:myName()});
  if (rec.cyc !== 'weekly') delete rec.wd; if (rec.cyc !== 'monthly') delete rec.dd; if (rec.cyc !== 'once') delete rec.date;
  ST.save('notify', rec);
  NF.edit = null;
  toast(old ? `已儲存：${rec.title}` : `已新增通知：${rec.title}`);
  ST.syncNow().then(() => nfCall('notifyStatus', {}, rec.on ? `「${rec.title}」會在${nfWhen(rec)}發到${nfTargetName(rec.to)}。` : ''));
}
function nfDelete(){
  const d = NF.edit; if (!d || !d.id || !canRoutine()) return;
  const old = ST.get('notify', d.id); if (!old) { nfStop(); return; }
  ST.remove('notify', d.id); NF.edit = null; renderRoutine();
  toast(`已刪除通知：${old.title}`, () => { ST.save('notify', old); renderRoutine(); ST.syncNow().then(() => nfCall('notifyStatus')); }, 10000);
  ST.syncNow().then(() => nfCall('notifyStatus'));
}
/* ---------- 到期提醒發 LINE（2026-12-06 v100，使用者選的）----------
 * 工作手冊讀出來的到期日（i.dues：租約、續約、就業安定費、三節禮盒、保險…；每月固定的 mday 不發，由看板、定時通知提醒），
 *   在開始提醒那天（到期前 lead 天）、到期前 7 天、到期當天各發一次，同一天的合成一則表格卡片（HRAn.due）。
 * 看板排好每一天要發的，存成 notify 的「只發一次」通知（id due-YYYY-MM-DD、auto:'due'，定時通知清單不列），雲端後端照時間發
 *   （第 45 版起有 flex 就發表格；第 44 版以前只認得 text，發文字）。
 * 打勾完成（例行工作這一期、不定期的 fin）或改了工作手冊，看板重新排，後面的就不發。設定存在 notify 的 { id:'_due', on, to, time }，預設關著。
 * 看板每次畫面更新後 1.5 秒比對一次（有「例行工作設定」權限、工作手冊讀到了才做），有變才寫。 */
const DUE_CFG = '_due', DUE_DAYS = 400;
function dueCfg(){ const r = ST.get('notify', DUE_CFG) || {}; return {on:r.on === true, to:typeof r.to === 'string' ? r.to : '', time:/^\d{2}:\d{2}$/.test(r.time || '') ? r.time : '09:00'}; }
const dueYm = k => { const t = today(), d = new Date(+t.slice(0, 4), +t.slice(5, 7) - 1 + k, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
/** 接下來一年要發的：Map（發的那天 → [{ title, label, date：到期日, n：還有幾天, mn }]），日期早的在前 */
function duePlan(){
  const t = today(), end = addDays(t, DUE_DAYS), ck = rtCheckMap(), plan = new Map();
  for (const i of M.items) {
    const c = ck.get(i.id);
    for (const d of i.dues) {
      if (d.type === 'mday') continue;
      const xs = new Map();   // 提前後的到期日 → 原本的日子
      for (let k = 0; k <= 13; k++) for (const o of duesInMonth(d, dueYm(k))) if (o.date >= t) xs.set(o.date, o.raw);
      for (const [x, raw] of xs) {
        if ((c && c.st && rtInPeriod(c, raw)) || mnFinCovers(i, d, x)) continue;   // 這一期打勾了、不定期的做完了
        for (const s of new Set([addDays(x, -d.lead), d.lead > 7 ? addDays(x, -7) : x, x])) {
          if (s < t || s > end) continue;
          if (!plan.has(s)) plan.set(s, []);
          if (!plan.get(s).some(r => r.mn === i.id && r.date === x && r.label === (d.label || ''))) plan.get(s).push({title:i.title, label:d.label || '', date:x, n:dayDiff(s, x), mn:i.id});
        }
      }
    }
  }
  for (const l of plan.values()) l.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.title < b.title ? -1 : a.title > b.title ? 1 : 0);
  return new Map([...plan].sort((a, b) => a[0] < b[0] ? -1 : 1));
}
/** 雲端後端是舊版（只認得 text）時發的文字 */
function dueLineText(rows, s){
  return `【到期提醒】${md(s)}（${WD7[new Date(s + 'T00:00:00').getDay()]}）\n` + rows.map(x => `・${dueName(x)}　${dueWhen(x, s)}`).join('\n') + '\n做完到看板打勾，後面就不會再提醒。';
}
/** 「各類申報（每年 1 月）」「租約・東橋合約到116.04.21」 */
function dueName(x){ const l = HRAn.dueLab(x.title, x.label); return x.title + (!l ? '' : /^[（(]/.test(l) ? l : '・' + l); }
/** 「2027/4/21 到期，還有 60 天」（跟發的那天不同年才寫年份） */
function dueWhen(x, s){ return `${x.date.slice(0, 4) !== s.slice(0, 4) ? x.date.slice(0, 4) + '/' : ''}${md(x.date)} 到期，${x.n ? `還有 ${x.n} 天` : '就是今天'}`;
}
let dueTm = 0;
function dueSoon(){ clearTimeout(dueTm); dueTm = setTimeout(dueSync, 1500); }
/** 把要發的排進 notify（只寫有變的；關掉＝全部拿掉）。回傳改了幾筆 */
function dueSync(){
  if (!S.loaded || !M.meta || !canRoutine() || !window.HRAn || !HRAn.due) return 0;
  const cfg = dueCfg(), want = new Map();
  if (cfg.on && cfg.to) for (const [s, rows] of duePlan()) {
    let flex = null;
    try { flex = HRAn.due(rows, {date:s}); } catch { flex = null; }
    want.set('due-' + s, {id:'due-' + s, auto:'due', title:`到期提醒 ${md(s)}`, to:cfg.to, cyc:'once', date:s, time:cfg.time, text:dueLineText(rows, s), on:true, ...(flex ? {flex} : {})});
  }
  let n = 0;
  for (const r of ST.list('notify')) if (r && r.auto === 'due' && !want.has(String(r.id))) { ST.remove('notify', r.id); n++; }
  for (const [id, w] of want) {
    const o = ST.get('notify', id);
    if (o && Object.keys(w).every(k => JSON.stringify(o[k]) === JSON.stringify(w[k])) && ('flex' in o) === ('flex' in w)) continue;
    ST.save('notify', Object.assign({}, w, {createdAt:o ? o.createdAt : Date.now(), createdBy:o ? o.createdBy : myName(), updatedAt:Date.now(), updatedBy:myName()}));
    n++;
  }
  return n;
}
/** 定時通知卡片裡的「到期提醒（自動）」：開關、發到哪裡、幾點，和接下來會發的 */
function dueHTML(){
  const cfg = dueCfg(), tg = nfTargets(), plan = M.meta ? [...duePlan()] : [];
  const dmK = new Set(((NF.st && NF.st.groups) || []).filter(g => g.type === 'user').map(g => g.k));
  const to = tg.some(([k]) => k === cfg.to) ? cfg.to : ((tg.find(([k]) => k !== 'sched' && !dmK.has(k)) || tg[0] || [''])[0]);
  const wd = s => WD7[new Date(s + 'T00:00:00').getDay()];
  const li = plan.slice(0, 6).map(([s, rows]) => `<li><b>${esc(md(s))}（${wd(s)}）</b>${rows.map(x => `<span>${esc(dueName(x))}　<span class="muted">${esc(dueWhen(x, s))}</span></span>`).join('')}</li>`).join('');
  return `<div class="nf-due" role="group" aria-labelledby="due-h"><h3 id="due-h">到期提醒（自動）</h3>
    <p class="muted">從工作手冊讀到的到期日（租約、續約、就業安定費、三節禮盒、保險…），在開始提醒那天、到期前 7 天、到期當天各發一次 LINE 表格，同一天的合成一則。做完在看板打勾，後面的就不發。每月固定的工作不在這裡（用上面的定時通知）。</p>
    <div class="nf-due-set"><label class="nf-on"><input type="checkbox" id="due-on"${cfg.on ? ' checked' : ''}${tg.length && !NF.busy ? '' : ' disabled'}> 啟用</label>
      <div class="f"><label for="due-to">發到</label><select id="due-to"${NF.busy ? ' disabled' : ''}>${tg.length ? tg.map(([k, n]) => `<option value="${esc(k)}"${to === k ? ' selected' : ''}>${esc(n)}</option>`).join('') : '<option value="">還沒有群組</option>'}</select></div>
      <div class="f"><label for="due-time">幾點</label><input id="due-time" type="time" value="${esc(cfg.time)}"${NF.busy ? ' disabled' : ''}></div></div>
    ${cfg.on && cfg.to && NF.st && !tg.some(([k]) => k === cfg.to) ? '<p class="cal-err" role="alert">原本要發到的群組已經解除了，請在「發到」重新選一個。</p>' : ''}
    ${!M.meta ? '<p class="muted">工作手冊讀取中…</p>' : plan.length ? `<p class="muted">${cfg.on ? '接下來會發：' : '啟用的話，接下來會發：'}</p><ul class="nf-due-list">${li}</ul>${plan.length > 6 ? `<p class="muted">之後一年內還有 ${plan.length - 6} 天會發。</p>` : ''}` : '<p class="muted">一年內沒有要發的到期提醒。</p>'}
  </div>`;
}
/** 改了開關、群組、時間：存設定、重新排、請雲端後端整理排程 */
function dueSet(){
  if (!canRoutine()) return;
  const cfg = dueCfg(), on = $('#due-on') ? $('#due-on').checked : cfg.on, to = $('#due-to') ? $('#due-to').value : cfg.to;
  const tm = $('#due-time') && /^\d{2}:\d{2}$/.test($('#due-time').value) ? $('#due-time').value : cfg.time;
  if (on && !to) { NF.msg = '請先按「＋ 加群組／私訊」綁定要收提醒的群組。'; NF.err = true; renderRoutine(); return; }
  const old = ST.get('notify', DUE_CFG);
  ST.save('notify', Object.assign({createdAt:Date.now(), createdBy:myName()}, old || {}, {id:DUE_CFG, on, to, time:tm, updatedAt:Date.now(), updatedBy:myName()}));
  dueSync();
  const plan = [...duePlan()], first = plan[0];
  ST.syncNow().then(() => nfCall('notifyStatus', {}, on ? `到期提醒已啟用：${first ? `下一次是 ${md(first[0])} ${tm}` : '一年內還沒有要發的'}，發到${nfTargetName(to)}。` : (old && old.on ? '到期提醒已關掉，排好的都取消了。' : '')));
}
function nfField(t){
  const d = NF.edit; if (!d || !/^nff-/.test(t.id)) return;
  const k = t.id.slice(4);
  if (k === 'src') { if (t.value) { nfFromManual(t.value); renderRoutine(); } return; }
  if (k === 'cyc') { if (d.cyc !== t.value) { d.cyc = t.value; renderRoutine(); } return; }
  if (k === 'wd') d.wd = parseInt(t.value, 10);
  else if (k === 'dd') { const v = parseInt(t.value, 10); d.dd = v >= 1 && v <= 31 ? v : 0; }
  else if (k === 'on') d.on = t.checked;
  else d[k] = t.value;
}
function renderRoutine(){
  const root = $('#routine-view');
  const active = document.activeElement;
  const aid = active && root.contains(active) ? active.id : null;
  let sel = null;
  try { if (aid && typeof active.selectionStart === 'number') sel = [active.selectionStart, active.selectionEnd]; } catch {}
  const vals = {};
  root.querySelectorAll('.inp').forEach(i => { if (i.id) vals[i.id] = i.value; });
  RT_HOST = rtToolHost();
  if (S.rtFocus === 'nf') S.rtTab = 'nf'; else if (S.rtFocus.startsWith('rt:') || S.pipeJump) S.rtTab = 'list';   // 從別的地方點過來：打開那一項所在的頁籤
  const nf = nfHTML(), tab = nf && S.rtTab === 'nf' ? 'nf' : 'list';
  root.innerHTML = `<div class="rt-intro">${hint('rt', '做完打勾；打勾後，總覽和工作手冊的提醒就不再出現。', `勾選紀錄依期間自動重新開始：每日於午夜、每週於週一、每月於 1 日、每年於 1 月 1 日（每年的項目只在要處理的月份出現）。每個人都可以打勾，會記下時間和打勾的人。${M.local ? '項目來自「工作手冊」（要改週期、最後完成日請到工作手冊），按「步驟」看說明與程序；也可以在這裡另外新增。' : '項目來自「HR工作清冊」試算表，按「步驟」看說明與程序；也可以在 App 裡另外新增。'}`)}</div>
    ${rtSegHTML(nf, tab)}
    ${(cols => `<div class="rt-grid${cols.includes('class="rt-col wide"') ? ' stack' : ''}" id="rt-p-list" role="tabpanel" aria-labelledby="rt-tab-list" data-rt-panel="list"${tab === 'list' ? '' : ' hidden'}>${cols}</div>`)(FREQS.map(rtColHTML).join(''))}${nf.replace('<section class="ov-card nf-card"', `<section class="ov-card nf-card" id="rt-p-nf" role="tabpanel" data-rt-panel="nf"${tab === 'nf' ? '' : ' hidden'}`)}`;   // 出缺勤異常、加班補休時數 2026-12-06 搬到「Apollo 相關工作」頁
  for (const [id, v] of Object.entries(vals)) { const el = document.getElementById(id); if (el && root.contains(el)) el.value = v; }
  if (aid) {
    const el = document.getElementById(aid);
    if (el && root.contains(el)) { el.focus(); if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch {} }
  }
  if (S.rtFocus && S.view === 'routine') {   // 從總覽、行事曆、工作手冊點過來：跳到那一項
    const f = S.rtFocus; S.rtFocus = '';
    const el = f === 'nf' ? root.querySelector('.nf-card') : f.startsWith('rt:') ? root.querySelector(`[data-rt-id="${CSS.escape(f.slice(3))}"]`) : null;
    if (el) { el.scrollIntoView({block:'center'}); el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2400); }
  }
  pipeMark();
  if (S.pipeJump && S.view === 'routine') {   // 水管圖：這一項打勾了 → 閃「完成」
    const j = S.pipeJump; S.pipeJump = null;
    const el = [...root.querySelectorAll('ol[data-pipe-rt]')].filter(o => o.dataset.ck === j.ck).map(o => o.querySelector(`[data-pipe-k="${CSS.escape(j.k)}"]`)).find(Boolean);
    if (el) { el.scrollIntoView({block:'center'}); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); setTimeout(() => el.classList.remove('flash'), 2400); }
  }
}
/* ---------- Apollo 相關工作頁：先檢查小幫手、一次讀完、其他 Apollo 功能的入口（2026-12-06 v98，使用者選的第 6、5、7 項） ----------
 * 檢查（apwPing）：打開這一頁（之後超過 1 分鐘再畫、回到這個分頁、每次讀完）就問小幫手 ping → { version, login:'ok'|'logged_out'|'unknown', loginAt, busy }。
 *   login 是小幫手最後一次知道的（讀 Apollo 成功、或使用者停在 Apollo 頁面＝有登入；Apollo 要它登入＝沒登入），不是現在去 Apollo 問的。小幫手不用改版。
 *   版本不夠，哪個功能不能用就寫出來（APW_NEED）。
 * 一次讀完（apwAll）：先讀補休時數（otFromApollo），再「從 Apollo 更新」（apRefresh：還沒簽完的表單＋本月還沒補單的異常，異常明細也放到出缺勤異常）。
 *   先讀補休、後讀簽核：例行工作「出缺勤管理」記到第 3、1 步，下一步就是第 2 步「發給執行長」，做完接第 4 步「發給主管」（水管圖接最後做完的那一步）。
 *   中間 pipeAuto 不提示、不捲（APW.pq 收著），讀完一起提示、帶過去。第一個讀完發現 Apollo 沒登入就停，不會再開第二個登入頁。
 * 入口（apwMoreHTML）：班表「送到 Apollo」（這個月、下個月：部門送出／鎖定幾個、最近一次送到 Apollo，HRSched.apStatus）、員工名單、假單／打卡對照、
 *   新人入職（APOLLO 上傳／下載的人數）；功能還是在原本的頁面，點了過去（goSpot、data-go）。 */
const APW = {ping:null, pp:null, all:null, pq:null};
const APW_NEED = [['1.6.0', '出缺勤異常、Apollo 出勤・簽核'], ['1.7.0', '還沒簽完的表單'], ['1.10.1', '加班補休時數'], ['1.11.0', '移工加班時數'], ['1.12.0', '出缺勤異常自動核對請假'], ['1.13.0', '本月壽星']];
const APOLLO_URL = 'https://apolloxe.mayohr.com/';
function apwPing(){
  if (APW.pp) return APW.pp;
  APW.pp = (async () => {
    try {
      const p = await apPing();
      APW.ping = p.version ? {at:Date.now(), ok:true, version:String(p.version), login:['ok', 'logged_out'].includes(p.login) ? p.login : 'unknown', loginAt:Number(p.loginAt) || 0, busy:!!p.busy}
        : {at:Date.now(), ok:false, msg:String(p.message || '')};   // 小幫手剛更新、看板沒重新整理
    } catch { APW.ping = {at:Date.now(), ok:false, msg:''}; }
    APW.pp = null;
    apwPaint();
  })();
  return APW.pp;
}
/** 只重畫最上面那張（不整頁重畫：剛從別頁帶過來時卡片的閃框、捲動位置才不會被洗掉） */
function apwPaint(){
  if (S.view !== 'apollo') return;
  const el = $('#apollo-view .apw-chk');
  if (!el) { renderApollo(); return; }
  const f = document.activeElement, fk = f && el.contains(f) && f.dataset ? f.dataset.apw : '';
  el.outerHTML = apwChkHTML();
  const b = fk && $(`#apollo-view .apw-chk [data-apw="${fk}"]`);
  if (b && !b.disabled) b.focus();
}
const apwStale = () => { if (APW.ping) APW.ping.at = 0; };
const apwBusy = () => !!(APW.all && APW.all.busy) || OA.busy || OT.busy || AN.busy || MW.busy || BD.busy;
async function apwAll(){
  if (apwBusy()) return;
  APW.all = {busy:true, step:'找小幫手…'}; apwPaint();
  await apwPing();
  const p = APW.ping;
  if (!p || !p.ok || p.busy) { APW.all = {busy:false, msg:!p || !p.ok ? '找不到小幫手，沒有讀（看上面的說明）。' : '小幫手正在做別的事，等它做完再按一次。'}; apwPaint(); return; }
  APW.pq = {items:{}, nx:null};
  let stop = '';
  try {
    APW.all.step = '1/2 讀加班補休時數…'; apwPaint();
    await otFromApollo();
    await apwPing();
    if (APW.ping && APW.ping.login === 'logged_out') stop = 'Apollo 沒有登入：登入後再按一次';
    else { APW.all.step = '2/2 讀還沒簽完的表單、本月還沒補單的異常…'; apwPaint(); await apRefresh(); }
  } catch (e) { stop = `讀到一半出錯了（${(e && e.message) || e}），再按一次`; }   // 不讓按鈕卡在「讀的時候」
  const pq = APW.pq, rec = otCur(), s = OA.sum, bad = !!(OT.err || stop || OA.err);
  APW.pq = null;
  const parts = [OT.err ? '補休時數沒讀到' : rec ? `補休時數 ${rec.rows.length} 人` : '',
    stop || (OA.err ? '簽核、異常沒讀到' : s ? `還沒簽完的表單 ${s.fm ? s.fm.total + ' 張' : '沒讀到'}、本月還沒補單的異常 ${s.an.n} 筆` : '')].filter(Boolean);
  const msg = (bad ? '讀完了，有沒讀到的（看下面的說明）：' : '讀完了：') + parts.join('、');
  APW.all = {busy:false, msg, bad, at:Date.now()};
  renderApollo();
  pipeAfter([msg].concat(Object.values(pq.items).map(e => `「${e.title}」第 ${[...new Set(e.nos)].sort((a, b) => a - b).join('、')} 步做完了${e.tail}`)), pq.nx);
}
/** 最上面：小幫手、Apollo 登入的狀態＋「一次從 Apollo 讀完」 */
function apwChkHTML(){
  const p = APW.ping, A = APW.all, lk = t => `<a class="link" href="${APOLLO_URL}" target="_blank" rel="noopener">${t}</a>`;
  let ext, lg = '';
  if (!p) ext = `<span class="muted" role="status">${APW.pp ? '正在找這個瀏覽器裡的 104 小幫手…' : '還沒檢查'}</span>`;
  else if (!p.ok) ext = `${chip('找不到小幫手', 'warn')}<span>${p.msg ? esc(p.msg) + '：重新整理這一頁（F5）。' : '這個瀏覽器沒有 104 小幫手（或小幫手沒有開），這一頁「從 Apollo …」的按鈕都不能用。請用裝了小幫手的 Chrome 打開看板；剛裝好或剛更新的話，先重新整理這一頁。'}</span>`;
  else {
    const low = APW_NEED.filter(([v]) => anVer(p.version) < anVer(v));
    ext = low.length ? `${chip('小幫手 ' + p.version, 'warn')}<span>${esc(low.map(([v, t]) => `${t}要 ${v} 以上`).join('；'))}：到 chrome://extensions 換成新版、按「重新載入」，再重新整理這一頁。</span>`
      : `${chip('小幫手 ' + p.version, 'ok')}<span class="muted">這一頁的功能都能用</span>`;
    lg = p.login === 'ok' ? `${chip('Apollo 有登入', 'ok')}<span class="muted">${esc(fmtTime(p.loginAt))} 確認的${Date.now() - p.loginAt > 8 * 3600000 ? '，有一段時間了；讀的時候要重新登入的話，小幫手會打開 Apollo' : ''}</span>`
      : p.login === 'logged_out' ? `${chip('Apollo 沒有登入', 'warn')}<span>先在這個 Chrome ${lk('打開 Apollo')} 登入，登入後回到這一頁（會自己重新檢查）。</span>`
      : `${chip('Apollo 登入還不確定', '')}<span class="muted">讀的時候沒登入，小幫手會打開 Apollo 讓你登入；也可以先${lk('打開 Apollo')}登入。</span>`;
    if (p.busy) lg += `</div><div class="apw-row">${chip('小幫手正在忙', 'warn')}<span>正在做別的事（例如送班表），做完再讀。</span>`;
  }
  return `<section class="ov-card apw-chk" aria-labelledby="apw-chk-h"><header class="ov-h"><h2 id="apw-chk-h">小幫手和 Apollo</h2><span class="sp"></span><button class="btn sm ghost" type="button" data-apw="ping"${APW.pp ? ' disabled' : ''}>重新檢查</button></header>
    <div class="apw-row">${ext}</div>${lg ? `<div class="apw-row">${lg}</div>` : ''}
    <div class="apw-all"><button class="btn primary" type="button" data-apw="all"${apwBusy() || (p && !p.ok) ? ' disabled' : ''}>一次從 Apollo 讀完</button>
      <span class="${A && A.bad ? '' : 'muted'}" role="status">${A && A.busy ? esc(A.step) : A && A.msg ? esc(A.msg) + (A.at ? `（${esc(fmtTime(A.at))}）` : '') : '補休時數、還沒簽完的表單、本月還沒補單的異常一次讀完（大約 1～3 分鐘）；每週二「出缺勤管理」用。'}</span></div></section>`;
}
/** 最下面：其他會用到 Apollo 的地方（功能在原本的頁面，這裡看狀態、點了過去） */
function apwMoreHTML(){
  const nextM = (() => { const [y, m] = curMonth().split('-').map(Number), d = new Date(y, m, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; })();
  const sc = window.HRSched && HRSched.apStatus ? [curMonth(), nextM].map(m => HRSched.apStatus(m)).filter(Boolean) : [];
  const ml = m => `${+m.slice(5)} 月`, go = (k, btn, t, m) => `<button class="btn sm" type="button" data-spot="${k}"${btn ? ` data-spot-btn="${esc(btn)}"` : ''}${m ? ` data-sched-m="${m}"` : ''}>${t}</button>`;
  const sch = sc.map(x => { const last = x.ap[x.ap.length - 1];
    return `<div>${ml(x.m)}：${x.total ? `部門送出 ${x.sent}/${x.total}、鎖定 ${x.locked}/${x.total}` : '還沒有要排班的部門'}・${last ? `${chip('已送到 Apollo', 'ok')} ${esc(fmtTime(last.at))}（${last.dept ? esc(last.dept) : '全部門'}${last.n ? `，${last.n} 筆` : ''}）` : chip('還沒送到 Apollo', '')}</div>`; }).join('');
  const st = sc[0] && sc[0].staff, cnt = k => [...S.hires.values()].filter(h => h.stage === k).length, up = cnt('apollo_up'), down = cnt('apollo_down');
  const row = (t, where, stat, acts) => `<li><div class="apw-lt"><b>${t}</b><span class="muted">${where}</span></div><div class="apw-ls">${stat}</div><div class="apw-la">${acts}</div></li>`;
  return `<section class="ov-card apw-more" aria-labelledby="apw-more-h"><header class="ov-h"><h2 id="apw-more-h">其他會用到 Apollo 的地方</h2></header>
    <p class="muted">這些功能還是在原本的頁面；這裡看狀態，點了過去。</p>
    <ul class="apw-list">
      ${row('送班表到 Apollo', '班表頁・每月 25 號', sch || '<span class="muted">讀取中…</span>', sc.map(x => go('sched', '[data-sc="ap-open"]', `到 ${ml(x.m)}班表 →`, x.m)).join(''))}
      ${row('從 Apollo 讀員工名單', '班表 → 員工名單・25 號前', st ? `上次 ${esc(fmtTime(st.at))}${st.by ? `・${esc(st.by)}` : ''}${st.n ? `（${st.n} 人）` : ''}` : '還沒從 Apollo 讀過', go('staff', '[data-sc="ap-staff"]', '到員工名單 →'))}
      ${row('Apollo 假單、打卡對照', '班表頁・月底', '讀核准的假單帶進班表、對照打卡和班表', go('apx', '', '到假單、打卡對照 →'))}
      ${row('新人入職送 Apollo', '新進人員 → APOLLO 上傳（試用中）', S.loaded ? (up || down ? `${up ? `等上傳 APOLLO ${up} 位` : ''}${up && down ? '、' : ''}${down ? `等從 APOLLO 下載 ${down} 位` : ''}` : '目前沒有等上傳的新人') : '讀取中…', '<button class="btn sm" type="button" data-go="pipeline" data-tab="apollo_up">到新進人員 →</button>')}
    </ul></section>`;
}
/* ================= Apollo 相關工作（2026-12-06 使用者：Apollo 出勤簽核、加班時數開一個新的工作頁面，不要跟總覽、例行工作混在一起；出缺勤異常一起搬） =================
 * 三個要讀 Apollo 的工具：Apollo 出勤・簽核（原本在總覽）、加班補休時數、出缺勤異常（原本在例行工作那一項的「步驟」裡）。要「例行工作設定」權限。
 * 例行工作的步驟（水管圖）還是在例行工作頁：程序裡的「Apollo 相關工作 → …」、水管圖的框會帶到這一頁，工具做完照舊自動記（pipeAuto）。
 * 正在做例行工作的某一項（S.pipeOn）時，這一頁在現在這一步的工具上面放一條「正在做：…第幾步」（apwStep），
 *   可以直接按「這一步做完了」（data-pipe，跟水管圖同一個 pipeClick），不用回例行工作。 */
/* 頁籤（2026-12-07 v103，使用者：「頁籤在左邊、有點選才開啟那個項目，不然有點亂」）：
 *   [key, 頁籤名字, 那一項的卡片, 頁籤下面的小字（什麼時候用）]。每一項都畫好（讀到一半、背景讀完的結果照舊更新），沒選的用 hidden 藏起來；
 *   選哪一項記在這個瀏覽器（localStorage cd_apw_tab），下次打開還是那一項。從程序、例行工作、水管圖帶過來會自己換到那一項（apwFocus、apwReveal）。 */
const APW_TOOLS = [['chk', '小幫手和 Apollo', 'section[aria-labelledby="apw-chk-h"]', '檢查、一次讀完'], ['ap', 'Apollo 出勤・簽核', 'section[aria-labelledby="ap-h"]', '每週二、每月 1 號'],
  ['ot', '加班補休時數', '.ot-card', '每週二'], ['an', '出缺勤異常', 'section[aria-labelledby="an-h"]', '每月 29 號'], ['mw', '移工加班時數', 'section[aria-labelledby="mw-h"]', '每月做薪資前'],
  ['bd', '本月壽星', 'section[aria-labelledby="bd-h"]', '每月 10 號前'],
  ['more', '其他 Apollo 功能', 'section[aria-labelledby="apw-more-h"]', '班表、新人入職']];
const APW_TAB_KEY = 'cd_apw_tab';
const apwTabOk = k => APW_TOOLS.some(t => t[0] === k);
/** 換頁籤：只換顯示哪一項（不整頁重畫：打到一半的字、讀到一半的進度都還在） */
function apwSetTab(k, focus){
  if (!apwTabOk(k)) return false;
  APW.tab = k;
  try { localStorage.setItem(APW_TAB_KEY, k); } catch {}
  const root = $('#apollo-view');
  root.querySelectorAll('[data-apw-tab]').forEach(b => { const on = b.dataset.apwTab === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; b.classList.toggle('on', on); });
  root.querySelectorAll('[data-apw-panel]').forEach(p => { p.hidden = p.dataset.apwPanel !== k; });
  if (focus) { const b = root.querySelector(`[data-apw-tab="${k}"]`); if (b) b.focus(); }
  return true;
}
/** 要帶過去的地方在還沒打開的頁籤：先換到那一項（回傳有沒有換） */
function apwReveal(el){
  const p = el && el.closest ? el.closest('[data-apw-panel]') : null;
  if (p && p.hidden && apwSetTab(p.dataset.apwPanel)) return true;
  const q = el && el.closest ? el.closest('[data-rt-panel]') : null;   // 例行工作的「LINE 通知」頁籤
  if (q && q.hidden && rtSetTab(q.dataset.rtPanel)) return true;
  return !!(window.HRSched && typeof HRSched.reveal === 'function' && HRSched.reveal(el));   // 班表頁的頁籤（v113，sched-board.js）
}
/* ---------- 例行工作頁的頁籤（v113，2026-12-14 使用者：「頁面可以更簡單好上手、更直覺」）：打勾清單｜LINE 通知 ----------
 * 原本 LINE 定時通知、到期提醒接在四欄打勾清單下面，頁面很長；分成兩個頁籤。換頁籤不整頁重畫（打到一半的字還在）。沒有權限的人只有打勾清單、不顯示頁籤。 */
function rtSegHTML(nf, tab){
  if (!nf) return '';
  const on = nfList().filter(x => x.on).length;
  return `<div class="pv-seg rt-seg" role="tablist" aria-label="例行工作">${[['list', '打勾清單', ''], ['nf', 'LINE 通知', on ? String(on) : '']].map(([k, t, n]) => `<button class="pv-tab" type="button" role="tab" id="rt-tab-${k}" data-rt-tab="${k}" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}" aria-controls="rt-p-${k}">${t}${n ? `<span>${n}</span>` : ''}</button>`).join('')}</div>`;
}
function rtSetTab(k, focus){
  if (k !== 'list' && k !== 'nf') return false;
  S.rtTab = k;
  const root = $('#routine-view');
  root.querySelectorAll('[data-rt-tab]').forEach(b => { const on = b.dataset.rtTab === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  root.querySelectorAll('[data-rt-panel]').forEach(p => { p.hidden = p.dataset.rtPanel !== k; });
  if (focus) { const b = $('#rt-tab-' + k); if (b) b.focus(); }
  return true;
}
/** 正在做的那一項：{k:放在哪個工具上面（''＝頁面最上面）, html}；那一項沒有步驟在這一頁就不放 */
function apwStep(){
  const f = S.pipeOn && S.loaded ? pipeFind(S.pipeOn.freq, S.pipeOn.ck) : null;
  if (!f || !f.pv || f.pv.item) return null;
  const {r, i, pv} = f;
  if (!pv.keys.some(k => pipeView(i, k) === 'apollo')) return null;
  const cur = pv.cur, here = cur !== 'end' && pipeView(i, cur) === 'apollo', no = pv.keys.indexOf(cur) + 1;
  const sp = here ? pipeStepSpots(i, cur) : [], s = sp.find(x => x.btn) || sp[0];
  const k = s && APW_TOOLS.some(t => t[0] === s.k) ? s.k : '';
  let text = '';
  if (cur !== 'end') { const [n, j] = cur.split('-').map(Number); text = ((mnStepList(i.parts[n].steps).steps[j - 1]) || []).map(l => l.trim()).filter(Boolean).join(' '); }
  const last = here && pv.keys.filter(x => !pv.st[x]).length === 1;   // 剩這一步：做完連這一項一起打勾
  const act = cur === 'end' ? '<button class="btn sm primary" type="button" data-pipe="check">每一步都做完了，這一項打勾 ✓</button>'
    : here ? `<button class="btn sm primary" type="button" data-pipe="done" data-k="${esc(cur)}"${last ? ' data-last="1"' : ''}>${last ? '做完了，這一項打勾 ✓' : '這一步做完了，下一步 ↓'}</button>`
    : `<button class="btn sm primary" type="button" data-apw="next">到第 ${no} 步 →</button>`;
  return {k, html:`<div class="apw-step" data-pipe-rt data-freq="${esc(pv.freq)}" data-ck="${esc(pv.ck)}" role="group" aria-label="正在做的例行工作">
    <p class="apw-st-h">正在做：例行工作「${esc(r.title)}」${cur === 'end' ? '・每一步都做完了' : `・第 ${no} 步（共 ${pv.keys.length} 步）${here ? '' : '・這一步不在這一頁'}`}</p>
    ${text ? `<p class="apw-st-t">${esc(text)}</p>` : ''}
    <div class="cal-fa">${act}<button class="btn sm ghost" type="button" data-apw="routine" data-id="${esc(r.id)}">回例行工作看全部步驟</button></div></div>`};
}
/** 打開某一項（ap／ot／an／mw…）的頁籤、捲過去、閃一下 */
function apwFocus(k){
  const t = APW_TOOLS.find(x => x[0] === k), el = t && $('#apollo-view').querySelector(t[2]);
  if (!el) return;
  apwSetTab(k);
  el.scrollIntoView({block:'start'});
  el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 2400);
}
function renderApollo(){
  const root = $('#apollo-view');
  const active = document.activeElement, aid = active && root.contains(active) ? active.id : null;
  let sel = null;
  try { if (aid && typeof active.selectionStart === 'number') sel = [active.selectionStart, active.selectionEnd]; } catch {}
  const vals = {};
  root.querySelectorAll('.inp').forEach(x => { if (x.id) vals[x.id] = x.value; });
  if (!canRoutine()) { root.innerHTML = `<p class="rt-empty">${S.loaded ? '要有「例行工作設定」權限才能用 Apollo 相關工作，請向管理員申請。' : '讀取中…'}</p>`; return; }
  RT_HOST = rtToolHost();
  const st = apwStep(), bar = k => st && st.k === k ? st.html : '';
  if (!apwTabOk(APW.tab)) { let t = ''; try { t = localStorage.getItem(APW_TAB_KEY) || ''; } catch {} APW.tab = apwTabOk(t) ? t : 'chk'; }
  if (APW.enter && S.loaded) { APW.enter = false; if (st && apwTabOk(st.k)) APW.tab = st.k; }   // 正在做例行工作、這一步在這一頁：一進來就打開那一項（不記成下次打開的）
  const tab = APW.tab, body = {chk:apwChkHTML(), ap:apHTML(), ot:otHTML(), an:anHTML(), mw:mwHTML(), bd:bdHTML(), more:apwMoreHTML()};
  root.innerHTML = `<div class="rt-intro">${hint('apw', '要讀 Apollo 的工作都在這裡：先選要做的工作，點了才打開那一項。要用裝了 104 小幫手的 Chrome，同一個 Chrome 先登入 Apollo。',
      '「小幫手和 Apollo」檢查小幫手和 Apollo 登入，「一次從 Apollo 讀完」一次讀補休時數、還沒簽完的表單和本月異常。Apollo 出勤・簽核（每週二、每月 1 號提醒執行長簽核）、加班補休時數（每週二發給主管）、出缺勤異常（每月 29 號發給主管）、移工加班時數（每月做薪資前看有沒有超過 46 小時、餐費）、本月壽星（每月 10 號前生日員福）。這裡只讀 Apollo，不會改 Apollo 的資料；發 LINE 都要自己按。例行工作的步驟還是在「例行工作」頁按「步驟」看；正在做的那一步，那一項的頁籤會標「正在做」，打開後可以直接按「這一步做完了」。從工作手冊的程序、例行工作點過來，會自己打開那一項。「其他 Apollo 功能」是班表、新人入職這些也會用到 Apollo 的功能，點了到原本的頁面。選哪一項會記在這個瀏覽器，下次打開還是那一項。')}</div>
    ${bar('')}
    <div class="apw-wrap">
      <div class="apw-tabs" role="tablist" aria-orientation="vertical" aria-label="Apollo 相關工作">${APW_TOOLS.map(([k, t, , sub]) => `<button type="button" role="tab" class="apw-tab${k === tab ? ' on' : ''}" id="apw-t-${k}" aria-controls="apw-p-${k}" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}" data-apw-tab="${k}"><span class="apw-tt">${t}</span><span class="apw-ts">${sub}</span>${st && st.k === k ? '<span class="apw-now">正在做</span>' : ''}</button>`).join('')}</div>
      <div class="apw">${APW_TOOLS.map(([k]) => `<div class="apw-p" role="tabpanel" id="apw-p-${k}" aria-labelledby="apw-t-${k}" data-apw-panel="${k}"${k === tab ? '' : ' hidden'}>${bar(k)}${body[k]}</div>`).join('')}</div>
    </div>`;
  for (const [id, v] of Object.entries(vals)) { const el = document.getElementById(id); if (el && root.contains(el)) el.value = v; }
  if (aid) {
    const el = document.getElementById(aid);
    if (el && root.contains(el)) { el.focus({preventScroll:true}); if (sel) try { el.setSelectionRange(sel[0], sel[1]); } catch {} }
  }
  if (S.view === 'apollo' && APW_TOOLS.some(t => t[0] === S.rtFocus)) { const f = S.rtFocus; S.rtFocus = ''; apwFocus(f); }   // 從程序、例行工作點過來
  pipeMark();
  if (S.view === 'apollo' && !APW.pp && (!APW.ping || Date.now() - APW.ping.at > 60000)) setTimeout(apwPing, 0);   // 打開這一頁就檢查小幫手（之後超過 1 分鐘再檢查）
}
/* ================= 工作手冊（工作清冊的全部工作，可以搜尋） ================= */
let MN_CK = null;   // renderManual 畫的時候算一次：例行工作這一期的打勾狀態
function mnCardHTML(i){
  const t = today(), c = MN_CK && MN_CK.get(i.id), nfs = nfList().filter(x => x.mn === i.id);
  const dlt = i.kind === 'daily' ? '' : mnDeadlineText(i), hasDay = !!mnDay(i);
  const f = mnFin(i), one = mnOneOff(i);
  const dues = i.dues.filter(d => !(d.type === 'mday' && hasDay) && !(d.type === 'date' && d.date === i.due)).map(d => { const raw = dueNext(d, t), x = workBefore(raw), n = dayDiff(t, x), lb = d.label || '到期', ok = (c && c.st && rtInPeriod(c, raw)) || mnFinCovers(i, d, x), w = !ok && isFinite(n) && n <= d.lead && n >= -dueGrace(d); return {w, n:isFinite(n) && n >= 0 ? n : 9999, h:chip(d.type === 'date' && /\d/.test(lb) ? lb : `${lb}・${md(x)}`, w ? 'warn' : '')}; });
  const many = dues.length > 3, shown = many ? dues.map((d, k) => Object.assign({k}, d)).sort((a, b) => (b.w - a.w) || (a.n - b.n) || (a.k - b.k)).slice(0, 2).sort((a, b) => a.k - b.k) : dues;
  const chips = [chip(mnCycText(i)), dlt && chip(`最後完成日 ${dlt}`), i.owner && chip(i.owner), c && c.st && chip(`這一期已完成・${md(ymd(new Date(c.st.at)))}${c.st.by ? ' ' + c.st.by : ''}`, 'ok'),
    f && chip(`已完成・${md(ymd(new Date(f.at)))}${f.by ? ' ' + f.by : ''}`, 'ok'), one && !f && i.fin && chip(`上次完成・${md(ymd(new Date(i.fin.at)))}${i.fin.by ? ' ' + i.fin.by : ''}`)]
    .concat(shown.map(d => d.h), many ? [chip(`＋${dues.length - 2} 個日期`)] : [])
    .concat(nfs.map(x => chip(`LINE 提醒 ${nfWhen(x)}${x.on ? '' : '（暫停）'}`)))
    .filter(Boolean).join('');
  const allDues = many ? `<div class="mn-dues"><span class="muted">全部日期</span>${dues.map(d => d.h).join('')}</div>` : '';
  const editing = S.mnEdit && S.mnEdit.id === i.id;
  const canNf = canRoutine() && !nfs.length && ((i.kind === 'weekly' && i.weekday >= 0) || (i.kind === 'monthly' && mnDay(i)));
  const acts = [canManual() ? `<button class="btn sm" type="button" data-mn-act="edit" data-id="${esc(i.id)}">修改</button>` : '',
    c ? `<button class="btn sm ghost" type="button" data-mn-rt="${esc(i.id)}">${c.st ? '看例行工作' : '到例行工作打勾'}</button>` : '',
    canNf ? `<button class="btn sm ghost" type="button" data-mn-nf="${esc(i.id)}">設 LINE 提醒</button>` : ''].filter(Boolean).join('');
  const body = editing ? mnFormHTML() : allDues + mnDetailHTML(i) + (acts ? `<div class="mn-acts">${acts}</div>` : '');
  const box = one && canFin() && !editing ? `<input type="checkbox" class="mn-fin" data-mn-fin="${esc(i.id)}" aria-label="標示完成：${esc(i.title)}"${f ? ' checked' : ''}>` : '';
  return `<details class="mn-item${editing ? ' editing' : ''}${f ? ' fin' : ''}" id="mn-${esc(i.id)}" data-mn="${esc(i.id)}"${editing || S.mnOpen.has(i.id) ? ' open' : ''}><summary>${box}<span class="mn-t">${esc(i.title)}</span><span class="chips">${chips}</span></summary><div class="mn-body">${body}</div></details>`;
}
/* ---------- 工作手冊在看板編輯（搬到看板後；要有「例行工作設定」權限） ---------- */
const canManual = () => !!M.local && canRoutine();
const MN_PART_F = [['desc', '工作說明', 2000, 3], ['steps', '程序', 2000, 4], ['ref', '參考事項／備註（路徑、網址一行一個）', 2000, 3], ['file', '檔案', 600, 2], ['teachFile', '教學檔案', 200, 0], ['teachVideo', '教學影片連結', 400, 0]];
const MN_CYC = [['daily','每日'],['weekly','每週'],['monthly','每月'],['yearly','每年'],['adhoc','不定期'],['project','專案性']];
const mnTx = (v, n) => String(v || '').replace(/\r\n?/g, '\n').trim().slice(0, n);
/** 表單草稿 → 要存的欄位（固定欄位＋自動產生的週期性文字，舊版看板讀週期性文字） */
function mnDraftRaw(d){
  const c = MN_KINDS.includes(d.cyc) ? d.cyc : 'adhoc', mos = d.mos.slice().sort((a, b) => a - b);
  const freqRaw = c === 'project' ? mnTx(d.freqRaw, 40) : c === 'daily' ? '每日' : c === 'weekly' ? (d.wd >= 0 ? `每週${WD7[d.wd]}` : '每週')
    : c === 'monthly' ? (d.dd ? `每月${d.dd}號` : '每月') : c === 'yearly' ? `每年${mos.join('、')}月${d.dd ? d.dd + '號' : ''}` : '不定期';
  const parts = d.parts.map(p => { const o = {}; for (const [k, , n] of MN_PART_F) { const v = mnTx(p[k], n); if (v) o[k] = v; } return o; }).filter(p => Object.keys(p).length);
  const raw = {sec: c === 'project' ? 'project' : 'routine', cyc:c, freqRaw, title:mnTx(d.title, 80), owner:mnTx(d.owner, 40), duration:mnTx(d.duration, 40), taught:mnTx(d.taught, 40), parts:parts.length ? parts : [{}]};
  if (c === 'weekly' && d.wd >= 0) raw.wd = d.wd;
  if ((c === 'monthly' || c === 'yearly') && d.dd) raw.dd = d.dd;
  if (c === 'yearly') raw.mos = mos;
  if ((c === 'adhoc' || c === 'project') && isDate(d.due)) raw.due = d.due;
  return raw;
}
/** 表單下方即時顯示：最後完成日、到期提醒 */
function mnParseText(d){
  if (!window.HRManualParse) return '';
  const raw = mnDraftRaw(d), x = cleanManual(Object.assign({id:'x'}, raw, {title:raw.title || 'x'}, mnDerive(raw)));
  const dl = x.kind === 'daily' ? '當天' : mnDeadlineText(x) || '還沒設定';
  const t = today(), ds = x.dues.filter(u => !(u.type === 'mday' && mnDay(x))).map(u => md(workBefore(dueNext(u, t))));
  return `最後完成日：${dl}${x.kind === 'yearly' || x.kind === 'monthly' || x.kind === 'weekly' ? '（例行工作依這天排序，快到或過了還沒打勾會提醒）' : ''}${ds.length ? `；到期提醒 ${ds.length} 個（${ds.slice(0, 5).join('、')}${ds.length > 5 ? '…' : ''}）` : ''}`;
}
function mnFormHTML(){
  const e = S.mnEdit, d = e.d, edit = !!e.id, c = d.cyc;
  const inp = (k, label, n, extra = '') => `<div class="f${k === 'title' ? ' wide' : ''}"><label for="mnf-${k}">${label}</label><input id="mnf-${k}" maxlength="${n}" value="${esc(d[k] || '')}"${extra}></div>`;
  const dd = label => `<div class="f"><label for="mnf-dd">${label}</label><input id="mnf-dd" type="number" min="1" max="31" inputmode="numeric" value="${d.dd || ''}" placeholder="例：5"></div>`;
  const when = c === 'weekly' ? `<div class="f"><label for="mnf-wd">最後完成日（星期幾）</label><select id="mnf-wd"><option value="-1">不指定</option>${[1, 2, 3, 4, 5, 6, 0].map(w => `<option value="${w}"${d.wd === w ? ' selected' : ''}>星期${WD7[w]}</option>`).join('')}</select></div>`
    : c === 'monthly' ? dd('最後完成日（每月幾號）')
    : c === 'yearly' ? `<fieldset class="mn-mos"><legend>哪幾個月 *</legend><div>${Array.from({length:12}, (_, k) => k + 1).map(m => `<label class="mn-mo"><input type="checkbox" id="mnf-mo-${m}"${d.mos.includes(m) ? ' checked' : ''}>${m} 月</label>`).join('')}</div></fieldset>${dd('最後完成日（那個月幾號；連續月份算最後一個月）')}`
    : c === 'adhoc' || c === 'project' ? `<div class="f"><label for="mnf-due">最後完成日（日期，可不填）</label><input id="mnf-due" type="date" value="${esc(d.due || '')}"></div>` : '';
  const top = `${inp('title', '工作項目 *', 80)}<div class="f"><label for="mnf-cyc">週期</label><select id="mnf-cyc">${MN_CYC.map(([k, l]) => `<option value="${k}"${c === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    ${c === 'project' ? inp('freqRaw', '專案名稱', 40, ' placeholder="例：大人提"') : ''}${when}${inp('owner', '建議執行人', 40)}${inp('duration', '時間', 40, ' placeholder="例：30分鐘"')}${inp('taught', '教學時間', 40)}`;
  const parts = d.parts.map((p, n) => `<fieldset class="mn-pf"><legend>第 ${n + 1} 段說明</legend>${d.parts.length > 1 ? `<button class="btn sm ghost danger mn-pdel" type="button" data-mn-act="part-del" data-n="${n}">刪除這段</button>` : ''}
    ${MN_PART_F.map(([k, label, max, rows]) => `<div class="f"><label for="mnf-p${n}-${k}">${label}</label>${rows ? `<textarea id="mnf-p${n}-${k}" rows="${rows}" maxlength="${max}">${esc(p[k] || '')}</textarea>` : `<input id="mnf-p${n}-${k}" maxlength="${max}" value="${esc(p[k] || '')}">`}</div>`).join('')}</fieldset>`).join('');
  return `<form class="mn-form" id="mn-form" novalidate aria-label="${edit ? '修改工作' : '新增工作'}">
    <div class="mn-fg">${top}</div>
    <p class="mn-parse" id="mnf-parse" aria-live="polite">${esc(mnParseText(d))}</p>
    ${parts}
    <button class="btn sm" type="button" data-mn-act="part-add">＋ 加一段說明</button>
    ${S.mnErr ? `<p class="cal-err" role="alert">${esc(S.mnErr)}</p>` : ''}
    <div class="cal-fa"><button class="btn primary" type="submit">${edit ? '儲存修改' : '新增'}</button><button class="btn" type="button" data-mn-act="cancel">取消</button>${edit ? '<span class="sp"></span><button class="btn danger" type="button" data-mn-act="del">刪除這項工作</button>' : ''}</div>
  </form>`;
}
function mnStartEdit(id){
  if (!canManual()) return;
  S.mnErr = '';
  if (!id) S.mnEdit = {id:'', d:{cyc:'monthly', wd:-1, dd:0, mos:[], due:'', title:'', freqRaw:'', owner:'', duration:'', taught:'', parts:[{}]}};
  else {
    const r = ST.get('manual', id), i = M.byId.get(id);
    if (!r || !i) return;
    const parts = (Array.isArray(r.parts) && r.parts.length ? r.parts : [{}]).map(p => Object.assign({}, obj(p)));
    S.mnEdit = {id, d:{cyc:i.kind, wd:i.weekday, dd:(i.kind === 'monthly' || i.kind === 'yearly') ? i.day : 0, mos:i.months.slice(), due:i.due || '',
      title:r.title || '', freqRaw:i.kind === 'project' ? (r.freqRaw || '') : '', owner:r.owner || '', duration:r.duration || '', taught:r.taught || '', parts}};
  }
  renderManual();
  const el = $('#mnf-title'); if (el) { el.focus(); el.closest('.mn-item, .mn-new').scrollIntoView({block:'nearest'}); }
}
function mnStopEdit(){ const id = S.mnEdit && S.mnEdit.id; S.mnEdit = null; S.mnErr = ''; renderManual(); const b = $(id ? `#mn-${CSS.escape(id)} [data-mn-act="edit"]` : '#manual-view [data-mn-act="add"]'); if (b) b.focus(); }
function mnSave(){
  const e = S.mnEdit;
  if (!e || !canManual()) return;
  const d = e.d, title = d.title.trim();
  const fail = (msg, sel) => { S.mnErr = msg; renderManual(); const el = $(sel); if (el) el.focus(); };
  if (!title) return fail('請填工作項目。', '#mnf-title');
  if (d.cyc === 'yearly' && !d.mos.length) return fail('每年的工作請勾選哪幾個月。', '#mnf-mo-1');
  const ddEl = $('#mnf-dd');
  if (ddEl && ddEl.value.trim() && !d.dd) return fail('最後完成日要填 1–31。', '#mnf-dd');
  const old = e.id ? ST.get('manual', e.id) : null, now = Date.now(), raw = mnDraftRaw(d);
  // 週期和提醒也一起存（舊版看板直接讀這些欄位）；新版看板讀的時候會依欄位重算
  const rec = Object.assign({}, old || {id:'mn-' + rid('').slice(0, 12), createdAt:now, createdBy:myName()}, raw, mnDerive(raw), {updatedAt:now, updatedBy:myName()});
  for (const k of ['wd', 'dd', 'mos', 'due']) if (!(k in raw)) delete rec[k];   // 換了週期，舊的欄位拿掉
  ST.save('manual', rec);
  S.mnEdit = null; S.mnErr = ''; S.mnOpen.add(rec.id); S.mnFocus = rec.id;
  renderManual();
  toast(old ? `已儲存：${rec.title}` : `已新增：${rec.title}`);
}
function mnDelete(){
  const e = S.mnEdit;
  if (!e || !e.id || !canManual()) return;
  const old = ST.get('manual', e.id);
  if (!old) { mnStopEdit(); return; }
  ST.remove('manual', e.id);
  S.mnEdit = null; S.mnErr = '';
  renderManual();
  toast(`已刪除：${old.title}`, () => { ST.save('manual', old); renderManual(); }, 10000);
}
/* ---------- 常用連結（工作手冊頁最上面；資料類別 links 存在雲端，網址不寫進網站檔案） ---------- */
const canLinks = () => canRoutine();
function linkList(){
  return ST.list('links').filter(r => r && r.id != null && typeof r.url === 'string' && /^https:\/\/\S+$/.test(r.url) && typeof r.title === 'string' && r.title.trim())
    .map(r => ({id:String(r.id), title:r.title.slice(0, 60), url:r.url.slice(0, 1000), note:typeof r.note === 'string' ? r.note.slice(0, 120) : '', order:Number(r.order) || 0}))
    .sort((a, b) => a.order - b.order || (a.title < b.title ? -1 : 1));
}
function lkFormHTML(){
  const d = S.lkEdit;
  return `<form class="lk-form" id="lk-form" novalidate aria-label="${d.id ? '修改連結' : '新增連結'}">
    <div class="f"><label for="lkf-title">名稱 *</label><input id="lkf-title" maxlength="60" value="${esc(d.title)}" placeholder="例：AI 履歷篩選"></div>
    <div class="f wide"><label for="lkf-url">網址 *</label><input id="lkf-url" type="url" maxlength="1000" value="${esc(d.url)}" placeholder="https://"></div>
    <div class="f wide"><label for="lkf-note">說明（可不填）</label><input id="lkf-note" maxlength="120" value="${esc(d.note)}" placeholder="做什麼用"></div>
    ${S.lkErr ? `<p class="cal-err" role="alert">${esc(S.lkErr)}</p>` : ''}
    <div class="cal-fa"><button class="btn sm primary" type="submit">${d.id ? '儲存' : '新增'}</button><button class="btn sm" type="button" data-lk="cancel">取消</button>${d.id ? '<span class="sp"></span><button class="btn sm danger" type="button" data-lk="del">刪除</button>' : ''}</div>
  </form>`;
}
function linksHTML(){
  const list = linkList(), can = canLinks(), e = S.lkEdit;
  if (!S.loaded || (!list.length && !can)) return '';
  const row = x => e && e.id === x.id ? `<li class="lk-edit">${lkFormHTML()}</li>`
    : `<li class="lk-row"><a class="lk-a" href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a><span class="lk-note">${esc(x.note)}</span>${can ? `<button class="btn sm ghost" type="button" data-lk="edit" data-id="${esc(x.id)}" aria-label="修改連結：${esc(x.title)}">修改</button>` : ''}</li>`;
  const items = list.map(row).join('') + (e && !e.id ? `<li class="lk-edit">${lkFormHTML()}</li>` : '');
  if (!items) return `<section class="ov-card lk-card ov-slim" aria-labelledby="lk-h"><header class="ov-h"><h2 id="lk-h">常用連結</h2><span class="muted">還沒有連結（例如 AI 工具的網址）</span>${can ? '<button class="btn sm" type="button" data-lk="add">＋ 新增連結</button>' : ''}</header></section>`;
  return `<section class="ov-card lk-card" aria-labelledby="lk-h"><header class="ov-h"><h2 id="lk-h">常用連結</h2>${can ? `<button class="btn sm" type="button" data-lk="add"${e && !e.id ? ' disabled' : ''}>＋ 新增連結</button>` : ''}</header>
    <ul class="lk-list">${items}</ul></section>`;
}
function lkStart(id){
  if (!canLinks()) return;
  S.lkErr = '';
  if (!id) S.lkEdit = {id:'', title:'', url:'', note:''};
  else { const x = linkList().find(r => r.id === id); if (!x) return; S.lkEdit = {id:x.id, title:x.title, url:x.url, note:x.note}; }
  renderManual();
  const el = $('#lkf-title'); if (el) el.focus();
}
function lkStop(){ S.lkEdit = null; S.lkErr = ''; renderManual(); const b = $('#manual-view [data-lk="add"]'); if (b) b.focus(); }
function lkSave(){
  const d = S.lkEdit;
  if (!d || !canLinks()) return;
  const title = d.title.trim(), url = d.url.trim(), note = d.note.trim();
  const fail = (msg, sel) => { S.lkErr = msg; renderManual(); const el = $(sel); if (el) el.focus(); };
  if (!title) return fail('請填名稱。', '#lkf-title');
  if (!/^https:\/\/\S+$/.test(url)) return fail('網址要以 https:// 開頭，中間不能有空白。', '#lkf-url');
  const old = d.id ? ST.get('links', d.id) : null, now = Date.now(), list = linkList();
  const rec = Object.assign({}, old || {id:rid('lk'), order:(list.length ? Math.max(...list.map(x => x.order)) : 0) + 1, createdAt:now, createdBy:myName()},
    {title:title.slice(0, 60), url:url.slice(0, 1000), note:note.slice(0, 120), updatedAt:now, updatedBy:myName()});
  ST.save('links', rec);
  S.lkEdit = null; S.lkErr = '';
  renderManual();
  toast(old ? `已儲存：${rec.title}` : `已新增連結：${rec.title}`);
}
function lkDelete(){
  const d = S.lkEdit;
  if (!d || !d.id || !canLinks()) return;
  const old = ST.get('links', d.id);
  if (!old) { lkStop(); return; }
  ST.remove('links', d.id);
  S.lkEdit = null; S.lkErr = '';
  renderManual();
  toast(`已刪除連結：${old.title}`, () => { ST.save('links', old); renderManual(); }, 10000);
}
function renderManual(){
  const root = $('#manual-view');
  if (!root.querySelector('#mn-q')) {
    root.innerHTML = `<div class="pv-seg" id="mn-seg" role="tablist" aria-label="工作手冊"></div><div id="mn-map" role="tabpanel" aria-labelledby="mn-tab-map" hidden></div><div class="mn-top"><input class="inp" type="search" id="mn-q" placeholder="搜尋工作項目、說明、程序、路徑" aria-label="搜尋工作手冊"><span class="muted" id="mn-src"></span><span class="sp"></span><span id="mn-addw"></span></div><div id="mn-links"></div><div id="mn-body" role="tabpanel" aria-labelledby="mn-tab-list"></div>`;
    if (window.HRWorkMap) HRWorkMap.bind($('#mn-map'), {
      go: id => { S.mnFocus = id; S.mnOpen.add(id); renderManual(); },
      spot: k => { if (spotOk(k)) goSpot(k); else toast('要有「例行工作」的權限才能打開'); }
    });
  }
  if (S.mnFocus) S.mnTab = 'list';   // 從別的地方（總覽、水管圖）點某一項：回到工作清單打開那一項
  const onMap = S.mnTab === 'map' && !!window.HRWorkMap;
  $('#mn-seg').innerHTML = [['list', '工作清單'], ['map', '水管圖']].map(([k, t]) => `<button class="pv-tab" type="button" role="tab" id="mn-tab-${k}" aria-selected="${(k === 'map') === onMap}" tabindex="${(k === 'map') === onMap ? 0 : -1}" aria-controls="${k === 'map' ? 'mn-map' : 'mn-body'}" data-mn-tab="${k}">${t}</button>`).join('');
  root.querySelector('.mn-top').hidden = onMap; $('#mn-body').hidden = onMap; $('#mn-map').hidden = !onMap;
  if (!$('#mn-links')) $('#mn-body').insertAdjacentHTML('beforebegin', '<div id="mn-links"></div>');
  const mp = $('#mn-map');
  if (onMap) {   // 同步時資料沒變就不重畫（不會把正在看的圓點、說明的焦點弄掉）
    $('#mn-links').hidden = true;
    const h = !S.loaded ? '<p class="rt-empty">讀取中…</p>' : !M.meta ? '<p class="rt-empty">還沒有工作手冊。</p>' : HRWorkMap.html(M.items);
    if (mp._wm !== h) { mp.innerHTML = h; mp._wm = h; }
    return;
  }
  $('#mn-links').hidden = false; mp.innerHTML = ''; mp._wm = '';
  if (S.mnEdit && !canManual()) S.mnEdit = null;
  if (S.lkEdit && !canLinks()) S.lkEdit = null;
  const a = document.activeElement, inBody = a && root.contains(a) && /^(mnf|lkf)-/.test(a.id || '') ? a.id : '';
  let caret = null;
  try { if (inBody && typeof a.selectionStart === 'number') caret = [a.selectionStart, a.selectionEnd]; } catch {}
  const when = ms => { const d = new Date(ms); return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`; };
  $('#mn-src').textContent = !M.meta ? '' : M.local
    ? `共 ${M.items.length} 項${canManual() ? '' : '・要修改請找有「例行工作設定」權限的人'}`   // v113：不再寫從試算表搬過來的日期（使用者：頁面更簡單）
    : `來源：「HR工作清冊」試算表的「${M.meta.sheet || '工作清冊'}」分頁・共 ${M.items.length} 項・要修改請改試算表`;
  $('#mn-addw').innerHTML = canManual() ? `<button class="btn primary" type="button" data-mn-act="add"${S.mnEdit && !S.mnEdit.id ? ' disabled' : ''}>＋ 新增工作</button>` : '';
  const q = S.mnQ.toLowerCase();
  MN_CK = S.loaded ? rtCheckMap() : null;
  const hit = i => !q || (S.mnEdit && S.mnEdit.id === i.id) || [i.title, i.freqRaw, i.owner].concat(i.parts.flatMap(p => Object.values(p))).some(v => String(v).toLowerCase().includes(q));
  let body;
  if (!S.loaded) body = '<p class="rt-empty">讀取中…</p>';
  else if (!M.meta) body = `<p class="rt-empty">${isAdmin() ? '還沒有連結「HR工作清冊」試算表。到「管理」頁的「工作清冊」貼上試算表網址。' : '管理員還沒有連結「HR工作清冊」試算表。'}</p>`;
  else body = MN_GROUPS.map(([k, title]) => {
    const list = M.items.filter(i => i.kind === k && hit(i));
    return list.length ? `<section class="mn-group" aria-labelledby="mn-g-${k}"><h2 id="mn-g-${k}">${title}<span class="h-count">${list.length}</span></h2>${list.map(mnCardHTML).join('')}</section>` : '';
  }).join('') || '<p class="rt-empty">沒有符合搜尋的工作。</p>';
  if (S.mnEdit && !S.mnEdit.id) body = `<section class="mn-new ov-card" aria-labelledby="mn-new-h"><header class="ov-h"><h2 id="mn-new-h">新增工作</h2></header>${mnFormHTML()}</section>` + body;
  $('#mn-links').innerHTML = linksHTML();
  $('#mn-body').innerHTML = body;
  if (inBody) { const el = document.getElementById(inBody); if (el) { el.focus(); if (caret) try { el.setSelectionRange(caret[0], caret[1]); } catch {} } }
  if (S.mnFocus) {
    const el = document.getElementById('mn-' + S.mnFocus);
    S.mnFocus = '';
    if (el) { el.open = true; el.scrollIntoView({block:'start'}); el.querySelector('summary').focus(); }
  }
}
/* ================= 行事曆（面試、報到、工作手冊到期／週期事項、每週例行、國定假日；只彙整，不另外存資料） ================= */
const CAL_KINDS = [['own','自訂事項'],['iv','面試'],['start','報到'],['due','工作手冊'],['wk','例行工作'],['nf','LINE 通知'],['hol','國定假日']];
const CAL_LABEL = Object.fromEntries(CAL_KINDS), CAL_ORD = {hol:0, iv:1, own:2, start:3, due:4, wk:5, nf:6};
const realDate = x => isDate(x) && new Date(x + 'T00:00:00').getDate() === +x.slice(8, 10);
/** 工作手冊的一個提醒在 ym 這個月原本是哪一天（沒有就回傳 ''） */
function dueRawIn(d, ym){
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7);
  if (d.type === 'date') return d.date.startsWith(ym) ? d.date : '';
  if (d.type === 'md') { const x = `${y}-${d.md}`; return realDate(x) && x.startsWith(ym) ? x : ''; }
  if (d.type === 'mday') return mdayOf(d, y, m);
  if (d.month !== m) return '';
  return d.type === 'mstart' ? `${ym}-01` : ymd(new Date(y, m, 0));
}
/** 工作手冊的一個提醒遇到放假日提前後，落在 ym 這個月的日子：[{ date：提前後, raw：原本 }]（下個月月初的提前到這個月也算） */
function duesInMonth(d, ym){
  const out = [];
  for (const k of [ym, ymShift(ym, 1)]) { const raw = dueRawIn(d, k); if (!raw) continue; const date = workBefore(raw); if (date.startsWith(ym) && !out.some(o => o.date === date)) out.push({date, raw}); }
  return out;
}
/** ym 這個月的每一天，再加下個月前 14 天（那幾天遇到連假提前，可能落在這個月） */
function calRawDays(ym){ const out = [], end = `${ymShift(ym, 1)}-14`; for (let x = `${ym}-01`; x <= end; x = addDays(x, 1)) out.push(x); return out; }
function calEvents(ym){
  const ev = [], inM = d => realDate(d) && d.startsWith(ym);
  for (const h of S.hires.values()) {
    let ivD = h.interviewDate, ivT = h.interviewTime || '';
    if (!ivD && h.stage === 'interview') { const inv = extFor(h).invite; if (inv) { ivD = inv.ivD || ''; ivT = inv.ivT || ''; } }
    if (inM(ivD)) ev.push({k:'iv', date:ivD, time:ivT, title:`面試 ${nm(h)}`, sub:[h.position, '目前：' + (TITLE[h.stage] || '')].filter(Boolean).join('・'), open:h.id});
    const st = ['interview','rejected','declined'].includes(h.stage) ? '' : apStart(h);
    if (inM(st)) ev.push({k:'start', date:st, time:'', title:`報到 ${nm(h)}`, sub:[h.position, h.dept, '當天加勞保、就保'].filter(Boolean).join('・'), open:h.id});
  }
  if (R.meta) for (const r of extItems('x_booked', false)) if (inM(r.ivD)) ev.push({k:'iv', date:r.ivD, time:r.ivT || '', title:`面試 ${r.name}`, sub:[r.job, r.formFill === '已填寫' ? '人事表已填' : '人事表未填'].filter(Boolean).join('・'), go:'x_booked'});
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7), last = new Date(y, m, 0).getDate(), ck = rtCheckMap(), days = calRawDays(ym);
  const st = (id, date) => { const c = ck.get(id); return c && rtInPeriod(c, date) ? {rt:id, done:!!c.st} : {}; };   // 這一期的例行工作：點了到例行工作那一項、打勾了標「已完成」
  if (M.meta) {
    for (const i of M.items) {
      for (const d of i.dues) {
        if (d.type === 'mday' && i.sec === 'routine' && mnDay(i)) continue;   // 有最後完成日的例行工作，下面另外放
        for (const o of duesInMonth(d, ym)) ev.push({k:'due', date:o.date, time:'', title:d.label || i.title, sub:`${i.title}・提前 ${d.lead} 天提醒${o.raw !== o.date ? '・' + movedTxt(o.raw) : ''}`, mn:i.id, moved:o.raw !== o.date ? o.raw : '', ...st(i.id, o.raw), ...(mnFinCovers(i, d, o.date) ? {done:true} : {})});
      }
      if (i.sec === 'routine' && i.kind === 'weekly' && i.weekday >= 0)
        for (const raw of days) if (wdOf(raw) === i.weekday) { const x = workBefore(raw); if (x.startsWith(ym)) ev.push({k:'wk', date:x, time:'', title:i.title, sub:`每週${WD7[i.weekday]}${i.owner ? '・' + i.owner : ''}${x !== raw ? '・' + movedTxt(raw) : ''}`, mn:i.id, moved:x !== raw ? raw : '', ...st(i.id, raw)}); }
    }
  }
  for (const x of rtWithDay()) for (const k of [ym, ymShift(ym, 1)]) {
    const raw = rtDueIn(x, k); if (!raw) continue;
    const d = workBefore(raw); if (d.startsWith(ym)) ev.push({k:'wk', date:d, time:'', title:x.title, sub:`例行工作・最後完成日${x.note ? '・' + x.note : ''}${d !== raw ? '・' + movedTxt(raw) : ''}`, moved:d !== raw ? raw : '', ...(x.mn ? {mn:x.mn} : {go2:'routine'}), ...st(x.mn || x.id, raw)});
  }
  for (const x of nfList()) {   // LINE 定時通知（每天的不排，太多）
    if (!x.on) continue;
    const add = d => ev.push({k:'nf', date:d, time:x.time, title:x.title, sub:`LINE 定時通知・${NF.st ? '發到' + nfTargetName(x.to) : nfWhen(x)}`, go2:'routine', focus:'nf'});
    if (x.cyc === 'monthly') add(mdayOf({day:x.dd}, y, m));
    else if (x.cyc === 'weekly') { for (let dd = 1; dd <= last; dd++) if (new Date(y, m - 1, dd).getDay() === x.wd) add(`${ym}-${pad(dd)}`); }
    else if (x.cyc === 'once' && x.date.startsWith(ym)) add(x.date);
  }
  for (const x of calOwnList()) if (x.date.startsWith(ym)) ev.push({k:'own', date:x.date, time:x.time, title:x.title, sub:[x.createdBy && `${x.createdBy} 新增`, x.updatedBy && x.updatedBy !== x.createdBy && `${x.updatedBy} 修改`].filter(Boolean).join('・'), note:x.note, ev:x.id});
  const names = TWH(), sh = new Set(schedHol(ym));   // 國定假日：政府辦公日曆表（有名稱）＋班表「每月設定」
  for (let dd = 1; dd <= last; dd++) {
    const x = `${ym}-${pad(dd)}`, hn = names[x], inS = sh.has(dd);
    if (hn || inS) ev.push({k:'hol', date:x, time:'', title:hn || '國定假日', sub:hn ? `政府辦公日曆表${inS ? '・班表也設了國定假日' : ''}` : '班表「每月設定」填的國定假日'});
  }
  const key = e => `${e.date}${CAL_ORD[e.k]}${e.time || '99:99'}`;
  return ev.filter(e => !S.calOff.has(e.k)).sort((a, b) => key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
}
/** 自己新增的事項（events），格式不對的略過 */
function calOwnList(){
  return ST.list('events').filter(r => r && r.id != null && realDate(r.date) && typeof r.title === 'string' && r.title.trim())
    .map(r => ({id:String(r.id), date:r.date, time:/^\d{2}:\d{2}$/.test(r.time || '') ? r.time : '', title:r.title.slice(0, 60), note:typeof r.note === 'string' ? r.note.slice(0, 500) : '',
      createdAt:r.createdAt || 0, createdBy:typeof r.createdBy === 'string' ? r.createdBy : '', updatedBy:typeof r.updatedBy === 'string' ? r.updatedBy : ''}));
}
/** 點事項要去哪裡（沒有就回傳 ''） */
const calAttr = e => e.ev ? (canEdit() ? `data-cal-edit="${esc(e.ev)}" aria-label="修改事項：${esc(e.title)}"` : '') : e.open && S.hires.has(e.open) ? `data-open="${esc(e.open)}"`
    : e.rt ? `data-go="routine" data-focus="rt:${esc(e.rt)}"` : e.mn ? `data-mn-go="${esc(e.mn)}"` : e.go ? `data-go="recruit" data-tab="${e.go}"` : e.go2 ? `data-go="${e.go2}"${e.focus ? ` data-focus="${e.focus}"` : ''}` : '';
function calRowHTML(e){
  const attr = calAttr(e);
  const inner = `<span class="cal-mark k-${e.k}" aria-hidden="true"></span><span class="ov-who"><span class="ov-name">${esc(e.title)}</span>${e.sub ? `<span class="ov-sub">${esc(e.sub)}</span>` : ''}${e.note ? `<span class="cal-note">${lineHTML(e.note)}</span>` : ''}</span>${e.done ? chip('已完成', 'ok') : chip(e.time || CAL_LABEL[e.k])}`;
  return `<li>${attr ? `<button class="ov-row" type="button" ${attr}>${inner}</button>` : `<div class="ov-row cal-static">${inner}</div>`}</li>`;
}
/** 新增／修改事項的表單（放在右邊當天清單的位置） */
function calFormHTML(){
  const f = S.calEdit, edit = !!f.id;
  return `<form class="cal-form" id="cal-form" novalidate aria-labelledby="cal-ag-h">
    <div class="f"><label for="cal-f-title">事項 *</label><input id="cal-f-title" maxlength="60" value="${esc(f.title)}" placeholder="例：消防演練、主管會議、勞檢" autocomplete="off"></div>
    <div class="cal-f2"><div class="f"><label for="cal-f-date">日期 *</label><input type="date" id="cal-f-date" value="${esc(f.date)}"></div>
      <div class="f"><label for="cal-f-time">時間（可不填）</label><input type="time" id="cal-f-time" value="${esc(f.time)}"></div></div>
    <div class="f"><label for="cal-f-note">備註（可不填）</label><textarea id="cal-f-note" rows="3" maxlength="500">${esc(f.note)}</textarea></div>
    ${S.calErr ? `<p class="cal-err" role="alert">${esc(S.calErr)}</p>` : ''}
    <div class="cal-fa"><button class="btn primary" type="submit">${edit ? '儲存修改' : '新增'}</button><button class="btn" type="button" data-cal="cancel">取消</button>${edit ? '<span class="sp"></span><button class="btn danger" type="button" data-cal="del">刪除</button>' : ''}</div>
    ${edit && f.by ? `<p class="muted">${esc(f.by)}</p>` : ''}
  </form>`;
}
const CAL_F = {'cal-f-title':'title', 'cal-f-date':'date', 'cal-f-time':'time', 'cal-f-note':'note'};
function calStartEdit(id){
  if (!canEdit()) return;
  S.calErr = '';
  if (!id) S.calEdit = {id:'', date:S.calSel || today(), time:'', title:'', note:''};
  else {
    const x = calOwnList().find(r => r.id === id);
    if (!x) return;
    const by = [x.createdBy && `${x.createdBy} 新增`, x.updatedBy && x.updatedBy !== x.createdBy && `${x.updatedBy} 修改`].filter(Boolean).join('・');
    S.calEdit = {id:x.id, date:x.date, time:x.time, title:x.title, note:x.note, by};
  }
  renderCal();
  const el = $('#cal-f-title'); if (el) el.focus();
  if (matchMedia('(max-width:760px)').matches) $('#cal-agenda').scrollIntoView({block:'nearest'});
}
function calStopEdit(){ S.calEdit = null; S.calErr = ''; renderCal(); const b = $('#cal-view [data-cal="add"]'); if (b) b.focus(); }
function calSave(){
  const f = S.calEdit;
  if (!f || !canEdit()) return;
  const title = f.title.trim(), note = f.note.trim();
  const err = !title ? '請填事項。' : !realDate(f.date) ? '請選日期。' : f.time && !/^\d{2}:\d{2}$/.test(f.time) ? '時間格式不對。' : '';
  if (err) { S.calErr = err; renderCal(); const el = $(!title ? '#cal-f-title' : !realDate(f.date) ? '#cal-f-date' : '#cal-f-time'); if (el) el.focus(); return; }
  const old = f.id ? ST.get('events', f.id) : null, now = Date.now();
  const rec = Object.assign({}, old || {id:rid('ev'), createdAt:now, createdBy:myName()}, {date:f.date, time:f.time, title:title.slice(0, 60), note:note.slice(0, 500)}, old ? {updatedAt:now, updatedBy:myName()} : {});
  ST.save('events', rec);
  S.calEdit = null; S.calErr = ''; S.calSel = rec.date; S.calMonth = rec.date.slice(0, 7);
  renderCal();
  toast(old ? '已儲存修改' : `已新增事項：${md(rec.date)} ${rec.title}`);
}
function calDelete(){
  const f = S.calEdit;
  if (!f || !f.id || !canEdit()) return;
  const old = ST.get('events', f.id);
  if (!old) { calStopEdit(); return; }
  ST.remove('events', f.id);
  S.calEdit = null; S.calErr = '';
  renderCal();
  toast(`已刪除事項：${old.title}`, () => { ST.save('events', old); renderCal(); });
}
/* ---------- 週／月／年檢視（v112，2026-12-10 使用者：「參考 google 行事曆 年/周/月」） ----------
 * 三種檢視右邊都是選的那一天的清單（新增、修改事項也在那裡）。S.calSel 一定在 S.calMonth 那個月；選的檢視存在這台裝置（hr_calView）。
 * 週：選的那天所在的一週（週日到週六），每天列出全部事項，點了直接打開那一項；月：原本的月曆；年：12 個小月曆，有事的日子下面一個點，點月份打開那個月。
 * 方向鍵：左右換一天、上下換一週（年曆只有選的那天可以 Tab 到）。 */
const CAL_VIEWS = [['week', '週'], ['month', '月'], ['year', '年']];
const calSaveView = () => { try { localStorage.setItem('hr_calView', S.calView); } catch {} };
/** 這幾個月的事項，依日期分組 */
function calBy(yms){
  const by = new Map();
  if (S.loaded) for (const ym of yms) for (const e of calEvents(ym)) { if (!by.has(e.date)) by.set(e.date, []); by.get(e.date).push(e); }
  return by;
}
const calHolName = list => { const h = list.find(e => e.k === 'hol'); return h ? h.title : ''; };
const calEvLabel = e => `${e.done ? '✓ ' : ''}${e.time ? `<b>${esc(e.time)}</b> ` : ''}${esc(e.title)}`;
const calDayLabel = (date, t, hn, n) => `${+date.slice(5, 7)} 月 ${+date.slice(8, 10)} 日（${WD7[wdOf(date)]}）${date === t ? '，今天' : ''}${hn ? '，' + hn : ''}${n ? `，${n} 件事` : ''}`;
function calWeekLabel(a, b){
  const [ya, ma, da] = a.split('-').map(Number), [yb, mb, db] = b.split('-').map(Number);
  return ya !== yb ? `${ya} 年 ${ma} 月 ${da} 日 – ${yb} 年 ${mb} 月 ${db} 日` : ma !== mb ? `${ya} 年 ${ma} 月 ${da} 日 – ${mb} 月 ${db} 日` : `${ya} 年 ${ma} 月 ${da} – ${db} 日`;
}
function calMonthHTML(ym, by, t){
  const y = +ym.slice(0, 4), m = +ym.slice(5, 7), first = new Date(y, m - 1, 1).getDay(), last = new Date(y, m, 0).getDate(), cells = [];
  for (let k = 0; k < first; k++) cells.push('<div class="cal-cell blank" aria-hidden="true"></div>');
  for (let dd = 1; dd <= last; dd++) {
    const date = `${ym}-${pad(dd)}`, list = by.get(date) || [], wd = (first + dd - 1) % 7, hn = calHolName(list), shown = list.filter(e => e.k !== 'hol');
    const evs = shown.slice(0, 3).map(e => `<span class="cal-ev k-${e.k}${e.done ? ' done' : ''}" title="${esc(e.title)}${e.done ? '（已完成）' : ''}${e.moved ? `（原本 ${md(e.moved)}，放假提前）` : ''}">${calEvLabel(e)}</span>`).join('') + (shown.length > 3 ? `<span class="cal-more">還有 ${shown.length - 3} 件</span>` : '');
    const dots = shown.slice(0, 4).map(e => `<i class="k-${e.k}"></i>`).join('');
    cells.push(`<button type="button" class="cal-cell${date === t ? ' today' : ''}${date === S.calSel ? ' sel' : ''}${hn || wd === 0 || wd === 6 ? ' off' : ''}${hn ? ' hol' : ''}" data-cal-day="${date}" aria-pressed="${date === S.calSel}" aria-label="${calDayLabel(date, t, hn, shown.length)}"><span class="cal-n">${dd}</span>${hn ? `<span class="cal-hol">${esc(hn)}</span>` : ''}<span class="cal-evs">${evs}</span><span class="cal-dots" aria-hidden="true">${dots}</span></button>`);
  }
  while (cells.length % 7) cells.push('<div class="cal-cell blank" aria-hidden="true"></div>');
  return `<div class="cal-grid" id="cal-main" role="tabpanel" aria-labelledby="cal-vw-month"><div class="cal-wd" aria-hidden="true">${[...WD7].map((w, i) => `<span${i === 0 || i === 6 ? ' class="off"' : ''}>${w}</span>`).join('')}</div><div class="cal-days">${cells.join('')}</div></div>`;
}
function calWeekHTML(days, by, t){
  return `<div class="cal-grid cal-week" id="cal-main" role="tabpanel" aria-labelledby="cal-vw-week">${days.map(date => {
    const list = by.get(date) || [], wd = wdOf(date), hn = calHolName(list), shown = list.filter(e => e.k !== 'hol');
    const evs = shown.map(e => {
      const a = calAttr(e), tip = esc(`${e.title}${e.sub ? '・' + e.sub : ''}${e.done ? '（已完成）' : ''}`);
      const inner = `<span class="cw-t">${calEvLabel(e)}</span>${e.moved ? `<span class="cw-mv">原本 ${md(e.moved)}，放假提前</span>` : ''}`;
      return `<li>${a ? `<button type="button" class="cw-ev k-${e.k}${e.done ? ' done' : ''}" ${a} title="${tip}">${inner}</button>` : `<div class="cw-ev k-${e.k}${e.done ? ' done' : ''} cal-static" title="${tip}">${inner}</div>`}</li>`;
    }).join('');
    return `<div class="cw-col${date === t ? ' today' : ''}${date === S.calSel ? ' sel' : ''}${hn || wd === 0 || wd === 6 ? ' off' : ''}${hn ? ' hol' : ''}"><button type="button" class="cw-h" data-cal-day="${date}" aria-pressed="${date === S.calSel}" aria-label="${calDayLabel(date, t, hn, shown.length)}"><span class="cw-wd">${WD7[wd]}</span><span class="cw-n">${+date.slice(8, 10)}</span></button>${hn ? `<span class="cal-hol">${esc(hn)}</span>` : ''}${evs ? `<ul class="cw-evs">${evs}</ul>` : ''}</div>`;
  }).join('')}</div>`;
}
function calYearHTML(y, by, t){
  const months = [];
  for (let m = 1; m <= 12; m++) {
    const ym = `${y}-${pad(m)}`, first = new Date(y, m - 1, 1).getDay(), last = new Date(y, m, 0).getDate(), cells = [];
    for (let k = 0; k < first; k++) cells.push('<span aria-hidden="true"></span>');
    for (let dd = 1; dd <= last; dd++) {
      const date = `${ym}-${pad(dd)}`, list = by.get(date) || [], wd = (first + dd - 1) % 7, hn = calHolName(list), shown = list.filter(e => e.k !== 'hol');
      cells.push(`<button type="button" class="cy-d${date === t ? ' today' : ''}${date === S.calSel ? ' sel' : ''}${hn || wd === 0 || wd === 6 ? ' off' : ''}${hn ? ' hol' : ''}${shown.length ? ' has k-' + shown[0].k : ''}" data-cal-day="${date}" tabindex="${date === S.calSel ? 0 : -1}" aria-pressed="${date === S.calSel}" aria-label="${calDayLabel(date, t, hn, shown.length)}"${hn ? ` title="${esc(hn)}"` : ''}>${dd}</button>`);
    }
    months.push(`<section class="cy-m" aria-label="${m} 月"><h3 class="cy-h"><button type="button" class="cy-go" data-cal-month="${ym}" aria-label="打開 ${y} 年 ${m} 月的月曆">${m} 月</button></h3><div class="cy-wd" aria-hidden="true">${[...WD7].map((w, i) => `<span${i === 0 || i === 6 ? ' class="off"' : ''}>${w}</span>`).join('')}</div><div class="cy-days">${cells.join('')}</div></section>`);
  }
  return `<div class="cal-year" id="cal-main" role="tabpanel" aria-labelledby="cal-vw-year">${months.join('')}</div>`;
}
function renderCal(){
  const root = $('#cal-view'), t = today();
  const a = document.activeElement, inRoot = a && root.contains(a);
  const focusSel = inRoot ? (CAL_F[a.id] ? '#' + a.id : ['data-cal-day','data-cal','data-cal-k','data-cal-edit','data-cal-view','data-cal-month'].map(n => a.hasAttribute(n) ? `[${n}="${a.getAttribute(n)}"]` : '').find(Boolean)) : '';
  let caret = null;
  try { if (inRoot && CAL_F[a.id] && typeof a.selectionStart === 'number') caret = [a.selectionStart, a.selectionEnd]; } catch {}
  if (S.calEdit && !canEdit()) S.calEdit = null;
  if (!CAL_VIEWS.some(([k]) => k === S.calView)) S.calView = 'month';
  if (!/^\d{4}-\d{2}$/.test(S.calMonth)) S.calMonth = curMonth();
  const ym = S.calMonth, y = +ym.slice(0, 4), m = +ym.slice(5, 7), view = S.calView;
  if (!realDate(S.calSel) || !S.calSel.startsWith(ym)) S.calSel = t.startsWith(ym) ? t : `${ym}-01`;
  let by, main, lab, years = [y];
  if (view === 'week') {
    const s0 = addDays(S.calSel, -wdOf(S.calSel)), days = Array.from({length:7}, (_, k) => addDays(s0, k));
    by = calBy([...new Set(days.map(d => d.slice(0, 7)))]); main = calWeekHTML(days, by, t); lab = calWeekLabel(days[0], days[6]);
    years = [...new Set(days.map(d => +d.slice(0, 4)))];
  } else if (view === 'year') {
    by = calBy(Array.from({length:12}, (_, k) => `${y}-${pad(k + 1)}`)); main = calYearHTML(y, by, t); lab = `${y} 年`;
  } else { by = calBy([ym]); main = calMonthHTML(ym, by, t); lab = `${y} 年 ${m} 月`; }
  const noHol = years.filter(yy => !(window.HRHol && HRHol.years.includes(yy)));
  const sel = by.get(S.calSel) || [], sd = new Date(S.calSel + 'T00:00:00');
  const agenda = S.calEdit ? calFormHTML() : !S.loaded ? '<p class="rt-empty">讀取中…</p>' : sel.length ? `<ul class="ov-list">${sel.map(calRowHTML).join('')}</ul>` : '<p class="rt-empty">這天沒有排定的事項。</p>';
  const agH = S.calEdit ? (S.calEdit.id ? '修改事項' : '新增事項') : `${sd.getMonth() + 1}/${sd.getDate()}（${WD7[sd.getDay()]}）${S.calSel === t ? '・今天' : ''}`;
  const nav = {week:['上一週', '下一週', '週'], month:['上個月', '下個月', '月份'], year:['前一年', '下一年', '年份']}[view];
  root.innerHTML = `<div class="cal-top">
      <div class="month" role="group" aria-label="切換${nav[2]}"><button class="btn icon" type="button" data-cal="prev" aria-label="${nav[0]}">‹</button><span class="m-label">${lab}</span><button class="btn icon" type="button" data-cal="next" aria-label="${nav[1]}">›</button></div>
      <button class="btn" type="button" data-cal="today"${S.calSel === t ? ' disabled' : ''}>今天</button>
      <div class="pv-seg cal-vw" role="tablist" aria-label="行事曆檢視">${CAL_VIEWS.map(([k, l]) => `<button class="pv-tab" type="button" role="tab" id="cal-vw-${k}" data-cal-view="${k}" aria-selected="${k === view}" tabindex="${k === view ? 0 : -1}" aria-controls="cal-main">${l}</button>`).join('')}</div>
      ${canEdit() ? `<button class="btn primary" type="button" data-cal="add"${S.calEdit && !S.calEdit.id ? ' disabled' : ''}>＋ 新增事項</button>` : ''}
      <span class="sp"></span>
      <div class="cal-legend" role="group" aria-label="顯示哪些事項"><span class="cal-lg-h" aria-hidden="true">顯示</span>${CAL_KINDS.map(([k, l]) => `<button type="button" class="cal-lg" data-cal-k="${k}" aria-pressed="${!S.calOff.has(k)}"><i class="k-${k}" aria-hidden="true"></i>${l}</button>`).join('')}</div>
    </div>
    ${noHol.length ? `<p class="cal-warn">${noHol.join('、')} 年的政府辦公日曆表還沒放進看板：國定假日只看班表「每月設定」，遇到六日照樣提前。</p>` : ''}
    <div class="cal-wrap cal-v-${view}">
      ${main}
      <section class="ov-card cal-agenda" id="cal-agenda" aria-labelledby="cal-ag-h" aria-live="polite"><header class="ov-h"><h2 id="cal-ag-h">${agH}</h2><span class="muted">${!S.calEdit && sel.length ? `${sel.length} 件` : ''}</span></header>${agenda}</section>
    </div>
    <div class="foot-note">${hint('cal', '點事項會打開那一項；上面的分類可以點，關掉不想看的；週、月、年可以切換。', `「自訂事項」是在這裡新增的，大家都看得到${canEdit() ? '，點清單裡的事項可以修改或刪除' : '（有人事資料編輯權限的人可以新增、修改）'}；面試、報到來自看板上的人和「已約面試」；工作手冊、例行工作的事項來自${M.local ? '「工作手冊」的週期和最後完成日' : '「HR工作清冊」寫的到期日和週期'}（點了會打開那一項；這一期的例行工作打勾後標「已完成」，提醒會提前出現在總覽和工作手冊）；工作手冊、例行工作的日子遇到週六日或國定假日，會提前到前一個上班日，清單裡會寫原本是哪天；LINE 通知是「例行工作 → LINE 定時通知」設定的發送時間（不提前）；國定假日來自政府辦公日曆表和班表的「每月設定」。年曆點月份打開那個月；方向鍵可以換日子。${M.meta ? '' : '工作清冊還沒連結，所以看不到工作手冊的事項。'}`)}</div>`;
  if (focusSel) { const f = root.querySelector(focusSel); if (f) { f.focus(); if (caret) try { f.setSelectionRange(caret[0], caret[1]); } catch {} } }
}
/** 選一天（點日子、方向鍵）：正在填表單就改成那一天 */
function calPick(date, focus){
  if (!realDate(date)) return;
  S.calSel = date; S.calMonth = date.slice(0, 7);
  if (S.calEdit) { S.calEdit.date = date; S.calErr = ''; }
  renderCal();
  if (focus) { const b = $(`#cal-view [data-cal-day="${date}"]`); if (b) b.focus(); }
}
function toggleCheck(freq, itemId, on){
  if (!FREQ_KEYS.includes(freq)) return;
  const key = periodKeys()[freq], cur = ST.get('checks', key);
  const rec = cur ? JSON.parse(JSON.stringify(cur)) : {id:key, date:periodStart(freq), freq, done:{}};
  rec.done = obj(rec.done);
  if (on) rec.done[itemId] = {at:Date.now(), by:myName()}; else delete rec.done[itemId];
  ST.save('checks', rec);
}
function addRoutine(freq){
  if (!FREQ_KEYS.includes(freq) || !canRoutine()) return;
  const t = $('#rt-new-' + freq), du = $('#rt-newdue-' + freq), mo = freq === 'yearly' ? $('#rt-newmo-yearly') : null;
  const dd = $('#rt-newday-' + freq), dv = dd ? parseInt(dd.value, 10) : 0, day = dv >= 1 && dv <= 31 ? dv : 0;
  const title = t.value.trim(), due = du.value.trim(), months = mo ? parseMonths(mo.value) : [];
  if (!title) { t.focus(); return; }
  if (mo && !months.length) { mo.focus(); toast('請填這項工作在哪幾個月做（1–12，例如 3 或 2,5,8,11）'); return; }
  t.value = ''; du.value = ''; if (mo) mo.value = ''; if (dd) dd.value = '';
  const items = rtItems(freq, true).filter(i => !i.sheet);
  const order = items.length ? Math.max(...items.map(i => i.order)) + 1 : 1;
  ST.save('routines', {id:rid('r'), freq, title, due, order, ...(mo ? {months} : {}), ...(day ? {day} : {}), createdAt:Date.now(), createdBy:myName()});
  if (mo && !months.includes(new Date().getMonth() + 1)) toast(`已新增，會在每年 ${months.join('、')} 月出現在清單上`);
  const t2 = $('#rt-new-' + freq); if (t2) t2.focus();
}

/* ================= 管理（人員與權限） ================= */
async function loadUsers(){
  U.loading = true; renderUsers();
  try { const j = await AU.api('users'); U.list = j.users || []; U.admins = j.admins || []; U.error = ''; }
  catch (e) { U.error = e.message; }
  U.loading = false; renderUsers();
}
/* 管理頁排版（2026-12-03）：寬螢幕兩欄；每一段標題可以收合，標題旁寫狀態；104 自動送出預設收起來（很長） */
const ADM_SEC = {};   // 段落 key → true＝收起來（使用者點過的）；沒點過用預設（v113 起管理頁改左邊頁籤，不再用）
/* 管理頁左邊頁籤（v113，2026-12-14 使用者：「頁面可以更簡單好上手、更直覺」）：原本六張卡片分兩欄、各自收合，改成跟「Apollo 相關工作」一樣，點左邊一項才打開那一項。
 * 選的那一項存在這台裝置（hr_admTab）；換頁籤不整頁重畫（打到一半的字還在）。 */
const ADM = {tab:''};
/** 管理頁的一項：長的說明收進「說明」 */
function admPane(key, html, hn){
  let h = html.replace('<section class="ov-card"', `<section class="ov-card adm-sec" data-adm="${key}"`);
  if (hn) h = h.replace(/<p class="muted">([\s\S]*?)<\/p>/, (m, inner) => inner.replace(/<[^>]+>/g, '').length > 60 ? `<div class="adm-hint">${hint('adm-' + key, '', inner)}</div>` : m);
  return h;
}
function admSetTab(k, focus){
  const root = $('#users-view');
  if (!root.querySelector(`[data-adm-tab="${k}"]`)) return;
  ADM.tab = k;
  try { localStorage.setItem('hr_admTab', k); } catch {}
  root.querySelectorAll('[data-adm-tab]').forEach(b => { const on = b.dataset.admTab === k; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; b.classList.toggle('on', on); });
  root.querySelectorAll('[data-adm-panel]').forEach(p => { p.hidden = p.dataset.admPanel !== k; });
  if (focus) { const b = $('#adm-t-' + k); if (b) b.focus(); }
}
function admSec(key, html, st, o){
  o = o || {};
  const closed = key in ADM_SEC ? ADM_SEC[key] : !!o.closed;
  let h = html.replace('<section class="ov-card"', `<section class="ov-card adm-sec${closed ? ' adm-closed' : ''}" data-adm="${key}"`)
    .replace(/<header class="ov-h"><h2 id="([^"]+)">([^<]*)<\/h2>/, (m, id, t) => `<header class="ov-h"><h2 id="${id}"><button type="button" class="adm-tg" data-adm-tg="${key}" aria-expanded="${!closed}">${t}</button></h2>${st ? `<span class="adm-st">${esc(st)}</span>` : ''}`);
  if (o.hint) h = h.replace(/<p class="muted">([\s\S]*?)<\/p>/, (m, inner) => inner.replace(/<[^>]+>/g, '').length > 60 ? `<div class="adm-hint">${hint('adm-' + key, '', inner)}</div>` : m);
  return h;
}
function renderUsers(){
  const root = $('#users-view'), act = document.activeElement, aid = act && root.contains(act) && act.id ? act.id : '';
  if (!isAdmin()) { root.innerHTML = '<div class="adm"><p class="rt-empty">只有管理員可以看這一頁。</p></div>'; return; }
  if (!U.list && !U.loading && !U.error) setTimeout(loadUsers, 0);
  const when = ms => ms ? new Date(ms).toLocaleString('zh-TW', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'}) : '還沒登入過';
  let people;
  if (!U.list) people = U.error ? `<p class="imp-msg err">讀不到人員名單：${esc(U.error)}</p><button class="btn sm" type="button" data-u="reload">重試</button>` : '<p class="rt-empty">正在讀取人員名單…</p>';
  else {
    const admins = U.admins.map(a => `<div class="urow"><div class="urow-main"><b>${esc(a)}</b><div class="uchips"><span class="chip ok">管理員：全部權限</span></div></div><span class="muted">要更換管理員，請改雲端後端 Code.gs 的 ADMIN_EMAILS_</span></div>`).join('');
    const rows = U.list.map(u => {
      const e = esc(u.email);
      const confirming = U.confirm === u.email;
      return `<div class="urow"><div class="urow-main"><b>${esc(u.name || u.email)}</b><span class="hint">${e} · 最後登入 ${esc(when(u.lastLogin))}</span>
        <div class="uchips">${u.enabled ? '' : '<span class="chip danger">已停用</span>'}${(u.pages || []).map(p => `<span class="chip ok">${esc(PERM_LABEL[p] || p)}</span>`).join('') || '<span class="chip">只能查看</span>'}</div></div>
        <div class="urow-act">${confirming
          ? `<span class="confirm-q" style="width:auto">確定移除？</span><button class="btn sm danger-solid" type="button" data-u="del-yes" data-email="${e}">移除</button><button class="btn sm ghost" type="button" data-u="cancel">取消</button>`
          : `<button class="btn sm" type="button" data-u="edit" data-email="${e}">編輯</button><button class="btn sm" type="button" data-u="toggle" data-email="${e}">${u.enabled ? '停用' : '啟用'}</button><button class="btn sm ghost danger" type="button" data-u="del" data-email="${e}">移除</button>`}</div></div>`;
    }).join('');
    people = admins + rows + (U.list.length ? '' : '<p class="rt-empty">還沒有加入任何同事。按「＋ 新增人員」，輸入同事的 Gmail 並勾選權限。</p>') + (U.loading ? '<p class="rt-empty">更新中…</p>' : '');
  }
  const whenS = ms => new Date(ms).toLocaleString('zh-TW', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'});
  const peopleSec = `<section class="ov-card"><header class="ov-h"><h2 id="us-h">人員與權限</h2><span class="sp"></span><button class="btn primary" type="button" data-u="add">＋ 新增人員</button></header>
      <p class="muted">用 Gmail 加入同事。名單內的人都能查看人事資料與打勾例行工作；其他動作依勾選的權限。</p>
      ${people}
    </section>`;
  const rcSt = !FS.loaded ? '' : RC.rs && RC.rs.lastMail ? `上次收到履歷 ${whenS(RC.rs.lastMail)}` : '還沒收到履歷';
  const mcSt = MC.local ? '已搬到看板編輯' : MC.configured ? '已連結試算表' : FS.loaded ? '尚未連結' : '';
  const obSt = '104 小幫手：' + (!RN.configured ? '還沒設定' : !RN.lastSeen ? '還沒連線過' : rnOnline() ? '執行中' : '沒有在執行');
  const flSt = !FS.loaded ? '' : FS.configured ? '已連結' : '尚未連結';
  const secs = [['us', '人員與權限', peopleSec, U.list ? `${U.admins.length + U.list.length} 人（含管理員）` : ''], ['jb', '職缺條件', jobsSectionHTML(), `${S.jobs.length} 個職缺`],
    ['ob', '104 自動送出', obAdminHTML(), obSt.replace('104 小幫手：', '小幫手')], ['rc', '履歷收件', recruitSectionHTML(), rcSt, true],
    ['fl', '人事資料表匯入', formSectionHTML(), flSt, true], ['mc', '工作清冊', manualSectionHTML(), mcSt, true]];
  if (!secs.some(x => x[0] === ADM.tab)) { let t = ''; try { t = localStorage.getItem('hr_admTab') || ''; } catch {} ADM.tab = secs.some(x => x[0] === t) ? t : 'us'; }
  const tab = ADM.tab;
  root.innerHTML = `<div class="adm">
    <h1>管理</h1>
    <div class="apw-wrap adm-wrap">
      <div class="apw-tabs" role="tablist" aria-orientation="vertical" aria-label="管理">${secs.map(([k, t, , st]) => `<button type="button" role="tab" class="apw-tab${k === tab ? ' on' : ''}" id="adm-t-${k}" aria-controls="adm-p-${k}" aria-selected="${k === tab}" tabindex="${k === tab ? 0 : -1}" data-adm-tab="${k}">${t}${st ? `<span class="apw-ts">${esc(st)}</span>` : ''}</button>`).join('')}</div>
      <div class="apw">${secs.map(([k, , html, , hn]) => `<div class="apw-p" role="tabpanel" id="adm-p-${k}" aria-labelledby="adm-t-${k}" data-adm-panel="${k}"${k === tab ? '' : ' hidden'}>${admPane(k, html, hn)}</div>`).join('')}</div>
    </div>
  </div>`;
  if (aid) { const el = document.getElementById(aid); if (el && root.contains(el)) el.focus({preventScroll:true}); }
}

/* ---------- 工作清冊：連結「HR工作清冊」試算表（只讀） ---------- */
const MC = {configured:null, local:0, url:'', name:'', sheet:'', count:0, lastSync:0, lastError:'', shareTo:'', draft:null, busy:false, msg:'', msgErr:false, confirmUnlink:false, confirmAdopt:false};
function applyManualStatus(j){
  if (!j || typeof j !== 'object') return;
  MC.configured = !!j.configured;
  MC.local = Number(j.local) || 0;
  if (typeof j.url === 'string') MC.url = j.url;
  MC.name = typeof j.name === 'string' ? j.name : MC.name; MC.sheet = typeof j.sheet === 'string' ? j.sheet : MC.sheet;
  MC.count = Number(j.count) || 0; MC.lastSync = j.lastSync || 0; MC.lastError = j.lastError || '';
  if (j.shareTo) MC.shareTo = j.shareTo;
}
function manualSectionHTML(){
  const when = ms => ms ? new Date(ms).toLocaleString('zh-TW', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'}) : '還沒同步過';
  const status = !FS.loaded ? '讀取中…'
    : MC.configured ? `已連結「${MC.name || 'HR工作清冊'}」的「${MC.sheet || '工作清冊'}」分頁・上次同步 ${when(MC.lastSync)}・每 10 分鐘自動同步${MC.lastSync ? `（${MC.count} 項工作）` : ''}`
    : '尚未連結：「例行工作」只有在 App 裡新增的項目，「工作手冊」頁是空的。';
  const url = MC.draft != null ? MC.draft : MC.url;
  if (MC.local) return `<section class="ov-card" aria-labelledby="mc-h"><header class="ov-h"><h2 id="mc-h">工作清冊（例行工作與工作手冊）</h2></header>
    <p>工作手冊已經搬到看板編輯（${new Date(MC.local).toLocaleDateString('zh-TW')}）。之後在「工作手冊」頁新增、修改、刪除，例行工作和到期提醒跟著變；不再讀「HR工作清冊」試算表（試算表沒有被改或刪，只是看板不再讀它）。</p>
    <p class="muted">修改工作手冊要有「例行工作設定」權限。</p>
  </section>`;
  return `<section class="ov-card" aria-labelledby="mc-h"><header class="ov-h"><h2 id="mc-h">工作清冊（例行工作與工作手冊）</h2></header>
    <p class="muted">貼上 hr@cheeseduke.com.tw 的「HR工作清冊」試算表網址（讀「工作清冊」分頁）。要先用擁有試算表的帳號，把試算表共用給 <b>${esc(MC.shareTo || FS.shareTo || '管理員的 Gmail')}</b>（檢視者）。App 只讀不寫：每日、每週、每月、每年的項目會出現在「例行工作」可以打勾，全部工作的說明與程序在「工作手冊」，清冊裡寫的到期日會在總覽提醒。項目要新增或修改，請改試算表。</p>
    <p class="${MC.configured ? '' : 'muted'}">${esc(status)}</p>
    ${MC.lastError ? `<p class="imp-msg err">上次同步失敗：${esc(MC.lastError)}</p>` : ''}
    <div class="fl-row">
      <input class="inp" id="mc-url" type="url" value="${esc(url)}" placeholder="https://docs.google.com/spreadsheets/d/…" aria-label="HR工作清冊試算表網址">
      <button class="btn primary" type="button" data-u="mc-link"${MC.busy ? ' disabled' : ''}>${MC.configured ? '重新連結' : '連結'}</button>
    </div>
    ${MC.msg ? `<p class="imp-msg${MC.msgErr ? ' err' : ''}" role="status">${esc(MC.msg)}</p>` : ''}
    ${MC.configured ? `<div class="fl-row">${MC.confirmUnlink
      ? '<span class="confirm-q" style="width:auto">確定取消連結？例行工作裡清冊的項目和工作手冊會清空（打勾紀錄留著），試算表不受影響。</span><button class="btn sm danger-solid" type="button" data-u="mc-unlink-yes">取消連結</button><button class="btn sm ghost" type="button" data-u="mc-cancel">不要</button>'
      : `<button class="btn sm" type="button" data-u="mc-sync"${MC.busy ? ' disabled' : ''}>立即同步</button><button class="btn sm ghost danger" type="button" data-u="mc-unlink">取消連結</button>`}</div>` : ''}
    ${MC.configured ? `<div class="mc-adopt"><h3>搬到看板編輯</h3><p class="muted">最後讀一次試算表，之後工作手冊直接在看板新增、修改、刪除，不再讀試算表（試算表不會被改或刪）。搬過去之後不能再連結試算表。</p>
      ${MC.confirmAdopt ? `<div class="fl-row"><span class="confirm-q" style="width:auto">確定搬到看板？之後改試算表看板不會跟著變。</span><button class="btn sm primary" type="button" data-u="mc-adopt-yes"${MC.busy ? ' disabled' : ''}>確定搬</button><button class="btn sm ghost" type="button" data-u="mc-cancel">不要</button></div>`
        : `<button class="btn sm" type="button" data-u="mc-adopt"${MC.busy ? ' disabled' : ''}>搬到看板編輯…</button>`}</div>` : ''}
  </section>`;
}
async function manualAdmin(action, payload, okMsg){
  MC.busy = true; MC.msg = action === 'manualLink' ? '連結中…' : '處理中…'; MC.msgErr = false; renderUsers();
  try {
    const j = await AU.api(action, payload || {});
    if (action === 'formSync') applyFormStatus(j); else applyManualStatus(j);
    const st = action === 'formSync' ? j.mc : j;
    MC.draft = null; MC.confirmUnlink = false; MC.confirmAdopt = false;
    MC.msg = okMsg(st || {}); MC.msgErr = !!(st && st.lastError);
    ST.syncNow();
  } catch (e) { MC.msg = e.message; MC.msgErr = true; }
  MC.busy = false; renderUsers();
}

/* ================= 邀約／不邀約／訊息：編寫視窗 ================= */
const OBM = {row:null, type:'invite', mode:'send', tplId:'', err:'', guide:null};
const tplOf = kind => S.tpl.filter(t => t.kind === kind);
function openOb(type, row){
  if (!canEdit() || !row) return;
  OBM.row = row; OBM.type = type; OBM.mode = 'send'; OBM.err = ''; OBM.guide = null; OBM.preset = row.preset || '';
  const list = type === 'message' || type === 'chat' ? S.tpl : tplOf(type === 'reject' ? 'thanks' : 'invite');
  OBM.tplId = row.tplId && list.some(t => t.id === row.tplId) ? row.tplId : type === 'message' || type === 'chat' ? '' : list[0] ? list[0].id : '';
  renderOb(true);
  $('#obm').hidden = false;
  document.documentElement.classList.add('lock');
  const ta = $('#ob-text'); if (ta) ta.focus();
}
function closeOb(){ $('#obm').hidden = true; OBM.row = null; OBM.guide = null; if ($('#drawer').hidden) document.documentElement.classList.remove('lock'); }
function obTplText(){
  const t = S.tpl.find(x => x.id === OBM.tplId);
  return t ? fillTpl(t.text, obCtx(OBM.row, ($('#ob-job') || {}).value)) : '';
}
function renderOb(fresh){
  const r = OBM.row, type = OBM.type, send = !(type === 'reject' && OBM.mode === 'skip');
  const keep = {};
  ['ob-job', 'ob-text', 'ob-place', 'ob-days', 'ob-cname', 'ob-cphone'].forEach(id => { const el = document.getElementById(id); if (el && !fresh) keep[id] = el.value; });
  const v = (id, dft) => keep[id] != null ? keep[id] : dft;
  const list = type === 'message' || type === 'chat' ? S.tpl : tplOf(type === 'reject' ? 'thanks' : 'invite');
  const opts = (type === 'message' || type === 'chat' ? '<option value="">（空白）</option>' : '') + list.map(t => `<option value="${esc(t.id)}"${t.id === OBM.tplId ? ' selected' : ''}>${esc(t.title)}</option>`).join('');
  const text = v('ob-text', fresh ? (OBM.preset || fillTpl((S.tpl.find(x => x.id === OBM.tplId) || {}).text || '', obCtx(r, r.job))) : '');
  const isHire = String(r.id || '').startsWith('hire:');   // 面試後的人（錄取／未錄取通知、報到、Offer）
  const title = type === 'reject' && isHire ? '未錄取通知' : {invite:'邀約面試', reject:'不邀約', message:'傳送訊息', chat:'104 聊聊'}[type];
  $('#ob-title').textContent = `${title}・${r.name}`;
  const warn = !RN.configured ? '還沒有設定 104 小幫手（管理頁），排入後要等小幫手設定好才會送出；也可以按「複製並打開 104」自己送。'
    : !rnOnline() ? '104 小幫手目前沒有在執行（裝了小幫手的瀏覽器沒開），排入後要等它開了才會送出；急的話按「複製並打開 104」自己送。'
    : RN.login === 'logged_out' ? '104 小幫手那邊還沒登入 104，請在裝了小幫手的瀏覽器登入；或按「複製並打開 104」自己送。' : '';
  $('#ob-body').innerHTML = `
    <p class="ob-to"><b>${esc(r.name)}</b>${r.job ? `・${esc(r.job)}` : ''}${r.cv ? ` <a class="link" href="${esc(r.cv)}" target="_blank" rel="noopener">104 履歷 ↗</a>` : ''}</p>
    ${type === 'reject' && !isHire ? `<div class="ob-mode" role="radiogroup" aria-label="不邀約的方式">
      <label><input type="radio" name="ob-mode" value="send"${send ? ' checked' : ''}> 送感謝函</label>
      <label><input type="radio" name="ob-mode" value="skip"${send ? '' : ' checked'}> 只標記不邀約，不送訊息</label></div>` : ''}
    ${type === 'chat' && r.chat ? `<p class="chat-ctx"><span class="chat-from">${r.chat.from === 'us' ? '我們' : '對方'}最後說（${esc(chatWhen(r.chat.time))}）：</span>${esc(r.chat.last || '（檔案或系統訊息）')}</p>` : ''}
    ${send ? `
    <div class="grid2">
      <div class="f"><label for="ob-tpl">範本</label><select class="inp" id="ob-tpl">${opts}</select></div>
      ${type === 'chat' ? '' : `<div class="f"><label for="ob-job">職缺</label><input id="ob-job" value="${esc(v('ob-job', r.job || ''))}" maxlength="80"></div>`}
      <div class="f full"><label for="ob-text">內容 <span class="h-count" id="ob-count">${text.length}/1000</span></label><textarea id="ob-text" rows="11" maxlength="1000">${esc(text)}</textarea></div>
      ${type === 'invite' ? `
      <div class="f"><label for="ob-place">面試地點</label><input id="ob-place" value="${esc(v('ob-place', S.cfg.place))}" maxlength="120"></div>
` : ''}
    </div>
    <p class="note">${type === 'chat' ? '「排入送出」：104 小幫手約 1 分鐘內在 104 聊聊送出這段文字（那則對話在 104 會變成已讀）。' : type === 'invite' ? '邀約用 104 聊聊傳這段文字，不會出現 104 的「有意願／無意願」按鈕；應徵者按訊息裡的連結回覆有興趣或婉拒（內容沒有連結會自動補上）。' : ''}「排入送出」：104 小幫手約 1 分鐘內在 104 自動送出，還沒送出前可以在卡片上按「取消送出」。「複製並打開 104」：內容先複製好、打開這位應徵者的 104 履歷，你在 104 貼上、按確認（任何電腦都能用）。內容裡還留著 {{…}} 的地方請先改好。</p>`
    : '<p class="note">只在看板上記下「不邀約」，不會傳任何訊息給應徵者。</p>'}
    ${send && warn ? `<p class="imp-msg">${esc(warn)}</p>` : ''}
    ${OBM.err ? `<p class="imp-msg err" role="alert">${esc(OBM.err)}</p>` : ''}
    <div class="form-foot"><button class="btn" type="button" data-ob-close="1">取消</button>${send ? `<button class="btn" type="button" id="ob-manual"${is104(r.cv) ? '' : ' disabled title="這位應徵者沒有 104 履歷連結"'}>複製並打開 104</button>` : ''}<button class="btn primary" type="button" id="ob-send">${send ? '排入送出' : '標記不邀約'}</button></div>`;
}
function sendOb(manual){
  const r = OBM.row; if (!r || !canEdit()) return;
  const type = OBM.type === 'reject' ? (OBM.mode === 'skip' ? 'skip' : 'thanks') : OBM.type;
  const val = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
  const obId = rid('ob');
  // 訊息裡的線上應徵連結加上這次的代碼（apply.html?i=…）：應徵者填完資料，看板就知道是 104 上的哪一位
  // 邀約：連結換成邀約回覆頁（有興趣／婉拒的按鈕）；其他訊息：線上應徵連結帶代碼
  let text = type === 'skip' ? '' : !r.cv ? val('ob-text') : type === 'invite'
    ? val('ob-text').split(APPLY_URL).map((part, i) => i && !/^[?#\w]/.test(part) ? '\u0000' + part : part).join(APPLY_URL).split(APPLY_URL + '\u0000').join(INVITE_URL + '?i=' + obId)
    : val('ob-text').split(APPLY_URL).map((part, i) => i && !/^[?#\w]/.test(part) ? '?i=' + obId + part : part).join(APPLY_URL), job = val('ob-job') || r.job || '';
  // 邀約改用 104 聊聊送（沒有 104 的有意願／無意願按鈕）：應徵者要靠訊息裡的連結回覆，範本沒放連結就補在最後
  if (type === 'invite' && r.cv && text && !text.includes(INVITE_URL)) text += `\n\n請點下面的連結，告訴我們有沒有興趣：\n${INVITE_URL}?i=${obId}`;
  const room = ['chat', 'invite', 'message'].includes(type) && r.chat ? {id:r.chat.id, jobNo:r.chat.jobNo, pId:r.chat.pId} : null;
  const err = type === 'skip' ? '' : !text ? '請填寫內容。' : text.length > 1000 ? '內容最多 1000 字（104 的上限）。'
    : /\{\{[^}]*\}\}/.test(text) ? '內容裡還有 {{…}} 沒有改，請換成實際內容。' : type === 'invite' && !job ? '請填 104 通知職務。' : type === 'chat' && !room ? '找不到這位應徵者的 104 聊聊對話。' : '';
  if (!err && manual && !is104(r.cv)) { OBM.err = '這位應徵者沒有 104 履歷連結，不能在 104 送出。'; renderOb(false); return; }
  if (err) { OBM.err = err; renderOb(false); return; }
  const days = Math.min(14, Math.max(1, parseInt(val('ob-days'), 10) || S.cfg.replyDays));
  const how = manual && type !== 'skip' ? manualSend(text, r.cv, type) : '';   // 要在按鈕的點擊裡複製、開分頁
  const rec = {id:obId, type, status: type === 'skip' ? 'done' : how ? 'sent' : 'queued', ...(how ? {via:'manual', sentAt:Date.now(), result:'在 104 手動送出'} : {}), to:{name:r.name, job:r.job || '', cv:r.cv || '', ref:refOf(r), ...(room ? {room} : {})}, text,
    opts:{job, place: val('ob-place') || S.cfg.place, contactName: val('ob-cname') || S.cfg.contactName, contactPhone: val('ob-cphone') || S.cfg.contactPhone, replyDays: days},
    createdAt:Date.now(), createdBy:myName()};
  ST.save('outbox', rec);
  // 排入後小幫手送不出去：留在視窗裡帶著做登入步驟
  const need = how || type === 'skip' ? '' : !RN.configured ? 'setup' : RN.login === 'logged_out' ? 'login' : !rnOnline() ? 'offline' : '';
  if (need) { OBM.guide = {need, id:rec.id, name:r.name, type, cv: is104(r.cv) ? r.cv : ''}; pullFromStore(); render(); renderGuide(); return; }
  closeOb();
  pullFromStore(); render();
  toast(type === 'skip' ? `${r.name} 標記為不邀約` : how || `${OB_LABEL[type]}已排入，104 小幫手會在 104 送出`, () => { const cur = ST.get('outbox', rec.id); if (cur && (cur.status === 'queued' || cur.status === 'done' || cur.via === 'manual')) { ST.remove('outbox', rec.id); pullFromStore(); render(); } }, how ? 15000 : 0);
}
/** 半自動：內容複製到剪貼簿、打開這位應徵者的 104 應徵履歷，使用者自己在 104 貼上按確認 */
const is104 = u => /^https:\/\/vip\.104\.com\.tw\//.test(u || '');
const MANUAL_HOW = {invite:'在 104 應徵履歷按【聊聊】，貼上後送出', thanks:'在 104 按【感謝函】', message:'在 104 應徵履歷按【聊聊】，貼上後送出', chat:'在 104 打開右下角【聊聊】，找到這位應徵者的對話'};
function copyText(text){
  const ta = document.createElement('textarea');
  ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.append(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  if (!ok && navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
}
function manualSend(text, cv, type){
  copyText(text);
  window.open(cv, '_blank', 'noopener');
  return `內容已複製：${MANUAL_HOW[type] || '在 104 打開表單'}，聯絡內容按 Ctrl+V 貼上，確認通知職務後按【確認】。沒送出就按復原。`;
}
/** 排入後小幫手送不出去（沒登入 104／沒在執行／還沒設定）：編寫視窗改成一步一步的引導 */
function renderGuide(){
  const g = OBM.guide; if (!g) return;
  const when = RN.lastSeen ? new Date(RN.lastSeen).toLocaleString('zh-TW', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'}) : '';
  const head = {login:'還差一步：登入 104', offline:'還差一步：打開小幫手', setup:'還沒設定 104 小幫手'}[g.need];
  const steps = g.need === 'login' ? [
      '在<b>裝了小幫手的 Chrome</b> 打開 104 招募管理：<a class="btn sm primary" href="https://vip.104.com.tw/" target="_blank" rel="noopener">打開 104 登入頁 ↗</a>',
      '照平常的方式登入。登入頁出現「驗證您是人類」要自己勾。',
      '登入後停在 104 招募管理的頁面 <b>10 秒</b>，小幫手就會知道已經登入。',
      `小幫手約 1 分鐘內自動送出${esc(g.name)}這一筆，卡片會變成「已送出」。`]
    : g.need === 'offline' ? [
      '打開<b>裝了小幫手的那台電腦的 Chrome</b>（電腦和 Chrome 都要開著，視窗可以縮小）。',
      '確認那個 Chrome 有登入 104 招募管理：<a class="btn sm" href="https://vip.104.com.tw/" target="_blank" rel="noopener">打開 104 ↗</a>',
      `小幫手約 1 分鐘內自動送出${esc(g.name)}這一筆，卡片會變成「已送出」。${when ? `（小幫手上次連線：${esc(when)}）` : ''}`]
    : [
      '在 Chrome 裝好「起士公爵 104 小幫手」擴充功能（安裝步驟見資料夾裡的使用說明）。',
      '管理頁「104 小幫手」按「產生鑰匙」，貼到小幫手的設定頁。',
      '在那個 Chrome 登入 104 招募管理，排隊中的這一筆就會送出。'];
  $('#ob-title').textContent = head;
  $('#ob-body').innerHTML = `
    <p class="ob-to">${esc(g.name)} 的${esc(OB_LABEL[g.type] || '訊息')}<b>已排入</b>，但現在還送不出去：</p>
    <ol class="ob-guide">${steps.map(s => `<li>${s}</li>`).join('')}</ol>
    ${g.cv ? `<p class="note">急著送的話，也可以改成自己送：內容會先複製好、打開這位應徵者的 104 履歷，你在 104 貼上按確認。</p>` : ''}
    <div class="form-foot">${g.cv ? `<button class="btn" type="button" id="ob-guide-manual">改成自己送（複製並打開 104）</button>` : ''}<button class="btn primary" type="button" data-ob-close="1">知道了</button></div>`;
}
function guideManual(){
  const g = OBM.guide; if (!g) return;
  const cur = ST.get('outbox', g.id), o = normOb(cur);
  if (!o || o.status !== 'queued') { closeOb(); toast('小幫手已經在處理這一筆了，看卡片上的狀態'); return; }
  const how = manualSend(o.text, o.to.cv, o.type);
  obUpdate(o.id, {status:'sent', via:'manual', sentAt:Date.now(), result:'在 104 手動送出'});
  closeOb();
  toast(how, () => obUpdate(o.id, {status:'queued', via:'', sentAt:0, result:''}), 15000);
}
function obUpdate(id, patch){
  const cur = ST.get('outbox', id); if (!cur || !canEdit()) return;
  ST.save('outbox', Object.assign(JSON.parse(JSON.stringify(cur)), patch, {updatedAt:Date.now(), updatedBy:myName()}));
  pullFromStore(); render();
}

/* ---------- 管理頁：104 小幫手（瀏覽器擴充功能）、訊息預設值與範本、AI 篩選 ---------- */
const RK = {key:'', busy:false, msg:'', confirm:false};
const TE = {open:'', confirm:'', drafts:{}, msg:''};
const AT = {text:'', busy:false, result:null, msg:'', err:false};
function applyRunnerStatus(j){
  if (j && j.rn) Object.assign(RN, {configured:!!j.rn.configured, lastSeen:Number(j.rn.lastSeen) || 0, login:String(j.rn.login || ''), version:String(j.rn.version || ''), note:String(j.rn.note || ''), chatAt:Number(j.rn.chatAt) || 0});
  if (j && j.ai) Object.assign(AIS, {configured:!!j.ai.configured, model:String(j.ai.model || '')});
}
function rnLine(){
  const when = ms => new Date(ms).toLocaleString('zh-TW', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'});
  if (!RN.configured) return '還沒有設定：產生鑰匙，貼到 104 小幫手（瀏覽器擴充功能）的設定頁。';
  if (!RN.lastSeen) return '已產生鑰匙，程式還沒連線過。';
  const login = RN.login === 'ok' ? '已登入 104' : RN.login === 'logged_out' ? '沒有登入 104（請在裝了小幫手的瀏覽器登入）' : '104 登入狀態不明';
  return `${rnOnline() ? '執行中' : '目前沒有在執行'}・上次連線 ${when(RN.lastSeen)}・${login}${RN.note ? '・' + RN.note : ''}`;
}
function obAdminHTML(){
  const c = S.cfg, q = (id, label, val, attrs) => `<div class="f"><label for="${id}">${label}</label><input id="${id}" class="ob-cfg" value="${esc(val)}" ${attrs || ''}></div>`;
  const tpls = S.tpl.map(t => {
    const id = esc(t.id), d = TE.drafts[t.id] || {}, v = k => d[k] != null ? d[k] : t[k];
    const btns = TE.confirm === t.id
      ? `<span class="confirm-q" style="width:auto">確定刪除「${esc(t.title)}」？</span><button class="btn sm danger-solid" type="button" data-u="te-del-yes" data-id="${id}">刪除</button><button class="btn sm ghost" type="button" data-u="te-cancel">取消</button>`
      : `<button class="btn sm primary" type="button" data-u="te-save" data-id="${id}">儲存</button><button class="btn sm ghost danger" type="button" data-u="te-del" data-id="${id}">刪除</button>`;
    return `<details class="tpl-ed" data-tpl="${id}"${TE.open === t.id ? ' open' : ''}><summary><b>${esc(t.title)}</b><span class="muted">${esc((TPL_KINDS.find(k => k[0] === t.kind) || [, ''])[1])}・${t.text.length} 字</span></summary>
      <div class="job-ed-in">
        <div class="grid2"><div class="f"><label for="te-title-${id}">名稱</label><input id="te-title-${id}" data-te="title" data-id="${id}" value="${esc(v('title'))}" maxlength="40"></div>
        <div class="f"><label for="te-kind-${id}">用在</label><select class="inp" id="te-kind-${id}" data-te="kind" data-id="${id}">${TPL_KINDS.map(([k, l]) => `<option value="${k}"${v('kind') === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div>
        <div class="f"><label for="te-text-${id}">內容（可用 {{職缺}} {{姓名}} {{面試地點}} {{應徵連結}} {{公司名稱}}；錄取通知另有 {{報到日期}} {{報到時間}} {{回覆連結}}；面試前一天提醒另有 {{面試日期}} {{面試時間}} {{回覆連結}}；Offer 寄出後的聊聊通知另有 {{Email}} {{報到日期}} {{報到時間}} {{回覆連結}}）</label><textarea id="te-text-${id}" data-te="text" data-id="${id}" rows="10" maxlength="1000">${esc(v('text'))}</textarea></div>
        <div class="fl-row">${btns}</div>
      </div></details>`;
  }).join('');
  const r = AT.result;
  return `<section class="ov-card" aria-labelledby="ob-h"><header class="ov-h"><h2 id="ob-h">104 自動送出・訊息範本・AI 篩選</h2></header>
    <h3 class="fm-h">104 小幫手（瀏覽器擴充功能）</h3>
    <p>${esc(rnLine())}</p>
    ${RK.key ? `<div class="mn-path"><code>${esc(RK.key)}</code><button class="btn sm ghost" type="button" data-copy="${esc(RK.key)}">複製</button></div><p class="muted">鑰匙只顯示這一次：貼到 104 小幫手的設定頁（點小幫手圖示 →「設定」）。</p>` : ''}
    <div class="fl-row">${RK.confirm
      ? '<span class="confirm-q" style="width:auto">換新鑰匙後，舊鑰匙馬上失效，每個裝了小幫手的瀏覽器都要改貼新的。確定？</span><button class="btn sm danger-solid" type="button" data-u="rk-new-yes">換新鑰匙</button><button class="btn sm ghost" type="button" data-u="rk-cancel">不要</button>'
      : `<button class="btn sm" type="button" data-u="rk-new"${RK.busy ? ' disabled' : ''}>${RN.configured ? '換新鑰匙' : '產生鑰匙'}</button>`}</div>
    ${RK.msg ? `<p class="imp-msg" role="status">${esc(RK.msg)}</p>` : ''}
    <h3 class="fm-h">邀約預設值</h3>
    <div class="grid2">${q('cfg-company', '公司名稱', c.company, 'maxlength="40"')}${q('cfg-place', '面試地點', c.place, 'maxlength="120"')}${q('cfg-cname', '聯絡窗口', c.contactName, 'maxlength="40"')}${q('cfg-cphone', '聯絡電話', c.contactPhone, 'maxlength="40"')}${q('cfg-days', '回覆期限（天內）', String(c.replyDays), 'type="number" min="1" max="14"')}</div>
    <h3 class="fm-h">報到預設值 <span class="h-count">「傳報到連結」會帶入</span></h3>
    <div class="grid2">${q('cfg-rtime', '報到時間', c.reportTime, 'maxlength="20" placeholder="例如：09:00"')}${q('cfg-rplace', '報到地點（空白＝面試地點）', c.reportPlace, 'maxlength="120"')}${q('cfg-rnote', '報到提醒', c.reportNote, 'maxlength="300" placeholder="例如：請攜帶印章、穿著輕便服裝"')}</div>
    <h3 class="fm-h">應徵者回覆邀約後 <span class="h-count">邀約連結的「有興趣／婉拒」</span></h3>
    <p class="muted">邀約用 104 聊聊傳，應徵者按訊息裡的連結回覆；以前用 104「詢問意願」送的邀約，按 104 的按鈕也算（小幫手約 1 分鐘內讀到）。看板照下面的設定自動處理（每次邀約只送一次），要送的文字在下面「訊息範本」修改。</p>
    <label class="chk"><input type="checkbox" id="cfg-auto-yes" class="ob-cfg"${c.autoYes ? ' checked' : ''}> 按「我有興趣」：移到「已約面試」等選時段，並用 104 聊聊自動傳「有興趣後的回覆（自動）」</label>
    <label class="chk"><input type="checkbox" id="cfg-auto-no" class="ob-cfg"${c.autoNo ? ' checked' : ''}> 按「婉拒」：移到「婉拒或取消」，並自動送「婉拒邀約後的感謝函（自動）」（104 感謝函）</label>
    <label class="chk"><input type="checkbox" id="cfg-auto-remind" class="ob-cfg"${c.autoRemind ? ' checked' : ''}> 面試前一天 10 點後自動傳「面試前一天提醒（自動）」，附「會準時到／要改時間／不來了」按鈕</label>
    ${REPLY_TPLS.some(t => !S.tpl.some(x => x.id === t.id)) ? '<div class="fl-row"><span class="muted">自動回覆的範本還沒建立完整（沒建立時會用預設文字）。</span><button class="btn sm" type="button" data-u="reply-tpl-make">建立範本，讓我修改文字</button></div>' : ''}
    <h3 class="fm-h">訊息範本 <button class="btn sm" type="button" data-u="te-add">＋ 新增範本</button></h3>
    ${tpls || '<p class="rt-empty">還沒有範本。</p>'}
    ${TE.msg ? `<p class="imp-msg" role="status">${esc(TE.msg)}</p>` : ''}
    <h3 class="fm-h">AI 篩選履歷（Claude）</h3>
    <p class="${AIS.configured ? '' : 'muted'}">${AIS.configured === null ? '讀取中…' : AIS.configured ? `已設定 Claude API 金鑰（型號 ${esc(AIS.model)}）。` : '還沒設定金鑰：打開 Apps Script 專案「人事工作看板_雲端後端」→ 左側齒輪「專案設定」→「指令碼屬性」→ 新增屬性 ANTHROPIC_API_KEY，值貼上 Anthropic 的 API 金鑰 → 儲存。'}</p>
    <div class="f"><label for="at-text">貼一段履歷內容試評分（不會存起來）</label><textarea id="at-text" rows="5" maxlength="20000">${esc(AT.text)}</textarea></div>
    <div class="fl-row"><button class="btn sm" type="button" data-u="ai-test"${AT.busy ? ' disabled' : ''}>${AT.busy ? '評分中…' : '試評分'}</button></div>
    ${AT.msg ? `<p class="imp-msg${AT.err ? ' err' : ''}" role="status">${esc(AT.msg)}</p>` : ''}
    ${r ? `<dl class="fd"><dt>分級</dt><dd>${esc(r.tier)}・${esc(r.score)} 分</dd><dt>對應職缺</dt><dd>${esc(r.matched_job)}（履歷寫：${esc(r.applied_job)}）</dd><dt>履歷重點</dt><dd>${esc(r.summary)}</dd><dt>理由</dt><dd>${esc(r.reason)}</dd><dt>用量</dt><dd>${esc(`${r.model}・輸入 ${r.usage.input} + 快取 ${r.usage.cacheRead}・輸出 ${r.usage.output} tokens`)}</dd></dl>` : ''}
  </section>`;
}
function saveCfg(){
  if (!canEdit()) return;
  const g = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
  const cur = ST.get('tpl', '_cfg');
  const next = Object.assign(cur ? JSON.parse(JSON.stringify(cur)) : {id:'_cfg'}, {company:g('cfg-company') || '起士公爵', place:g('cfg-place'), contactName:g('cfg-cname'), contactPhone:g('cfg-cphone'),
    replyDays: Math.min(14, Math.max(1, parseInt(g('cfg-days'), 10) || 3)), reportTime:g('cfg-rtime'), reportPlace:g('cfg-rplace'), reportNote:g('cfg-rnote'),
    autoYes: !!(document.getElementById('cfg-auto-yes') || {}).checked, autoNo: !!(document.getElementById('cfg-auto-no') || {}).checked, autoRemind: !!(document.getElementById('cfg-auto-remind') || {}).checked, updatedAt:Date.now(), updatedBy:myName()});
  ST.save('tpl', next);
}

/* ---------- 職缺條件（管理員編輯；打到一半的內容存在 JE.drafts，畫面重畫不會不見） ---------- */
const JE = {open:'', confirm:'', drafts:{}, msg:'', msgErr:false};
function jobsSectionHTML(){
  const rows = S.jobs.map(j => {
    const id = esc(j.id), d = JE.drafts[j.id] || {}, v = k => d[k] != null ? d[k] : j[k];
    const n = parseJob(j.text).filter(s => !s.warn).reduce((a, s) => a + s.items.length, 0);
    const btns = JE.confirm === j.id
      ? `<span class="confirm-q" style="width:auto">確定刪除「${esc(j.title)}」？面試時勾過的紀錄會留著，但不會再顯示。</span><button class="btn sm danger-solid" type="button" data-j="del-yes" data-id="${id}">刪除</button><button class="btn sm ghost" type="button" data-j="cancel">取消</button>`
      : `<button class="btn sm primary" type="button" data-j="save" data-id="${id}">儲存</button><button class="btn sm ghost danger" type="button" data-j="del" data-id="${id}">刪除</button>${JE.drafts[j.id] ? '<span class="muted">有還沒儲存的修改</span>' : ''}`;
    return `<details class="job-ed" data-job="${id}"${JE.open === j.id ? ' open' : ''}><summary><b>${esc(j.title)}</b><span class="muted">關鍵字：${esc(j.keys || '（未設定）')}・${n} 項條件</span></summary>
      <div class="job-ed-in">
        <div class="f"><label for="je-title-${id}">職缺名稱</label><input id="je-title-${id}" data-je="title" data-id="${id}" value="${esc(v('title'))}" maxlength="60"></div>
        <div class="f"><label for="je-keys-${id}">應徵職位裡有這些字就套用（逗號分開）</label><input id="je-keys-${id}" data-je="keys" data-id="${id}" value="${esc(v('keys'))}" maxlength="200"></div>
        <div class="f"><label for="je-text-${id}">條件：「#」開頭是段落標題，「-」開頭是一項條件，其他文字是說明；段落名稱有「不符合」的只提醒、不勾選</label><textarea id="je-text-${id}" data-je="text" data-id="${id}" rows="12" maxlength="8000">${esc(v('text'))}</textarea></div>
        <div class="fl-row">${btns}</div>
      </div></details>`;
  }).join('');
  return `<section class="ov-card" aria-labelledby="jb-h"><header class="ov-h"><h2 id="jb-h">職缺條件（面試對照用）</h2><span class="sp"></span><button class="btn" type="button" data-j="add">＋ 新增職缺</button></header>
    <p class="muted">面試時，抽屜裡會依應徵職位顯示對應職缺的條件，面試官逐項勾選符合的項目。條件存在雲端資料，只有名單內的人看得到，不在公開的網站檔案裡。</p>
    ${rows || '<p class="rt-empty">還沒有職缺條件。按「＋ 新增職缺」。</p>'}
    ${JE.msg ? `<p class="imp-msg${JE.msgErr ? ' err' : ''}" role="status">${esc(JE.msg)}</p>` : ''}
  </section>`;
}

/* ---------- 履歷篩選條件（v115，2026-12-15 使用者：「履歷篩選可以把條件列讓人事自己調整」；雲端後端第 48 版） ----------
 * v116（2026-12-16 使用者：「我要做在招募頁」）：從管理頁搬到招募頁工具列「篩選條件」（跟「面試時段」一樣跳出視窗 #rsm），
 *   有「人事資料編輯」權限的人都能用（雲端後端第 49 版；第 48 版只有管理員讀得到條件）。
 * hr@ 的履歷篩選程式送來的履歷，雲端後端照這裡的條件找關鍵字評分（免費，不用 AI）。條件存在資料類別 rsrules（一個職缺一筆＋_cfg 分數門檻），
 * 不在公開的網站檔案裡。還沒存過時顯示雲端後端原本的條件（rsRules）；第一次儲存職缺會把全部職缺一起存（雲端後端只要存過職缺就只用存的）。
 * 加減分方式（每命中一個加幾分、最多幾分）只顯示，不能改。改了只影響之後收到的履歷，已經評過的不會重算（履歷全文沒有存）。 */
const RS = {info:null, loading:false, err:'', old:false, open:'', drafts:{}, cfg:null, confirm:'', msg:'', msgErr:false, t:{job:'', age:'', text:'', busy:false, res:null, err:''}};
const RS_LIST_KEYS = ['required', 'professional', 'bonus', 'certificates', 'computer', 'cooperation', 'traits', 'penalties', 'hardRejects'];
const rsSplit = v => { const out = []; (Array.isArray(v) ? v : String(v == null ? '' : v).split(/[,，、;；\n]/)).forEach(x => { x = String(x).replace(/\s+/g, ' ').trim().slice(0, 40); if (x && !out.includes(x) && out.length < 80) out.push(x); }); return out; };
const rsAge = v => { const n = Math.round(Number(v)); return v !== '' && v != null && n >= 14 && n <= 90 ? n : null; };
const rsSaved = () => ST.list('rsrules').filter(x => x && x.id !== '_cfg' && x.title).sort((a, b) => (Number(a.n) || 0) - (Number(b.n) || 0));
/** 畫面上的職缺（存過用存的，沒存過用雲端後端原本的） */
const rsBase = () => { const s = rsSaved(); return s.length ? s : (RS.info && RS.info.rules) || []; };
function rsCfgNow(){
  const c = ST.get('rsrules', '_cfg'), d = (RS.info && RS.info.cfg) || {recommend:80, evaluate:60};
  return {recommend: c && c.recommend ? Number(c.recommend) : d.recommend, evaluate: c && c.evaluate != null ? Number(c.evaluate) : d.evaluate};
}
/** 一個職缺（含還沒存的修改）→ 要存的樣子 */
function rsClean(r){
  const o = {id:r.id, n:Number(r.n) || 0, title:String(r.title || '').trim().slice(0, 60), keys:rsSplit(r.keys), minAge:rsAge(r.minAge), maxAge:rsAge(r.maxAge), reviewAge:rsAge(r.reviewAge)};
  for (const k of RS_LIST_KEYS) o[k] = rsSplit(r[k]);
  return o;
}
const rsWithDraft = r => Object.assign({}, r, RS.drafts[r.id] || {});
function rsCheck(o){
  if (!o.title) return '職缺名稱不能空白';
  if (o.minAge && o.maxAge && o.minAge > o.maxAge) return '最低年齡比最高年齡大';
  return '';
}
function rsLoad(){
  if (RS.loading) return;
  RS.loading = true; RS.err = '';
  AU.api('rsRules').then(j => { RS.info = j; RS.old = false; }, e => {
    if (e.code === 'unknown_action') RS.old = true;
    else RS.err = e.code === 'forbidden' && !isAdmin() ? '雲端後端要更新到第 49 版，有「人事資料編輯」權限的人才能用（現在只有管理員可以）。' : e.message;
  }).then(() => { RS.loading = false; rsRender(); });
}
function rsJobHTML(r, groups){
  const id = esc(r.id), d = RS.drafts[r.id] || {}, v = k => { const x = d[k] != null ? d[k] : r[k]; return Array.isArray(x) ? x.join('、') : x == null ? '' : String(x); };
  const keys = rsSplit(v('keys')), n = RS_LIST_KEYS.reduce((a, k) => a + rsSplit(v(k)).length, 0);
  const inp = (k, label, extra) => `<div class="f"><label for="rs-${k}-${id}">${label}</label><input id="rs-${k}-${id}" data-rsf="${k}" data-id="${id}" value="${esc(v(k))}"${extra || ' maxlength="400"'}></div>`;
  const area = (k, label, hint) => `<div class="f"><label for="rs-${k}-${id}">${label}${hint ? `<span class="rs-w">${hint}</span>` : ''}</label><textarea id="rs-${k}-${id}" data-rsf="${k}" data-id="${id}" rows="2" maxlength="3000">${esc(v(k))}</textarea></div>`;
  const num = (k, label) => inp(k, label, ' type="number" min="14" max="90" inputmode="numeric"');
  const btns = RS.confirm === r.id
    ? `<span class="confirm-q" style="width:auto">確定刪除「${esc(r.title)}」？</span><button class="btn sm danger-solid" type="button" data-rs="del-yes" data-id="${id}">刪除</button><button class="btn sm ghost" type="button" data-rs="cancel">取消</button>`
    : `<button class="btn sm primary" type="button" data-rs="save" data-id="${id}">儲存</button><button class="btn sm ghost danger" type="button" data-rs="del" data-id="${id}">刪除</button>${RS.drafts[r.id] ? '<span class="muted">有還沒儲存的修改</span>' : ''}`;
  return `<details class="job-ed rs-ed" data-rs-job="${id}"${RS.open === r.id ? ' open' : ''}><summary><b>${esc(v('title') || '（沒有名稱）')}</b><span class="muted">應徵職稱有：${esc(keys.slice(0, 4).join('、') || v('title'))}${keys.length > 4 ? ` 等 ${keys.length} 個` : ''}・${n} 個條件字</span></summary>
    <div class="job-ed-in">
      ${inp('title', '職缺名稱', ' maxlength="60"')}
      ${inp('keys', '應徵職稱有這些字，就用這個職缺評分（用頓號或逗號分開）')}
      <div class="rs-ages">${num('minAge', '最低年齡')}${num('maxAge', '最高年齡')}${num('reviewAge', '幾歲以上改「可評估」')}</div>
      <p class="muted rs-note">年齡空白＝不限；不在範圍內直接「不推薦」。「幾歲以上改可評估」是給主管職用的，分數再高也要人工確認。</p>
      ${groups.map(g => area(g.k, g.label, `每個 +${g.per} 分，最多 +${g.max}`)).join('')}
      ${area('penalties', '扣分的字', `每個 −${(RS.info.pen || {}).per || 6} 分，最多 −${(RS.info.pen || {}).max || 18}，例如短期、暑期`)}
      ${area('hardRejects', '一出現就「不推薦」', '例如無法排班、不能久站')}
      <div class="fl-row">${btns}</div>
    </div></details>`;
}
function rsTestHTML(){
  const t = RS.t, r = t.res;
  return `<h3 class="fm-h">試評分</h3>
    <p class="muted">用畫面上的條件（含還沒儲存的修改）評一份履歷，不會存起來。</p>
    <div class="rs-ages rs-test-in"><div class="f"><label for="rs-t-job">應徵職缺（照 104 上寫的）</label><input id="rs-t-job" class="rs-test" data-rst="job" value="${esc(t.job)}" maxlength="80"></div>
      <div class="f"><label for="rs-t-age">年齡</label><input id="rs-t-age" class="rs-test" data-rst="age" type="number" min="14" max="90" inputmode="numeric" value="${esc(t.age)}"></div></div>
    <div class="f"><label for="rs-t-text">履歷內容（貼上自傳、經歷）</label><textarea id="rs-t-text" class="rs-test" data-rst="text" rows="5" maxlength="20000">${esc(t.text)}</textarea></div>
    <div class="fl-row"><button class="btn sm" type="button" data-rs="test"${t.busy ? ' disabled' : ''}>${t.busy ? '評分中…' : '試評分'}</button></div>
    ${t.err ? `<p class="imp-msg err" role="status">${esc(t.err)}</p>` : ''}
    ${r ? `<dl class="fd rs-res" role="status"><dt>分級</dt><dd><b>${esc(r.tier)}</b>・${esc(r.score)} 分（推薦面試 ${esc(r.cfg.recommend)} 分以上、可評估 ${esc(r.cfg.evaluate)} 分以上）</dd><dt>套用職缺</dt><dd>${esc(r.rule || '對不上任何職缺（一般評分）')}</dd>
      <dt>命中</dt><dd>${esc((r.labels || []).join('；') || '沒有')}</dd>${(r.pen || []).length ? `<dt>扣分的字</dt><dd>${esc(r.pen.join('、'))}</dd>` : ''}${(r.hard || []).length ? `<dt>不推薦的字</dt><dd>${esc(r.hard.join('、'))}</dd>` : ''}<dt>理由</dt><dd>${esc(r.why)}</dd></dl>` : ''}`;
}
function rsBodyHTML(){
  const head = `<p class="muted">hr@ 信箱收到的 104 履歷，看板照這裡的條件自動評分（找履歷裡有沒有這些字，不用 AI）。改了只影響之後收到的履歷，已經評過的不會重算。條件存在雲端，不在公開的網站檔案裡。</p>`;
  if (RS.old) return head + '<p class="imp-msg err">雲端後端還是舊版：要更新到第 48 版，才能在這裡調整履歷篩選條件。</p>';
  if (!RS.info) return head + (RS.err ? `<p class="imp-msg err">讀不到條件：${esc(RS.err)}</p><div class="fl-row"><button class="btn sm" type="button" data-rs="reload">重試</button></div>` : '<p class="rt-empty">讀取中…</p>');
  const groups = RS.info.groups || [], cfg = RS.cfg || rsCfgNow(), saved = rsSaved().length > 0;
  const reset = !saved ? '<p class="muted">現在用的是原本的條件；任何一個職缺按「儲存」以後，就改用這裡的條件。</p>'
    : RS.confirm === '_reset' ? `<div class="fl-row"><span class="confirm-q" style="width:auto">確定還原成原本的條件？這裡改過的職缺條件都會刪掉。</span><button class="btn sm danger-solid" type="button" data-rs="reset-yes">還原</button><button class="btn sm ghost" type="button" data-rs="cancel">取消</button></div>`
    : '<div class="fl-row"><button class="btn sm ghost" type="button" data-rs="reset">還原成原本的條件</button></div>';
  return head + `
    <h3 class="fm-h">分數門檻</h3>
    <p class="muted">每份履歷從 ${esc(RS.info.base || 42)} 分開始，找到下面的條件字就加分（每一類有上限），有扣分的字就扣分。</p>
    <div class="rs-ages rs-cfg"><div class="f"><label for="rs-rec">推薦面試：幾分以上</label><input id="rs-rec" class="rs-cfg-in" data-rsc="recommend" type="number" min="1" max="100" inputmode="numeric" value="${esc(cfg.recommend)}"></div>
      <div class="f"><label for="rs-eva">可評估：幾分以上（更低是不推薦）</label><input id="rs-eva" class="rs-cfg-in" data-rsc="evaluate" type="number" min="0" max="100" inputmode="numeric" value="${esc(cfg.evaluate)}"></div>
      <div class="f rs-cfg-b"><button class="btn sm" type="button" data-rs="cfg-save">儲存門檻</button></div></div>
    <div class="rs-h"><h3 class="fm-h">各職缺的條件</h3><button class="btn sm" type="button" data-rs="add">＋ 新增職缺</button></div>
    <p class="muted">應徵職稱比對：看哪個職缺的「應徵職稱」字最長、出現在 104 的應徵職缺裡，就用那個職缺；都對不上用一般評分。</p>
    <div class="rs-list">${rsBase().map(r => rsJobHTML(r, groups)).join('') || '<p class="rt-empty">還沒有職缺。</p>'}</div>
    ${reset}
    ${RS.msg ? `<p class="imp-msg${RS.msgErr ? ' err' : ''}" role="status">${esc(RS.msg)}</p>` : ''}
    ${rsTestHTML()}`;
}
function rsRender(){ const root = $('#rs-body'); if (root && !$('#rsm').hidden) root.innerHTML = rsBodyHTML(); }
function openRs(){
  if (!canEdit()) return;
  RS.msg = ''; RS.confirm = '';
  $('#rsm').hidden = false; document.documentElement.classList.add('lock');
  if (!RS.info || RS.old || RS.err) { RS.old = false; RS.err = ''; rsLoad(); }
  rsRender();
}
function closeRs(){
  if (Object.keys(RS.drafts).length) toast('有還沒儲存的修改，再打開「篩選條件」還在');
  $('#rsm').hidden = true; if ($('#drawer').hidden) document.documentElement.classList.remove('lock');
}
function rsSay(m, err){ RS.msg = m; RS.msgErr = !!err; }
function rsSaveJob(id){
  const base = rsBase(), r = base.find(x => x.id === id);
  if (!r) return;
  const item = rsClean(rsWithDraft(r)), bad = rsCheck(item);
  if (bad) { rsSay(bad, true); rsRender(); return; }
  if (rsSaved().length) ST.save('rsrules', item);
  else ST.saveMany('rsrules', base.map(x => x.id === id ? item : rsClean(x)));   // 第一次存：全部職缺一起存
  delete RS.drafts[id];
  rsSay(`已儲存「${item.title}」，之後收到的履歷照新條件評分。`);
  rsRender();
}
function rsAction(b){
  const a = b.dataset.rs, id = b.dataset.id;
  if (a !== 'test') rsSay('');
  if (a === 'reload') { RS.err = ''; rsLoad(); }
  else if (a === 'save') rsSaveJob(id);
  else if (a === 'del') RS.confirm = id;
  else if (a === 'cancel') RS.confirm = '';
  else if (a === 'del-yes') {
    const base = rsBase(), r = base.find(x => x.id === id);
    RS.confirm = '';
    if (r && base.length <= 1) rsSay('至少要留一個職缺；要回到原本的條件請按「還原成原本的條件」。', true);
    else if (r) {
      if (rsSaved().length) ST.remove('rsrules', id);
      else ST.saveMany('rsrules', base.filter(x => x.id !== id).map(rsClean));
      delete RS.drafts[id];
      rsSay(`已刪除「${r.title}」。`);
    }
  } else if (a === 'add') {
    const base = rsBase(), nid = 'r-' + Date.now().toString(36), n = base.reduce((m, x) => Math.max(m, Number(x.n) || 0), 0) + 1;
    const item = rsClean({id:nid, n, title:'新職缺'});
    if (rsSaved().length) ST.save('rsrules', item); else ST.saveMany('rsrules', base.map(rsClean).concat([item]));
    RS.open = nid;
    rsSay('已新增「新職缺」：改名稱、應徵職稱和條件後按「儲存」。');
    setTimeout(() => { const el = document.getElementById('rs-title-' + nid); if (el) { el.focus(); el.select(); } }, 0);
  } else if (a === 'cfg-save') {
    const c = RS.cfg || rsCfgNow(), rec = Math.round(Number(c.recommend)), eva = Math.round(Number(c.evaluate));
    if (!(rec >= 1 && rec <= 100) || !(eva >= 0 && eva <= 100)) rsSay('門檻要填 0～100 的分數。', true);
    else if (eva > rec) rsSay('「可評估」的分數不能比「推薦面試」高。', true);
    else { ST.save('rsrules', {id:'_cfg', recommend:rec, evaluate:eva}); RS.cfg = null; rsSay(`已儲存：推薦面試 ${rec} 分以上、可評估 ${eva} 分以上。`); }
  } else if (a === 'reset') RS.confirm = '_reset';
  else if (a === 'reset-yes') {
    RS.confirm = ''; RS.drafts = {}; RS.cfg = null;
    ST.removeMany('rsrules', ST.list('rsrules').map(x => x.id));
    RS.info = null; RS.loading = true;   // 先把刪除傳上雲端，再讀雲端後端原本的條件
    Promise.resolve(ST.syncNow ? ST.syncNow() : null).catch(() => {}).then(() => { RS.loading = false; rsLoad(); });
    rsSay('已還原成原本的條件。');
  } else if (a === 'test') { rsTest(); return; }
  rsRender();
}
async function rsTest(){
  const t = RS.t;
  if (!t.text.trim() && !t.job.trim()) { t.err = '請貼履歷內容或填應徵職缺。'; t.res = null; rsRender(); return; }
  const c = RS.cfg || rsCfgNow();
  const rules = rsBase().map(r => rsClean(rsWithDraft(r))).concat([{id:'_cfg', recommend:Number(c.recommend), evaluate:Number(c.evaluate)}]);
  t.busy = true; t.err = ''; t.res = null; rsRender();
  try { t.res = await AU.api('rsTest', {job:t.job, text:t.text, age:t.age, rules}); }
  catch (e) { t.err = e.code === 'unknown_action' ? '雲端後端還是舊版：要更新到第 48 版才能試評分。' : e.message; }
  t.busy = false; rsRender();
}

/* ---------- 招募流程：連結「履歷篩選」試算表（只讀） ---------- */
const RC = {configured:null, url:'', name:'', lastSync:0, lastError:'', counts:{}, missing:[], shareTo:'', frozen:0, rs:{lastMail:0, lastAdd:0}, draft:null, busy:false, msg:'', msgErr:false, confirmUnlink:false, confirmFreeze:false};
function applyRecruitStatus(j){
  if (!j || typeof j !== 'object') return;
  RC.configured = !!j.configured;
  if (typeof j.url === 'string') RC.url = j.url;
  RC.name = typeof j.name === 'string' ? j.name : RC.name;
  RC.lastSync = j.lastSync || 0; RC.lastError = j.lastError || '';
  RC.counts = obj(j.counts); RC.missing = Array.isArray(j.missing) ? j.missing.filter(x => typeof x === 'string') : [];
  if (j.shareTo) RC.shareTo = j.shareTo;
  RC.frozen = Number(j.frozen) || 0;
  const rs = obj(j.rs); RC.rs = {lastMail: Number(rs.lastMail) || 0, lastAdd: Number(rs.lastAdd) || 0};
}
function recruitSectionHTML(){
  const when = ms => ms ? new Date(ms).toLocaleString('zh-TW', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'}) : '還沒有';
  const c = RC.counts, rs = RC.rs, stale = rs.lastMail && Date.now() - rs.lastMail > 30 * 60000;
  const intake = !FS.loaded ? '讀取中…'
    : rs.lastMail ? `hr@ 的履歷篩選程式上次送來 ${when(rs.lastMail)}・上次收進新履歷 ${when(rs.lastAdd)}`
    : '還沒收到 hr@ 履歷篩選程式送來的履歷。';
  const sheet = RC.configured ? `還在讀舊「${RC.name || '履歷篩選'}」試算表（試算表裡的邀約、面試結果）・上次同步 ${when(RC.lastSync)}${RC.lastSync ? `（篩選名單 ${c.screen | 0}、面試邀約 ${c.invite | 0}、面試結果 ${c.result | 0} 筆）` : ''}`
    : RC.frozen ? `舊「履歷篩選」試算表已在 ${when(RC.frozen)} 停用；之前讀到的資料留著，照日期慢慢不顯示。`
    : '沒有連結舊「履歷篩選」試算表。';
  const url = RC.draft != null ? RC.draft : RC.url;
  const linkRow = `<div class="fl-row">
      <input class="inp" id="rc-url" type="url" value="${esc(url)}" placeholder="https://docs.google.com/spreadsheets/d/…" aria-label="履歷篩選試算表網址">
      <button class="btn${RC.configured ? ' primary' : ''}" type="button" data-u="rc-link"${RC.busy ? ' disabled' : ''}>${RC.configured || RC.frozen ? '重新連結' : '連結'}</button>
    </div>`;
  const btns = !RC.configured ? '' : RC.confirmFreeze
    ? '<span class="confirm-q" style="width:auto">確定停用舊試算表？之後不再讀它，已讀到的資料留著；邀約、面試、錄取都在看板操作。</span><button class="btn sm danger-solid" type="button" data-u="rc-freeze-yes">停用</button><button class="btn sm ghost" type="button" data-u="rc-cancel">不要</button>'
    : RC.confirmUnlink
    ? '<span class="confirm-q" style="width:auto">確定取消連結？「招募」頁前三欄會清空（看板收到的履歷也一起清掉），試算表不受影響。</span><button class="btn sm danger-solid" type="button" data-u="rc-unlink-yes">取消連結</button><button class="btn sm ghost" type="button" data-u="rc-cancel">不要</button>'
    : `<button class="btn sm" type="button" data-u="rc-sync"${RC.busy ? ' disabled' : ''}>立即同步</button><button class="btn sm primary" type="button" data-u="rc-freeze"${RC.busy ? ' disabled' : ''}>停用試算表（保留資料）</button><button class="btn sm ghost danger" type="button" data-u="rc-unlink">取消連結</button>`;
  return `<section class="ov-card" aria-labelledby="rc-h"><header class="ov-h"><h2 id="rc-h">招募流程（履歷收件）</h2></header>
    <p class="muted">104 應徵履歷由 hr@ 的「履歷篩選」程式每 5 分鐘撈 hr@ 信箱、直接送進看板，看板用「職缺條件」的關鍵字規則評分、分級，出現在「招募」頁的「履歷篩選」。邀約、不邀約、面試、錄取、Offer、報到都在看板操作（104 訊息由 104 小幫手送出）。</p>
    <p>${esc(intake)}</p>
    ${stale ? '<p class="imp-msg err">hr@ 的履歷篩選程式超過 30 分鐘沒有送履歷來：請用 hr@ 打開「履歷篩選」試算表的 Apps Script，看「觸發條件」裡的 runFiveMinuteScreening 和「執行項目」有沒有失敗。</p>' : ''}
    <h3 class="fm-h">舊「履歷篩選」試算表</h3>
    <p class="muted">${esc(sheet)}</p>
    ${RC.missing.length && RC.configured ? `<p class="imp-msg">試算表裡找不到這些工作表，對應的欄位會是空的：${esc(RC.missing.join('、'))}</p>` : ''}
    ${RC.lastError && RC.configured ? `<p class="imp-msg err">上次同步失敗：${esc(RC.lastError)}</p>` : ''}
    ${RC.configured ? '' : `<details class="rc-relink"><summary>重新連結舊試算表</summary><p class="muted">要先用擁有試算表的帳號，把試算表共用給 <b>${esc(RC.shareTo || FS.shareTo || '管理員的 Gmail')}</b>（檢視者）。</p>${linkRow}</details>`}
    ${RC.msg ? `<p class="imp-msg${RC.msgErr ? ' err' : ''}" role="status">${esc(RC.msg)}</p>` : ''}
    ${btns ? `<div class="fl-row">${btns}</div>` : ''}
  </section>`;
}
async function recruitAdmin(action, payload, okMsg){
  RC.busy = true; RC.msg = action === 'recruitLink' ? '連結中，第一次讀取試算表要幾秒鐘…' : '處理中…'; RC.msgErr = false; renderUsers();
  try {
    const j = await AU.api(action, payload || {});
    if (action === 'formSync') { applyFormStatus(j); } else applyRecruitStatus(j);
    const st = action === 'formSync' ? j.rc : j;
    RC.draft = null; RC.confirmUnlink = false; RC.confirmFreeze = false;
    RC.msg = okMsg(st || {}); RC.msgErr = !!(st && st.lastError);
    ST.syncNow();
  } catch (e) { RC.msg = e.message; RC.msgErr = true; }
  RC.busy = false; renderUsers();
}

/* ---------- 人事資料表自動匯入（管理員連結雲端硬碟資料夾） ---------- */
const FS = {configured:null, url:'', sheetName:'', mode:'', lastSync:0, lastError:'', days:30, shareTo:'', draft:null, draftDays:null, busy:false, msg:'', msgErr:false, confirmUnlink:false, loaded:false};
let formSyncAt = 0;
function applyFormStatus(j){
  if (!j || typeof j !== 'object') return;
  FS.configured = !!j.configured;
  FS.lastSync = j.lastSync || 0; FS.lastError = j.lastError || ''; FS.sheetName = j.sheetName || ''; FS.mode = j.mode || '';
  if (typeof j.days === 'number') FS.days = j.days;
  if (typeof j.url === 'string') FS.url = j.url;
  if (j.shareTo) FS.shareTo = j.shareTo;
  if (j.rc) applyRecruitStatus(j.rc);
  if (j.mc) applyManualStatus(j.mc);
  applyRunnerStatus(j);
  FS.loaded = true;
}
async function formSync(force){
  if (!AU || !AU.user() || navigator.onLine === false) return;
  if (!force && Date.now() - formSyncAt < 60000) return;
  formSyncAt = Date.now();
  try {
    const j = await AU.api('formSync', force ? {force:true} : {});
    applyFormStatus(j);
    if (j.added) { toast(`人事資料表有 ${j.added} 筆新資料，已加入「面試」`); ST.syncNow(); }
    else if (j.updated || (j.rc && j.rc.changed) || (j.mc && j.mc.changed)) ST.syncNow();
    if (S.view === 'users') renderUsers();
    else if (S.view === 'recruit') { renderToolbar(); renderChat(); }   // 小幫手狀態、聊聊檢查時間跟著更新
  } catch (e) { /* 同步失敗不打擾使用者，下次再試 */ }
}
async function loadFormStatus(){
  FS.loading = true;
  try {
    const j = await AU.api('formSync', {});
    applyFormStatus(j);
    if (j.added) { toast(`人事資料表有 ${j.added} 筆新資料，已加入「面試」`); ST.syncNow(); }
    else if ((j.rc && j.rc.changed) || (j.mc && j.mc.changed)) ST.syncNow();
  } catch (e) { FS.msg = e.message; FS.msgErr = true; }
  FS.loading = false; FS.loaded = true;
  if (S.view === 'users') renderUsers();
}
function formSectionHTML(){
  if (!FS.loaded && !FS.loading) setTimeout(loadFormStatus, 0);
  const when = ms => ms ? new Date(ms).toLocaleString('zh-TW', {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'}) : '還沒同步過';
  const src = FS.mode === 'docs' ? '人事資料表文件' : FS.mode === 'sheet' ? '回覆試算表' : '';
  const status = !FS.loaded ? '讀取中…'
    : FS.configured ? `已連結「${FS.sheetName || '資料夾'}」${src ? `（${src}）` : ''}・上次同步 ${when(FS.lastSync)}・每 10 分鐘自動同步`
    : '尚未連結：人事資料表的回覆不會自動進看板（線上應徵表單的資料仍會直接進來）。';
  const days = FS.draftDays != null ? FS.draftDays : FS.days;
  const url = FS.draft != null ? FS.draft : FS.url;
  const opt = (v, t) => `<option value="${v}"${Number(days) === v ? ' selected' : ''}>${t}</option>`;
  return `<section class="ov-card" aria-labelledby="fl-h"><header class="ov-h"><h2 id="fl-h">人事資料表自動匯入</h2></header>
    <p class="muted">貼上放「人事資料表文件」的雲端硬碟資料夾網址（或表單的回覆試算表）。要先用擁有資料夾的帳號，把資料夾共用給 <b>${esc(FS.shareTo || '管理員的 Gmail')}</b>（檢視者）。之後每 10 分鐘、以及有人打開 App 時，新的應徵者會自動加進「招募」頁的「面試」；文件之後被修改，App 裡的資料也會跟著更新（評語、進度不會被蓋掉）。</p>
    <p class="${FS.configured ? '' : 'muted'}">${esc(status)}</p>
    ${FS.lastError ? `<p class="imp-msg err">上次同步失敗：${esc(FS.lastError)}</p>` : ''}
    <div class="fl-row">
      <input class="inp" id="fl-url" type="url" value="${esc(url)}" placeholder="https://drive.google.com/drive/folders/…" aria-label="資料夾或試算表網址">
      <select class="inp" id="fl-days" aria-label="第一次匯入的範圍">${opt(30, '最近 30 天')}${opt(90, '最近 90 天')}${opt(0, '全部')}</select>
      <button class="btn primary" type="button" data-u="fl-link"${FS.busy ? ' disabled' : ''}>${FS.configured ? '重新連結' : '連結'}</button>
    </div>
    <p class="muted">第一次連結只匯入所選範圍內的資料；之後只加新的，在看板上刪掉的人不會被加回來。</p>
    ${FS.msg ? `<p class="imp-msg${FS.msgErr ? ' err' : ''}" role="status">${esc(FS.msg)}</p>` : ''}
    ${FS.configured ? `<div class="fl-row">${FS.confirmUnlink
      ? '<span class="confirm-q" style="width:auto">確定取消連結？已匯入的資料會留著。</span><button class="btn sm danger-solid" type="button" data-u="fl-unlink-yes">取消連結</button><button class="btn sm ghost" type="button" data-u="fl-cancel">不要</button>'
      : `<button class="btn sm" type="button" data-u="fl-sync"${FS.busy ? ' disabled' : ''}>立即同步</button><button class="btn sm ghost danger" type="button" data-u="fl-unlink">取消連結</button>`}</div>` : ''}
  </section>`;
}
async function formAdmin(action, payload, okMsg){
  FS.busy = true; FS.msg = action === 'formLink' ? '連結中，第一次讀取資料夾可能要一兩分鐘…' : '處理中…'; FS.msgErr = false; renderUsers();
  try {
    const j = await AU.api(action, payload || {});
    applyFormStatus(j);
    FS.draft = null; FS.draftDays = null; FS.confirmUnlink = false;
    FS.msg = okMsg(j); FS.msgErr = false;
    if (j.added || j.updated) ST.syncNow();
  } catch (e) { FS.msg = e.message; FS.msgErr = true; }
  FS.busy = false; renderUsers();
}
function openUserForm(u){
  U.editing = u ? u.email : null;
  $('#u-title').textContent = u ? '編輯人員' : '新增人員';
  const em = $('#u-email');
  em.value = u ? u.email : ''; em.readOnly = !!u;
  $('#u-name').value = u ? (u.name || '') : '';
  const sel = u ? (u.pages || []) : ['edit'];
  $('#u-perms').innerHTML = PERMS.map(p => `<label class="permopt" for="u-p-${p.id}"><input type="checkbox" id="u-p-${p.id}" value="${p.id}"${sel.includes(p.id) ? ' checked' : ''}><span><b>${p.label}</b><small>${p.desc}</small></span></label>`).join('');
  $('#u-err').textContent = '';
  $('#umodal').hidden = false;
  document.documentElement.classList.add('lock');
  setTimeout(() => (u ? $('#u-name') : em).focus(), 0);
}
function closeUserForm(){ $('#umodal').hidden = true; U.editing = null; if ($('#drawer').hidden) document.documentElement.classList.remove('lock'); }
async function userCall(action, payload, okMsg){
  try { const j = await AU.api(action, payload); U.list = j.users || U.list; U.confirm = null; renderUsers(); toast(okMsg); }
  catch (e) { toast(e.message); }
}

/* ================= 詳細資料（抽屜） ================= */
const byHTML = name => name ? `・${esc(name)}` : '';
function stepsHTML(h){
  const canW = canEdit();
  if (h.stage === 'rejected' || h.stage === 'declined') {
    const rej = h.stage === 'rejected', s = obj(h.steps[rej ? 'interview' : 'confirm']);
    return `<section class="sec"><h3>流程進度</h3><ol class="steps"><li class="step rej"><span class="dot">✕</span><div>
      <div class="step-t">${rej ? '面試結果：未錄取' : '確認入職：不來了（婉拒）'}</div>${s.at ? `<div class="step-m">${fmtTime(s.at)}${byHTML(s.by)}</div>` : ''}
      ${canW ? `<div class="step-a"><button class="btn sm" type="button" data-act="back">${rej ? '重新列入面試' : '改回確認入職'}</button></div>` : ''}
    </div></li></ol></section>`;
  }
  const cur = FLOW.indexOf(h.stage);
  const rows = STEP_DEFS.map((d, i) => {
    const st = obj(h.steps[d.key]);
    const state = i < cur ? 'done' : i === cur ? 'cur' : 'todo';
    let meta = '', act = '';
    if (state === 'done') meta = st.at ? `${fmtTime(st.at)}${byHTML(st.by)}` : '已完成';
    if (state === 'cur') {
      meta = esc(STEP_HINT[d.key]);
      if (canW) {
        if (d.key === 'interview') act = '<button class="btn sm primary" type="button" data-act="hire">錄取</button><button class="btn sm" type="button" data-act="reject">未錄取</button>';
        else if (d.key === 'confirm') act = '<button class="btn sm primary" type="button" data-act="join-yes">要，寄 Offer</button><button class="btn sm" type="button" data-act="join-no">不要（婉拒）</button>';
        else if (d.key === 'docs') {
          act = `<button class="btn sm primary" type="button" data-act="advance">${ADV_LABEL.docs}</button>` + (docsReady(h) ? '' : '<span class="step-note">新人還沒上傳身分證／居留證正反面，可以在下面「證件照片」補</span>');
        } else act = `<button class="btn sm primary" type="button" data-act="advance">${ADV_LABEL[d.key]}</button>`;
        if (i > 0) act += '<button class="btn sm ghost" type="button" data-act="back">退回上一步</button>';
      }
    }
    const title = (state === 'done' && STEP_DONE[d.key]) || d.label;
    return `<li class="step ${state}"><span class="dot">${state === 'done' ? '✓' : i + 1}</span><div>
      <div class="step-t">${title}</div>${meta ? `<div class="step-m">${meta}</div>` : ''}${act ? `<div class="step-a">${act}</div>` : ''}
    </div></li>`;
  }).join('');
  const tail = h.stage === 'done'
    ? `<div class="all-done"><span class="stamp lg">已加保</span><span>全部步驟完成</span>${canW ? '<button class="btn sm ghost" type="button" data-act="back">退回上一步</button>' : ''}</div>` : '';
  return `<section class="sec"><h3>流程進度</h3><ol class="steps">${rows}</ol>${tail}</section>`;
}
/** 抽屜裡的「招募進度」：試算表對到這個人的資料（只能看） */
function extHTML(h){
  if (!R.meta) return '';
  const x = extFor(h), sc = x.screen, iv = x.invite, rs = x.result;
  if (!sc && !iv && !rs) return '';
  const row = (k, v) => v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : '';
  const links = [extLink((rs && rs.cv) || (iv && iv.cv) || (sc && sc.cv), '104 履歷'), extLink(sc && sc.mail, 'Gmail'), extLink(rs && rs.pdf, 'Offer PDF')].filter(Boolean).join('');
  const body = (sc ? row('AI 篩選', sc.tier + (sc.score != null ? `・${sc.score} 分` : '')) + row('履歷重點', sc.sum) + row('AI 說明', sc.why) : '')
    + (iv ? row('邀約', [iv.plat, iv.st].filter(Boolean).join('・')) + row('104 事件進度', iv.ev) + row('面試時間', iv.ivD ? `${slash(iv.ivD)} ${iv.ivT}` : '') + row('人事資料表', [iv.formSt && '表單' + iv.formSt, iv.formFill].filter(Boolean).join('・')) : '')
    + (rs ? row('面試結果', rs.res) + row('二面', rs.iv2) + row('錄取決策', rs.dec) + row('104 通知', rs.n104) + row('Offer', rs.offer)
      + row('預計報到', rs.start ? slash(rs.start) : rs.startRaw) + row('報到安排', [rs.dept, rs.title, rs.time, rs.place, rs.boss && '主管 ' + rs.boss].filter(Boolean).join('・')) + row('備註', rs.note) : '');
  return `<section class="sec"><h3>招募紀錄 <span class="h-count">履歷收件與舊試算表・只能看</span></h3>
    ${body ? `<dl class="fd">${body}</dl>` : ''}${links ? `<p class="ext-links">${links}</p>` : ''}</section>`;
}
function slotHTML(h, s, canUp){
  const e = h.docs[s.key];
  const busy = S.uploading[h.id + ':' + s.key];
  const confirming = S.confirm && S.confirm.type === 'photo' && S.confirm.key === s.key;
  const k = esc(s.key), label = esc(s.label);
  let thumb;
  if (busy) thumb = '<div class="thumb empty busy">上傳中…</div>';
  else if (e && !canPii()) thumb = '<div class="thumb empty">已上傳<br>（需要「查看證件」權限才能看）</div>';
  else if (e) {
    const p = photoOf(e.id);
    if (p.state === 'loading') thumb = '<div class="thumb empty busy">載入中…</div>';
    else if (p.state === 'err') thumb = `<button class="thumb empty" type="button" data-act="photo-retry" data-fid="${esc(e.id)}">讀取失敗，按一下重試<br><small>${esc(p.msg || '')}</small></button>`;
    else if (e.mime === 'application/pdf') thumb = `<button class="thumb pdf" type="button" data-act="pdf" data-fid="${esc(e.id)}">PDF 檔案・開啟</button>`;
    else thumb = `<button class="thumb" type="button" data-act="zoom" data-fid="${esc(e.id)}" aria-label="放大檢視 ${label}"><img src="${esc(p.url)}" alt="${label}"></button>`;
  } else thumb = '<div class="thumb empty">尚未上傳</div>';
  let btns = '';
  if (canUp && !busy) {
    btns = confirming
      ? `<span class="confirm-q">刪除這份證件？</span><button class="btn sm danger-solid" type="button" data-act="photo-del-yes" data-key="${k}">刪除</button><button class="btn sm ghost" type="button" data-act="cancel">取消</button>`
      : `<button class="btn sm" type="button" data-act="cam" data-key="${k}">${e ? '重拍' : '拍照'}</button><button class="btn sm" type="button" data-act="pick" data-key="${k}">${e ? '換檔' : '選檔'}</button>${e ? `<button class="btn sm ghost danger" type="button" data-act="photo-del" data-key="${k}" aria-label="刪除 ${label}">刪除</button>` : ''}`;
  }
  const meta = e && e.at ? `<div class="slot-m">${fmtTime(e.at)}${byHTML(e.by)}</div>` : '';
  return `<div class="slot${e ? ' has' : ''}"><div class="slot-l">${label}${s.required ? '<span class="req">必要</span>' : ''}</div>${thumb}${meta}${btns ? `<div class="slot-btns">${btns}</div>` : ''}</div>`;
}
function docsHTML(h){
  const canUp = canEdit();
  const others = Object.keys(h.docs).filter(k => k.startsWith('other_')).sort();
  const slots = [...DOC_SLOTS, ...others.map((k, i) => ({key:k, label:`其他文件 ${i + 1}`, required:false}))];
  const busyOther = S.uploading[h.id + ':other_new'];
  const add = canUp ? `<div class="slot add"><div class="slot-l">新增其他文件</div><div class="thumb empty${busyOther ? ' busy' : ''}">${busyOther ? '上傳中…' : '健保眷屬、學歷證明等'}</div>${busyOther ? '' : '<div class="slot-btns"><button class="btn sm" type="button" data-act="cam" data-key="other_new">拍照</button><button class="btn sm" type="button" data-act="pick" data-key="other_new">選檔</button></div>'}</div>` : '';
  const c = docCount(h);
  return `<section class="sec"><h3>證件照片 <span class="h-count">必要 ${c.have}/${c.need}</span></h3>
    <p class="muted">新人在 Offer 後用報到連結自己上傳；報到時不用再拍，缺的才在這裡補。</p>
    <div class="slots">${slots.map(s => slotHTML(h, s, canUp)).join('')}${add}</div>
    <p class="note">手機按「拍照」會直接開相機；照片自動縮小後存在公司雲端硬碟的「證件照片」資料夾，只有名單內、有「查看證件」權限的人看得到。</p></section>`;
}
function footHTML(h){
  const created = h.createdAt ? `建立於 ${fmtTime(h.createdAt)}${byHTML(h.createdBy)}` : '';
  let del = '';
  if (canEdit()) {
    del = (S.confirm && S.confirm.type === 'record')
      ? `<div class="confirm-box"><p>確定刪除 ${esc(nm(h))} 的所有資料？證件照片會一併刪除（雲端硬碟垃圾桶保留 30 天）。</p><div class="row"><button class="btn sm danger-solid" type="button" data-act="rec-del-yes">確定刪除</button><button class="btn sm ghost" type="button" data-act="cancel">取消</button></div></div>`
      : '<button class="btn sm ghost danger" type="button" data-act="rec-del">刪除此筆資料</button>';
  }
  return `<div class="p-foot"><span class="muted">${created}</span>${del}</div>`;
}
function maskId(s){ return s.length > 5 ? s.slice(0, 2) + '*'.repeat(s.length - 5) + s.slice(-3) : s; }
function ageOf(b){
  if (!isDate(b)) return '';
  const t = today();
  let a = +t.slice(0, 4) - +b.slice(0, 4);
  if (t.slice(5) < b.slice(5)) a--;
  return (a >= 0 && a < 120) ? `${a} 歲` : '';
}
const slash = s => isDate(s) ? s.replace(/-/g, '/') : (s || '');
function langDots(v){
  const n = parseInt(v, 10);
  if (!(n >= 1 && n <= 3)) return esc(v);
  return `<span class="dots" aria-label="${n} 分，滿分 3">${'●'.repeat(n)}${'○'.repeat(3 - n)}</span>`;
}
function formDataHTML(h){
  const F = h.form;
  const row = (label, v) => v ? `<dt>${label}</dt><dd>${esc(v)}</dd>` : '';
  const rowHTML = (label, html) => html ? `<dt>${label}</dt><dd>${html}</dd>` : '';
  const dl = s => s ? `<dl class="fd">${s}</dl>` : '<p class="fd-small">未填寫</p>';
  const age = ageOf(F.birth);
  const birth = F.birth ? slash(F.birth) + (age ? `（${age}）` : '') : '';
  const showFull = canPii() && S.showId;
  const idHTML = F.idNo ? `<span class="idv">${esc(showFull ? F.idNo : maskId(F.idNo))}</span>${canPii() ? `<button class="btn sm ghost" type="button" data-act="toggle-id">${S.showId ? '隱藏' : '顯示'}</button>` : ''}` : '';
  const eduLine = [F.edu, F.gradStatus].filter(Boolean).join('・');
  const key = [['最快可到職', slash(F.available)], ['希望待遇', F.salary || ''], ['最高學歷', eduLine]].filter(([, v]) => v);
  const langs = [['英文', F.langEn], ['台語', F.langTw], ['日文', F.langJp]].filter(([, v]) => v).map(([l, v]) => `${l} ${langDots(v)}`).join('　');
  const jobs = [1, 2, 3].map(i => ({co:F['job' + i + 'Co'], time:F['job' + i + 'Time'] || (i === 3 ? F.job3TimeAlt : ''), desc:F['job' + i + 'Desc'], leave:F['job' + i + 'Leave']}))
    .filter(j => j.co || j.time || j.desc || j.leave);
  const jobsHTML = jobs.length
    ? jobs.map(j => `<div class="job">${j.co ? `<div class="job-h">${esc(j.co)}</div>` : ''}<dl class="fd">${row('工作時間', j.time)}${row('內容與薪資', j.desc)}${row('離職原因', j.leave)}</dl></div>`).join('')
    : '<p class="fd-small">未填寫</p>';
  const filled = h.formAt ? `應徵者於 ${fmtTime(h.formAt)} 填寫` : (F.ts ? `填寫時間 ${F.ts}` : '');
  return `<section class="sec fdata"><h3>面試資料 <span class="h-count">${esc(filled)}</span>${h.docUrl ? `<a class="link doc-link" href="${esc(h.docUrl)}" target="_blank" rel="noopener">開啟原始文件 ↗</a>` : ''}</h3>
    ${key.length ? `<div class="fd-key">${key.map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`).join('')}</div>` : ''}
    <h4>基本資料</h4>${dl(row('應徵職務', F.position) + row('姓名', F.name) + row('性別', F.gender) + row('出生年月日', birth) + row('兵役狀況', F.military) + row('身分狀態', F.identity) + rowHTML('身分證字號', idHTML))}
    <h4>聯絡資料</h4>${dl(row('手機', F.mobile) + row('家電', F.homePhone) + row('電子郵件', F.email || F.email2) + row('戶籍地址', F.addrReg) + row('通訊地址', F.addrMail))}
    <h4>學歷與能力</h4>${dl(row('最高學歷', eduLine) + row('學校科系', F.school) + row('畢業年份', slash(F.gradYear)) + rowHTML('語言能力', langs) + row('專業證照', F.cert) + row('電腦技能', F.computer))}
    <h4>工作經歷</h4>${jobsHTML}
    <h4>緊急聯絡人</h4>${dl(row('姓名', F.ecName) + row('關係', F.ecRel) + row('電話', F.ecPhone))}
    ${F.extra.length ? `<h4>其他欄位</h4>${dl(F.extra.map(e => row(esc(e.k), e.v)).join(''))}` : ''}
    ${F.consent ? `<h4>聲明與同意</h4><p class="fd-small">${esc(F.consent)}</p>` : ''}
  </section>`;
}
function refreshDrawer(){
  if (!S.openId || S.creating) return;
  const h = S.hires.get(S.openId);
  if (!h) { if (S.loaded) { closeDrawer(true); toast('這筆資料已被刪除'); } return; }
  $('#d-title').textContent = nm(h);
  const pill = $('#d-pill');
  pill.textContent = TITLE[h.stage];
  pill.className = 'pill' + (h.stage === 'rejected' || h.stage === 'declined' ? ' rej' : '');
  pill.hidden = false;
  $('#iv-form').hidden = false;
  const panel = $('.panel');
  panel.classList.toggle('st-interview', h.stage === 'interview');
  panel.classList.toggle('wide', h.stage === 'interview' && !!h.form);
  $('#d-form').innerHTML = h.form ? formDataHTML(h) : '';
  $('#iv-meta').textContent = h.ivAt ? `最後更新 ${fmtTime(h.ivAt)}${h.ivBy ? '・' + h.ivBy : ''}` : '';
  const steps = stepsHTML(h), ext = extHTML(h);
  const docs = !['interview','rejected','confirm','declined'].includes(h.stage) ? docsHTML(h) : '', onb = onbHTML(h), offer = offerHTML(h), apo = apolloHTML(h), ins = insHTML(h);
  $('#d-dyn').innerHTML = h.stage === 'docs' ? onb + apo + ins + docs + steps + offer + ext : offer + onb + apo + ins + steps + ext + docs;
  $('#d-foot').innerHTML = footHTML(h);
  const jb = $('#d-job'), af = jb.contains(document.activeElement) ? document.activeElement.id : '';
  jb.hidden = h.stage !== 'interview' || (!S.jobs.length && !isAdmin());
  jb.innerHTML = jb.hidden ? '' : jobHTML(h);
  if (af) { const el = document.getElementById(af); if (el) el.focus(); }   // 勾選後畫面重畫，焦點留在原來的項目
}
const FIELDS = [['f-name','name'],['f-position','position'],['f-dept','dept'],['f-phone','phone'],['f-interview','interviewDate'],['f-ivtime','interviewTime'],['f-start','startDate'],['f-note','note']];
function fillForm(h){
  const ro = !canEdit();
  for (const [fid, key] of FIELDS) { const el = $('#' + fid); el.value = h ? h[key] : ''; el.disabled = ro; }
  if (!h) $('#f-interview').value = today();
  $('#f-submit').textContent = S.creating ? '建立' : '儲存';
  $('#f-submit').hidden = ro;
  setSaveState('');
}
function readForm(){
  const v = {};
  for (const [fid, key] of FIELDS) v[key] = $('#' + fid).value.trim();
  if (!isDate(v.interviewDate)) v.interviewDate = '';
  if (!isDate(v.startDate)) v.startDate = '';
  if (!/^\d{2}:\d{2}$/.test(v.interviewTime)) v.interviewTime = '';
  return v;
}
function setSaveState(t, err){ const el = $('#save-state'); el.textContent = t; el.className = 'save-state' + (err ? ' err' : ''); }
function setIvState(t, err){ const el = $('#iv-state'); el.textContent = t; el.className = 'save-state' + (err ? ' err' : ''); }
function fillIv(h){
  const ro = !canEdit();
  $('#iv-interviewer').value = h ? h.interviewer : '';
  $('#iv-comment').value = h ? h.comment : '';
  document.querySelectorAll('input[name="iv-rating"]').forEach(r => { r.checked = !!h && r.value === h.rating; r.disabled = ro; });
  $('#iv-interviewer').disabled = ro;
  $('#iv-comment').disabled = ro;
  $('#iv-submit').hidden = ro;
  setIvState('');
}
function readIv(){
  const r = document.querySelector('input[name="iv-rating"]:checked');
  return {interviewer:$('#iv-interviewer').value.trim(), rating: r && RATING_KEYS.includes(r.value) ? r.value : '', comment:$('#iv-comment').value.trim()};
}
function saveIv(auto){
  const id = S.openId;
  if (!id || S.creating || !canEdit()) return;
  const h = S.hires.get(id); if (!h) return;
  const v = readIv(), changed = {};
  for (const k of Object.keys(v)) if (v[k] !== h[k]) changed[k] = v[k];
  if (!Object.keys(changed).length) { if (!auto) setIvState('沒有變更'); return; }
  saveHire(id, r => Object.assign(r, changed, {ivAt:Date.now(), ivBy:myName()}));
  setIvState(auto ? '已自動儲存' : '已儲存');
}
let lastFocus = null;
function showDrawer(){
  const d = $('#drawer');
  if (d.hidden) { lastFocus = document.activeElement; d.hidden = false; document.documentElement.classList.add('lock'); }
}
function openDrawer(id, focus){
  if (S.openId && S.openId !== id && !S.creating) saveIv(true);
  S.openId = id; S.creating = false; S.confirm = null; S.showId = false;
  showDrawer();
  const h = S.hires.get(id);
  fillForm(h); fillIv(h);
  refreshDrawer();
  $('.panel').scrollTop = 0;
  if (focus === 'comment' && canEdit()) $('#iv-comment').focus();
  else $('#d-close').focus();
}
function openCreate(){
  if (!canEdit()) return;
  S.openId = null; S.creating = true; S.confirm = null;
  showDrawer();
  $('#d-title').textContent = '新增面試者';
  $('#d-pill').hidden = true;
  $('#iv-form').hidden = true;
  $('.panel').classList.remove('st-interview', 'wide');
  $('#d-form').innerHTML = ''; $('#d-dyn').innerHTML = ''; $('#d-foot').innerHTML = ''; $('#d-job').hidden = true;
  fillForm(null);
  $('#f-name').focus();
}
function closeDrawer(skipSave){
  if (!skipSave && S.openId && !S.creating) saveIv(true);
  $('#drawer').hidden = true;
  document.documentElement.classList.remove('lock');
  S.openId = null; S.creating = false; S.confirm = null;
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
}

/* ================= 匯入人事資料表回覆 ================= */
function parseDelimited(text, delim){
  const rows = [];
  let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"' && f === '') q = true;
    else if (c === delim) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f); rows.push(row); row = []; f = '';
    } else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim() !== ''));
}
const normH = s => String(s).replace(/（/g, '(').replace(/）/g, ')').replace(/\s+/g, '');
function normDateStr(s){
  const m = String(s).trim().match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})$/);
  return m ? `${m[1]}-${pad(+m[2])}-${pad(+m[3])}` : String(s).trim();
}
function parseTs(s){
  const m = String(s).match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})\s*(上午|下午|AM|PM|am|pm)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(上午|下午|AM|PM|am|pm)?/);
  if (!m) return null;
  let hh = +m[5];
  const ap = m[4] || m[8];
  if (ap) { const pm = /下午|PM|pm/.test(ap); if (pm && hh < 12) hh += 12; if (!pm && hh === 12) hh = 0; }
  const d = new Date(+m[1], +m[2] - 1, +m[3], hh, +m[6], +(m[7] || 0));
  return isNaN(d.getTime()) ? null : d.getTime();
}
function hashStr(s){
  let h1 = 0x811c9dc5, h2 = 0x5bd1e995;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519); }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}
function mapRows(rows){
  if (rows.length < 2) return {error:'找不到資料。請連同第一列標題一起複製貼上。'};
  const rawHead = rows[0], head = rawHead.map(normH), seen = {};
  const keys = head.map(hd => {
    const list = Object.prototype.hasOwnProperty.call(COLS, hd) ? COLS[hd] : null;
    if (!list) return null;
    const n = seen[hd] || 0; seen[hd] = n + 1;
    return list[n] || null;
  });
  if (!keys.includes('name')) return {error:'第一列標題對不上人事資料表的欄位（找不到「姓名」）。請確認有複製到標題列。'};
  const out = [], ids = new Set();
  for (const r of rows.slice(1)) {
    const rec = {}, extra = [];
    head.forEach((hd, i) => {
      const v = String(r[i] == null ? '' : r[i]).trim();
      if (!v) return;
      const k = keys[i];
      if (k) { if (!rec[k]) rec[k] = DATE_KEYS.includes(k) ? normDateStr(v) : v.slice(0, 3000); }
      else if (extra.length < 30) extra.push({k:String(rawHead[i] || `欄位 ${i + 1}`).trim().slice(0, 60), v:v.slice(0, 3000)});
    });
    if (!rec.name) continue;
    const id = 'form-' + hashStr(`${rec.ts || ''}|${rec.name}|${rec.mobile || rec.email || rec.email2 || ''}`);
    if (ids.has(id)) continue;
    ids.add(id);
    out.push({id, at: rec.ts ? parseTs(rec.ts) : null, rec, form:{...rec, extra}});
  }
  if (!out.length) return {error:'有標題列，但沒有任何一列填了姓名。'};
  return {rows:out};
}
let impTimer = null;
function setImpMsg(t, err){ const el = $('#imp-msg'); el.textContent = t; el.className = 'imp-msg' + (err ? ' err' : ''); }
function openImport(){
  if (!canEdit()) return;
  S.imp = {rows:[], sel:new Set()};
  $('#imp-paste').value = ''; $('#imp-file-name').textContent = ''; $('#imp-preview').innerHTML = '';
  $('#imp-auto').textContent = FS.configured ? '人事資料表已設定自動匯入，新的應徵者會自己出現在「招募」頁的「面試」。這裡用來補匯入較早的回覆。' : '';
  $('#imp-auto').hidden = !FS.configured;
  setImpMsg(''); updateImpGo();
  $('#imp').hidden = false;
  document.documentElement.classList.add('lock');
  $('#imp-paste').focus();
}
function closeImport(){
  $('#imp').hidden = true;
  S.imp = null;
  $('#imp-paste').value = ''; $('#imp-preview').innerHTML = '';
  if ($('#drawer').hidden) document.documentElement.classList.remove('lock');
}
const freshIdx = () => S.imp.rows.map((r, i) => S.hires.has(r.id) ? -1 : i).filter(i => i >= 0);
function loadImportText(text){
  text = String(text || '').replace(/^﻿/, '');
  const reset = msg => { S.imp.rows = []; S.imp.sel = new Set(); $('#imp-preview').innerHTML = ''; setImpMsg(msg || '', !!msg); updateImpGo(); };
  if (!text.trim()) return reset('');
  const first = text.split(/\r?\n/, 1)[0];
  const res = mapRows(parseDelimited(text, first.includes('\t') ? '\t' : ','));
  if (res.error) return reset(res.error);
  S.imp.rows = res.rows.sort((a, b) => (b.at || 0) - (a.at || 0));
  S.imp.sel = new Set(freshIdx());
  renderImportPreview();
}
function renderImportPreview(){
  const rows = S.imp.rows, fresh = freshIdx().length;
  setImpMsg(`讀到 ${rows.length} 筆：新資料 ${fresh} 筆、已在看板 ${rows.length - fresh} 筆。`);
  const allOn = fresh > 0 && rows.every((r, i) => S.hires.has(r.id) || S.imp.sel.has(i));
  $('#imp-preview').innerHTML = `<div class="imp-tbl-wrap"><table class="imp-tbl"><thead><tr>
    <th><input type="checkbox" id="imp-all" aria-label="全選"${allOn ? ' checked' : ''}${fresh ? '' : ' disabled'}></th><th>姓名</th><th>應徵職務</th><th>手機</th><th>填表時間</th><th>狀態</th></tr></thead><tbody>
    ${rows.map((r, i) => {
      const dup = S.hires.has(r.id);
      return `<tr class="${dup ? 'dup' : ''}"><td><input type="checkbox" id="imp-r-${i}" data-i="${i}" aria-label="匯入 ${esc(r.rec.name)}"${dup ? ' disabled' : (S.imp.sel.has(i) ? ' checked' : '')}></td>
        <td>${esc(r.rec.name)}</td><td>${esc(r.rec.position || '')}</td><td>${esc((r.rec.mobile || '').split('\n')[0])}</td>
        <td class="num">${esc(r.at ? fmtDateTime(r.at) : (r.rec.ts || ''))}</td><td>${dup ? '已在看板' : '新資料'}</td></tr>`;
    }).join('')}
    </tbody></table></div>`;
  updateImpGo();
}
function updateImpGo(){
  const n = S.imp ? [...S.imp.sel].filter(i => S.imp.rows[i] && !S.hires.has(S.imp.rows[i].id)).length : 0;
  const b = $('#imp-go');
  b.disabled = !n;
  b.textContent = n ? `匯入 ${n} 筆` : '匯入';
}
function runImport(){
  if (!S.imp || !canEdit()) return;
  const list = [...S.imp.sel].sort((a, b) => a - b).map(i => S.imp.rows[i]).filter(r => r && !S.hires.has(r.id));
  if (!list.length) return;
  const now = Date.now(), by = myName();
  ST.saveMany('hires', list.map(r => ({
    id:r.id, name:r.rec.name.slice(0, 40), position:(r.rec.position || '').slice(0, 60), dept:'',
    phone:(r.rec.mobile || '').split('\n')[0].trim().slice(0, 30), note:'', interviewDate:'', startDate:'',
    stage:'interview', result:'pending', docs:{}, steps:{}, createdAt:now, createdBy:by, updatedAt:now, updatedBy:by,
    source:'form', formAt:r.at, form:r.form
  })));
  S.tabs.recruit = 'interview';
  closeImport();
  toast(`已匯入 ${list.length} 筆面試資料`);
  render();
}
async function loadJSZip(){
  if (window.JSZip) return window.JSZip;
  await new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
    s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
  return window.JSZip;
}
async function readImportFile(file){
  let buf = await file.arrayBuffer();
  if (/\.zip$/i.test(file.name) || /zip/.test(file.type)) {
    const JSZip = await loadJSZip();
    const zip = await JSZip.loadAsync(buf);
    const entry = Object.values(zip.files).find(f => !f.dir && /\.csv$/i.test(f.name));
    if (!entry) throw new Error('nocsv');
    buf = await entry.async('arraybuffer');
  }
  try { return new TextDecoder('utf-8', {fatal:true}).decode(buf); }
  catch { return new TextDecoder('big5').decode(buf); }
}

/* ================= 提示、放大圖 ================= */
let toastTimer;
document.addEventListener('click', e => {
  const t = e.target.closest && e.target.closest('input[data-mn-fin]');
  if (!t) return;
  e.preventDefault();   // 勾選狀態由重畫決定；在 summary 裡也不會開合
  FIN_FOCUS = {id:t.dataset.mnFin, until:Date.now() + 800};
  mnSetFin(t.dataset.mnFin, t.checked);
  finRefocus();
}, true);
let FIN_FOCUS = null;
/** 打勾後重畫：焦點放回同一項的勾選框（總覽勾完那一行不見了就不放） */
function finRefocus(){
  if (!FIN_FOCUS) return;
  if (Date.now() > FIN_FOCUS.until) { FIN_FOCUS = null; return; }
  const el = document.querySelector(`input[data-mn-fin="${CSS.escape(FIN_FOCUS.id)}"]`);
  if (el && document.activeElement !== el) el.focus({preventScroll:true});
}
function toast(msg, undo, ms, act){
  const t = $('#toast');
  t.textContent = '';
  const span = document.createElement('span'); span.textContent = msg; t.append(span);
  if (undo && canEdit()) {
    const b = document.createElement('button');
    b.className = 'toast-undo'; b.type = 'button'; b.textContent = '復原';
    b.addEventListener('click', () => { t.hidden = true; undo(); });
    t.append(b);
  }
  if (act) {   // 例如水管圖的「到第 2 步 →」
    const b = document.createElement('button');
    b.className = 'toast-undo'; b.type = 'button'; b.textContent = act.label;
    b.addEventListener('click', () => { t.hidden = true; act.fn(); });
    t.append(b);
  }
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms || (undo ? 6000 : 3200));
}
function openLightbox(url){ $('#lb-img').src = url; $('#lightbox').hidden = false; $('#lb-close').focus(); }
function closeLightbox(){ $('#lightbox').hidden = true; $('#lb-img').removeAttribute('src'); }

/* ================= 畫面總更新 ================= */
let rq = 0;
function schedule(){ if (rq) return; rq = requestAnimationFrame(() => { rq = 0; render(); }); }
function render(){
  if (S.loaded) dueSoon();   // 到期提醒：工作手冊、打勾改了就重新排（1.5 秒後，沒變不寫）
  showView();
  queueMicrotask(finRefocus);
  renderViews(); renderBanner(); renderFoot(); renderSync();
  if (S.view === 'overview') renderOverview();
  else if (S.view === 'pipeline' || S.view === 'recruit') { if (!(window.HROff && HROff.render(S.view))) { renderToolbar(); renderStats(); renderTabs(); renderChat(); renderBoard(); renderBatchBar(); } }   // v106：新進人員頁的「離職」頁籤由 offboard.js 畫
  else if (S.view === 'routine') renderRoutine();
  else if (S.view === 'apollo') renderApollo();
  else if (S.view === 'manual') renderManual();
  else if (S.view === 'cal') renderCal();
  else if (S.view === 'sched' && window.HRSched) HRSched.render();
  else if (S.view === 'temp' && window.HRTemp) HRTemp.render();
  else if (S.view === 'users') { if (!(document.activeElement && document.activeElement.closest && document.activeElement.closest('.job-ed, .tpl-ed, .ob-cfg, #at-text'))) renderUsers(); } // 正在編輯職缺條件時不重畫
  if (S.openId && !S.creating) refreshDrawer();
  if (S.imp && S.imp.rows.length) renderImportPreview();
  if (!$('#slm').hidden && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#sl-body input, #sl-body select'))) renderSlots();   // 正在填時段時不重畫
  if (!$('#rsm').hidden && !(document.activeElement && document.activeElement.closest && document.activeElement.closest('#rs-body input, #rs-body textarea'))) rsRender();   // 正在改篩選條件時不重畫
  pipeMark();
}
function viewFromHash(){ const h = location.hash.slice(1); return VIEWS.includes(h) && (h !== 'users' || isAdmin()) && (h !== 'temp' || canTemp()) ? h : 'overview'; }
function setView(v){
  const was = S.view;
  S.view = VIEWS.includes(v) && (v !== 'users' || isAdmin()) && (v !== 'temp' || canTemp()) ? v : 'overview';
  if (S.view === 'apollo' && was !== 'apollo') APW.enter = true;   // v103：剛換到 Apollo 相關工作（正在做的那一步在這一頁就打開那一項）
  if (S.view !== 'recruit' && S.batch) { S.batch = false; S.sel.clear(); S.batchConfirm = false; }
  if (location.hash.slice(1) !== S.view) { try { history.replaceState(null, '', '#' + S.view); } catch {} }
  window.scrollTo(0, 0);   // 先捲到最上面再畫：要跳到某一項（工作手冊、例行工作）時才不會被捲回去
  render();
  if (['recruit','pipeline','overview','routine','manual','cal'].includes(S.view)) formSync();
}

/* ================= 事件 ================= */
$('#views').addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
window.addEventListener('hashchange', () => { const v = viewFromHash(); if (v !== S.view) setView(v); });
$('#sync').addEventListener('click', () => { ST.syncNow(); });
$('#foot').addEventListener('click', e => { if (e.target.closest('[data-act="logout"]')) AU.logout(); });
$('#m-prev').addEventListener('click', () => shiftMonth(-1));
$('#m-next').addEventListener('click', () => shiftMonth(1));
function shiftMonth(delta){
  const [y, m] = S.month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  S.month = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  render();
}
$('#q').addEventListener('input', e => { S.q = e.target.value.trim(); renderTabs(); renderBoard(); });
$('#tabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (!b) return; S.tabs[curBoard()] = b.dataset.tab; renderTabs(); renderBoard(); });
$('#batch-btn').addEventListener('click', () => setBatch(!S.batch));
$('#batch-bar').addEventListener('change', e => { if (e.target.id === 'batch-date') S.batchDate = e.target.value; });
$('#batch-bar').addEventListener('click', e => {
  const b = e.target.closest('[data-b]'); if (!b) return;
  switch (b.dataset.b) {
    case 'hire': batchStage(true); break;
    case 'reject': batchStage(false); break;
    case 'del': S.batchConfirm = true; renderBatchBar(); break;
    case 'del-yes': batchDelete(); break;
    case 'del-no': S.batchConfirm = false; renderBatchBar(); break;
    case 'clear': S.sel.clear(); S.batchConfirm = false; renderBoard(); renderBatchBar(); break;
    case 'pick-date': pickBefore($('#batch-date').value); break;
    case 'done': setBatch(false); break;
  }
});
$('#board').addEventListener('change', e => {
  const t = e.target;
  if (batchOn() && t.matches('input[data-pick]') && S.hires.has(t.dataset.pick)) togglePick(t.dataset.pick, t.checked);
});
$('#board').addEventListener('click', e => {
  const pc = e.target.closest('[data-pick-col]');
  if (pc) { togglePickCol(pc.dataset.pickCol); return; }
  if (batchOn()) {
    const c = e.target.closest('.card-open');
    if (c && S.hires.has(c.dataset.id)) togglePick(c.dataset.id);
    return;
  }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.dataset.id; if (!id || !S.hires.has(id)) return;
  const act = b.dataset.act;
  if (act === 'open') openDrawer(id, S.hires.get(id).stage === 'interview' ? 'comment' : null);
  else if (act === 'comment') openDrawer(id, 'comment');
  else if (act === 'hire') decide(id, true);
  else if (act === 'reject') decide(id, false);
  else if (act === 'advance') advance(id);
  else if (act === 'join-yes') confirmJoin(id, true);
  else if (act === 'join-no') confirmJoin(id, false);
  else if (act === 'hire-letter') hireLetter(id);
});
$('#overview-view').addEventListener('click', e => {
  const mg = e.target.closest('[data-mn-go]');
  if (mg) { S.mnFocus = mg.dataset.mnGo; S.mnOpen.add(S.mnFocus); setView('manual'); return; }
  if (e.target.closest('[data-slots]')) { openSlots(); return; }
  const g = e.target.closest('[data-go]');
  if (g) { const tb = g.dataset.tab; if (tb && BOARD_OF[tb]) S.tabs[BOARD_OF[tb]] = tb; S.rtFocus = g.dataset.focus || ''; setView(g.dataset.go); return; }
  const o = e.target.closest('[data-open]');
  if (o && S.hires.has(o.dataset.open)) openDrawer(o.dataset.open, S.hires.get(o.dataset.open).stage === 'interview' ? 'comment' : null);
});
/* Apollo 相關工作頁（2026-12-06）：三個工具的按鈕、輸入；「正在做」那一條的按鈕跟水管圖一樣（pipeClick） */
const av = $('#apollo-view');
av.addEventListener('keydown', e => {   // 頁籤：上下（左右）鍵換一項、Home／End 第一項／最後一項
  const b = e.target.closest && e.target.closest('[data-apw-tab]');
  if (!b) return;
  const ks = APW_TOOLS.map(t => t[0]), i = ks.indexOf(b.dataset.apwTab), n = {ArrowDown:i + 1, ArrowRight:i + 1, ArrowUp:i - 1, ArrowLeft:i - 1, Home:0, End:ks.length - 1}[e.key];
  if (n === undefined) return;
  e.preventDefault();
  apwSetTab(ks[(n + ks.length) % ks.length], true);
});
av.addEventListener('click', e => {
  const pp = e.target.closest('[data-pipe]');
  if (pp) { pipeClick(pp); return; }
  const w = e.target.closest('[data-apw]');
  if (w) {
    const a = w.dataset.apw;
    if (a === 'next') pipeGo(true);
    else if (a === 'routine') { S.rtMn.add(w.dataset.id); S.rtFocus = 'rt:' + w.dataset.id; setView('routine'); }
    else if (a === 'all') apwAll();
    else if (a === 'ping') { apwPing(); apwPaint(); }
    return;
  }
  const sp = e.target.closest('[data-spot]');   // 其他 Apollo 功能：到班表、員工名單、假單打卡對照
  if (sp) { if (sp.dataset.schedM && window.HRSched) HRSched.open(sp.dataset.schedM); goSpot(sp.dataset.spot, sp.dataset.spotBtn); return; }
  const tb = e.target.closest('[data-apw-tab]');
  if (tb) { apwSetTab(tb.dataset.apwTab); return; }
  const ap = e.target.closest('[data-ap]');
  if (ap) { if (!ap.disabled) { if (ap.dataset.ap === 'fetch') apRefresh(); else if (ap.dataset.ap === 'send') apSend(); } return; }
  const ot = e.target.closest('[data-ot]');
  if (ot) { if (!ot.disabled) otClick(ot.dataset.ot); return; }
  const an = e.target.closest('[data-an]');
  if (an) {
    if (!an.disabled) {
      const k = an.dataset.an;
      if (k === 'fetch') anFetch(); else if (k === 'send') anSend();
      else if (k === 'm0' || k === 'm1') { [AN.from, AN.to] = anRange(+k[1]); AN.err = ''; renderApollo(); const b = $(`#apollo-view [data-an="${k}"]`); if (b) b.focus(); }
    }
    return;
  }
  const mw = e.target.closest('[data-mw]');
  if (mw) {
    if (!mw.disabled) {
      const k = mw.dataset.mw;
      if (k === 'fetch') mwFetch(); else if (k === 'save') mwSave();
      else if (k === 'edit') { MW.edit = true; MW.pick = null; MW.msg = ''; renderApollo(); }
      else if (k === 'cancel') { MW.edit = false; MW.pick = null; renderApollo(); }
      else if (k === 'm0' || k === 'm1') { [MW.from, MW.to] = anRange(+k[1]); MW.err = ''; renderApollo(); const b = $(`#apollo-view [data-mw="${k}"]`); if (b) b.focus(); }
    }
    return;
  }
  const bd = e.target.closest('[data-bd]');
  if (bd) {
    if (!bd.disabled) {
      const k = bd.dataset.bd;
      if (k === 'fetch') bdFetch(); else if (k === 'copy') bdCopy();
      else if (k === 'm0' || k === 'm1') { BD.month = k === 'm0' ? curMonth() : bdNext(curMonth()); BD.err = ''; BD.msg = ''; renderApollo(); const b = $(`#apollo-view [data-bd="${k}"]`); if (b) b.focus(); }
    }
    return;
  }
  const g = e.target.closest('[data-go]');
  if (g) { if (g.dataset.go === 'apollo') apwFocus(g.dataset.focus); else { const tb = g.dataset.tab; if (tb && BOARD_OF[tb]) S.tabs[BOARD_OF[tb]] = tb; S.rtFocus = g.dataset.focus || ''; setView(g.dataset.go); } }
});
window.addEventListener('focus', () => { if (S.view === 'apollo' && canRoutine() && !(APW.ping && Date.now() - APW.ping.at < 5000)) apwPing(); });   // 去 Apollo 登入完回來：重新檢查
av.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'ap-note') { OA.note = t.value; OA.sent = ''; }
  else if (t.id === 'an-note') { AN.note = t.value; AN.sent = ''; }
  else if (t.id === 'ot-note') { OT.note = t.value; OT.sent = ''; }
  else if (t.id === 'ot-label') OT.label = t.value;
  else if (t.id === 'an-from' || t.id === 'an-to') AN[t.id.slice(3)] = t.value;
  else if (t.id === 'an-noform') AN.noForm = t.checked;
  else if (t.id === 'mw-from' || t.id === 'mw-to') MW[t.id.slice(3)] = t.value;
});
av.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'ap-target') { OA.target = t.value; renderApollo(); }
  else if (t.id === 'an-target') AN.target = t.value;
  else if (t.id === 'ot-target') { OT.target = t.value; OT.sent = ''; }
  else if (t.id === 'ot-sel') { OT.sel = t.value; OT.del = ''; renderApollo(); const el = document.getElementById('ot-sel'); if (el) el.focus(); }
  else if (t.id === 'bd-month') { if (bdOk(t.value)) { BD.month = t.value; BD.err = ''; BD.msg = ''; renderApollo(); const el = document.getElementById('bd-month'); if (el) el.focus(); } }
  else if (t.dataset && t.dataset.mwK) {   // 勾誰是移工：記在 MW.pick（整頁重畫時不會不見）
    if (!MW.pick) MW.pick = new Set();
    if (t.checked) MW.pick.add(t.dataset.mwK); else MW.pick.delete(t.dataset.mwK);
    const lg = t.closest('fieldset') && t.closest('fieldset').querySelector('legend');
    if (lg) lg.textContent = `勾選哪些人是移工（${MW.pick.size} 人）`;
  }
});
$('#cal-view').addEventListener('click', e => {
  const c = e.target.closest('[data-cal]');
  if (c && c.dataset.cal === 'add') { calStartEdit(''); return; }
  if (c && c.dataset.cal === 'cancel') { calStopEdit(); return; }
  if (c && c.dataset.cal === 'del') { calDelete(); return; }
  const ce = e.target.closest('[data-cal-edit]');
  if (ce) { calStartEdit(ce.dataset.calEdit); return; }
  if (c) {
    if (c.dataset.cal === 'today') { S.calMonth = curMonth(); S.calSel = today(); }
    else if (c.dataset.cal === 'prev' || c.dataset.cal === 'next') {
      const dir = c.dataset.cal === 'prev' ? -1 : 1, cur = realDate(S.calSel) ? S.calSel : today();
      if (S.calView === 'week') { S.calSel = addDays(cur, 7 * dir); S.calMonth = S.calSel.slice(0, 7); }
      else if (S.calView === 'year') { const [y, m, d] = cur.split('-').map(Number); S.calSel = `${y + dir}-${pad(m)}-${pad(Math.min(d, new Date(y + dir, m, 0).getDate()))}`; S.calMonth = S.calSel.slice(0, 7); }
      else { const [y, m] = S.calMonth.split('-').map(Number), d = new Date(y, m - 1 + dir, 1); S.calMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; S.calSel = ''; }
    }
    renderCal(); return;
  }
  const vw = e.target.closest('[data-cal-view]');
  if (vw) { S.calView = vw.dataset.calView; calSaveView(); renderCal(); const b = $('#cal-vw-' + S.calView); if (b) b.focus(); return; }
  const cm = e.target.closest('[data-cal-month]');
  if (cm) { const x = cm.dataset.calMonth, t = today(); S.calView = 'month'; calSaveView(); calPick(t.startsWith(x) ? t : `${x}-01`, true); return; }
  const k = e.target.closest('[data-cal-k]');
  if (k) { const x = k.dataset.calK; if (S.calOff.has(x)) S.calOff.delete(x); else S.calOff.add(x); renderCal(); return; }
  const dc = e.target.closest('[data-cal-day]');
  if (dc) {
    calPick(dc.dataset.calDay);   // 正在填表單時點日期 → 改成那一天
    if (matchMedia('(max-width:760px)').matches) $('#cal-agenda').scrollIntoView({block:'nearest'}); return;
  }
  const mg = e.target.closest('[data-mn-go]');
  if (mg) { S.mnFocus = mg.dataset.mnGo; S.mnOpen.add(S.mnFocus); setView('manual'); return; }
  const g = e.target.closest('[data-go]');
  if (g) { const tb = g.dataset.tab; if (tb && BOARD_OF[tb]) S.tabs[BOARD_OF[tb]] = tb; S.rtFocus = g.dataset.focus || ''; setView(g.dataset.go); return; }
  const o = e.target.closest('[data-open]');
  if (o && S.hires.has(o.dataset.open)) openDrawer(o.dataset.open, S.hires.get(o.dataset.open).stage === 'interview' ? 'comment' : null);
});
$('#cal-view').addEventListener('input', e => { const k = CAL_F[e.target.id]; if (k && S.calEdit) S.calEdit[k] = e.target.value; });
$('#cal-view').addEventListener('submit', e => { if (e.target.id === 'cal-form') { e.preventDefault(); calSave(); } });
$('#cal-view').addEventListener('keydown', e => {
  if (e.key === 'Escape' && S.calEdit && e.target.closest('#cal-form')) { e.preventDefault(); calStopEdit(); return; }
  const step = {ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7}[e.key];
  if (!step || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const vw = e.target.closest('[data-cal-view]');   // 週｜月｜年 頁籤
  if (vw && step * step === 1) { e.preventDefault(); const k = CAL_VIEWS.findIndex(([v]) => v === S.calView); S.calView = CAL_VIEWS[(k + step + 3) % 3][0]; calSaveView(); renderCal(); const b = $('#cal-vw-' + S.calView); if (b) b.focus(); return; }
  const dc = e.target.closest('[data-cal-day]');    // 日子：左右一天、上下一週
  if (dc) { e.preventDefault(); calPick(addDays(dc.dataset.calDay, step), true); }
});
const rv = $('#routine-view');
rv.addEventListener('click', e => { const t = e.target.closest('[data-rt-tab]'); if (t) rtSetTab(t.dataset.rtTab); });   // 打勾清單｜LINE 通知
rv.addEventListener('keydown', e => {
  const t = e.target.closest && e.target.closest('[data-rt-tab]');
  if (t && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) { e.preventDefault(); rtSetTab(e.key === 'Home' ? 'list' : e.key === 'End' ? 'nf' : t.dataset.rtTab === 'nf' ? 'list' : 'nf', true); }
});
rv.addEventListener('click', e => {
  const b = e.target.closest('button[data-rt]'); if (!b) return;
  const act = b.dataset.rt;
  if (act === 'edit') { const f = b.dataset.freq; S.rtEdit[f] = !S.rtEdit[f]; S.rtConfirm = null; renderRoutine(); }
  else if (act === 'del') { S.rtConfirm = b.dataset.id; renderRoutine(); }
  else if (act === 'del-yes') { const id = b.dataset.id; S.rtConfirm = null; if (S.routines.has(id) && canRoutine()) { ST.remove('routines', id); toast('已刪除項目'); } }
});
rv.addEventListener('change', e => {
  const t = e.target;
  if (t.matches('input[data-rt="check"]')) { toggleCheck(t.dataset.freq, t.dataset.id, t.checked); return; }
  if (t.matches('[data-rt-cfg]') && canRoutine()) {   // 工作清冊項目的最後完成日（存在看板，試算表不動）
    const ref = t.dataset.rtCfg, v = parseInt(t.value, 10), id = 'mncfg-' + ref, cur = ST.get('routines', id);
    if (!t.value.trim()) { if (cur) ST.remove('routines', id); return; }
    if (!(v >= 1 && v <= 31)) { t.value = S.rtCfg.get(ref) || ''; toast('最後完成日要填 1–31'); return; }
    if (!cur || cur.day !== v) ST.save('routines', Object.assign({}, cur || {id, freq:RT_CFG, ref, createdAt:Date.now(), createdBy:myName()}, {day:v, updatedAt:Date.now(), updatedBy:myName()}));
    return;
  }
  if (t.matches('[data-rt-field]') && canRoutine()) {
    const cur = ST.get('routines', t.dataset.id); if (!cur) return;
    if (t.dataset.rtField === 'day') {
      const v = parseInt(t.value, 10), day = v >= 1 && v <= 31 ? v : 0;
      if (t.value.trim() && !day) { t.value = cur.day || ''; toast('最後完成日要填 1–31'); return; }
      if (day !== (cur.day || 0)) { const nx = JSON.parse(JSON.stringify(cur)); if (day) nx.day = day; else delete nx.day; ST.save('routines', nx); }
      return;
    }
    const field = ['due', 'months'].includes(t.dataset.rtField) ? t.dataset.rtField : 'title';
    if (field === 'months') {
      const ms = parseMonths(t.value), old = Array.isArray(cur.months) ? cur.months : [];
      if (!ms.length) { t.value = old.join(','); toast('月份要填 1–12，例如 3 或 2,5,8,11'); return; }
      t.value = ms.join(',');
      if (ms.join() !== old.join()) ST.save('routines', Object.assign(JSON.parse(JSON.stringify(cur)), {months:ms}));
      return;
    }
    const v = t.value.trim();
    if (field === 'title' && !v) { t.value = cur.title; return; }
    if (v === (cur[field] || '')) return;
    ST.save('routines', Object.assign(JSON.parse(JSON.stringify(cur)), {[field]:v}));
  }
});
rv.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('[data-rt-field], [data-rt-cfg]')) { e.preventDefault(); e.target.blur(); } });
rv.addEventListener('submit', e => { if (e.target.id === 'nf-form') { e.preventDefault(); nfSave(); return; } const f = e.target.closest('form.rt-add'); if (!f) return; e.preventDefault(); addRoutine(f.dataset.freq); });
rv.addEventListener('input', e => nfField(e.target));
rv.addEventListener('change', e => {
  const t = e.target;
  if (/^due-(on|to|time)$/.test(t.id)) { dueSet(); return; }   // 到期提醒（自動）
  if (t.matches('input[data-nf="on"]') && canRoutine()) {   // 清單上的啟用開關
    const cur = ST.get('notify', t.dataset.id); if (!cur) return;
    ST.save('notify', Object.assign({}, cur, {on:t.checked, updatedAt:Date.now(), updatedBy:myName()}));
    ST.syncNow().then(() => nfCall('notifyStatus', {}, t.checked ? `已啟用「${cur.title}」` : `已暫停「${cur.title}」`));
    return;
  }
  nfField(t);
});
$('#ot-file').addEventListener('change', e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; otFromFile(f); });   // 加班補休時數「選 Excel 檔」（input 放在 index.html，Apollo 相關工作頁重畫時才不會不見）
rv.addEventListener('keydown', e => { if (e.key === 'Escape' && NF.edit && e.target.closest('#nf-form')) { e.preventDefault(); nfStop(); } });
rv.addEventListener('click', e => {
  const b = e.target.closest('[data-nf]');
  if (!b || b.matches('input')) return;
  const act = b.dataset.nf;
  if (act === 'add') nfStart('');
  else if (act === 'edit') nfStart(b.dataset.id);
  else if (act === 'cancel') nfStop();
  else if (act === 'del') nfDelete();
  else if (act === 'refresh') nfCall('notifyStatus', {}, '');
  else if (act === 'code') nfCall('notifyCode', {}, '');
  else if (act === 'unbind') { NF.unbind = b.dataset.k; renderRoutine(); }
  else if (act === 'unbind-no') { NF.unbind = ''; renderRoutine(); }
  else if (act === 'unbind-yes') { NF.unbind = ''; nfCall('notifyUnbind', {k:b.dataset.k}, '已解除。'); }
  else if (act === 'test' && NF.edit) {
    const bad = nfCheck(NF.edit);
    if (bad) { NF.msg = bad[0]; NF.err = true; renderRoutine(); return; }
    nfCall('notifyTest', {item:nfItem(NF.edit)}, `已發到${nfTargetName(NF.edit.to)}，請到 LINE 看看。`);
  }
});

$('#rs-btn').addEventListener('click', openRs);   // 招募頁「篩選條件」
$('#rsm').addEventListener('click', e => {
  if (e.target.closest('[data-rs-close]')) { closeRs(); return; }
  const b = e.target.closest('[data-rs]'); if (b && !b.disabled) rsAction(b);
});
$('#rsm').addEventListener('input', e => {
  const t = e.target, ds = t.dataset || {};
  if (ds.rsf && ds.id) (RS.drafts[ds.id] = RS.drafts[ds.id] || {})[ds.rsf] = t.value;
  else if (ds.rst) RS.t[ds.rst] = t.value;
  else if (ds.rsc) (RS.cfg = RS.cfg || rsCfgNow())[ds.rsc] = t.value;
});
$('#rsm').addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('details.rs-ed')) { if (d.open) RS.open = d.dataset.rsJob; else if (RS.open === d.dataset.rsJob) RS.open = ''; } }, true);
$('#users-view').addEventListener('keydown', e => {   // 左邊頁籤：上下（左右）鍵換一項、Home／End
  const b = e.target.closest && e.target.closest('[data-adm-tab]');
  if (!b) return;
  const ks = [...$('#users-view').querySelectorAll('[data-adm-tab]')].map(x => x.dataset.admTab), i = ks.indexOf(b.dataset.admTab), n = {ArrowDown:i + 1, ArrowRight:i + 1, ArrowUp:i - 1, ArrowLeft:i - 1, Home:0, End:ks.length - 1}[e.key];
  if (n === undefined) return;
  e.preventDefault();
  admSetTab(ks[(n + ks.length) % ks.length], true);
});
$('#users-view').addEventListener('click', e => {
  const at = e.target.closest('[data-adm-tab]');
  if (at) { admSetTab(at.dataset.admTab); return; }
  const tg = e.target.closest('[data-adm-tg]');
  if (tg) {   // 段落收合／展開
    const k = tg.dataset.admTg, sec = tg.closest('.adm-sec');
    ADM_SEC[k] = !(sec && sec.classList.contains('adm-closed'));
    renderUsers();
    const n = document.querySelector(`[data-adm-tg="${k}"]`); if (n) n.focus();
    return;
  }
  const b = e.target.closest('[data-u]'); if (!b) return;
  const act = b.dataset.u, u = (U.list || []).find(x => x.email === b.dataset.email);
  if (act === 'reload') { U.error = ''; loadUsers(); }
  else if (act === 'add') openUserForm(null);
  else if (act === 'edit' && u) openUserForm(u);
  else if (act === 'toggle' && u) userCall('userSave', {email:u.email, name:u.name, pages:u.pages, enabled:!u.enabled}, u.enabled ? `已停用 ${u.email}` : `已啟用 ${u.email}`);
  else if (act === 'del' && u) { U.confirm = u.email; renderUsers(); }
  else if (act === 'del-yes' && u) userCall('userDelete', {email:u.email}, `已移除 ${u.email}`);
  else if (act === 'cancel') { U.confirm = null; renderUsers(); }
  else if (act === 'fl-link') {
    const url = $('#fl-url').value.trim(), days = Number($('#fl-days').value);
    if (!/^https:\/\/(drive|docs)\.google\.com\//.test(url)) { FS.msg = '請貼 Google 雲端硬碟資料夾或試算表的網址。'; FS.msgErr = true; FS.draft = url; renderUsers(); return; }
    FS.draft = url; FS.draftDays = days;
    formAdmin('formLink', {url, days}, j => `已連結。這次匯入 ${j.added || 0} 筆${j.updated ? `、更新 ${j.updated} 筆` : ''}。`);
  }
  else if (act === 'fl-sync') formAdmin('formSync', {force:true}, j => j.lastError ? '同步失敗，原因見上方。' : `已同步，新增 ${j.added || 0} 筆${j.updated ? `、更新 ${j.updated} 筆` : ''}。`);
  else if (act === 'fl-unlink') { FS.confirmUnlink = true; renderUsers(); }
  else if (act === 'fl-unlink-yes') formAdmin('formUnlink', {}, () => '已取消連結，已匯入的資料都還在。');
  else if (act === 'fl-cancel') { FS.confirmUnlink = false; renderUsers(); }
  else if (act === 'rc-link') {
    const url = $('#rc-url').value.trim();
    RC.draft = url;
    if (!/^https:\/\/docs\.google\.com\/spreadsheets\//.test(url)) { RC.msg = '請貼「履歷篩選」Google 試算表的網址（https://docs.google.com/spreadsheets/…）。'; RC.msgErr = true; renderUsers(); return; }
    recruitAdmin('recruitLink', {url}, j => j.lastError ? '已連結，但讀取失敗，原因見上方。' : `已連結。篩選名單 ${obj(j.counts).screen | 0}、面試邀約 ${obj(j.counts).invite | 0}、面試結果 ${obj(j.counts).result | 0} 筆。`);
  }
  else if (act === 'rc-sync') recruitAdmin('formSync', {force:true}, j => j.lastError ? '同步失敗，原因見上方。' : j.changed ? '已同步，有新的變動。' : '已同步，試算表沒有新的變動。');
  else if (act === 'rc-unlink') { RC.confirmUnlink = true; renderUsers(); }
  else if (act === 'rc-unlink-yes') recruitAdmin('recruitUnlink', {}, () => '已取消連結。');
  else if (act === 'rc-freeze') { RC.confirmFreeze = true; RC.confirmUnlink = false; renderUsers(); }
  else if (act === 'rc-freeze-yes') recruitAdmin('recruitFreeze', {}, () => '已停用舊試算表，之前讀到的資料都還在。之後履歷由看板自己收，邀約、面試都在看板操作。');
  else if (act === 'rc-cancel') { RC.confirmUnlink = false; RC.confirmFreeze = false; renderUsers(); }
  else if (act === 'mc-link') {
    const url = $('#mc-url').value.trim();
    MC.draft = url;
    if (!/^https:\/\/docs\.google\.com\/spreadsheets\//.test(url)) { MC.msg = '請貼「HR工作清冊」Google 試算表的網址（https://docs.google.com/spreadsheets/…）。'; MC.msgErr = true; renderUsers(); return; }
    manualAdmin('manualLink', {url}, j => j.lastError ? '已連結，但讀取失敗，原因見上方。' : `已連結，讀到 ${j.count | 0} 項工作。`);
  }
  else if (act === 'mc-sync') manualAdmin('formSync', {force:true}, j => j.lastError ? '同步失敗，原因見上方。' : j.changed ? '已同步，有新的變動。' : '已同步，工作清冊沒有新的變動。');
  else if (act === 'mc-unlink') { MC.confirmUnlink = true; renderUsers(); }
  else if (act === 'mc-unlink-yes') manualAdmin('manualUnlink', {}, () => '已取消連結。');
  else if (act === 'mc-cancel') { MC.confirmUnlink = false; MC.confirmAdopt = false; renderUsers(); }
  else if (act === 'mc-adopt') { MC.confirmAdopt = true; renderUsers(); }
  else if (act === 'mc-adopt-yes') manualAdmin('manualAdopt', {}, j => `已搬到看板：${j.count | 0} 項工作。之後在「工作手冊」頁修改。`);
});
$('#users-view').addEventListener('input', e => { if (e.target.id === 'fl-url') FS.draft = e.target.value; else if (e.target.id === 'rc-url') RC.draft = e.target.value; else if (e.target.id === 'mc-url') MC.draft = e.target.value; });
$('#users-view').addEventListener('change', e => { if (e.target.id === 'fl-days') FS.draftDays = Number(e.target.value); });
$('#umodal').addEventListener('click', e => { if (e.target.closest('[data-u-close]')) closeUserForm(); });
$('#u-form').addEventListener('submit', async e => {
  e.preventDefault();
  const email = $('#u-email').value.trim(), name = $('#u-name').value.trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { $('#u-err').textContent = '請輸入正確的 Gmail 地址。'; return; }
  const pages = PERMS.filter(p => $('#u-p-' + p.id).checked).map(p => p.id);
  const cur = (U.list || []).find(x => x.email === U.editing);
  const btn = $('#u-save'); btn.disabled = true; btn.textContent = '儲存中…';
  try {
    const j = await AU.api('userSave', {email, name, pages, enabled: cur ? cur.enabled !== false : true});
    U.list = j.users || U.list;
    closeUserForm(); renderUsers();
    toast(cur ? '已更新' : `已加入 ${email}，請他用這個 Gmail 登入`);
  } catch (err) { $('#u-err').textContent = err.message; }
  btn.disabled = false; btn.textContent = '儲存';
});

$('#drawer').addEventListener('click', e => {
  if (e.target.closest('[data-close]')) { closeDrawer(); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = S.openId; if (!id) return;
  const act = b.dataset.act, key = b.dataset.key;
  switch (act) {
    case 'hire': decide(id, true); break;
    case 'reject': decide(id, false); break;
    case 'advance': advance(id); break;
    case 'join-yes': confirmJoin(id, true); break;
    case 'join-no': confirmJoin(id, false); break;
    case 'back': stepBack(id); break;
    case 'zoom': { const p = PH.get(b.dataset.fid); if (p && p.url) openLightbox(p.url); break; }
    case 'pdf': { const p = PH.get(b.dataset.fid); if (p && p.url) window.open(p.url, '_blank', 'noopener'); break; }
    case 'photo-retry': PH.delete(b.dataset.fid); refreshDrawer(); break;
    case 'cam': case 'pick':
      if (!canEdit()) return;
      S.pendingSlot = {id, key};
      $(act === 'cam' ? '#file-cam' : '#file-pick').click();
      break;
    case 'photo-del': S.confirm = {type:'photo', key}; refreshDrawer(); break;
    case 'photo-del-yes': deletePhoto(id, key); break;
    case 'rec-del': S.confirm = {type:'record'}; refreshDrawer(); break;
    case 'rec-del-yes': deleteRecord(id); break;
    case 'onb-send': { const h1 = onbEnsure(id); if (h1 && !hireSend(h1, onbText(h1))) toast('找不到 104 履歷或聊聊對話，請改用「複製報到訊息」'); refreshDrawer(); break; }
    case 'onb-copy': { const h1 = onbEnsure(id); if (h1) { copyText(onbText(h1)); toast('已複製報到訊息，貼到 LINE 或簡訊傳給新人'); } refreshDrawer(); break; }
    case 'ap-hr-save': apHrSave(id); break;
    case 'ins-save': insSave(id); break;
    case 'ins-co-save': insCoSave(id); break;
    case 'ins-co-edit': INS.coEdit = true; refreshDrawer(); break;
    case 'ins-export': insExport(id, false); break;
    case 'ins-export-all': insExport(id, true); break;
    case 'ap-export': apExport(id, false); break;
    case 'ap-export-all': apExport(id, true); break;
    case 'ap-hire': AP.hire = null; apHireCheck(id, false, false); break;
    case 'ap-hire-all': AP.hire = null; apHireCheck(id, true, false); break;
    case 'ap-hire-replace': apHireCheck(id, false, true); break;
    case 'ap-hire-recheck': if (AP.hire && !apHireBusy()) { const keepId = AP.hire.id, ids0 = AP.hire.ids || []; AP.hire.file = null; apHireCheck(keepId, ids0.length > 1, true, ids0); } break;
    case 'ap-hire-import': apHireDo('import'); break;
    case 'ap-hire-status': apHireDo('status'); break;
    case 'ap-hire-cancel': apHireDo('cancel'); break;
    case 'ap-hire-zip': apHireZip(); break;
    case 'ap-hire-x': if (!apHireBusy()) { AP.hire = null; refreshDrawer(); } break;
    case 'onb-new': { const h1 = onbEnsure(id, true); if (h1) toast('已換新報到連結，舊連結不能再用'); refreshDrawer(); break; }
    case 'offer-test': offerQueue(id, 'test'); break;
    case 'offer-formal': if (OFFER_FORMAL) offerQueue(id, 'formal'); break;
    case 'offer-formal-yes': if (OFFER_FORMAL && OF.confirmId === id) offerQueue(id, 'formal', true); break;
    case 'offer-formal-no': OF.confirmId = ''; refreshDrawer(); break;
    case 'offer-cancel': saveHire(id, r => { if (r.offer && r.offer.st === 'queued') r.offer.st = 'canceled'; }); pullFromStore(); refreshDrawer(); break;
    case 'offer-pdf': photoOf(b.dataset.fid); refreshDrawer(); break;
    case 'offer-chat': { const h1 = S.hires.get(id); if (h1 && h1.offer && !hireSend(h1, offerChatText(h1))) toast('找不到 104 履歷或聊聊對話'); break; }
    case 'cancel': S.confirm = null; refreshDrawer(); break;
    case 'toggle-id': S.showId = !S.showId; refreshDrawer(); break;
  }
});
$('#d-close').addEventListener('click', () => closeDrawer());
// Offer 欄位：打到一半畫面重畫也不會不見
const ofDraft = e => { const k = e.target.dataset && e.target.dataset.of; if (!k || !S.openId) return; (OF.drafts[S.openId] = OF.drafts[S.openId] || {})[k] = e.target.value; };
$('#d-dyn').addEventListener('input', ofDraft);
$('#d-dyn').addEventListener('change', ofDraft);
// 勞健保加保：換「加保格式」「外籍別」就先存起來重畫（二合一不用填健保投保金額，「還缺」和匯出按鈕跟著更新）
$('#d-dyn').addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.ins; if ((k === 'type' || k === 'foreign') && S.openId && canEdit()) insSave(S.openId, true); });
$('#obm').addEventListener('click', e => {
  if (e.target.closest('[data-ob-close]')) { closeOb(); return; }
  if (e.target.closest('#ob-send')) sendOb(false);
  else if (e.target.closest('#ob-manual')) sendOb(true);
  else if (e.target.closest('#ob-guide-manual')) guideManual();
});
$('#obm').addEventListener('change', e => {
  const t = e.target;
  if (t.name === 'ob-mode') { OBM.mode = t.value; OBM.err = ''; renderOb(true); }
  else if (t.id === 'ob-tpl') { OBM.tplId = t.value; const ta = $('#ob-text'); ta.value = obTplText(); $('#ob-count').textContent = `${ta.value.length}/1000`; }
});
$('#obm').addEventListener('input', e => { if (e.target.id === 'ob-text') $('#ob-count').textContent = `${e.target.value.length}/1000`; });
$('#chat-panel').addEventListener('click', e => {
  if (e.target.closest('[data-chat-all]')) { S.chatAll = !S.chatAll; renderChat(); return; }
  const b = e.target.closest('[data-chat-reply]'); if (!b || !canEdit()) return;
  const c = S.chat.items.find(x => x.id === b.dataset.chatReply);
  if (c) openOb('chat', chatRow(c));
});
$('#board').addEventListener('click', e => {
  const b = e.target.closest('[data-ob]'); if (!b || !canEdit()) return;
  e.stopPropagation();
  const act = b.dataset.ob;
  if (act === 'manual') {   // 小幫手送不出去：改成自己在 104 送
    const cur = ST.get('outbox', b.dataset.obId), o = normOb(cur);
    if (!o || o.status !== 'failed' || !o.text || !is104(o.to.cv)) { toast('這筆沒有內容或 104 履歷連結，不能手動送'); return; }
    const how = manualSend(o.text, o.to.cv, o.type);
    obUpdate(o.id, {status:'sent', via:'manual', sentAt:Date.now(), result:'在 104 手動送出'});
    toast(how, () => obUpdate(o.id, {status:'failed', via:'', sentAt:0, result:o.result}), 15000);
    return;
  }
  if (act === 'chat') { const r = rowById(b.dataset.row), c = S.chat.items.find(x => x.id === b.dataset.room); if (r && c) openOb('chat', Object.assign({}, r, {chat:c})); return; }
  if (act === 'retry') { obUpdate(b.dataset.obId, {status:'queued', tries:0, result:''}); toast('已重新排入送出'); return; }
  if (act === 'cancel') { const cur = ST.get('outbox', b.dataset.obId); if (cur && cur.status === 'queued') { obUpdate(b.dataset.obId, {status:'canceled'}); toast('已取消送出'); } else toast('已經在送出中，來不及取消'); return; }
  if (act === 'hide') {   // 從「邀約中／已約面試」移除：這個人所有還沒移除的邀約都標起來（排隊中的順便取消），可以復原
    const r = rowById(b.dataset.row); if (!r || !r.ob) return;
    const pk = obPerson(r.ob), now = Date.now();
    const olds = S.outbox.filter(o => o.type === 'invite' && obPerson(o) === pk && !o.hide).map(o => ({id:o.id, status:o.status}));
    olds.forEach(x => obUpdate(x.id, Object.assign({hide:now}, x.status === 'queued' ? {status:'canceled'} : {})));
    toast(`已移除 ${r.name}`, () => olds.forEach(x => obUpdate(x.id, {hide:0, status:x.status})), 10000);
    return;
  }
  openOb(act, rowById(b.dataset.row));
}, true);
$('#users-view').addEventListener('click', async e => {
  const b = e.target.closest('[data-u]'); if (!b || !isAdmin()) return;
  const act = b.dataset.u, id = b.dataset.id;
  if (act === 'rk-new') { if (RN.configured) { RK.confirm = true; renderUsers(); } else rkNew(); }
  else if (act === 'rk-new-yes') rkNew();
  else if (act === 'rk-cancel') { RK.confirm = false; renderUsers(); }
  else if (act === 'reply-tpl-make') {
    let n = S.tpl.reduce((m, t) => Math.max(m, t.order), 0);
    const add = REPLY_TPLS.filter(t => !S.tpl.some(x => x.id === t.id)).map(t => Object.assign({}, t, {order: ++n, updatedAt:Date.now(), updatedBy:myName()}));
    if (add.length) { ST.saveMany('tpl', add); TE.open = add[0].id; TE.msg = '已建立，可以直接修改文字後按「儲存」。'; }
    pullFromStore(); renderUsers();
  }
  else if (act === 'te-add') {
    const nid = rid('t');
    ST.save('tpl', {id:nid, kind:'message', title:'新範本', text:'', order:S.tpl.reduce((m, t) => Math.max(m, t.order), 0) + 1, updatedAt:Date.now(), updatedBy:myName()});
    TE.open = nid; pullFromStore(); renderUsers();
  }
  else if (act === 'te-save') {
    const cur = ST.get('tpl', id); if (!cur) return;
    const d = TE.drafts[id] || {}, title = str(d.title != null ? d.title : cur.title);
    if (!title) { TE.msg = '請填範本名稱。'; renderUsers(); return; }
    ST.save('tpl', Object.assign(JSON.parse(JSON.stringify(cur)), {title, kind: d.kind || cur.kind, text: d.text != null ? d.text : cur.text, updatedAt:Date.now(), updatedBy:myName()}));
    delete TE.drafts[id]; TE.msg = `已儲存「${title}」。`; pullFromStore(); renderUsers();
  }
  else if (act === 'te-del') { TE.confirm = id; renderUsers(); }
  else if (act === 'te-del-yes') { ST.remove('tpl', id); delete TE.drafts[id]; TE.confirm = ''; TE.msg = '已刪除範本。'; pullFromStore(); renderUsers(); }
  else if (act === 'te-cancel') { TE.confirm = ''; renderUsers(); }
  else if (act === 'ai-test') {
    AT.text = ($('#at-text') || {}).value || AT.text;
    AT.busy = true; AT.msg = ''; AT.result = null; renderUsers();
    try { const j = await AU.api('aiTest', {text:AT.text}); AT.result = j.result; AT.msg = ''; AT.err = false; }
    catch (err) { AT.msg = err.message; AT.err = true; }
    AT.busy = false; renderUsers();
  }
});
async function rkNew(){
  RK.busy = true; RK.confirm = false; RK.msg = '產生中…'; renderUsers();
  try { const j = await AU.api('runnerKeyNew', {}); RK.key = j.key; applyRunnerStatus({rn:j.runner}); RK.msg = ''; }
  catch (err) { RK.msg = err.message; }
  RK.busy = false; renderUsers();
}
$('#users-view').addEventListener('input', e => {
  const t = e.target;
  if (t.dataset && t.dataset.te && t.dataset.id) (TE.drafts[t.dataset.id] = TE.drafts[t.dataset.id] || {})[t.dataset.te] = t.value;
  else if (t.id === 'at-text') AT.text = t.value;
});
$('#users-view').addEventListener('change', e => {
  const t = e.target;
  if (t.classList && t.classList.contains('ob-cfg')) saveCfg();
  else if (t.dataset && t.dataset.te === 'kind' && t.dataset.id) (TE.drafts[t.dataset.id] = TE.drafts[t.dataset.id] || {}).kind = t.value;
});
$('#users-view').addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('details.tpl-ed')) { if (d.open) TE.open = d.dataset.tpl; else if (TE.open === d.dataset.tpl) TE.open = ''; } }, true);
$('#manual-view').addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'mn-q') { S.mnQ = t.value.trim(); renderManual(); return; }
  if (!S.mnEdit || !/^mnf-/.test(t.id)) return;
  mnField(t);
});
/** 表單欄位 → 草稿（input 和 change 都會叫，要能重複叫） */
function mnField(t){
  if (!S.mnEdit || !/^mnf-/.test(t.id)) return;
  const d = S.mnEdit.d, pm = t.id.match(/^mnf-p(\d+)-(\w+)$/), mo = t.id.match(/^mnf-mo-(\d+)$/);
  if (pm) { if (d.parts[+pm[1]]) d.parts[+pm[1]][pm[2]] = t.value; }
  else if (t.id === 'mnf-cyc') { if (d.cyc !== t.value) { d.cyc = t.value; S.mnErr = ''; renderManual(); } return; }
  else if (t.id === 'mnf-wd') d.wd = parseInt(t.value, 10);
  else if (t.id === 'mnf-dd') { const v = parseInt(t.value, 10); d.dd = v >= 1 && v <= 31 ? v : 0; }
  else if (mo) { const m = +mo[1]; d.mos = d.mos.filter(x => x !== m); if (t.checked) d.mos.push(m); }
  else d[t.id.slice(4)] = t.value;
  const pz = $('#mnf-parse'); if (pz) pz.textContent = mnParseText(d);
}
$('#manual-view').addEventListener('change', e => mnField(e.target));
$('#manual-view').addEventListener('submit', e => { if (e.target.id === 'mn-form') { e.preventDefault(); mnSave(); } else if (e.target.id === 'lk-form') { e.preventDefault(); lkSave(); } });
$('#manual-view').addEventListener('keydown', e => {
  const tb = e.target.closest && e.target.closest('[data-mn-tab]');
  if (tb && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); S.mnTab = S.mnTab === 'map' ? 'list' : 'map'; renderManual(); const b = document.getElementById('mn-tab-' + S.mnTab); if (b) b.focus(); return; }
  if (e.key === 'Escape' && S.mnEdit && e.target.closest('#mn-form')) { e.preventDefault(); mnStopEdit(); }
  else if (e.key === 'Escape' && S.lkEdit && e.target.closest('#lk-form')) { e.preventDefault(); lkStop(); }
});
$('#manual-view').addEventListener('input', e => { const k = ({'lkf-title':'title', 'lkf-url':'url', 'lkf-note':'note'})[e.target.id]; if (k && S.lkEdit) S.lkEdit[k] = e.target.value; });
$('#manual-view').addEventListener('click', e => {
  const b = e.target.closest('[data-lk]');
  if (!b) return;
  const act = b.dataset.lk;
  if (act === 'add') lkStart('');
  else if (act === 'edit') lkStart(b.dataset.id);
  else if (act === 'cancel') lkStop();
  else if (act === 'del') lkDelete();
});
$('#manual-view').addEventListener('click', e => {
  const tb = e.target.closest('[data-mn-tab]');   // v111：工作清單｜水管圖
  if (tb) { S.mnTab = tb.dataset.mnTab; renderManual(); const b = document.getElementById('mn-tab-' + S.mnTab); if (b) b.focus(); return; }
  const sp = e.target.closest('[data-spot]');   // 程序裡的看板位置、按鈕名稱
  if (sp) { goSpot(sp.dataset.spot, sp.dataset.spotBtn); return; }
  const rt = e.target.closest('[data-mn-rt]');   // 到例行工作打勾
  if (rt) { S.rtFocus = 'rt:' + rt.dataset.mnRt; setView('routine'); return; }
  const nb = e.target.closest('[data-mn-nf]');   // 設 LINE 提醒：到例行工作的 LINE 定時通知，帶入這一項
  if (nb && canRoutine()) { setView('routine'); nfStart(''); nfFromManual(nb.dataset.mnNf); renderRoutine(); const el = $('#nff-title'); if (el) { el.focus(); el.closest('.nf-card').scrollIntoView({block:'start'}); } return; }
  const b = e.target.closest('[data-mn-act]');
  if (!b) return;
  const act = b.dataset.mnAct;
  if (act === 'add') mnStartEdit('');
  else if (act === 'edit') { e.preventDefault(); mnStartEdit(b.dataset.id); }
  else if (act === 'cancel') mnStopEdit();
  else if (act === 'del') mnDelete();
  else if (act === 'part-add' && S.mnEdit) { S.mnEdit.d.parts.push({}); renderManual(); const el = $(`#mnf-p${S.mnEdit.d.parts.length - 1}-desc`); if (el) el.focus(); }
  else if (act === 'part-del' && S.mnEdit) { S.mnEdit.d.parts.splice(+b.dataset.n, 1); if (!S.mnEdit.d.parts.length) S.mnEdit.d.parts.push({}); renderManual(); }
});
$('#manual-view').addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('details.mn-item')) { if (d.open) S.mnOpen.add(d.dataset.mn); else S.mnOpen.delete(d.dataset.mn); } }, true);
document.addEventListener('click', e => {
  const c = e.target.closest('[data-copy]');
  if (!c) return;
  const v = c.dataset.copy;
  Promise.resolve(navigator.clipboard && navigator.clipboard.writeText(v)).then(() => toast('已複製路徑')).catch(() => toast('無法自動複製，請手動選取'));
});
$('#routine-view').addEventListener('click', e => { const pp = e.target.closest('[data-pipe]'); if (pp) { pipeClick(pp); return; } const sp = e.target.closest('[data-spot]'); if (sp) { const ol = sp.closest('ol[data-pipe-rt]'); if (ol) S.pipeOn = {freq:ol.dataset.freq, ck:ol.dataset.ck}; goSpot(sp.dataset.spot, sp.dataset.spotBtn); return; } const g = e.target.closest('[data-mn-go2]'); if (g) { S.mnFocus = g.dataset.mnGo2; S.mnOpen.add(S.mnFocus); setView('manual'); mnStartEdit(g.dataset.mnGo2); return; } const b = e.target.closest('[data-mn-open]'); if (!b) return; const id = b.dataset.mnOpen; pipeOpen(id, !S.rtMn.has(id)); if (S.rtMn.has(id)) S.rtMn.delete(id); else S.rtMn.add(id); renderRoutine(); });
$('#d-job').addEventListener('change', e => {
  const id = S.openId, t = e.target;
  if (!id || S.creating || !canEdit() || !S.hires.has(id)) return;
  if (t.id === 'job-sel') { const v = t.value; saveHire(id, r => { r.crit = Object.assign({}, obj(r.crit), {job:v}); }); return; }
  const k = t.dataset.crit;
  if (k) saveHire(id, r => { const c = obj(r.crit), ok = new Set(Array.isArray(c.ok) ? c.ok : []); if (t.checked) ok.add(k); else ok.delete(k); r.crit = Object.assign({}, c, {ok:[...ok]}); });
});
$('#users-view').addEventListener('click', e => {
  const b = e.target.closest('[data-j]'); if (!b || !isAdmin()) return;
  const id = b.dataset.id, cur = id ? ST.get('jobs', id) : null;
  switch (b.dataset.j) {
    case 'add': {
      const nid = rid('j'), now = Date.now();
      ST.save('jobs', {id:nid, title:'新職缺', keys:'', text:'#必要條件\n- ', order:S.jobs.reduce((m, j) => Math.max(m, j.order), 0) + 1, updatedAt:now, updatedBy:myName()});
      JE.open = nid; JE.msg = ''; pullFromStore(); renderUsers();
      const el = document.getElementById('je-title-' + nid); if (el) el.select();
      break;
    }
    case 'save': {
      if (!cur) return;
      const d = JE.drafts[id] || {}, title = str(d.title != null ? d.title : cur.title);
      if (!title) { JE.msg = '請填職缺名稱。'; JE.msgErr = true; renderUsers(); return; }
      ST.save('jobs', Object.assign(JSON.parse(JSON.stringify(cur)), {title, keys:str(d.keys != null ? d.keys : cur.keys), text: d.text != null ? d.text : cur.text, updatedAt:Date.now(), updatedBy:myName()}));
      delete JE.drafts[id]; JE.msg = `已儲存「${title}」。`; JE.msgErr = false; pullFromStore(); renderUsers();
      break;
    }
    case 'del': JE.confirm = id; renderUsers(); break;
    case 'del-yes': if (cur) ST.remove('jobs', id); delete JE.drafts[id]; JE.confirm = ''; JE.msg = '已刪除。'; JE.msgErr = false; pullFromStore(); renderUsers(); break;
    case 'cancel': JE.confirm = ''; renderUsers(); break;
  }
});
$('#users-view').addEventListener('input', e => { const t = e.target; if (t.dataset && t.dataset.je && t.dataset.id) (JE.drafts[t.dataset.id] = JE.drafts[t.dataset.id] || {})[t.dataset.je] = t.value; });
$('#users-view').addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('details.job-ed')) { if (d.open) JE.open = d.dataset.job; else if (JE.open === d.dataset.job) JE.open = ''; } }, true);
$('#iv-form').addEventListener('submit', e => { e.preventDefault(); saveIv(false); });
$('#iv-form').addEventListener('change', () => saveIv(true));
$('#info-form').addEventListener('submit', e => {
  e.preventDefault();
  if (!canEdit()) return;
  const v = readForm();
  if (!v.name) { setSaveState('請填寫姓名', true); $('#f-name').focus(); return; }
  if (S.creating) {
    const id = rid('h'), now = Date.now(), by = myName();
    ST.save('hires', {id, ...v, stage:'interview', result:'pending', docs:{}, steps:{}, createdAt:now, createdBy:by, updatedAt:now, updatedBy:by});
    S.tabs.recruit = 'interview';
    toast(`已新增 ${v.name}，可以開始填寫面試評語`);
    pullFromStore(); render();
    openDrawer(id, 'comment');
  } else {
    const h = S.hires.get(S.openId); if (!h) return;
    const changed = {};
    for (const k of Object.keys(v)) if (v[k] !== h[k]) changed[k] = v[k];
    if (!Object.keys(changed).length) { setSaveState('沒有變更'); return; }
    saveHire(h.id, r => Object.assign(r, changed));
    setSaveState('已儲存');
  }
});
$('#file-cam').addEventListener('change', e => handleFiles(e.target));
$('#file-pick').addEventListener('change', e => handleFiles(e.target));
$('#lightbox').addEventListener('click', e => { if (e.target.id !== 'lb-img') closeLightbox(); });
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!$('#lightbox').hidden) closeLightbox();
  else if (NAG.open) nagClose(true);
  else if (!$('#umodal').hidden) closeUserForm();
  else if (!$('#obm').hidden) closeOb();
  else if (!$('#slm').hidden) closeSlots();
  else if (!$('#rsm').hidden) closeRs();
  else if (!$('#imp').hidden) closeImport();
  else if (!$('#drawer').hidden) closeDrawer();
});
$('#slot-btn').addEventListener('click', openSlots);
$('#slm').addEventListener('click', e => {
  if (e.target.closest('[data-sl-close]')) { closeSlots(); return; }
  const b = e.target.closest('[data-sl]'); if (!b) return;
  const id = b.dataset.id, cur = id ? ST.get('slots', id) : null, d = b.dataset.d;
  switch (b.dataset.sl) {
    case 'rg-add': {
      slReadWeek();
      const rs = SL.wk.days[d], last = rs.length ? slHm(rs[rs.length - 1][1]) : -1;
      if (last < 0) rs.push(['09:00', '17:00']);
      else if (last + SL.wk.dur < 24 * 60) rs.push([slFmt(last), slFmt(last + SL.wk.dur)]);
      SL.dirty = true; renderSlots(); break;
    }
    case 'rg-del': slReadWeek(); SL.wk.days[d].splice(+b.dataset.i, 1); SL.dirty = true; renderSlots(); break;
    case 'cp': slReadWeek(); SL.copyFrom = +d; renderSlots(); break;
    case 'cp-yes': {
      slReadWeek();
      const to = [...document.querySelectorAll('#sl-body .sw-cp:checked')].map(x => x.value);
      to.forEach(x => { SL.wk.days[x] = JSON.parse(JSON.stringify(SL.wk.days[d])); });
      SL.copyFrom = null; if (to.length) SL.dirty = true; renderSlots(); break;
    }
    case 'cp-no': slReadWeek(); SL.copyFrom = null; renderSlots(); break;
    case 'wk-save': slSaveWeek(); break;
    case 'wk-reset': SL.dirty = false; SL.copyFrom = null; SL.wk = JSON.parse(JSON.stringify(slWeekStored() || slEmptyWeek())); SL.msg = ''; renderSlots(); break;
    case 'day-close': case 'day-open': {
      const close = b.dataset.sl === 'day-close';
      slotList().filter(s => s.date === b.dataset.date && s.closed !== close).forEach(s => slToggle(s, close));
      SL.msg = `${dayLabel(b.dataset.date)} ${close ? '已關閉，應徵者不能選這一天' : '已重新開放'}。`; SL.msgErr = false;
      renderSlots(); break;
    }
    case 'copy': {
      const inp = $('#sl-url');
      Promise.resolve(navigator.clipboard && navigator.clipboard.writeText(inp.value)).then(() => toast('已複製應徵連結')).catch(() => { inp.select(); toast('請按 Ctrl+C 複製'); });
      break;
    }
    case 'toggle': { const s = slotList().find(x => x.id === id); if (s) { slToggle(s, !s.closed); renderSlots(); } break; }
    case 'del': SL.confirm = id; renderSlots(); break;
    case 'del-yes': if (cur) ST.remove('slots', id); SL.confirm = null; renderSlots(); break;
    case 'cancel': SL.confirm = null; renderSlots(); break;
    case 'open': if (S.hires.has(id)) { closeSlots(); openDrawer(id, S.hires.get(id).stage === 'interview' ? 'comment' : null); } break;
  }
});
$('#slm').addEventListener('submit', e => { if (e.target.id === 'sl-form') { e.preventDefault(); addSlots(); } });
$('#slm').addEventListener('change', e => { if (e.target.closest('.sw') && !e.target.classList.contains('sw-cp')) slWeekEdited(false); });
$('#imp-close').addEventListener('click', closeImport);
$('#imp-cancel').addEventListener('click', closeImport);
$('#imp').addEventListener('click', e => { if (e.target.closest('[data-imp-close]')) closeImport(); });
$('#imp-paste').addEventListener('input', e => {
  clearTimeout(impTimer);
  const v = e.target.value;
  impTimer = setTimeout(() => { if (S.imp) { $('#imp-file-name').textContent = ''; loadImportText(v); } }, 250);
});
$('#imp-file-btn').addEventListener('click', () => $('#imp-file').click());
$('#imp-file').addEventListener('change', async e => {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file || !S.imp) return;
  if (/\.xlsx?$/i.test(file.name)) { setImpMsg('請把試算表下載成 CSV 格式（檔案 → 下載 → 逗號分隔值 .csv），或直接複製貼上。', true); return; }
  setImpMsg('讀取中…');
  try {
    const text = await readImportFile(file);
    if (!S.imp) return;
    $('#imp-paste').value = '';
    $('#imp-file-name').textContent = file.name;
    loadImportText(text);
  } catch (err) {
    setImpMsg(err && err.message === 'nocsv' ? 'ZIP 檔裡找不到 CSV 檔。' : '讀不到這個檔案，請改用複製貼上。', true);
  }
});
$('#imp-preview').addEventListener('change', e => {
  const t = e.target;
  if (!S.imp) return;
  if (t.id === 'imp-all') { S.imp.sel = new Set(t.checked ? freshIdx() : []); renderImportPreview(); return; }
  const i = +t.dataset.i;
  if (!Number.isInteger(i)) return;
  if (t.checked) S.imp.sel.add(i); else S.imp.sel.delete(i);
  updateImpGo();
  const all = $('#imp-all');
  if (all) all.checked = S.imp.rows.every((r, j) => S.hires.has(r.id) || S.imp.sel.has(j));
});
$('#imp-go').addEventListener('click', runImport);

/* ================= 新人加保提醒（v119） =================
 * 2026-12-18 使用者：「若有新進人員入職勞保一定要加」「4點前若流程沒完成每30分跳提醒」。
 * 到職日是今天或已經過了、新人流程還沒走到「已完成」（按「已完成加保」）的人：看板開著時跳出提醒視窗 #insn，
 *   按「知道了」或關掉後 30 分鐘再跳，直到流程完成。到職當天下午 4 點是加保期限；過了 4 點還沒完成也繼續提醒（勞保要到職當天加）。
 *   還在 Offer（報到日到了還沒按「已報到」）的人也算：報到當天一樣要加保。
 * 只提醒有「人事資料編輯」權限的人；雲端資料讀完（S.loaded）才算，免得剛打開時用舊資料誤報。
 * 同一台電腦開好幾個分頁：localStorage hr.insNag＝{at 上次跳出, ack 上次按知道了}，30 分鐘只算一次；一個分頁按「知道了」，其他分頁的視窗跟著關。
 * 分頁不在前面時，允許過桌面通知的話另外發一則系統通知（只寫人數，不寫姓名）。看板沒開就不會提醒。 */
const NAG = {MS:30 * 60000, KEY:'hr.insNag', DUE:16 * 60, open:false, back:null, html:''};
function insDue(){
  const t = today(), out = [];
  for (const h of S.hires.values()) {
    if (h.stage === 'offer') { const p = planStart(h); if (isDate(p) && p <= t) out.push({h, d:p, wait:true}); continue; }
    if (ACTIVE.includes(h.stage) && isDate(h.startDate) && h.startDate <= t) out.push({h, d:h.startDate});
  }
  return out.sort((a, b) => cmpDate(a.d, b.d) || (nm(a.h) < nm(b.h) ? -1 : 1));
}
const nagGet = () => { try { const o = JSON.parse(localStorage.getItem(NAG.KEY) || '{}') || {}; return {at:Number(o.at) || 0, ack:Number(o.ack) || 0}; } catch { return {at:0, ack:0}; } };
const nagSet = o => { try { localStorage.setItem(NAG.KEY, JSON.stringify(o)); } catch {} };
/** 離下午 4 點還有幾分鐘（過了是負的） */
const nagLeft = () => { const n = new Date(); return NAG.DUE - (n.getHours() * 60 + n.getMinutes()); };
const nagHM = m => (m >= 60 ? `${Math.floor(m / 60)} 小時` : '') + (m % 60 ? `${m >= 60 ? ' ' : ''}${m % 60} 分鐘` : '');
function nagHTML(due){
  const t = today(), left = nagLeft(), nT = due.filter(x => x.d === t).length;
  const head = nT
    ? (left > 0 ? `<p>勞保、就保要在到職當天加保：請在<b>今天下午 4 點前</b>把流程做完（還有 ${nagHM(left)}）。</p>` : '<p><b>已經過下午 4 點</b>，今天到職的人還沒完成加保，請馬上申報。</p>')
    : '<p>下面的人已經到職，還沒完成加保，請馬上申報。</p>';
  const rows = due.map(x => {
    const late = dayDiff(x.d, t);
    const st = x.wait ? (late ? `預計 ${md(x.d)} 報到・還沒按「已報到」` : '今天報到・還沒按「已報到」') : late ? `已到職 ${late} 天・未加保` : '今日到職・須當日加保';
    const where = x.wait ? '流程停在「Offer」' : `流程停在「${TITLE[x.h.stage] || x.h.stage}」`;
    const role = [x.h.position, x.h.dept].filter(Boolean).join('・');
    return `<li><div class="in-who"><button class="link" type="button" data-in-open="${esc(x.h.id)}">${esc(nm(x.h))}</button>${role ? `<span class="muted">${esc(role)}</span>` : ''}</div><div class="chips">${chip(st, late || (nT && left <= 0) ? 'danger' : 'warn')}${chip(where)}</div></li>`;
  }).join('');
  const sys = 'Notification' in window && Notification.permission === 'default'
    ? '<button class="btn" type="button" data-in-notify="1">切到別的視窗時也跳桌面通知</button>' : '';
  return `${head}<ul class="in-list">${rows}</ul>
    <p class="muted">點名字打開詳細資料，一步一步按到「已完成加保」，提醒就會停。還沒做完的話，每 30 分鐘提醒一次。</p>
    <div class="in-act">${sys}<button class="btn primary" type="button" data-in-ack="1">知道了，30 分鐘後再提醒</button></div>`;
}
function nagShow(due){
  const html = nagHTML(due), body = $('#in-body');
  if (html !== NAG.html) {   // 內容變了才重畫（倒數的分鐘、有人做完）；焦點留在同一個按鈕
    const a = document.activeElement, k = a && body.contains(a) ? ['data-in-open', 'data-in-notify', 'data-in-ack'].map(n => a.hasAttribute(n) ? `[${n}="${CSS.escape(a.getAttribute(n))}"]` : '').find(Boolean) : '';
    body.innerHTML = html; NAG.html = html;
    if (k) { const b = body.querySelector(k); if (b) b.focus({preventScroll:true}); }
  }
  if (NAG.open) return;
  NAG.open = true; NAG.back = document.activeElement;
  $('#insn').hidden = false; document.documentElement.classList.add('lock');
  const b = body.querySelector('[data-in-ack]'); if (b) b.focus({preventScroll:true});
}
function nagClose(ack){
  if (ack) nagSet(Object.assign(nagGet(), {ack:Date.now()}));
  if (!NAG.open) return;
  NAG.open = false; NAG.html = ''; $('#insn').hidden = true;
  if ($('#drawer').hidden && !document.querySelector('.modal:not([hidden])')) document.documentElement.classList.remove('lock');
  const b = NAG.back; NAG.back = null;
  if (b && b.isConnected && b.focus) b.focus({preventScroll:true});
}
function nagSys(due){
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const t = today(), nT = due.filter(x => x.d === t).length, nL = due.length - nT;
  const body = [nT && `${nT} 位今天到職`, nL && `${nL} 位已經到職`].filter(Boolean).join('、') + '，還沒完成勞保加保。' + (nT && nagLeft() > 0 ? '請在下午 4 點前完成。' : '請馬上申報。');
  const opt = {body, tag:'hr-insnag', renotify:true, requireInteraction:true, icon:'icons/icon-192.png'};
  try { const x = new Notification('新人勞保還沒加保', opt); x.onclick = () => { window.focus(); x.close(); }; }
  catch { if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(r => r && r.showNotification('新人勞保還沒加保', opt)).catch(() => {}); }
}
/** 每分鐘看一次：該跳就跳；視窗開著時更新內容；全部做完就關掉 */
function nagTick(){
  if (!S.loaded || !canEdit()) { if (NAG.open) nagClose(false); return; }
  const due = insDue();
  if (!due.length) { if (NAG.open) nagClose(false); return; }
  const n = nagGet(), now = Date.now();
  if (now - Math.max(n.at, n.ack) >= NAG.MS) { nagSet({at:now, ack:n.ack}); nagShow(due); if (document.hidden) nagSys(due); return; }
  if (NAG.open || (n.at > n.ack && !document.hidden)) nagShow(due);   // 別的分頁剛跳出、還沒按「知道了」：這個分頁在前面就也顯示
}
$('#insn').addEventListener('click', e => {
  const o = e.target.closest('[data-in-open]');
  if (o) { const id = o.dataset.inOpen; nagClose(true); if (S.hires.has(id)) { closeSlots(); openDrawer(id); } return; }
  if (e.target.closest('[data-in-notify]')) { Notification.requestPermission().then(() => { NAG.html = ''; const due = insDue(); if (due.length && NAG.open) nagShow(due); }).catch(() => {}); return; }
  if (e.target.closest('[data-in-ack]')) nagClose(true);
});
window.addEventListener('storage', e => { if (e.key === NAG.KEY && NAG.open) { const n = nagGet(); if (n.ack >= n.at) nagClose(false); } });
setInterval(nagTick, 60000);

/* ================= 啟動 ================= */
/** 雲端有新資料（同事修改、新人用報到連結上傳文件）：打開中的詳細資料跟著更新；正在詳細資料裡打字時先不重畫 */
function refreshDrawerRemote(){
  if ($('#drawer').hidden || !S.openId || S.creating) return;
  const a = document.activeElement;
  if (a && a.closest && a.closest('#d-dyn, #d-foot, #d-job') && a.matches('textarea, select, input:not([type="checkbox"]):not([type="radio"])')) return;
  refreshDrawer();
}
ST.on((type, p) => {
  if (type === 'change') { pullFromStore(); schedule(); if (p && !p.local && (p.keys || []).includes('hires')) refreshDrawerRemote(); if (NAG.open) nagTick(); }
  else if (type === 'status') { renderSync(); const l = !!ST.status().loaded; if (l !== S.loaded) { pullFromStore(); schedule(); nagTick(); } }
  else if (type === 'conflict') toast('有同事同時修改了同一筆資料，已自動合併；同一個欄位以你的修改為準。');
});
AU.on(() => { U.list = null; schedule(); nagTick(); });
if (window.HRSched) HRSched.init({toast: m => toast(m)});
if (window.HRTemp) HRTemp.init({toast: m => toast(m)});
if (window.HROff) HROff.init({toast: (m, u) => toast(m, u), canEdit, canPii, me: myName, hires: () => [...S.hires.values()], inCount: () => S.loaded ? [...S.hires.values()].filter(h => ACTIVE.includes(h.stage)).length : 0, render});
S.view = viewFromHash();
pullFromStore(); render();
AU.ready.then(() => { S.view = viewFromHash(); pullFromStore(); render(); formSync(); });
// 打開 App、切回 App 時順便同步人事資料表與履歷篩選試算表（雲端後端另外每 10 分鐘同步一次）
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { formSync(); nagTick(); } });
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', () => { navigator.serviceWorker.register('service-worker.js').catch(() => {}); });
}
// 跨日（App 開著過午夜）時，「今天」和例行工作的期間跟著更新
let lastDay = today();
setInterval(() => { const d = today(); if (d !== lastDay) { lastDay = d; pullFromStore(); schedule(); } }, 60000);
})();
