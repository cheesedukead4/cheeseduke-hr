/*
 * 起士公爵｜檔期簽到的越南語（temp.html，v132，2026-12-31，使用者：「簽到頁面要可以切換越語版本」）
 * 要改翻譯改這個檔就好：左邊是簽到頁的中文（要跟 temp-page.js 裡 tt('…')、Mx('…') 的字一模一樣），右邊是越南語；{0}、{1} 是會換掉的字（名字、時間）。
 * 引號用直的（"）：中文字型的彎引號是全形，夾在越南語裡會空一大格。
 * MSG 是雲端後端回的中文訊息（Code.gs「檔期臨時工簽到」），後端改字這裡要跟著改；對不到的會照原本的中文顯示，請他拿給主管看。
 * JOB 是支援項目，存進紀錄的還是中文（總表、主管頁看得懂），只有畫面顯示越南語；看板新加的項目沒有翻譯就顯示中文。
 * 測試：開發工具 test-temp-vi.cjs（每一句都有翻譯、後端每一種訊息都對得到）、test-temp-vi.mjs（畫面上沒有漏掉的中文）。
 */
(function (root) {
'use strict';
const TEXT = {
  // 固定的字
  '起士公爵｜檔期簽到': 'Cheeseduke｜Chấm công',
  '檔期上下班簽到': 'Chấm công vào ca, tan ca',
  '讀取中…': 'Đang tải…',
  '上下班時間以系統收到的時間為準，自己不能改。按錯、忘了簽到或簽退，請找現場負責人或人資更正。': 'Giờ vào ca, tan ca tính theo giờ hệ thống nhận được, bạn không tự sửa được. Nếu bấm nhầm hoặc quên chấm công, hãy báo quản lý tại chỗ hoặc phòng nhân sự để sửa.',
  // 打卡的動作
  '上班': 'Vào ca', '下班': 'Tan ca', '休息': 'Nghỉ giải lao', '休息結束': 'Nghỉ xong', '中途離開': 'Rời đi giữa ca', '回來了': 'Đã quay lại', '開始休息': 'Bắt đầu nghỉ',
  '上班簽到完成': 'Đã chấm công vào ca', '下班簽到完成': 'Đã chấm công tan ca',
  '確定': 'Xác nhận', '取消': 'Hủy', '完成': 'Xong',
  // 時間、日期
  '{0} 分': '{0} phút', '{0} 小時': '{0} tiếng', '{0} 小時 {1} 分': '{0} tiếng {1} phút', '沒有': 'không có',
  '今天 {0}（{1}）': 'Hôm nay {1}, {0}', '{0}（{1}）': '{1} {0}', '{0} 起': 'từ ngày {0}', '{0} 年 {1} 月': 'Tháng {1}/{0}',
  // 打不開、還不能簽到
  '請掃現場的 QR Code': 'Hãy quét mã QR tại nơi làm việc',
  '這個網址少了簽到代碼。請用手機相機掃現場貼的 QR Code 打開，或請現場負責人把簽到連結傳給你。': 'Đường link này thiếu mã chấm công. Hãy dùng camera điện thoại quét mã QR dán tại nơi làm việc, hoặc nhờ quản lý tại chỗ gửi link cho bạn.',
  '現在不能簽到': 'Hiện chưa thể chấm công',
  '重新整理': 'Tải lại',
  '簽到系統還在更新，請稍後再試；先請現場負責人用紙本記下你的上下班時間。': 'Hệ thống chấm công đang cập nhật, vui lòng thử lại sau. Tạm thời hãy nhờ quản lý tại chỗ ghi giờ vào ca, tan ca của bạn ra giấy.',
  '簽到系統還在更新，請先請現場負責人用紙本記下你的時間。': 'Hệ thống chấm công đang cập nhật. Hãy nhờ quản lý tại chỗ ghi giờ của bạn ra giấy trước.',
  '讀不到簽到資料，請檢查網路後重新整理': 'Không tải được dữ liệu, hãy kiểm tra mạng rồi tải lại trang',
  '這個檔期 {0} 才開始，今天還不能簽到上班。': 'Đợt làm việc này bắt đầu từ ngày {0}, hôm nay chưa thể chấm công vào ca.',
  '這個檔期已經結束，不能再簽到上班；昨天晚班還沒簽退的人還是可以按「下班」。': 'Đợt làm việc này đã kết thúc, không thể chấm công vào ca nữa. Người làm ca đêm hôm qua chưa chấm công tan ca vẫn có thể bấm "Tan ca".',
  '沒有送出（網路不穩）。請確認網路後再按一次；一直不行請找現場負責人。': 'Chưa gửi được (mạng yếu). Hãy kiểm tra mạng rồi bấm lại; nếu vẫn không được, hãy báo quản lý tại chỗ.',
  '送出中，請稍等…': 'Đang gửi, vui lòng chờ…',
  // 打名字
  '輸入你的名字': 'Nhập tên của bạn',
  '例如：王小明': 'Ví dụ: Nguyễn Văn An',
  '打你的全名，每次都要打一模一樣。第一次簽到會請你選身分。': 'Nhập đầy đủ họ tên, lần nào cũng phải nhập giống hệt nhau (cả dấu). Lần đầu chấm công sẽ được hỏi bạn thuộc nhóm nào.',
  '<b>休息、中途離開也要打卡</b>，回來再按一次。': ' <b>Khi nghỉ giải lao hoặc rời đi giữa ca cũng phải chấm công</b>, quay lại thì bấm thêm một lần nữa.',
  '出勤紀錄（看我的打卡）': 'Xem lịch sử chấm công của tôi',
  '請先輸入你的名字': 'Hãy nhập tên của bạn trước',
  '請在名字後面加註記再按一次，例如「{0}（A11）」或「{0}2」，跟另一位分開。': 'Hãy thêm ghi chú sau tên rồi bấm lại, ví dụ "{0}（A11）" hoặc "{0}2", để phân biệt với người kia.',
  '公司同事來支援：這裡只統計檔期支援的時數，不會寫進 Apollo，<b>Apollo 的上下班卡照常要打</b>。': 'Nhân viên công ty đến hỗ trợ: trang này chỉ tính số giờ hỗ trợ, không ghi vào Apollo, <b>vẫn phải chấm công trên Apollo như bình thường</b>.',
  // 確認
  '{0}，{1}？': '{0}, {1}?',
  '填好上面三項再按「確定」。': 'Điền xong 3 mục ở trên rồi bấm "Xác nhận".',
  '填好上面再按「確定」。': 'Điền xong phần trên rồi bấm "Xác nhận".',
  '確認名字對了再按「確定」。': 'Kiểm tra đúng tên rồi bấm "Xác nhận".',
  '{0} {1}。': '{1} lúc {0}.',
  '幾點回來的？': 'Bạn quay lại lúc mấy giờ?',
  '早就回來了，忘了按？填時間': 'Đã quay lại từ trước nhưng quên bấm? Nhập giờ',
  '請填幾點回來的': 'Hãy nhập giờ bạn quay lại',
  '請選有沒有回來': 'Hãy chọn bạn có quay lại hay không',
  // 選部門、選人、第一次簽到、換手機
  '你是哪個部門？': 'Bạn thuộc bộ phận nào?', '不在上面': 'Không có trong danh sách',
  '你是哪一位？': 'Bạn là ai?', '名單裡有幾位叫「{0}」，請選你自己。': 'Trong danh sách có nhiều người tên "{0}", hãy chọn đúng tên của bạn.', '都不是，回上一步': 'Không phải ai cả, quay lại',
  '第一次簽到：你是？': 'Chấm công lần đầu: bạn là?',
  '名單裡還沒有「{0}」。請確認是<b>全名、沒有打錯</b>（打錯會變成另一個人），再選身分：': 'Danh sách chưa có "{0}". Hãy kiểm tra <b>đã nhập đủ họ tên và không sai</b> (nhập sai sẽ thành người khác), rồi chọn:',
  '公司同事來支援': 'Nhân viên công ty đến hỗ trợ', '外包（臨時工）': 'Nhân viên thời vụ (thuê ngoài)', '移工': 'Lao động nước ngoài', '臨時工': 'Nhân viên thời vụ',
  '名字打錯了，回去改': 'Nhập sai tên, quay lại sửa',
  '你們是同一個人嗎？': 'Hai người có phải là một không?',
  '這個檔期已經有一位「{0}」用別支手機簽到過。': 'Đã có một người tên "{0}" chấm công bằng điện thoại khác.',
  '是，是我（換了手機）': 'Đúng, là tôi (tôi đổi điện thoại)', '不是，我是另一位': 'Không, tôi là người khác',
  // 下班前填
  '{0}，下班前填一下': '{0}, hãy điền trước khi tan ca',
  '你 {0} {1}，還沒按「{2}」。幾點回來的？': 'Bạn đã "{1}" lúc {0} nhưng chưa bấm "{2}". Bạn quay lại lúc mấy giờ?',
  '有回來': 'Có quay lại', '沒有再回來': 'Không quay lại', '回來的時間': 'Giờ quay lại',
  '今天做了什麼、做了多少？': 'Hôm nay bạn đã làm gì, làm được bao nhiêu?',
  '例如：折黃金盒 72、裝盒 120': 'Ví dụ: gấp hộp 72, đóng hộp 120',
  '今天支援了哪些項目？（可以選好幾個）': 'Hôm nay bạn đã hỗ trợ những việc gì? (có thể chọn nhiều)',
  '其他（上面沒有的才寫）': 'Việc khác (chỉ ghi nếu không có ở trên)', '今天支援了什麼？': 'Hôm nay bạn đã hỗ trợ việc gì?', '例如：貼標籤': 'Ví dụ: dán nhãn',
  '選做過的，再填數量': 'Chọn việc đã làm rồi điền số lượng', '數量': 'Số lượng', '{0}的數量': 'Số lượng: {0}', '例如：貼標籤 50': 'Ví dụ: dán nhãn 50',
  '請選今天支援了哪些項目': 'Hãy chọn những việc bạn đã hỗ trợ hôm nay', '請寫今天支援了什麼': 'Hãy ghi hôm nay bạn đã hỗ trợ việc gì',
  '請寫今天做了什麼、做了多少': 'Hãy ghi hôm nay bạn đã làm gì, làm được bao nhiêu',
  '還沒寫數量（例如：裝盒 120）。真的沒有數量，再按一次「確定」就好': 'Chưa có số lượng (ví dụ: đóng hộp 120). Nếu thật sự không có số lượng, hãy bấm "Xác nhận" thêm một lần nữa',
  // 第 53 版後端才會用到
  '沒有休息': 'Không nghỉ', '休息多久？（吃飯、休息）': 'Nghỉ bao lâu? (ăn cơm, nghỉ)', '有沒有中途離開？（回去做別的事）': 'Có rời đi giữa ca không?', '其他': 'Khác', '幾分鐘': 'Bao nhiêu phút',
  '請選{0}多久': 'Hãy chọn thời gian: {0}', '{0}請填分鐘數，例如 45': '{0}: hãy nhập số phút, ví dụ 45',
  // 完成
  '{0}　{1}': '{0}<br>{1}',
  '今天總共 <b>{0}</b>': 'Tổng cộng hôm nay <b>{0}</b>',
  '休息 {0}{1}・中途離開 {2}': 'Nghỉ: {0}{1}, rời đi giữa ca: {2}', '（沒打休息卡，自動算）': ' (không chấm công nghỉ, tự động tính)',
  '今天上班 {0}{1}、下班 {2}，辛苦了！': 'Vào ca {0}{1}, tan ca {2}. Cảm ơn bạn đã vất vả!', '（昨天）': ' (hôm qua)',
  '休息完<b>再掃一次 QR Code</b>，按「休息結束」。': 'Nghỉ xong hãy <b>quét lại mã QR</b> rồi bấm "Nghỉ xong".',
  '回來時<b>再掃一次 QR Code</b>，按「回來了」。': 'Khi quay lại hãy <b>quét lại mã QR</b> rồi bấm "Đã quay lại".',
  '{0}–{1}，離開了 {2}。': '{0}–{1}, đã rời đi {2}.', '{0}–{1}，休息了 {2}。': '{0}–{1}, đã nghỉ {2}.',
  '休息、中途離開、下班都要再掃一次 QR Code 打卡。': 'Khi nghỉ giải lao, rời đi giữa ca và tan ca đều phải quét lại mã QR để chấm công.',
  '下班時記得再掃一次 QR Code，按「下班」。': 'Khi tan ca nhớ quét lại mã QR rồi bấm "Tan ca".',
  '已經把「{0}」加進這個檔期的名單；下次簽到打一樣的名字就好。': 'Đã thêm "{0}" vào danh sách; lần sau chấm công chỉ cần nhập đúng tên này.',
  '<b>Apollo 的上下班卡照常要打。</b>這裡只統計檔期支援的時數，不會寫進 Apollo。': '<b>Vẫn phải chấm công trên Apollo như bình thường.</b> Trang này chỉ tính số giờ hỗ trợ, không ghi vào Apollo.',
  '看我的出勤紀錄': 'Xem lịch sử chấm công của tôi',
  // 出勤紀錄
  '出勤紀錄': 'Lịch sử chấm công', '{0}的出勤紀錄': 'Lịch sử chấm công của {0}', '回到打卡': 'Quay lại chấm công',
  '昨天 {0}（{1}）上班，還沒下班': 'Vào ca hôm qua {1}, {0}, chưa tan ca',
  '今天還沒有打卡。': 'Hôm nay chưa chấm công.', '人資把今天的紀錄作廢了，不算時數。': 'Phòng nhân sự đã hủy bản ghi hôm nay, không tính giờ.', '人資作廢，不算時數': 'Đã bị hủy, không tính giờ',
  '沒有上班打卡': 'Không có giờ vào ca', '（自己補填的時間）': ' (giờ tự điền bổ sung)', '下班（隔天）': 'Tan ca (hôm sau)',
  '總共 <b>{0}</b>': 'Tổng cộng <b>{0}</b>',
  '<b>休息中</b>，回來要再打卡': '<b>Đang nghỉ</b>, quay lại phải chấm công', '<b>離開中</b>，回來要再打卡': '<b>Đang rời đi</b>, quay lại phải chấm công', '<b>還沒打下班卡</b>': '<b>Chưa chấm công tan ca</b>',
  '<b>少一次打卡，時數還沒算</b>，請找現場負責人或人資補': '<b>Thiếu một lần chấm công nên chưa tính giờ</b>, hãy báo quản lý tại chỗ hoặc phòng nhân sự bổ sung',
  '人資更正過這一天的時間': 'Phòng nhân sự đã sửa giờ của ngày này',
  '看上個月': 'Tháng trước', '看這個月': 'Tháng này', '{0} 天・共 <b>{1}</b>': '{0} ngày, tổng cộng <b>{1}</b>', '上班中': 'Đang làm', '少打卡': 'Thiếu', '這個月還沒有紀錄。': 'Tháng này chưa có bản ghi nào.',
  '只能看、不能改。時間不對、忘了打卡，請找現場負責人或人資更正。這裡只有「{0}」的紀錄，不是 Apollo 的。': 'Chỉ xem, không sửa được. Nếu sai giờ hoặc quên chấm công, hãy báo quản lý tại chỗ hoặc phòng nhân sự. Ở đây chỉ có bản ghi của "{0}", không phải của Apollo.',
  '讀不到紀錄，請確認網路後再試一次。': 'Không tải được, hãy kiểm tra mạng rồi thử lại.'
};
const BOSS = 'quản lý tại chỗ hoặc phòng nhân sự', ACT = {'開始休息':'Bắt đầu nghỉ', '休息結束':'Nghỉ xong', '中途離開':'Rời đi giữa ca', '回來了':'Đã quay lại'};
const act = s => ACT[s] || TEXT[s] || s;
const dm = s => s.replace(/^(\d+)\/(\d+)$/, '$2/$1');   // 月/日 → 日/月
const MSG = [
  [/^這個簽到連結已經停用了/, () => `Link chấm công này đã ngừng sử dụng, hãy báo ${BOSS}`],
  [/^請輸入你的名字$/, () => 'Hãy nhập tên của bạn'],
  [/^查詢次數太多/, () => 'Đã xem quá nhiều lần, vui lòng thử lại sau'],
  [/^這支手機有幾位「(.*)」簽到過/, n => `Điện thoại này có nhiều người tên "${n}" đã chấm công, hãy chọn đúng tên của bạn`],
  [/^這支手機沒有用「(.*)」簽到過/, n => `Điện thoại này chưa từng chấm công với tên "${n}" nên không xem được. Hãy kiểm tra lại tên và dùng đúng điện thoại bạn đã chấm công; nếu đã đổi điện thoại, hãy hỏi ${BOSS}`],
  [/^請按「上班」或「下班」$/, () => 'Hãy bấm "Vào ca" hoặc "Tan ca"'],
  [/^休息、暫離請填分鐘數/, () => 'Hãy nhập số phút nghỉ và rời đi (ví dụ 30)'],
  [/^簽到次數太多/, () => 'Đã chấm công quá nhiều lần, vui lòng thử lại sau'],
  [/^名字打錯太多次/, () => 'Nhập sai tên quá nhiều lần. Hãy thử lại sau 15 phút hoặc báo quản lý tại chỗ'],
  [/^系統忙碌中，請再按一次$/, () => 'Hệ thống đang bận, hãy bấm lại lần nữa'],
  [/^系統忙碌中，請稍後再試$/, () => 'Hệ thống đang bận, vui lòng thử lại sau'],
  [/^名單裡有兩個人叫「(.*)」，系統分不出來/, n => `Trong danh sách có 2 người tên "${n}", hệ thống không phân biệt được, hãy báo ${BOSS}`],
  [/^名單裡有幾位叫「(.*)」，請選你自己$/, n => `Trong danh sách có nhiều người tên "${n}", hãy chọn đúng tên của bạn`],
  [/^「(.*)」在這個檔期已經停用/, n => `Tên "${n}" đã ngừng sử dụng, hãy báo ${BOSS}`],
  [/^找不到「(.*)」的上班紀錄。.*還可以試 (\d+) 次/, (n, k) => `Không tìm thấy giờ vào ca của "${n}". Hãy nhập tên giống hệt lúc vào ca rồi thử lại (còn ${k} lần); nếu quên chấm công vào ca, hãy báo ${BOSS}`],
  [/^這個檔期 (\S+) 才開始，今天還不能簽到$/, d => `Đợt làm việc này bắt đầu từ ngày ${dm(d)}, hôm nay chưa thể chấm công`],
  [/^這個檔期已經結束了，不能再簽到上班$/, () => 'Đợt làm việc này đã kết thúc, không thể chấm công vào ca nữa'],
  [/^請選你的部門$/, () => 'Hãy chọn bộ phận của bạn'],
  [/^名單裡還沒有「(.*)」。第一次簽到/, n => `Danh sách chưa có "${n}". Lần đầu chấm công, hãy kiểm tra đã nhập đủ họ tên và không sai, rồi chọn nhóm của bạn`],
  [/^這支手機今天已經新增 (\d+) 個名字了/, k => `Hôm nay điện thoại này đã thêm ${k} tên. Người khác hãy dùng điện thoại của mình để chấm công, hoặc nhờ phòng nhân sự thêm tên trước`],
  [/^今天新加入的人太多了/, () => `Hôm nay có quá nhiều người mới, hãy báo ${BOSS}`],
  [/^這個檔期已經有一位「(.*)」用別支手機簽到過/, n => `Đã có một người tên "${n}" chấm công bằng điện thoại khác. Hai người có phải là một không?`],
  [/^你 (\S+) (開始休息|中途離開)，還沒按「(休息結束|回來了)」，請填幾點回來$/, (t, a, b) => `Bạn đã "${act(a)}" lúc ${t} nhưng chưa bấm "${act(b)}", hãy nhập giờ quay lại`],
  [/^你 (\S+) (開始休息|中途離開)，還沒按「(休息結束|回來了)」$/, (t, a, b) => `Bạn đã "${act(a)}" lúc ${t} nhưng chưa bấm "${act(b)}"`],
  [/^你今天 (\S+) 已經簽到上班了$/, t => `Hôm nay bạn đã chấm công vào ca lúc ${t}`],
  [/^(.*)今天已經簽退了（上班 (\S+)、下班 (\S+)）。要再上班/, (n, a, b) => `${n} hôm nay đã chấm công tan ca (vào ca ${a}, tan ca ${b}). Nếu muốn vào ca lại, hãy báo ${BOSS}`],
  [/^你剛剛 (\S+) 已經簽退了$/, t => `Bạn vừa chấm công tan ca lúc ${t}`],
  [/^(.*)今天已經簽退了（下班 (\S+)）。時間不對/, (n, t) => `${n} hôm nay đã chấm công tan ca (${t}). Nếu sai giờ, hãy báo ${BOSS}`],
  [/^(.*)昨天 (\S+) 上班後沒有簽退/, (n, t) => `${n} vào ca lúc ${t} hôm qua nhưng chưa chấm công tan ca, đã quá 16 tiếng. Hãy báo ${BOSS} để bổ sung giờ tan ca`],
  [/^(.*)今天還沒有上班簽到/, n => `${n} hôm nay chưa chấm công vào ca. Hãy kiểm tra tên giống hệt lúc vào ca; nếu quên chấm công, hãy báo ${BOSS} bổ sung`],
  [/^回來的時間要在 (\S+) 到現在（(\S+)）之間/, (a, b) => `Giờ quay lại phải từ ${a} đến bây giờ (${b}), hãy kiểm tra lại`],
  [/^你剛剛 (\S+) 已經按過「(.*)」了$/, (t, a) => `Bạn vừa bấm "${act(a)}" lúc ${t}`],
  [/^今天休息、離開的次數太多了/, () => `Hôm nay bạn nghỉ hoặc rời đi quá nhiều lần, hãy báo ${BOSS}`],
  [/^(.*)現在沒有在(休息|外面)，不用按「(.*)」$/, (n, w, a) => `${n} hiện không ${w === '休息' ? 'trong giờ nghỉ' : 'ở ngoài'}, không cần bấm "${act(a)}"`],
  [/^剛剛才簽到上班/, () => 'Bạn vừa chấm công vào ca, hãy kiểm tra có đúng là muốn bấm "Tan ca" không'],
  [/^(移工|外包)請寫做了多少/, () => 'Hãy ghi số lượng đã làm (ví dụ: đóng hộp 120). Nếu thật sự không có số lượng, hãy bấm "Xác nhận" thêm một lần nữa'],
  [/^休息加暫離比上班時間還長（(\S+) 上班到現在）/, t => `Thời gian nghỉ và rời đi dài hơn thời gian làm việc (từ lúc vào ca ${t} đến giờ), hãy kiểm tra lại`]
];
const JOB = {'折黃金盒':'Gấp hộp vàng', '裝盒':'Đóng hộp', '宅配':'Hàng giao tận nhà', '裝袋':'Đóng túi', '貼標籤':'Dán nhãn', '包裝':'Đóng gói', '搬貨':'Bốc xếp hàng', '折盒':'Gấp hộp', '出貨':'Xuất hàng', '理貨':'Soạn hàng', '打掃':'Dọn dẹp'};
/** 後端的中文訊息 → 越南語；對不到回傳 null */
function find(zh){ for (const [re, f] of MSG) { const m = re.exec(zh); if (m) return f(...m.slice(1)); } return null; }
const msg = zh => find(String(zh || '')) || (zh ? `Có lỗi, hãy cho quản lý tại chỗ xem màn hình này: ${zh}` : '');
/** 紀錄裡的工作內容（中文）→ 看得懂的項目換成越南語，其他照原樣：「裝盒 120、貼標籤」→「Đóng hộp 120, Dán nhãn」 */
const jobText = s => String(s || '').split('、').map(x => { const m = /^(\D+?)(\s*\d+)?$/.exec(x.trim()); return m && Object.prototype.hasOwnProperty.call(JOB, m[1]) ? JOB[m[1]] + (m[2] || '') : x.trim(); }).join(', ');
const V = {TEXT, JOB, MSG, find, msg, jobText, WD:['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'], WDS:['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']};   // WDS：每天一列那裡用短的
if (typeof module !== 'undefined' && module.exports) module.exports = V; else root.TempVi = V;
})(typeof window !== 'undefined' ? window : this);
