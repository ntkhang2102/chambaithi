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
    { id: 'xs', name: 'Xuất sắc', short: 'XS', min: 9, range: 'từ 9' },
    { id: 'g', name: 'Giỏi', short: 'G', min: 8, range: '8 – dưới 9' },
    { id: 'k', name: 'Khá', short: 'K', min: 6.5, range: '6,5 – dưới 8' },
    { id: 'tb', name: 'Trung bình', short: 'TB', min: 5, range: '5 – dưới 6,5' },
    { id: 'y', name: 'Yếu', short: 'Y', min: -1, range: 'dưới 5' }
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
  function sbdKey(s) { s = String(s == null ? '' : s).replace(/\D/g, ''); return s.replace(/^0+(?=\d)/, ''); }
  function findStudent(students, sbd) {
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

  // ---------- Excel thống kê ----------
  function statsWorkbook(T, exam, classes) { return XL.write(statsSheets(T, exam, classes)); }
  function statsSheets(T, exam, classes) {
    classes = (classes || []).filter(Boolean);
    var cfg = cfgOf(T, exam), XLc = XL.colName;
    var students = [];
    classes.forEach(function (c) { c.students.forEach(function (st) { students.push(Object.assign({}, st, { lop: c.name })); }); });
    var multiClass = classes.length > 1;
    var nParts = cfg.length, multi = cfg.filter(function (c) { return c.n > 0; }).length > 1;
    var baseKey = (exam.keys || {})[exam.baseCode] || (exam.keys || {})[Object.keys(exam.keys || {}).sort()[0]] || null;
    var slots = zgSlots(T, exam);
    function zgNo(s, q, type, sub) {
      for (var i = 0; i < slots.length; i++) { var x = slots[i]; if (x.s === s && x.q === q && x.type === type && (sub == null || x.sub === sub)) return i + 1; }
      return '';
    }
    var cols = [];
    cfg.forEach(function (c, si) {
      for (var q = 0; q < c.n; q++) {
        if (c.type === 'mcq') cols.push({ kind: 'mcq', s: si, q: q, label: String(q + 1), zg: zgNo(si, q, 'mcq') });
        else if (c.type === 'tf') {
          cols.push({ kind: 'tfq', s: si, q: q, label: 'CÂU\n' + (q + 1), zg: '' });
          for (var sub = 0; sub < 4; sub++) cols.push({ kind: 'tf', s: si, q: q, sub: sub, label: (q + 1) + 'abcd'[sub], zg: zgNo(si, q, 'tf', sub) });
        } else cols.push({ kind: 'short', s: si, q: q, label: 'TL' + (q + 1), zg: zgNo(si, q, 'short') });
      }
    });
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

    // Gắn học sinh <-> bài
    var all = (exam.results || []).map(function (r) {
      var st = findStudent(students, r.sbd), g = grade(T, exam, r);
      return { r: r, g: g, b: g.noKey ? g : baseView(T, exam, g), st: st, nm: st ? { ho: st.ho, ten: st.ten } : nameOf(r, []), lop: st ? st.lop : '', idx: st ? students.indexOf(st) : 1e6 + (+sbdKey(r.sbd) || 0) };
    });
    var taken = {};
    all.forEach(function (x) { if (x.st) taken[students.indexOf(x.st)] = 1; });
    students.forEach(function (st, i) { if (!taken[i]) all.push({ absent: true, st: st, nm: { ho: st.ho, ten: st.ten }, lop: st.lop, idx: i }); });
    all.sort(function (a, b) { return a.idx - b.idx; });

    function buildSheet(name, title, lines, withClass) {
      var C0 = (withClass ? 7 : 6) + nParts;
      var rows = [[{ v: title, s: 'title' }], [], [], [], [], []], merges = ['A1:' + XLc(Math.min(C0 + cols.length - 1, 30)) + '1'], heights = [];
      var H = ['STT', 'SBD', 'HỌ VÀ TÊN', '', withClass ? 'LỚP' : null, 'Mã', 'ĐIỂM'].filter(function (x) { return x !== null; });
      H.forEach(function (h, i) { rows[2][i] = { v: h, s: 'h' }; for (var r = 3; r <= 5; r++) rows[r][i] = { v: '', s: 'h' }; });
      var E = H.length - 1; // cột ĐIỂM
      merges.push('C3:D3');
      for (var r3 = 3; r3 <= 5; r3++) for (var i3 = 0; i3 <= E; i3++) rows[r3][i3] = { v: '', s: 'h2' };
      rows[3][0] = { v: 'THỐNG KÊ CÂU SAI', s: 'h2' }; merges.push('A4:' + XLc(E - 1) + '6');
      rows[3][E] = { v: 'Số sai', s: 'h2' }; rows[4][E] = { v: '% sai', s: 'h2' }; rows[5][E] = { v: 'ĐA', s: 'h2' };
      cfg.forEach(function (c, si) { rows[2][E + 1 + si] = { v: nParts > 1 ? 'PHẦN\n' + (si + 1) : 'SỐ CÂU\nĐÚNG', s: 'h' }; for (var r = 3; r <= 5; r++) rows[r][E + 1 + si] = { v: '', s: 'h2' }; });
      heights[2] = 30;
      var done = lines.filter(function (x) { return !x.absent && !x.g.noKey; }), n = done.length;
      cols.forEach(function (col, j) {
        var ci = C0 + j, wrong = 0, pts = 0;
        rows[1][ci] = col.zg === '' ? null : { v: col.zg, s: 'it' };
        rows[2][ci] = { v: col.label, s: 'h' };
        done.forEach(function (x) {
          if (col.kind === 'tfq') { for (var sub = 0; sub < 4; sub++) { var it = find(x.b, col, sub); if (it && it.has && !it.ok) wrong++; } var tq0 = findTfq(x.b, col); pts += tq0 ? tq0.score || 0 : 0; }
          else { var it2 = find(x.b, col); if (it2 && it2.has && !it2.ok) wrong++; }
        });
        // cột CÂU k (Đúng/Sai): tổng điểm cả lớp đạt được ở câu đó
        rows[3][ci] = col.kind === 'tfq' ? { v: n ? r2(pts / n) : 0, s: 'n2b' } : { v: wrong, s: 'c' };
        var den = col.kind === 'tfq' ? n * 4 : n;
        var pc = den ? Math.round(wrong * 100 / den) : 0;
        rows[4][ci] = { v: pc, s: pc >= 50 ? 'bad' : pc >= 30 ? 'warn' : 'c' };
        rows[5][ci] = { v: col.kind === 'tfq' ? '' : baseKeyOf(col), s: 'sum' };
      });
      var r0 = 6, scores = [], sums = cfg.map(function () { return 0; });
      // tô màu điểm: đỏ nếu dưới 5 (quy về thang 10) hoặc thuộc 5 bạn thấp nhất; xanh lá nếu từ 8 trở lên hoặc thuộc 5 bạn cao nhất
      var maxS0 = maxScore(cfg) || 10, srt = done.map(function (x) { return x.b.score; }).sort(function (a, b) { return a - b; });
      var lowCut = srt.length >= 10 ? srt[4] : -1, highCut = srt.length >= 10 ? srt[srt.length - 5] : 1e9;
      var scoreStyle = function (sc) {
        var t = sc * 10 / maxS0;
        if (t < 5) return 'n2bad';
        if (t >= 8 || sc >= highCut) return 'n2good';
        if (sc <= lowCut) return 'n2bad';
        return 'n2b';
      };
      lines.forEach(function (x, i) {
        var row = [], ri = r0 + i, k = 0;
        row[k++] = { v: i + 1, s: 'c' };
        var sb = sbdKey(x.absent ? x.st.sbd : x.r.sbd);
        row[k++] = { v: sb ? +sb : '', s: 'c' };
        row[k++] = { v: x.nm.ho, s: 'l' }; row[k++] = { v: x.nm.ten, s: 'l' };
        if (withClass) row[k++] = { v: x.lop || '', s: 'c' };
        row[k++] = { v: x.absent ? '' : (x.g.code || x.r.made || ''), s: 'c' };
        if (x.absent) {
          row[k] = { v: 'X', s: 'blank' };
          for (var a = k + 1; a < C0 + cols.length; a++) row[a] = { v: '', s: 'c' };
          rows[ri] = row; return;
        }
        var g = x.b;
        row[k] = { v: g.noKey ? 'Chưa có ĐA' : g.score, s: g.noKey ? 'blank' : scoreStyle(g.score) };
        if (!g.noKey) {
          scores.push(g.score);
          g.parts.forEach(function (p, si) { var v = nParts > 1 ? p.score : p.ok; row[E + 1 + si] = { v: v, s: 'n2' }; sums[si] += v; });
        }
        cols.forEach(function (col, j) {
          var ci = C0 + j;
          if (g.noKey) { row[ci] = { v: '', s: 'c' }; return; }
          if (col.kind === 'tfq') { var tq = findTfq(g, col); row[ci] = { v: tq ? tq.score : 0, s: 'n2' }; return; }
          var it = find(g, col);
          if (!it || !it.has) { row[ci] = { v: '', s: 'c' }; return; }
          // đúng: để trống (ô trắng); sai hoặc không tô: ô đỏ
          if (it.ok) { row[ci] = { v: '', s: 'c' }; return; }
          var stu = col.kind === 'tf' ? tfLetter(it.stu) : col.kind === 'short' ? fmtShort(it.stu) : it.stu;
          row[ci] = !stu ? { v: '', s: 'bad' } : { v: col.kind === 'short' && !isNaN(numOf(stu)) ? numOf(stu) : stu, s: 'bad' };
        });
        rows[ri] = row;
      });
      var last = r0 + lines.length, cnt = scores.length;
      var avg = cnt ? r2(scores.reduce(function (s, v) { return s + v; }, 0) / cnt) : 0;
      var mx = cnt ? Math.max.apply(null, scores) : 0, mn = cnt ? Math.min.apply(null, scores) : 0;
      var sr = []; sr[E - 1] = { v: 'TB', s: 'sum' }; sr[E] = { v: avg, s: 'n2b' };
      cfg.forEach(function (c, si) { sr[E + 1 + si] = { v: cnt ? r2(sums[si] / cnt) : 0, s: 'n2b' }; });
      rows[last] = sr;
      rows[last + 1] = [{ v: 'ĐIỂM TRUNG BÌNH: ' + avg, s: 'bold' }, null, null, null, { v: 'MAX: ' + mx, s: 'bold' }, null, null, { v: 'MIN: ' + mn, s: 'bold' }, null, null, { v: 'Số bài: ' + cnt + (lines.length > cnt ? ' / ' + lines.length : ''), s: 'bold' }];
      var maxS = maxScore(cfg) || 10, bc = bandCounts(scores, maxS);
      var br = last + 3;
      rows[br] = [{ v: 'XẾP LOẠI' + (maxS !== 10 ? ' (quy về thang 10)' : ''), s: 'bold' }];
      rows[br + 1] = [{ v: 'Xếp loại', s: 'h' }, { v: '', s: 'h' }, { v: 'Khoảng điểm', s: 'h' }, { v: '', s: 'h' }, { v: 'SL', s: 'h' }, { v: 'Tỉ lệ', s: 'h' }];
      merges.push('A' + (br + 2) + ':B' + (br + 2), 'C' + (br + 2) + ':D' + (br + 2));
      BANDS.forEach(function (b, i) {
        rows[br + 2 + i] = [{ v: b.name, s: 'l' }, { v: '', s: 'l' }, { v: b.range, s: 'l' }, { v: '', s: 'l' }, { v: bc[i], s: 'c' }, { v: cnt ? bc[i] / cnt : 0, s: 'pct' }];
        merges.push('A' + (br + 3 + i) + ':B' + (br + 3 + i), 'C' + (br + 3 + i) + ':D' + (br + 3 + i));
      });
      // cột gọn để in vừa A4 ngang
      var widths = [3.6, 5.6, 13, 6.5].concat(withClass ? [5] : []).concat([3.6, 5.6]);
      cfg.forEach(function () { widths.push(nParts > 1 ? 5 : 6); });
      cols.forEach(function (c) { widths.push(c.kind === 'short' ? 5.4 : c.kind === 'tfq' ? 4.4 : 2.7); });
      // khung đậm: cả bảng, dòng tiêu đề, khối thống kê câu sai, từng nhóm cột (thông tin / điểm phần / Phần I / từng câu Đúng-Sai / Phần III)
      var LC = C0 + cols.length - 1, rB = Math.max(5, last - 1);
      var boxes = [[2, 0, rB, LC], [2, 0, 2, LC], [3, 0, 5, LC], [2, 0, rB, E], [2, E + 1, rB, C0 - 1]];
      var g0 = null;
      cols.forEach(function (col, j) {
        var key = col.kind === 'mcq' || col.kind === 'short' ? 's' + col.s : 's' + col.s + 'q' + col.q;
        if (!g0 || g0.key !== key) { if (g0) boxes.push([2, C0 + g0.a, rB, C0 + j - 1]); g0 = { key: key, a: j }; }
        if (col.kind === 'tfq') boxes.push([2, C0 + j, rB, C0 + j]); // tách cột CÂU k khỏi 4 ý a b c d
      });
      if (g0) boxes.push([2, C0 + g0.a, rB, LC]);
      boxes.push([last, E - 1, last, E + nParts]);
      for (var b5 = r0; b5 < last; b5 += 5) boxes.push([b5, 0, Math.min(b5 + 4, last - 1), LC]); // viền đậm sau mỗi 5 học sinh
      boxes = boxes.concat(tableBoxes(br + 1, br + 1 + BANDS.length, 0, 5, 1));
      heights[3] = heights[4] = heights[5] = 17;
      return { name: name, kind: 'class', rows: rows, merges: merges, cols: widths, freeze: { r: 6, c: E + 1 }, landscape: true, heights: heights, boxes: boxes, zebra: [6, last - 1] };
    }

    var sheets = [];
    var subject = exam.name || '';
    if (multiClass) {
      sheets.push(buildSheet('CHUNG', 'THỐNG KÊ CHUNG – ' + subject + ' – ' + classes.map(function (c) { return c.name; }).join(', '), all, true));
      classes.forEach(function (c) {
        sheets.push(buildSheet(c.name, 'THỐNG KÊ ĐIỂM – ' + subject + ' – LỚP ' + c.name, all.filter(function (x) { return x.lop === c.name; }), false));
      });
      var others = all.filter(function (x) { return !x.lop; });
      if (others.length) sheets.push(buildSheet('NGOÀI DS', 'BÀI KHÔNG KHỚP DANH SÁCH LỚP – ' + subject, others, false));
    } else {
      var cname = classes[0] ? classes[0].name : '';
      sheets.push(buildSheet(cname || 'THỐNG KÊ', 'BẢNG THỐNG KÊ KẾT QUẢ – ' + subject + (cname ? ' – LỚP ' + cname : ''), all, false));
    }

    // ---- Xếp loại theo lớp (Xuất sắc / Giỏi / Khá / TB / Yếu) ----
    (function () {
      var maxS = maxScore(cfg) || 10;
      var gr = [[{ v: 'THỐNG KÊ XẾP LOẠI THEO LỚP – ' + subject, s: 'title' }], [{ v: BANDS.map(function (b) { return b.name + ': ' + b.range; }).join(' · ') + (maxS !== 10 ? ' (quy về thang 10)' : ''), s: 'it' }]];
      var h1 = ['STT', 'LỚP', 'SĨ\nSỐ', 'SỐ\nBÀI', 'ĐIỂM\nTB', 'CAO\nNHẤT', 'THẤP\nNHẤT'].map(function (h) { return { v: h, s: 'h' }; });
      var h2 = h1.map(function () { return { v: '', s: 'h' }; });
      var gm = [];
      for (var i = 0; i < 7; i++) gm.push(XLc(i) + '3:' + XLc(i) + '4');
      BANDS.forEach(function (b, bi) {
        var c0 = 7 + bi * 2;
        h1[c0] = { v: b.name.toUpperCase().replace(' ', '\n') + '\n(' + b.range + ')', s: 'h' }; h1[c0 + 1] = { v: '', s: 'h' };
        h2[c0] = { v: 'SL', s: 'h' }; h2[c0 + 1] = { v: '%', s: 'h' };
        gm.push(XLc(c0) + '3:' + XLc(c0 + 1) + '3');
      });
      gr.push(h1, h2);
      var groups = classes.map(function (c) { return { name: c.name, ss: c.students.length, ls: all.filter(function (x) { return x.lop === c.name; }) }; });
      var others = all.filter(function (x) { return !x.lop; });
      if (others.length) groups.push({ name: classes.length ? 'Ngoài DS' : (exam.className || 'Tất cả'), ss: classes.length ? 0 : others.length, ls: others });
      var line = function (gp, i, total) {
        var sc = gp.ls.filter(function (x) { return !x.absent && !x.g.noKey; }).map(function (x) { return x.b.score; });
        var n = sc.length, bc = bandCounts(sc, maxS), st = total ? 'n2b' : 'n2', cs = total ? 'sum' : 'c';
        var row = [{ v: total ? '' : i + 1, s: cs }, { v: gp.name, s: cs }, { v: gp.ss || '', s: cs }, { v: n, s: cs },
          { v: n ? r2(sc.reduce(function (a, b) { return a + b; }, 0) / n) : '', s: st }, { v: n ? Math.max.apply(null, sc) : '', s: st }, { v: n ? Math.min.apply(null, sc) : '', s: st }];
        bc.forEach(function (c) { row.push({ v: c, s: cs }, { v: n ? c / n : '', s: 'pct' }); });
        return row;
      };
      groups.forEach(function (gp, i) { gr.push(line(gp, i, false)); });
      if (groups.length > 1) gr.push(line({ name: 'TỔNG', ss: students.length, ls: all }, 0, true));
      gr.push([]); gr.push([{ v: 'SL: số học sinh · %: tỉ lệ trên số bài đã chấm.', s: 'it' }]);
      var lastC = XLc(7 + BANDS.length * 2 - 1);
      gm.push('A2:' + lastC + '2', 'A' + gr.length + ':' + lastC + gr.length);
      var gLast = 3 + groups.length + (groups.length > 1 ? 1 : 0), gc = 7 + BANDS.length * 2 - 1;
      var gBox = tableBoxes(2, gLast, 0, gc, 2).concat([[2, 0, gLast, 6]]);
      BANDS.forEach(function (b, bi) { gBox.push([2, 7 + bi * 2, gLast, 8 + bi * 2]); });
      if (groups.length > 1) gBox.push([gLast, 0, gLast, gc]);
      sheets.push({ name: 'XẾP LOẠI', kind: 'grade', boxes: gBox, zebra: [4, gLast - (groups.length > 1 ? 1 : 0)], rows: gr, merges: gm, cols: [3.6, 7, 4.6, 4.6, 5.6, 5.6, 5.6].concat(BANDS.map(function () { return [4.2, 5.2]; }).reduce(function (a, b) { return a.concat(b); }, [])), freeze: { r: 4, c: 2 }, landscape: true, heights: [null, null, 50] });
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
      var data = classes.map(function (c) {
        var ls = all.filter(function (x) { return x.lop === c.name && !x.absent && !x.g.noKey; });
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
        return { name: c.name, n: ls.length, avg: avg, vals: vals };
      });
      var ranks = metrics.map(function (m, mi) {
        var arr = data.map(function (d) { return d.vals[mi]; }).filter(function (v) { return v != null; }).sort(function (a, b) { return a - b; });
        return function (v) { return v == null ? '' : arr.indexOf(v) + 1; };
      });
      data.sort(function (a, b) { return (a.vals[0] == null ? 9 : a.vals[0]) - (b.vals[0] == null ? 9 : b.vals[0]); });
      data.forEach(function (d, i) {
        var row = [{ v: i + 1, s: 'c' }, { v: d.name, s: 'c' }, { v: d.n, s: 'c' }, { v: d.avg, s: 'n2' }];
        d.vals.forEach(function (v, mi) { row.push({ v: v == null ? '' : v, s: 'pct' }, { v: ranks[mi](v), s: 'c' }); });
        rk.push(row);
      });
      rk.push([]); rk.push([{ v: 'Tỉ lệ sai càng thấp càng tốt; hạng 1 là lớp làm tốt nhất ở cột đó. Các câu đã quy về đề gốc.', s: 'it' }]);
      var rLast = 2 + data.length, rBox = tableBoxes(2, rLast, 0, 3 + metrics.length * 2, 1).concat([[2, 0, rLast, 3]]);
      metrics.forEach(function (m, mi) { rBox.push([2, 4 + mi * 2, rLast, 5 + mi * 2]); });
      sheets.push({ name: 'XẾP HẠNG LỚP', kind: 'rank', boxes: rBox, zebra: [3, rLast], rows: rk, cols: [5, 8, 8, 8].concat(metrics.map(function () { return [11, 6]; }).reduce(function (a, b) { return a.concat(b); }, [])), freeze: { r: 3, c: 2 }, landscape: true, heights: [null, null, 32] });
    }

    // ---- Thống kê câu sai theo đề gốc ----
    var graded = all.filter(function (x) { return !x.absent && !x.g.noKey; });
    var srows = [[{ v: 'BẢNG THỐNG KÊ ĐÁP ÁN (QUY VỀ ĐỀ GỐC' + (exam.baseCode ? ' – MÃ ' + exam.baseCode : '') + ') – ' + subject, s: 'title' }], [{ v: graded.length + ' bài · ' + Object.keys(exam.keys || {}).length + ' mã đề', s: 'it' }], []];
    srows.push(['CÂU', 'ĐÁP ÁN ĐÚNG', 'SỐ BẠN SAI', '% SAI', 'BỎ TRỐNG', 'Chọn A', 'Chọn B', 'Chọn C', 'Chọn D', 'Sai phổ biến'].map(function (h) { return { v: h, s: 'h' }; }));
    cols.forEach(function (col) {
      if (col.kind === 'tfq') return;
      var label = (multi ? (['I', 'II', 'III', 'IV', 'V'][col.s] + '.') : 'CÂU ') + (col.kind === 'short' ? 'TL' + (col.q + 1) : col.kind === 'tf' ? (col.q + 1) + 'abcd'[col.sub] : (col.q + 1));
      var wrong = 0, blank = 0, cnts = { A: 0, B: 0, C: 0, D: 0 }, wv = {};
      graded.forEach(function (x) {
        var it = find(x.b, col); if (!it || !it.has) return;
        if (col.kind === 'mcq' && cnts[it.stu] != null) cnts[it.stu]++;
        if (!it.ok) { wrong++; if (!it.stu) blank++; else { var v = col.kind === 'tf' ? tfLetter(it.stu) : col.kind === 'short' ? fmtShort(it.stu) : it.stu; wv[v] = (wv[v] || 0) + 1; } }
      });
      var top = Object.keys(wv).sort(function (a, b) { return wv[b] - wv[a]; })[0], pct = graded.length ? wrong / graded.length : 0;
      srows.push([{ v: label, s: 'l' }, { v: baseKeyOf(col), s: 'c' }, { v: wrong, s: pct >= 0.5 ? 'bad' : 'c' }, { v: pct, s: 'pct' }, { v: blank, s: 'c' },
        { v: col.kind === 'mcq' ? cnts.A : '', s: 'c' }, { v: col.kind === 'mcq' ? cnts.B : '', s: 'c' }, { v: col.kind === 'mcq' ? cnts.C : '', s: 'c' }, { v: col.kind === 'mcq' ? cnts.D : '', s: 'c' },
        { v: top ? top + ' (' + wv[top] + ')' : '', s: 'c' }]);
      if (pct >= 0.3 && pct < 0.5) srows[srows.length - 1][2].s = 'warn';
    });
    var wLast = srows.length - 1;
    sheets.push({ name: 'THỐNG KÊ CÂU SAI', kind: 'wrong', boxes: tableBoxes(3, wLast, 0, 9, 1).concat([[3, 0, wLast, 4], [3, 5, wLast, 8]]), zebra: [4, wLast], rows: srows, cols: [10, 13, 11, 8, 10, 8, 8, 8, 8, 14], freeze: { r: 4, c: 1 } });

    // ---- Bảng thứ tự câu theo mã đề (giống sheet MADE) ----
    var codes = Object.keys(exam.keys || {}).sort();
    if (codes.length > 1 || exam.baseCode) {
      var mrows = [[{ v: 'THỨ TỰ CÂU THEO TỪNG MÃ ĐỀ (số thứ tự ý ZipGrade ứng với từng câu của đề gốc ' + (exam.baseCode || '') + ')', s: 'title' }], []];
      var hrow = [{ v: 'ĐỀ GỐC →', s: 'h' }];
      cols.forEach(function (col) { if (col.kind !== 'tfq') hrow.push({ v: col.kind === 'tf' ? (col.q + 1) + 'abcd'[col.sub] : col.kind === 'short' ? 'TL' + (col.q + 1) : col.q + 1, s: 'h' }); });
      mrows.push(hrow);
      codes.forEach(function (code) {
        var m = code === exam.baseCode ? null : (exam.maps || {})[code];
        var row = [{ v: 'MÃ ĐỀ ' + code + (code === exam.baseCode ? ' (gốc)' : (m ? '' : ' (chưa nhập)')), s: 'h2' }];
        cols.forEach(function (col) {
          if (col.kind === 'tfq') return;
          var cq = m && m[col.s] && m[col.s][col.q] != null ? m[col.s][col.q] : col.q;
          row.push({ v: zgNo(col.s, cq, col.kind, col.sub), s: 'c' });
        });
        mrows.push(row);
      });
      sheets.push({ name: 'MÃ ĐỀ', kind: 'map', boxes: tableBoxes(2, mrows.length - 1, 0, hrow.length - 1, 1).concat([[2, 0, mrows.length - 1, 0]]), zebra: [3, mrows.length - 1], rows: mrows, cols: [18].concat(cols.map(function () { return 4.5; })) });
    }

    // ---- DATA + danh sách lớp ----
    var data2 = zipgradeRows(T, exam, students);
    sheets.push({ name: 'DATA', rows: data2.map(function (r, i) { return r.map(function (v) { return i === 0 ? { v: v, s: 'bold' } : v; }); }), freeze: { r: 1, c: 0 } });
    if (students.length) {
      var ds = [['STT', 'SBD', 'HỌ', 'TÊN', 'LỚP'].map(function (h) { return { v: h, s: 'h' }; })];
      students.forEach(function (s, i) { ds.push([{ v: i + 1, s: 'c' }, { v: +sbdKey(s.sbd) || s.sbd, s: 'c' }, { v: s.ho, s: 'l' }, { v: s.ten, s: 'l' }, { v: s.lop || '', s: 'c' }]); });
      sheets.push({ name: 'DS_LOP', boxes: tableBoxes(0, ds.length - 1, 0, 4, 1), zebra: [1, ds.length - 1], rows: ds, cols: [5, 8, 22, 10, 8] });
    }
    return sheets;
  }

  var api = { BANDS: BANDS, bandOf: bandOf, bandCounts: bandCounts, statsSheets: statsSheets, baseView: baseView, parseMap: parseMap, mapToText: mapToText, keyFromBase: keyFromBase, grade: grade, cfgOf: cfgOf, maxScore: maxScore, zipgradeRows: zipgradeRows, toCSV: toCSV, statsWorkbook: statsWorkbook, splitName: splitName, sbdKey: sbdKey, findStudent: findStudent, shortEq: shortEq, numOf: numOf, tfLetter: tfLetter };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Report = api;
})(this);
