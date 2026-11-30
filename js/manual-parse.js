/*
 * 工作手冊：週期性與到期提醒的解析（window.HRManualParse）
 * ---------------------------------------------------------------
 * 和雲端後端 Code.gs 的 manualFreq_／manualDues_／mnHolidays_ 同一套規則。
 * 工作手冊搬到看板編輯以後（_meta.local），看板依「週期性」和說明文字自己算出：
 *   freq(sec, 週期性文字) → { kind: daily|weekly|monthly|yearly|adhoc|project, weekday, day, months }
 *   dues(item, now)       → [到期提醒 { type: date|md|mstart|mend|mday, date, md, month, day, label, lead }]
 * 開發工具/test-manual-parse.cjs 拿同一份資料比對兩邊的結果。改規則時兩邊一起改。
 */
(function (root) {
  'use strict';
  var CN = { '一': 1, '二': 2, '兩': 2, '三': 3, '四': 4, '五': 5, '六': 6 };
  // 農曆節日（國曆日期）：春節、端午、中秋，到 2030 年；之後要補（Code.gs 的 MN_LUNAR_ 也要補）
  var LUNAR = {
    '春節': ['2026-02-17', '2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03'],
    '端午': ['2026-06-19', '2027-06-09', '2028-05-28', '2029-06-16', '2030-06-05'],
    '中秋': ['2026-09-25', '2027-09-15', '2028-10-03', '2029-09-22', '2030-09-12']
  };
  function pad2(n) { return ('0' + n).slice(-2); }
  function validDay(y, m, d) { return y >= 2000 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && new Date(Date.UTC(y, m - 1, d)).getUTCDate() === d; }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

  /** 週期性文字 → { kind, weekday, day, months } */
  function freq(sec, raw) {
    var s = String(raw || '').replace(/\s+/g, '');
    if (sec === 'project') return { kind: 'project' };
    if (/^每(日|天)/.test(s)) return { kind: 'daily' };
    var w = s.match(/^每(?:週|周|星期|禮拜)([一二三四五六日天])?/);
    if (w) return { kind: 'weekly', weekday: w[1] ? '日一二三四五六'.indexOf(w[1] === '天' ? '日' : w[1]) : -1 };
    var y = s.match(/^每年(.+?)月/);
    if (y) {
      var ms = (y[1].match(/\d{1,2}/g) || []).map(Number).filter(function (m) { return m >= 1 && m <= 12; });
      if (ms.length) return { kind: 'yearly', months: ms };
    }
    var m = s.match(/^每月(\d{1,2})?/);
    if (m) return { kind: 'monthly', day: m[1] && +m[1] <= 31 ? +m[1] : 0 };
    return { kind: 'adhoc' };
  }

  /** 一行文字裡提到的節日 → 下一次的日期（過了 14 天內的還算這次）；「三節」＝春節、端午、中秋 */
  function holidays(l, now) {
    var t = ymd(new Date((now || Date.now()) - 14 * 86400000)), y = +t.slice(0, 4), out = [];
    var next = function (list) { return list.filter(function (d) { return d >= t; })[0] || ''; };
    var names = [];
    if (/三節/.test(l)) names = names.concat(['春節', '端午', '中秋']);
    ['春節', '端午', '中秋'].forEach(function (n) { if (l.indexOf(n) >= 0 && names.indexOf(n) < 0) names.push(n); });
    names.forEach(function (n) { var d = next(LUNAR[n]); if (d) out.push({ name: n, date: d }); });
    if (/母親節/.test(l)) {   // 五月第二個星期日
      var md = [y, y + 1].map(function (yy) { var w = new Date(Date.UTC(yy, 4, 1)).getUTCDay(); return yy + '-05-' + pad2(1 + (7 - w) % 7 + 7); });
      var d1 = md.filter(function (d) { return d >= t; })[0];
      if (d1) out.push({ name: '母親節', date: d1 });
    }
    if (/父親節/.test(l)) out.push({ name: '父親節', date: (y + '-08-08' >= t ? y : y + 1) + '-08-08' });
    return out;
  }

  /** 從工作項目、說明、程序、參考事項找到期日（規則見 Code.gs 的 manualDues_） */
  function dues(it, now) {
    var parts = Array.isArray(it.parts) ? it.parts : [];
    var txt = [it.title].concat(parts.map(function (p) { return [p.desc, p.steps, p.ref].join('\n'); })).join('\n');
    var lm = txt.match(/提前\s*([一二兩三四五六\d]+)\s*個?月/);
    var lead = lm ? (CN[lm[1]] || Math.min(+lm[1] || 1, 12)) * 30 : 30;
    var out = [], seen = {};
    var add = function (d) { var k = [d.type, d.date || d.md || d.month || d.day].join(':'); if (!seen[k] && out.length < 10) { seen[k] = 1; d.lead = d.lead || lead; out.push(d); } };
    var cut = function (s) { return s.replace(/^\d+[.、．]\s*/, '').replace(/^(每年|於|在)\s*/, '').trim().slice(0, 50); };
    var clause = function (l, idx, len) {
      var before = l.slice(0, idx), after = l.slice(idx + len), stops = ['，', ',', '。', '；', ';', '並'];
      var b = Math.max.apply(null, stops.map(function (c) { return before.lastIndexOf(c); }));
      var e = Math.min.apply(null, stops.map(function (c) { var k = after.indexOf(c); return k < 0 ? after.length : k; }));
      return cut(before.slice(b + 1) + l.substr(idx, len) + after.slice(0, e));
    };
    txt.split('\n').forEach(function (line) {
      var l = line.trim(), label = cut(l), m;
      if (!l) return;
      var full = /(\d{3,4})[.\/\-](\d{1,2})[.\/\-](\d{1,2})/g;
      if (/到|至|期/.test(l)) {
        while ((m = full.exec(l))) {
          var y = +m[1] < 1911 ? +m[1] + 1911 : +m[1];
          if (validDay(y, +m[2], +m[3])) add({ type: 'date', date: y + '-' + pad2(+m[2]) + '-' + pad2(+m[3]), label: clause(l, m.index, m[0].length) });
        }
      }
      var md = /(?:^|[^\d.\/])(\d{1,2})\/(\d{1,2})\s*(到期|前)/g;
      while ((m = md.exec(l))) {
        var at = m.index + m[0].indexOf(m[1] + '/');
        if (validDay(2000, +m[1], +m[2])) add({ type: 'md', md: pad2(+m[1]) + '-' + pad2(+m[2]), label: clause(l, at, m.index + m[0].length - at) });
      }
      if ((m = l.match(/每年\s*(\d{1,2})\s*月底\s*到期/)) && +m[1] >= 1 && +m[1] <= 12) add({ type: 'mend', month: +m[1], label: label });
      if ((m = l.match(/每年\s*(\d{1,2})\s*月\s*(?:可以|可)?\s*(?:進行)?\s*續約/)) && +m[1] >= 1 && +m[1] <= 12) add({ type: 'mstart', month: +m[1], label: label });
      if ((m = l.match(/每月\s*(\d{1,2})\s*[號日]/)) && +m[1] >= 1 && +m[1] <= 31) add({ type: 'mday', day: +m[1], label: label, lead: 5 });
      var dm = /(\d{1,2})\s*月\s*(\d{1,2})\s*日\s*(之間|前|截止)/g;
      while ((m = dm.exec(l))) { if (validDay(2000, +m[1], +m[2])) add({ type: 'md', md: pad2(+m[1]) + '-' + pad2(+m[2]), label: label }); }
      if ((m = l.match(/(\d{1,2})\s*[-~～到至]\s*(\d{1,2})\s*月間/)) && +m[1] >= 1 && +m[1] <= 12) add({ type: 'mstart', month: +m[1], label: label, lead: 14 });
      if ((m = l.match(/(\d{1,2})\s*月\s*即可/)) && +m[1] >= 1 && +m[1] <= 12) add({ type: 'mstart', month: +m[1], label: label, lead: 14 });
      holidays(l, now).forEach(function (h) { add({ type: 'date', date: h.date, label: h.name + '：' + label, lead: 30 }); });
    });
    if (it.kind === 'yearly' && it.months && it.months.length) {
      var ms = it.months.slice().sort(function (a, b) { return a - b; });
      ms.forEach(function (mo, i) { if (i > 0 && mo === ms[i - 1] + 1) return; add({ type: 'mstart', month: mo, label: it.title + '（每年 ' + mo + ' 月）', lead: 14 }); });
    }
    if (it.kind === 'monthly' && it.day) add({ type: 'mday', day: it.day, label: it.title + '（每月 ' + it.day + ' 號）', lead: 5 });
    return out;
  }

  root.HRManualParse = { freq: freq, dues: dues };
})(typeof window !== 'undefined' ? window : globalThis);
