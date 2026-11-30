/* Bộ dựng phiếu trả lời — toạ độ tính bằng mm trên khổ A4 (210 x 297).
   Dùng chung cho cả việc IN phiếu và QUÉT phiếu, nên mọi vị trí ô tô đều
   được tính từ cùng một hàm buildLayout(). */
(function (root) {
  'use strict';

  var PAGE = { w: 210, h: 297 };
  var MARK = {
    size: 8,
    pts: { TL: [12, 12], TR: [198, 12], BR: [198, 285], BL: [12, 285], ML: [12, 148.5], MR: [198, 148.5] },
    orient: [23, 12], orientSize: 4
  };
  var X0 = 20, X1 = 190, YMAX = 278;
  var LETTERS = 'ABCDEFGH';
  var ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

  // ---------- Mẫu phiếu có sẵn ----------
  var BUILTIN = [
    {
      id: 'thpt2025', name: 'Phiếu riêng – THPT (18 – 4 – 6)', builtin: true, sbdDigits: 6, madeDigits: 3,
      sections: [
        { type: 'mcq', n: 18, k: 4, points: 0.25, title: 'Câu trắc nghiệm nhiều phương án lựa chọn' },
        { type: 'tf', n: 4, scale: [0.1, 0.25, 0.5, 1], title: 'Câu trắc nghiệm đúng sai' },
        { type: 'short', n: 6, points: 0.25, title: 'Câu trắc nghiệm trả lời ngắn' }
      ]
    },
    {
      id: 'thpt2025toan', name: 'Phiếu riêng – Toán (12 – 4 – 6)', builtin: true, sbdDigits: 6, madeDigits: 3,
      sections: [
        { type: 'mcq', n: 12, k: 4, points: 0.25, title: 'Câu trắc nghiệm nhiều phương án lựa chọn' },
        { type: 'tf', n: 4, scale: [0.1, 0.25, 0.5, 1], title: 'Câu trắc nghiệm đúng sai' },
        { type: 'short', n: 6, points: 0.5, title: 'Câu trắc nghiệm trả lời ngắn' }
      ]
    },
    {
      id: 'thpt2025anh', name: 'Phiếu riêng – 40 câu ABCD', builtin: true, sbdDigits: 6, madeDigits: 3,
      sections: [{ type: 'mcq', n: 40, k: 4, points: 0.25, title: 'Câu trắc nghiệm nhiều phương án lựa chọn' }]
    },
    {
      id: 'abcd50', name: 'Phiếu riêng – 50 câu ABCD', builtin: true, sbdDigits: 6, madeDigits: 3,
      sections: [{ type: 'mcq', n: 50, k: 4, points: 0.2, title: 'Câu trắc nghiệm nhiều phương án lựa chọn' }]
    },
    {
      id: 'abcd20', name: 'Phiếu riêng – 20 câu ABCD', builtin: true, sbdDigits: 3, madeDigits: 2,
      sections: [{ type: 'mcq', n: 20, k: 4, points: 0.5, title: 'Câu trắc nghiệm nhiều phương án lựa chọn' }]
    }
  ];

  function maxScore(tpl) {
    var s = 0;
    tpl.sections.forEach(function (sec) {
      if (sec.type === 'mcq' || sec.type === 'short') s += sec.n * (+sec.points || 0);
      else if (sec.type === 'tf') s += sec.n * (+(sec.scale || [0, 0, 0, 1])[3] || 0);
    });
    return Math.round(s * 1000) / 1000;
  }

  // Các ký hiệu của 1 cột trả lời ngắn (cột 0..3)
  function shortSymbols(col) {
    var s = [];
    if (col === 0) s.push('-');
    if (col === 1 || col === 2) s.push(',');
    for (var d = 0; d <= 9; d++) s.push(String(d));
    return s;
  }
  var SHORT_ROWS = ['-', ','].concat('0123456789'.split(''));

  // ---------- Dựng bố cục ----------
  function buildLayout(tpl, opts) {
    opts = opts || {};
    var L = { tpl: tpl, bubbles: [], texts: [], rects: [], lines: [], circlesFilled: [], overflow: false };
    var T = function (x, y, s, size, o) {
      o = o || {};
      L.texts.push({ x: x, y: y, s: s, size: size || 3, anchor: o.anchor || 'start', bold: !!o.bold, color: o.color || '#000', italic: !!o.italic });
    };
    var B = function (b) { L.bubbles.push(b); };

    // Tiêu đề
    T(105, 16, 'PHIẾU TRẢ LỜI TRẮC NGHIỆM', 5, { anchor: 'middle', bold: true });
    if (opts.school) T(105, 21.5, opts.school, 3.2, { anchor: 'middle' });

    // Khối SBD / Mã đề ở bên phải
    var sbdN = +tpl.sbdDigits || 0, madeN = +tpl.madeDigits || 0;
    var colW = 5.2, idTop = 26, boxY = 30.5, rowY0 = 39, rowStep = 4.6, idR = 1.85;
    var right = X1, leftLimit = X1;
    function idBlock(kind, n, label) {
      var w = n * colW, x0 = right - w;
      T(x0 + w / 2, idTop + 2.6, label, 2.8, { anchor: 'middle', bold: true });
      L.rects.push({ x: x0 - 1, y: idTop - 0.5, w: w + 2, h: rowY0 + 9 * rowStep + 3 - idTop + 0.5, sw: 0.25 });
      for (var c = 0; c < n; c++) {
        var cx = x0 + colW * c + colW / 2;
        L.rects.push({ x: cx - 2.1, y: boxY, w: 4.2, h: 5, sw: 0.25 });
        for (var d = 0; d <= 9; d++) {
          B({ t: kind, col: c, v: String(d), x: cx, y: rowY0 + d * rowStep, r: idR, label: String(d) });
        }
      }
      leftLimit = x0 - 1;
      right = x0 - 6;
    }
    if (madeN > 0) idBlock('made', madeN, 'Mã đề');
    if (sbdN > 0) idBlock('sbd', sbdN, 'Số báo danh');

    // Thông tin thí sinh bên trái
    var fx = X0, fw = Math.max(60, leftLimit - 6 - X0);
    var fields = [['Họ và tên:', ''], ['Lớp:', ''], ['Bài:', opts.examName || ''], ['Ngày:', '']];
    fields.forEach(function (f, i) {
      var y = 32 + i * 7.5;
      T(fx, y, f[0], 3.2, { bold: true });
      var lx = fx + (i === 0 ? 19 : 12);
      if (f[1]) T(lx + 1, y - 0.3, f[1], 3.2);
      else L.lines.push({ x1: lx, y1: y + 0.6, x2: fx + fw, y2: y + 0.6, dash: true });
    });
    var iy = 32 + 4 * 7.5 + 2;
    T(fx, iy, 'Hướng dẫn: tô kín ô tròn bằng bút chì đậm hoặc bút mực.', 2.6, { italic: true });
    T(fx, iy + 4, 'Tô đúng:', 2.6, { italic: true });
    L.circlesFilled.push({ x: fx + 13, y: iy + 3.1, r: 1.8 });
    if (sbdN > 0) T(fx, iy + 8, 'Ghi và tô Số báo danh (số thứ tự) từ trái sang phải.', 2.6, { italic: true });
    if (madeN > 0) T(fx, iy + (sbdN > 0 ? 12 : 8), 'Ghi và tô Mã đề ở ô bên phải.', 2.6, { italic: true });

    var y = (sbdN > 0 || madeN > 0) ? rowY0 + 9 * rowStep + 6 : iy + 12;

    // Các phần
    tpl.sections.forEach(function (sec, si) {
      var titleH = 7;
      var head = 'PHẦN ' + ROMAN[si] + '. ';
      T(X0, y + 4.5, head + (sec.title || ''), 3.4, { bold: true });
      y += titleH;
      if (sec.type === 'mcq') y = layMcq(L, sec, si, y);
      else if (sec.type === 'tf') y = layTf(L, sec, si, y);
      else if (sec.type === 'short') y = layShort(L, sec, si, y);
      y += 2;
    });
    L.bottom = y;
    if (y > YMAX) L.overflow = true;

    T(105, 293.5, 'Mẫu: ' + tpl.name, 2.4, { anchor: 'middle', color: '#555' });
    return L;
  }

  function layMcq(L, sec, si, y) {
    var k = Math.max(2, Math.min(8, +sec.k || 4)), n = +sec.n || 0;
    var sx = 5.8, rowH = 5.6, labelW = 8, r = 2.1;
    var itemW = labelW + k * sx, gap = 5;
    var cols = Math.max(1, Math.floor((X1 - X0 + gap) / (itemW + gap)));
    var rows = Math.ceil(n / cols);
    cols = Math.ceil(n / rows);
    var step = cols > 1 ? Math.min((X1 - X0 - itemW) / (cols - 1), itemW + 14) : 0;
    var extra = function (row) { return Math.floor(row / 5) * 1.8; };
    var blockH = 4.5 + rows * rowH + extra(rows - 1) + 1;
    for (var c = 0; c < cols; c++) {
      var x = X0 + c * step;
      L.rects.push({ x: x - 0.5, y: y - 0.5, w: itemW + 1.5, h: blockH, sw: 0.2, rx: 1 });
      for (var j = 0; j < k; j++) {
        L.texts.push({ x: x + labelW + sx / 2 + j * sx, y: y + 3, s: LETTERS[j], size: 2.8, anchor: 'middle', bold: true, color: '#000' });
      }
      for (var rI = 0; rI < rows; rI++) {
        var q = c * rows + rI;
        if (q >= n) break;
        var cy = y + 4.5 + rowH / 2 + rI * rowH + extra(rI);
        L.texts.push({ x: x + labelW - 1.6, y: cy + 1.05, s: String(q + 1), size: 3, anchor: 'end', bold: true, color: '#000' });
        for (j = 0; j < k; j++) {
          L.bubbles.push({ t: 'mcq', s: si, q: q, o: LETTERS[j], x: x + labelW + sx / 2 + j * sx, y: cy, r: r, label: LETTERS[j] });
        }
      }
    }
    return y + blockH + 1;
  }

  function layTf(L, sec, si, y) {
    var n = +sec.n || 0, bw = 21, gap = 4.5, r = 2.1;
    var cols = Math.max(1, Math.floor((X1 - X0 + gap) / (bw + gap)));
    var rowsB = Math.ceil(n / cols);
    var perRow = Math.ceil(n / rowsB);
    var step = perRow > 1 ? Math.min((X1 - X0 - bw) / (perRow - 1), bw + 18) : 0;
    var bh = 31;
    for (var q = 0; q < n; q++) {
      var br = Math.floor(q / perRow), bc = q % perRow;
      var x = X0 + bc * step, by = y + br * (bh + 3);
      L.rects.push({ x: x, y: by, w: bw, h: bh, sw: 0.2, rx: 1 });
      L.texts.push({ x: x + bw / 2, y: by + 3.6, s: 'Câu ' + (q + 1), size: 3, anchor: 'middle', bold: true, color: '#000' });
      L.texts.push({ x: x + 10.5, y: by + 7.3, s: 'Đúng', size: 2.4, anchor: 'middle', bold: true, color: '#000' });
      L.texts.push({ x: x + 17, y: by + 7.3, s: 'Sai', size: 2.4, anchor: 'middle', bold: true, color: '#000' });
      for (var s = 0; s < 4; s++) {
        var cy = by + 10.8 + s * 5.6;
        L.texts.push({ x: x + 2.2, y: cy + 1, s: 'abcd'[s] + ')', size: 2.9, anchor: 'start', bold: true, color: '#000' });
        L.bubbles.push({ t: 'tf', s: si, q: q, sub: s, v: 'D', x: x + 10.5, y: cy, r: r, label: 'Đ' });
        L.bubbles.push({ t: 'tf', s: si, q: q, sub: s, v: 'S', x: x + 17, y: cy, r: r, label: 'S' });
      }
    }
    return y + rowsB * (bh + 3) - 2;
  }

  function layShort(L, sec, si, y) {
    var n = +sec.n || 0, cw = 5.2, bw = 4 * cw + 3, gap = 4.5, r = 1.85, rs = 4.6;
    var cols = Math.max(1, Math.floor((X1 - X0 + gap) / (bw + gap)));
    var rowsB = Math.ceil(n / cols);
    var perRow = Math.ceil(n / rowsB);
    var step = perRow > 1 ? Math.min((X1 - X0 - bw) / (perRow - 1), bw + 12) : 0;
    var bh = 13 + 12 * rs;
    for (var q = 0; q < n; q++) {
      var br = Math.floor(q / perRow), bc = q % perRow;
      var x = X0 + bc * step, by = y + br * (bh + 3);
      L.rects.push({ x: x, y: by, w: bw, h: bh, sw: 0.2, rx: 1 });
      L.texts.push({ x: x + bw / 2, y: by + 3.6, s: 'Câu ' + (q + 1), size: 3, anchor: 'middle', bold: true, color: '#000' });
      for (var c = 0; c < 4; c++) {
        var cx = x + 1.5 + cw / 2 + c * cw;
        L.rects.push({ x: cx - 2.2, y: by + 5, w: 4.4, h: 4.8, sw: 0.25 });
        var syms = shortSymbols(c);
        for (var rI = 0; rI < SHORT_ROWS.length; rI++) {
          var sym = SHORT_ROWS[rI];
          if (syms.indexOf(sym) < 0) continue;
          B2(L, { t: 'short', s: si, q: q, col: c, v: sym, x: cx, y: by + 13 + rI * rs, r: r, label: sym });
        }
      }
    }
    return y + rowsB * (bh + 3) - 2;
  }
  function B2(L, b) { L.bubbles.push(b); }

  // ---------- Vẽ SVG ----------
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function renderSVG(L, o) {
    o = o || {};
    var out = [];
    out.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297" width="' + (o.width || '210mm') + '" height="' + (o.height || '297mm') + '" font-family="Arial, Helvetica, sans-serif">');
    out.push('<rect x="0" y="0" width="210" height="297" fill="#fff"/>');
    var ms = MARK.size;
    Object.keys(MARK.pts).forEach(function (k) {
      var p = MARK.pts[k];
      out.push('<rect x="' + (p[0] - ms / 2) + '" y="' + (p[1] - ms / 2) + '" width="' + ms + '" height="' + ms + '" fill="#000"/>');
    });
    var os = MARK.orientSize;
    out.push('<rect x="' + (MARK.orient[0] - os / 2) + '" y="' + (MARK.orient[1] - os / 2) + '" width="' + os + '" height="' + os + '" fill="#000"/>');
    L.rects.forEach(function (r) {
      out.push('<rect x="' + r.x.toFixed(2) + '" y="' + r.y.toFixed(2) + '" width="' + r.w.toFixed(2) + '" height="' + r.h.toFixed(2) + '"' + (r.rx ? ' rx="' + r.rx + '"' : '') + ' fill="none" stroke="#333" stroke-width="' + (r.sw || 0.25) + '"/>');
    });
    L.lines.forEach(function (l) {
      out.push('<line x1="' + l.x1 + '" y1="' + l.y1 + '" x2="' + l.x2 + '" y2="' + l.y2 + '" stroke="#555" stroke-width="0.2"' + (l.dash ? ' stroke-dasharray="0.6 0.8"' : '') + '/>');
    });
    L.circlesFilled.forEach(function (c) {
      out.push('<circle cx="' + c.x + '" cy="' + c.y + '" r="' + c.r + '" fill="#000"/>');
    });
    L.bubbles.forEach(function (b) {
      out.push('<circle cx="' + b.x.toFixed(2) + '" cy="' + b.y.toFixed(2) + '" r="' + b.r + '" fill="none" stroke="#222" stroke-width="0.22"/>');
      if (b.label) out.push('<text x="' + b.x.toFixed(2) + '" y="' + (b.y + b.r * 0.42).toFixed(2) + '" font-size="' + (b.r * 1.15).toFixed(2) + '" text-anchor="middle" fill="#9a9a9a">' + esc(b.label) + '</text>');
    });
    L.texts.forEach(function (t) {
      out.push('<text x="' + t.x.toFixed(2) + '" y="' + t.y.toFixed(2) + '" font-size="' + t.size + '" text-anchor="' + t.anchor + '"' + (t.bold ? ' font-weight="bold"' : '') + (t.italic ? ' font-style="italic"' : '') + ' fill="' + t.color + '">' + esc(t.s) + '</text>');
    });
    out.push('</svg>');
    return out.join('');
  }

  // Khung rỗng cho đáp án / bài làm theo mẫu
  function emptyAnswers(tpl) {
    return tpl.sections.map(function (sec) {
      var a = [];
      for (var i = 0; i < sec.n; i++) a.push(sec.type === 'tf' ? [null, null, null, null] : null);
      return a;
    });
  }

  var api = {
    PAGE: PAGE, MARK: MARK, BUILTIN: BUILTIN, LETTERS: LETTERS, ROMAN: ROMAN, SHORT_ROWS: SHORT_ROWS,
    buildLayout: buildLayout, renderSVG: renderSVG, maxScore: maxScore, shortSymbols: shortSymbols, emptyAnswers: emptyAnswers
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SheetLayout = api;
})(this);
