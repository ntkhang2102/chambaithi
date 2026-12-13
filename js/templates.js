/* Định nghĩa các mẫu phiếu. Mỗi mẫu dùng hệ toạ độ riêng (đơn vị tuỳ ý),
   chỉ cần 4 ô vuông góc + các ô vuông phụ + vị trí từng ô tô. */
(function (root) {
  'use strict';
  var SL = root.SheetLayout || (typeof require !== 'undefined' ? require('./layout.js') : null);
  var LET = 'ABCDEFGH';
  var DIG = '0123456789'.split('');

  // ---------- Phiếu BGD (THPT 2025: 40 – 8 – 6) — đơn vị: px của ảnh mẫu 800x1130 ----------
  function makeBGD() {
    var b = [], r = 6.6;
    var sbdX = [585.5, 600.75, 616, 631.25, 646.5, 661.5];
    var idY = [125, 147, 169, 191, 213, 234.75, 256.5, 278.5, 300.5, 322.5];
    sbdX.forEach(function (x, c) { idY.forEach(function (y, d) { b.push({ t: 'sbd', col: c, v: DIG[d], x: x, y: y, r: r }); }); });
    [699.5, 714.75, 729.75].forEach(function (x, c) { idY.forEach(function (y, d) { b.push({ t: 'made', col: c, v: DIG[d], x: x, y: y, r: r }); }); });
    var p1X = [[112.5, 145, 178.5, 210.5], [276.5, 309.5, 342.5, 375], [440.5, 473.5, 506.5, 539], [605, 638.1, 671, 703.8]];
    var p1Y = [430.5, 446.9, 464, 481.6, 498.5, 516.5, 533.4, 550.5, 566.7, 584.5];
    p1X.forEach(function (xs, blk) {
      p1Y.forEach(function (y, row) {
        xs.forEach(function (x, o) { b.push({ t: 'mcq', s: 0, q: blk * 10 + row, o: LET[o], x: x, y: y, r: r }); });
      });
    });
    var p2X = [[111, 144.5], [177.8, 210], [276.5, 309.4], [342.2, 374.8], [440.5, 473], [507, 540], [605.5, 638.5], [671.5, 704.5]];
    var p2Y = [676.5, 693.5, 710.5, 727.5];
    p2X.forEach(function (xs, q) {
      p2Y.forEach(function (y, sub) {
        b.push({ t: 'tf', s: 1, q: q, sub: sub, v: 'D', x: xs[0], y: y, r: r });
        b.push({ t: 'tf', s: 1, q: q, sub: sub, v: 'S', x: xs[1], y: y, r: r });
      });
    });
    var p3X = [[104.9, 127.5, 150.5, 173], [211, 233.5, 256.5, 279.1], [316.5, 338.5, 361.5, 384.5],
      [421.1, 444.5, 467.5, 490.5], [527.1, 549.7, 572.5, 595.2], [632.5, 654.5, 677.5, 700.5]];
    var p3D = [863.5, 880.5, 898.5, 916, 932.5, 949.7, 967.5, 984.5, 1002.5, 1020.1];
    p3X.forEach(function (xs, q) {
      b.push({ t: 'short', s: 2, q: q, col: 0, v: '-', x: xs[0], y: 827.8, r: r });
      b.push({ t: 'short', s: 2, q: q, col: 1, v: ',', x: xs[1], y: 844.5, r: r });
      b.push({ t: 'short', s: 2, q: q, col: 2, v: ',', x: xs[2], y: 844.5, r: r });
      xs.forEach(function (x, c) { p3D.forEach(function (y, d) { b.push({ t: 'short', s: 2, q: q, col: c, v: DIG[d], x: x, y: y, r: r }); }); });
    });
    var small = [[680.5, 223.5], [680.6, 333.5], [234.5, 403.5], [399.5, 404], [564, 404], [234.5, 600], [399.5, 600], [564, 600],
      [234.5, 628.5], [399.4, 628.3], [563.9, 628.4], [234.5, 743.5], [399.5, 743.5], [564, 743.5],
      [188.5, 757.5], [293.5, 757.5], [504.5, 757.5], [609.5, 757.5],
      [188.5, 1054.5], [293.5, 1054.5], [398.5, 1054.5], [504.5, 1054.5], [609.5, 1054.5]];
    return {
      id: 'bgd', name: 'Phiếu BGD – THPT 2025 (40 – 8 – 6)', family: 'bgd', builtin: true,
      page: { w: 800, h: 1130 }, ink: '#d6336c', channel: 'red',
      corners: [[49.5, 48], [749.4, 48], [749.5, 1081.5], [49.5, 1081.5]], cornerSize: 20,
      extras: [[566.5, 48, 20], [567.5, 354.5, 20], [749.5, 354.5, 20], [49.5, 366.5, 20]].concat(small.map(function (p) { return [p[0], p[1], 10]; })),
      sbd: { cols: 6 }, made: { cols: 3, values: DIG },
      sections: [
        { type: 'mcq', n: 40, k: 4, title: 'PHẦN I', points: 0.25 },
        { type: 'tf', n: 8, title: 'PHẦN II', scale: [0.1, 0.25, 0.5, 1] },
        { type: 'short', n: 6, title: 'PHẦN III', points: 0.25 }
      ],
      bubbles: b,
      deco: {
        title: [305, 66, 'PHIẾU TRẢ LỜI TRẮC NGHIỆM', 22], // lệch trái: tránh ô định vị ở (566.5, 48)
        texts: [[612, 80, '7. Số báo danh', 12], [714, 80, '8. Mã đề thi', 12], [60, 112, 'Họ và tên: ................................................................', 14],
          [60, 140, 'Lớp: ...................    Bài thi: ..............................................', 14], [60, 168, 'Ngày thi: ......../......../20......', 14],
          [85, 394, 'PHẦN I', 13, 1], [85, 620, 'PHẦN II', 13, 1], [85, 768, 'PHẦN III', 13, 1]],
        rects: [[578, 92, 91, 22], [692, 92, 45, 22], [578, 114, 91, 220], [692, 114, 45, 220],
          [83, 405, 140, 196], [248, 405, 140, 196], [413, 405, 140, 196], [578, 405, 140, 196],
          [83, 630, 140, 115], [248, 630, 140, 115], [413, 630, 140, 115], [578, 630, 140, 115],
          [83, 775, 105, 262], [188, 775, 105, 262], [293, 775, 105, 262], [398, 775, 105, 262], [503, 775, 105, 262], [608, 775, 112, 262]]
      }
    };
  }


  // ---------- Phiếu chuẩn Bộ GD (bản in đen: SBD 8 số, mã đề 4 số) — v1.17 ----------
  // Toạ độ đo trực tiếp từ file phieu/phieu-chuan-bo-gd.pdf (A4), quy về đơn vị 800x1130 như phiếu BGD.
  function makeBGDChuan() {
    var b = [], r = 6.72;
    var idY = [124.9, 146.8, 168.7, 190.59, 212.49, 234.39, 256.29, 278.18, 300.08, 321.98];
    [539.22, 554.64, 570.07, 585.49, 600.92, 616.34, 631.77, 647.19].forEach(function (x, c) { idY.forEach(function (y, d) { b.push({ t: 'sbd', col: c, v: DIG[d], x: x, y: y, r: r }); }); });
    [684.52, 699.94, 715.37, 730.79].forEach(function (x, c) { idY.forEach(function (y, d) { b.push({ t: 'made', col: c, v: DIG[d], x: x, y: y, r: r }); }); });
    var p1X = [[111.7, 144.65, 177.59, 210.54], [276.04, 308.99, 341.93, 374.88], [440.38, 473.33, 506.27, 539.22], [604.73, 637.67, 670.61, 703.56]];
    var p1Y = [431.46, 448.41, 465.36, 482.3, 499.25, 516.2, 533.14, 550.09, 567.04, 583.98];
    p1X.forEach(function (xs, blk) { p1Y.forEach(function (y, row) { xs.forEach(function (x, o) { b.push({ t: 'mcq', s: 0, q: blk * 10 + row, o: LET[o], x: x, y: y, r: r }); }); }); });
    var p2X = [[111.7, 144.65], [177.59, 210.54], [276.23, 309.18], [342.12, 375.07], [440.77, 473.71], [506.65, 539.6], [605.3, 638.24], [671.19, 704.13]];
    var p2Y = [677.09, 694.04, 710.99, 727.93];
    p2X.forEach(function (xs, q) { p2Y.forEach(function (y, sub) {
      b.push({ t: 'tf', s: 1, q: q, sub: sub, v: 'D', x: xs[0], y: y, r: r });
      b.push({ t: 'tf', s: 1, q: q, sub: sub, v: 'S', x: xs[1], y: y, r: r });
    }); });
    var p3X0 = [106.18, 211.68, 317.18, 422.68, 528.17, 633.67], dx = 22.47;
    var p3D = [863.31, 880.83, 898.35, 915.87, 933.38, 950.9, 968.42, 985.94, 1003.46, 1020.97];
    p3X0.forEach(function (x0, q) {
      var xs = [x0, x0 + dx, x0 + 2 * dx, x0 + 3 * dx];
      b.push({ t: 'short', s: 2, q: q, col: 0, v: '-', x: xs[0], y: 828.28, r: r });
      b.push({ t: 'short', s: 2, q: q, col: 1, v: ',', x: xs[1], y: 845.79, r: r });
      b.push({ t: 'short', s: 2, q: q, col: 2, v: ',', x: xs[2], y: 845.79, r: r });
      xs.forEach(function (x, c) { p3D.forEach(function (y, d) { b.push({ t: 'short', s: 2, q: q, col: c, v: DIG[d], x: x, y: y, r: r }); }); });
    });
    var small = [[665.3, 223.9], [665.3, 334.0], [234.9, 404.4], [399.4, 404.4], [564, 404.4], [234.9, 600.5], [399.4, 600.5], [564, 600.5],
      [234.9, 628.3], [399.4, 628.3], [564, 628.3], [234.9, 743.7], [399.4, 743.7], [564, 743.7],
      [188.1, 758.6], [293.6, 758.6], [504.6, 758.6], [610.1, 758.6],
      [188.1, 1055.2], [293.6, 1055.2], [399.1, 1055.2], [504.6, 1055.2], [610.1, 1055.2]];
    return {
      id: 'bgdchuan', name: 'Phiếu chuẩn Bộ GD – in đen (SBD 8 số, mã đề 4 số)', family: 'bgd', builtin: true,
      pdf: 'phieu/phieu-chuan-bo-gd.pdf',
      page: { w: 800, h: 1130 }, ink: '#222', channel: 'gray',
      corners: [[49.4, 48], [749.5, 48], [749.5, 1081.5], [49.4, 1081.5]], cornerSize: 20.6,
      extras: [[523.2, 48, 20.6], [519.8, 354.2, 20.6], [749.5, 354.2, 20.6], [49.4, 354.2, 20.6]].concat(small.map(function (p) { return [p[0], p[1], 10.3]; })),
      sbd: { cols: 8 }, made: { cols: 4, values: DIG },
      sections: [
        { type: 'mcq', n: 40, k: 4, title: 'PHẦN I', points: 0.25 },
        { type: 'tf', n: 8, title: 'PHẦN II', scale: [0.1, 0.25, 0.5, 1] },
        { type: 'short', n: 6, title: 'PHẦN III', points: 0.25 }
      ],
      bubbles: b,
      deco: {
        title: [290, 70, 'PHIẾU TRẢ LỜI TRẮC NGHIỆM', 20],
        texts: [[593, 84, '7. Số báo danh', 13], [708, 84, '8. Mã đề thi', 13], [89, 402, 'PHẦN I', 13, 1], [89, 628, 'PHẦN II', 13, 1], [89, 771, 'PHẦN III', 13, 1]],
        rects: [[64.7, 126.8, 152.3, 207.6], [226.5, 126.8, 274.3, 207.6], [530.8, 113.5, 125.3, 220.9], [675.9, 113.5, 64.0, 220.9],
          [82.8, 402.9, 139.9, 198.0], [247.1, 402.9, 140.0, 198.0], [411.4, 402.9, 140.0, 198.0], [575.8, 402.9, 139.9, 198.0],
          [82.8, 627.6, 78.3, 116.1], [161.1, 627.6, 61.6, 116.1], [247.3, 627.6, 78.4, 116.1], [325.7, 627.6, 61.6, 116.1],
          [411.8, 627.6, 78.4, 116.1], [490.2, 627.6, 61.6, 116.1], [576.4, 627.6, 78.3, 116.1], [654.7, 627.6, 61.6, 116.1],
          [82.9, 774.4, 105.5, 264.5], [188.4, 774.4, 105.5, 264.5], [293.9, 774.4, 105.5, 264.5], [399.4, 774.4, 105.5, 264.5], [504.9, 774.4, 105.5, 264.5], [610.4, 774.4, 105.5, 264.5]]
      }
    };
  }

  // ---------- ZipGrade 50 câu ABCD (Mã đề A–E, SBD 4 số) — đơn vị: px ảnh 547x798 ----------
  function makeZG50() {
    var b = [], r = 6;
    var XL = [134.2, 150.4, 166.3, 182.3], XM = [235.95, 251.8, 268.05, 284.05], XR = [337.55, 353.7, 369.55, 385.7];
    var YT = [258, 278.5, 299.07, 319.47, 340.2, 360.8, 381.2, 401.93, 422.57, 443.17];
    var YB = [484.13, 504.43, 525.27, 545.87, 566.37, 586.9, 607.63, 628.17, 648.6, 669.33];
    var sbdVals = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
    XL.forEach(function (x, c) { YT.forEach(function (y, i) { b.push({ t: 'sbd', col: c, v: sbdVals[i], x: x, y: y, r: r }); }); });
    [256.1, 281.9, 307.9, 333.4, 359.1].forEach(function (y, i) { b.push({ t: 'made', col: 0, v: LET[i], x: 88.3, y: y, r: r }); });
    var blocks = [[XL, YB], [XM, YT], [XM, YB], [XR, YT], [XR, YB]];
    blocks.forEach(function (bk, bi) {
      bk[1].forEach(function (y, row) { bk[0].forEach(function (x, o) { b.push({ t: 'mcq', s: 0, q: bi * 10 + row, o: LET[o], x: x, y: y, r: r }); }); });
    });
    return {
      id: 'zg50', name: 'ZipGrade – 50 câu ABCD', family: 'zipgrade', builtin: true,
      page: { w: 547, h: 798 }, ink: '#222', channel: 'gray',
      corners: [[77.5, 164.5], [437.5, 164.5], [437.5, 709.5], [77.5, 709.5]], cornerSize: 12,
      extras: [[77.5, 437.5, 12], [437.5, 437.5, 12], [219.5, 239, 10], [319.5, 239, 10], [219.5, 464.5, 10], [319.5, 464.5, 10], [219.5, 687.5, 10], [319.5, 687.5, 10]],
      sbd: { cols: 4 }, made: { cols: 1, values: ['A', 'B', 'C', 'D', 'E'] },
      sections: [{ type: 'mcq', n: 50, k: 4, title: 'Trắc nghiệm', points: 0.2 }],
      bubbles: b,
      deco: {
        title: [273, 55, 'PHIẾU TRẢ LỜI TRẮC NGHIỆM', 17],
        texts: [[122, 186, 'HỌ VÀ TÊN:', 8, 0, 'start'], [330, 186, 'LỚP:', 8], [122, 207, 'NGÀY THI:', 8, 0, 'start'], [235, 207, 'MÔN THI:', 8], [325, 207, 'MÃ ĐỀ:', 8], [158, 222, 'Số Báo Danh', 8], [88, 236, 'Mã Đề', 7]],
        rects: [[116, 172, 294, 40], [74, 228, 28, 144], [124, 224, 68, 230]]
      }
    };
  }

  // ---------- ZipGrade THPT (18 – 4 – 6, Mã đề A–D, SBD 4 số) — đơn vị: px ảnh 467x720 ----------
  function makeZGTHPT() {
    var b = [], r = 5.9;
    var X = [78.4, 92.3, 106.2, 120.0];
    var Y = [123.5, 142.1, 160.7, 178.6, 197.2, 216.0, 234.1, 252.4, 271.0, 289.9, 308.1, 326.4, 345.1, 389.2, 407.8, 426.1, 444.6, 463.4];
    Y.forEach(function (y, q) { X.forEach(function (x, o) { b.push({ t: 'mcq', s: 0, q: q, o: LET[o], x: x, y: y, r: r }); }); });
    var tfY = [481.6, 500.1, 518.5, 536.9, 555.1, 573.9, 591.8, 611.0, 629.2];
    var left = [[0, 0], [0, 1], [0, 2], [0, 3], [1, 0], [1, 1], [1, 2], [1, 3], [2, 0]];
    var right = [[2, 1], [2, 2], [2, 3], [3, 0], [3, 1], [3, 2], [3, 3]];
    left.forEach(function (qs, i) {
      b.push({ t: 'tf', s: 1, q: qs[0], sub: qs[1], v: 'D', x: 78.5, y: tfY[i], r: r });
      b.push({ t: 'tf', s: 1, q: qs[0], sub: qs[1], v: 'S', x: 92.1, y: tfY[i], r: r });
    });
    right.forEach(function (qs, i) {
      b.push({ t: 'tf', s: 1, q: qs[0], sub: qs[1], v: 'D', x: 122.9, y: tfY[i], r: r });
      b.push({ t: 'tf', s: 1, q: qs[0], sub: qs[1], v: 'S', x: 136.4, y: tfY[i], r: r });
    });
    var YT = [144.1, 160.5, 177, 193.6, 210.2, 226.9, 243.8, 260.1, 276.5, 293.1, 309.9, 326.6];
    var YB = [409.4, 426.2, 442.7, 459.3, 475.8, 492.6, 509.4, 525.9, 542.2, 559.0, 575.7, 592.5];
    var syms = ['-', ','].concat(DIG);
    var sb = [[0, [166.8, 181, 194.8, 208.5], YT], [2, [239, 252.9, 266.6, 280.6], YT], [4, [310.9, 324.8, 338.6, 352.6], YT],
      [1, [167.3, 180.7, 194.7, 208.6], YB], [3, [239.2, 252.8, 266.8, 280.5], YB], [5, [310.8, 324.8, 338.7, 352.3], YB]];
    sb.forEach(function (blk) {
      blk[1].forEach(function (x, c) { blk[2].forEach(function (y, i) { b.push({ t: 'short', s: 2, q: blk[0], col: c, v: syms[i], x: x, y: y, r: r }); }); });
    });
    [376.2, 390, 403.9, 417.7].forEach(function (x, c) {
      [488.1, 504.8, 521.2, 537.8, 554.6, 571.1, 587.8, 604.2, 621.0, 637.5].forEach(function (y, d) { b.push({ t: 'sbd', col: c, v: DIG[d], x: x, y: y, r: r }); });
    });
    [310.4, 323.9, 337.9, 351.9].forEach(function (x, i) { b.push({ t: 'made', col: 0, v: LET[i], x: x, y: 637, r: r }); });
    return {
      id: 'zgthpt', name: 'ZipGrade – THPT (18 – 4 – 6)', family: 'zipgrade', builtin: true,
      page: { w: 467, h: 720 }, ink: '#222', channel: 'gray',
      corners: [[34.5, 81], [447.5, 81], [447.5, 651.5], [34.5, 651.5]], cornerSize: 14,
      extras: [[34.5, 366.5, 14], [447.5, 366.5, 14], [178.9, 105, 10], [303.5, 105, 10], [178.5, 370.5, 10], [303.5, 370.5, 10], [178.5, 654.5, 10], [303.5, 654.5, 10]],
      sbd: { cols: 4 }, made: { cols: 1, values: ['A', 'B', 'C', 'D'] },
      sections: [
        { type: 'mcq', n: 18, k: 4, title: 'PHẦN I', points: 0.25 },
        { type: 'tf', n: 4, title: 'PHẦN II', scale: [0.1, 0.25, 0.5, 1] },
        { type: 'short', n: 6, title: 'PHẦN III', points: 0.25 }
      ],
      bubbles: b,
      deco: {
        title: [233, 40, 'PHIẾU TRẢ LỜI TRẮC NGHIỆM', 15],
        texts: [[56, 90, 'HỌ VÀ TÊN', 7, 0, 'start'], [258, 90, 'LỚP:', 7], [330, 90, 'MÔN THI:', 7], [397, 461, 'SỐ BÁO DANH', 7], [252, 637, 'MÃ ĐỀ', 7]],
        rects: [[52, 78, 380, 20], [52, 470, 100, 175], [367, 465, 60, 182], [302, 627, 58, 20]]
      }
    };
  }

  // ---------- Phiếu tự thiết kế (dựng bằng layout.js, đơn vị mm) ----------
  function fromLayout(def, opts) {
    var L = SL.buildLayout(def, opts);
    var M = SL.MARK.pts;
    var bubbles = L.bubbles.map(function (b) {
      var o = { t: b.t, x: b.x, y: b.y, r: b.r };
      if (b.t === 'sbd' || b.t === 'made') { o.col = b.col; o.v = b.v; }
      else if (b.t === 'mcq') { o.s = b.s; o.q = b.q; o.o = b.o; }
      else if (b.t === 'tf') { o.s = b.s; o.q = b.q; o.sub = b.sub; o.v = b.v; }
      else if (b.t === 'short') { o.s = b.s; o.q = b.q; o.col = b.col; o.v = b.v; }
      return o;
    });
    return {
      id: def.id, name: def.name, family: 'custom', builtin: !!def.builtin, def: def,
      page: { w: 210, h: 297 }, ink: '#222', channel: 'gray',
      corners: [M.TL, M.TR, M.BR, M.BL], cornerSize: SL.MARK.size,
      extras: [[M.ML[0], M.ML[1], SL.MARK.size], [M.MR[0], M.MR[1], SL.MARK.size], [SL.MARK.orient[0], SL.MARK.orient[1], SL.MARK.orientSize]],
      sbd: { cols: +def.sbdDigits || 0 }, made: { cols: +def.madeDigits || 0, values: DIG },
      sections: def.sections.map(function (s, i) {
        var o = { type: s.type, n: s.n, title: 'PHẦN ' + SL.ROMAN[i] };
        if (s.type === 'mcq') { o.k = s.k; o.points = s.points; }
        if (s.type === 'short') o.points = s.points;
        if (s.type === 'tf') o.scale = s.scale;
        return o;
      }),
      bubbles: bubbles, layout: L, overflow: L.overflow
    };
  }

  // ---------- Vẽ phiếu để in (SVG) ----------
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function renderSVG(T, opts) {
    opts = opts || {};
    if (T.family === 'custom') return SL.renderSVG(SL.buildLayout(T.def, opts));
    var W = T.page.w, H = T.page.h, ink = T.ink || '#222';
    // khổ A4: căn giữa nội dung theo chiều ngang
    var a4h = W * 297 / 210, vbH = Math.max(H, a4h), oy = (vbH - H) / 2;
    var o = [];
    o.push('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ' + (-oy) + ' ' + W + ' ' + vbH + '" width="210mm" height="297mm" font-family="Times New Roman, serif">');
    o.push('<rect x="0" y="' + (-oy) + '" width="' + W + '" height="' + vbH + '" fill="#fff"/>');
    var cs = T.cornerSize;
    T.corners.forEach(function (p) { o.push('<rect x="' + (p[0] - cs / 2) + '" y="' + (p[1] - cs / 2) + '" width="' + cs + '" height="' + cs + '"/>'); });
    T.extras.forEach(function (p) { o.push('<rect x="' + (p[0] - p[2] / 2) + '" y="' + (p[1] - p[2] / 2) + '" width="' + p[2] + '" height="' + p[2] + '"/>'); });
    var d = T.deco || {};
    if (d.title) o.push('<text x="' + d.title[0] + '" y="' + d.title[1] + '" font-size="' + d.title[3] + '" font-weight="bold" text-anchor="middle">' + esc(d.title[2]) + '</text>');
    (d.rects || []).forEach(function (r) { o.push('<rect x="' + r[0] + '" y="' + r[1] + '" width="' + r[2] + '" height="' + r[3] + '" fill="none" stroke="' + ink + '" stroke-width="0.8"/>'); });
    (d.texts || []).forEach(function (t) {
      var anc = t[5] || (t[2].length < 16 && !t[4] ? 'middle' : 'start');
      o.push('<text x="' + t[0] + '" y="' + t[1] + '" font-size="' + t[3] + '"' + (t[4] ? ' font-weight="bold"' : '') + ' text-anchor="' + anc + '">' + esc(t[2]) + '</text>');
    });
    if (opts.examName) o.push('<text x="' + d.title[0] + '" y="' + (d.title[1] + d.title[3] * 0.9) + '" font-size="' + (d.title[3] * 0.55) + '" text-anchor="middle">' + esc(opts.examName) + '</text>');
    // nhãn câu hỏi
    var labels = {};
    T.bubbles.forEach(function (b) {
      var fs = b.r * 1.15;
      o.push('<circle cx="' + b.x + '" cy="' + b.y + '" r="' + b.r + '" fill="none" stroke="' + ink + '" stroke-width="' + (b.r * 0.13).toFixed(2) + '"/>');
      var lab = b.t === 'tf' ? '' : (b.t === 'mcq' ? b.o : b.v);
      if (lab) o.push('<text x="' + b.x + '" y="' + (b.y + fs * 0.36).toFixed(1) + '" font-size="' + fs.toFixed(1) + '" text-anchor="middle" fill="#999" font-family="Arial">' + esc(lab) + '</text>');
      var key = b.t + '|' + b.s + '|' + b.q + '|' + (b.sub == null ? '' : b.sub);
      if ((b.t === 'mcq' || b.t === 'tf') && (!labels[key] || b.x < labels[key].x)) labels[key] = b;
      if (b.t === 'short') { var sk = 's|' + b.s + '|' + b.q; if (!labels[sk] || b.y < labels[sk].y - 0.1 || (Math.abs(b.y - labels[sk].y) < 0.1 && b.x < labels[sk].x)) labels[sk] = b; }
    });
    Object.keys(labels).forEach(function (k) {
      var b = labels[k], fs = b.r * 1.6;
      if (b.t === 'short') { o.push('<text x="' + (b.x - b.r) + '" y="' + (b.y - b.r * 2.6).toFixed(1) + '" font-size="' + fs.toFixed(1) + '" font-weight="bold">Câu ' + (b.q + 1) + '</text>'); return; }
      var s = b.t === 'mcq' ? String(b.q + 1) : (b.q + 1) + 'abcd'[b.sub];
      o.push('<text x="' + (b.x - b.r - 2) + '" y="' + (b.y + fs * 0.35).toFixed(1) + '" font-size="' + fs.toFixed(1) + '" font-weight="bold" text-anchor="end">' + s + '</text>');
    });
    o.push('</svg>');
    return o.join('');
  }

  var BUILTIN = [makeBGDChuan(), makeBGD(), makeZG50(), makeZGTHPT()];
  SL.BUILTIN.forEach(function (d) { BUILTIN.push(fromLayout(d)); });

  function maxScore(T, cfg) {
    var s = 0;
    T.sections.forEach(function (sec, i) {
      var c = (cfg && cfg[i]) || sec;
      var n = c.n != null ? c.n : sec.n;
      if (sec.type === 'tf') s += n * (+((c.scale || sec.scale)[3]) || 0);
      else s += n * (+(c.points != null ? c.points : sec.points) || 0);
    });
    return Math.round(s * 1000) / 1000;
  }

  var api = { BUILTIN: BUILTIN, fromLayout: fromLayout, renderSVG: renderSVG, maxScore: maxScore };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Templates = api;
})(this);
