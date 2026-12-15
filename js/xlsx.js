/* Ghi / đọc file Excel (.xlsx) tối giản, không cần thư viện ngoài. */
(function (root) {
  'use strict';

  // ---------- CRC32 + ZIP (lưu không nén) ----------
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function utf8(s) { return new TextEncoder().encode(s); }
  function zip(files) { // files: [{name, data(Uint8Array)}]
    var parts = [], central = [], off = 0;
    files.forEach(function (f) {
      var name = utf8(f.name), d = f.data, crc = crc32(d);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true);
      h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), name, d);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true);
      c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), name);
      off += 30 + name.length + d.length;
    });
    var csize = central.reduce(function (s, a) { return s + a.length; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [new Uint8Array(e.buffer)]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }

  // ---------- Kiểu ô ----------
  // Mỗi kiểu: b đậm, i nghiêng, sz cỡ chữ, fc màu chữ, bg màu nền, t có khung mảnh, nf định dạng số (0 / 164 "0.00" / 165 "0%"), h căn lề, w xuống dòng
  // Dùng chung cho file Excel, bảng xem trong app và ảnh PNG / bản in (để ảnh giống hệt Excel)
  var NAVY = '1F4E79', WHITE = 'FFFFFF', YEL = 'FFFF00';
  var STYLES = {
    '': {},
    title: { b: 1, sz: 14, fc: NAVY, h: 'left' },
    titlec: { b: 1, sz: 14, fc: 'C00000', h: 'center' },
    bold: { b: 1, h: 'left' },
    boldc: { b: 1, h: 'center' },
    it: { i: 1, sz: 10, fc: '595959', h: 'left' },
    h: { b: 1, fc: WHITE, bg: NAVY, t: 1, h: 'center', w: 1 },
    hred: { b: 1, fc: WHITE, bg: 'C00000', t: 1, h: 'center', w: 1 },
    h10: { b: 1, sz: 10, fc: WHITE, bg: NAVY, t: 1, h: 'center', w: 1 },
    h9: { b: 1, sz: 9, fc: WHITE, bg: NAVY, t: 1, h: 'center', w: 1 },
    h2: { b: 1, fc: NAVY, bg: 'D6E4F0', t: 1, h: 'center', w: 1 },
    c: { t: 1, h: 'center' },
    cb: { b: 1, t: 1, h: 'center' },
    l: { t: 1, h: 'left' },
    n2: { t: 1, nf: 164, h: 'center' },
    n2b: { b: 1, bg: 'DDEBF7', t: 1, nf: 164, h: 'center' },
    n2bad: { b: 1, fc: '9C0006', bg: 'FFC7CE', t: 1, nf: 164, h: 'center' },
    n2good: { b: 1, fc: '006100', bg: 'C6EFCE', t: 1, nf: 164, h: 'center' },
    bad: { b: 1, fc: '9C0006', bg: 'FFC7CE', t: 1, h: 'center' },
    warn: { fc: '9C5700', bg: 'FFEB9C', t: 1, h: 'center' },
    blank: { fc: '9C5700', bg: 'FFF2CC', t: 1, h: 'center' },
    sum: { b: 1, bg: 'DDEBF7', t: 1, h: 'center' },
    suml: { b: 1, bg: 'DDEBF7', t: 1, h: 'left' },
    pct: { bg: 'DDEBF7', t: 1, nf: 165, h: 'center' },
    pctw: { t: 1, nf: 165, h: 'center' },
    good: { b: 1, fc: '006100', bg: 'C6EFCE', t: 1, h: 'center' },
    // dòng “% sai” (chữ nghiêng nhỏ)
    pi: { i: 1, sz: 10, t: 1, h: 'center' },
    pbad: { b: 1, i: 1, sz: 10, fc: '9C0006', bg: 'FFC7CE', t: 1, h: 'center' },
    pwarn: { i: 1, sz: 10, fc: '9C5700', bg: 'FFEB9C', t: 1, h: 'center' },
    // cột điểm câu Đúng/Sai và cột ngăn phần (nền vàng)
    y: { bg: YEL, t: 1, h: 'center' },
    yb: { b: 1, bg: YEL, t: 1, nf: 164, h: 'center' },
    yh: { b: 1, bg: YEL, t: 1, h: 'center', w: 1 },
    max: { b: 1, bg: YEL, t: 1, h: 'center' },
    min: { b: 1, bg: 'FFF2CC', t: 1, h: 'center' },
    bandh: { b: 1, bg: YEL, t: 1, h: 'center', w: 1 }
  };
  // Định dạng có điều kiện (đổi theo DATA): tên → [đậm, nghiêng, màu chữ, màu nền]
  var DXF = { hred: [1, 0, 'FFFFFF', 'C00000'], bad: [1, 0, '9C0006', 'FFC7CE'], good: [1, 0, '006100', 'C6EFCE'], warn: [0, 0, '9C5700', 'FFEB9C'], pbad: [1, 1, '9C0006', 'FFC7CE'], pwarn: [0, 1, '9C5700', 'FFEB9C'] };
  var ZEBRA = { c: 1, l: 1, n2: 1, cb: 1 }, ZEBRA_BG = 'F2F6FA';
  function spec(st) { return STYLES[st] || STYLES['']; }
  // Khung đậm: sh.boxes = [[r0, c0, r1, c1], ...] (chỉ số từ 0, gồm cả 2 đầu) → mỗi ô nhận mặt nạ cạnh đậm: 1 trái, 2 phải, 4 trên, 8 dưới
  function edges(sh) {
    var m = {};
    (sh.boxes || []).forEach(function (b) {
      var r0 = b[0], c0 = b[1], r1 = b[2], c1 = b[3], r, c;
      var add = function (r, c, bit) { var k = r + ',' + c; m[k] = (m[k] || 0) | bit; };
      for (r = r0; r <= r1; r++) { add(r, c0, 1); add(r, c1, 2); }
      for (c = c0; c <= c1; c++) { add(r0, c, 4); add(r1, c, 8); }
    });
    return m;
  }
  function zebraOn(sh, r) { var z = sh.zebra; return !!(z && r >= z[0] && r <= z[1] && (r - z[0]) % 2 === 1); }
  var XF, XFL, FONTS, FILLS;
  function listIdx(map, list, key) { if (map[key] == null) { map[key] = list.length; list.push(key); } return map[key]; }
  function xfIndex(st, mask, zebra) {
    var s = spec(st);
    var bg = zebra && ZEBRA[st] ? ZEBRA_BG : (s.bg || '');
    var fo = listIdx(FONTS.m, FONTS.l, [s.b ? 1 : 0, s.i ? 1 : 0, s.sz || 11, s.fc || ''].join(','));
    var fi = bg ? listIdx(FILLS.m, FILLS.l, bg) + 2 : 0;
    var border = mask ? (s.t ? 1 : 17) + mask : (s.t ? 1 : 0);
    var key = [fo, fi, border, s.nf || 0, s.h || 'general', s.w ? 1 : 0].join('|');
    return listIdx(XF, XFL, key);
  }
  function stylesXml(dxfNames) {
    var xfs = XFL.map(function (key) {
      var s = key.split('|');
      var al = s[4] === 'general' ? '' : '<alignment horizontal="' + s[4] + '" vertical="center"' + (s[5] === '1' ? ' wrapText="1"' : '') + '/>';
      return '<xf numFmtId="' + s[3] + '" fontId="' + s[0] + '" fillId="' + s[1] + '" borderId="' + s[2] + '" xfId="0"' +
        (s[3] !== '0' ? ' applyNumberFormat="1"' : '') + ' applyFont="1" applyFill="1" applyBorder="1"' + (al ? ' applyAlignment="1">' + al + '</xf>' : '/>');
    }).join('');
    var fill = function (rgb) { return '<fill><patternFill patternType="solid"><fgColor rgb="FF' + rgb + '"/><bgColor indexed="64"/></patternFill></fill>'; };
    var font = function (k) { var p = k.split(','); return '<font>' + (p[0] === '1' ? '<b/>' : '') + (p[1] === '1' ? '<i/>' : '') + '<sz val="' + p[2] + '"/>' + (p[3] ? '<color rgb="FF' + p[3] + '"/>' : '') + '<name val="Times New Roman"/><family val="1"/></font>'; };
    var side = function (tag, thick, thin) { return thick ? '<' + tag + ' style="medium"><color rgb="FF1F2937"/></' + tag + '>' : thin ? '<' + tag + ' style="thin"><color rgb="FF000000"/></' + tag + '>' : '<' + tag + '/>'; };
    var borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
    [1, 0].forEach(function (thin) {
      for (var m = 0; m < 16; m++) borders.push('<border>' + side('left', m & 1, thin) + side('right', m & 2, thin) + side('top', m & 4, thin) + side('bottom', m & 8, thin) + '<diagonal/></border>');
    });
    var dxfs = dxfNames.map(function (n) {
      var d = DXF[n];
      return '<dxf><font>' + (d[0] ? '<b/>' : '') + (d[1] ? '<i/>' : '') + '<color rgb="FF' + d[2] + '"/></font><fill><patternFill patternType="solid"><bgColor rgb="FF' + d[3] + '"/></patternFill></fill></dxf>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<numFmts count="2"><numFmt numFmtId="164" formatCode="0.00"/><numFmt numFmtId="165" formatCode="0%"/></numFmts>' +
      '<fonts count="' + FONTS.l.length + '">' + FONTS.l.map(font).join('') + '</fonts>' +
      '<fills count="' + (FILLS.l.length + 2) + '"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' + FILLS.l.map(fill).join('') + '</fills>' +
      '<borders count="' + borders.length + '">' + borders.join('') + '</borders>' +
      '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
      '<cellXfs count="' + XFL.length + '">' + xfs + '</cellXfs>' +
      '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '<dxfs count="' + dxfNames.length + '">' + dxfs + '</dxfs></styleSheet>';
  }

  function colName(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ''); }

  // Tên sheet hợp lệ (giống khi ghi file) + cách viết trong công thức
  function cleanName(n) { return String(n || 'Sheet').replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31) || 'Sheet'; }
  function ref(n) { return "'" + cleanName(n).replace(/'/g, "''") + "'!"; }
  // Ô: số / chữ / { v: giá trị, s: kiểu khi xem trong app, x: kiểu trong Excel (nếu khác), f: công thức }
  function cellParts(cell) {
    if (cell && typeof cell === 'object' && !(cell instanceof Date)) return { v: cell.v, s: cell.x != null ? cell.x : (cell.s || ''), f: cell.f };
    return { v: cell, s: '' };
  }
  function sheetXml(sh, dxfIdx) {
    var o = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'];
    o.push('<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>');
    if (sh.freeze) {
      var fr = sh.freeze;
      o.push('<sheetViews><sheetView workbookViewId="0"><pane' + (fr.c ? ' xSplit="' + fr.c + '"' : '') + (fr.r ? ' ySplit="' + fr.r + '"' : '') + ' topLeftCell="' + colName(fr.c || 0) + ((fr.r || 0) + 1) + '" activePane="' + (fr.c && fr.r ? 'bottomRight' : fr.r ? 'bottomLeft' : 'topRight') + '" state="frozen"/></sheetView></sheetViews>');
    }
    var hid = {}; (sh.hidden || []).forEach(function (c) { hid[c] = 1; });
    var nCol = Math.max((sh.cols || []).length, (sh.hidden || []).reduce(function (a, c) { return Math.max(a, c + 1); }, 0));
    if (nCol) {
      var cs = [];
      for (var i = 0; i < nCol; i++) cs.push('<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + ((sh.cols && sh.cols[i]) || 8.43) + '" customWidth="1"' + (hid[i] ? ' hidden="1"' : '') + '/>');
      o.push('<cols>' + cs.join('') + '</cols>');
    }
    o.push('<sheetData>');
    var E = edges(sh), maxR = sh.rows.length, maxC = {};
    Object.keys(E).forEach(function (k) { var p = k.split(','), r = +p[0], c = +p[1]; maxR = Math.max(maxR, r + 1); maxC[r] = Math.max(maxC[r] || 0, c + 1); });
    for (var ri = 0; ri < maxR; ri++) {
      var row = sh.rows[ri] || [], nC = Math.max(row.length, maxC[ri] || 0);
      var ht = sh.heights && sh.heights[ri], zb = zebraOn(sh, ri);
      if (!nC && !ht) continue;
      o.push('<row r="' + (ri + 1) + '"' + (ht ? ' ht="' + ht + '" customHeight="1"' : '') + '>');
      for (var ci = 0; ci < nC; ci++) {
        var cell = row[ci], mask = E[ri + ',' + ci] || 0;
        if (cell == null && !mask) continue;
        var P = cellParts(cell), v = P.v;
        var sIdx = xfIndex(P.s, mask, zb), rf = colName(ci) + (ri + 1);
        if (P.f) {
          var isNum = typeof v === 'number' && isFinite(v);
          o.push('<c r="' + rf + '" s="' + sIdx + '"' + (isNum ? '' : ' t="str"') + '><f>' + esc(P.f) + '</f><v>' + (isNum ? v : esc(v == null ? '' : v)) + '</v></c>');
          continue;
        }
        if (v == null || v === '') { if (sIdx) o.push('<c r="' + rf + '" s="' + sIdx + '"/>'); continue; }
        if (typeof v === 'number' && isFinite(v)) o.push('<c r="' + rf + '" s="' + sIdx + '"><v>' + v + '</v></c>');
        else o.push('<c r="' + rf + '" s="' + sIdx + '" t="inlineStr"><is><t xml:space="preserve">' + esc(v) + '</t></is></c>');
      }
      o.push('</row>');
    }
    o.push('</sheetData>');
    if (sh.merges && sh.merges.length) o.push('<mergeCells count="' + sh.merges.length + '">' + sh.merges.map(function (m) { return '<mergeCell ref="' + m + '"/>'; }).join('') + '</mergeCells>');
    var pr = 1;
    (sh.cf || []).forEach(function (c) {
      o.push('<conditionalFormatting sqref="' + c.ref + '"><cfRule type="expression" dxfId="' + dxfIdx(c.d) + '" priority="' + (pr++) + '"' + (c.stop ? ' stopIfTrue="1"' : '') + '><formula>' + esc(c.f) + '</formula></cfRule></conditionalFormatting>');
    });
    if (sh.center) o.push('<printOptions horizontalCentered="1"/>');
    o.push('<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/>');
    o.push('<pageSetup paperSize="9" orientation="' + (sh.landscape ? 'landscape' : 'portrait') + '" fitToWidth="1" fitToHeight="' + (sh.fitH || 0) + '"/>');
    o.push('</worksheet>');
    return o.join('');
  }

  function write(sheets) {
    var files = [];
    var ct = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
      sheets.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>';
    files.push({ name: '[Content_Types].xml', data: utf8(ct) });
    files.push({ name: '_rels/.rels', data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>') });
    var used = {};
    var names = sheets.map(function (s) {
      var n = cleanName(s.name), k = n, i = 2;
      while (used[k.toLowerCase()]) k = n.slice(0, 28) + ' ' + (i++);
      used[k.toLowerCase()] = 1; return k;
    });
    // Dòng tiêu đề lặp lại khi in nhiều trang
    var dn = [];
    sheets.forEach(function (s, i) { if (s.printRows) dn.push('<definedName name="_xlnm.Print_Titles" localSheetId="' + i + '">' + esc(ref(names[i]) + '$' + (s.printRows[0] + 1) + ':$' + (s.printRows[1] + 1)) + '</definedName>'); });
    files.push({ name: 'xl/workbook.xml', data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' +
      names.map(function (n, i) { return '<sheet name="' + esc(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets>' +
      (dn.length ? '<definedNames>' + dn.join('') + '</definedNames>' : '') + '<calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>') });
    files.push({ name: 'xl/_rels/workbook.xml.rels', data: utf8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      sheets.map(function (s, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
      '<Relationship Id="rId' + (sheets.length + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>') });
    XF = {}; XFL = []; FONTS = { m: {}, l: [] }; FILLS = { m: {}, l: [] };
    xfIndex('', 0, false); // kiểu 0 = mặc định
    var dxfNames = [], dxfMap = {};
    var dxfIdx = function (n) { return listIdx(dxfMap, dxfNames, n); };
    var sx = sheets.map(function (s) { return utf8(sheetXml(s, dxfIdx)); });
    files.push({ name: 'xl/styles.xml', data: utf8(stylesXml(dxfNames)) });
    sx.forEach(function (d, i) { files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: d }); });
    return zip(files);
  }

  // ---------- Đọc xlsx (để nhập danh sách lớp) ----------
  function inflateRaw(u8) {
    if (typeof DecompressionStream === 'undefined') return Promise.reject(new Error('Trình duyệt không hỗ trợ giải nén.'));
    var ds = new DecompressionStream('deflate-raw');
    var stream = new Blob([u8]).stream().pipeThrough(ds);
    return new Response(stream).arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }
  function unzip(buf) {
    var u8 = new Uint8Array(buf), dv = new DataView(buf), eocd = -1;
    for (var i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) return Promise.reject(new Error('Không phải file .xlsx'));
    var n = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true), out = {}, jobs = [];
    for (var k = 0; k < n; k++) {
      var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), loff = dv.getUint32(p + 42, true);
      var name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
      var lnl = dv.getUint16(loff + 26, true), lel = dv.getUint16(loff + 28, true), start = loff + 30 + lnl + lel;
      var data = u8.subarray(start, start + csize);
      (function (name, method, data) {
        jobs.push((method === 0 ? Promise.resolve(data) : inflateRaw(data)).then(function (d) { out[name] = new TextDecoder().decode(d); }));
      })(name, method, data);
      p += 46 + nlen + elen + clen;
    }
    return Promise.all(jobs).then(function () { return out; });
  }
  function read(buf) {
    return unzip(buf).then(function (files) {
      var parser = new DOMParser();
      var ss = [];
      if (files['xl/sharedStrings.xml']) {
        var sd = parser.parseFromString(files['xl/sharedStrings.xml'], 'application/xml');
        Array.prototype.forEach.call(sd.getElementsByTagName('si'), function (si) {
          ss.push(Array.prototype.map.call(si.getElementsByTagName('t'), function (t) { return t.textContent; }).join(''));
        });
      }
      var wb = parser.parseFromString(files['xl/workbook.xml'], 'application/xml');
      var rels = parser.parseFromString(files['xl/_rels/workbook.xml.rels'], 'application/xml');
      var relMap = {};
      Array.prototype.forEach.call(rels.getElementsByTagName('Relationship'), function (r) { relMap[r.getAttribute('Id')] = r.getAttribute('Target'); });
      var sheets = Array.prototype.map.call(wb.getElementsByTagName('sheet'), function (s) {
        var rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
        var t = (relMap[rid] || '').replace(/^\/?xl\//, '').replace(/^\//, '');
        return { name: s.getAttribute('name'), path: 'xl/' + t };
      });
      return sheets.map(function (s) {
        var x = files[s.path]; if (!x) return { name: s.name, rows: [] };
        var d = parser.parseFromString(x, 'application/xml'), rows = [];
        Array.prototype.forEach.call(d.getElementsByTagName('row'), function (r) {
          var ri = +r.getAttribute('r') - 1, row = [];
          Array.prototype.forEach.call(r.getElementsByTagName('c'), function (c) {
            var ref = c.getAttribute('r'), col = 0, m = /^([A-Z]+)/.exec(ref);
            for (var i = 0; i < m[1].length; i++) col = col * 26 + (m[1].charCodeAt(i) - 64);
            col--;
            var t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], val = v ? v.textContent : '';
            if (t === 's') val = ss[+val];
            else if (t === 'inlineStr') val = Array.prototype.map.call(c.getElementsByTagName('t'), function (e) { return e.textContent; }).join('');
            else if (val !== '' && !isNaN(+val)) val = +val;
            row[col] = val;
          });
          rows[ri] = row;
        });
        return { name: s.name, rows: rows };
      });
    });
  }

  var api = { zip: zip, write: write, read: read, colName: colName, edges: edges, zebraOn: zebraOn, spec: spec, STYLES: STYLES, ZEBRA: ZEBRA, ZEBRA_BG: ZEBRA_BG, DXF: DXF, ref: ref, cleanName: cleanName };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.XLSX = api;
})(this);
