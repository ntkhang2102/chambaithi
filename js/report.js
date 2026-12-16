/* Chấm điểm + xuất CSV (định dạng ZipGrade) + Excel thống kê. */
(function (root) {
  'use strict';
  var XL = root.XLSX || (typeof require !== 'undefined' ? require('./xlsx.js') : null);

  function r2(x) { return Math.round(x * 100) / 100; }
  function numOf(s) {
    if (s == null) return NaN;
    var t = String(s).trim().replace(/\s+/g, '').replace(',', '.');
    if (!/^-?\d*\.?\d+$/.test(t) && !/^-?\d+\.$/.test(t)) return NaN;
    return parseFloat(t);
  }
  function shortEq(stu, key) {
    if (stu == null || stu === '' || key == null || key === '') return false;
    return String(key).split(/[|;]/).some(function (k) {
      k = k.trim(); if (!k) return false;
      var a = numOf(stu), b = numOf(k);
      if (!isNaN(a) && !isNaN(b)) return Math.abs(a - b) < 1e-9;
      return String(stu).trim().replace('.', ',').toUpperCase() === k.replace('.', ',').toUpperCase();
    });
  }
  function tfLetter(v) { return v === 'D' ? 'T' : v === 'S' ? 'F' : (v || ''); }
  function cfgOf(T, exam) {
    return T.sections.map(function (s, i) {
      var c = (exam.cfg && exam.cfg[i]) || {};
      return { type: s.type, n: Math.min(s.n, c.n != null ? +c.n : s.n), points: c.points != null ? +c.points : s.points, scale: c.scale || s.scale };
    });
  }
  function pickKey(exam, made) {
    var codes = Object.keys(exam.keys || {});
    if (made && exam.keys[made]) return { code: made, key: exam.keys[made] };
    // Đề chỉ có 1 mã: học sinh thường không tô mã đề → không báo; chỉ báo khi có tô mà khác mã
    if (codes.length === 1) return { code: codes[0], key: exam.keys[codes[0]], guessed: !!String(made || '').replace(/[?\s]/g, '') };
    return null;
  }

  // Chấm 1 bài: trả về điểm từng phần và chi tiết từng ý
  function grade(T, exam, res) {
    var cfg = cfgOf(T, exam), pk = pickKey(exam, res.made);
    var out = { score: 0, parts: [], items: [], code: pk ? pk.code : '', noKey: !pk, guessed: pk && pk.guessed };
    cfg.forEach(function (c, si) {
      var key = pk ? (pk.key[si] || []) : [], ans = (res.ans && res.ans[si]) || [], ps = 0, ok = 0, tot = 0;
      for (var q = 0; q < c.n; q++) {
        if (c.type === 'mcq') {
          var k = key[q] || '', a = ans[q] || '';
          var good = !!k && a === k;
          if (k) tot++;
          if (good) { ok++; ps += c.points; }
          out.items.push({ s: si, q: q, type: 'mcq', stu: a, key: k, ok: good, has: !!k });
        } else if (c.type === 'tf') {
          var kk = key[q] || [], aa = ans[q] || [], cnt = 0, any = false;
          for (var sub = 0; sub < 4; sub++) {
            var k2 = kk[sub] || '', a2 = aa[sub] || '', g2 = !!k2 && a2 === k2;
            if (k2) { tot++; any = true; }
            if (g2) { cnt++; ok++; }
            out.items.push({ s: si, q: q, sub: sub, type: 'tf', stu: a2, key: k2, ok: g2, has: !!k2 });
          }
          var sc = cnt > 0 ? (+(c.scale || [0.1, 0.25, 0.5, 1])[cnt - 1] || 0) : 0;
          ps += sc;
          out.items.push({ s: si, q: q, type: 'tfq', score: sc, count: cnt, has: any });
        } else {
          var k3 = key[q] || '', a3 = ans[q] || '', g3 = shortEq(a3, k3);
          if (k3) tot++;
          if (g3) { ok++; ps += c.points; }
          out.items.push({ s: si, q: q, type: 'short', stu: a3, key: k3, ok: g3, has: !!k3 });
        }
      }
      ps = r2(ps);
      out.parts.push({ score: ps, ok: ok, tot: tot });
      out.score += ps;
    });
    out.score = r2(out.score);
    out.max = maxScore(cfg);
    return out;
  }
  // Xếp loại theo thang 10: Xuất sắc ≥ 9; Giỏi 8 – dưới 9; Khá 6,5 – dưới 8; TB 5 – dưới 6,5; Yếu dưới 5
  var BANDS = [
    { id: 'xs', name: 'Xuất sắc', short: 'XS', min: 9, range: 'từ 9', label: '≥ 9' },
    { id: 'g', name: 'Giỏi', short: 'G', min: 8, range: '8 – dưới 9', label: '≥ 8' },
    { id: 'k', name: 'Khá', short: 'K', min: 6.5, range: '6,5 – dưới 8', label: '≥ 6,5' },
    { id: 'tb', name: 'Trung bình', short: 'TB', min: 5, range: '5 – dưới 6,5', label: '≥ 5' },
    { id: 'y', name: 'Yếu', short: 'Y', min: -1, range: 'dưới 5', label: '< 5' }
  ];
  function bandOf(score, maxS) {
    var t = r2(score * 10 / (maxS || 10));
    for (var i = 0; i < BANDS.length; i++) if (t >= BANDS[i].min) return i;
    return BANDS.length - 1;
  }
  function bandCounts(scores, maxS) { var c = BANDS.map(function () { return 0; }); scores.forEach(function (s) { c[bandOf(s, maxS)]++; }); return c; }
  function maxScore(cfg) {
    return r2(cfg.reduce(function (s, c) { return s + c.n * (c.type === 'tf' ? (+(c.scale || [0, 0, 0, 1])[3] || 0) : (+c.points || 0)); }, 0));
  }

  // Họ / tên học sinh
  function splitName(full) {
    full = String(full || '').trim().replace(/\s+/g, ' ');
    var i = full.lastIndexOf(' ');
    return i < 0 ? { ho: '', ten: full } : { ho: full.slice(0, i), ten: full.slice(i + 1) };
  }
  // v1.18: SBD có 2 dạng của cùng một học sinh: 8 số 7900xxxx (phiếu chuẩn Bộ) và 4 số xxxx (ZipGrade) → quy về 4 số cuối
  function sbdKey(s) { s = String(s == null ? '' : s).replace(/\D/g, '').replace(/^7900(?=\d{4}$)/, ''); return s.replace(/^0+(?=\d)/, ''); }
  function findStudent(students, sbd) {
    if (/\?/.test(sbd || '')) return null; // còn cột chưa đọc được: không ghép tên theo SBD thiếu số
    var k = sbdKey(sbd); if (!k) return null;
    for (var i = 0; i < (students || []).length; i++) if (sbdKey(students[i].sbd) === k) return students[i];
    return null;
  }

  // Thứ tự các ý trong file ZipGrade
  function zgSlots(T, exam) {
    var cfg = cfgOf(T, exam), hasTf = cfg.some(function (c) { return c.type === 'tf'; }), slots = [];
    cfg.forEach(function (c, si) {
      if (c.type === 'mcq') {
        var n = hasTf ? Math.max(c.n, Math.min(18, T.sections[si].n)) : c.n;
        for (var q = 0; q < n; q++) slots.push({ s: si, q: q, type: 'mcq', used: q < c.n });
      } else if (c.type === 'tf') {
        for (var q2 = 0; q2 < c.n; q2++) for (var sub = 0; sub < 4; sub++) slots.push({ s: si, q: q2, sub: sub, type: 'tf', used: true });
      } else for (var q3 = 0; q3 < c.n; q3++) slots.push({ s: si, q: q3, type: 'short', used: true });
    });
    return slots;
  }
  function itemFor(g, slot) {
    for (var i = 0; i < g.items.length; i++) {
      var it = g.items[i];
      if (it.s === slot.s && it.q === slot.q && it.type === slot.type && (slot.sub == null || it.sub === slot.sub)) return it;
    }
    return null;
  }
  function fmtShort(v) { return v == null ? '' : String(v).replace(',', '.'); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dstr(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function dtstr(d) { return dstr(d) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); }

  function orderedResults(exam, students) {
    var rs = (exam.results || []).slice();
    var idx = function (r) { var st = findStudent(students, r.sbd); return st ? (students || []).indexOf(st) : 1e6 + (+sbdKey(r.sbd) || 0); };
    rs.sort(function (a, b) { return idx(a) - idx(b); });
    return rs;
  }
  function nameOf(r, students) {
    var st = findStudent(students, r.sbd);
    if (st) return { ho: st.ho || '', ten: st.ten || '' };
    if (r.name) return splitName(r.name);
    return { ho: '', ten: '' };
  }

  // ---------- CSV kiểu ZipGrade ----------
  function zipgradeRows(T, exam, students) {
    var slots = zgSlots(T, exam), now = new Date(), created = exam.created ? new Date(exam.created) : now;
    var head = ['QuizName', 'QuizClass', 'FirstName', 'LastName', 'StudentID', 'CustomID', 'Earned Points', 'Possible Points', 'PercentCorrect', 'QuizCreated', 'DataExported', 'Key Version'];
    slots.forEach(function (s, i) { head.push('Stu' + (i + 1), 'PriKey' + (i + 1), 'Points' + (i + 1), 'Mark' + (i + 1)); });
    var rows = [head];
    orderedResults(exam, students).forEach(function (r) {
      var g = grade(T, exam, r), nm = nameOf(r, students), earned = 0, poss = 0, cells = [];
      slots.forEach(function (s) {
        var it = s.used ? itemFor(g, s) : null;
        if (!it) { cells.push('', '', 0, ''); return; }
        var stu = it.type === 'tf' ? tfLetter(it.stu) : it.type === 'short' ? fmtShort(it.stu) : (it.stu || '');
        var key = it.type === 'tf' ? tfLetter(it.key) : it.type === 'short' ? fmtShort(String(it.key || '').split(/[|;]/)[0]) : (it.key || '');
        if (it.has) { poss++; if (it.ok) earned++; }
        cells.push(stu, key, it.ok ? 1 : 0, it.has ? (it.ok ? 'C' : 'X') : '');
      });
      var sbd = sbdKey(r.sbd);
      var stc = findStudent(students, r.sbd);
      rows.push([exam.name || '', (stc && stc.lop) || exam.className || '', nm.ho, nm.ten, sbd ? +sbd : '', sbd ? +sbd : '', earned, poss,
        poss ? r2(earned * 100 / poss) : 0, dstr(created), dtstr(now), g.code || r.made || ''].concat(cells));
    });
    return rows;
  }
  function toCSV(rows) {
    return '﻿' + rows.map(function (r) {
      return r.map(function (v) {
        v = v == null ? '' : String(v);
        return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      }).join(',');
    }).join('\r\n') + '\r\n';
  }

  // ---------- Quy về đề gốc ----------
  // exam.baseCode: mã đề gốc; exam.maps[code] = [mảng theo phần]: map[s][q] = chỉ số câu (0-based) trong mã đề đó ứng với câu q của đề gốc
  function baseView(T, exam, g) {
    var code = g.code, maps = exam.maps || {}, m = code && code !== exam.baseCode ? maps[code] : null;
    var cfg = cfgOf(T, exam), byKey = {};
    g.items.forEach(function (it) { byKey[it.type + '|' + it.s + '|' + it.q + '|' + (it.sub == null ? '' : it.sub)] = it; });
    var out = [];
    cfg.forEach(function (c, si) {
      for (var q = 0; q < c.n; q++) {
        var cq = m && m[si] && m[si][q] != null ? m[si][q] : q;
        if (c.type === 'tf') {
          for (var sub = 0; sub < 4; sub++) { var it = byKey['tf|' + si + '|' + cq + '|' + sub]; out.push(it ? Object.assign({}, it, { q: q, cq: cq }) : { s: si, q: q, sub: sub, type: 'tf', has: false }); }
          var tq = byKey['tfq|' + si + '|' + cq + '|']; out.push(tq ? Object.assign({}, tq, { q: q }) : { s: si, q: q, type: 'tfq', score: 0 });
        } else {
          var it2 = byKey[c.type + '|' + si + '|' + cq + '|'];
          out.push(it2 ? Object.assign({}, it2, { q: q, cq: cq }) : { s: si, q: q, type: c.type, has: false });
        }
      }
    });
    return Object.assign({}, g, { items: out });
  }
  // Chuyển chuỗi số (dạng từng câu, hoặc dạng số thứ tự ý ZipGrade như sheet MADE) thành bảng ánh xạ
  function parseMap(T, exam, text) {
    var cfg = cfgOf(T, exam), tok = String(text || '').split(/[^\d]+/).filter(Boolean).map(Number);
    var nQ = cfg.reduce(function (a, c) { return a + c.n; }, 0);
    var nItem = cfg.reduce(function (a, c) { return a + (c.type === 'tf' ? c.n * 4 : c.n); }, 0);
    var map = cfg.map(function () { return []; });
    if (tok.length === nItem && nItem !== nQ) {
      var slots = zgSlots(T, exam), k = 0;
      cfg.forEach(function (c, si) {
        for (var q = 0; q < c.n; q++) {
          if (c.type === 'tf') { var sl = slots[tok[k] - 1]; map[si].push(sl && sl.type === 'tf' ? sl.q : null); k += 4; }
          else { var sl2 = slots[tok[k] - 1]; map[si].push(sl2 && sl2.type === c.type ? sl2.q : null); k++; }
        }
      });
      return { map: map, format: 'zipgrade' };
    }
    if (tok.length === nQ) {
      var j = 0;
      cfg.forEach(function (c, si) { for (var q = 0; q < c.n; q++) { var v = tok[j++]; map[si].push(v >= 1 && v <= c.n ? v - 1 : null); } });
      return { map: map, format: 'cau' };
    }
    return { error: 'Cần ' + nQ + ' số (từng câu) hoặc ' + nItem + ' số (dạng sheet MADE), đang có ' + tok.length + ' số.' };
  }
  function mapToText(T, exam, map) {
    if (!map) return '';
    return cfgOf(T, exam).map(function (c, si) { return (map[si] || []).slice(0, c.n).map(function (v) { return v == null ? 0 : v + 1; }).join(' '); }).filter(Boolean).join('\n');
  }
  // Sinh đáp án của 1 mã đề từ đáp án gốc + thứ tự câu
  function keyFromBase(T, exam, map) {
    var base = (exam.keys || {})[exam.baseCode]; if (!base) return null;
    var cfg = cfgOf(T, exam);
    return T.sections.map(function (s, si) {
      var arr = []; for (var i = 0; i < s.n; i++) arr.push(s.type === 'tf' ? [null, null, null, null] : null);
      for (var q = 0; q < cfg[si].n; q++) {
        var cq = map[si] && map[si][q] != null ? map[si][q] : null;
        if (cq == null) continue;
        var v = (base[si] || [])[q];
        arr[cq] = s.type === 'tf' ? (v || [null, null, null, null]).slice() : v;
      }
      return arr;
    });
  }

  // khung đậm quanh một bảng: viền ngoài + đường dưới dòng tiêu đề
  function tableBoxes(r0, r1, c0, c1, hr) { var b = [[r0, c0, r1, c1]]; if (hr) b.push([r0, c0, r0 + hr - 1, c1]); return b; }
  function A1(r, c) { return XL.colName(c) + (r + 1); }
  function AA(r0, c0, r1, c1) { return '$' + XL.colName(c0) + '$' + (r0 + 1) + ':$' + XL.colName(c1) + '$' + (r1 + 1); }
  function rng(r0, c, r1) { return XL.colName(c) + (r0 + 1) + ':' + XL.colName(c) + (r1 + 1); }
  function arng(r0, c, r1) { return '$' + XL.colName(c) + '$' + (r0 + 1) + ':$' + XL.colName(c) + '$' + (r1 + 1); }
  function q(s) { return '"' + String(s).replace(/"/g, '""') + '"'; }
  // công thức đếm theo xếp loại (ngưỡng quy về thang điểm của đề)
  function bandF(R, maxS, i) {
    var k = (maxS || 10) / 10, lo = BANDS[i].min * k, hi = i > 0 ? BANDS[i - 1].min * k : null;
    if (i === BANDS.length - 1) return 'COUNTIF(' + R + ',"<"&' + BANDS[i - 1].min * k + ')';
    return hi == null ? 'COUNTIF(' + R + ',">="&' + lo + ')' : 'COUNTIFS(' + R + ',">="&' + lo + ',' + R + ',"<"&' + hi + ')';
  }

  // ---------- Excel thống kê ----------
  // Các sheet kết quả đều là công thức lấy từ sheet DATA (định dạng ZipGrade) và sheet MÃ ĐỀ:
  // sửa / dán lại DATA thì bảng điểm, thống kê, xếp loại tự tính lại.
  function statsWorkbook(T, exam, classes, opt) { return XL.write(statsSheets(T, exam, classes, opt)); }
  // opt.byScore: bảng điểm xếp theo điểm cao → thấp (mặc định theo thứ tự danh sách lớp)
  function statsSheets(T, exam, classes, opt) {
    var byScore = !!(opt && opt.byScore);
    classes = (classes || []).filter(Boolean);
    var cfg = cfgOf(T, exam), XLc = XL.colName;
    var students = [];
    classes.forEach(function (c) { c.students.forEach(function (st) { students.push(Object.assign({}, st, { lop: c.name })); }); });
    var multiClass = classes.length > 1;
    var nParts = cfg.length, multi = cfg.filter(function (c) { return c.n > 0; }).length > 1;
    var codes = Object.keys(exam.keys || {}).sort();
    var baseCode = exam.keys && exam.keys[exam.baseCode] ? exam.baseCode : codes[0];
    var baseKey = baseCode ? exam.keys[baseCode] : null;
    var maxS = maxScore(cfg) || 10;
    var slots = zgSlots(T, exam);
    function zgNo(s, q, type, sub) {
      for (var i = 0; i < slots.length; i++) { var x = slots[i]; if (x.s === s && x.q === q && x.type === type && (sub == null || x.sub === sub)) return i + 1; }
      return '';
    }
    // các cột câu theo đề gốc (thêm cột ngăn màu vàng trước phần trả lời ngắn)
    var cols = [], items = [];
    cfg.forEach(function (c, si) {
      if (c.type === 'short' && c.n && cols.length) cols.push({ kind: 'sep', s: si, label: '' });
      for (var q = 0; q < c.n; q++) {
        if (c.type === 'mcq') cols.push({ kind: 'mcq', s: si, q: q, label: String(q + 1), zg: zgNo(si, q, 'mcq') });
        else if (c.type === 'tf') {
          cols.push({ kind: 'tfq', s: si, q: q, label: 'CÂU\n' + (q + 1), zg: '' });
          for (var sub = 0; sub < 4; sub++) cols.push({ kind: 'tf', s: si, q: q, sub: sub, label: (q + 1) + 'abcd'[sub], zg: zgNo(si, q, 'tf', sub) });
        } else cols.push({ kind: 'short', s: si, q: q, label: 'TL' + (q + 1), zg: zgNo(si, q, 'short') });
      }
    });
    cols.forEach(function (c) { if (c.kind === 'mcq' || c.kind === 'tf' || c.kind === 'short') { c.item = items.length; items.push(c); } });
    function baseKeyOf(col) {
      if (!baseKey) return '';
      var k = (baseKey[col.s] || [])[col.q];
      if (col.kind === 'tf') return tfLetter((k || [])[col.sub]);
      if (col.kind === 'short') return fmtShort(String(k || '').split(/[|;]/)[0]);
      if (col.kind === 'mcq') return k || '';
      return '';
    }
    function find(g, col, sub) {
      var type = col.kind === 'tfq' ? 'tf' : col.kind, sb = col.kind === 'tfq' ? sub : col.sub;
      for (var i = 0; i < g.items.length; i++) { var it = g.items[i]; if (it.s === col.s && it.q === col.q && it.type === type && (sb == null || it.sub === sb)) return it; }
      return null;
    }
    function findTfq(g, col) { for (var i = 0; i < g.items.length; i++) { var t = g.items[i]; if (t.type === 'tfq' && t.s === col.s && t.q === col.q) return t; } return null; }

    // ----- DATA (ZipGrade) và MÃ ĐỀ: nguồn của mọi công thức -----
    var ordered = orderedResults(exam, students), dataRowOf = {};
    ordered.forEach(function (r, i) { dataRowOf[r.id || ('#' + i)] = i + 2; });
    var nDataCols = 12 + slots.length * 4, dataMaxRow = Math.max(1000, ordered.length + 500);
    var DREF = XL.ref('DATA'), MREF = XL.ref('MÃ ĐỀ');
    var DR = DREF + AA(0, 0, dataMaxRow - 1, nDataCols - 1);
    var DSBD = DREF + arng(0, 4, dataMaxRow - 1), DCODE = DREF + arng(0, 11, dataMaxRow - 1);
    var MCODE = MREF + '$A$1:$A$100', M0 = 3; // hàng đầu tiên của các mã đề trong sheet MÃ ĐỀ (chỉ số từ 0)
    var codeRow = {}; codes.forEach(function (c, i) { codeRow[c] = M0 + 1 + i; });
    function sbdFirstRow(sbd) { var k = sbdKey(sbd); if (!k) return 0; for (var i = 0; i < ordered.length; i++) if (sbdKey(ordered[i].sbd) === k) return i + 2; return 0; }

    // Gắn học sinh <-> bài
    var all = (exam.results || []).map(function (r, i) {
      var st = findStudent(students, r.sbd), g = grade(T, exam, r);
      return { r: r, g: g, b: g.noKey ? g : baseView(T, exam, g), st: st, nm: st ? { ho: st.ho, ten: st.ten } : nameOf(r, []), lop: st ? st.lop : '', idx: st ? students.indexOf(st) : 1e6 + (+sbdKey(r.sbd) || 0), drow: dataRowOf[r.id || ('#' + ordered.indexOf(r))] || 0 };
    });
    var taken = {};
    all.forEach(function (x) { if (x.st) taken[students.indexOf(x.st)] = 1; });
    students.forEach(function (st, i) { if (!taken[i]) all.push({ absent: true, st: st, nm: { ho: st.ho, ten: st.ten }, lop: st.lop, idx: i }); });
    all.sort(function (a, b) { return a.idx - b.idx; });
    // v1.20: xếp theo điểm cao → thấp; bằng điểm thì giữ thứ tự danh sách; bài chưa có đáp án rồi tới HS chưa có bài ở cuối.
    // Chỉ 1 lớp: bài ngoài danh sách vẫn nằm sau lớp (sheet XẾP LOẠI lấy điểm theo từng khối dòng liền nhau).
    if (byScore) {
      var rankKey = function (x) { return x.absent ? -2 : x.g.noKey ? -1 : x.b.score; };
      all.sort(function (a, b) { return (multiClass ? 0 : (a.lop ? 0 : 1) - (b.lop ? 0 : 1)) || rankKey(b) - rankKey(a) || a.idx - b.idx; });
    }

    function buildSheet(name, title, lines, withClass) {
      var info = ['STT', 'SBD', 'HỌ VÀ TÊN', ''].concat(withClass ? ['LỚP'] : []).concat(['Mã', 'ĐIỂM']);
      var E = info.length - 1, CM = E - 1, ACT = cfg.map(function (c, si) { return c.n > 0 ? si : -1; }).filter(function (v) { return v >= 0; }), PC = ACT.length > 1 ? ACT.length : 0, C0 = E + 1 + PC, LC = C0 + cols.length - 1;
      var HR = LC + 1, HM = LC + 2; // 2 cột phụ (ẩn): dòng trong DATA, dòng mã đề trong MÃ ĐỀ
      var r0 = 6, last = r0 + lines.length, r1 = Math.max(r0, last - 1);
      if (byScore) title += ' (ĐIỂM CAO → THẤP)';
      var rows = [[{ v: title, s: 'titlec' }], [], [], [], [], []], merges = ['A1:' + XLc(LC) + '1'], heights = [18, 14.4, 30];
      info.forEach(function (h, i) { rows[2][i] = { v: h, s: 'h' }; });
      merges.push('C3:D3');
      for (var r3 = 3; r3 <= 5; r3++) for (var i3 = 0; i3 <= E; i3++) rows[r3][i3] = { v: '', s: 'h2' };
      rows[3][0] = { v: 'THỐNG KÊ CÂU SAI', s: 'h2' }; merges.push('A4:' + XLc(E - 1) + '6');
      rows[3][E] = { v: 'Số sai', s: 'h2' }; rows[4][E] = { v: '% sai', s: 'h2' }; rows[5][E] = { v: 'ĐA', s: 'h2' };
      // v1.16: chỉ có cột điểm cho các phần có câu, và chỉ khi có từ 2 phần trở lên
      // (đề 1 phần như Anh văn 40 câu: bỏ cột SỐ CÂU ĐÚNG / PHẦN 1-2-3)
      function PCOL(si) { return E + 1 + ACT.indexOf(si); }
      if (PC) ACT.forEach(function (si) { rows[2][PCOL(si)] = { v: 'PHẦN\n' + (si + 1), s: 'h10' }; for (var r = 3; r <= 5; r++) rows[r][PCOL(si)] = { v: '', s: 'h2' }; });
      var SC = arng(r0, E, r1), NB = 'COUNT(' + SC + ')';
      var colOf = {};
      cols.forEach(function (col, j) { colOf[col.kind + '|' + col.s + '|' + col.q + '|' + (col.sub == null ? '' : col.sub)] = C0 + j; });
      var done = lines.filter(function (x) { return !x.absent && !x.g.noKey; }), n = done.length;
      // dòng thống kê câu sai
      cols.forEach(function (col, j) {
        var ci = C0 + j, wrong = 0, pts = 0, blank = 0, R = rng(r0, ci, r1);
        if (col.kind === 'sep') {
          rows[1][ci] = null; rows[2][ci] = { v: '', s: 'yh' };
          for (var rr = 3; rr <= 5; rr++) rows[rr][ci] = { v: '', s: 'yh' };
          return;
        }
        rows[1][ci] = col.zg === '' ? null : { v: col.zg, s: 'it' };
        rows[2][ci] = { v: col.label, s: col.kind === 'tfq' ? 'h9' : col.kind === 'short' ? 'h10' : 'h' };
        done.forEach(function (x) {
          if (col.kind === 'tfq') { for (var sub = 0; sub < 4; sub++) { var it = find(x.b, col, sub); if (it && it.has && !it.ok) wrong++; } var tq0 = findTfq(x.b, col); pts += tq0 ? tq0.score || 0 : 0; }
          else { var it2 = find(x.b, col); if (it2 && it2.has && !it2.ok) { wrong++; if (!it2.stu) blank++; } }
        });
        // v1.19: trắc nghiệm HS thường tô đủ → câu có bài bỏ trống thì tiêu đề cột màu đỏ để xem lại (trả lời ngắn chỉ ghi "-", không cảnh báo)
        if (blank && (col.kind === 'mcq' || col.kind === 'tf')) { rows[2][ci].s = 'hred'; rows[2][ci].x = 'h'; }
        var den = col.kind === 'tfq' ? n * 4 : n, pc = den ? Math.round(wrong * 100 / den) : 0;
        if (col.kind === 'tfq') {
          var subs = A1(3, ci + 1) + ':' + A1(3, ci + 4);
          rows[3][ci] = { v: n ? r2(pts / n) : 0, s: 'yb', f: 'IF(' + NB + '=0,0,ROUND(SUM(' + R + ')/' + NB + ',2))' };
          rows[4][ci] = { v: pc, s: pc >= 50 ? 'pbad' : pc >= 30 ? 'pwarn' : 'y', x: 'y', f: 'IF(' + NB + '=0,0,ROUND(SUM(' + subs + ')*100/(4*' + NB + '),0))' };
          rows[5][ci] = { v: '', s: 'y' };
        } else {
          rows[3][ci] = { v: wrong, s: 'cb', f: 'SUMPRODUCT(--(LEN(' + R + ')>0))' };
          rows[4][ci] = { v: pc, s: pc >= 50 ? 'pbad' : pc >= 30 ? 'pwarn' : 'pi', x: 'pi', f: 'IF(' + NB + '=0,0,ROUND(' + A1(3, ci) + '*100/' + NB + ',0))' };
          var bk = baseKeyOf(col);
          rows[5][ci] = { v: col.kind === 'short' && bk !== '' && !isNaN(numOf(bk)) ? bk : bk, s: 'sum' };
        }
      });
      // tô màu điểm: đỏ nếu dưới 5 (quy về thang 10) hoặc thuộc 5 bạn thấp nhất; xanh lá nếu từ 8 trở lên hoặc thuộc 5 bạn cao nhất
      var srt = done.map(function (x) { return x.b.score; }).sort(function (a, b) { return a - b; });
      var lowCut = srt.length >= 10 ? srt[4] : -1, highCut = srt.length >= 10 ? srt[srt.length - 5] : 1e9;
      var scoreStyle = function (sc) {
        var t = sc * 10 / maxS;
        if (t < 5) return 'n2bad';
        if (t >= 8 || sc >= highCut) return 'n2good';
        if (sc <= lowCut) return 'n2bad';
        return 'n2b';
      };
      var scores = [], sums = cfg.map(function () { return 0; });
      lines.forEach(function (x, i) {
        var row = [], ri = r0 + i, k = 0, rR = '$' + XLc(HR) + (ri + 1), rM = '$' + XLc(HM) + (ri + 1);
        var OFF = 'OR(' + rR + '=0,' + rM + '=0)';
        row[k++] = { v: i + 1, s: 'c' };
        var sb = sbdKey(x.absent ? x.st.sbd : x.r.sbd);
        row[k++] = { v: sb ? +sb : '', s: 'c' };
        row[k++] = { v: x.nm.ho, s: 'l' }; row[k++] = { v: x.nm.ten, s: 'l' };
        if (withClass) row[k++] = { v: x.lop || '', s: 'c' };
        // cột phụ: dòng của bài trong DATA (tìm theo SBD) và dòng mã đề trong sheet MÃ ĐỀ
        var drow = x.absent ? 0 : (sb ? sbdFirstRow(sb) : x.drow);
        var B = A1(ri, 1);
        row[HR] = { v: drow, s: 'c', f: sb ? 'IFERROR(MATCH(' + B + ',' + DSBD + ',0),IFERROR(MATCH(' + B + '&"",' + DSBD + ',0),0))' : String(drow) };
        var mrow = x.absent || x.g.noKey ? 0 : (codeRow[x.g.code] || 0);
        row[HM] = { v: mrow, s: 'c', f: codes.length === 1 ? 'IF(' + rR + '=0,0,' + (M0 + 1) + ')' : 'IF(' + rR + '=0,0,IFERROR(MATCH(INDEX(' + DCODE + ',' + rR + ')&"",' + MCODE + ',0),0))' };
        row[CM] = { v: x.absent ? '' : (x.g.code || x.r.made || ''), s: 'c', f: 'IF(' + rR + '=0,"",INDEX(' + DCODE + ',' + rR + ')&"")' };
        var g = x.absent ? null : x.b;
        // các câu
        cols.forEach(function (col, j) {
          var ci = C0 + j;
          if (col.kind === 'sep') { row[ci] = { v: '', s: 'y' }; return; }
          if (col.kind === 'tfq') {
            var tq = g && !g.noKey ? findTfq(g, col) : null, scale = (cfg[col.s].scale || [0.1, 0.25, 0.5, 1]);
            row[ci] = { v: g && !g.noKey ? (tq ? tq.score : 0) : '', s: 'y', f: 'IF(' + OFF + ',"",CHOOSE(1+SUMPRODUCT(--(LEN(' + A1(ri, ci + 1) + ':' + A1(ri, ci + 4) + ')=0)),0,' + scale.join(',') + '))' };
            return;
          }
          var mc = MREF + arng(0, 2 + col.item, 99), kk = 'INDEX(' + mc + ',' + rM + ')';
          var S = 'INDEX(' + DR + ',' + rR + ',4*' + kk + '+9)', P = 'INDEX(' + DR + ',' + rR + ',4*' + kk + '+10)';
          var eq = col.kind === 'short' ? 'SUBSTITUTE(TRIM(' + S + '&""),",",".")=SUBSTITUTE(TRIM(' + P + '&""),",",".")' : 'UPPER(TRIM(' + S + '&""))=UPPER(TRIM(' + P + '&""))';
          var f = 'IF(' + OFF + ',"",IF(TRIM(' + P + '&"")="","",IF(' + eq + ',"",IF(TRIM(' + S + '&"")="","-",' + S + '&""))))';
          var it = g && !g.noKey ? find(g, col) : null, v = '', s = 'c';
          if (it && it.has && !it.ok) {
            var stu = col.kind === 'tf' ? tfLetter(it.stu) : col.kind === 'short' ? fmtShort(it.stu) : it.stu;
            v = stu ? String(stu) : '-'; s = 'bad'; // v1.19: không tô → "-"
          }
          row[ci] = { v: v, s: s, x: 'c', f: f };
        });
        // điểm từng phần + tổng
        var partF = cfg.map(function (c, si) {
          var cs = cols.map(function (col, j) { return col.s === si && (col.kind === 'mcq' || col.kind === 'short' || col.kind === 'tfq') ? C0 + j : -1; }).filter(function (v) { return v >= 0; });
          if (!cs.length) return '0';
          var R = A1(ri, cs[0]) + ':' + A1(ri, cs[cs.length - 1]);
          if (c.type === 'tf') return 'SUM(' + cs.map(function (cc) { return A1(ri, cc); }).join(',') + ')';
          var cnt = 'SUMPRODUCT(--(LEN(' + R + ')=0))';
          return cnt + '*' + (c.points || 0);
        });
        if (PC) ACT.forEach(function (si) {
          var v = '';
          if (g && !g.noKey) { var p = g.parts[si]; v = p.score; sums[si] += v; }
          row[PCOL(si)] = { v: v, s: 'n2', f: 'IF(' + OFF + ',"",ROUND(' + partF[si] + ',2))' };
        });
        var tot = PC ? ACT.map(function (si) { return A1(ri, PCOL(si)); }).join('+') : ACT.length ? partF[ACT[0]] : '0';
        if (g && !g.noKey) scores.push(g.score);
        row[E] = { v: !g ? 'X' : g.noKey ? 'Chưa có ĐA' : g.score, s: !g || g.noKey ? 'blank' : scoreStyle(g.score), x: !g || g.noKey ? 'blank' : 'n2b',
          f: 'IF(' + rR + '=0,"X",IF(' + rM + '=0,"Chưa có ĐA",ROUND(' + tot + ',2)))' };
        if (!g || g.noKey) row[E].x = 'n2b';
        rows[ri] = row;
        heights[ri] = 16.95;
      });
      for (var hh = 3; hh <= 5; hh++) heights[hh] = 16.95;
      // cột ngăn trước phần trả lời ngắn: gộp các dòng học sinh, ghi số La Mã của phần
      cols.forEach(function (col, j) { if (col.kind === 'sep' && lines.length) { rows[r0][C0 + j] = { v: ['I', 'II', 'III', 'IV'][col.s] || '', s: 'yh' }; if (lines.length > 1) merges.push(A1(r0, C0 + j) + ':' + A1(r1, C0 + j)); } });
      // dòng tổng kết: số bài · TB · điểm TB từng phần · MAX · MIN
      var cnt = scores.length, avg = cnt ? r2(scores.reduce(function (s, v) { return s + v; }, 0) / cnt) : 0;
      var mx = cnt ? Math.max.apply(null, scores) : 0, mn = cnt ? Math.min.apply(null, scores) : 0;
      var sr = [];
      sr[0] = { v: 'Số bài: ' + cnt + (lines.length > cnt ? ' / ' + lines.length : ''), s: 'suml', f: '"Số bài: "&' + NB + (lines.length ? '&IF(' + NB + '<' + lines.length + '," / ' + lines.length + '","")' : '') };
      for (var z = 1; z < CM; z++) sr[z] = { v: '', s: 'suml' };
      if (CM > 1) merges.push('A' + (last + 1) + ':' + XLc(CM - 1) + (last + 1));
      sr[CM] = { v: 'TB', s: 'sum' };
      sr[E] = { v: avg, s: 'n2b', f: 'IF(' + NB + '=0,0,ROUND(AVERAGE(' + SC + '),2))' };
      if (PC) ACT.forEach(function (si) { sr[PCOL(si)] = { v: cnt ? r2(sums[si] / cnt) : 0, s: 'n2b', f: 'IFERROR(ROUND(AVERAGE(' + arng(r0, PCOL(si), r1) + '),2),0)' }; });
      var mxw = Math.max(1, Math.min(4, Math.floor(cols.length / 2))), mnw = Math.max(1, Math.min(4, cols.length - mxw));
      sr[C0] = { v: 'MAX: ' + fmtNum(mx), s: 'max', f: 'IF(' + NB + '=0,"MAX: ","MAX: "&MAX(' + SC + '))' };
      for (z = 1; z < mxw; z++) sr[C0 + z] = { v: '', s: 'max' };
      sr[C0 + mxw] = { v: 'MIN: ' + fmtNum(mn), s: 'min', f: 'IF(' + NB + '=0,"MIN: ","MIN: "&MIN(' + SC + '))' };
      for (z = 1; z < mnw; z++) sr[C0 + mxw + z] = { v: '', s: 'min' };
      if (mxw > 1) merges.push(A1(last, C0) + ':' + A1(last, C0 + mxw - 1));
      if (mnw > 1) merges.push(A1(last, C0 + mxw) + ':' + A1(last, C0 + mxw + mnw - 1));
      rows[last] = sr; heights[last] = 16.95; heights[last + 1] = 7.2;
      // bảng xếp loại nằm ngang dưới bảng điểm
      var br = last + 2, bc = bandCounts(scores, maxS), BC0 = PC ? C0 : C0 + 2, lab0 = E + 1, lab1 = Math.max(E + 1, BC0 - 1);
      var bh = [], bv = [];
      for (var lc = lab0; lc <= lab1; lc++) { bh[lc] = { v: '', s: 'h' }; bv[lc] = { v: '', s: 'h' }; }
      bh[lab0] = { v: 'Xếp loại' + (maxS !== 10 ? '\n(thang 10)' : ''), s: 'h' };
      merges.push(A1(br, lab0) + ':' + A1(br + 1, lab1));
      var bBoxes = [[br, lab0, br + 1, lab1]];
      BANDS.forEach(function (b, i) {
        var c = BC0 + i * 5;
        for (var t = 0; t < 5; t++) { bh[c + t] = { v: '', s: 'bandh' }; bv[c + t] = { v: '', s: t < 3 ? 'cb' : 'pctw' }; }
        bh[c] = { v: b.name + ' (' + b.label + ')', s: 'bandh' };
        bv[c] = { v: bc[i], s: 'cb', f: bandF(SC, maxS, i) };
        bv[c + 3] = { v: cnt ? bc[i] / cnt : 0, s: 'pctw', f: 'IF(' + NB + '=0,0,' + A1(br + 1, c) + '/' + NB + ')' };
        merges.push(A1(br, c) + ':' + A1(br, c + 4), A1(br + 1, c) + ':' + A1(br + 1, c + 2), A1(br + 1, c + 3) + ':' + A1(br + 1, c + 4));
        bBoxes.push([br, c, br + 1, c + 4], [br + 1, c, br + 1, c + 2]);
      });
      rows[br] = bh; rows[br + 1] = bv; heights[br] = heights[br + 1] = 16.95;
      // độ rộng cột theo mẫu đã chỉnh (vừa 1 trang A4 ngang)
      var widths = [4.33, 5.55, 18.2, 7.33].concat(withClass ? [5.6] : []).concat([4.2, 6.1]);
      for (var pw = 0; pw < PC; pw++) widths.push(6.78);
      cols.forEach(function (c) { widths.push(c.kind === 'short' ? 4.78 : c.kind === 'tfq' ? 4.8 : c.kind === 'sep' ? 3.33 : c.kind === 'tf' ? 3.66 : 3.78); });
      widths.push(6, 6);
      while (widths.length < BC0 + BANDS.length * 5) widths.push(3.78);
      // khung đậm: cả bảng, dòng tiêu đề, khối thống kê câu sai, từng nhóm cột (thông tin / điểm phần / Phần I / từng câu Đúng-Sai / Phần III)
      var boxes = [[2, 0, r1, LC], [2, 0, 2, LC], [3, 0, 5, LC], [2, 0, r1, E]].concat(PC ? [[2, E + 1, r1, C0 - 1]] : []);
      var g0 = null;
      cols.forEach(function (col, j) {
        var key = col.kind === 'sep' ? 'sep' + j : col.kind === 'mcq' || col.kind === 'short' ? 's' + col.s : 's' + col.s + 'q' + col.q;
        if (!g0 || g0.key !== key) { if (g0) boxes.push([2, C0 + g0.a, r1, C0 + j - 1]); g0 = { key: key, a: j }; }
        if (col.kind === 'tfq') boxes.push([2, C0 + j, r1, C0 + j]); // tách cột CÂU k khỏi 4 ý a b c d
      });
      if (g0) boxes.push([2, C0 + g0.a, r1, LC]);
      for (var b5 = r0; b5 < last; b5 += 5) boxes.push([b5, 0, Math.min(b5 + 4, last - 1), LC]); // viền đậm sau mỗi 5 học sinh
      boxes.push([last, 0, last, CM - 1], [last, CM, last, C0 - 1]);
      if (cols.length) boxes.push([last, C0, last, C0 + mxw - 1], [last, C0 + mxw, last, C0 + mxw + mnw - 1]);
      boxes = boxes.concat(bBoxes);
      // định dạng có điều kiện: ô sai → đỏ; điểm thấp đỏ / cao xanh; % sai cao → đỏ / vàng
      var cf = [];
      var runs = [], run = null;
      cols.forEach(function (col, j) {
        var ok = col.kind === 'mcq' || col.kind === 'tf' || col.kind === 'short';
        if (ok && run && run[1] === C0 + j - 1) run[1] = C0 + j; else if (ok) { run = [C0 + j, C0 + j]; runs.push(run); } else run = null;
      });
      if (lines.length) {
        runs.forEach(function (ru) { cf.push({ ref: A1(r0, ru[0]) + ':' + A1(r1, ru[1]), f: 'LEN(' + A1(r0, ru[0]) + ')>0', d: 'bad' }); });
        cols.forEach(function (col, j) { if (col.kind === 'mcq' || col.kind === 'tf') cf.push({ ref: A1(2, C0 + j), f: 'COUNTIF(' + rng(r0, C0 + j, r1) + ',"-")>0', d: 'hred' }); });
        var F7 = A1(r0, E), k10 = maxS / 10;
        cf.push({ ref: rng(r0, E, r1), f: 'AND(ISNUMBER(' + F7 + '),' + F7 + '<5*' + k10 + ')', d: 'bad', stop: 1 });
        cf.push({ ref: rng(r0, E, r1), f: 'AND(ISNUMBER(' + F7 + '),OR(' + F7 + '>=8*' + k10 + ',AND(' + NB + '>=10,' + F7 + '>=LARGE(' + SC + ',5))))', d: 'good', stop: 1 });
        cf.push({ ref: rng(r0, E, r1), f: 'AND(ISNUMBER(' + F7 + '),' + NB + '>=10,' + F7 + '<=SMALL(' + SC + ',5))', d: 'bad' });
      }
      if (cols.length) {
        cf.push({ ref: A1(4, C0) + ':' + A1(4, LC), f: 'AND(ISNUMBER(' + A1(4, C0) + '),' + A1(4, C0) + '>=50)', d: 'pbad', stop: 1 });
        cf.push({ ref: A1(4, C0) + ':' + A1(4, LC), f: 'AND(ISNUMBER(' + A1(4, C0) + '),' + A1(4, C0) + '>=30)', d: 'pwarn' });
      }
      return { name: name, kind: 'class', rows: rows, merges: merges, cols: widths, hidden: [HR, HM], viewCols: LC + 1, freeze: { r: 6, c: E + 1 }, landscape: true, center: true, fitH: lines.length <= 60 ? 1 : 0, printRows: [2, 5], heights: heights, boxes: boxes, zebra: [r0, r1], cf: cf,
        meta: { r0: r0, r1: r1, E: E, colOf: colOf, n: lines.length } };
    }

    var sheets = [], classSheets = [];
    var subject = exam.name || '';
    var main;
    if (multiClass) {
      main = buildSheet('CHUNG', 'THỐNG KÊ CHUNG – ' + subject + ' – ' + classes.map(function (c) { return c.name; }).join(', '), all, true);
      sheets.push(main);
      classes.forEach(function (c) {
        var sh = buildSheet(c.name, 'THỐNG KÊ ĐIỂM – ' + subject + ' – LỚP ' + c.name, all.filter(function (x) { return x.lop === c.name; }), false);
        sheets.push(sh); classSheets.push({ name: c.name, ss: c.students.length, sh: sh, a: 0, b: sh.meta.n - 1, ls: all.filter(function (x) { return x.lop === c.name; }) });
      });
      var others = all.filter(function (x) { return !x.lop; });
      if (others.length) { var osh = buildSheet('NGOÀI DS', 'BÀI KHÔNG KHỚP DANH SÁCH LỚP – ' + subject, others, false); sheets.push(osh); classSheets.push({ name: 'Ngoài DS', ss: 0, sh: osh, a: 0, b: others.length - 1, ls: others }); }
    } else {
      var cname = classes[0] ? classes[0].name : '';
      main = buildSheet(cname || 'THỐNG KÊ', 'BẢNG THỐNG KÊ KẾT QUẢ – ' + subject + (cname ? ' – LỚP ' + cname : ''), all, false);
      sheets.push(main);
      var inCls = all.filter(function (x) { return x.lop; }).length, oth = all.length - inCls;
      if (classes.length && inCls) classSheets.push({ name: cname, ss: classes[0].students.length, sh: main, a: 0, b: inCls - 1, ls: all.slice(0, inCls) });
      if (oth) classSheets.push({ name: classes.length ? 'Ngoài DS' : (exam.className || 'Tất cả'), ss: classes.length ? 0 : oth, sh: main, a: inCls, b: all.length - 1, ls: all.slice(inCls) });
    }
    function scoreRange(g) { var m = g.sh.meta; return XL.ref(g.sh.name) + arng(m.r0 + g.a, m.E, m.r0 + Math.max(g.a, g.b)); }

    // ---- Xếp loại theo lớp (Xuất sắc / Giỏi / Khá / TB / Yếu) ----
    (function () {
      var gr = [[{ v: 'THỐNG KÊ XẾP LOẠI THEO LỚP – ' + subject, s: 'title' }], [{ v: BANDS.map(function (b) { return b.name + ': ' + b.range; }).join(' · ') + (maxS !== 10 ? ' (quy về thang 10)' : ''), s: 'it' }]];
      var h1 = ['STT', 'LỚP', 'SĨ SỐ', 'SỐ BÀI', 'ĐIỂM TB', 'CAO NHẤT', 'THẤP NHẤT'].map(function (h) { return { v: h, s: 'h' }; });
      var h2 = h1.map(function () { return { v: '', s: 'h' }; });
      var gm = [];
      for (var i = 0; i < 7; i++) gm.push(XLc(i) + '3:' + XLc(i) + '4');
      BANDS.forEach(function (b, bi) {
        var c0 = 7 + bi * 2;
        h1[c0] = { v: b.name.toUpperCase() + '\n(' + b.range + ')', s: 'h' }; h1[c0 + 1] = { v: '', s: 'h' };
        h2[c0] = { v: 'SL', s: 'h' }; h2[c0 + 1] = { v: '%', s: 'h' };
        gm.push(XLc(c0) + '3:' + XLc(c0 + 1) + '3');
      });
      gr.push(h1, h2);
      var groups = classSheets.slice();
      var line = function (gp, i, total, R) {
        var ri = gr.length;
        var sc = gp.ls.filter(function (x) { return !x.absent && !x.g.noKey; }).map(function (x) { return x.b.score; });
        var n = sc.length, bc = bandCounts(sc, maxS), st = total ? 'n2b' : 'n2', cs = total ? 'sum' : 'c', N = A1(ri, 3);
        var row = [{ v: total ? '' : i + 1, s: cs }, { v: gp.name, s: cs }, { v: gp.ss || '', s: cs }, { v: n, s: cs, f: 'COUNT(' + R + ')' },
          { v: n ? r2(sc.reduce(function (a, b) { return a + b; }, 0) / n) : '', s: st, f: 'IF(' + N + '=0,"",ROUND(AVERAGE(' + R + '),2))' },
          { v: n ? Math.max.apply(null, sc) : '', s: st, f: 'IF(' + N + '=0,"",MAX(' + R + '))' }, { v: n ? Math.min.apply(null, sc) : '', s: st, f: 'IF(' + N + '=0,"",MIN(' + R + '))' }];
        bc.forEach(function (c, bi) { row.push({ v: c, s: cs, f: bandF(R, maxS, bi) }, { v: n ? c / n : '', s: 'pct', f: 'IF(' + N + '=0,"",' + A1(ri, 7 + bi * 2) + '/' + N + ')' }); });
        gr.push(row);
      };
      groups.forEach(function (gp, i) { line(gp, i, false, scoreRange(gp)); });
      if (groups.length > 1) line({ name: 'TỔNG', ss: students.length, ls: all }, 0, true, multiClass ? XL.ref(main.name) + arng(main.meta.r0, main.meta.E, main.meta.r1) : scoreRange({ sh: main, a: 0, b: all.length - 1 }));
      gr.push([]); gr.push([{ v: 'SL: số học sinh · %: tỉ lệ trên số bài đã chấm. Số liệu tự tính lại theo sheet DATA.', s: 'it' }]);
      var lastC = XLc(7 + BANDS.length * 2 - 1);
      gm.push('A2:' + lastC + '2', 'A' + gr.length + ':' + lastC + gr.length);
      var gLast = 3 + groups.length + (groups.length > 1 ? 1 : 0), gc = 7 + BANDS.length * 2 - 1;
      var gBox = tableBoxes(2, gLast, 0, gc, 2).concat([[2, 0, gLast, 6]]);
      BANDS.forEach(function (b, bi) { gBox.push([2, 7 + bi * 2, gLast, 8 + bi * 2]); });
      if (groups.length > 1) gBox.push([gLast, 0, gLast, gc]);
      sheets.push({ name: 'XẾP LOẠI', kind: 'grade', boxes: gBox, zebra: [4, gLast - (groups.length > 1 ? 1 : 0)], rows: gr, merges: gm, cols: [4.6, 9, 5.6, 5.6, 6.6, 6.6, 6.6].concat(BANDS.map(function () { return [6.2, 6.4]; }).reduce(function (a, b) { return a.concat(b); }, [])), freeze: { r: 4, c: 2 }, landscape: true, center: true, fitH: 1, heights: [22, 16, 48, 18] });
    })();

    // ---- Xếp hạng lớp theo tỉ lệ sai ----
    if (multiClass) {
      var metrics = [];
      cfg.forEach(function (c, si) {
        if (!c.n) return;
        if (c.type === 'tf') {
          for (var q = 0; q < c.n; q++) metrics.push({ label: 'ĐS CÂU ' + (q + 1), s: si, type: 'tf', qs: [q] });
          var qq = []; for (var q2 = 0; q2 < c.n; q2++) qq.push(q2);
          metrics.push({ label: 'CẢ PHẦN ĐÚNG SAI', s: si, type: 'tf', qs: qq });
        } else metrics.push({ label: nParts > 1 ? 'PHẦN ' + (si + 1) + (c.type === 'short' ? ' (TL ngắn)' : ' (ABCD)') : 'TỈ LỆ SAI', s: si, type: c.type, qs: null });
      });
      var rk = [[{ v: 'XẾP HẠNG TỈ LỆ CÂU SAI THEO LỚP – ' + subject, s: 'title' }], []];
      var hdr = [{ v: 'STT', s: 'h' }, { v: 'LỚP', s: 'h' }, { v: 'SỐ BÀI', s: 'h' }, { v: 'ĐIỂM TB', s: 'h' }];
      metrics.forEach(function (m) { hdr.push({ v: m.label, s: 'h' }, { v: 'HẠNG', s: 'h' }); });
      rk.push(hdr);
      var data = classSheets.filter(function (g) { return g.name !== 'Ngoài DS'; }).map(function (gp) {
        var ls = gp.ls.filter(function (x) { return !x.absent && !x.g.noKey; });
        var avg = ls.length ? r2(ls.reduce(function (s, x) { return s + x.b.score; }, 0) / ls.length) : 0;
        var vals = metrics.map(function (m) {
          var w = 0, t = 0;
          ls.forEach(function (x) {
            x.b.items.forEach(function (it) {
              if (it.s !== m.s || it.type !== m.type || !it.has) return;
              if (m.qs && m.qs.indexOf(it.q) < 0) return;
              t++; if (!it.ok) w++;
            });
          });
          return t ? w / t : null;
        });
        // công thức: tổng “Số sai” của các cột trong sheet lớp / (số bài × số ý)
        var ref = XL.ref(gp.sh.name), meta = gp.sh.meta;
        var fs = metrics.map(function (m) {
          var cs = [];
          Object.keys(meta.colOf).forEach(function (k) {
            var p = k.split('|'); if (p[0] !== m.type || +p[1] !== m.s) return;
            if (m.qs && m.qs.indexOf(+p[2]) < 0) return;
            cs.push(meta.colOf[k]);
          });
          return { cs: cs };
        });
        return { name: gp.name, n: ls.length, avg: avg, vals: vals, ref: ref, meta: meta, fs: fs, gp: gp };
      });
      data.sort(function (a, b) { return (a.vals[0] == null ? 9 : a.vals[0]) - (b.vals[0] == null ? 9 : b.vals[0]); });
      var rFirst = 3, rLast = 2 + data.length;
      var ranks = metrics.map(function (m, mi) {
        var arr = data.map(function (d) { return d.vals[mi]; }).filter(function (v) { return v != null; }).sort(function (a, b) { return a - b; });
        return function (v) { return v == null ? '' : arr.indexOf(v) + 1; };
      });
      data.forEach(function (d, i) {
        var ri = rk.length, R = scoreRange(d.gp), N = A1(ri, 2);
        var row = [{ v: i + 1, s: 'c' }, { v: d.name, s: 'c' }, { v: d.n, s: 'c', f: 'COUNT(' + R + ')' }, { v: d.avg, s: 'n2', f: 'IF(' + N + '=0,0,ROUND(AVERAGE(' + R + '),2))' }];
        d.vals.forEach(function (v, mi) {
          var cs = d.fs[mi].cs, vc = 4 + mi * 2;
          var f = cs.length ? 'IF(' + N + '=0,"",SUM(' + cs.map(function (c) { return d.ref + A1(3, c); }).join(',') + ')/(' + N + '*' + cs.length + '))' : '""';
          row.push({ v: v == null ? '' : v, s: 'pct', f: f }, { v: ranks[mi](v), s: 'c', f: 'IF(' + A1(ri, vc) + '="","",RANK(' + A1(ri, vc) + ',' + arng(rFirst, vc, rLast) + ',1))' });
        });
        rk.push(row);
      });
      rk.push([]); rk.push([{ v: 'Tỉ lệ sai càng thấp càng tốt; hạng 1 là lớp làm tốt nhất ở cột đó. Các câu đã quy về đề gốc.', s: 'it' }]);
      var rBox = tableBoxes(2, rLast, 0, 3 + metrics.length * 2, 1).concat([[2, 0, rLast, 3]]);
      metrics.forEach(function (m, mi) { rBox.push([2, 4 + mi * 2, rLast, 5 + mi * 2]); });
      sheets.push({ name: 'XẾP HẠNG LỚP', kind: 'rank', boxes: rBox, zebra: [3, rLast], rows: rk, cols: [5, 8, 8, 8].concat(metrics.map(function () { return [11, 6]; }).reduce(function (a, b) { return a.concat(b); }, [])), freeze: { r: 3, c: 2 }, landscape: true, center: true, fitH: 1, heights: [22, null, 34] });
    }

    // ---- Thống kê câu sai theo đề gốc (lấy từ dòng “Số sai” của bảng điểm chính) ----
    var graded = all.filter(function (x) { return !x.absent && !x.g.noKey; });
    var mm = main.meta, MR = XL.ref(main.name), NBm = 'COUNT(' + MR + arng(mm.r0, mm.E, mm.r1) + ')';
    var srows = [[{ v: 'BẢNG THỐNG KÊ ĐÁP ÁN (QUY VỀ ĐỀ GỐC' + (baseCode && codes.length > 1 ? ' – MÃ ' + baseCode : '') + ') – ' + subject, s: 'title' }], [{ v: graded.length + ' bài · ' + codes.length + ' mã đề', s: 'it', f: NBm + '&" bài · ' + codes.length + ' mã đề"' }], []];
    srows.push(['CÂU', 'ĐÁP ÁN ĐÚNG', 'SỐ BẠN SAI', '% SAI', 'BỎ TRỐNG', 'Chọn A', 'Chọn B', 'Chọn C', 'Chọn D', 'Sai phổ biến'].map(function (h) { return { v: h, s: 'h' }; }));
    var wcf = [];
    items.forEach(function (col) {
      var ri = srows.length, mc = mm.colOf[col.kind + '|' + col.s + '|' + col.q + '|' + (col.sub == null ? '' : col.sub)];
      var R = MR + arng(mm.r0, mc, mm.r1), W = MR + '$' + XLc(mc) + '$4', KEY = A1(ri, 1);
      var label = (multi ? (['I', 'II', 'III', 'IV', 'V'][col.s] + '.') : 'CÂU ') + (col.kind === 'short' ? 'TL' + (col.q + 1) : col.kind === 'tf' ? (col.q + 1) + 'abcd'[col.sub] : (col.q + 1));
      var wrong = 0, blank = 0, cnts = { A: 0, B: 0, C: 0, D: 0 }, wv = {};
      graded.forEach(function (x) {
        var it = find(x.b, col); if (!it || !it.has) return;
        if (col.kind === 'mcq' && cnts[it.stu] != null) cnts[it.stu]++;
        if (!it.ok) { wrong++; if (!it.stu) blank++; else { var v = col.kind === 'tf' ? tfLetter(it.stu) : col.kind === 'short' ? fmtShort(it.stu) : it.stu; wv[v] = (wv[v] || 0) + 1; } }
      });
      var ord = 'ABCDTF', top = Object.keys(wv).sort(function (a, b) { return wv[b] - wv[a] || ((ord.indexOf(a) + 1) || 99) - ((ord.indexOf(b) + 1) || 99); })[0], pct = graded.length ? wrong / graded.length : 0;
      var row = [{ v: label, s: 'l' }, { v: baseKeyOf(col), s: 'c' }, { v: wrong, s: pct >= 0.5 ? 'bad' : pct >= 0.3 ? 'warn' : 'c', x: 'c', f: W }, { v: pct, s: 'pct', f: 'IF(' + NBm + '=0,0,' + A1(ri, 2) + '/' + NBm + ')' }, { v: blank, s: 'c', f: 'COUNTIF(' + R + ',"-")' }];
      ['A', 'B', 'C', 'D'].forEach(function (L) { row.push(col.kind === 'mcq' ? { v: cnts[L], s: 'c', f: 'COUNTIF(' + R + ',"' + L + '")+IF(' + KEY + '="' + L + '",' + NBm + '-' + A1(ri, 2) + ',0)' } : { v: '', s: 'c' }); });
      var arr = col.kind === 'mcq' ? '{"A","B","C","D"}' : col.kind === 'tf' ? '{"T","F"}' : null;
      var topF = arr ? 'IFERROR(IF(MAX(COUNTIF(' + R + ',' + arr + '))=0,"",INDEX(' + arr + ',MATCH(MAX(COUNTIF(' + R + ',' + arr + ')),COUNTIF(' + R + ',' + arr + '),0))&" ("&MAX(COUNTIF(' + R + ',' + arr + '))&")"),"")' : null;
      row.push(topF ? { v: top ? top + ' (' + wv[top] + ')' : '', s: 'c', f: topF } : { v: top ? top + ' (' + wv[top] + ')' : '', s: 'c' });
      srows.push(row);
    });
    var wLast = srows.length - 1;
    if (wLast >= 4) {
      wcf.push({ ref: 'C5:C' + (wLast + 1), f: 'AND(ISNUMBER($D5),$D5>=0.5)', d: 'bad', stop: 1 });
      wcf.push({ ref: 'C5:C' + (wLast + 1), f: 'AND(ISNUMBER($D5),$D5>=0.3)', d: 'warn' });
    }
    sheets.push({ name: 'THỐNG KÊ CÂU SAI', kind: 'wrong', boxes: tableBoxes(3, wLast, 0, 9, 1).concat([[3, 0, wLast, 4], [3, 5, wLast, 8]]), zebra: [4, wLast], rows: srows, cols: [9, 11, 10, 8, 9, 7.5, 7.5, 7.5, 7.5, 12], freeze: { r: 4, c: 1 }, center: true, fitH: 1, cf: wcf, heights: [22, 16, null, 30], printRows: [3, 3] });

    // ---- Bảng thứ tự câu theo mã đề (giống sheet MADE) – các công thức ở bảng điểm dùng bảng này ----
    var mrows = [[{ v: 'THỨ TỰ CÂU THEO TỪNG MÃ ĐỀ (số thứ tự ý ZipGrade ứng với từng câu của đề gốc' + (baseCode ? ' ' + baseCode : '') + ')', s: 'title' }], []];
    var hrow = [{ v: 'MÃ ĐỀ', s: 'h' }, { v: 'GHI CHÚ', s: 'h' }];
    items.forEach(function (col) { hrow.push({ v: col.kind === 'tf' ? (col.q + 1) + 'abcd'[col.sub] : col.kind === 'short' ? 'TL' + (col.q + 1) : col.q + 1, s: 'h' }); });
    mrows.push(hrow);
    codes.forEach(function (code) {
      var m = code === baseCode ? null : (exam.maps || {})[code];
      var row = [{ v: String(code), s: 'cb' }, { v: code === baseCode ? 'gốc' : (m ? '' : 'chưa nhập'), s: 'c' }];
      items.forEach(function (col) {
        var cq = m && m[col.s] && m[col.s][col.q] != null ? m[col.s][col.q] : col.q;
        row.push({ v: zgNo(col.s, cq, col.kind, col.sub), s: 'c' });
      });
      mrows.push(row);
    });
    mrows.push([]); mrows.push([{ v: 'Bảng điểm lấy đáp án học sinh trong DATA theo số thứ tự này. Mã đề chưa nhập thứ tự thì coi như trùng đề gốc.', s: 'it' }]);
    var mLast = 2 + codes.length;
    sheets.push({ name: 'MÃ ĐỀ', kind: 'map', boxes: tableBoxes(2, mLast, 0, hrow.length - 1, 1).concat([[2, 0, mLast, 1]]), zebra: [3, mLast], rows: mrows, cols: [8, 9].concat(items.map(function () { return 4.5; })), landscape: true, fitH: 1 });

    // ---- DATA + danh sách lớp ----
    var data2 = zipgradeRows(T, exam, students);
    sheets.push({ name: 'DATA', rows: data2.map(function (r, i) { return r.map(function (v) { return i === 0 ? { v: v, s: 'bold' } : v; }); }), freeze: { r: 1, c: 0 } });
    if (students.length) {
      var ds = [['STT', 'SBD', 'HỌ', 'TÊN', 'LỚP'].map(function (h) { return { v: h, s: 'h' }; })];
      students.forEach(function (s, i) { ds.push([{ v: i + 1, s: 'c' }, { v: +sbdKey(s.sbd) || s.sbd, s: 'c' }, { v: s.ho, s: 'l' }, { v: s.ten, s: 'l' }, { v: s.lop || '', s: 'c' }]); });
      sheets.push({ name: 'DS_LOP', boxes: tableBoxes(0, ds.length - 1, 0, 4, 1), zebra: [1, ds.length - 1], rows: ds, cols: [5, 8, 22, 10, 8], center: true, printRows: [0, 0] });
    }
    return sheets;
  }
  function fmtNum(x) { return String(r2(x)); }

  var api = { BANDS: BANDS, bandOf: bandOf, bandCounts: bandCounts, statsSheets: statsSheets, baseView: baseView, parseMap: parseMap, mapToText: mapToText, keyFromBase: keyFromBase, grade: grade, cfgOf: cfgOf, maxScore: maxScore, zipgradeRows: zipgradeRows, toCSV: toCSV, statsWorkbook: statsWorkbook, splitName: splitName, sbdKey: sbdKey, findStudent: findStudent, shortEq: shortEq, numOf: numOf, tfLetter: tfLetter };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Report = api;
})(this);
