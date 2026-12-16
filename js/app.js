/* Chấm Bài Thi — giao diện ứng dụng */
(function () {
  'use strict';
  var STORE = 'chambaithi.v1';
  var VERSION = '1.20.0';
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function fmt(x) { return x == null || x === '' ? '' : String(Math.round(x * 100) / 100).replace('.', ','); }

  // ---------- Dữ liệu ----------
  function normalize(d) {
    d = d || {};
    d.settings = Object.assign({ school: '', thr: 0.33, autoSave: true, sound: true, imgLevel: 40, syncImg: true }, d.settings || {});
    if (!d.settings.mig130) { d.settings.autoSave = true; d.settings.mig130 = true; } // từ v1.3: mặc định tự lưu
    d.classes = d.classes || []; d.exams = d.exams || []; d.templates = d.templates || [];
    d.exams.forEach(function (e) { if (!e.classIds) e.classIds = e.classId ? [e.classId] : []; delete e.classId; e.maps = e.maps || {}; e.keys = e.keys || {}; e.results = e.results || []; });
    return d;
  }
  var D;
  try { D = normalize(JSON.parse(localStorage.getItem(STORE) || 'null')); } catch (e) { D = normalize(null); }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(D)); }
    catch (e) { toast('Không lưu được: bộ nhớ trình duyệt đầy. Hãy sao lưu và xoá bớt bài cũ.'); }
    if (window.CloudSync) CloudSync.changed();
  }

  // ---------- Mẫu phiếu ----------
  var tplCache = {};
  function allTemplates() {
    var list = Templates.BUILTIN.slice();
    D.templates.forEach(function (def) {
      if (!tplCache[def.id] || tplCache[def.id]._v !== JSON.stringify(def)) {
        var t = Templates.fromLayout(def, { school: D.settings.school });
        t._v = JSON.stringify(def); t.user = true;
        tplCache[def.id] = t;
      }
      list.push(tplCache[def.id]);
    });
    return list;
  }
  function tplById(id) { return allTemplates().filter(function (t) { return t.id === id; })[0]; }
  function lean(T) { return { id: T.id, corners: T.corners, cornerSize: T.cornerSize, extras: T.extras, bubbles: T.bubbles, sections: T.sections, sbd: T.sbd, made: T.made, channel: T.channel }; }
  function tplFamily(T) { return T.family === 'bgd' ? 'Phiếu BGD' : T.family === 'zipgrade' ? 'ZipGrade' : 'Phiếu riêng'; }

  function examById(id) { return D.exams.filter(function (e) { return e.id === id; })[0]; }
  function classById(id) { return D.classes.filter(function (c) { return c.id === id; })[0]; }
  function classesOf(exam) {
    if (!exam) return [];
    var cs = (exam.classIds || []).map(classById).filter(Boolean);
    // v1.9: bài tạo khi chưa gắn lớp (hoặc gắn nhầm lớp không có SBD nào khớp) → tự tìm lớp theo SBD đã quét và gắn luôn
    var rs = exam.results || [];
    if (rs.length && D.classes.length) {
      var hit = function (c) { return rs.some(function (r) { return Report.findStudent(c.students, r.sbd); }); };
      if (!cs.some(hit)) {
        var found = D.classes.filter(function (c) {
          var n = rs.filter(function (r) { return Report.findStudent(c.students, r.sbd); }).length;
          return n >= Math.max(1, Math.min(3, Math.ceil(rs.length * 0.2)));
        });
        if (found.length) {
          exam.classIds = found.map(function (c) { return c.id; }); cs = found;
          clearTimeout(classesOf.t); classesOf.t = setTimeout(function () { save(); }, 0);
        }
      }
    }
    return cs;
  }
  function classLabel(exam) { return classesOf(exam).map(function (c) { return c.name; }).join(', '); }
  function studentsOf(exam) {
    var out = [];
    classesOf(exam).forEach(function (c) { c.students.forEach(function (s) { out.push(Object.assign({}, s, { lop: c.name })); }); });
    return out;
  }
  function examForReport(exam) { return Object.assign({}, exam, { className: classesOf(exam).length === 1 ? classLabel(exam) : '' }); }

  // ---------- Tiện ích giao diện ----------
  var toastT;
  function toast(msg, ms) {
    var t = $('#toast'); t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, ms || 2600);
  }
  function modal(html, onMount) {
    var m = $('#modal'), box = $('#modalBox');
    box.innerHTML = html; m.hidden = false;
    var close = function () { m.hidden = true; box.innerHTML = ''; };
    m.onclick = function (e) { if (e.target === m) close(); };
    $$('[data-close]', box).forEach(function (b) { b.onclick = close; });
    if (onMount) onMount(box, close);
    return close;
  }
  function confirmBox(msg, okText, danger) {
    return new Promise(function (res) {
      modal('<p style="margin-top:0">' + msg + '</p><div class="row" style="justify-content:flex-end"><button class="btn" data-close>Huỷ</button><button class="btn ' + (danger ? 'danger' : 'pri') + '" id="cfOk">' + (okText || 'Đồng ý') + '</button></div>',
        function (box, close) {
          $('[data-close]', box).onclick = function () { close(); res(false); };
          $('#cfOk', box).onclick = function () { close(); res(true); };
        });
    });
  }
  function promptBox(label, val) {
    return new Promise(function (res) {
      modal('<label class="f">' + label + '</label><input class="in" id="pbIn" value="' + esc(val || '') + '"><div class="row" style="justify-content:flex-end;margin-top:12px"><button class="btn" data-close>Huỷ</button><button class="btn pri" id="pbOk">OK</button></div>',
        function (box, close) {
          var inp = $('#pbIn', box); setTimeout(function () { inp.focus(); inp.select(); }, 50);
          $('[data-close]', box).onclick = function () { close(); res(null); };
          var ok = function () { close(); res(inp.value.trim()); };
          $('#pbOk', box).onclick = ok;
          inp.onkeydown = function (e) { if (e.key === 'Enter') ok(); };
        });
    });
  }
  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }
  function safeName(s) { return String(s || 'bai-thi').replace(/[\\\/:*?"<>|]+/g, '').replace(/\s+/g, '_').slice(0, 60); }
  function beep() {
    if (!D.settings.sound) return;
    try {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return;
      beep.ctx = beep.ctx || new A();
      var o = beep.ctx.createOscillator(), g = beep.ctx.createGain();
      o.frequency.value = 1050; g.gain.value = 0.15; o.connect(g); g.connect(beep.ctx.destination);
      o.start(); o.stop(beep.ctx.currentTime + 0.09);
    } catch (e) { }
    if (navigator.vibrate) navigator.vibrate(60);
  }
  function setTop(title, back, actions) {
    $('#title').textContent = title;
    $('#btnBack').hidden = !back; if ($('#topLogo')) $('#topLogo').hidden = !!back;
    $('#btnBack').onclick = function () { location.hash = back; };
    $('#topActions').innerHTML = actions || '';
  }

  // ---------- Lưu ảnh phiếu đã chấm (IndexedDB) ----------
  var IDB = (function () {
    var dbp;
    function db() {
      if (!window.indexedDB) return Promise.reject(new Error('no idb'));
      return dbp || (dbp = new Promise(function (res, rej) {
        var r = indexedDB.open('chambaithi-img', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('img'); };
        r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
      }));
    }
    function tx(mode, fn) {
      return db().then(function (d) {
        return new Promise(function (res, rej) {
          var t = d.transaction('img', mode), q = fn(t.objectStore('img'));
          t.oncomplete = function () { res(q && q.result); }; t.onerror = function () { rej(t.error); };
        });
      });
    }
    return {
      put: function (k, v) { return tx('readwrite', function (st) { return st.put(v, k); }).catch(function () { }); },
      get: function (k) { return tx('readonly', function (st) { return st.get(k); }).catch(function () { return null; }); },
      del: function (k) { return tx('readwrite', function (st) { return st.delete(k); }).catch(function () { }); },
      clear: function () { return tx('readwrite', function (st) { return st.clear(); }).catch(function () { }); },
      // mã các ảnh trên máy chưa gửi lên tài khoản
      unsent: function () {
        return db().then(function (d) {
          return new Promise(function (res) {
            var out = [], t = d.transaction('img', 'readonly'), cur = t.objectStore('img').openCursor();
            cur.onsuccess = function () { var c = cur.result; if (!c) return; if (c.value && c.value.img && !c.value.up) out.push(c.key); c.continue(); };
            t.oncomplete = function () { res(out); }; t.onerror = function () { res(out); };
          });
        }).catch(function () { return []; });
      }
    };
  })();
  // Màu vòng đánh dấu 1 ô đã tô / ô đáp án. Phần III: cả câu đúng → xanh lá, sai → cam
  function markColor(b, on, key, res) {
    var kv = null, mine = b.t === 'mcq' ? b.o : b.v;
    if (key) { if (b.t === 'mcq') kv = (key[b.s] || [])[b.q]; else if (b.t === 'tf') kv = ((key[b.s] || [])[b.q] || [])[b.sub]; }
    if (on) {
      if (b.t === 'sbd' || b.t === 'made') return '#7c3aed';
      if (b.t === 'short') {
        var k3 = key && (key[b.s] || [])[b.q];
        if (!k3 || !res) return '#f59e0b';
        return Report.shortEq(((res.ans || [])[b.s] || [])[b.q] || '', k3) ? '#16a34a' : '#ea580c';
      }
      return kv ? (kv === mine ? '#16a34a' : '#dc2626') : '#f59e0b';
    }
    return kv && kv === mine ? '#2563eb' : null;
  }
  // Vẽ ảnh phiếu kèm vòng đánh dấu đúng/sai theo đáp án hiện tại
  function drawMarks(src, marks, key, res) {
    var out = document.createElement('canvas'), W = src.width, H = src.height, k = Math.min(1, 900 / Math.max(W, H));
    out.width = Math.round(W * k); out.height = Math.round(H * k);
    var c = out.getContext('2d'); c.drawImage(src, 0, 0, out.width, out.height);
    (marks || []).forEach(function (m) {
      var b = m.b, color = markColor(b, res ? resBubbleOn(res, b, m) : m.on, key, res);
      if (!color) return;
      c.lineWidth = m.on ? 3 : 2; c.strokeStyle = color;
      c.beginPath(); c.arc(m.x * k, m.y * k, Math.max(3, m.r * k * 1.15), 0, Math.PI * 2); c.stroke();
    });
    return out;
  }
  function saveScanImage(id, cv, marks) {
    var k = Math.min(1, 1100 / Math.max(cv.width, cv.height)), t = document.createElement('canvas');
    t.width = Math.round(cv.width * k); t.height = Math.round(cv.height * k);
    t.getContext('2d').drawImage(cv, 0, 0, t.width, t.height);
    var mk = (marks || []).map(function (m) { return { x: m.x * k, y: m.y * k, r: m.r * k, on: m.on, b: m.b }; });
    t.toBlob(function (blob) {
      if (blob) IDB.put(id, { img: blob, marks: mk }).then(function () { if (window.CloudSync) CloudSync.imgSaved(id); });
    }, 'image/jpeg', 0.75);
  }
  // Lấy ảnh phiếu: có trên máy thì dùng luôn, không có thì tải từ tài khoản (nếu đang đăng nhập)
  function getScanRec(id) {
    return IDB.get(id).then(function (rec) {
      if (rec && rec.img) return rec;
      if (window.CloudSync && CloudSync.user()) return CloudSync.fetchImg(id);
      return null;
    });
  }
  function loadScanImage(id, key, res) {
    return getScanRec(id).then(function (rec) {
      if (!rec || !rec.img) return null;
      return new Promise(function (res) {
        var im = new Image();
        im.onload = function () { var cv = drawMarks(im, rec.marks, key, res); URL.revokeObjectURL(im.src); res(cv); };
        im.onerror = function () { res(null); };
        im.src = URL.createObjectURL(rec.img);
      });
    });
  }

  // ---------- Hiển thị bảng thống kê trong app + ảnh PNG + bản in ----------
  // Cả ba cách đều vẽ từ cùng một mô tả sheet và cùng bảng kiểu ô với file Excel (XLSX.spec),
  // nên ảnh / bản in giống hệt file Excel: độ rộng cột, chiều cao dòng, cỡ chữ, màu, khung đậm, ô gộp.
  var XLINE = '#1f2937', XTHIN = '#000000';
  var PX_W = function (w) { return Math.round((w == null ? 8.43 : w) * 7 + 5); }; // độ rộng cột Excel → px
  var PX_H = function (h) { return Math.round((h == null ? 15 : h) * 4 / 3); };   // chiều cao dòng (pt) → px
  function refRC(ref) { var m = /^([A-Z]+)(\d+)$/.exec(ref), c = 0; for (var i = 0; i < m[1].length; i++) c = c * 26 + m[1].charCodeAt(i) - 64; return { r: +m[2] - 1, c: c - 1 }; }
  function cellOf(cell) { return cell && typeof cell === 'object' ? { v: cell.v, s: cell.s || '' } : { v: cell, s: '' }; }
  function cellText(v, st) {
    if (v == null || v === '') return '';
    var sp = XLSX.spec(st);
    if (typeof v === 'number') {
      if (sp.nf === 165) return Math.round(v * 100) + '%';
      if (sp.nf === 164) return v.toFixed(2);
      return String(Math.round(v * 1e6) / 1e6);
    }
    return String(v);
  }
  function sheetModel(sh) {
    var nc = 0;
    sh.rows.forEach(function (r) { if (r) nc = Math.max(nc, r.length); });
    if (sh.viewCols) nc = Math.min(nc, sh.viewCols);
    var widths = []; for (var i = 0; i < nc; i++) widths.push(PX_W(sh.cols && sh.cols[i]));
    var merges = (sh.merges || []).map(function (m) { var p = m.split(':'), a = refRC(p[0]), b = refRC(p[1]); return { r0: a.r, c0: a.c, r1: b.r, c1: Math.min(b.c, nc - 1) }; }).filter(function (m) { return m.c0 < nc; });
    var cover = {};
    merges.forEach(function (m) { for (var r = m.r0; r <= m.r1; r++) for (var c = m.c0; c <= m.c1; c++) cover[r + ',' + c] = m; });
    var E = XLSX.edges(sh), nr = sh.rows.length;
    Object.keys(E).forEach(function (k) { nr = Math.max(nr, +k.split(',')[0] + 1); });
    return { nc: nc, nr: nr, widths: widths, merges: merges, cover: cover, E: E, title: sh.rows[0] && sh.rows[0][0] ? sh.rows[0][0].v : sh.name };
  }
  function rowPx(sh, r) { return PX_H(sh.heights && sh.heights[r]); }
  function fontCss(sp) { return (sp.i ? 'italic ' : '') + (sp.b ? 'bold ' : '') + Math.round((sp.sz || 11) * 4 / 3 * 10) / 10 + "px 'Times New Roman', Times, serif"; }
  function fillOf(sh, r, st) { var sp = XLSX.spec(st); if (XLSX.ZEBRA[st] && XLSX.zebraOn(sh, r)) return '#' + XLSX.ZEBRA_BG; return sp.bg ? '#' + sp.bg : null; }
  // ngắt dòng chữ theo độ rộng ô (giống “Wrap text” của Excel)
  function wrapLines(ctx, text, maxW) {
    var out = [];
    String(text).split('\n').forEach(function (para) {
      var words = para.split(' '), line = '';
      words.forEach(function (w) {
        var t = line ? line + ' ' + w : w;
        if (line && ctx.measureText(t).width > maxW) { out.push(line); line = w; } else line = t;
      });
      out.push(line);
    });
    return out;
  }
  // Vẽ sheet lên canvas. rowsList: danh sách chỉ số dòng cần vẽ (mặc định: tất cả)
  function drawSheet(sh, rowsList, S) {
    var M = sheetModel(sh); S = S || 2;
    if (!rowsList) { rowsList = []; for (var r = 0; r < M.nr; r++) rowsList.push(r); }
    var pad = 12, xs = [pad]; M.widths.forEach(function (w, i) { xs.push(xs[i] + w); });
    var ys = {}, y = pad, pos = {};
    rowsList.forEach(function (r, i) { ys[r] = y; pos[r] = i; y += rowPx(sh, r); });
    var W = xs[M.nc] + pad, H = y + pad;
    var cv = document.createElement('canvas'); cv.width = Math.ceil(W * S); cv.height = Math.ceil(H * S);
    var c = cv.getContext('2d'); c.scale(S, S);
    c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.textBaseline = 'middle';
    var inList = {}; rowsList.forEach(function (r) { inList[r] = 1; });
    // vùng hiển thị của một ô (ô gộp: phần nằm trong các dòng được vẽ)
    function area(r, col) {
      var m = M.cover[r + ',' + col];
      if (!m) return { r: r, c: col, x: xs[col], y: ys[r], w: xs[col + 1] - xs[col], h: rowPx(sh, r), anchor: true, m: null };
      var vis = rowsList.filter(function (rr) { return rr >= m.r0 && rr <= m.r1; });
      var first = vis[0], lastR = vis[vis.length - 1];
      return { r: m.r0, c: m.c0, x: xs[m.c0], y: ys[first], w: xs[m.c1 + 1] - xs[m.c0], h: ys[lastR] + rowPx(sh, lastR) - ys[first], anchor: r === first && col === m.c0, m: m };
    }
    var texts = [];
    rowsList.forEach(function (r) {
      var row = sh.rows[r] || [];
      for (var col = 0; col < M.nc; col++) {
        var a = area(r, col); if (!a.anchor) continue;
        var cell = cellOf((sh.rows[a.r] || [])[a.c]), sp = XLSX.spec(cell.s);
        var fill = fillOf(sh, a.r, cell.s);
        if (fill) { c.fillStyle = fill; c.fillRect(a.x, a.y, a.w, a.h); }
        if (sp.t) { c.strokeStyle = XTHIN; c.lineWidth = 0.75; c.strokeRect(a.x + 0.375, a.y + 0.375, a.w - 0.75, a.h - 0.75); }
        var t = cellText(cell.v, cell.s);
        if (t !== '' && (!a.m || r === rowsList.filter(function (rr) { return rr >= a.m.r0 && rr <= a.m.r1; })[0])) texts.push({ a: a, t: t, sp: sp, bordered: !!sp.t || !!a.m });
      }
    });
    texts.forEach(function (o) {
      var a = o.a, sp = o.sp;
      c.font = fontCss(sp); c.fillStyle = sp.fc ? '#' + sp.fc : '#000';
      var lh = (sp.sz || 11) * 4 / 3 * 1.12;
      var lines = sp.w ? wrapLines(c, o.t, a.w - 4) : o.t.split('\n');
      var align = sp.h || (/^[\d.,%\s-]+$/.test(o.t) ? 'right' : 'left');
      c.save();
      if (o.bordered) { c.beginPath(); c.rect(a.x, a.y, a.w, a.h); c.clip(); }
      lines.forEach(function (ln, i) {
        var ty = a.y + a.h / 2 + (i - (lines.length - 1) / 2) * lh + 0.5;
        if (align === 'center') { c.textAlign = 'center'; c.fillText(ln, a.x + a.w / 2, ty); }
        else if (align === 'right') { c.textAlign = 'right'; c.fillText(ln, a.x + a.w - 3, ty); }
        else { c.textAlign = 'left'; c.fillText(ln, a.x + 3, ty); }
      });
      c.restore();
    });
    // khung đậm (vẽ sau cùng để không bị nền ô che)
    c.strokeStyle = XLINE; c.lineWidth = 1.6; c.lineCap = 'square'; c.beginPath();
    rowsList.forEach(function (r) {
      for (var col = 0; col < M.nc; col++) {
        var m = M.E[r + ',' + col]; if (!m) continue;
        var x0 = xs[col], x1 = xs[col + 1], y0 = ys[r], y1 = y0 + rowPx(sh, r);
        if (m & 1) { c.moveTo(x0, y0); c.lineTo(x0, y1); }
        if (m & 2) { c.moveTo(x1, y0); c.lineTo(x1, y1); }
        if (m & 4) { c.moveTo(x0, y0); c.lineTo(x1, y0); }
        if (m & 8) { c.moveTo(x0, y1); c.lineTo(x1, y1); }
      }
    });
    c.stroke();
    return cv;
  }
  function sheetPng(sh, cb) { drawSheet(sh, null, 2).toBlob(function (b) { cb(b); }, 'image/png'); }
  // In thẳng bảng (không cần tải file): khổ A4 theo hướng của sheet, chia trang theo dòng, lặp lại dòng tiêu đề
  function printSheetTable(sh) {
    var M = sheetModel(sh), land = !!sh.landscape;
    var pageW = land ? 281 : 194, pageH = land ? 194 : 281; // mm, lề 8 mm
    var tableW = M.widths.reduce(function (a, b) { return a + b; }, 0) + 24;
    var k = pageW / tableW; // mm trên mỗi px
    var all = []; for (var r = 0; r < M.nr; r++) all.push(r);
    var head = sh.printRows ? all.filter(function (r) { return r >= sh.printRows[0] && r <= sh.printRows[1]; }) : [];
    var hPx = function (list) { return list.reduce(function (a, r) { return a + rowPx(sh, r); }, 24); };
    var pages = [];
    if (sh.fitH === 1 || hPx(all) * k <= pageH) pages.push(all);
    else {
      var cur = [], firstBody = head.length ? head[head.length - 1] + 1 : 0;
      all.forEach(function (r) {
        var base = pages.length ? head : [];
        if (cur.length && hPx(base.concat(cur, [r])) * k > pageH) {
          // không tách giữa một ô gộp
          var m = M.merges.filter(function (mm) { return r > mm.r0 && r <= mm.r1 && mm.r1 - mm.r0 < 6; })[0];
          var cut = m ? cur.indexOf(m.r0) : -1;
          var keep = cut > 0 ? cur.splice(cut) : [];
          pages.push((pages.length ? head : []).concat(cur)); cur = keep;
        }
        if (!(pages.length && head.indexOf(r) >= 0 && r < firstBody)) cur.push(r);
      });
      if (cur.length) pages.push((pages.length ? head : []).concat(cur));
    }
    var pa = $('#printArea');
    pa.innerHTML = pages.map(function () { return '<div class="xpage' + (land ? ' land' : '') + '"><img alt=""></div>'; }).join('');
    var imgs = $$('img', pa), left = pages.length;
    pages.forEach(function (list, i) {
      var cv = drawSheet(sh, list, 3);
      var hmm = cv.height / 3 * k, img = imgs[i];
      img.style.width = (hmm > pageH ? pageW * pageH / hmm : pageW) + 'mm';
      img.onload = function () { if (--left === 0) doPrint(); };
      img.src = cv.toDataURL('image/png');
    });
    var st = document.getElementById('pgSize') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'pgSize' }));
    st.textContent = '@media print { @page { size: A4 ' + (land ? 'landscape' : 'portrait') + '; margin: 8mm; } }';
    function doPrint() {
      setTimeout(function () {
        var done = function () { window.removeEventListener('afterprint', done); st.textContent = ''; pa.innerHTML = ''; document.body.classList.remove('xprinting'); };
        window.addEventListener('afterprint', done);
        document.body.classList.add('xprinting');
        window.print();
      }, 50);
    }
  }
  // Bảng xem trong app (vuốt ngang, cột tên luôn hiện) – cùng màu, cỡ chữ, khung với file Excel
  function sheetHtml(sh) {
    var M = sheetModel(sh), start = sh.kind === 'class' ? 1 : 1;
    var tw = M.widths.reduce(function (a, b) { return a + b; }, 0);
    var h = ['<div class="xwrap"><table class="xt" style="width:' + tw + 'px"><colgroup>'];
    M.widths.forEach(function (w) { h.push('<col style="width:' + w + 'px">'); });
    h.push('</colgroup>');
    var stickyCol = sh.kind === 'class' ? 2 : (sh.kind === 'rank' || sh.kind === 'wrong' || sh.kind === 'grade' ? 1 : (sh.kind === 'map' ? 0 : -1));
    var headRow = sh.kind === 'wrong' ? 3 : 2;
    for (var r = start; r < M.nr; r++) {
      var row = sh.rows[r] || [];
      h.push('<tr' + (r === headRow ? ' class="xhead"' : '') + ' style="height:' + rowPx(sh, r) + 'px">');
      for (var c = 0; c < M.nc; c++) {
        var m = M.cover[r + ',' + c];
        if (m && (m.r0 !== r || m.c0 !== c)) continue;
        var cell = cellOf(row[c]), sp = XLSX.spec(cell.s), attrs = '';
        if (m) attrs = (m.r1 > m.r0 ? ' rowspan="' + (m.r1 - m.r0 + 1) + '"' : '') + (m.c1 > m.c0 ? ' colspan="' + (m.c1 - m.c0 + 1) + '"' : '');
        var css = ['font:' + fontCss(sp)], fill = fillOf(sh, r, cell.s);
        if (fill) css.push('background:' + fill);
        if (sp.fc) css.push('color:#' + sp.fc);
        css.push('text-align:' + (sp.h || 'left'));
        if (sp.w) css.push('white-space:normal');
        if (!sp.t) css.push('border-color:transparent');
        var k = [];
        if (c === stickyCol) k.push('xstick');
        var E = M.E, mask = 0, rs = m ? m.r1 - m.r0 + 1 : 1, cs = m ? m.c1 - m.c0 + 1 : 1, i;
        for (i = 0; i < rs; i++) { mask |= (E[(r + i) + ',' + c] || 0) & 1; mask |= (E[(r + i) + ',' + (c + cs - 1)] || 0) & 2; }
        for (i = 0; i < cs; i++) { mask |= (E[r + ',' + (c + i)] || 0) & 4; mask |= (E[(r + rs - 1) + ',' + (c + i)] || 0) & 8; }
        var sh2 = [];
        if (mask & 1) sh2.push('inset 2px 0 0 ' + XLINE); if (mask & 2) sh2.push('inset -2px 0 0 ' + XLINE);
        if (mask & 4) sh2.push('inset 0 2px 0 ' + XLINE); if (mask & 8) sh2.push('inset 0 -2px 0 ' + XLINE);
        if (c === stickyCol) sh2.push('2px 0 3px -1px rgba(0,0,0,.15)');
        if (sh2.length) css.push('box-shadow:' + sh2.join(','));
        if (!fill && c === stickyCol) css.push('background:#fff');
        h.push('<td' + (k.length ? ' class="' + k.join(' ') + '"' : '') + attrs + ' style="' + css.join(';') + '">' + esc(cellText(cell.v, cell.s)).replace(/\n/g, '<br>') + '</td>');
      }
      h.push('</tr>');
    }
    h.push('</table></div>');
    return h.join('');
  }
  function sheetTitle(sh) { return sheetModel(sh).title; }
  // Copy ảnh bảng vào bộ nhớ tạm để dán vào Zalo / Messenger / Word…
  function copySheetPng(sh, btn) {
    if (!(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem)) { toast('Trình duyệt này chưa cho copy ảnh – hãy dùng “Lưu ảnh”', 3500); return; }
    var old = btn && btn.innerHTML; if (btn) { btn.disabled = true; btn.textContent = 'Đang copy…'; }
    var p = new Promise(function (res) { setTimeout(function () { sheetPng(sh, res); }, 20); });
    var done = function (ok, err) { if (btn) { btn.disabled = false; btn.innerHTML = old; } toast(ok ? 'Đã copy ảnh – dán vào Zalo, Messenger, Word…' : 'Không copy được ảnh' + (err ? ': ' + err.message : '') + ' – hãy dùng “Lưu ảnh”', 3500); };
    try {
      navigator.clipboard.write([new ClipboardItem({ 'image/png': p })]).then(function () { done(true); }).catch(function () {
        p.then(function (blob) { return navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); }).then(function () { done(true); }).catch(function (e) { done(false, e); });
      });
    } catch (e) { done(false, e); }
  }
  function shareOrDownload(blob, name, title) {
    try {
      var f = new File([blob], name, { type: blob.type });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: title || name }).catch(function () { }); return; }
    } catch (e) { }
    download(blob, name);
  }

  // ---------- Đáp án: chuyển đổi chữ <-> mảng ----------
  function keyToText(T, si, arr) {
    var s = T.sections[si];
    arr = arr || [];
    if (s.type === 'mcq') return arr.map(function (x) { return x || '_'; }).join('').replace(/_+$/, '');
    if (s.type === 'tf') return arr.map(function (q) { return (q || []).map(function (v) { return v === 'D' ? 'Đ' : v === 'S' ? 'S' : '_'; }).join(''); }).join(' ').replace(/[_ ]+$/, '');
    return arr.map(function (x) { return x == null || x === '' ? '_' : x; }).join('  ').replace(/[_ ]+$/, '');
  }
  function textToKey(T, si, text, n) {
    var s = T.sections[si], out = [];
    text = String(text || '');
    if (s.type === 'mcq') {
      var ch = text.toUpperCase().replace(/[^A-H_]/g, '').split('');
      for (var i = 0; i < n; i++) out.push(ch[i] && ch[i] !== '_' ? ch[i] : null);
    } else if (s.type === 'tf') {
      var t = text.toUpperCase().split('').map(function (c) { return /[ĐDT]/.test(c) ? 'D' : /[SF]/.test(c) ? 'S' : c === '_' ? '_' : ''; }).filter(Boolean);
      for (var q = 0; q < n; q++) { var g = []; for (var k = 0; k < 4; k++) { var v = t[q * 4 + k]; g.push(v && v !== '_' ? v : null); } out.push(g); }
    } else {
      var tok = text.split(/[\s;]+/).filter(function (x) { return x !== ''; });
      for (var j = 0; j < n; j++) out.push(tok[j] && tok[j] !== '_' ? tok[j] : null);
    }
    return out;
  }
  function hasVal(v) { return Array.isArray(v) ? v.some(function (x) { return x != null && x !== ''; }) : v != null && v !== ''; }
  function showAns(type, v) {
    if (v == null || v === '') return '–';
    if (type === 'tf') return v === 'D' ? 'Đ' : v === 'S' ? 'S' : v.length > 1 ? '*' : v;
    return v;
  }

  // ---------- Bộ định tuyến ----------
  function render() {
    var h = location.hash || '#/', p = h.slice(2).split('/');
    var tab = p[0] === 'classes' || p[0] === 'class' ? 'classes' : p[0] === 'sheets' || p[0] === 'sheet' ? 'sheets' : p[0] === 'settings' ? 'settings' : 'exams';
    $$('#nav a').forEach(function (a) { a.classList.toggle('on', a.dataset.tab === tab); });
    window.scrollTo(0, 0);
    if (!p[0]) return viewExams();
    if (p[0] === 'exam') {
      if (p[1] === 'new') return viewExamForm(null);
      var ex = examById(p[1]); if (!ex) { location.hash = '#/'; return; }
      if (p[2] === 'edit') return viewExamForm(ex);
      return viewExam(ex, p[2] || 'scan');
    }
    if (p[0] === 'classes') return viewClasses();
    if (p[0] === 'class') { var c = classById(p[1]); if (!c) { location.hash = '#/classes'; return; } return viewClass(c); }
    if (p[0] === 'sheets') return viewSheets();
    if (p[0] === 'sheet') return viewSheetBuilder(p[1]);
    if (p[0] === 'settings') return viewSettings();
    viewExams();
  }
  window.addEventListener('hashchange', render);

  // ---------- Danh sách bài thi ----------
  function examSummary(ex) {
    var T = tplById(ex.tplId); if (!T) return { n: 0 };
    var sc = (ex.results || []).map(function (r) { return Report.grade(T, ex, r); }).filter(function (g) { return !g.noKey; }).map(function (g) { return g.score; });
    return { n: (ex.results || []).length, avg: sc.length ? sc.reduce(function (a, b) { return a + b; }, 0) / sc.length : null, max: T ? Report.maxScore(Report.cfgOf(T, ex)) : 10 };
  }
  // ---------- Môn học (phân loại danh sách bài) ----------
  var SUBJECTS = ['Toán', 'Vật lí', 'Hoá học', 'Sinh học', 'Tiếng Anh', 'Ngữ văn', 'Lịch sử', 'Địa lí', 'GD KT & PL', 'Tin học', 'Công nghệ', 'Khác'];
  function plain(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase(); }
  // Đoán môn từ tên bài (VD “Lý - Đề 12”, “Toán HK1”, “Anh văn 151”) cho các bài tạo trước khi có mục Môn
  function guessSubject(name) {
    var t = ' ' + plain(name).replace(/[^a-z0-9]+/g, ' ') + ' ';
    var R = [[/ toan /, 'Toán'], [/ (vat li|vat ly|ly|li) /, 'Vật lí'], [/ hoa /, 'Hoá học'], [/ sinh /, 'Sinh học'], [/ (anh|tieng anh|anh van|english|ta) /, 'Tiếng Anh'],
      [/ (van|ngu van) /, 'Ngữ văn'], [/ (su|lich su) /, 'Lịch sử'], [/ (dia|dia li|dia ly) /, 'Địa lí'], [/ (gdcd|gdkt|ktpl|gd kt|kinh te phap luat) /, 'GD KT & PL'], [/ tin /, 'Tin học'], [/ (cong nghe|cn) /, 'Công nghệ']];
    for (var i = 0; i < R.length; i++) if (R[i][0].test(t)) return R[i][1];
    return '';
  }
  function subjectOf(ex) { return ex.subject || guessSubject(ex.name) || 'Khác'; }
  function viewExams() {
    setTop('Chấm Bài Thi', null, '');
    var v = $('#view');
    var list = D.exams.slice().sort(function (a, b) { return (b.created || '').localeCompare(a.created || ''); });
    var bySub = {};
    list.forEach(function (ex) { var s = subjectOf(ex); (bySub[s] = bySub[s] || []).push(ex); });
    var subs = SUBJECTS.filter(function (s) { return bySub[s]; }).concat(Object.keys(bySub).filter(function (s) { return SUBJECTS.indexOf(s) < 0; }));
    var cur = viewExams.sub && bySub[viewExams.sub] ? viewExams.sub : '';
    var item = function (ex) {
      var T = tplById(ex.tplId), s = examSummary(ex), cl = classLabel(ex);
      return '<a class="list-item" href="#/exam/' + ex.id + '"><div class="grow"><div class="t">' + esc(ex.name) + '</div>' +
        '<div class="small mut">' + (cl ? 'Lớp ' + esc(cl) + ' · ' : '') + esc(T ? T.name : 'Mẫu đã xoá') + '</div></div>' +
        '<div class="right"><span class="badge">' + s.n + ' bài</span>' + (s.avg != null ? '<div class="small mut">TB ' + fmt(s.avg) + '</div>' : '') + '</div></a>';
    };
    var body = '';
    if (list.length) {
      if (subs.length > 1) body += '<div class="chips hscroll" style="margin-bottom:10px"><button class="chip' + (cur ? '' : ' on') + '" data-sub="">Tất cả <small>(' + list.length + ')</small></button>' +
        subs.map(function (s) { return '<button class="chip' + (s === cur ? ' on' : '') + '" data-sub="' + esc(s) + '">' + esc(s) + ' <small>(' + bySub[s].length + ')</small></button>'; }).join('') + '</div>';
      (cur ? [cur] : subs).forEach(function (s) {
        body += '<div class="subj-h"><span>' + esc(s) + '</span><small>' + bySub[s].length + ' bài</small></div>' + bySub[s].map(item).join('');
      });
    }
    v.innerHTML = '<a class="btn pri big block" href="#/exam/new" style="margin-bottom:12px">+ Tạo bài kiểm tra</a>' +
      (body || '<div class="empty">Chưa có bài kiểm tra nào.<br>Bấm “Tạo bài kiểm tra” để bắt đầu.</div>') +
      (D.classes.length ? '' : '<div class="card small mut">Mẹo: vào mục <b>Lớp</b> để nhập danh sách học sinh (SBD, họ, tên). App sẽ tự ghép tên theo số báo danh học sinh tô trên phiếu.</div>');
    $$('[data-sub]', v).forEach(function (b) { b.onclick = function () { viewExams.sub = b.dataset.sub; viewExams(); }; });
  }

  // ---------- Tạo / sửa bài thi ----------
  function presets(T) {
    var types = T.sections.map(function (s) { return s.type; }).join(',');
    var tf = [0.1, 0.25, 0.5, 1];
    var list = [];
    if (types === 'mcq,tf,short') {
      list.push({ id: 'ly', label: 'Lý / Hoá / Sinh / Sử / Địa… (18 – 4 – 6)', cfg: [{ n: Math.min(18, T.sections[0].n), points: 0.25 }, { n: 4, scale: tf }, { n: 6, points: 0.25 }] });
      list.push({ id: 'toan', label: 'Toán (12 – 4 – 6, trả lời ngắn 0,5đ)', cfg: [{ n: 12, points: 0.25 }, { n: 4, scale: tf }, { n: 6, points: 0.5 }] });
      if (T.sections[0].n >= 40) list.push({ id: 'nn', label: 'Ngoại ngữ (40 câu ABCD)', cfg: [{ n: 40, points: 0.25 }, { n: 0, scale: tf }, { n: 0, points: 0.25 }] });
    } else {
      list.push({ id: 'all', label: 'Dùng tất cả câu trên phiếu', cfg: T.sections.map(function (s) { return s.type === 'tf' ? { n: s.n, scale: s.scale || tf } : { n: s.n, points: s.points }; }) });
    }
    list.push({ id: 'custom', label: 'Tuỳ chỉnh số câu và điểm', cfg: null });
    return list;
  }
  function viewExamForm(ex) {
    var isNew = !ex;
    ex = ex || { name: '', classIds: D.classes[0] ? [D.classes[0].id] : [], tplId: 'bgdchuan', cfg: null, keys: {}, maps: {}, results: [], created: new Date().toISOString() };
    setTop(isNew ? 'Bài kiểm tra mới' : 'Sửa bài kiểm tra', isNew ? '#/' : '#/exam/' + ex.id);
    var T0 = allTemplates();
    // v1.17: đã có bài chấm thì vẫn đổi được sang mẫu cùng cấu trúc (VD Phiếu BGD ↔ Phiếu chuẩn Bộ in đen)
    var locked = !isNew && ex.results.length;
    if (locked) { var sig = function (t) { return (t.sections || []).map(function (s) { return s.type + s.n; }).join(','); }, cur = tplById(ex.tplId); T0 = T0.filter(function (t) { return t.id === ex.tplId || (cur && sig(t) === sig(cur)); }); }
    var groups = [['Phiếu BGD', T0.filter(function (t) { return t.family === 'bgd'; })], ['ZipGrade', T0.filter(function (t) { return t.family === 'zipgrade'; })], ['Phiếu riêng (in từ app)', T0.filter(function (t) { return t.family === 'custom'; })]];
    var v = $('#view');
    v.innerHTML = '<div class="card">' +
      '<label class="f">Tên bài</label><input class="in" id="fName" placeholder="VD: Lý 213 – Ôn tập HK1" value="' + esc(ex.name) + '">' +
      '<label class="f">Môn</label><select class="in" id="fSub"><option value="">— Chọn môn —</option>' + SUBJECTS.map(function (sj) { return '<option' + (sj === (ex.subject || guessSubject(ex.name)) ? ' selected' : '') + '>' + esc(sj) + '</option>'; }).join('') + '</select>' +
      '<label class="f">Lớp (chọn một hoặc nhiều lớp – VD cả khối)</label><div class="chips" id="fClass">' + (D.classes.length ? D.classes.map(function (c) { return '<label class="chip' + (ex.classIds.indexOf(c.id) >= 0 ? ' on' : '') + '"><input type="checkbox" value="' + c.id + '"' + (ex.classIds.indexOf(c.id) >= 0 ? ' checked' : '') + ' hidden>' + esc(c.name) + ' <small>(' + c.students.length + ')</small></label>'; }).join('') : '<span class="small mut">Chưa có lớp – có thể thêm ở mục Lớp, rồi quay lại sửa.</span>') + '</div>' +
      '<label class="f">Mẫu phiếu</label><select class="in" id="fTpl"' + (locked && T0.length < 2 ? ' disabled' : '') + '>' +
      groups.map(function (g) { return g[1].length ? '<optgroup label="' + g[0] + '">' + g[1].map(function (t) { return '<option value="' + t.id + '"' + (t.id === ex.tplId ? ' selected' : '') + '>' + esc(t.name) + '</option>'; }).join('') + '</optgroup>' : ''; }).join('') + '</select>' +
      (locked ? '<div class="small mut">' + (T0.length < 2 ? 'Đã có bài chấm nên không đổi được mẫu phiếu.' : 'Đã có bài chấm: chỉ đổi được sang mẫu cùng cấu trúc. Bài đã chấm giữ nguyên, nên quét lại để đọc theo mẫu mới.') + '</div>' : '') +
      '<label class="f">Cấu trúc đề</label><select class="in" id="fPreset"></select>' +
      '<div id="fCfg"></div>' +
      '<div class="row" style="margin-top:16px"><button class="btn pri big grow" id="fSave">' + (isNew ? 'Tạo bài' : 'Lưu') + '</button></div>' +
      (isNew ? '' : '<button class="btn danger block" id="fDel" style="margin-top:10px">Xoá bài kiểm tra</button>') +
      '</div>';
    var cfg = ex.cfg ? JSON.parse(JSON.stringify(ex.cfg)) : null;
    function drawCfg() {
      var T = tplById($('#fTpl').value), ps = presets(T), sel = $('#fPreset');
      if (!sel.options.length || sel.dataset.tpl !== T.id) {
        sel.innerHTML = ps.map(function (p) { return '<option value="' + p.id + '">' + esc(p.label) + '</option>'; }).join('');
        sel.dataset.tpl = T.id;
        if (cfg && ex.tplId === T.id) sel.value = matchPreset(ps, cfg) || 'custom';
        else { cfg = JSON.parse(JSON.stringify(ps[0].cfg)); sel.value = ps[0].id; }
      }
      var custom = sel.value === 'custom';
      $('#fCfg').innerHTML = T.sections.map(function (s, i) {
        var c = cfg[i] || {};
        var nm = (T.sections.length > 1 ? 'Phần ' + ['I', 'II', 'III', 'IV'][i] + ' – ' : '') + (s.type === 'mcq' ? 'Trắc nghiệm ABCD' : s.type === 'tf' ? 'Đúng / Sai' : 'Trả lời ngắn');
        return '<div class="grid3" style="align-items:end;margin-top:8px"><div><label class="f">' + nm + '</label><div class="small mut">tối đa ' + s.n + ' câu</div></div>' +
          '<div><label class="f">Số câu</label><input class="in cfgN" data-i="' + i + '" type="number" min="0" max="' + s.n + '" value="' + (c.n != null ? c.n : s.n) + '"' + (custom ? '' : ' disabled') + '></div>' +
          '<div><label class="f">' + (s.type === 'tf' ? 'Điểm 1/2/3/4 ý đúng' : 'Điểm mỗi câu') + '</label><input class="in cfgP" data-i="' + i + '" value="' + (s.type === 'tf' ? (c.scale || s.scale).join(' ; ') : (c.points != null ? c.points : s.points)) + '"' + (custom ? '' : ' disabled') + '></div></div>';
      }).join('') + '<div class="small mut" style="margin-top:8px">Tổng điểm tối đa: <b id="fMax"></b></div>';
      var upd = function () {
        $$('.cfgN').forEach(function (inp) { var i = +inp.dataset.i; cfg[i] = cfg[i] || {}; cfg[i].n = Math.max(0, Math.min(T.sections[i].n, +inp.value || 0)); });
        $$('.cfgP').forEach(function (inp) {
          var i = +inp.dataset.i; cfg[i] = cfg[i] || {};
          if (T.sections[i].type === 'tf') { var a = inp.value.split(/[;\s]+/).map(function (x) { return +x.replace(',', '.'); }).filter(function (x) { return !isNaN(x); }); if (a.length === 4) cfg[i].scale = a; }
          else cfg[i].points = +String(inp.value).replace(',', '.') || 0;
        });
        $('#fMax').textContent = fmt(Report.maxScore(Report.cfgOf(T, { cfg: cfg })));
      };
      $$('#fCfg input').forEach(function (i) { i.oninput = upd; });
      upd();
    }
    function matchPreset(ps, c) {
      for (var i = 0; i < ps.length; i++) if (ps[i].cfg && JSON.stringify(ps[i].cfg) === JSON.stringify(c)) return ps[i].id;
      return null;
    }
    $$('#fClass input').forEach(function (cb) { cb.onchange = function () { cb.parentNode.classList.toggle('on', cb.checked); }; });
    // chưa chọn môn thì tự đoán theo tên bài / cấu trúc đề
    var subTouched = !!ex.subject;
    $('#fSub').onchange = function () { subTouched = true; };
    $('#fName').oninput = function () { if (!subTouched) { var g = guessSubject(this.value); if (g) $('#fSub').value = g; } };
    $('#fTpl').onchange = function () { $('#fPreset').innerHTML = ''; drawCfg(); };
    $('#fPreset').onchange = function () {
      var T = tplById($('#fTpl').value), p = presets(T).filter(function (x) { return x.id === $('#fPreset').value; })[0];
      if (p.cfg) cfg = JSON.parse(JSON.stringify(p.cfg));
      if (!subTouched && !$('#fSub').value) { if (p.id === 'toan') $('#fSub').value = 'Toán'; else if (p.id === 'nn') $('#fSub').value = 'Tiếng Anh'; }
      drawCfg();
    };
    drawCfg();
    $('#fSave').onclick = function () {
      var name = $('#fName').value.trim();
      if (!name) { toast('Nhập tên bài kiểm tra'); $('#fName').focus(); return; }
      ex.name = name; ex.subject = $('#fSub').value || guessSubject(name) || 'Khác'; ex.classIds = $$('#fClass input').filter(function (c) { return c.checked; }).map(function (c) { return c.value; }); ex.tplId = $('#fTpl').value; ex.cfg = cfg;
      if (isNew) { ex.id = uid(); if (!Object.keys(ex.keys).length) ex.keys.A = ((tplById(ex.tplId) || {}).sections || []).map(function () { return []; }); D.exams.push(ex); } // luôn có sẵn mã A
      save();
      location.hash = '#/exam/' + ex.id + (isNew ? '/key' : '');
    };
    if (!isNew) $('#fDel').onclick = function () {
      confirmBox('Xoá bài “' + esc(ex.name) + '” và toàn bộ ' + ex.results.length + ' bài đã chấm? Không khôi phục được.', 'Xoá', true).then(function (ok) {
        if (!ok) return;
        ex.results.forEach(function (r) { IDB.del(r.id); });
        D.exams = D.exams.filter(function (e) { return e !== ex; }); save(); location.hash = '#/';
      });
    };
  }

  // ---------- Trang bài thi ----------
  function viewExam(ex, tab) {
    var T = tplById(ex.tplId);
    setTop(ex.name, '#/', '<a class="icon-btn" href="#/exam/' + ex.id + '/edit" title="Sửa" style="display:inline-flex;align-items:center;justify-content:center;color:#fff;text-decoration:none">&#9998;</a>');
    var v = $('#view');
    if (!T) { v.innerHTML = '<div class="empty">Mẫu phiếu của bài này đã bị xoá.</div>'; return; }
    var tabs = [['scan', 'Chấm bài'], ['key', 'Đáp án'], ['results', 'Kết quả'], ['stats', 'Thống kê']];
    v.innerHTML = '<div class="tabs">' + tabs.map(function (t) { return '<a href="#/exam/' + ex.id + '/' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + '</a>'; }).join('') + '</div><div id="tabBody"></div>';
    var body = $('#tabBody');
    if (tab === 'key') return tabKey(ex, T, body);
    if (tab === 'results') return tabResults(ex, T, body);
    if (tab === 'stats') return tabStats(ex, T, body);
    return tabScan(ex, T, body);
  }

  function tabScan(ex, T, body) {
    var codes = Object.keys(ex.keys || {}), cl = classLabel(ex), nst = studentsOf(ex).length, s = examSummary(ex);
    body.innerHTML = '<div class="card">' +
      '<div class="row"><div class="grow"><div class="small mut">Mẫu phiếu</div><b>' + esc(T.name) + '</b></div><div class="right"><div class="small mut">Lớp</div><b>' + (cl ? esc(cl) : '—') + '</b></div></div>' +
      '<div class="stat" style="margin-top:12px"><div><b>' + s.n + '</b>đã chấm</div><div><b>' + (nst || '—') + '</b>sĩ số</div><div><b>' + codes.length + '</b>mã đề</div><div><b>' + (s.avg != null ? fmt(s.avg) : '—') + '</b>điểm TB</div></div>' +
      '</div>' +
      (codes.length ? '' : '<div class="card warn">Chưa có đáp án. Vẫn quét được, nhưng điểm sẽ tính khi nhập đáp án. <a href="#/exam/' + ex.id + '/key">Nhập đáp án</a></div>') +
      '<button class="btn pri big block" id="goScan">&#128247;&nbsp; Quét bài bằng camera</button>' +
      '<div class="grid2" style="margin-top:10px"><label class="btn block">&#128444; Chấm từ ảnh có sẵn<input type="file" id="pickImgs" accept="image/*" multiple hidden></label>' +
      '<button class="btn block" id="printBtn">&#128424; In phiếu trống</button></div>' +
      '<div class="grid2" style="margin-top:10px"><button class="btn block" id="xlsBtn">&#128202; Excel thống kê</button><button class="btn block" id="csvBtn">&#128190; CSV kết quả</button></div>' +
      '<div class="card small mut" style="margin-top:12px"><b>Mẹo chụp:</b> đặt phiếu trên mặt bàn phẳng, đủ sáng, giữ máy song song với tờ giấy sao cho thấy đủ 4 ô vuông đen ở 4 góc. Camera sẽ tự chụp khi khung giữ yên khoảng 1 giây.</div>';
    $('#goScan').onclick = function () { Scan.open(ex, 'student'); };
    $('#pickImgs').onchange = function (e) { Scan.open(ex, 'student', null, Array.prototype.slice.call(e.target.files)); e.target.value = ''; };
    $('#printBtn').onclick = function () { printSheet(T, { examName: ex.name, school: D.settings.school }); };
    $('#xlsBtn').onclick = function () { exportXlsx(ex, T); };
    $('#csvBtn').onclick = function () { exportCsv(ex, T); };
  }

  function exportXlsx(ex, T, byScore) {
    if (!(ex.results || []).length) { toast('Chưa có bài nào để xuất'); return; }
    var cls = classesOf(ex);
    var blob = Report.statsWorkbook(T, examForReport(ex), cls, { byScore: byScore });
    download(blob, 'ThongKe_' + safeName(ex.name) + (cls.length === 1 ? '_' + safeName(cls[0].name) : '') + (byScore ? '_theo_diem' : '') + '.xlsx');
  }
  function exportCsv(ex, T) {
    if (!(ex.results || []).length) { toast('Chưa có bài nào để xuất'); return; }
    var csv = Report.toCSV(Report.zipgradeRows(T, examForReport(ex), studentsOf(ex)));
    download(new Blob([csv], { type: 'text/csv;charset=utf-8' }), 'quiz-' + safeName(ex.name) + '-full.csv');
  }

  // ----- Đáp án -----
  function tabKey(ex, T, body) {
    ex.keys = ex.keys || {};
    var codes = Object.keys(ex.keys).sort();
    var cur = tabKey.cur && ex.keys[tabKey.cur] ? tabKey.cur : codes[0];
    tabKey.cur = cur;
    var cfg = Report.cfgOf(T, ex);
    var madeHint = T.made.cols ? (T.made.values[0] === 'A' ? 'chữ cái (' + T.made.values.join(', ') + ')' : T.made.cols + ' chữ số, VD 101') : 'phiếu không có ô mã đề';
    var html = '<div class="card"><div class="row"><b class="grow">Mã đề</b><button class="btn sm" id="kAdd">+ Thêm mã đề</button></div>' +
      '<div class="chips" style="margin-top:8px">' + (codes.length ? codes.map(function (c) { return '<button class="chip' + (c === cur ? ' on' : '') + '" data-code="' + esc(c) + '">' + esc(c) + '</button>'; }).join('') : '<span class="mut small">Chưa có mã đề – bấm “Thêm mã đề” (' + madeHint + ').</span>') + '</div></div>';
    // v1.10: bảng quy đổi các mã đề về 1 mã gốc (giống sheet MADE) – tải lên Excel/CSV hoặc dán
    var mapCodes = Object.keys(ex.maps || {}).filter(function (c) { return c !== ex.baseCode; });
    html += '<div class="card"><h2 style="margin-top:0">Quy đổi mã đề về đề gốc</h2>' +
      '<div class="small mut">Dùng khi trộn đề: mỗi hàng là một mã đề, số thứ k = vị trí của câu k (đề gốc) trong mã đó – giống sheet MADE. Hàng có số 1, 2, 3… theo thứ tự là đề gốc. Chỉ cần nhập đáp án đề gốc, đáp án các mã khác app tự sinh.</div>' +
      '<div class="grid2" style="margin-top:8px"><label class="btn block">&#11014; Tải lên Excel / CSV<input type="file" id="mUp" accept=".xlsx,.xlsm,.csv,.txt" hidden></label><button class="btn block" id="mPaste">&#128203; Dán bảng</button></div>' +
      '<div class="row" style="margin-top:6px"><button class="btn sm" id="mTpl">&#11015; File mẫu</button><span class="small mut grow">' +
      (ex.baseCode ? 'Đề gốc: <b>' + esc(ex.baseCode) + '</b>' + (mapCodes.length ? ' · đã có thứ tự: ' + mapCodes.map(esc).join(', ') : ' · chưa có bảng quy đổi') : 'Chưa có bảng quy đổi') + '</span></div>' +
      (mapCodes.length ? '<div id="mPrev" style="margin-top:8px"></div>' : '') + '</div>';
    if (cur) {
      html += '<div class="card"><div class="row"><h2 class="grow" style="margin:0">Đáp án mã đề ' + esc(cur) + '</h2><button class="btn sm" id="kScan">&#128247; Quét phiếu đáp án</button></div>';
      T.sections.forEach(function (s, i) {
        if (!cfg[i].n) return;
        var hint = s.type === 'mcq' ? 'Gõ liền các chữ cái, VD: CADBBA… (dùng _ cho câu bỏ trống)' : s.type === 'tf' ? 'Mỗi câu 4 ký tự Đ/S (hoặc T/F), cách nhau dấu cách. VD: ĐSĐS SSĐĐ ĐĐSĐ SĐSS' : 'Mỗi câu một đáp án, cách nhau dấu cách hoặc ;  VD: 1500  40  9  1,18  11,3  5,3   (nhiều đáp án đúng: 1,5|1,50)';
        html += '<h3>' + (T.sections.length > 1 ? 'Phần ' + ['I', 'II', 'III'][i] + ' – ' : '') + (s.type === 'mcq' ? 'Trắc nghiệm' : s.type === 'tf' ? 'Đúng/Sai' : 'Trả lời ngắn') + ' (' + cfg[i].n + ' câu)</h3>' +
          '<textarea class="in kTxt" data-i="' + i + '" rows="2" spellcheck="false" autocapitalize="characters">' + esc(keyToText(T, i, ex.keys[cur][i])) + '</textarea><div class="small mut">' + hint + '</div><div class="keygrid" id="kPrev' + i + '"></div>';
      });
      html += '<div class="row" style="margin-top:14px"><button class="btn pri grow" id="kSave">Lưu đáp án</button><button class="btn" id="kCopy">Chép sang mã khác</button><button class="btn danger" id="kDel">Xoá mã</button></div></div>';
      if (codes.length > 1) {
        if (!ex.baseCode || !ex.keys[ex.baseCode]) { ex.baseCode = codes[0]; save(); }
        html += '<div class="card"><h2>Quy về đề gốc (cho bảng thống kê)</h2>' +
          '<div class="row"><span>Mã đề gốc:</span><select class="in" id="kBase" style="width:auto">' + codes.map(function (c) { return '<option' + (c === ex.baseCode ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div>' +
          '<div class="small mut" style="margin-top:6px">Điểm luôn chấm theo đáp án của từng mã đề. Bảng Excel thống kê sẽ sắp các câu theo thứ tự của đề gốc. ' +
          codes.filter(function (c) { return c !== ex.baseCode; }).map(function (c) { return esc(c) + ': ' + (ex.maps[c] ? '<span class="ok">đã có thứ tự</span>' : '<span class="warn">chưa nhập</span>'); }).join(' · ') + '</div>';
        if (cur === ex.baseCode) html += '<div class="small" style="margin-top:8px">Mã <b>' + esc(cur) + '</b> là đề gốc. Chọn mã đề khác ở trên để nhập thứ tự câu.</div>';
        else html += '<label class="f">Thứ tự câu của mã ' + esc(cur) + ' so với đề gốc</label>' +
          '<textarea class="in" id="kMap" rows="3" spellcheck="false" placeholder="VD (mỗi phần một dòng):&#10;8 9 10 11 12 1 2 3 4 5 6 7 15 16 17 18 13 14&#10;3 1 4 2&#10;4 5 1 2 3 6">' + esc(Report.mapToText(T, ex, ex.maps[cur])) + '</textarea>' +
          '<div class="small mut">Số thứ k cho biết câu k của đề gốc là câu số mấy trong mã ' + esc(cur) + ' (Phần II tính theo câu, không tính ý). Có thể dán nguyên hàng “MÃ ĐỀ ' + esc(cur) + '” từ sheet MADE (dạng số thứ tự ý ZipGrade).</div>' +
          '<div id="kMapMsg" class="small" style="margin-top:4px"></div>' +
          '<div class="row" style="margin-top:8px"><button class="btn pri" id="kMapSave">Lưu thứ tự câu</button><button class="btn" id="kMapGen">Sinh đáp án mã ' + esc(cur) + ' từ đề gốc</button></div>';
        html += '</div>';
      }
    }
    body.innerHTML = html;
    $$('.chip', body).forEach(function (b) { b.onclick = function () { tabKey.cur = b.dataset.code; tabKey(ex, T, body); }; });
    if ($('#mPrev')) { var msh = Report.statsSheets(T, examForReport(ex), []).filter(function (x) { return x.kind === 'map'; })[0]; if (msh) { msh = Object.assign({}, msh, { rows: [msh.rows[0]].concat(msh.rows.slice(2)), boxes: (msh.boxes || []).map(function (x) { return [x[0] - 1, x[1], x[2] - 1, x[3]]; }) }); $('#mPrev').innerHTML = sheetHtml(msh); } }
    $('#mTpl').onclick = function () { madeTemplate(ex, T); };
    $('#mUp').onchange = function () {
      var f = this.files[0]; this.value = ''; if (!f) return;
      readTableFile(f).then(function (rows) { applyMadeTable(ex, T, rows, function () { tabKey(ex, T, body); }); }).catch(function (e) { toast(e.message, 4000); });
    };
    $('#mPaste').onclick = function () {
      modal('<h2 style="margin-top:0">Dán bảng quy đổi mã đề</h2><div class="small mut">Chép các hàng “MÃ ĐỀ A, MÃ ĐỀ B…” từ Excel (sheet MADE) rồi dán vào đây.</div><textarea class="in" id="mTxt" rows="8" spellcheck="false" style="margin-top:8px" placeholder="MÃ ĐỀ A	1	2	3 …&#10;MÃ ĐỀ B	16	3	18 …"></textarea><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" data-close>Huỷ</button><button class="btn pri" id="mOk">Nhập</button></div>', function (box, close) {
        $('#mOk', box).onclick = function () {
          var rows = $('#mTxt', box).value.split(/\r?\n/).map(function (ln) { return ln.split(/\t|;|,/); });
          close(); applyMadeTable(ex, T, rows, function () { tabKey(ex, T, body); });
        };
      });
    };
    $('#kAdd').onclick = function () {
      promptBox('Mã đề mới (' + madeHint + ')', T.made.cols ? '' : '0').then(function (c) {
        if (c == null) return; c = c.toUpperCase().trim() || '0';
        if (ex.keys[c]) { toast('Mã đề đã có'); return; }
        ex.keys[c] = Report.cfgOf(T, ex).map(function (cc, i) { return textToKey(T, i, '', T.sections[i].n); });
        tabKey.cur = c; save(); tabKey(ex, T, body);
      });
    };
    if (!cur) return;
    function preview() {
      $$('.kTxt', body).forEach(function (ta) {
        var i = +ta.dataset.i, s = T.sections[i], arr = textToKey(T, i, ta.value, cfg[i].n);
        $('#kPrev' + i).innerHTML = arr.map(function (a, q) {
          var txt = s.type === 'tf' ? (a || []).map(function (x) { return x === 'D' ? 'Đ' : x || '·'; }).join('') : (a || '');
          var miss = s.type === 'tf' ? (a || []).some(function (x) { return !x; }) : !a;
          return '<div class="k' + (miss ? ' miss' : '') + '">' + (s.type === 'short' ? 'TL' : '') + (q + 1) + '<b>' + esc(txt || '?') + '</b></div>';
        }).join('');
      });
    }
    $$('.kTxt', body).forEach(function (ta) { ta.oninput = preview; });
    preview();
    $('#kSave').onclick = function () {
      var k = T.sections.map(function (s, i) { var ta = $('.kTxt[data-i="' + i + '"]', body); return ta ? textToKey(T, i, ta.value, T.sections[i].n) : textToKey(T, i, '', s.n); });
      ex.keys[cur] = k; save(); toast('Đã lưu đáp án mã đề ' + cur); tabKey(ex, T, body);
    };
    $('#kDel').onclick = function () {
      confirmBox('Xoá đáp án mã đề ' + esc(cur) + '?', 'Xoá', true).then(function (ok) { if (!ok) return; delete ex.keys[cur]; tabKey.cur = null; save(); tabKey(ex, T, body); });
    };
    $('#kCopy').onclick = function () {
      promptBox('Chép đáp án sang mã đề', '').then(function (c) {
        if (!c) return; c = c.toUpperCase();
        ex.keys[c] = JSON.parse(JSON.stringify(ex.keys[cur])); tabKey.cur = c; save(); tabKey(ex, T, body);
      });
    };
    $('#kScan').onclick = function () { Scan.open(ex, 'key', cur); };
    if ($('#kBase')) $('#kBase').onchange = function () { ex.baseCode = this.value; save(); tabKey(ex, T, body); };
    if ($('#kMap')) {
      var checkMap = function () {
        var pm = Report.parseMap(T, ex, $('#kMap').value), msg = $('#kMapMsg');
        if (!$('#kMap').value.trim()) { msg.innerHTML = ''; return null; }
        if (pm.error) { msg.innerHTML = '<span class="bad">' + esc(pm.error) + '</span>'; return null; }
        var bad = [];
        pm.map.forEach(function (arr, si) {
          var seen = {};
          arr.forEach(function (v, q) { if (v == null) bad.push('P' + (si + 1) + ' câu ' + (q + 1) + ' trống'); else if (seen[v]) bad.push('P' + (si + 1) + ' số ' + (v + 1) + ' bị lặp'); seen[v] = 1; });
        });
        var gen = Report.keyFromBase(T, ex, pm.map), mis = [];
        if (gen && ex.keys[cur]) cfg.forEach(function (c, si) {
          for (var q = 0; q < c.n; q++) if (hasVal(ex.keys[cur][si][q]) && JSON.stringify(gen[si][q]) !== JSON.stringify(ex.keys[cur][si][q])) mis.push((T.sections.length > 1 ? ['I', 'II', 'III'][si] + '.' : '') + (q + 1));
        });
        msg.innerHTML = (pm.format === 'zipgrade' ? 'Đọc theo dạng sheet MADE. ' : '') + (bad.length ? '<span class="bad">' + esc(bad.join('; ')) + '</span>' :
          (mis.length ? '<span class="warn">⚠ Đáp án mã ' + esc(cur) + ' không khớp đề gốc ở câu: ' + esc(mis.join(', ')) + ' – kiểm tra lại thứ tự câu hoặc đáp án.</span>' : '<span class="ok">✔ Thứ tự hợp lệ' + (ex.keys[cur] ? ', khớp với đáp án.' : '.') + '</span>'));
        return bad.length ? null : pm.map;
      };
      $('#kMap').oninput = checkMap; checkMap();
      $('#kMapSave').onclick = function () {
        var m = checkMap();
        if (!$('#kMap').value.trim()) { delete ex.maps[cur]; save(); toast('Đã xoá thứ tự câu'); return tabKey(ex, T, body); }
        if (!m) { toast('Thứ tự câu chưa hợp lệ'); return; }
        ex.maps[cur] = m; save(); toast('Đã lưu thứ tự câu mã ' + cur); tabKey(ex, T, body);
      };
      $('#kMapGen').onclick = function () {
        var m = checkMap(); if (!m) { toast('Nhập thứ tự câu hợp lệ trước'); return; }
        var k = Report.keyFromBase(T, ex, m); if (!k) { toast('Chưa có đáp án đề gốc'); return; }
        confirmBox('Ghi đè đáp án mã ' + esc(cur) + ' bằng đáp án sinh từ đề gốc ' + esc(ex.baseCode) + '?', 'Ghi đè').then(function (ok) {
          if (!ok) return; ex.keys[cur] = k; ex.maps[cur] = m; save(); toast('Đã sinh đáp án mã ' + cur); tabKey(ex, T, body);
        });
      };
    }
  }

  // ---------- Bảng quy đổi mã đề (sheet MADE) ----------
  function readTableFile(f) {
    return new Promise(function (res, rej) {
      var rd = new FileReader();
      rd.onerror = function () { rej(new Error('Không đọc được file')); };
      if (/\.xls[xm]$/i.test(f.name)) {
        rd.onload = function () {
          XLSX.read(rd.result).then(function (sheets) {
            var sh = sheets.filter(function (s) { return /^\s*M[ÃA]\s*Đ?[ỀE]?\s*$|MADE/i.test(s.name); })[0];
            var list = sh ? [sh] : sheets;
            res(list.reduce(function (a, s) { return a.concat(s.rows.filter(Boolean)); }, []));
          }).catch(function (err) { rej(new Error('Lỗi đọc file: ' + err.message)); });
        };
        rd.readAsArrayBuffer(f);
      } else { rd.onload = function () { res(parseCSV(rd.result)); }; rd.readAsText(f, 'utf-8'); }
    });
  }
  // Đọc các hàng “MÃ ĐỀ X | n1 | n2 …” → [{code, nums}]
  function madeRows(rows) {
    var out = [], seen = {};
    rows.forEach(function (r) {
      var cells = (r || []).map(function (c) { return c == null ? '' : String(c).normalize('NFC').trim(); });
      while (cells.length && cells[0] === '') cells.shift();
      if (!cells.length) return;
      var m = /^(m[ãa]\s*đ[ềe]|m[ãa]\s*de|ma\s*de|mã)?\s*[:\-]?\s*([a-z0-9]{1,4})$/i.exec(cells[0]), rest = cells.slice(1);
      if (m && !m[1] && !/^[a-h]$|^\d{3,4}$/i.test(m[2])) m = null; // không có chữ “Mã đề”: chỉ nhận A–H hoặc mã 3–4 chữ số
      if (m) m = [m[0], m[2]];
      if (!m) { var m2 = /^(?:m[ãa]\s*đ[ềe]|ma\s*de|mã)\s*[:\-]?\s*([a-z0-9]{1,4})\s+(.*)$/i.exec(cells[0]); if (!m2) return; m = m2; rest = [m2[2]].concat(rest); }
      var nums = rest.join(' ').split(/[^\d]+/).filter(Boolean).map(Number);
      var code = m[1].toUpperCase();
      if (!nums.length || seen[code]) return;
      seen[code] = 1; out.push({ code: code, nums: nums });
    });
    return out;
  }
  function applyMadeTable(ex, T, rows, done) {
    var cfg = Report.cfgOf(T, ex);
    var nQ = cfg.reduce(function (a, c) { return a + c.n; }, 0), nItem = cfg.reduce(function (a, c) { return a + (c.type === 'tf' ? c.n * 4 : c.n); }, 0);
    var list = madeRows(rows).filter(function (x) { return x.nums.length >= nQ; });
    if (!list.length) { toast('Không thấy hàng “MÃ ĐỀ …” nào có đủ ' + nItem + ' số', 4000); return; }
    var isId = function (a) { return a.every(function (v, i) { return v === i + 1; }); };
    var base = list.filter(function (x) { return isId(x.nums.slice(0, nItem)); })[0];
    var baseCode = base ? base.code : (ex.baseCode || Object.keys(ex.keys || {}).sort()[0]);
    if (!baseCode) { toast('Không xác định được đề gốc (hàng có số 1, 2, 3 …)', 4000); return; }
    var maps = {}, errs = [];
    list.forEach(function (x) {
      if (x.code === baseCode) return;
      var nums = x.nums.length >= nItem ? x.nums.slice(0, nItem) : x.nums.slice(0, nQ);
      var pm = Report.parseMap(T, ex, nums.join(' '));
      if (pm.error) { errs.push(x.code + ': ' + pm.error); return; }
      var bad = pm.map.some(function (arr) { var seen = {}; return arr.some(function (v) { if (v == null || seen[v]) return true; seen[v] = 1; return false; }); });
      if (bad) { errs.push(x.code + ': có số trống hoặc lặp'); return; }
      maps[x.code] = pm.map;
    });
    var codes = Object.keys(maps);
    if (!codes.length) { toast(errs.join(' · ') || 'Không có mã đề nào để quy đổi', 5000); return; }
    var newKeys = codes.filter(function (c) { return !ex.keys[c] || !ex.keys[c].some(function (sec) { return (sec || []).some(hasVal); }); });
    confirmBox('Đề gốc: <b>' + esc(baseCode) + '</b><br>Nhập thứ tự câu cho mã: <b>' + codes.map(esc).join(', ') + '</b>' +
      (newKeys.length ? '<br>Tự sinh đáp án cho mã: <b>' + newKeys.map(esc).join(', ') + '</b> (từ đáp án đề gốc)' : '') +
      (errs.length ? '<br><span class="bad">Bỏ qua: ' + esc(errs.join('; ')) + '</span>' : ''), 'Nhập').then(function (ok) {
      if (!ok) return;
      ex.maps = ex.maps || {}; ex.keys = ex.keys || {};
      ex.baseCode = baseCode;
      if (!ex.keys[baseCode]) ex.keys[baseCode] = cfg.map(function (cc, i) { return textToKey(T, i, '', T.sections[i].n); });
      delete ex.maps[baseCode];
      codes.forEach(function (c) { ex.maps[c] = maps[c]; });
      var gen = 0;
      newKeys.forEach(function (c) { var k = Report.keyFromBase(T, ex, maps[c]); if (k) { ex.keys[c] = k; gen++; } else if (!ex.keys[c]) ex.keys[c] = cfg.map(function (cc, i) { return textToKey(T, i, '', T.sections[i].n); }); });
      save();
      toast('Đã nhập quy đổi ' + codes.length + ' mã đề' + (gen ? ', sinh đáp án ' + gen + ' mã' : (newKeys.length ? ' – nhập đáp án đề gốc ' + baseCode + ' rồi bấm “Sinh đáp án”' : '')), 4000);
      done && done();
    });
  }
  function madeTemplate(ex, T) {
    var cfg = Report.cfgOf(T, ex), nItem = cfg.reduce(function (a, c) { return a + (c.type === 'tf' ? c.n * 4 : c.n); }, 0);
    var codes = Object.keys(ex.keys || {}).sort();
    if (codes.length < 2) codes = (T.made.values && T.made.values[0] === 'A') ? T.made.values.slice(0, 4) : (codes.length ? codes : ['101', '102', '103', '104']);
    var base = ex.baseCode && codes.indexOf(ex.baseCode) >= 0 ? ex.baseCode : codes[0];
    codes = [base].concat(codes.filter(function (c) { return c !== base; }));
    var head = [{ v: 'Ý / CÂU ĐỀ GỐC', s: 'h' }];
    var slots = [];
    cfg.forEach(function (c, si) { for (var q = 0; q < c.n; q++) { if (c.type === 'tf') for (var k = 0; k < 4; k++) slots.push((q + 1) + 'abcd'[k]); else slots.push(c.type === 'short' ? 'TL' + (q + 1) : String(q + 1)); } });
    slots.forEach(function (x) { head.push({ v: x, s: 'h' }); });
    var rows = [[{ v: 'BẢNG QUY ĐỔI MÃ ĐỀ – ' + (ex.name || ''), s: 'title' }], [{ v: 'Hàng đề gốc giữ 1, 2, 3…; các hàng khác ghi vị trí (số thứ tự ý ZipGrade) của từng câu đề gốc trong mã đó.', s: 'it' }], head];
    codes.forEach(function (c, i) {
      var r = [{ v: 'MÃ ĐỀ ' + c, s: 'h2' }];
      var m = c === base ? null : (ex.maps || {})[c];
      for (var j = 0; j < nItem; j++) r.push({ v: i === 0 ? j + 1 : '', s: 'c' });
      if (m) { var txt = Report.statsSheets(T, Object.assign({}, ex, { baseCode: base }), []).filter(function (x) { return x.kind === 'map'; })[0]; if (txt) { var row = txt.rows.filter(function (rr) { return rr && rr[0] && rr[1] && String(rr[0].v) === String(c); })[0]; if (row) row.slice(2).forEach(function (cell, j) { r[j + 1] = { v: cell.v, s: 'c' }; }); } }
      rows.push(r);
    });
    var sh = { name: 'MADE', rows: rows, cols: [16].concat(slots.map(function () { return 4.2; })), boxes: [[2, 0, rows.length - 1, nItem], [2, 0, 2, nItem], [2, 0, rows.length - 1, 0]], landscape: true };
    download(XLSX.write([sh]), 'MADE-' + safeName(ex.name || 'de') + '.xlsx');
  }

  // ----- Kết quả -----
  // v1.10: lý do một bài nên xem lại (nghi chấm lỗi)
  // v1.19: câu trắc nghiệm (Phần I, II) không tô – HS thường tô đủ nên có thể máy quét sót. Không tính trả lời ngắn.
  function blankTN(g) { return (g.items || []).filter(function (it) { return (it.type === 'mcq' || it.type === 'tf') && !it.stu; }).map(function (it) { return (it.q + 1) + (it.type === 'tf' ? 'abcd'[it.sub] : ''); }); }
  function blankText(a) { return 'bỏ trống ' + (a.length > 6 ? a.length + ' câu trắc nghiệm' : 'câu ' + a.join(', ')); }
  function reviewReasons(ex, r, g, s, st) {
    var out = [];
    if (r.chk === 'flag') out.push('đã đánh dấu');
    if (r.chk === 'ok') return out;
    if (!r.sbd || /\?/.test(r.sbd)) out.push('chưa rõ SBD'); else if (st.length && !s) out.push('ngoài DS');
    if (sameSbd(ex, r).length) out.push('trùng SBD');
    if (g.noKey) out.push('chưa có ĐA'); else if (g.guessed) out.push(Object.keys(ex.keys || {}).length === 1 ? 'mã đề tô khác mã ' + g.code : 'không đọc được mã đề');
    if (Object.keys(r.sus || {}).length) out.push('ô nghi ngờ');
    var items = (g.items || []).filter(function (it) { return it.type === 'mcq' || it.type === 'tf' || it.type === 'short'; });
    if (items.some(function (it) { return (it.type === 'mcq' || it.type === 'tf') && it.stu && String(it.stu).length > 1; })) out.push('tô nhiều ô');
    var bl = g.noKey ? [] : blankTN(g); if (bl.length) out.push(blankText(bl));
    return out;
  }
  function tabResults(ex, T, body) {
    var st = studentsOf(ex);
    var rows = (ex.results || []).map(function (r) {
      var g = Report.grade(T, ex, r), s = Report.findStudent(st, r.sbd);
      return { r: r, g: g, why: reviewReasons(ex, r, g, s, st), name: s ? (s.ho + ' ' + s.ten).trim() : (r.name || ''), inClass: !!s, idx: s ? st.indexOf(s) : 1e6 + (+Report.sbdKey(r.sbd) || 0) };
    });
    var nWhy = rows.filter(function (x) { return x.why.length; }).length;
    var filt = tabResults.filt === 'why' && nWhy ? 'why' : 'all';
    if (filt === 'why') rows = rows.filter(function (x) { return x.why.length; });
    var picked = tabResults.picked = tabResults.picked || {};
    var sort = tabResults.sort || 'stt';
    rows.sort(function (a, b) { return sort === 'score' ? (b.g.score - a.g.score) : sort === 'time' ? ((b.r.time || '').localeCompare(a.r.time || '')) : a.idx - b.idx; });
    var max = Report.maxScore(Report.cfgOf(T, ex));
    var missing = st.filter(function (s) { return !(ex.results || []).some(function (r) { return Report.sbdKey(r.sbd) === Report.sbdKey(s.sbd); }); });
    body.innerHTML = '<div class="card"><div class="row"><b class="grow">' + rows.length + ' bài' + (st.length ? ' / ' + st.length + ' HS' : '') + '</b>' +
      '<select class="in" id="rSort" style="width:auto"><option value="stt">Theo danh sách</option><option value="score">Theo điểm</option><option value="time">Mới quét</option></select>' +
      '<button class="btn sm" id="rAdd">+ Nhập tay</button></div>' +
      '<div class="chips" style="margin-top:8px"><button class="chip' + (filt === 'all' ? ' on' : '') + '" data-f="all">Tất cả</button><button class="chip' + (filt === 'why' ? ' on' : '') + '" data-f="why">&#9888; Cần xem lại (' + nWhy + ')</button></div>' +
      (rows.length ? '<div class="row" style="margin-top:8px"><button class="btn pri grow" id="rReview">&#128269; Xem lại ' + (filt === 'why' ? 'các bài cần xem (' + rows.length + ')' : 'từng bài') + '</button><button class="btn" id="rPicked" hidden>Xem bài đã chọn</button></div>' : '') +
      '<div class="tbwrap" style="margin-top:8px"><table class="tb"><thead><tr><th><input type="checkbox" id="rAll" title="Chọn tất cả"></th><th>#</th><th>SBD</th><th>Họ tên</th><th>Mã</th><th class="right">Điểm</th></tr></thead><tbody>' +
      rows.map(function (x, i) {
        var nd = sameSbd(ex, x.r).length;
        var badges = filt === 'why' ? x.why.map(function (w) { return ' <span class="badge ' + (w === 'đã đánh dấu' ? 'gray' : 'red') + '">' + esc(w) + '</span>'; }).join('') : (x.inClass || !st.length ? '' : ' <span class="badge red">ngoài DS</span>') + (nd ? ' <span class="badge red">trùng SBD</span>' : '') + (x.why.length ? ' <span title="' + esc(x.why.join(', ')) + '">&#9888;</span>' : '');
        return '<tr class="click" data-id="' + x.r.id + '"><td class="pk"><input type="checkbox" class="rPk" data-id="' + x.r.id + '"' + (picked[x.r.id] ? ' checked' : '') + '></td><td>' + (i + 1) + '</td><td>' + esc(x.r.sbd || '?') + '</td><td>' + esc(x.name || '') + badges + '</td><td>' + esc(x.g.code || x.r.made || '?') + (x.g.guessed ? '*' : '') + '</td><td class="right"><b>' + (x.g.noKey ? '—' : fmt(x.g.score)) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>' +
      (rows.length ? '<div class="small mut" style="margin-top:6px">Điểm tối đa ' + fmt(max) + '. Bấm vào một dòng để xem lại ảnh phiếu và sửa; bấm ‹ › hoặc vuốt ngang để chuyển bài. Dấu * ở mã đề: không đọc được mã đề, dùng đáp án duy nhất.</div>' : '<div class="empty">Chưa có bài nào.</div>') + '</div>' +
      (rows.length ? '<div class="card"><b>Ảnh phiếu đã chấm</b><div class="small mut" style="margin:4px 0 8px">Tải ảnh tất cả các bài (kèm vòng đúng/sai) về máy thành 1 file .zip để lưu trữ.' + (window.CloudSync && CloudSync.user() ? ' Khi tài khoản gần đầy, có thể xoá ảnh của bài này trên tài khoản – điểm vẫn giữ nguyên.' : '') + '</div>' +
        '<div class="grid2"><button class="btn" id="rZip">&#11015; Tải ảnh (.zip)</button>' + (window.CloudSync && CloudSync.user() ? '<button class="btn danger" id="rImgDel">Xoá ảnh trên tài khoản</button>' : '') + '</div></div>' : '') +
      (missing.length ? '<div class="card"><b>Chưa có bài (' + missing.length + ')</b><div class="small mut" style="margin-top:4px">' + missing.map(function (s) { return esc(s.sbd + ' ' + s.ho + ' ' + s.ten); }).join(', ') + '</div></div>' : '');
    $('#rSort').value = sort;
    $('#rSort').onchange = function () { tabResults.sort = this.value; tabResults(ex, T, body); };
    var order = rows.map(function (x) { return x.r.id; });
    $$('.chips .chip[data-f]', body).forEach(function (b) { b.onclick = function () { tabResults.filt = b.dataset.f; tabResults(ex, T, body); }; });
    var updPicked = function () {
      var ids = order.filter(function (id) { return picked[id]; });
      var b = $('#rPicked'); if (b) { b.hidden = !ids.length; b.textContent = 'Xem ' + ids.length + ' bài đã chọn'; }
      return ids;
    };
    $$('.rPk', body).forEach(function (cb) { cb.onclick = function (e) { e.stopPropagation(); if (cb.checked) picked[cb.dataset.id] = 1; else delete picked[cb.dataset.id]; updPicked(); }; });
    $$('td.pk', body).forEach(function (td) { td.onclick = function (e) { if (e.target === td) { var cb = $('input', td); cb.click(); } e.stopPropagation(); }; });
    $('#rAll').onclick = function () { var on = this.checked; order.forEach(function (id) { if (on) picked[id] = 1; else delete picked[id]; }); $$('.rPk', body).forEach(function (cb) { cb.checked = on; }); updPicked(); };
    if ($('#rPicked')) $('#rPicked').onclick = function () { var ids = updPicked(); if (ids.length) openReview(ex, T, ids, 0, function () { tabResults(ex, T, body); }); };
    updPicked();
    $$('tr.click', body).forEach(function (tr) { tr.onclick = function () { openReview(ex, T, order.slice(), order.indexOf(tr.dataset.id), function () { tabResults(ex, T, body); }); }; });
    if ($('#rReview')) $('#rReview').onclick = function () { openReview(ex, T, order.slice(), 0, function () { tabResults(ex, T, body); }); };
    if ($('#rZip')) $('#rZip').onclick = function () { zipImages(ex, T, this); };
    if ($('#rImgDel')) $('#rImgDel').onclick = function () {
      var ids = (ex.results || []).map(function (r) { return r.id; });
      confirmBox('Xoá ảnh phiếu của ' + ids.length + ' bài “' + esc(ex.name) + '” trên tài khoản? Điểm và kết quả vẫn giữ nguyên; ảnh còn trên máy nào thì máy đó vẫn xem được. Nên “Tải ảnh (.zip)” trước để lưu trữ.', 'Xoá ảnh', true).then(function (ok) {
        if (!ok) return;
        CloudSync.deleteImgs(ids).then(function () { toast('Đã xoá ảnh trên tài khoản'); }).catch(function (e) { toast('Không xoá được: ' + (e.message || e), 4000); });
      });
    };
    $('#rAdd').onclick = function () {
      var r = { id: uid(), sbd: '', made: Object.keys(ex.keys || {})[0] || '', ans: Templates && emptyAns(T), time: new Date().toISOString(), manual: true };
      editResult(ex, T, r, function () { tabResults(ex, T, body); }, true);
    };
  }
  // ---------- Tải ảnh phiếu của cả bài thi thành file .zip ----------
  function zipImages(ex, T, btn) {
    var st = studentsOf(ex), list = (ex.results || []).slice(), files = [], miss = 0, i = 0, old = btn.innerHTML, used = {};
    btn.disabled = true;
    function next() {
      if (i >= list.length) return finish();
      var r = list[i++]; btn.textContent = 'Đang lấy ảnh ' + i + '/' + list.length + '…';
      var g = Report.grade(T, ex, r), s = Report.findStudent(st, r.sbd);
      loadScanImage(r.id, g.noKey ? null : ex.keys[g.code], r).then(function (cv) {
        if (!cv) { miss++; return next(); }
        cv.toBlob(function (b) {
          if (!b) { miss++; return next(); }
          b.arrayBuffer().then(function (buf) {
            var nm = safeName((r.sbd || 'khong-SBD') + '_' + (s ? s.ho + ' ' + s.ten : (r.name || '')) + '_' + (g.code || r.made || '') + '_' + (g.noKey ? '' : fmt(g.score) + 'd'));
            var base = nm, n = 2; while (used[nm]) nm = base + '_' + n++; used[nm] = 1;
            files.push({ name: nm + '.jpg', data: new Uint8Array(buf) }); next();
          });
        }, 'image/jpeg', 0.85);
      }).catch(function () { miss++; next(); });
    }
    function finish() {
      btn.disabled = false; btn.innerHTML = old;
      if (!files.length) { toast('Không có ảnh phiếu nào để tải'); return; }
      download(new Blob([XLSX.zip(files)], { type: 'application/zip' }), safeName(ex.name) + '_anh-phieu.zip');
      toast('Đã tải ' + files.length + ' ảnh' + (miss ? ' · ' + miss + ' bài không có ảnh' : ''), 3500);
    }
    next();
  }
  // ---------- Trùng SBD: một SBD có thể có nhiều bài (làm nhiều mã đề, hoặc học sinh tô trùng SBD) ----------
  function flatAns(r) { var o = []; (r.ans || []).forEach(function (sec) { (sec || []).forEach(function (q) { if (Array.isArray(q)) q.forEach(function (v) { o.push(v || ''); }); else o.push(q || ''); }); }); return o; }
  function ansSimilar(a, b) {
    var x = flatAns(a), y = flatAns(b), n = 0, same = 0;
    for (var i = 0; i < Math.max(x.length, y.length); i++) { if (!x[i] && !y[i]) continue; n++; if (x[i] === y[i]) same++; }
    return n ? same / n : 1;
  }
  function sameSbd(ex, r) { return (ex.results || []).filter(function (x) { return x !== r && x.id !== r.id && r.sbd && Report.sbdKey(x.sbd) === Report.sbdKey(r.sbd); }); }
  // Quét lại đúng tờ đã chấm: cùng SBD, cùng mã đề, bài làm gần như giống hệt
  function rescanOf(ex, r) { return sameSbd(ex, r).filter(function (x) { return String(x.made || '').toUpperCase() === String(r.made || '').toUpperCase() && ansSimilar(x, r) >= 0.9; })[0]; }
  // Chọn học sinh trong danh sách lớp để gán SBD
  function pickStudent(ex, cb) {
    var st = studentsOf(ex);
    if (!st.length) { toast('Bài thi chưa có danh sách lớp – gõ SBD trực tiếp'); return; }
    modal('<h2 style="margin-top:0">Chọn học sinh</h2><input class="in" id="psQ" placeholder="Gõ tên hoặc SBD để tìm" autocomplete="off"><div id="psL" class="ps-list"></div><div class="row" style="justify-content:flex-end;margin-top:8px"><button class="btn" data-close>Đóng</button></div>', function (box, close) {
      var low = function (x) { return String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd'); };
      var draw = function () {
        var q = low($('#psQ', box).value.trim()).replace(/^7900(?=\d{4}$)/, '');
        var list = st.filter(function (s) { return !q || low(s.sbd + ' ' + s.ho + ' ' + s.ten).indexOf(q) >= 0; });
        $('#psL', box).innerHTML = list.map(function (s) {
          var n = (ex.results || []).filter(function (r) { return Report.sbdKey(r.sbd) === Report.sbdKey(s.sbd); }).length;
          return '<button class="ps-item" data-sbd="' + esc(s.sbd) + '"><b>' + esc(s.sbd) + '</b> ' + esc(s.ho + ' ' + s.ten) + ' <small class="mut">' + esc(s.lop || '') + (n ? ' · đã có ' + n + ' bài' : ' · chưa có bài') + '</small></button>';
        }).join('') || '<div class="small mut">Không tìm thấy.</div>';
        $$('.ps-item', box).forEach(function (b) { b.onclick = function () { close(); cb(b.dataset.sbd); }; });
      };
      $('#psQ', box).oninput = draw; draw();
    });
  }

  // ---------- Xem lại từng bài sau khi chấm (ảnh phiếu + sửa tay, chuyển bài ‹ ›) ----------
  // ---------- Phần III: tô / bỏ tô từng ô bằng cách chạm lên ảnh (v1.14) ----------
  // res.p3c['s<si>_<q>'] = ký tự từng cột ('' = cột trống), để biết số nằm ở cột nào (chuỗi đáp án không giữ vị trí cột).
  function p3Key(b) { return 's' + b.s + '_' + b.q; }
  function shortOn(res, b, m) {
    var k = p3Key(b);
    if (res.p3c && res.p3c[k]) return res.p3c[k][b.col] === b.v;
    if (res.edited && res.edited[k]) { var v = res.ans && res.ans[b.s] ? res.ans[b.s][b.q] : null; return v != null && String(v)[b.col] === b.v; }
    return !!(m && m.on);
  }
  function shortCols(res, b, marks) {
    var k = p3Key(b), n = 0, i;
    (marks || []).forEach(function (m) { if (m.b && m.b.t === 'short' && m.b.s === b.s && m.b.q === b.q) n = Math.max(n, m.b.col + 1); });
    n = Math.max(n, 4);
    if (res.p3c && res.p3c[k]) return res.p3c[k].slice();
    var cols = []; for (i = 0; i < n; i++) cols.push('');
    var str = res.ans && res.ans[b.s] && res.ans[b.s][b.q] != null ? String(res.ans[b.s][b.q]) : '';
    if (!(res.edited && res.edited[k])) (marks || []).forEach(function (m) { var c = m.b; if (c && c.t === 'short' && c.s === b.s && c.q === b.q && m.on && !cols[c.col]) cols[c.col] = c.v; });
    if (cols.join('') !== str) { cols = cols.map(function () { return ''; }); if (str.length <= n && str !== '?') for (i = 0; i < str.length; i++) cols[i] = str[i]; }
    return cols;
  }
  // chạm vào một ô Phần III: tô ô đó (thay ô đang tô cùng cột) hoặc bỏ tô nếu đang tô
  function toggleShort(res, b, marks) {
    var k = p3Key(b), cols = shortCols(res, b, marks);
    cols[b.col] = cols[b.col] === b.v ? '' : b.v;
    res.p3c = res.p3c || {}; res.p3c[k] = cols;
    var str = cols.join('');
    res.ans[b.s][b.q] = str || null;
    res.edited = res.edited || {}; res.edited[k] = 1;
    if (res.sus) delete res.sus[k];
    if (str && !/^-?\d+(,\d+)?$/.test(str)) toast('Câu ' + (b.q + 1) + ' Phần III: “' + str + '” chưa phải số hợp lệ – chạm thêm / bỏ ô cho đúng');
    return str;
  }
  function resBubbleOn(res, b, m) {
    var a = res.ans && res.ans[b.s];
    if (b.t === 'mcq') { var v = a && a[b.q]; return !!v && v.indexOf(b.o) >= 0; }
    if (b.t === 'tf') { var t = a && a[b.q] && a[b.q][b.sub]; return !!t && t.indexOf(b.v) >= 0; }
    if (b.t === 'short') return shortOn(res, b, m);
    return !!(m && m.on);
  }
  function paintResMarks(c, marks, res, key) {
    (marks || []).forEach(function (m) {
      var b = m.b, color = markColor(b, resBubbleOn(res, b, m), key, res);
      if (!color) return;
      c.lineWidth = Math.max(2, m.r * 0.28); c.strokeStyle = color;
      c.beginPath(); c.arc(m.x, m.y, m.r * 1.2, 0, Math.PI * 2); c.stroke();
    });
  }
  function openReview(ex, T, ids, idx, onClose) {
    var el = $('#review');
    if (!el) { el = document.createElement('section'); el.id = 'review'; el.className = 'review'; document.body.appendChild(el); }
    var st = studentsOf(ex), cfg = Report.cfgOf(T, ex), cur = null, imgRec = null, base = null, token = 0;
    var shortSec = T.sections.map(function (s, i) { return s.type === 'short' && cfg[i].n ? i : -1; }).filter(function (i) { return i >= 0; });
    document.body.style.overflow = 'hidden';
    function resAt(i) { return (ex.results || []).filter(function (r) { return r.id === ids[i]; })[0]; }
    function close() { el.hidden = true; el.innerHTML = ''; document.body.style.overflow = ''; onClose && onClose(); }
    function go(i) {
      if (i < 0 || i >= ids.length) return;
      idx = i; cur = resAt(i); base = null; imgRec = null;
      if (!cur) { ids.splice(i, 1); if (!ids.length) return close(); return go(Math.min(i, ids.length - 1)); }
      var my = ++token;
      paint();
      getScanRec(cur.id).then(function (rec) {
        if (my !== token) return;
        if (!rec || !rec.img) { imgRec = false; paint(); return; }
        var im = new Image();
        im.onload = function () { if (my !== token) return; base = im; imgRec = rec; URL.revokeObjectURL(im.src); paint(); };
        im.onerror = function () { imgRec = false; paint(); };
        im.src = URL.createObjectURL(rec.img);
      });
    }
    function paint() {
      var res = cur, g = Report.grade(T, ex, res), s = Report.findStudent(st, res.sbd), key = g.noKey ? null : ex.keys[g.code];
      var warns = [];
      if (!res.sbd || /\?/.test(res.sbd)) warns.push('SBD chưa đọc rõ'); else if (st.length && !s) warns.push('SBD không có trong DS lớp');
      if (g.noKey) warns.push('chưa có đáp án mã ' + esc(res.made || '?'));
      var bl = g.noKey ? [] : blankTN(g); if (bl.length) warns.push('<b>' + blankText(bl) + '</b>');
      var nsus = Object.keys(res.sus || {}).length; if (nsus) warns.push(nsus + ' câu Phần III cần xem (ô vàng)');
      var same = sameSbd(ex, res); if (same.length) warns.push('<b>trùng SBD</b> với ' + same.length + ' bài khác (mã ' + same.map(function (x) { return esc(x.made || '?'); }).join(', ') + ') – nếu là HS khác hãy sửa SBD hoặc bấm 👤 để chọn HS');
      var tl = shortSec.map(function (si) {
        var h = '';
        for (var q = 0; q < cfg[si].n; q++) {
          var v = res.ans[si][q] == null ? '' : res.ans[si][q], kv = key && key[si] ? key[si][q] : null, ok = kv != null && kv !== '' && Report.shortEq(v, kv), sus = res.sus && res.sus['s' + si + '_' + q];
          h += '<label class="tl' + (sus ? ' sus' : (v === '' ? '' : (kv != null && kv !== '' ? (ok ? ' ok' : ' bad') : ''))) + '"><i>' + (q + 1) + '</i><input data-si="' + si + '" data-q="' + q + '" value="' + esc(v) + '" inputmode="decimal" autocomplete="off"><small class="tlk">' + (kv != null && kv !== '' ? 'ĐA ' + esc(String(kv).split(/[|;]/)[0]) : '&nbsp;') + '</small></label>';
        }
        return h;
      }).join('');
      el.innerHTML = '<div class="rv-top"><button class="icon-btn" id="rvX" aria-label="Đóng">&#10005;</button><button class="icon-btn" id="rvP"' + (idx ? '' : ' disabled') + '>&#8249;</button><div class="grow center"><b>Bài ' + (idx + 1) + ' / ' + ids.length + '</b><div class="small" style="opacity:.85">' + esc(ex.name) + '</div></div><button class="icon-btn" id="rvN"' + (idx < ids.length - 1 ? '' : ' disabled') + '>&#8250;</button></div>' +
        '<div class="rv-body">' +
        '<div class="rp-head"><div class="grow" style="min-width:0"><div class="rp-name">' + (s ? esc(s.ho + ' ' + s.ten) : esc(res.name || '') || '<span class="mut">(không rõ tên)</span>') + (s && s.lop ? ' <span class="small mut">· ' + esc(s.lop) + '</span>' : '') + '</div>' +
        '<div class="row" style="gap:6px;margin-top:3px"><span class="small mut">SBD</span><input class="in sm" id="rvSbd" value="' + esc(res.sbd) + '" inputmode="numeric" style="width:96px"><span class="small mut">Mã</span><input class="in sm" id="rvMade" value="' + esc(res.made) + '" style="width:54px">' + (st.length ? '<button class="btn sm" id="rvPick" title="Chọn học sinh trong danh sách">&#128100;</button>' : '') +
        '<button class="btn sm' + (res.chk === 'flag' ? ' danger' : '') + '" id="rvFlag" title="Đánh dấu cần xem lại">&#128681;</button>' +
        '<button class="btn sm' + (res.chk === 'ok' ? ' pri' : '') + '" id="rvOk" title="Đã kiểm tra xong – bỏ khỏi danh sách cần xem lại">&#10003; Đã xem</button></div></div>' +
        '<div class="right"><div class="score-big">' + (g.noKey ? '—' : fmt(g.score)) + '</div><div class="small mut">' + (g.noKey ? '' : g.parts.map(function (p) { return p.ok + '/' + p.tot; }).join(' · ')) + '</div></div></div>' +
        (warns.length ? '<div class="rp-warn">⚠ ' + warns.join(' · ') + '</div>' : '') +
        '<div class="rp-img" id="rvImg">' + (imgRec === false ? '<div class="small mut center">Không có ảnh phiếu (bài nhập tay, máy chấm bài chưa gửi ảnh lên tài khoản, hoặc ảnh đã xoá).<br>Vẫn sửa được bằng nút “Sửa chi tiết”.</div>' : (imgRec ? '' : '<div class="small mut">Đang mở ảnh…</div>')) + '</div>' +
        (tl ? '<div class="rp-tl"><b>P.III</b>' + tl + '</div>' : '') +
        '<div class="rp-act"><button class="btn sm danger" id="rvDel">Xoá</button><button class="btn sm" id="rvEdit">Sửa chi tiết</button><span class="grow"></span><button class="btn sm" id="rvPrev2"' + (idx ? '' : ' disabled') + '>‹ Trước</button><button class="btn sm pri" id="rvNext2"' + (idx < ids.length - 1 ? '' : ' disabled') + '>Sau ›</button></div>' +
        '</div>';
      el.hidden = false;
      if (imgRec && base) {
        var cv = document.createElement('canvas'); cv.width = base.naturalWidth; cv.height = base.naturalHeight;
        var c = cv.getContext('2d'); c.drawImage(base, 0, 0); paintResMarks(c, imgRec.marks, res, key);
        $('#rvImg').appendChild(cv);
        cv.onclick = function (e) {
          var rc = cv.getBoundingClientRect(), x = (e.clientX - rc.left) * cv.width / rc.width, y = (e.clientY - rc.top) * cv.height / rc.height, best = null, bd = 1e9;
          imgRec.marks.forEach(function (m) { var d = Math.hypot(m.x - x, m.y - y); if (d < bd) { bd = d; best = m; } });
          if (!best || bd > best.r * 1.8) return;
          var b = best.b, a = res.ans[b.s];
          if (b.t === 'mcq') a[b.q] = a[b.q] === b.o ? null : b.o;
          else if (b.t === 'tf') { a[b.q] = (a[b.q] || [null, null, null, null]).slice(); a[b.q][b.sub] = a[b.q][b.sub] === b.v ? null : b.v; }
          else if (b.t === 'short') toggleShort(res, b, imgRec.marks);
          else { toast('Sửa SBD / mã đề ở ô phía trên'); return; }
          save(); paint();
        };
        // vuốt ngang để chuyển bài
        var sx = null, sy = null;
        cv.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
        cv.addEventListener('touchend', function (e) { if (sx == null) return; var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null; if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) go(idx + (dx < 0 ? 1 : -1)); }, { passive: true });
      }
      $('#rvX').onclick = close;
      $('#rvP').onclick = $('#rvPrev2').onclick = function () { go(idx - 1); };
      $('#rvN').onclick = $('#rvNext2').onclick = function () { go(idx + 1); };
      $('#rvSbd').onchange = function () { res.sbd = this.value.trim(); save(); paint(); toast('Đã sửa SBD'); };
      if ($('#rvPick')) $('#rvPick').onclick = function () { pickStudent(ex, function (sbd) { res.sbd = sbd; save(); paint(); toast('Đã gán SBD ' + sbd); }); };
      $('#rvFlag').onclick = function () { if (res.chk === 'flag') delete res.chk; else res.chk = 'flag'; save(); paint(); toast(res.chk ? 'Đã đánh dấu cần xem lại' : 'Đã bỏ đánh dấu'); };
      $('#rvOk').onclick = function () { if (res.chk === 'ok') { delete res.chk; save(); paint(); return; } res.chk = 'ok'; save(); toast('Đã xem xong bài SBD ' + (res.sbd || '?')); if (idx < ids.length - 1) go(idx + 1); else paint(); };
      $('#rvMade').onchange = function () { res.made = this.value.trim().toUpperCase(); save(); paint(); };
      $$('.rp-tl input', el).forEach(function (inp) {
        inp.onchange = function () {
          var si = +inp.dataset.si, q = +inp.dataset.q, v = inp.value.trim().replace('.', ',');
          res.ans[si][q] = v || null; res.edited = res.edited || {}; res.edited['s' + si + '_' + q] = 1; if (res.p3c) delete res.p3c['s' + si + '_' + q];
          if (res.sus) delete res.sus['s' + si + '_' + q];
          save(); paint();
        };
      });
      $('#rvDel').onclick = function () {
        confirmBox('Xoá bài của SBD ' + esc(res.sbd || '?') + '?', 'Xoá', true).then(function (ok) {
          if (!ok) return; ex.results = ex.results.filter(function (x) { return x !== res; }); IDB.del(res.id); save();
          ids.splice(idx, 1); if (!ids.length) close(); else go(Math.min(idx, ids.length - 1));
        });
      };
      $('#rvEdit').onclick = function () { editResult(ex, T, res, function () { cur = resAt(idx) || cur; paint(); }); };
    }
    go(idx);
  }

  function emptyAns(T) { return T.sections.map(function (s) { var a = []; for (var i = 0; i < s.n; i++) a.push(s.type === 'tf' ? [null, null, null, null] : null); return a; }); }

  function editResult(ex, T, r, done, isNew) {
    var st = studentsOf(ex), cfg = Report.cfgOf(T, ex);
    var tmp = JSON.parse(JSON.stringify(r));
    function draw(box) {
      var g = Report.grade(T, ex, tmp), s = Report.findStudent(st, tmp.sbd);
      var html = '<div class="row"><h2 class="grow" style="margin:0">' + (isNew ? 'Nhập bài' : 'Chi tiết bài làm') + '</h2><div class="score-big">' + (g.noKey ? '—' : fmt(g.score)) + '</div></div>' +
        '<div class="grid3"><div><label class="f">SBD</label><input class="in" id="eSbd" value="' + esc(tmp.sbd) + '" inputmode="numeric"></div>' +
        '<div><label class="f">Mã đề</label><input class="in" id="eMade" value="' + esc(tmp.made) + '"></div>' +
        '<div><label class="f">Họ tên</label><input class="in" id="eName" value="' + esc(s ? (s.ho + ' ' + s.ten) : (tmp.name || '')) + '"' + (s ? ' disabled' : '') + '></div></div>' +
        (g.noKey ? '<div class="warn small" style="margin-top:6px">Chưa có đáp án cho mã đề này.</div>' : '<div class="small mut" style="margin-top:6px">' + g.parts.map(function (p, i) { return (T.sections.length > 1 ? 'Phần ' + (i + 1) + ': ' : '') + fmt(p.score) + 'đ (' + p.ok + '/' + p.tot + ')'; }).join(' · ') + '</div>');
      html += '<div class="tbwrap" style="margin-top:8px"><table class="tb ans-table"><thead><tr><th>Câu</th><th>Bài làm</th><th>Đáp án</th><th></th></tr></thead><tbody>';
      g.items.forEach(function (it, idx) {
        if (it.type === 'tfq') return;
        var lab = (T.sections.length > 1 ? ['I', 'II', 'III'][it.s] + '.' : '') + (it.type === 'short' ? 'TL' : '') + (it.q + 1) + (it.sub != null ? 'abcd'[it.sub] : '');
        var ctl;
        if (it.type === 'mcq') ctl = '<select data-k="' + it.s + ',' + it.q + '">' + ['', 'A', 'B', 'C', 'D'].concat(T.sections[it.s].k > 4 ? ['E', 'F'].slice(0, T.sections[it.s].k - 4) : []).map(function (o) { return '<option' + (o === (it.stu || '') ? ' selected' : '') + ' value="' + o + '">' + (o || '–') + '</option>'; }).join('') + (it.stu && it.stu.length > 1 ? '<option selected value="' + it.stu + '">' + it.stu + '</option>' : '') + '</select>';
        else if (it.type === 'tf') ctl = '<select data-k="' + it.s + ',' + it.q + ',' + it.sub + '">' + [['', '–'], ['D', 'Đ'], ['S', 'S']].map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === (it.stu || '') ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + (it.stu && it.stu.length > 1 ? '<option selected value="' + it.stu + '">Đ+S</option>' : '') + '</select>';
        else ctl = '<input data-k="' + it.s + ',' + it.q + '" value="' + esc(it.stu || '') + '">';
        html += '<tr class="' + (it.has ? (it.ok ? 'right' : 'wrong') : '') + '"><td>' + lab + '</td><td class="a">' + ctl + '</td><td class="a">' + esc(showAns(it.type, it.key)) + '</td><td>' + (it.has ? (it.ok ? '<span class="ok">✔</span>' : '<span class="bad">✘</span>') : '') + '</td></tr>';
      });
      html += '</tbody></table></div>' + (isNew ? '' : '<div id="eImg" style="margin-top:10px"></div>') + '<div class="row" style="margin-top:12px"><button class="btn pri grow" id="eSave">Lưu</button><button class="btn" data-close>Đóng</button>' + (isNew ? '' : '<button class="btn danger" id="eDel">Xoá bài</button>') + '</div>';
      box.innerHTML = html;
      $$('[data-close]', box).forEach(function (b) { b.onclick = function () { $('#modal').hidden = true; }; });
      if ($('#eImg', box)) loadScanImage(r.id, g.noKey ? null : ex.keys[g.code], r).then(function (cv) {
        var holder = $('#eImg', box); if (!holder) return;
        if (!cv) { holder.innerHTML = '<div class="small mut">Không có ảnh phiếu (bài nhập tay, máy chấm chưa gửi ảnh lên tài khoản, hoặc ảnh đã xoá).</div>'; return; }
        cv.style.width = '100%'; cv.style.borderRadius = '8px'; cv.style.border = '1px solid #e5e7eb';
        holder.innerHTML = '<div class="small mut" style="margin-bottom:4px">Ảnh phiếu đã chấm · Xanh lá: đúng · Đỏ: sai · Xanh dương: đáp án đúng</div>'; holder.appendChild(cv);
      });
      $$('[data-k]', box).forEach(function (el) {
        el.onchange = function () {
          var k = el.dataset.k.split(',').map(Number), v = el.value.trim() || null;
          if (k.length === 3) tmp.ans[k[0]][k[1]][k[2]] = v; else tmp.ans[k[0]][k[1]] = v;
          draw(box);
        };
      });
      $('#eSbd', box).onchange = function () { tmp.sbd = this.value.trim(); draw(box); };
      $('#eMade', box).onchange = function () { tmp.made = this.value.trim().toUpperCase(); draw(box); };
      $('#eName', box).onchange = function () { tmp.name = this.value.trim(); };
      $('#eSave', box).onclick = function () {
        tmp.name = $('#eName', box).disabled ? '' : $('#eName', box).value.trim();
        var dup = (ex.results || []).filter(function (x) { return x.id !== tmp.id && tmp.sbd && Report.sbdKey(x.sbd) === Report.sbdKey(tmp.sbd); })[0];
        var commit = function () {
          if (dup) { ex.results = ex.results.filter(function (x) { return x !== dup; }); IDB.del(dup.id); }
          var i = ex.results.indexOf(r);
          if (i >= 0) ex.results[i] = tmp; else ex.results.push(tmp);
          save(); $('#modal').hidden = true; toast('Đã lưu'); done && done();
        };
        if (dup) { dup = null; toast('Lưu ý: SBD ' + tmp.sbd + ' còn bài khác – giữ cả hai', 3500); }
        commit();
      };
      if (!isNew) $('#eDel', box).onclick = function () {
        confirmBox('Xoá bài của SBD ' + esc(r.sbd) + '?', 'Xoá', true).then(function (ok) {
          if (!ok) return; ex.results = ex.results.filter(function (x) { return x !== r; }); IDB.del(r.id); save(); done && done();
        });
      };
    }
    modal('', function (box) { draw(box); });
  }

  // ----- Thống kê -----
  // Biểu đồ cột xếp loại (số học sinh + tỉ lệ trên đầu cột)
  var BAND_COLORS = ['#15803d', '#0f766e', '#2563eb', '#d97706', '#dc2626'];
  function bandChart(counts, total) {
    var W = 520, H = 250, top = 34, bottom = 46, left = 34, right = 10, ch = H - top - bottom;
    var mx = Math.max.apply(null, counts) || 1, step = mx <= 5 ? 1 : mx <= 12 ? 2 : mx <= 30 ? 5 : mx <= 60 ? 10 : 20, ymax = Math.ceil(mx / step) * step;
    var bw = (W - left - right) / counts.length, o = [];
    o.push('<svg class="bchart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Biểu đồ xếp loại">');
    for (var t = 0; t <= ymax; t += step) {
      var y = top + ch - ch * t / ymax;
      o.push('<line x1="' + left + '" x2="' + (W - right) + '" y1="' + y + '" y2="' + y + '" stroke="' + (t ? '#e5e7eb' : '#9ca3af') + '"/><text x="' + (left - 6) + '" y="' + (y + 4) + '" text-anchor="end" font-size="11" fill="#6b7280">' + t + '</text>');
    }
    Report.BANDS.forEach(function (b, i) {
      var n = counts[i], h = ch * n / ymax, x = left + i * bw + bw * 0.18, w = bw * 0.64, y = top + ch - h;
      var pct = total ? Math.round(n * 100 / total) : 0;
      if (n) o.push('<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="4" fill="' + BAND_COLORS[i] + '"/>');
      o.push('<text x="' + (x + w / 2) + '" y="' + (y - 16) + '" text-anchor="middle" font-size="15" font-weight="700" fill="#111827">' + n + '</text>');
      o.push('<text x="' + (x + w / 2) + '" y="' + (y - 3) + '" text-anchor="middle" font-size="11" fill="#6b7280">' + pct + '%</text>');
      o.push('<text x="' + (x + w / 2) + '" y="' + (H - bottom + 18) + '" text-anchor="middle" font-size="13" font-weight="600" fill="#111827">' + esc(b.name) + '</text>');
      o.push('<text x="' + (x + w / 2) + '" y="' + (H - bottom + 34) + '" text-anchor="middle" font-size="11" fill="#6b7280">' + esc(b.range) + '</text>');
    });
    o.push('</svg>');
    return o.join('');
  }
  function tabStats(ex, T, body) {
    var graded = (ex.results || []).map(function (r) { return Report.grade(T, ex, r); }).filter(function (g) { return !g.noKey; }).map(function (g) { return Report.baseView(T, ex, g); });
    var cfg = Report.cfgOf(T, ex), max = Report.maxScore(cfg);
    if (!graded.length) { body.innerHTML = '<div class="empty">Chưa có bài chấm (hoặc chưa có đáp án).</div>'; return; }
    var sheets = Report.statsSheets(T, examForReport(ex), classesOf(ex), { byScore: tabStats.sort === 'score' }).filter(function (x) { return x.kind && x.kind !== 'map'; });
    var views = [{ id: 'sum', label: 'Tổng quan' }].concat(sheets.map(function (sh, i) {
      return { id: 's' + i, label: sh.kind === 'class' ? (sh.name === 'CHUNG' ? 'Cả khối' : 'Bảng điểm ' + (sh.name === 'THỐNG KÊ' ? '' : sh.name)) : sh.kind === 'rank' ? 'Xếp hạng lớp' : sh.kind === 'grade' ? 'Xếp loại' : 'Câu sai', sh: sh };
    }));
    var cur = views.filter(function (v) { return v.id === tabStats.view; })[0] || views[0];
    var html = '<div class="chips hscroll" style="margin-bottom:10px">' + views.map(function (v) { return '<button class="chip' + (v === cur ? ' on' : '') + '" data-v="' + v.id + '">' + esc(v.label) + '</button>'; }).join('') + '</div>';
    // v1.20: bảng điểm có 2 cách xếp; ảnh, bản in và Excel tải từ đây theo đúng cách đang xem
    var isCls = !!cur.sh && cur.sh.kind === 'class', byScore = isCls && tabStats.sort === 'score';
    if (cur.id !== 'sum') {
      body.innerHTML = html + '<div class="card" style="padding:8px"><div class="row" style="margin-bottom:6px"><b class="grow small">' + esc(sheetTitle(cur.sh)) + '</b></div>' +
        (isCls ? '<div class="chips" style="margin-bottom:8px"><button class="chip' + (byScore ? '' : ' on') + '" data-sort="stt">Theo danh sách</button><button class="chip' + (byScore ? ' on' : '') + '" data-sort="score">Điểm cao → thấp</button></div>' : '') + '<div class="row" style="margin-bottom:8px;gap:6px;flex-wrap:wrap"><button class="btn sm" id="shCopy">&#128203; Copy ảnh</button><button class="btn sm pri" id="shImg">&#128247; Lưu ảnh / Chia sẻ</button><button class="btn sm" id="shPrint">&#128424; In</button></div>' + sheetHtml(cur.sh) +
        '<div class="small mut" style="margin-top:6px">Vuốt ngang để xem hết các câu. Ô trắng: đúng · ô đỏ: sai (ghi đáp án học sinh tô), “-” là không tô · tiêu đề câu màu đỏ: có bài bỏ trống, nên xem lại · cột CÂU: điểm câu Đúng/Sai (dòng thống kê: điểm TB của lớp). Điểm đỏ: dưới 5 hoặc 5 bạn thấp nhất · xanh: từ 8 hoặc 5 bạn cao nhất.</div></div>' +
        '<div class="grid2"><button class="btn block" id="xls2">&#128202; Tải Excel</button><button class="btn block" id="csv2">&#128190; Tải CSV</button></div>';
      $('#shCopy').onclick = function () { copySheetPng(cur.sh, this); };
      $('#shPrint').onclick = function () { var b = this; b.disabled = true; setTimeout(function () { printSheetTable(cur.sh); b.disabled = false; }, 30); };
      $('#shImg').onclick = function () {
        var b = this; b.disabled = true; b.textContent = 'Đang tạo ảnh…';
        setTimeout(function () { sheetPng(cur.sh, function (blob) { b.disabled = false; b.innerHTML = '&#128247; Lưu ảnh / Chia sẻ'; shareOrDownload(blob, safeName(ex.name + '_' + cur.label + (byScore ? '_theo diem' : '')) + '.png', ex.name); }); }, 30);
      };
    } else {
      var sc = graded.map(function (g) { return g.score; });
      var avg = sc.reduce(function (a, b) { return a + b; }, 0) / sc.length;
      var counts = Report.bandCounts(sc, max);
      var gradeSh = sheets.filter(function (x) { return x.kind === 'grade'; })[0];
      var stat = {};
      graded.forEach(function (g) {
        g.items.forEach(function (it) {
          if (it.type === 'tfq' || !it.has) return;
          var k = it.s + '|' + it.q + '|' + (it.sub == null ? '' : it.sub);
          var o = stat[k] = stat[k] || { it: it, n: 0, w: 0 };
          o.n++; if (!it.ok) o.w++;
        });
      });
      var arr = Object.keys(stat).map(function (k) { return stat[k]; }).sort(function (a, b) { return b.w / b.n - a.w / a.n; });
      var lab = function (it) { return (T.sections.length > 1 ? ['I', 'II', 'III'][it.s] + '.' : 'Câu ') + (it.type === 'short' ? 'TL' : '') + (it.q + 1) + (it.sub != null ? 'abcd'[it.sub] : ''); };
      body.innerHTML = html + '<div class="card"><div class="stat"><div><b>' + sc.length + '</b>bài</div><div><b>' + fmt(avg) + '</b>trung bình</div><div><b>' + fmt(Math.max.apply(null, sc)) + '</b>cao nhất</div><div><b>' + fmt(Math.min.apply(null, sc)) + '</b>thấp nhất</div></div>' +
        '<h3>Xếp loại' + (max !== 10 ? ' (quy về thang 10)' : '') + '</h3>' + bandChart(counts, sc.length) +
        '</div>' + (classesOf(ex).length > 1 && gradeSh ? '<div class="card" style="padding:8px"><h2 style="margin:4px 4px 8px">Xếp loại theo lớp</h2>' + sheetHtml(gradeSh) + '</div>' : '') + '<div class="card"><h2>Câu sai nhiều nhất' + (Object.keys(ex.keys || {}).length > 1 ? ' <span class="small mut">(theo đề gốc ' + esc(ex.baseCode || '') + ')</span>' : '') + '</h2>' + arr.slice(0, 40).map(function (o) {
          var p = Math.round(o.w * 100 / o.n);
          return '<div class="row small" style="margin:4px 0"><span style="width:60px">' + lab(o.it) + '</span><div class="bar red grow"><i style="width:' + p + '%"></i></div><span style="width:80px" class="right">' + o.w + '/' + o.n + ' (' + p + '%)</span></div>';
        }).join('') + '</div>' +
        '<div class="grid2"><button class="btn pri block" id="xls2">&#128202; Tải Excel thống kê</button><button class="btn block" id="csv2">&#128190; Tải CSV (ZipGrade)</button></div>';
    }
    $$('[data-v]', body).forEach(function (b) { b.onclick = function () { tabStats.view = b.dataset.v; tabStats(ex, T, body); }; });
    $$('[data-sort]', body).forEach(function (b) { b.onclick = function () { tabStats.sort = b.dataset.sort; tabStats(ex, T, body); }; });
    $('#xls2').onclick = function () { exportXlsx(ex, T, byScore); };
    $('#csv2').onclick = function () { exportCsv(ex, T); };
  }

  // ---------- In phiếu ----------
  function printSheet(T, opts) {
    if (T.pdf) { window.open(T.pdf, '_blank'); return; } // v1.17: phiếu chuẩn Bộ in thẳng từ file PDF gốc
    var pa = $('#printArea');
    pa.innerHTML = '<div class="page">' + Templates.renderSVG(T, opts || {}) + '</div>';
    setTimeout(function () { window.print(); }, 100);
  }

  // ---------- Lớp ----------
  function viewClasses() {
    setTop('Danh sách lớp', null);
    $('#view').innerHTML = '<button class="btn pri big block" id="cNew" style="margin-bottom:10px">+ Thêm lớp</button>' +
      '<div class="card"><b>Danh sách học sinh từ file</b><div class="small mut" style="margin:4px 0 8px">Tải file mẫu, điền vào bằng Excel / Google Sheets (cột STT, SBD, HỌ, TÊN, LỚP), lưu lại rồi tải lên. Một file có thể chứa nhiều lớp – app tự tạo lớp theo cột LỚP.</div>' +
      '<div class="grid2"><button class="btn block" id="cTpl">&#11015; Tải file mẫu</button><label class="btn block">&#11014; Tải lên danh sách<input type="file" id="cUp" accept=".csv,.xlsx,.txt" hidden></label></div></div>' +
      (D.classes.map(function (c) { return '<a class="list-item" href="#/class/' + c.id + '"><div class="grow t">' + esc(c.name) + '</div><span class="badge gray">' + c.students.length + ' HS</span></a>'; }).join('') || '<div class="empty">Chưa có lớp nào.</div>');
    $('#cTpl').onclick = function () { rosterTemplate(null); };
    $('#cUp').onchange = function (e) { var f = e.target.files[0]; e.target.value = ''; if (f) readRosterFile(f).then(function (list) { importMany(list, null); }).catch(function (err) { toast(err.message); }); };
    $('#cNew').onclick = function () {
      promptBox('Tên lớp (VD: 12E6)', '').then(function (n) {
        if (!n) return; var c = { id: uid(), name: n, students: [] }; D.classes.push(c); save(); location.hash = '#/class/' + c.id;
      });
    };
  }
  function viewClass(c) {
    setTop('Lớp ' + c.name, '#/classes');
    $('#view').innerHTML = '<div class="card"><div class="row"><b class="grow">' + c.students.length + ' học sinh</b><button class="btn sm" id="cTpl1" title="Tải file danh sách">&#11015; Tải file</button><button class="btn sm" id="cImp">&#11014; Nhập danh sách</button><button class="btn sm" id="cAddS">+ Thêm</button></div>' +
      '<div class="tbwrap" style="margin-top:8px"><table class="tb"><thead><tr><th>STT</th><th>SBD</th><th>Họ</th><th>Tên</th></tr></thead><tbody>' +
      c.students.map(function (s, i) { return '<tr class="click" data-i="' + i + '"><td>' + (i + 1) + '</td><td>' + esc(s.sbd) + '</td><td>' + esc(s.ho) + '</td><td><b>' + esc(s.ten) + '</b></td></tr>'; }).join('') +
      '</tbody></table></div>' + (c.students.length ? '' : '<div class="empty">Bấm “Nhập danh sách” để dán từ Excel hoặc chọn file .xlsx (cột STT, SBD, HỌ, TÊN).</div>') + '</div>' +
      '<div class="row"><button class="btn" id="cRen">Đổi tên lớp</button><button class="btn danger" id="cDel">Xoá lớp</button></div>';
    $('#cImp').onclick = function () { importStudents(c); };
    $('#cTpl1').onclick = function () { rosterTemplate(c); };
    $('#cAddS').onclick = function () { editStudent(c, null); };
    $$('tr.click').forEach(function (tr) { tr.onclick = function () { editStudent(c, +tr.dataset.i); }; });
    $('#cRen').onclick = function () { promptBox('Tên lớp', c.name).then(function (n) { if (n) { c.name = n; save(); render(); } }); };
    $('#cDel').onclick = function () { confirmBox('Xoá lớp ' + esc(c.name) + '? (Bài đã chấm vẫn giữ.)', 'Xoá', true).then(function (ok) { if (ok) { D.classes = D.classes.filter(function (x) { return x !== c; }); save(); location.hash = '#/classes'; } }); };
  }
  function editStudent(c, i) {
    var s = i == null ? { sbd: '', ho: '', ten: '' } : c.students[i];
    modal('<h2 style="margin-top:0">' + (i == null ? 'Thêm học sinh' : 'Sửa học sinh') + '</h2><label class="f">SBD / số thứ tự</label><input class="in" id="sS" value="' + esc(s.sbd) + '" inputmode="numeric"><div class="grid2"><div><label class="f">Họ và đệm</label><input class="in" id="sH" value="' + esc(s.ho) + '"></div><div><label class="f">Tên</label><input class="in" id="sT" value="' + esc(s.ten) + '"></div></div>' +
      '<div class="row" style="margin-top:12px"><button class="btn pri grow" id="sOk">Lưu</button><button class="btn" data-close>Huỷ</button>' + (i == null ? '' : '<button class="btn danger" id="sDel">Xoá</button>') + '</div>', function (box, close) {
        $('#sOk', box).onclick = function () {
          var o = { sbd: $('#sS', box).value.trim(), ho: $('#sH', box).value.trim(), ten: $('#sT', box).value.trim() };
          if (!o.ten) { toast('Nhập tên'); return; }
          if (i == null) c.students.push(o); else c.students[i] = Object.assign(c.students[i], o);
          save(); close(); render();
        };
        if (i != null) $('#sDel', box).onclick = function () { c.students.splice(i, 1); save(); close(); render(); };
      });
  }
  function parseRoster(rows) {
    rows = rows.filter(function (r) { return r && r.some(function (x) { return String(x == null ? '' : x).trim() !== ''; }); }).map(function (r) { return r.map(function (x) { return x == null ? '' : String(x).trim(); }); });
    if (!rows.length) return [];
    var hi = -1, map = {};
    for (var i = 0; i < Math.min(5, rows.length); i++) {
      var up = rows[i].map(function (x) { return x.toUpperCase(); });
      if (up.some(function (x) { return /SBD|SỐ BÁO DANH|STUDENTID/.test(x); }) || up.some(function (x) { return /^TÊN$|HỌ VÀ TÊN|HỌ TÊN/.test(x); })) {
        hi = i;
        up.forEach(function (x, j) {
          if (/SBD|SỐ BÁO DANH|STUDENTID/.test(x)) map.sbd = j;
          else if (/^HỌ VÀ TÊN$|^HỌ TÊN$|^HỌ VÀ TÊN HỌC SINH$/.test(x)) map.full = j;
          else if (/^HỌ|FIRSTNAME|HỌ ĐỆM|HỌ VÀ ĐỆM/.test(x)) map.ho = j;
          else if (/^TÊN|LASTNAME/.test(x)) map.ten = j;
          else if (/^STT$/.test(x)) map.stt = j;
          else if (/^LỚP/.test(x)) map.lop = j;
        });
        break;
      }
    }
    var data = rows.slice(hi + 1), out = [];
    data.forEach(function (r, k) {
      var o;
      if (hi >= 0 && (map.ten != null || map.full != null)) {
        if (map.full != null && map.ten == null) { var sp = Report.splitName(r[map.full]); o = { ho: sp.ho, ten: sp.ten }; }
        else o = { ho: map.ho != null ? r[map.ho] : '', ten: r[map.ten] };
        o.sbd = map.sbd != null ? r[map.sbd] : (map.stt != null ? r[map.stt] : String(k + 1));
        if (map.lop != null) o.lop = r[map.lop] || '';
      } else {
        var cells = r.filter(function (x) { return x !== ''; });
        var nums = []; while (cells.length && /^\d+$/.test(cells[0])) nums.push(cells.shift());
        var name = cells.join(' ');
        var sp2 = cells.length >= 2 ? { ho: cells.slice(0, -1).join(' '), ten: cells[cells.length - 1] } : Report.splitName(name);
        o = { ho: sp2.ho, ten: sp2.ten, sbd: nums.length ? nums[nums.length - 1] : String(k + 1) };
      }
      if (o.ten) out.push(o);
    });
    return out;
  }
  function cleanStu(st) { return { sbd: String(st.sbd == null ? '' : st.sbd).trim(), ho: String(st.ho || '').trim(), ten: String(st.ten || '').trim() }; }
  // Đọc CSV có dấu ngoặc kép, tự nhận dấu phân cách , ; hoặc Tab
  function parseCSV(text) {
    text = String(text || '').replace(/^﻿/, '');
    var first = text.split(/\r?\n/).filter(function (l) { return !/^sep=/i.test(l); })[0] || '';
    if (/^sep=(.)/i.test(text)) { var sp = text.match(/^sep=(.)/i)[1]; text = text.replace(/^sep=.\r?\n/i, ''); first = null; }
    var cnt = function (ch) { return (first || '').split(ch).length - 1; };
    var d = first == null ? sp : ['\t', ';', ','].sort(function (a, b) { return cnt(b) - cnt(a); })[0];
    if (first != null && !cnt(d)) d = ',';
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; continue; }
      if (ch === '"' && cur === '') q = true;
      else if (ch === d) { row.push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); rows.push(row); row = []; cur = ''; }
      else cur += ch;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }
  function readRosterFile(f) {
    return new Promise(function (res, rej) {
      var rd = new FileReader();
      rd.onerror = function () { rej(new Error('Không đọc được file')); };
      if (/\.xlsx$/i.test(f.name)) {
        rd.onload = function () {
          XLSX.read(rd.result).then(function (sheets) {
            var sh = sheets.filter(function (s) { return /DS|LOP|LỚP|DANH/i.test(s.name); })[0] || sheets[0];
            var list = parseRoster(sh.rows.filter(Boolean));
            if (!list.length) rej(new Error('Không đọc được học sinh trong file')); else res(list);
          }).catch(function (err) { rej(new Error('Lỗi đọc file: ' + err.message)); });
        };
        rd.readAsArrayBuffer(f);
      } else {
        rd.onload = function () {
          var list = parseRoster(parseCSV(rd.result));
          if (!list.length) rej(new Error('Không đọc được học sinh trong file')); else res(list);
        };
        rd.readAsText(f, 'utf-8');
      }
    });
  }
  // File mẫu danh sách: có sẵn học sinh của lớp (nếu có), hoặc vài dòng ví dụ
  function rosterTemplate(c) {
    var src = c ? [c] : D.classes.filter(function (x) { return x.students.length; });
    var rows = [['STT', 'SBD', 'HỌ', 'TÊN', 'LỚP']], n = 0;
    src.forEach(function (cl) { cl.students.forEach(function (st) { rows.push([++n, st.sbd, st.ho, st.ten, cl.name]); }); });
    if (!n) {
      var lop = c ? c.name : '12E6';
      rows.push([1, '3601', 'Nguyễn Văn', 'An', lop], [2, '3602', 'Trần Thị', 'Bình', lop], [3, '3603', 'Lê Hoàng', 'Cường', lop]);
    }
    var name = 'DanhSach_' + (c ? safeName(c.name) : (n ? 'CacLop' : 'Mau'));
    modal('<h2 style="margin-top:0">Tải file danh sách</h2><p class="small mut" style="margin-top:0">' + (n ? 'File có sẵn ' + n + ' học sinh' + (c ? '' : ' của ' + src.length + ' lớp') + '. Sửa / bổ sung rồi tải lên lại.' : 'File mẫu có 3 dòng ví dụ – xoá đi và điền học sinh của bạn.') +
      '<br>Giữ nguyên dòng tiêu đề <b>STT, SBD, HỌ, TÊN, LỚP</b>. SBD là số học sinh tô trên phiếu.</p>' +
      '<button class="btn pri block" id="tCsv">&#11015; File CSV (.csv)</button><button class="btn block" id="tXls" style="margin-top:8px">&#11015; File Excel (.xlsx)</button>' +
      '<div class="small mut" style="margin-top:8px">Nếu mở CSV bằng Excel bị dồn vào một cột hoặc lỗi dấu tiếng Việt, hãy dùng file .xlsx.</div>' +
      '<div class="row" style="justify-content:flex-end;margin-top:10px"><button class="btn" data-close>Đóng</button></div>', function (box, close) {
        $('#tCsv', box).onclick = function () { download(new Blob([Report.toCSV(rows)], { type: 'text/csv;charset=utf-8' }), name + '.csv'); close(); };
        $('#tXls', box).onclick = function () {
          var sh = [{ name: 'DS_LOP', rows: rows.map(function (r, i) { return r.map(function (v) { return i ? { v: v, s: 'l' } : { v: v, s: 'h' }; }); }), cols: [5, 9, 22, 10, 8], freeze: { r: 1, c: 0 } }];
          download(XLSX.write(sh), name + '.xlsx'); close();
        };
      });
  }
  // Nhập file có nhiều lớp (cột LỚP): tự tạo lớp chưa có, thay danh sách lớp đã có
  function importMany(list, fallback) {
    var groups = {}, order = [];
    list.forEach(function (st) {
      var k = String(st.lop || '').trim() || (fallback ? fallback.name : '');
      if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(cleanStu(st));
    });
    var go = function (fallbackName) {
      if (groups[''] && fallbackName) { groups[fallbackName] = (groups[fallbackName] || []).concat(groups['']); if (order.indexOf(fallbackName) < 0) order.push(fallbackName); delete groups['']; order = order.filter(function (x) { return x; }); }
      var findC = function (n) { return D.classes.filter(function (c) { return c.name.toLowerCase() === n.toLowerCase(); })[0]; };
      var news = order.filter(function (n) { return !findC(n); }), olds = order.filter(function (n) { return findC(n); });
      confirmBox('Đọc được <b>' + list.length + '</b> học sinh của <b>' + order.length + '</b> lớp: ' + order.map(function (n) { return esc(n) + ' (' + groups[n].length + ')'; }).join(', ') + '.' +
        (news.length ? '<br>Tạo lớp mới: <b>' + news.map(esc).join(', ') + '</b>.' : '') + (olds.length ? '<br>Thay danh sách của lớp đã có: <b>' + olds.map(esc).join(', ') + '</b>.' : ''), 'Nhập').then(function (ok) {
        if (!ok) return;
        order.forEach(function (n) { var c = findC(n); if (c) c.students = groups[n]; else D.classes.push({ id: uid(), name: n, students: groups[n] }); });
        save(); toast('Đã nhập ' + list.length + ' học sinh'); location.hash = '#/classes'; render();
      });
    };
    if (groups[''] && !fallback) promptBox('Một số dòng chưa ghi LỚP. Nhập tên lớp cho các học sinh này', '').then(function (n) { if (n) go(n); });
    else go(fallback ? fallback.name : null);
  }
  function importStudents(c) {
    modal('<h2 style="margin-top:0">Nhập danh sách lớp ' + esc(c.name) + '</h2>' +
      '<p class="small mut" style="margin-top:0">Chọn file Excel (.xlsx) hoặc dán từ Excel. Nhận các cột <b>STT, SBD, HỌ, TÊN</b> (giống sheet DS_LOP), hoặc “SBD – Họ và tên”.</p>' +
      '<div class="grid2"><button class="btn block" id="iTpl">&#11015; Tải file mẫu</button><label class="btn block">&#128193; Chọn file .csv / .xlsx<input type="file" id="iFile" accept=".xlsx,.csv,.txt" hidden></label></div>' +
      '<label class="f">Hoặc dán vào đây</label><textarea class="in" id="iTxt" rows="7" placeholder="3601	Hà Tống Gia	Anh&#10;3602	Lý Thùy	Anh"></textarea>' +
      '<div id="iPrev" class="small mut" style="margin-top:6px"></div>' +
      '<label class="chk small" style="margin-top:8px"><input type="checkbox" id="iRep" checked> Thay toàn bộ danh sách cũ</label>' +
      '<div class="row" style="margin-top:12px"><button class="btn pri grow" id="iOk" disabled>Nhập</button><button class="btn" data-close>Huỷ</button></div>', function (box, close) {
        var parsed = [];
        var show = function () {
          $('#iPrev', box).innerHTML = parsed.length ? 'Đọc được <b>' + parsed.length + '</b> học sinh. VD: ' + parsed.slice(0, 3).map(function (s) { return esc(s.sbd + ' – ' + s.ho + ' ' + s.ten); }).join('; ') : '';
          $('#iOk', box).disabled = !parsed.length;
        };
        $('#iTxt', box).oninput = function () { parsed = parseRoster(this.value.split(/\r?\n/).map(function (l) { return l.split(/\t|;|,(?=\S)/); })); show(); };
        $('#iTpl', box).onclick = function () { rosterTemplate(c); };
        $('#iFile', box).onchange = function (e) {
          var f = e.target.files[0]; e.target.value = ''; if (!f) return;
          readRosterFile(f).then(function (list) {
            var lops = {}; list.forEach(function (st) { if (st.lop) lops[st.lop] = 1; });
            var names = Object.keys(lops);
            if (names.length > 1) { close(); importMany(list, c); return; }
            parsed = list; show();
          }).catch(function (err) { toast(err.message); });
        };
        $('#iOk', box).onclick = function () {
          parsed = parsed.map(cleanStu);
          if ($('#iRep', box).checked) c.students = parsed; else c.students = c.students.concat(parsed);
          save(); close(); toast('Đã nhập ' + parsed.length + ' học sinh'); render();
        };
      });
  }

  // ---------- Mẫu phiếu ----------
  function viewSheets() {
    setTop('Mẫu phiếu', null);
    var T = allTemplates();
    var card = function (t) {
      return '<div class="card"><div class="row"><div class="grow"><b>' + esc(t.name) + '</b><div class="small mut">' + tplFamily(t) + ' · ' + t.sections.map(function (s) { return s.n + (s.type === 'mcq' ? ' ABCD' : s.type === 'tf' ? ' Đ/S' : ' TL ngắn'); }).join(' + ') + (t.sbd.cols ? ' · SBD ' + t.sbd.cols + ' số' : '') + '</div></div>' +
        '<button class="btn sm" data-print="' + t.id + '">&#128424; In</button>' + (t.user ? '<a class="btn sm" href="#/sheet/' + t.id + '">Sửa</a>' : '') + '</div></div>';
    };
    $('#view').innerHTML = '<div class="card small mut">App đọc được <b>phiếu BGD</b> và <b>phiếu ZipGrade</b> đang dùng. Có thể in lại phiếu trống từ app (bản vẽ lại theo đúng toạ độ), hoặc tự tạo mẫu phiếu riêng.</div>' +
      T.filter(function (t) { return t.family !== 'custom'; }).map(card).join('') +
      '<h3>Phiếu riêng</h3>' + T.filter(function (t) { return t.family === 'custom'; }).map(card).join('') +
      '<a class="btn pri block" href="#/sheet/new">+ Tạo mẫu phiếu riêng</a>';
    $$('[data-print]').forEach(function (b) { b.onclick = function () { printSheet(tplById(b.dataset.print), { school: D.settings.school }); }; });
  }
  function viewSheetBuilder(id) {
    var isNew = id === 'new';
    var def = isNew ? { id: 'u_' + uid(), name: 'Phiếu của tôi', sbdDigits: 4, madeDigits: 3, sections: [{ type: 'mcq', n: 30, k: 4, points: 0.25, title: 'Trắc nghiệm nhiều lựa chọn' }] } : JSON.parse(JSON.stringify(D.templates.filter(function (t) { return t.id === id; })[0] || null));
    if (!def) { location.hash = '#/sheets'; return; }
    setTop(isNew ? 'Tạo mẫu phiếu' : 'Sửa mẫu phiếu', '#/sheets');
    var used = !isNew && D.exams.some(function (e) { return e.tplId === def.id && e.results.length; });
    function draw() {
      $('#view').innerHTML = '<div class="card">' + (used ? '<div class="warn small">Mẫu này đã dùng để chấm bài: sửa bố cục sẽ làm phiếu đã in không đọc được nữa.</div>' : '') +
        '<label class="f">Tên mẫu</label><input class="in" id="bName" value="' + esc(def.name) + '">' +
        '<div class="grid2"><div><label class="f">Số chữ số SBD</label><input class="in" id="bSbd" type="number" min="0" max="8" value="' + def.sbdDigits + '"></div><div><label class="f">Số chữ số mã đề</label><input class="in" id="bMade" type="number" min="0" max="4" value="' + def.madeDigits + '"></div></div>' +
        '<h3>Các phần</h3>' + def.sections.map(function (s, i) {
          return '<div class="row" style="margin-bottom:6px"><select class="in bT" data-i="' + i + '" style="width:auto"><option value="mcq"' + (s.type === 'mcq' ? ' selected' : '') + '>ABCD</option><option value="tf"' + (s.type === 'tf' ? ' selected' : '') + '>Đúng/Sai</option><option value="short"' + (s.type === 'short' ? ' selected' : '') + '>Trả lời ngắn</option></select>' +
            '<input class="in bN" data-i="' + i + '" type="number" min="1" max="120" value="' + s.n + '" style="width:80px"> câu' +
            (s.type === 'mcq' ? '<input class="in bK" data-i="' + i + '" type="number" min="2" max="6" value="' + (s.k || 4) + '" style="width:64px"> lựa chọn' : '') +
            '<button class="btn sm danger bX" data-i="' + i + '">✕</button></div>';
        }).join('') +
        '<button class="btn sm" id="bAdd">+ Thêm phần</button>' +
        '<div id="bWarn" class="bad small" style="margin-top:8px"></div>' +
        '<div class="sheetprev" style="margin-top:10px" id="bPrev"></div>' +
        '<div class="row" style="margin-top:12px"><button class="btn pri grow" id="bSave">Lưu mẫu</button><button class="btn" id="bPrint">In thử</button>' + (isNew ? '' : '<button class="btn danger" id="bDel">Xoá</button>') + '</div></div>';
      var t = Templates.fromLayout(def, { school: D.settings.school });
      $('#bPrev').innerHTML = Templates.renderSVG(t, { school: D.settings.school });
      $('#bWarn').textContent = t.overflow ? 'Quá nhiều câu, không vừa một trang A4 – hãy giảm số câu.' : '';
      $('#bName').oninput = function () { def.name = this.value; };
      $('#bSbd').onchange = function () { def.sbdDigits = Math.max(0, Math.min(8, +this.value || 0)); draw(); };
      $('#bMade').onchange = function () { def.madeDigits = Math.max(0, Math.min(4, +this.value || 0)); draw(); };
      $$('.bT').forEach(function (e) { e.onchange = function () { var s = def.sections[+e.dataset.i]; s.type = e.value; if (s.type === 'tf') { s.scale = [0.1, 0.25, 0.5, 1]; s.n = Math.min(s.n, 8); } else s.points = 0.25; if (s.type === 'short') s.n = Math.min(s.n, 6); draw(); }; });
      $$('.bN').forEach(function (e) { e.onchange = function () { def.sections[+e.dataset.i].n = Math.max(1, Math.min(120, +e.value || 1)); draw(); }; });
      $$('.bK').forEach(function (e) { e.onchange = function () { def.sections[+e.dataset.i].k = Math.max(2, Math.min(6, +e.value || 4)); draw(); }; });
      $$('.bX').forEach(function (e) { e.onclick = function () { if (def.sections.length > 1) { def.sections.splice(+e.dataset.i, 1); draw(); } }; });
      $('#bAdd').onclick = function () { if (def.sections.length < 4) { def.sections.push({ type: 'mcq', n: 10, k: 4, points: 0.25 }); draw(); } };
      $('#bSave').onclick = function () {
        if (t.overflow) { toast('Phiếu chưa vừa trang A4'); return; }
        def.name = $('#bName').value.trim() || 'Phiếu của tôi';
        var i = D.templates.findIndex(function (x) { return x.id === def.id; });
        if (i >= 0) D.templates[i] = def; else D.templates.push(def);
        save(); toast('Đã lưu mẫu'); location.hash = '#/sheets';
      };
      $('#bPrint').onclick = function () { printSheet(t, { school: D.settings.school }); };
      if (!isNew) $('#bDel').onclick = function () {
        if (D.exams.some(function (e) { return e.tplId === def.id; })) { toast('Mẫu đang được dùng trong bài kiểm tra, không xoá được'); return; }
        D.templates = D.templates.filter(function (x) { return x.id !== def.id; }); save(); location.hash = '#/sheets';
      };
    }
    draw();
  }

  // ---------- Cài đặt ----------
  function viewSettings() {
    setTop('Cài đặt', null);
    var s = D.settings;
    var size = 0; try { size = (localStorage.getItem(STORE) || '').length; } catch (e) { }
    $('#view').innerHTML = '<div class="card"><h2>Chấm bài</h2>' +
      '<label class="f">Độ nhạy nhận ô tô: <span id="thrV">' + Math.round(s.thr * 100) + '%</span></label><input type="range" id="sThr" min="20" max="55" value="' + Math.round(s.thr * 100) + '" style="width:100%">' +
      '<div class="small mut">Giảm nếu học sinh tô nhạt bị bỏ sót; tăng nếu vết tẩy bị nhận là đã tô. Mặc định 33%.</div>' +
      '<label class="chk" style="margin-top:10px"><input type="checkbox" id="sAuto"' + (s.autoSave ? ' checked' : '') + '> Tự lưu ngay sau khi quét (không cần bấm Lưu)</label>' +
      '<label class="chk" style="margin-top:6px"><input type="checkbox" id="sSound"' + (s.sound ? ' checked' : '') + '> Phát tiếng bíp / rung khi quét xong</label>' +
      '<label class="f">Cân sáng ảnh phiếu đã chấm: <span id="lvV">' + (s.imgLevel == null ? 40 : s.imgLevel) + '%</span></label><input type="range" id="sLv" min="0" max="100" step="10" value="' + (s.imgLevel == null ? 40 : s.imgLevel) + '" style="width:100%">' +
      '<div class="small mut">0% = giữ nguyên ảnh chụp; càng cao nền giấy càng trắng đều, vết tô càng rõ. Chỉ đổi ảnh hiển thị, không đổi kết quả chấm. Mặc định 40%.</div>' +
      '<label class="f">Tên trường (in trên phiếu riêng)</label><input class="in" id="sSchool" value="' + esc(s.school) + '">' +
      '</div>' + syncCard() + '<div class="card"><h2>Dữ liệu</h2><div class="small mut">Mọi dữ liệu chỉ lưu trên máy này (' + Math.round(size / 1024) + ' KB). Nên tải bản sao lưu định kỳ.</div>' +
      '<div class="grid2" style="margin-top:10px"><button class="btn" id="sBak">&#11015; Sao lưu</button><label class="btn">&#11014; Khôi phục<input type="file" id="sRes" accept=".json" hidden></label></div>' +
      '<button class="btn danger block" id="sClr" style="margin-top:10px">Xoá toàn bộ dữ liệu</button></div>' +
      '<div class="card small mut">Chấm Bài Thi v' + VERSION + ' · Chấm phiếu BGD &amp; ZipGrade bằng camera · Chạy trên trình duyệt; ảnh phiếu chỉ gửi lên tài khoản của bạn khi bật đồng bộ.</div>';
    bindSync();
    $('#sThr').oninput = function () { s.thr = +this.value / 100; $('#thrV').textContent = this.value + '%'; save(); };
    $('#sLv').oninput = function () { s.imgLevel = +this.value; $('#lvV').textContent = this.value + '%'; save(); };
    $('#sAuto').onchange = function () { s.autoSave = this.checked; save(); };
    $('#sSound').onchange = function () { s.sound = this.checked; save(); };
    $('#sSchool').onchange = function () { s.school = this.value.trim(); tplCache = {}; save(); };
    $('#sBak').onclick = function () { download(new Blob([JSON.stringify(D)], { type: 'application/json' }), 'chambaithi-saoluu-' + new Date().toISOString().slice(0, 10) + '.json'); };
    $('#sRes').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        try {
          var d = normalize(JSON.parse(rd.result));
          confirmBox('Khôi phục sẽ thay toàn bộ dữ liệu hiện tại bằng bản sao lưu (' + d.exams.length + ' bài thi, ' + d.classes.length + ' lớp). Tiếp tục?', 'Khôi phục', true).then(function (ok) {
            if (!ok) return; D = d; tplCache = {}; save(); toast('Đã khôi phục'); location.hash = '#/';
          });
        } catch (err) { toast('File sao lưu không hợp lệ'); }
      };
      rd.readAsText(f);
    };
    $('#sClr').onclick = function () {
      confirmBox('Xoá toàn bộ bài thi, lớp và mẫu phiếu trên máy này? Không khôi phục được (trừ khi đã sao lưu).' + (window.CloudSync && CloudSync.user() ? '<br><b class="bad">Đang đăng nhập đồng bộ: dữ liệu trên tài khoản và các máy khác cũng bị xoá.</b> Muốn chỉ xoá máy này thì hãy Đăng xuất trước.' : ''), 'Xoá hết', true).then(function (ok) {
        if (!ok) return; D = normalize(null); save(); IDB.clear(); location.hash = '#/';
      });
    };
  }

  // =====================================================================
  // ---------- Màn hình quét ----------
  // =====================================================================
  var Scan = (function () {
    var S = { ex: null, T: null, mode: 'student', code: null, stream: null, track: null, worker: null, wid: 0, cbs: {}, busy: false,
      stable: 0, last: null, waitClear: false, clearN: 0, showing: false, queue: [], timer: null, torch: false, saved: 0 };
    var video = $('#video'), ov = $('#overlay'), small = document.createElement('canvas'), big = document.createElement('canvas');

    function getWorker() {
      if (S.worker === false) return null;
      if (!S.worker) { try { S.worker = new Worker('js/worker.js'); S.worker.onmessage = function (e) { var cb = S.cbs[e.data.id]; delete S.cbs[e.data.id]; cb && cb(e.data); }; S.worker.onerror = function () { S.worker = false; }; } catch (e) { S.worker = false; return null; } }
      return S.worker;
    }
    function run(type, id, extra) {
      return new Promise(function (res) {
        var w = getWorker(), opts = Object.assign({ thr: D.settings.thr }, extra || {});
        if (w) {
          var n = ++S.wid; S.cbs[n] = res;
          w.postMessage({ id: n, type: type, data: id.data, w: id.width, h: id.height, tpl: lean(S.T), opts: opts }, [id.data.buffer]);
          setTimeout(function () { if (S.cbs[n]) { delete S.cbs[n]; S.worker && S.worker.terminate && S.worker.terminate(); S.worker = false; res(runLocal(type, id, opts)); } }, 15000);
        } else setTimeout(function () { res(runLocal(type, id, opts)); }, 0);
      });
    }
    function runLocal(type, id, opts) {
      try {
        if (type === 'quick') return { corners: Scanner.quickDetect(id, lean(S.T), Math.max(id.width, id.height)) };
        return { result: Scanner.processImageData(id, lean(S.T), opts) };
      } catch (e) { return { error: e.message }; }
    }

    function open(ex, mode, code, files) {
      S.ex = ex; S.T = tplById(ex.tplId); S.mode = mode; S.code = code; S.saved = 0; S.queue = [];
      S.stable = 0; S.last = null; S.waitClear = false; S.probe = false; S.lastKey = null; S.lastRes = null; S.showing = false;
      $('#scanner').hidden = false; $('#scanResult').hidden = true;
      $('#scanExam').textContent = mode === 'key' ? 'Quét phiếu đáp án – mã ' + code : ex.name;
      updCount();
      document.body.style.overflow = 'hidden';
      // App mở từ màn hình chính iPhone: đổi lịch sử trang làm iOS ngắt camera → không dùng (đóng bằng nút ✕)
      var standalone = window.navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
      var iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (!(standalone && iOS)) history.pushState({ scan: 1 }, '');
      S.log = []; S.t0 = Date.now();
      if (files && files.length) { S.queue = files.slice(); $('#scanHint').textContent = 'Đang chấm ' + files.length + ' ảnh…'; nextFile(); }
      else { playVideo.auto = false; S.simple = false; startCam(); }
    }
    function updCount() { $('#scanCount').textContent = S.mode === 'key' ? S.T.name : ('Đã lưu ' + (S.ex.results || []).length + ' bài' + (S.saved ? ' (+' + S.saved + ' lần này)' : '')); }
    function inAppBrowser() {
      var ua = navigator.userAgent || '';
      if (/Zalo/i.test(ua)) return 'Zalo';
      if (/FBAN|FBAV|FB_IAB|Messenger/i.test(ua)) return 'Facebook/Messenger';
      if (/Instagram/i.test(ua)) return 'Instagram';
      if (/\bLine\//i.test(ua)) return 'Line';
      if (/TikTok|musical_ly|Bytedance/i.test(ua)) return 'TikTok';
      return '';
    }
    function camMsg(html, retry) {
      var el = $('#scanStart');
      $('#scanHint').innerHTML = html;
      el.hidden = !retry;
    }
    // iPhone đôi khi giữ khung video đen: thay bằng một thẻ <video> mới
    function freshVideo() {
      var nv = document.createElement('video');
      nv.id = 'video'; nv.muted = true; nv.autoplay = true; nv.playsInline = true;
      nv.setAttribute('playsinline', ''); nv.setAttribute('webkit-playsinline', ''); nv.setAttribute('muted', ''); nv.setAttribute('autoplay', '');
      video.parentNode.replaceChild(nv, video); video = nv;
    }
    function iosStandalone() {
      var st = window.navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
      return !!st && (/iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
    }
    function clog(m) { (S.log = S.log || []).push(m + '@' + ((Date.now() - (S.t0 || Date.now())) / 1000).toFixed(1) + 's'); }
    function camDiag() {
      var t = S.track, st = window.navigator.standalone ? 'app ngoài màn hình chính' : 'trình duyệt';
      return '<br><small style="opacity:.75">[' + st + (t ? ' · track ' + t.readyState + (t.muted ? ', bị tắt tiếng' : '') : ' · chưa có track') + ' · video ' + video.readyState + ' ' + video.videoWidth + '×' + video.videoHeight + (S.log && S.log.length ? ' · ' + S.log.slice(-6).join(', ') : '') + ']</small>';
    }
    function restartCam() {
      clog('mở lại');
      if (S.stream) S.stream.getTracks().forEach(function (t) { t.stop(); });
      S.stream = null; S.track = null; clearTimeout(S.timer);
      freshVideo();
      S.simple = true;
      startCam();
    }
    function startCam() {
      camMsg('Đang mở camera…');
      var iab = inAppBrowser();
      if (!window.isSecureContext) { camMsg('Camera chỉ chạy khi mở app bằng địa chỉ <b>https://</b>. Hãy mở lại link https://ntkhang2102.github.io/chambaithi/'); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        camMsg(iab ? 'Trình duyệt trong <b>' + iab + '</b> không cho mở camera. Bấm <b>⋮ / ⋯ → Mở bằng trình duyệt</b> (Chrome hoặc Safari), hoặc dùng nút 📷 bên dưới.'
          : 'Trình duyệt này không mở được camera. Hãy dùng Chrome (Android) hoặc Safari (iPhone), hoặc dùng nút 📷 / 🖼 bên dưới.');
        return;
      }
      var tries = [
        { audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } },
        { audio: false, video: { facingMode: 'environment' } },
        { audio: false, video: true }
      ];
      var attempt = function (i) {
        return navigator.mediaDevices.getUserMedia(tries[i]).catch(function (err) {
          if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError') || i + 1 >= tries.length) throw err;
          return attempt(i + 1);
        });
      };
      attempt(S.simple ? 1 : 0).then(function (st) {
        if ($('#scanner').hidden) { st.getTracks().forEach(function (t) { t.stop(); }); return; }
        S.stream = st; S.track = st.getVideoTracks()[0];
        clog('mở'); if (S.track) {
          S.track.onmute = function () { clog('tắt tiếng'); }; S.track.onunmute = function () { clog('có hình'); };
          S.track.onended = function () { clog('ngắt'); if (S.stream === st) camMsg('Camera đã bị ngắt. Chạm “Bật camera”.' + camDiag(), true); };
        }
        video.setAttribute('playsinline', ''); video.setAttribute('webkit-playsinline', ''); video.muted = true;
        video.srcObject = st;
        video.onloadedmetadata = function () { video.play().catch(function () { }); };
        video.oncanplay = function () { video.play().catch(function () { }); };
        try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { S.wake = l; }).catch(function () { }); } catch (e) { }
        playVideo();
        try {
          var caps = S.track.getCapabilities ? S.track.getCapabilities() : {};
          $('#scanTorch').hidden = !caps.torch;
          if (caps.focusMode && caps.focusMode.indexOf('continuous') >= 0) S.track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(function () { });
        } catch (e) { }
        loop();
      }).catch(function (err) {
        var n = err && err.name, msg;
        if (n === 'NotAllowedError' || n === 'SecurityError') msg = iab ? 'Trình duyệt trong <b>' + iab + '</b> chặn camera. Bấm <b>⋮ / ⋯ → Mở bằng trình duyệt</b> (Chrome/Safari).'
          : 'Chưa cho phép dùng camera. Bấm biểu tượng ổ khoá / “aA” cạnh thanh địa chỉ → <b>Camera: Cho phép</b>, rồi bấm “Bật camera”.';
        else if (n === 'NotFoundError' || n === 'OverconstrainedError') msg = 'Không tìm thấy camera trên máy này. Dùng nút 🖼 để chọn ảnh.';
        else if (n === 'NotReadableError' || n === 'AbortError') msg = 'Camera đang bị ứng dụng khác dùng (Zalo, gọi video…). Tắt ứng dụng đó rồi bấm “Bật camera”.';
        else msg = 'Không mở được camera (' + esc(n || err) + '). Dùng nút 📷 để chụp bằng camera của máy.';
        camMsg(msg, true);
      });
    }
    function playVideo() {
      var p = video.play();
      var ok = function () { camMsg('Đưa cả tờ phiếu vào khung, thấy đủ 4 ô vuông đen ở góc'); };
      if (p && p.then) p.then(ok).catch(function () { camMsg('Chạm “Bật camera” để bắt đầu.', true); });
      else ok();
      setTimeout(function () {
        if (!S.stream || video.videoWidth || $('#scanner').hidden) return;
        // lần đầu: tự mở lại một lần với thẻ video mới
        if (!playVideo.auto && !iosStandalone()) { playVideo.auto = true; restartCam(); return; }
        camMsg('Camera chưa hiện hình. Chạm “Bật camera” để mở lại, hoặc dùng nút 📷 bên dưới để chụp bằng camera của máy.' + camDiag(), true);
      }, 3000);
    }
    function stopCam() {
      clearTimeout(S.timer);
      if (S.stream) S.stream.getTracks().forEach(function (t) { t.stop(); });
      S.stream = null; S.track = null; video.srcObject = null;
      if (S.wake) { try { S.wake.release(); } catch (e) { } S.wake = null; }
    }
    function close() {
      stopCam(); $('#scanStart').hidden = true; $('#scanner').hidden = true; document.body.style.overflow = '';
      clearOverlay(); render();
    }
    function clearOverlay() { var c = ov.getContext('2d'); c.clearRect(0, 0, ov.width, ov.height); }
    function drawQuad(corners, color) {
      var cw = ov.clientWidth, ch = ov.clientHeight;
      if (ov.width !== cw) ov.width = cw; if (ov.height !== ch) ov.height = ch;
      var c = ov.getContext('2d'); c.clearRect(0, 0, cw, ch);
      if (!corners) return;
      var vw = video.videoWidth, vh = video.videoHeight, sc = Math.max(cw / vw, ch / vh), ox = (cw - vw * sc) / 2, oy = (ch - vh * sc) / 2;
      c.lineWidth = 4; c.strokeStyle = color; c.fillStyle = color + '33';
      c.beginPath();
      corners.forEach(function (p, i) { var x = p[0] * sc + ox, y = p[1] * sc + oy; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
      c.closePath(); c.fill(); c.stroke();
    }
    // Ngưỡng quét camera (v1.14, theo cách của NKZip, giữ yên 0,5 giây như đã chọn)
    var GIU_YEN = 500, XE_DICH = 0.03, DOI_TO = 0.06, NGUONG_NET = 0.25, GIAY_TOI = 80, THU_LAI = 2;
    var HE_NGUONG = [0.8, 0.9, 1.12, 1.25];   // các mức ngưỡng phụ khi bỏ phiếu (1 = ngưỡng đang đặt)
    function loop() {
      clearTimeout(S.timer);
      if (!S.stream) return;
      S.timer = setTimeout(tick, S.busy || !video.videoWidth ? 40 : 80);
    }
    function tick() {
      // iPhone hay tự dừng video (khi mới mở, sau hộp thoại, khi chuyển ứng dụng): cho chạy lại, nếu không camera đứng hình / đen
      if (S.stream && video.paused && !S.showing) video.play().catch(function () { });
      if (video.videoWidth && !$('#scanStart').hidden) camMsg('Đưa cả tờ phiếu vào khung, thấy đủ 4 ô vuông đen ở góc');
      if (!S.stream || S.showing || S.busy || video.readyState < 2 || !video.videoWidth || (S.pauseUntil && Date.now() < S.pauseUntil)) return loop();
      var vw = video.videoWidth, vh = video.videoHeight, k = Math.min(1, 640 / Math.max(vw, vh));
      small.width = Math.round(vw * k); small.height = Math.round(vh * k);
      var c = small.getContext('2d', { willReadFrequently: true });
      c.drawImage(video, 0, 0, small.width, small.height);
      var id = c.getImageData(0, 0, small.width, small.height);
      S.busy = true;
      run('quick', id).then(function (m) {
        S.busy = false;
        var cs = m && m.corners ? m.corners.map(function (p) { return [p[0] / k, p[1] / k]; }) : null;
        if (S.showing) return loop();
        if (!cs) {
          S.stable = 0; S.last = null; S.seenT = 0; S.badN = 0; S.blurN = 0; drawQuad(null);
          if (++S.clearN >= 3 && (S.waitClear || S.lastRes)) { S.waitClear = false; S.probe = false; S.lastRes = null; S.lastKey = null; } // đã rút phiếu ra khỏi khung (mất 4 góc ≥ 3 khung liền)
          if (!S.waitClear) $('#scanHint').textContent = 'Đưa cả tờ phiếu vào khung, thấy đủ 4 ô vuông đen ở góc';
          return loop();
        }
        S.clearN = 0;
        // v1.14 (cách của NKZip): độ xê dịch = góc dịch NHIỀU NHẤT trong 4 góc, tính theo ĐƯỜNG CHÉO tờ phiếu
        // (không phụ thuộc phiếu xa hay gần camera), so giữa HAI KHUNG HÌNH LIỀN NHAU – rung tay nhẹ không bị tính là di chuyển.
        var lech = function (a, b) {
          var cheo = Math.hypot(a[2][0] - a[0][0], a[2][1] - a[0][1]) || 1, m = 0;
          for (var i = 0; i < 4; i++) m = Math.max(m, Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]));
          return m / cheo;
        };
        // Sau khi lưu: rút phiếu ra (mất 4 góc 3 khung liền), đẩy sang tờ khác (4 góc lệch > 6% so với lúc lưu)
        // hoặc chờ 2 giây thì tự quét tờ mới. Nếu vẫn là đúng tờ vừa lưu (cùng SBD, mã đề, bài làm giống ≥ 90%) thì bỏ qua.
        if (S.waitClear) {
          if (Date.now() - (S.waitT || 0) >= 2000 || (S.savedQuad && lech(cs, S.savedQuad) > DOI_TO)) { S.waitClear = false; S.probe = true; }
        }
        // phiếu mới vừa đưa vào: ẩn bảng kết quả cũ để thấy rõ camera
        if (!S.waitClear && !S.probe && S.panel && !$('#scanResult').hidden) { $('#scanResult').hidden = true; $('#scanResult').innerHTML = ''; S.panel = null; }
        var moved = S.last ? lech(cs, S.last) : 1;
        S.stable = moved <= XE_DICH ? S.stable + 1 : 1;
        if (S.stable === 1) S.seenT = Date.now();
        S.last = cs;
        drawQuad(cs, S.waitClear ? '#f59e0b' : (S.stable >= 2 ? '#22c55e' : '#38bdf8'));
        if (S.waitClear) { $('#scanHint').textContent = 'Đã lưu. Đưa phiếu tiếp theo vào khung'; return loop(); }
        $('#scanHint').textContent = S.probe ? 'Đã lưu. Đang chờ phiếu tiếp theo…' : (S.stable >= 2 ? 'Giữ yên…' : 'Đã thấy phiếu');
        // chỉ chụp khi đã thấy đủ 4 góc và đứng yên ≥ 0,5 giây (≥ 3 khung hình liên tiếp không xê dịch quá 3% đường chéo)
        if (S.stable >= 3 && Date.now() - (S.seenT || 0) >= GIU_YEN) captureVideo(); else loop();
      });
    }
    // Đọc 3 khung hình liên tiếp rồi bỏ phiếu từng ô (giảm lỗi do rung tay, bóng, nhiễu ảnh)
    function grabFrame() {
      var cv = document.createElement('canvas'); cv.width = video.videoWidth; cv.height = video.videoHeight;
      cv.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0);
      return cv;
    }
    function captureVideo() {
      S.busy = true; S.showing = true;
      $('#scanHint').textContent = 'Đang chấm…';
      var frames = [grabFrame()];
      var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      var readOne = function (cv) { var id = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height); return run('full', id, { check: true, thrs: HE_NGUONG }).then(function (m) { return { cv: cv, r: m && m.result, err: m && m.error }; }); };
      var outs = [];
      var p = readOne(frames[0]).then(function (o) { outs.push(o); });
      [1, 2].forEach(function () {
        p = p.then(function () { if (!S.stream) return; return wait(90).then(function () { var f = grabFrame(); return readOne(f).then(function (o) { outs.push(o); }); }); });
      });
      p.then(function () {
        S.busy = false;
        var ok = outs.filter(function (o) { return o.r && o.r.ok; });
        // v1.14: bỏ khung hình xấu. Có tay / vật che hoặc quá tối → chưa chấm, chờ đọc lại (tối đa THU_LAI lần rồi vẫn chấm).
        var retry = function (msg, kind) {
          S.showing = false; S.stable = 0; S.last = null; S.pauseUntil = Date.now() + 350;
          S[kind] = (S[kind] || 0) + 1; $('#scanHint').textContent = msg; drawQuad(null); loop();
        };
        if (ok.length) {
          var clean = ok.filter(function (o) { var c = o.r.cover; return !c || (!c.che && c.paper >= GIAY_TOI); });
          if (!clean.length) {
            var c0 = ok[0].r.cover || {};
            var why = c0.che ? 'Có tay hoặc vật che lên phiếu – rút tay ra, giữ yên máy' : 'Phiếu quá tối – bật đèn (nút 🔦) hoặc ra chỗ sáng hơn';
            if ((S.badN || 0) < THU_LAI) return retry(why, 'badN');
            toast(why + ' (vẫn chấm, nên kiểm tra lại)');
          } else ok = clean;
          // ảnh mờ: chỉ bỏ khung đó; cả 3 khung đều mờ thì đọc lại
          var net = ok.filter(function (o) { return o.r.sharp == null || o.r.sharp <= NGUONG_NET; });
          if (net.length >= 2 || (net.length && ok.length === 1)) ok = net;
          else if (!net.length && (S.blurN || 0) < THU_LAI) return retry('Ảnh đang mờ – giữ yên máy, đủ sáng, đưa gần hơn một chút', 'blurN');
          // khung nét nhất lên đầu (dùng làm ảnh lưu và được ưu tiên khi hoà phiếu)
          ok.sort(function (a, b) { return (a.r.sharp == null ? 1 : a.r.sharp) - (b.r.sharp == null ? 1 : b.r.sharp); });
          S.badN = 0; S.blurN = 0;
        }
        // Phần III: lấy độ đậm trung bình của từng ô qua các khung hình rồi mới đọc
        if (ok.length > 1) ok[0].r.marks.forEach(function (m, i) {
          if (m.b.t !== 'short') return;
          var sum = 0, n = 0; ok.forEach(function (o) { var mm = o.r.marks[i]; if (mm && mm.b.t === 'short') { sum += mm.f || 0; n++; } });
          ok.forEach(function (o) { if (o.r.marks[i]) o.r.marks[i].f = sum / n; });
        });
        ok.forEach(function (o) { fixShort(o.r, S.T, S.ex); });
        if (!ok.length) {
          S.showing = false;
          var o0 = outs[0] || {};
          toast(o0.err ? 'Lỗi: ' + o0.err : (o0.r && o0.r.reason) || 'Không đọc được phiếu');
          S.stable = 0; loop(); return;
        }
        // bỏ phiếu: mỗi khung hình × (ngưỡng đang đặt + các mức ngưỡng phụ); Phần III giữ cách đọc đã sửa của khung đó
        var ballots = [];
        ok.forEach(function (o) {
          ballots.push(o);
          (o.r.alts || []).forEach(function (a) {
            var ans = a.ans.map(function (sec, si) { return S.T.sections[si] && S.T.sections[si].type === 'short' ? o.r.ans[si] : sec; });
            ballots.push({ r: Object.assign({}, o.r, { sbd: a.sbd, made: a.made, ans: ans }), cv: o.cv, alt: true });
          });
        });
        var best = vote(ballots);
        var key = readKey(best.r);
        // đúng tờ vừa lưu vẫn nằm trong khung: không chấm lại, tiếp tục chờ phiếu mới
        var lr = S.lastRes, sameSheet = lr && (key === S.lastKey || (String(lr.sbd || '') === String(best.r.sbd || '') && String(lr.made || '') === String(best.r.made || '') && ansSimilar(lr, best.r) >= 0.9));
        if (S.mode !== 'key' && sameSheet) {
          S.showing = false; S.waitClear = true; S.probe = false; S.waitT = Date.now(); S.savedQuad = S.last; S.stable = 0;
          $('#scanHint').textContent = 'Đã lưu. Đưa phiếu tiếp theo vào khung'; loop(); return;
        }
        S.probe = false; S.curKey = key;
        showResult(best.r, best.cv, true);
      });
    }
    function readKey(r) { return [r.sbd, r.made, JSON.stringify(r.ans)].join('|'); }
    function vote(list) {
      if (list.length === 1) return list[0];
      var maj = function (vals) {
        var c = {}, best = null, n = 0;
        vals.forEach(function (v) { var k = JSON.stringify(v == null ? null : v); c[k] = (c[k] || 0) + 1; if (c[k] > n) { n = c[k]; best = k; } });
        return JSON.parse(best);
      };
      var ans = list[0].r.ans.map(function (sec, si) {
        return sec.map(function (q, qi) {
          if (Array.isArray(q)) return q.map(function (v, vi) { return maj(list.map(function (o) { var a = o.r.ans[si] && o.r.ans[si][qi]; return a ? a[vi] : null; })); });
          return maj(list.map(function (o) { return o.r.ans[si] ? o.r.ans[si][qi] : null; }));
        });
      });
      var res = { sbd: maj(list.map(function (o) { return o.r.sbd; })), made: maj(list.map(function (o) { return o.r.made; })), ans: ans };
      // dùng ảnh / vết đánh dấu của khung khớp với kết quả bỏ phiếu nhất
      var score = function (o) { var n = 0; if (o.r.sbd === res.sbd) n += 5; if (o.r.made === res.made) n += 5; o.r.ans.forEach(function (sec, si) { sec.forEach(function (q, qi) { if (JSON.stringify(q) === JSON.stringify(ans[si][qi])) n++; }); }); return n; };
      var real = list.filter(function (o) { return !o.alt; });
      var pick = (real.length ? real : list).slice().sort(function (a, b) { return score(b) - score(a); })[0];
      if (pick.alt) pick = list[0];
      var r = Object.assign({}, pick.r, res);
      return { r: r, cv: pick.cv };
    }
    function processCanvas(cv, fromCam) {
      S.busy = true; S.showing = true;
      $('#scanHint').textContent = 'Đang chấm…';
      var id = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height);
      run('full', id).then(function (m) {
        S.busy = false;
        var r = m && m.result;
        if (!r || !r.ok) {
          S.showing = false;
          toast(m && m.error ? 'Lỗi: ' + m.error : (r && r.reason) || 'Không đọc được phiếu');
          if (!fromCam) nextFile(); else { S.stable = 0; loop(); }
          return;
        }
        if (S.mode !== 'key') fixShort(r, S.T, S.ex);
        showResult(r, cv, fromCam);
      });
    }
    function loadFile(f) {
      return new Promise(function (res, rej) {
        var img = new Image();
        img.onload = function () {
          var k = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
          var cv = document.createElement('canvas'); cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          URL.revokeObjectURL(img.src); res(cv);
        };
        img.onerror = function () { rej(new Error('Không mở được ảnh')); };
        img.src = URL.createObjectURL(f);
      });
    }
    function nextFile() {
      var f = S.queue.shift();
      if (!f) { if (!S.stream) { $('#scanHint').textContent = 'Đã chấm xong các ảnh. Bấm ✕ để đóng hoặc chọn thêm ảnh.'; } else { S.showing = false; loop(); } return; }
      $('#scanHint').textContent = 'Đang chấm ảnh… (còn ' + S.queue.length + ')';
      loadFile(f).then(function (cv) { processCanvas(cv, false); }).catch(function (e) { toast(e.message); nextFile(); });
    }

    function keyOf(g) { return g && !g.noKey ? (S.ex.keys[g.code] || null) : null; }

    // ---------- Nắn phẳng ảnh phiếu theo 4 góc đen (giống ZipGrade) ----------
    function rectify(cv, r, T) {
      if (!r.warp) return null;
      var map = Scanner.warpMapper(r.warp);
      var xs = [], ys = [];
      var rmax = 0;
      T.bubbles.forEach(function (b) { xs.push(b.x - b.r, b.x + b.r); ys.push(b.y - b.r, b.y + b.r); rmax = Math.max(rmax, b.r); });
      var m = rmax * 2.2; // vùng tô kèm chút lề cho số câu
      // lấy cả phần bên trong 4 ô góc (có Họ tên, Lớp) – để xem tên khi học sinh quên tô SBD
      var cs2 = (T.cornerSize || 0) / 2;
      (T.corners || []).forEach(function (p) { xs.push(p[0] - cs2, p[0] + cs2); ys.push(p[1] - cs2, p[1] + cs2); });
      var x0 = Math.min.apply(null, xs) - m, x1 = Math.max.apply(null, xs) + m, y0 = Math.min.apply(null, ys) - m, y1 = Math.max.apply(null, ys) + m;
      var sc = Math.min(4, 1100 / Math.max(x1 - x0, y1 - y0));
      var W = Math.round((x1 - x0) * sc), Hh = Math.round((y1 - y0) * sc);
      var src = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height), sd = src.data, sw = cv.width, sh = cv.height;
      var out = document.createElement('canvas'); out.width = W; out.height = Hh;
      var oc = out.getContext('2d'), od = oc.createImageData(W, Hh), dd = od.data;
      // tính ánh xạ trên lưới thưa rồi nội suy cho nhanh
      var G = 8, gw = Math.ceil(W / G) + 1, gh = Math.ceil(Hh / G) + 1, gx = new Float32Array(gw * gh), gy = new Float32Array(gw * gh), i, j;
      for (j = 0; j < gh; j++) for (i = 0; i < gw; i++) { var p = map(x0 + i * G / sc, y0 + j * G / sc); gx[j * gw + i] = p[0]; gy[j * gw + i] = p[1]; }
      for (var y = 0; y < Hh; y++) {
        var fj = y / G, j0 = Math.floor(fj), ty = fj - j0;
        for (var x = 0; x < W; x++) {
          var fi = x / G, i0 = Math.floor(fi), tx = fi - i0, a = j0 * gw + i0, bq = a + gw;
          var px = (gx[a] * (1 - tx) + gx[a + 1] * tx) * (1 - ty) + (gx[bq] * (1 - tx) + gx[bq + 1] * tx) * ty;
          var py = (gy[a] * (1 - tx) + gy[a + 1] * tx) * (1 - ty) + (gy[bq] * (1 - tx) + gy[bq + 1] * tx) * ty;
          var sx = px | 0, sy = py | 0, o = (y * W + x) * 4;
          if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) { dd[o] = dd[o + 1] = dd[o + 2] = 200; dd[o + 3] = 255; continue; }
          var q = (sy * sw + sx) * 4;
          dd[o] = sd[q]; dd[o + 1] = sd[q + 1]; dd[o + 2] = sd[q + 2]; dd[o + 3] = 255;
        }
      }
      autoLevel(dd, W, Hh);
      oc.putImageData(od, 0, 0);
      return { cv: out, x0: x0, y0: y0, sc: sc };
    }
    // Cân sáng: đưa nền giấy về trắng đều (bù chỗ tối / chỗ chói), tăng tương phản vết tô
    function autoLevel(d, W, H) {
      var lv = (D.settings.imgLevel == null ? 40 : D.settings.imgLevel) / 100, ct = 1 + 0.2 * lv;
      if (lv <= 0) return;
      var cs = 28, nx = Math.ceil(W / cs), ny = Math.ceil(H / cs), v = new Float32Array(nx * ny), hist = new Uint32Array(256), cx, cy, x, y;
      for (cy = 0; cy < ny; cy++) for (cx = 0; cx < nx; cx++) {
        hist.fill(0); var n = 0;
        for (y = cy * cs; y < Math.min(H, cy * cs + cs); y += 2) for (x = cx * cs; x < Math.min(W, cx * cs + cs); x += 2) { var o = (y * W + x) * 4; hist[(d[o] * 0.3 + d[o + 1] * 0.59 + d[o + 2] * 0.11) | 0]++; n++; }
        var t = n * 0.8, a = 0, k = 0; for (k = 0; k < 256; k++) { a += hist[k]; if (a >= t) break; }
        v[cy * nx + cx] = k;
      }
      var m = new Float32Array(nx * ny);
      for (cy = 0; cy < ny; cy++) for (cx = 0; cx < nx; cx++) {
        var mx = 0; for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var xx = cx + dx, yy = cy + dy; if (xx >= 0 && yy >= 0 && xx < nx && yy < ny) mx = Math.max(mx, v[yy * nx + xx]); }
        m[cy * nx + cx] = Math.max(50, mx);
      }
      for (y = 0; y < H; y++) {
        var fy = Math.min(ny - 1, Math.max(0, y / cs - 0.5)), y0 = fy | 0, y1 = Math.min(ny - 1, y0 + 1), ay = fy - y0;
        for (x = 0; x < W; x++) {
          var fx = Math.min(nx - 1, Math.max(0, x / cs - 0.5)), x0 = fx | 0, x1 = Math.min(nx - 1, x0 + 1), ax = fx - x0;
          var w = (m[y0 * nx + x0] * (1 - ax) + m[y0 * nx + x1] * ax) * (1 - ay) + (m[y1 * nx + x0] * (1 - ax) + m[y1 * nx + x1] * ax) * ay;
          var f = 1 + (240 / w - 1) * lv, o2 = (y * W + x) * 4;
          for (var c = 0; c < 3; c++) { var val = 255 - (255 - d[o2 + c] * f) * ct; d[o2 + c] = val < 0 ? 0 : val > 255 ? 255 : val; }
        }
      }
    }
    function bubbleOn(res, b, m) {
      var a = res.ans[b.s];
      if (b.t === 'mcq') { var v = a && a[b.q]; return !!v && v.indexOf(b.o) >= 0; }
      if (b.t === 'tf') { var t = a && a[b.q] && a[b.q][b.sub]; return !!t && t.indexOf(b.v) >= 0; }
      if (b.t === 'short') return shortOn(res, b, m);
      return !!(m && m.on);
    }
    // Vết đánh dấu theo toạ độ ảnh đã nắn
    function rectMarks(rc, r, res) {
      return (r.marks || []).map(function (m) {
        var b = m.b;
        return { x: (b.x - rc.x0) * rc.sc, y: (b.y - rc.y0) * rc.sc, r: b.r * rc.sc, on: bubbleOn(res, b, m), b: b };
      });
    }

    // ---------- Phần III: sửa số đọc nhầm (ô không tô vẫn bị nhận) ----------
    function shapeOf(v) { v = String(v == null ? '' : v); return { neg: v[0] === '-', dec: v.indexOf(',') >= 0 ? v.length - v.indexOf(',') - 1 : 0, len: v.replace(/[-,]/g, '').length }; }
    function validShort(v) { return /^-?\d+(,\d+)?$/.test(v); }
    function fixShort(r, T, ex) {
      if (!r || !r.ok) return r;
      var thrS = (D.settings.thr || 0.33) + 0.07, groups = {};
      (r.marks || []).forEach(function (m) { if (m.b.t === 'short') { var k = m.b.s + '|' + m.b.q; (groups[k] = groups[k] || []).push(m); } });
      var pk = null; try { var g0 = Report.grade(T, ex, r); pk = g0.noKey ? null : ex.keys[g0.code]; } catch (e) { }
      r.sus = r.sus || {};
      // Tìm cách đọc hợp lệ tốt nhất. minF: ô mờ nhất còn xét; per: số ô xét mỗi cột; want: chỉ nhận số cùng dạng đáp án
      function search(cols, minF, per, ks, want) {
        var opts = cols.map(function (c) {
          var o = [null];
          (c || []).filter(function (m) { return (m.f || 0) >= minF; }).sort(function (a, b) { return b.f - a.f; }).slice(0, per).forEach(function (m) { o.push(m); });
          return o;
        });
        var best = null;
        (function walk(ci, chosen) {
          if (ci === opts.length) {
            var idx = [], str = '', sc = 0;
            chosen.forEach(function (m, c) { if (m) { idx.push(c); str += m.b.v; sc += m.f - thrS; } });
            if (!str) sc -= 0.05;
            else {
              if (!validShort(str)) return;
              if (idx[idx.length - 1] - idx[0] + 1 !== idx.length) return; // có cột trống ở giữa
              if (ks) { var s2 = shapeOf(str), same = s2.neg === ks.neg && s2.dec === ks.dec; if (want && !same) return; if (same) sc += 0.12; }
            }
            if (want && !str) return;
            if (!best || sc > best.sc) best = { sc: sc, v: str || null, on: chosen.filter(Boolean) };
            return;
          }
          opts[ci].forEach(function (m) { chosen[ci] = m; walk(ci + 1, chosen); });
        })(0, []);
        return best;
      }
      Object.keys(groups).forEach(function (k) {
        var p = k.split('|'), si = +p[0], q = +p[1], ms = groups[k], cols = [], id = 's' + si + '_' + q;
        ms.forEach(function (m) { (cols[m.b.col] = cols[m.b.col] || []).push(m); });
        var key = pk && pk[si] ? String(pk[si][q] == null ? '' : pk[si][q]).split(/[|;]/)[0] : '';
        var ks = key ? shapeOf(key) : null;
        var orig = r.ans[si] ? r.ans[si][q] : null;
        var best = search(cols, thrS * 0.75, 2, ks, false);
        var mismatch = function (v) { return v && ks && (shapeOf(v).dec !== ks.dec || shapeOf(v).neg !== ks.neg); };
        // Khác dạng đáp án (VD đáp án số nguyên mà đọc ra 0,02): đọc lại kỹ hơn – xét cả ô mờ, thử bỏ / thêm từng ô
        if (best && mismatch(best.v)) {
          var deep = search(cols, thrS * 0.45, 3, ks, true);
          if (deep && deep.sc >= best.sc - 0.45) { best = deep; r.sus[id] = 'recheck'; }
          else r.sus[id] = 'shape';
        }
        if (best) {
          if (best.v !== orig && !r.sus[id]) r.sus[id] = 'auto';
          r.ans[si][q] = best.v;
          ms.forEach(function (m) { m.on = best.on.indexOf(m) >= 0; });
        }
        var cur = r.ans[si][q];
        if (cur && !validShort(cur)) r.sus[id] = 'bad';
        if (!best && cur) r.sus[id] = 'bad';
      });
      return r;
    }

    // ---------- Bảng kết quả: ảnh phiếu đã nắn + sửa tay, vừa một màn hình ----------
    function showResult(r, cv, fromCam) {
      var ex = S.ex, T = S.T, box = $('#scanResult');
      if (S.mode === 'key') return showKeyResult(r, cv);
      var res = { id: uid(), sbd: r.sbd, made: r.made, ans: r.ans, time: new Date().toISOString() };
      if (r.sus && Object.keys(r.sus).length) res.sus = r.sus;
      var st = studentsOf(ex), rc = rectify(cv, r, T), view = rc ? rc.cv : cv;
      var cfg = Report.cfgOf(T, ex);
      var shortSec = T.sections.map(function (s, i) { return s.type === 'short' && cfg[i].n ? i : -1; }).filter(function (i) { return i >= 0; });
      S.panel = { res: res };

      function info() {
        var g = Report.grade(T, ex, res), s = Report.findStudent(st, res.sbd);
        var same = sameSbd(ex, res), dup = rescanOf(ex, res);
        var warns = [];
        if (!res.sbd || /\?/.test(res.sbd)) warns.push('SBD chưa đọc rõ');
        else if (st.length && !s) warns.push('SBD không có trong DS lớp');
        if (g.noKey) warns.push('chưa có đáp án mã ' + esc(res.made || '?'));
        else if (g.guessed) warns.push(Object.keys(ex.keys || {}).length === 1 ? 'mã đề tô (' + esc(res.made) + ') khác mã duy nhất – đã chấm theo mã ' + esc(g.code) : 'không đọc được mã đề, tạm dùng mã ' + esc(g.code));
        if (dup) warns.push('tờ này đã chấm trước đó – đã cập nhật bài cũ');
        else if (same.length) warns.push('<b>trùng SBD</b> với ' + same.length + ' bài khác (mã ' + same.map(function (x) { return esc(x.made || '?'); }).join(', ') + ') – vẫn giữ cả hai; nếu là HS khác hãy sửa SBD');
        var multi = 0; g.items.forEach(function (it) { if (it.stu && it.stu.length > 1 && it.type !== 'short') multi++; });
        var bl = g.noKey ? [] : blankTN(g); if (bl.length) warns.push('<b>' + blankText(bl) + '</b> – xem lại ảnh');
        if (multi) warns.push(multi + ' câu tô 2 ô');
        var nsus = Object.keys(res.sus || {}).length;
        if (nsus) warns.push(nsus + ' câu Phần III đã đọc lại / cần xem (ô vàng)');
        return { g: g, s: s, dup: dup, warns: warns };
      }
      function drawView(g) {
        var key = keyOf(g), out = document.createElement('canvas');
        out.width = view.width; out.height = view.height;
        var c = out.getContext('2d'); c.drawImage(view, 0, 0);
        var marks = rc ? rectMarks(rc, r, res) : r.marks.map(function (m) { return Object.assign({}, m, { on: bubbleOn(res, m.b, m) }); });
        marks.forEach(function (m) {
          var b = m.b, color = markColor(b, m.on, key, res);
          if (!color) return;
          c.lineWidth = Math.max(2, m.r * 0.28); c.strokeStyle = color;
          c.beginPath(); c.arc(m.x, m.y, m.r * 1.2, 0, Math.PI * 2); c.stroke();
        });
        S.panel.marks = marks;
        return out;
      }
      function paint() {
        var I = info(), g = I.g, saved = (ex.results || []).indexOf(res) >= 0;
        var key = keyOf(g);
        var tl = shortSec.map(function (si) {
          var n = cfg[si].n, h = '';
          for (var q = 0; q < n; q++) {
            var v = res.ans[si][q] == null ? '' : res.ans[si][q], kv = key && key[si] ? key[si][q] : null;
            var ok = kv != null && kv !== '' && Report.shortEq(v, kv), sus = res.sus && res.sus['s' + si + '_' + q];
            h += '<label class="tl' + (sus ? ' sus' : (v === '' ? '' : (kv != null && kv !== '' ? (ok ? ' ok' : ' bad') : ''))) + '"><i>' + (q + 1) + '</i><input data-si="' + si + '" data-q="' + q + '" value="' + esc(v) + '" inputmode="decimal" autocomplete="off"><small class="tlk">' + (kv != null && kv !== '' ? 'ĐA ' + esc(String(kv).split(/[|;]/)[0]) : '&nbsp;') + '</small></label>';
          }
          return h;
        }).join('');
        box.innerHTML =
          '<div class="rp-head"><div class="grow" style="min-width:0"><div class="rp-name">' + (I.s ? esc(I.s.ho + ' ' + I.s.ten) : '<span class="mut">(không rõ tên)</span>') + '</div>' +
          '<div class="row" style="gap:6px;margin-top:3px"><span class="small mut">SBD</span><input class="in sm" id="rsSbd" value="' + esc(res.sbd) + '" inputmode="numeric" style="width:96px"><span class="small mut">Mã</span><input class="in sm" id="rsMade" value="' + esc(res.made) + '" style="width:54px">' + (st.length ? '<button class="btn sm" id="rsPick" title="Chọn học sinh trong danh sách">&#128100;</button>' : '') + '</div></div>' +
          '<div class="right"><div class="score-big">' + (g.noKey ? '—' : fmt(g.score)) + '</div><div class="small mut">' + (g.noKey ? '' : g.parts.map(function (p) { return p.ok + '/' + p.tot; }).join(' · ')) + '</div></div></div>' +
          (I.warns.length ? '<div class="rp-warn">⚠ ' + I.warns.join(' · ') + '</div>' : '') +
          (st.length && !I.s ? '<div class="rp-pick"><div class="row" style="gap:6px"><b class="small">' + (res.sbd ? 'SBD ' + esc(res.sbd) + ' không có trong DS' : 'Thiếu SBD') + ' – chạm tên để gán:</b><input class="in sm grow" id="rsQ" placeholder="Tìm tên…" autocomplete="off" style="min-width:90px"></div><div class="rp-chips" id="rsChips"></div></div>' : '') +
          '<div class="rp-img" id="rsImg"></div>' +
          (tl ? '<div class="rp-tl"><b>P.III</b>' + tl + '</div>' : '') +
          '<div class="rp-act">' + (saved
            ? '<span class="small ok grow">✓ Đã lưu' + (fromCam ? ' · đưa phiếu mới vào để chấm tiếp' : '') + '</span><button class="btn sm danger" id="rsDel">Xoá</button><button class="btn sm" id="rsSkip">' + (fromCam ? 'Ẩn' : 'Ảnh tiếp') + '</button>'
            : '<button class="btn pri grow" id="rsSave">Lưu</button><button class="btn" id="rsSkip">Bỏ qua</button>') + '</div>';
        box.hidden = false;
        var cvs = drawView(g);
        $('#rsImg').appendChild(cvs);
        cvs.onclick = function (e) { tapBubble(e, cvs); };
        $('#rsSbd').onchange = function () { res.sbd = this.value.trim(); changed(); };
        $('#rsMade').onchange = function () { res.made = this.value.trim().toUpperCase(); changed(); };
        if ($('#rsPick')) $('#rsPick').onclick = function () { S.pauseUntil = Date.now() + 120000; pickStudent(ex, function (sbd) { assign(sbd); }); };
        if ($('#rsChips')) {
          var low = function (x) { return String(x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); };
          var has = function (s0) { return (ex.results || []).some(function (r) { return r !== res && Report.sbdKey(r.sbd) === Report.sbdKey(s0.sbd); }); };
          var drawChips = function () {
            var q = low((($('#rsQ') || {}).value || '').trim()).replace(/^7900(?=\d{4}$)/, '');
            var list = st.filter(function (s0) { return !q || low(s0.ho + ' ' + s0.ten + ' ' + s0.sbd).indexOf(q) >= 0; });
            list.sort(function (a, b) { return (has(a) ? 1 : 0) - (has(b) ? 1 : 0); }); // chưa có bài lên trước
            $('#rsChips').innerHTML = list.map(function (s0) { return '<button class="rp-chip' + (has(s0) ? ' done' : '') + '" data-sbd="' + esc(s0.sbd) + '">' + esc(s0.ten) + ' <small>' + esc(s0.ho.split(' ').slice(-1)[0] || '') + ' · ' + esc(s0.sbd) + '</small></button>'; }).join('') || '<span class="small mut">Không thấy</span>';
            $$('.rp-chip', box).forEach(function (b) { b.onclick = function () { assign(b.dataset.sbd); }; });
          };
          $('#rsQ').oninput = drawChips;
          $('#rsQ').onfocus = function () { S.pauseUntil = Date.now() + 60000; };
          $('#rsQ').onblur = function () { S.pauseUntil = Date.now() + 1500; };
          drawChips();
        }
        $$('.rp-tl input', box).forEach(function (inp) {
          inp.onfocus = function () { S.pauseUntil = Date.now() + 60000; };
          inp.onblur = function () { S.pauseUntil = Date.now() + 1500; };
          inp.onchange = function () {
            var si = +inp.dataset.si, q = +inp.dataset.q, v = inp.value.trim().replace('.', ',');
            res.ans[si][q] = v || null; res.edited = res.edited || {}; res.edited['s' + si + '_' + q] = 1; if (res.p3c) delete res.p3c['s' + si + '_' + q];
            if (res.sus) delete res.sus['s' + si + '_' + q];
            changed();
          };
        });
        $$('.rp-head input', box).forEach(function (inp) { inp.onfocus = function () { S.pauseUntil = Date.now() + 60000; }; inp.onblur = function () { S.pauseUntil = Date.now() + 1500; }; });
        if (saved) $('#rsDel').onclick = function () { removeRes(); done(); };
        else $('#rsSave').onclick = function () { commit(rescanOf(ex, res)); };
        $('#rsSkip').onclick = function () { done(); };
      }
      // chạm vào ô tròn trên ảnh để tô / bỏ tô (Phần I, II, III)
      function tapBubble(e, cvs) {
        var rect = cvs.getBoundingClientRect(), x = (e.clientX - rect.left) * cvs.width / rect.width, y = (e.clientY - rect.top) * cvs.height / rect.height;
        var best = null, bd = 1e9;
        (S.panel.marks || []).forEach(function (m) { var d = Math.hypot(m.x - x, m.y - y); if (d < bd) { bd = d; best = m; } });
        if (!best || bd > best.r * 1.8) return;
        var b = best.b, a = res.ans[b.s];
        S.pauseUntil = Date.now() + 2500;
        if (b.t === 'mcq') { a[b.q] = a[b.q] === b.o ? null : b.o; }
        else if (b.t === 'tf') { a[b.q] = (a[b.q] || [null, null, null, null]).slice(); a[b.q][b.sub] = a[b.q][b.sub] === b.v ? null : b.v; }
        else if (b.t === 'short') toggleShort(res, b, r.marks);
        else { toast('Sửa SBD / mã đề ở ô phía trên'); return; }
        if (navigator.vibrate) try { navigator.vibrate(15); } catch (er) { }
        changed();
      }
      function changed() {
        if ((ex.results || []).indexOf(res) >= 0) { save(); persistImg(); }
        paint();
      }
      // gán học sinh (từ danh sách tên) → nếu đang tự lưu mà bài chưa lưu thì lưu luôn
      function assign(sbd) {
        res.sbd = sbd; S.pauseUntil = Date.now() + 800;
        var I1 = info();
        toast('Đã gán ' + (I1.s ? I1.s.ho + ' ' + I1.s.ten : 'SBD ' + sbd));
        if (D.settings.autoSave && (ex.results || []).indexOf(res) < 0 && !I1.warns.some(function (w) { return /trùng/.test(w); })) { commit(I1.dup || null); return; }
        changed();
      }
      function persistImg() {
        if (rc) { var g = Report.grade(T, ex, res); var mk = rectMarks(rc, r, res); saveScanImage(res.id, rc.cv, mk); }
        else saveScanImage(res.id, cv, r.marks);
      }
      function commit(dup) {
        ex.results = ex.results || [];
        var was = ex.results.indexOf(res) >= 0;
        if (dup && dup !== res) { ex.results = ex.results.filter(function (x) { return x !== dup; }); IDB.del(dup.id); }
        ex.results = ex.results.filter(function (x) { return x !== res; }); ex.results.push(res); if (!was) S.saved++; save();
        persistImg(); updCount(); beep();
        S.showing = false;
        if (fromCam) { S.lastKey = S.curKey; S.lastRes = { sbd: res.sbd, made: res.made, ans: res.ans }; S.waitClear = true; S.probe = false; S.clearN = 0; S.waitT = Date.now(); S.savedQuad = S.last; S.stable = 0; loop(); }
        paint();
      }
      function removeRes() {
        ex.results = (ex.results || []).filter(function (x) { return x !== res; }); IDB.del(res.id); S.saved = Math.max(0, S.saved - 1); save(); updCount();
        toast('Đã xoá bài SBD ' + (res.sbd || '?'));
      }
      function done() {
        box.hidden = true; box.innerHTML = ''; S.showing = false; S.panel = null; updCount();
        if (fromCam) { S.lastKey = S.curKey; S.lastRes = { sbd: res.sbd, made: res.made, ans: res.ans }; S.waitClear = true; S.probe = false; S.clearN = 0; S.waitT = Date.now(); S.savedQuad = S.last; S.stable = 0; clearOverlay(); loop(); }
        else nextFile();
      }
      S.panel.done = done;
      var I0 = info();
      // thiếu SBD / SBD không có trong DS: không tự lưu, chờ chạm tên học sinh
      if (D.settings.autoSave && !(st.length && !I0.s)) { if (I0.dup) toast('Tờ này đã chấm trước đó – đã cập nhật bài cũ'); commit(I0.dup || null); return; }
      if (st.length && !I0.s && navigator.vibrate) try { navigator.vibrate([30, 60, 30]); } catch (er) { }
      // chưa lưu (trùng SBD hoặc tắt tự lưu): dừng quét chờ chọn
      S.showing = true;
      paint();
    }

    function showKeyResult(r, cv) {
      var ex = S.ex, T = S.T, box = $('#scanResult');
      var code = S.code || r.made || '0';
      var cfg = Report.cfgOf(T, ex);
      var html = '<h2 style="margin:0 0 6px">Đáp án đọc được</h2><div class="small mut">Mã đề trên phiếu: <b>' + esc(r.made || '—') + '</b></div>' +
        '<label class="f">Lưu vào mã đề</label><input class="in" id="kcCode" value="' + esc(code) + '">' +
        T.sections.map(function (s, i) { return cfg[i].n ? '<div class="small" style="margin-top:6px"><b>' + (T.sections.length > 1 ? 'Phần ' + (i + 1) + ': ' : '') + '</b><code>' + esc(keyToText(T, i, (r.ans[i] || []).slice(0, cfg[i].n))) + '</code></div>' : ''; }).join('') +
        '<div id="kcImg" class="rs-img"></div>';
      box.innerHTML = '<div class="rs-scroll">' + html + '</div><div class="rs-actions"><button class="btn pri big grow" id="kcSave">Lưu đáp án</button><button class="btn big" id="kcSkip">Quét lại</button></div>'; box.hidden = false;
      $('#kcImg').onclick = function () { this.classList.toggle('zoom'); };
      $('#kcImg').appendChild(drawMarks(cv, r.marks, null));
      $('#kcSave').onclick = function () {
        var c = $('#kcCode').value.trim().toUpperCase() || '0';
        ex.keys[c] = r.ans.map(function (a, i) {
          if (T.sections[i].type === 'tf') return a.map(function (q) { return q.map(function (v) { return v && v.length === 1 ? v : null; }); });
          return a.map(function (v) { return v && v.length === 1 || T.sections[i].type === 'short' && v && v !== '?' ? v : null; });
        });
        save(); tabKey.cur = c; toast('Đã lưu đáp án mã đề ' + c);
        box.hidden = true; close(); location.hash = '#/exam/' + ex.id + '/key';
      };
      $('#kcSkip').onclick = function () { box.hidden = true; S.showing = false; S.stable = 0; if (S.stream) loop(); };
    }

    document.addEventListener('visibilitychange', function () { if (!document.hidden && S.stream) video.play().catch(function () { }); });
    $('#scanStart').onclick = function () {
      $('#scanStart').hidden = true;
      if (S.track && S.track.readyState === 'live') {
        // gắn lại luồng camera và cho chạy ngay trong lúc chạm (iPhone cần thao tác của người dùng)
        clog('gắn lại'); video.srcObject = null; video.srcObject = S.stream; video.muted = true;
        var pp = video.play(); if (pp && pp.catch) pp.catch(function () { });
        setTimeout(function () { if (S.stream && !video.videoWidth) camMsg('Camera vẫn chưa hiện hình.' + (iosStandalone() ? ' App mở từ màn hình chính trên iPhone đôi khi không dùng được camera trực tiếp – hãy mở bằng <b>Safari</b>, hoặc dùng nút 📷 để chụp từng phiếu.' : '') + camDiag(), true); }, 2500);
      } else restartCam();
    };
    $('#scanClose').onclick = function () { if (history.state && history.state.scan) history.back(); else close(); };
    window.addEventListener('popstate', function () { if (!$('#scanner').hidden) close(); });
    $('#scanShot').onclick = function () { if (S.stream && video.videoWidth && !S.showing && !S.busy) captureVideo(); };
    $('#scanFile').onchange = function (e) { S.queue = S.queue.concat(Array.prototype.slice.call(e.target.files)); e.target.value = ''; if (!S.showing) { S.showing = true; nextFile(); } };
    $('#scanNative').onchange = function (e) { S.queue = S.queue.concat(Array.prototype.slice.call(e.target.files)); e.target.value = ''; if (!S.showing) { S.showing = true; nextFile(); } };
    $('#scanTorch').onclick = function () { if (!S.track) return; S.torch = !S.torch; S.track.applyConstraints({ advanced: [{ torch: S.torch }] }).catch(function () { toast('Không bật được đèn'); }); };
    return { open: open };
  })();

  // ---------- Đồng bộ tài khoản ----------
  function syncCard() {
    var CS = window.CloudSync;
    var h = '<div class="card" id="syncCard"><h2>Đồng bộ tài khoản</h2>';
    if (!CS || !CS.configured()) {
      return h + '<div class="small mut">Chưa bật. Khi bật, đăng nhập cùng một tài khoản Google trên điện thoại và máy tính thì lớp, đáp án và bài đã chấm sẽ tự đồng bộ giữa các máy. (Cần điền cấu hình Firebase vào <code>js/firebase-config.js</code>.)</div></div>';
    }
    var st = CS.state(), u = CS.user();
    var ago = st.last ? new Date(st.last).toLocaleString('vi-VN') : 'chưa';
    var badge = { on: '<span class="ok">● Đã đồng bộ</span>', sync: '<span class="mut">● Đang đồng bộ…</span>', err: '<span class="bad">● Lỗi</span>', offline: '<span class="mut">● Mất mạng – sẽ gửi khi có mạng</span>' }[st.status] || '';
    if (!u) {
      h += '<div class="small mut">Dùng <b>cùng một tài khoản</b> trên các điện thoại và máy tính để thấy chung dữ liệu. Chưa có tài khoản thì tự đăng ký (miễn phí). Dữ liệu đang có trên máy này sẽ được gộp vào tài khoản.</div>' +
        '<label class="f">Tên đăng nhập</label><input class="in" id="syU" autocomplete="username" autocapitalize="none" spellcheck="false" placeholder="VD: thaykhang">' +
        '<label class="f">Mật khẩu (ít nhất 6 ký tự)</label><input class="in" id="syP" type="password" autocomplete="current-password">' +
        '<div class="grid2" style="margin-top:10px"><button class="btn pri" id="syIn">Đăng nhập</button><button class="btn" id="syReg">Đăng ký</button></div>' +
        '<button class="btn block sm" id="syG" style="margin-top:8px">Hoặc đăng nhập bằng Google</button>';
    } else {
      h += '<div class="row"><div class="grow"><b>' + esc(u.name || u.email) + '</b><div class="small mut">' + esc(u.email || '') + '</div></div><div class="small right">' + badge + '</div></div>' +
        '<div class="small mut" style="margin-top:6px">Lần đồng bộ gần nhất: ' + ago + (CS.pendingCount() ? ' · còn ' + CS.pendingCount() + ' thay đổi chưa gửi' : '') + (CS.imgPending() ? ' · đang gửi ' + CS.imgPending() + ' ảnh phiếu' : '') + '.</div>' +
        '<label class="chk small" style="margin-top:8px"><input type="checkbox" id="syImg"' + (D.settings.syncImg !== false ? ' checked' : '') + '> Đồng bộ cả ảnh phiếu đã chấm (ảnh nén nhỏ, máy khác mở bài nào mới tải ảnh bài đó)</label>' +
        '<div class="grid2" style="margin-top:10px"><button class="btn" id="syNow">&#8635; Đồng bộ ngay</button><button class="btn" id="syOut">Đăng xuất</button></div>';
    }
    if (st.status === 'err' && st.msg) h += '<div class="bad small" style="margin-top:8px">' + esc(st.msg) + '</div>';
    else if (st.msg) h += '<div class="small mut" style="margin-top:8px">' + esc(st.msg) + '</div>';
    return h + '</div>';
  }
  function bindSync() {
    var CS = window.CloudSync; if (!CS || !CS.configured()) return;
    var b;
    var cred = function (reg) {
      var u = $('#syU').value.trim(), p = $('#syP').value;
      if (!u || p.length < 6) { toast('Nhập tên đăng nhập và mật khẩu (ít nhất 6 ký tự)'); return; }
      var go = function () { (reg ? CS.signUp(u, p) : CS.signInPass(u, p)).then(function () { toast(reg ? 'Đã tạo tài khoản ' + u : 'Đã đăng nhập'); }).catch(function (e) { toast(e.message, 4000); }).then(refreshSyncCard); };
      if (reg) confirmBox('Tạo tài khoản <b>' + esc(u) + '</b>? Hãy ghi nhớ mật khẩu – app không lấy lại được mật khẩu nếu quên.', 'Đăng ký').then(function (ok) { if (ok) go(); });
      else go();
    };
    if ((b = $('#syIn'))) b.onclick = function () { cred(false); };
    if ((b = $('#syReg'))) b.onclick = function () { cred(true); };
    if ((b = $('#syP'))) b.onkeydown = function (e) { if (e.key === 'Enter') cred(false); };
    if ((b = $('#syG'))) b.onclick = function () { CS.signIn().catch(function () { }).then(refreshSyncCard); };
    if ((b = $('#syImg'))) b.onchange = function () { D.settings.syncImg = this.checked; save(); if (this.checked) CS.syncNow(); };
    if ((b = $('#syNow'))) b.onclick = function () { CS.syncNow().then(function () { toast('Đã đồng bộ'); }); };
    if ((b = $('#syOut'))) b.onclick = function () {
      confirmBox('Đăng xuất? Dữ liệu vẫn giữ trên máy này và trên tài khoản, nhưng không tự đồng bộ nữa.', 'Đăng xuất').then(function (ok) { if (ok) CS.signOut().then(refreshSyncCard); });
    };
  }
  function refreshSyncCard() {
    var c = $('#syncCard'); if (!c) return;
    var tmp = document.createElement('div'); tmp.innerHTML = syncCard(); c.parentNode.replaceChild(tmp.firstChild, c); bindSync();
  }
  function syncBtnState(st) {
    var b = $('#btnSync'); if (!b) return;
    b.hidden = !window.CloudSync || !CloudSync.configured();
    b.classList.toggle('spin', st.status === 'sync');
    b.classList.toggle('err', st.status === 'err' || st.status === 'offline');
    b.title = st.status === 'err' ? st.msg : st.status === 'out' ? 'Chưa đăng nhập – bấm để đăng nhập' : 'Đồng bộ (Sync)';
  }
  var syncRenderPending = false;
  function syncApplied() {
    try { localStorage.setItem(STORE, JSON.stringify(D)); } catch (e) { }
    tplCache = {};
    var busy = !$('#scanner').hidden || !$('#modal').hidden || (document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName));
    if (busy) { syncRenderPending = true; return; }
    if (/^#\/settings/.test(location.hash)) refreshSyncCard(); else render();
  }
  if (window.CloudSync) {
    CloudSync.onState(function (st) { refreshSyncCard(); syncBtnState(st); });
    syncBtnState(CloudSync.state());
    $('#btnSync').onclick = function () {
      if (!CloudSync.user()) { location.hash = '#/settings'; toast('Đăng nhập để đồng bộ'); return; }
      $('#btnSync').classList.add('spin');
      CloudSync.syncNow().then(function () { toast(CloudSync.state().status === 'err' ? CloudSync.state().msg : 'Đã đồng bộ'); });
    };
    CloudSync.init({
      get: function () { return D; }, applied: syncApplied,
      imgGet: IDB.get, imgPut: IDB.put, imgDel: IDB.del, imgKeys: IDB.unsent,
      imgSyncOn: function () { return D.settings.syncImg !== false; },
      examOf: function (rid) { for (var i = 0; i < D.exams.length; i++) if ((D.exams[i].results || []).some(function (r) { return r.id === rid; })) return D.exams[i].id; return null; }
    });
    window.addEventListener('hashchange', function () { syncRenderPending = false; });
    document.addEventListener('focusout', function () { if (syncRenderPending && $('#scanner').hidden && $('#modal').hidden) { syncRenderPending = false; setTimeout(render, 50); } });
  }

  // iPhone bỏ qua user-scalable=no trong Safari: chặn co giãn bằng 2 ngón và chạm đúp để phóng to
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (ev) { document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false }); });
  var lastTouch = 0;
  document.addEventListener('touchend', function (e) { var now = Date.now(); if (now - lastTouch < 300 && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) e.preventDefault(); lastTouch = now; }, { passive: false });

  // ---------- Khởi động ----------
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(function () { });
  }
  // v1.18.1: app mở sẵn lâu ngày vẫn chạy bản cũ → khi mở lại app / mỗi 15 phút so với bản trên web, có bản mới thì hiện nút Cập nhật
  var updT = 0;
  function newer(a, b) { a = a.split('.'); b = b.split('.'); for (var i = 0; i < 3; i++) { if (+a[i] !== +b[i]) return +a[i] > +b[i]; } return false; }
  function checkUpdate() {
    if (document.hidden || $('#updBar') || Date.now() - updT < 60000) return;
    updT = Date.now();
    fetch('sw.js?t=' + updT, { cache: 'no-store' }).then(function (r) { return r.ok ? r.text() : ''; }).then(function (t) {
      var m = /cbt-(\d+\.\d+\.\d+)/.exec(t);
      if (!m || !newer(m[1], VERSION) || $('#updBar')) return;
      var b = document.createElement('div'); b.id = 'updBar'; b.className = 'upd-bar';
      b.innerHTML = '<span class="grow">Có bản mới ' + m[1] + ' (đang dùng ' + VERSION + ')</span><button class="btn sm pri">Cập nhật</button>';
      b.querySelector('button').onclick = function () { location.reload(); };
      document.body.appendChild(b);
    }).catch(function () { });
  }
  document.addEventListener('visibilitychange', checkUpdate);
  setInterval(checkUpdate, 15 * 60000);
  setTimeout(checkUpdate, 3000);
  render();
  window.ChamBaiThi = { D: function () { return D; }, Scan: Scan, render: render };
})();
