/* Bộ quét phiếu: tìm 4 ô vuông góc + ô phụ, nắn phối cảnh, đọc ô tô.
   Dùng được cho mọi mẫu trong templates.js. Không cần thư viện ngoài. */
(function (root) {
  'use strict';

  // ---------- Ảnh xám ----------
  function grayFromRGBA(data, w, h, channel) {
    var g = new Uint8Array(w * h), i, j;
    if (channel === 'red') for (i = 0, j = 0; j < g.length; i += 4, j++) g[j] = data[i];
    else for (i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    return { g: g, w: w, h: h };
  }
  function downscale(img, maxSide) {
    var s = Math.max(img.w, img.h) / maxSide;
    if (s <= 1) return { g: img.g, w: img.w, h: img.h, s: 1 };
    var w = Math.round(img.w / s), h = Math.round(img.h / s), g = new Uint8Array(w * h);
    var k = Math.max(1, Math.floor(s));
    for (var y = 0; y < h; y++) {
      var sy = Math.min(img.h - k, Math.floor(y * s));
      for (var x = 0; x < w; x++) {
        var sx = Math.min(img.w - k, Math.floor(x * s)), sum = 0;
        for (var dy = 0; dy < k; dy++) { var row = (sy + dy) * img.w + sx; for (var dx = 0; dx < k; dx++) sum += img.g[row + dx]; }
        g[y * w + x] = sum / (k * k);
      }
    }
    return { g: g, w: w, h: h, s: img.w / w };
  }

  // ---------- Nhị phân hoá thích nghi + tìm thành phần liên thông ----------
  function components(img) {
    var w = img.w, h = img.h, g = img.g;
    var I = new Float64Array((w + 1) * (h + 1));
    for (var y = 0; y < h; y++) {
      var rs = 0;
      for (var x = 0; x < w; x++) { rs += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + rs; }
    }
    var win = Math.max(15, Math.round(Math.max(w, h) / 14)), hw = win >> 1;
    var bin = new Uint8Array(w * h);
    for (y = 0; y < h; y++) {
      var y0 = Math.max(0, y - hw), y1 = Math.min(h, y + hw + 1);
      for (x = 0; x < w; x++) {
        var x0 = Math.max(0, x - hw), x1 = Math.min(w, x + hw + 1);
        var area = (y1 - y0) * (x1 - x0);
        var sum = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0];
        var v = g[y * w + x];
        if (v * area < sum * 0.78 && v < 170) bin[y * w + x] = 1;
      }
    }
    var lab = new Int32Array(w * h), comps = [], stack = new Int32Array(w * h), pix = new Int32Array(w * h), id = 0;
    for (var p = 0; p < w * h; p++) {
      if (!bin[p] || lab[p]) continue;
      id++;
      var sp = 0, n = 0, sx = 0, sy = 0, minx = w, maxx = 0, miny = h, maxy = 0, np = 0;
      stack[sp++] = p; lab[p] = id;
      while (sp) {
        var q = stack[--sp], qx = q % w, qy = (q - qx) / w;
        n++; sx += qx; sy += qy; pix[np++] = q;
        if (qx < minx) minx = qx; if (qx > maxx) maxx = qx; if (qy < miny) miny = qy; if (qy > maxy) maxy = qy;
        if (qx > 0 && bin[q - 1] && !lab[q - 1]) { lab[q - 1] = id; stack[sp++] = q - 1; }
        if (qx < w - 1 && bin[q + 1] && !lab[q + 1]) { lab[q + 1] = id; stack[sp++] = q + 1; }
        if (qy > 0 && bin[q - w] && !lab[q - w]) { lab[q - w] = id; stack[sp++] = q - w; }
        if (qy < h - 1 && bin[q + w] && !lab[q + w]) { lab[q + w] = id; stack[sp++] = q + w; }
      }
      if (n < 6) continue;
      var bw = maxx - minx + 1, bh = maxy - miny + 1;
      var cx = sx / n, cy = sy / n;
      var asp = bw / bh, fill = n / (bw * bh);
      var solid = lab[Math.round(cy) * w + Math.round(cx)] === id;
      if (asp > 0.45 && asp < 2.2 && fill > 0.45 && solid && n < w * h * 0.02) {
        var mr = 0;
        for (var t = 0; t < np; t++) { var px = pix[t] % w, py = (pix[t] - px) / w, d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy); if (d2 > mr) mr = d2; }
        var sq = (Math.sqrt(mr) + 0.5) / Math.sqrt(n);   // vuông ≈ 0.71, tròn ≈ 0.56
        comps.push({ x: cx, y: cy, a: n, bw: bw, bh: bh, fill: fill, sq: sq });
      }
    }
    return comps;
  }

  // ---------- Đại số ----------
  function solve(A, b) {
    var n = b.length, M = A.map(function (r, i) { return r.concat([b[i]]); });
    for (var c = 0; c < n; c++) {
      var piv = c;
      for (var r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      if (Math.abs(M[piv][c]) < 1e-12) return null;
      var t = M[c]; M[c] = M[piv]; M[piv] = t;
      for (r = 0; r < n; r++) {
        if (r === c) continue;
        var f = M[r][c] / M[c][c];
        for (var k = c; k <= n; k++) M[r][k] -= f * M[c][k];
      }
    }
    return M.map(function (r, i) { return r[n] / r[i]; });
  }
  function homography(src, dst) {
    var A = [], b = [];
    for (var i = 0; i < 4; i++) {
      var x = src[i][0], y = src[i][1], u = dst[i][0], v = dst[i][1];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v);
    }
    var h = solve(A, b);
    if (!h) return null;
    h.push(1);
    return h;
  }
  function applyH(H, x, y) {
    var d = H[6] * x + H[7] * y + 1;
    return [(H[0] * x + H[1] * y + H[2]) / d, (H[3] * x + H[4] * y + H[5]) / d];
  }
  function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
  function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }

  // ---------- Lưới tra cứu nhanh các thành phần ----------
  function buildIndex(comps, cell) {
    var idx = {};
    comps.forEach(function (c) {
      var k = Math.floor(c.x / cell) + ',' + Math.floor(c.y / cell);
      (idx[k] = idx[k] || []).push(c);
    });
    return {
      near: function (x, y, R, fn) {
        var gx0 = Math.floor((x - R) / cell), gx1 = Math.floor((x + R) / cell), gy0 = Math.floor((y - R) / cell), gy1 = Math.floor((y + R) / cell);
        var best = null, bd = R;
        for (var gx = gx0; gx <= gx1; gx++) for (var gy = gy0; gy <= gy1; gy++) {
          var arr = idx[gx + ',' + gy]; if (!arr) continue;
          for (var i = 0; i < arr.length; i++) {
            var c = arr[i], d = Math.hypot(c.x - x, c.y - y);
            if (d < bd && fn(c)) { bd = d; best = c; }
          }
        }
        return best;
      }
    };
  }

  // ---------- Tìm phiếu ----------
  function detect(img, T) {
    var comps = components(img);
    if (comps.length < 4) return null;
    var idx = buildIndex(comps, 24);
    var C = T.corners, cs = T.cornerSize;
    var uW = (dist(C[0], C[1]) + dist(C[3], C[2])) / 2, uH = (dist(C[0], C[3]) + dist(C[1], C[2])) / 2;
    var minA = 25, maxA = img.w * img.h * 0.012;
    var pool = comps.filter(function (c) { return c.a >= minA && c.a <= maxA && c.fill > 0.55 && c.sq > 0.625; });
    if (pool.length < 4) return null;
    // Ứng viên góc: các khối lớn nhất + các khối nằm ngoài cùng theo 4 hướng chéo
    var big = pool.slice().sort(function (a, b) { return b.a - a.a; });
    var aRef = big[Math.min(big.length - 1, 3)].a * 0.2;
    var pool2 = pool.filter(function (c) { return c.a >= aRef; });
    var pick = {};
    big.slice(0, 8).forEach(function (c) { pick[pool.indexOf(c)] = c; });
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(function (dv) {
      pool2.slice().sort(function (a, b) { return (dv[0] * b.x + dv[1] * b.y) - (dv[0] * a.x + dv[1] * a.y); })
        .slice(0, 7).forEach(function (c) { pick[pool.indexOf(c)] = c; });
    });
    var cand = Object.keys(pick).map(function (k) { return pick[k]; });
    if (typeof DBG !== 'undefined') global.NC = cand.map(function (c) { return [Math.round(c.x), Math.round(c.y), c.a]; });
    if (cand.length < 4) return null;
    var best = null, n = cand.length;
    for (var a = 0; a < n; a++) for (var b = a + 1; b < n; b++) for (var c = b + 1; c < n; c++) for (var d = c + 1; d < n; d++) {
      var q = [cand[a], cand[b], cand[c], cand[d]];
      var amin = Math.min(q[0].a, q[1].a, q[2].a, q[3].a), amax = Math.max(q[0].a, q[1].a, q[2].a, q[3].a);
      if (amax > amin * 3.2) continue;
      var mx = (q[0].x + q[1].x + q[2].x + q[3].x) / 4, my = (q[0].y + q[1].y + q[2].y + q[3].y) / 4;
      q.sort(function (u, v) { return Math.atan2(u.y - my, u.x - mx) - Math.atan2(v.y - my, v.x - mx); });
      var P = q.map(function (u) { return [u.x, u.y]; });
      var ok = true, sgn = 0;
      for (var i = 0; i < 4; i++) {
        var cr = cross(P[i], P[(i + 1) % 4], P[(i + 2) % 4]);
        if (sgn === 0) sgn = Math.sign(cr); else if (Math.sign(cr) !== sgn) { ok = false; break; }
      }
      if (!ok) continue;
      var qa = Math.abs(cross(P[0], P[1], P[2]) + cross(P[0], P[2], P[3])) / 2;
      if (qa < img.w * img.h * 0.12) continue;
      var sides = [dist(P[0], P[1]), dist(P[1], P[2]), dist(P[2], P[3]), dist(P[3], P[0])];
      if (Math.min.apply(null, sides) < 0.3 * Math.max.apply(null, sides)) continue;
      if (Math.min(sides[0], sides[2]) < 0.6 * Math.max(sides[0], sides[2]) || Math.min(sides[1], sides[3]) < 0.6 * Math.max(sides[1], sides[3])) continue;
      for (var rot = 0; rot < 4; rot++) {
        var R = [P[rot], P[(rot + 1) % 4], P[(rot + 2) % 4], P[(rot + 3) % 4]];
        var pw = (dist(R[0], R[1]) + dist(R[3], R[2])) / 2, ph = (dist(R[0], R[3]) + dist(R[1], R[2])) / 2;
        var ratio = (pw / ph) / (uW / uH);
        if (ratio < 0.6 || ratio > 1.65) continue;
        var H = homography(C, R);
        if (!H) continue;
        var scale = Math.sqrt(qa / (uW * uH));
        var cmA = Math.pow(cs * scale, 2);
        var cornerOk = q.every(function (u) { return u.a > cmA * 0.3 && u.a < cmA * 2.6; });
        if (!cornerOk) continue;
        var foundList = matchExtras(T, H, idx, scale, null);
        if (foundList.length >= 2) {
          var more = matchExtras(T, H, idx, scale, makeMapper({ H: H, extras: foundList, cornersU: C }));
          if (more.length > foundList.length) foundList = more;
        }
        var found = foundList.length;
        var score = found + qa / (img.w * img.h);
        if (typeof DBG !== 'undefined') DBG.push({ score: score, R: R });
        if (!best || score > best.score) best = { score: score, found: found, corners: R, H: H, extras: foundList, scale: scale };
      }
    }
    if (!best) return null;
    best.cornersU = C;
    var need = Math.min(2, T.extras.length);
    if (best.found < need) return null;
    return best;
  }

  function matchExtras(T, H, idx, scale, mapper) {
    var list = [];
    T.extras.forEach(function (e) {
      var p = mapper ? mapper(e[0], e[1]) : applyH(H, e[0], e[1]), s = e[2] * scale, ea = s * s;
      var m = idx.near(p[0], p[1], Math.max(5, s * (mapper ? 1.2 : 1.8)), function (u) { return u.a > ea * 0.3 && u.a < ea * 2.6 && u.sq > 0.63; });
      if (m) list.push({ u: [e[0], e[1]], p: [m.x, m.y] });
    });
    return list;
  }

  // Ánh xạ toạ độ mẫu -> ảnh, có bù cong giấy theo các ô phụ tìm được
  function makeMapper(det, mul) {
    mul = mul || 1;
    var H = det.H, res = [];
    det.extras.forEach(function (e) {
      var p = applyH(H, e.u[0], e.u[1]);
      res.push({ u: e.u, dx: e.p[0] - p[0], dy: e.p[1] - p[1] });
    });
    // v1.16: dùng toàn bộ ô đen (4 góc + mọi ô phụ) khớp một mặt cong trơn → định vị đều cả phiếu,
    // kể cả vùng SBD / mã đề và hai mép giấy; ô phụ bắt nhầm bị loại. Không khớp được thì dùng cách cũ.
    var fitR = res.length ? fitResidual(res, det.cornersU) : null;
    if (fitR) return function (x, y) {
      var p = applyH(H, x, y), d = fitR(x, y);
      return [(p[0] + d[0]) * mul, (p[1] + d[1]) * mul];
    };
    return function (x, y) {
      var p = applyH(H, x, y);
      if (res.length) {
        var sw = 0, sx = 0, sy = 0;
        for (var i = 0; i < res.length; i++) {
          var d2 = Math.pow(res[i].u[0] - x, 2) + Math.pow(res[i].u[1] - y, 2) + 1;
          var w = 1 / (d2 * d2);
          sw += w; sx += w * res[i].dx; sy += w * res[i].dy;
        }
        // trọng số của 4 góc (sai lệch 0)
        det.cornersU.forEach(function (c) {
          var d2 = Math.pow(c[0] - x, 2) + Math.pow(c[1] - y, 2) + 1;
          sw += 1 / (d2 * d2);
        });
        p[0] += sx / sw; p[1] += sy / sw;
      }
      return [p[0] * mul, p[1] * mul];
    };
  }

  // ---------- Bản đồ độ sáng nền giấy ----------
  function whiteMap(img) {
    var cs = Math.max(10, Math.round(Math.max(img.w, img.h) / 36));
    var nx = Math.ceil(img.w / cs), ny = Math.ceil(img.h / cs), v = new Float32Array(nx * ny), hist = new Uint32Array(256);
    for (var cy = 0; cy < ny; cy++) for (var cx = 0; cx < nx; cx++) {
      hist.fill(0); var cnt = 0;
      for (var y = cy * cs; y < Math.min(img.h, (cy + 1) * cs); y += 2) for (var x = cx * cs; x < Math.min(img.w, (cx + 1) * cs); x += 2) { hist[img.g[y * img.w + x]]++; cnt++; }
      var target = cnt * 0.85, acc = 0, k = 0;
      for (k = 0; k < 256; k++) { acc += hist[k]; if (acc >= target) break; }
      v[cy * nx + cx] = k;
    }
    var m = new Float32Array(nx * ny);
    for (cy = 0; cy < ny; cy++) for (cx = 0; cx < nx; cx++) {
      var mx = 0;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        var xx = cx + dx, yy = cy + dy;
        if (xx >= 0 && yy >= 0 && xx < nx && yy < ny) mx = Math.max(mx, v[yy * nx + xx]);
      }
      m[cy * nx + cx] = Math.max(40, mx);
    }
    return function (x, y) {
      var fx = Math.min(nx - 1, Math.max(0, x / cs - 0.5)), fy = Math.min(ny - 1, Math.max(0, y / cs - 0.5));
      var x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(nx - 1, x0 + 1), y1 = Math.min(ny - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
      return (m[y0 * nx + x0] * (1 - ax) + m[y0 * nx + x1] * ax) * (1 - ay) + (m[y1 * nx + x0] * (1 - ax) + m[y1 * nx + x1] * ax) * ay;
    };
  }
  function bil(img, x, y) {
    if (x < 0 || y < 0 || x >= img.w - 1 || y >= img.h - 1) return 255;
    var x0 = x | 0, y0 = y | 0, ax = x - x0, ay = y - y0, i = y0 * img.w + x0, g = img.g;
    return (g[i] * (1 - ax) + g[i + 1] * ax) * (1 - ay) + (g[i + img.w] * (1 - ax) + g[i + img.w + 1] * ax) * ay;
  }
  var OFF = (function () { var o = []; for (var i = -3; i <= 3; i++) for (var j = -3; j <= 3; j++) if (i * i + j * j <= 9.5) o.push([i / 3, j / 3]); return o; })();
  function darkness(img, wm, map, x, y, r) {
    var s = 0, c = map(x, y);
    for (var k = 0; k < OFF.length; k++) { var p = map(x + OFF[k][0] * r, y + OFF[k][1] * r); s += bil(img, p[0], p[1]); }
    var v = s / OFF.length, w = wm(c[0], c[1]);
    return Math.max(0, Math.min(1, 1 - v / w));
  }

  // Độ đậm so với nền giấy NGAY QUANH ô (vòng ngoài ô): không bị ảnh hưởng khi ánh sáng chỗ sáng chỗ tối
  var RING2 = (function () { var o = []; for (var i = 0; i < 24; i++) o.push([Math.cos(i * Math.PI / 12), Math.sin(i * Math.PI / 12)]); return o; })();
  function localDark(img, wm, map, x, y, r) {
    var s = 0;
    for (var k = 0; k < OFF.length; k++) { var p = map(x + OFF[k][0] * r * 0.58, y + OFF[k][1] * r * 0.58); s += bil(img, p[0], p[1]); }
    var v = s / OFF.length, ring = [];
    for (var j = 0; j < RING2.length; j++) { var q = map(x + RING2[j][0] * r * 1.55, y + RING2[j][1] * r * 1.55); ring.push(bil(img, q[0], q[1])); }
    ring.sort(function (a, b) { return a - b; });
    var lw = ring[Math.floor(ring.length * 0.7)], c = map(x, y), gw = wm(c[0], c[1]);
    // nền cục bộ không được tối hơn nhiều so với nền chung (tránh lấy nhầm ô bên cạnh đã tô)
    lw = Math.max(lw, gw * 0.55);
    return Math.max(0, Math.min(1, 1 - v / lw));
  }

  // ---------- Nắn cục bộ theo vòng tròn in sẵn ----------
  var RING = (function () { var o = []; for (var i = 0; i < 20; i++) o.push([Math.cos(i * Math.PI / 10), Math.sin(i * Math.PI / 10)]); return o; })();
  function ringScore(img, map, g, dx, dy) {
    var s = 0, n = 0;
    for (var i = 0; i < g.length; i++) {
      var b = g[i].b;
      for (var k = 0; k < RING.length; k++) {
        var p = map(b.x + dx + RING[k][0] * b.r, b.y + dy + RING[k][1] * b.r);
        s += bil(img, p[0], p[1]); n++;
      }
    }
    return 255 - s / n;
  }
  function refineGroup(img, map, g) {
    var r = g[0].b.r, s0 = ringScore(img, map, g, 0, 0), best = { s: s0, dx: 0, dy: 0 };
    var st = r * 0.15;
    for (var iy = -4; iy <= 4; iy++) for (var ix = -4; ix <= 4; ix++) {
      if (!ix && !iy) continue;
      var sc = ringScore(img, map, g, ix * st, iy * st);
      if (sc > best.s) best = { s: sc, dx: ix * st, dy: iy * st };
    }
    if (best.s - s0 > Math.max(2, 0.08 * s0)) return best;
    return { dx: 0, dy: 0 };
  }

  // ---------- Đọc phiếu ----------
  function pick(items, thr, rel) {
    var m = 0; items.forEach(function (it) { if (it.f > m) m = it.f; });
    if (m < thr) return { v: null };
    var sel = items.filter(function (it) { return it.f >= Math.max(thr, m * (rel || 0.6)); });
    sel.forEach(function (it) { it.b.on = true; });
    return { v: sel.map(function (it) { return it.b.v != null ? it.b.v : it.b.o; }).join('') };
  }

  function read(img, det, T, opts) {
    opts = opts || {};
    var thr = opts.thr || 0.33;
    var map = makeMapper(det, 1);
    var wm = whiteMap(img);
    var cs = T.cornerSize;
    var bref = 0;
    T.corners.forEach(function (c) { bref += darkness(img, wm, map, c[0], c[1], cs * 0.28); });
    bref /= 4;
    var groups = {}, B = [];
    T.bubbles.forEach(function (b0) {
      var b = Object.assign({}, b0), k;
      if (b.t === 'sbd' || b.t === 'made') k = b.t + '|' + b.col;
      else if (b.t === 'mcq') k = 'm|' + b.s + '|' + b.q;
      else if (b.t === 'tf') k = 't|' + b.s + '|' + b.q + '|' + b.sub;
      else k = 's|' + b.s + '|' + b.q + '|' + b.col;
      var x = { b: b, on: false };
      (groups[k] = groups[k] || []).push(x); B.push(x);
    });
    var ringImg = opts.ringImg || img;
    var qGroups = {};
    Object.keys(groups).forEach(function (k) { if (k[0] === 't') { var qk = k.replace(/\|\d+$/, ''); (qGroups[qk] = qGroups[qk] || []).push.apply(qGroups[qk] = qGroups[qk] || [], groups[k]); } });
    var qOff = {};
    Object.keys(groups).forEach(function (k) {
      var g = groups[k], off;
      if (opts.noRefine) off = { dx: 0, dy: 0 };
      else if (k[0] === 't') { var qk = k.replace(/\|\d+$/, ''); off = qOff[qk] || (qOff[qk] = refineGroup(ringImg, map, qGroups[qk])); }
      else off = refineGroup(ringImg, map, g);
      g.forEach(function (x) {
        var b = x.b, bx = b.x + off.dx, by = b.y + off.dy;
        var p = map(bx, by), e = map(bx + b.r, by);
        x.d = b.t === 'short' && !opts.noLocal ? localDark(img, wm, map, bx, by, b.r) : darkness(img, wm, map, bx, by, b.r * 0.58); x.px = p[0]; x.py = p[1]; x.pr = Math.hypot(e[0] - p[0], e[1] - p[1]);
      });
    });
    var ds = B.map(function (x) { return x.d; }).sort(function (a, b) { return a - b; });
    var base = ds[Math.floor(ds.length * 0.4)] || 0;
    var span = Math.max(0.2, bref - base);
    var out = { sbd: '', made: '', ans: T.sections.map(function (s) { var a = []; for (var i = 0; i < s.n; i++) a.push(s.type === 'tf' ? [null, null, null, null] : (s.type === 'short' ? ['', '', '', ''] : null)); return a; }) };
    var sbdCols = [], madeCols = [];
    // v1.16: ô SBD / mã đề có chữ số in sẵn bên trong (0, 8, 9 nhiều mực hơn 1, 7) → cột bỏ trống vẫn có ô
    // "đậm hơn" và bị đọc ảo. Ước lượng phần mực in thêm của từng hàng chữ số từ các cột cùng hàng
    // (đa số cột không tô hàng đó) rồi trừ đi, có giới hạn để ô tô thật vẫn đủ đậm.
    var inkOff = {};
    (function () {
      var rows = {}, all = [];
      B.forEach(function (x) { if (x.b.t === 'sbd' || x.b.t === 'made') (rows[x.b.v] = rows[x.b.v] || []).push(x.d); });
      var keys = Object.keys(rows).filter(function (v) { return rows[v].length >= 4; }); // chỉ hàng có đủ nhiều cột để so
      if (keys.length < 5) return;
      var q = {};
      keys.forEach(function (v) { var a = rows[v].slice().sort(function (u, w) { return u - w; }); q[v] = a[Math.min(a.length - 1, 1)]; all.push(q[v]); });
      all.sort(function (u, w) { return u - w; });
      var mid = all[Math.floor(all.length / 2)];
      keys.forEach(function (v) { inkOff[v] = Math.max(0, Math.min(0.2 * span, q[v] - mid)); });
    })();
    Object.keys(groups).forEach(function (k) {
      var g = groups[k], b0 = g[0].b;
      // nền cục bộ = ô sáng nhất trong nhóm (bù bóng đổ), không vượt quá mức nền chung quá nhiều
      var loc = Math.min.apply(null, g.map(function (x) { return x.d; }));
      var ref = Math.min(loc, base + 0.5 * span);
      if (g.length < 3) ref = Math.min(ref, base + 0.15);
      var idg = b0.t === 'sbd' || b0.t === 'made';
      if (idg) { var adj = g.map(function (x) { return x.d - (inkOff[x.b.v] || 0); }); ref = Math.min(Math.min.apply(null, adj), base + 0.5 * span); }
      // sau khi trừ mực chữ số, ô trống SBD/mã đề còn rất nhạt → nới ngưỡng một chút để ô tô nhạt vẫn nhận
      var idk = idg ? 0.8 : 1;
      g.forEach(function (x) { x.f = Math.max(0, (x.d - (idg ? inkOff[x.b.v] || 0 : 0) - ref) / span / idk); });
      var r = pick(g.map(function (x) { return { f: x.f, b: x.b }; }), b0.t === 'short' ? thr + 0.04 : thr, b0.t === 'short' ? 0.72 : 0.6);
      g.forEach(function (x) { x.on = !!x.b.on; });
      if (b0.t === 'sbd') sbdCols[b0.col] = r.v;
      else if (b0.t === 'made') madeCols[b0.col] = r.v;
      else if (b0.t === 'mcq') out.ans[b0.s][b0.q] = r.v;
      else if (b0.t === 'tf') out.ans[b0.s][b0.q][b0.sub] = r.v;
      else out.ans[b0.s][b0.q][b0.col] = r.v == null ? '' : r.v;
    });
    function idStr(cols, n) {
      var s = '';
      for (var i = 0; i < n; i++) { var v = cols[i]; s += v == null ? '' : (v.length > 1 ? '?' : v); }
      return s;
    }
    // v1.18: phiếu 8 cột SBD có thể tô 7900xxxx (đủ 8 cột) hoặc chỉ xxxx (4 cột bất kì, thường là 4 cột đầu hoặc cuối).
    // 4 cột đầu nhìn ra là 7900 (≥ 2 cột rõ, không cột nào trái) thì bù cột mờ / tô đôi ở phần 7900;
    // cột trống trong 4 số cuối ghi "?" để báo chưa rõ SBD, không dồn số lại thành SBD khác.
    function sbdStr(cols, n) {
      if (n !== 8) return idStr(cols, n);
      var pre = '7900', hit = 0, bad = 0, tail = '', nt = 0;
      for (var i = 0; i < 4; i++) { var v = cols[i]; if (v == null) continue; if (v === pre[i]) hit++; else if (v.indexOf(pre[i]) < 0) bad++; }
      for (var j = 4; j < 8; j++) { var u = cols[j]; if (u != null) nt++; tail += u == null || u.length > 1 ? '?' : u; }
      return hit >= 2 && !bad && nt ? pre + tail : idStr(cols, n);
    }
    out.sbd = sbdStr(sbdCols, T.sbd.cols);
    out.made = idStr(madeCols, T.made.cols);
    // v1.14 (cách của NKZip): đọc lại cùng khung hình ở vài mức ngưỡng khác để bỏ phiếu (SBD, mã đề, Phần I, II).
    // Phần III không đọc lại ở đây – đã có bước lấy trung bình độ đậm qua các khung hình + sửa theo dạng đáp án.
    if (opts.thrs && opts.thrs.length) {
      out.alts = opts.thrs.map(function (mul) {
        var t = thr * mul, sc = [], mc = [], ans = out.ans.map(function (sec) { return sec.map(function (q) { return Array.isArray(q) ? q.slice() : q; }); });
        Object.keys(groups).forEach(function (k) {
          var g = groups[k], b0 = g[0].b;
          if (b0.t === 'short') return;
          var m = 0; g.forEach(function (x) { if (x.f > m) m = x.f; });
          var v = null;
          if (m >= t) v = g.filter(function (x) { return x.f >= Math.max(t, m * 0.6); }).map(function (x) { return x.b.v != null ? x.b.v : x.b.o; }).join('');
          if (b0.t === 'sbd') sc[b0.col] = v;
          else if (b0.t === 'made') mc[b0.col] = v;
          else if (b0.t === 'mcq') ans[b0.s][b0.q] = v;
          else if (b0.t === 'tf') ans[b0.s][b0.q][b0.sub] = v;
        });
        return { sbd: sbdStr(sc, T.sbd.cols), made: idStr(mc, T.made.cols), ans: ans };
      });
    }
    // trả lời ngắn: ghép các cột
    T.sections.forEach(function (s, si) {
      if (s.type !== 'short') return;
      out.ans[si] = out.ans[si].map(function (cols) {
        if (cols.some(function (c) { return c && c.length > 1; })) return '?';
        var str = cols.join('');
        return str || null;
      });
    });
    out.marks = B.map(function (x) { return { x: x.px, y: x.py, r: x.pr, on: x.on, f: Math.round((x.f || 0) * 1000) / 1000, b: x.b }; });
    out.quality = { base: base, black: bref, extras: det.found + '/' + T.extras.length };
    return out;
  }

  // ---------- Độ nét (cách của NKZip): đo độ rộng mép ở 4 ô vuông góc ----------
  // Mép càng nhoè thì (sáng − tối) / độ dốc lớn nhất càng lớn. Chia cho cạnh ô góc để không phụ thuộc phiếu xa hay gần.
  // Ảnh nét ≈ 0,08–0,15; ảnh rung / mất nét ≈ 0,3 trở lên. Trả về 1 nếu không đo được.
  var HG = new Uint32Array(256);
  function sharpness(img, corners, side) {
    var w = img.w, h = img.h, g = img.g, ds = [];
    corners.forEach(function (c) {
      var R = side * 0.85, x0 = Math.max(1, Math.round(c[0] - R)), x1 = Math.min(w - 2, Math.round(c[0] + R));
      var y0 = Math.max(1, Math.round(c[1] - R)), y1 = Math.min(h - 2, Math.round(c[1] + R));
      if (x1 - x0 < 6 || y1 - y0 < 6) return;
      var mn = 255, mx = 0, n = 0;
      HG.fill(0);
      for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
        var p = y * w + x, v = g[p];
        if (v < mn) mn = v; if (v > mx) mx = v;
        HG[Math.max(Math.abs(g[p + 1] - g[p - 1]), Math.abs(g[p + w] - g[p - w])) >> 1]++; n++;
      }
      if (mx - mn < 50) return;
      var can = n * 0.02, g98 = 255, acc = 0;
      for (; g98 > 0; g98--) { acc += HG[g98]; if (acc >= can) break; }
      ds.push((mx - mn) / Math.max(1, g98) / Math.max(4, side));
    });
    if (!ds.length) return 1;
    ds.sort(function (a, b) { return a - b; });
    return ds[ds.length >> 1];
  }

  // ---------- Có tay / vật che phiếu, phiếu quá tối? (cách của NKZip) ----------
  // Đo các điểm giấy trắng nằm GIỮA hai ô tròn liền nhau. Coi là bị che khi:
  //  - có MÀU DA (ngả đỏ hơn hẳn màu giấy, lục hơn lam) ở ≥ 4% số điểm; hoặc
  //  - một mảng (1 trong 3×4 ô chia đều vùng tô) có ≥ 60% điểm rất tối (ống tay áo, vật đen đè lên).
  function paperPoints(T) {
    if (T._paperPts) return T._paperPts;
    var groups = {}, pts = [];
    T.bubbles.forEach(function (b) {
      var k = b.t === 'mcq' ? 'm' + b.s + '|' + b.q : b.t === 'tf' ? 't' + b.s + '|' + b.q + '|' + b.sub : b.t === 'short' ? 's' + b.s + '|' + b.q + '|' + Math.round(b.y * 10) : b.t + '|' + b.col;
      (groups[k] = groups[k] || []).push(b);
    });
    Object.keys(groups).forEach(function (k) {
      var g = groups[k].slice();
      var horiz = (Math.max.apply(null, g.map(function (b) { return b.x; })) - Math.min.apply(null, g.map(function (b) { return b.x; }))) >= (Math.max.apply(null, g.map(function (b) { return b.y; })) - Math.min.apply(null, g.map(function (b) { return b.y; })));
      g.sort(function (a, b) { return horiz ? a.x - b.x : a.y - b.y; });
      for (var i = 1; i < g.length; i++) {
        var a = g[i - 1], b = g[i], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > (a.r + b.r) * 1.4 && d < (a.r + b.r) * 3.0) pts.push([(a.x + b.x) / 2, (a.y + b.y) / 2]);
      }
    });
    T._paperPts = pts;
    return pts;
  }
  function coverCheck(id, T, warp) {
    var pts = paperPoints(T);
    if (pts.length < 12) return { paper: 255, skin: 0, block: 0, che: false };
    var map = warpMapper(warp), W = id.width, H = id.height, d = id.data, gt = [], cr = [], cg = [];
    pts.forEach(function (p) {
      var q = map(p[0], p[1]), x0 = Math.round(q[0]), y0 = Math.round(q[1]), s = 0, c = 0, e = 0, n = 0;
      for (var y = y0 - 1; y <= y0 + 1; y++) for (var x = x0 - 1; x <= x0 + 1; x++) if (x >= 0 && y >= 0 && x < W && y < H) {
        var i = (y * W + x) * 4; s += (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8; c += d[i] - d[i + 2]; e += d[i + 1] - d[i + 2]; n++;
      }
      gt.push(n ? s / n : 0); cr.push(n ? c / n : 0); cg.push(n ? e / n : 0);
    });
    var xep = gt.slice().sort(function (u, v) { return u - v; }), paper = xep[Math.floor(xep.length * 0.8)] || 0;
    var crP = cr.filter(function (v, i) { return gt[i] >= paper * 0.85; }).sort(function (u, v) { return u - v; });
    crP = crP.length ? crP[crP.length >> 1] : 0;
    var cgP = cg.filter(function (v, i) { return gt[i] >= paper * 0.85; }).sort(function (u, v) { return u - v; });
    cgP = cgP.length ? cgP[cgP.length >> 1] : 0;
    // da người: đỏ hơn giấy VÀ lục hơn lam (mực đỏ in ô tròn thì lục ≈ lam nên không bị tính là tay)
    var skin = 0; cr.forEach(function (c, i) { if (c - crP > 22 && cg[i] - cgP > 8 && gt[i] < paper * 0.99) skin++; });
    skin /= pts.length;
    // mảng tối liền: chia vùng tô thành 3 cột × 4 hàng
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    var minX = Math.min.apply(null, xs), maxX = Math.max.apply(null, xs) + 1e-6, minY = Math.min.apply(null, ys), maxY = Math.max.apply(null, ys) + 1e-6;
    var cnt = [], dark = [], block = 0;
    pts.forEach(function (p, i) {
      var k = Math.floor((p[0] - minX) / (maxX - minX) * 3) + 3 * Math.floor((p[1] - minY) / (maxY - minY) * 4);
      cnt[k] = (cnt[k] || 0) + 1; if (gt[i] < paper * 0.5) dark[k] = (dark[k] || 0) + 1;
    });
    cnt.forEach(function (n, k) { if (n >= 6 && (dark[k] || 0) / n >= 0.6) block++; });
    return { paper: Math.round(paper), skin: Math.round(skin * 1000) / 1000, block: block, che: skin >= 0.04 || block > 0 };
  }

  // ---------- Quy trình đầy đủ từ canvas ----------
  // src: HTMLCanvasElement | ImageData-like {data,width,height}
  function processImageData(id, T, opts) {
    opts = opts || {};
    var full = grayFromRGBA(id.data, id.width, id.height, T.channel);
    var med = downscale(full, opts.medSide || 1600);
    var det = detect(med, T);
    if (!det) return { ok: false, reason: 'Không tìm thấy đủ các ô vuông định vị của phiếu.' };
    det.cornersU = T.corners;
    var o2 = Object.assign({}, opts);
    if (T.channel === 'red') o2.ringImg = downscale(grayFromRGBA(id.data, id.width, id.height, 'lum'), opts.medSide || 1600);
    var r = read(med, det, T, o2);
    var k = med.s;
    r.marks.forEach(function (m) { m.x *= k; m.y *= k; m.r *= k; });
    r.corners = det.corners.map(function (p) { return [p[0] * k, p[1] * k]; });
    // thông tin nắn phẳng (toạ độ mẫu → ảnh gốc), để vẽ lại phiếu thẳng như ZipGrade
    r.warp = { H: det.H, k: k, cu: T.corners, res: (det.extras || []).map(function (e) { var p = applyH(det.H, e.u[0], e.u[1]); return { u: e.u, dx: e.p[0] - p[0], dy: e.p[1] - p[1] }; }) };
    // v1.14: độ nét + kiểm tra tay che / quá tối (để vòng quét camera bỏ khung hình xấu)
    if (opts.check) {
      try { r.sharp = Math.round(sharpness(med, det.corners, T.cornerSize * det.scale) * 1000) / 1000; } catch (e) { r.sharp = 1; }
      try { r.cover = coverCheck(id, T, r.warp); } catch (e) { r.cover = null; }
    }
    r.ok = true;
    return r;
  }
  function quickDetect(id, T, side) {
    var full = grayFromRGBA(id.data, id.width, id.height, T.channel);
    var sm = downscale(full, side || 700);
    var det = detect(sm, T);
    if (!det) return null;
    return det.corners.map(function (p) { return [p[0] * sm.s, p[1] * sm.s]; });
  }

  // Hàm đổi toạ độ mẫu → toạ độ ảnh gốc từ r.warp (dùng để nắn ảnh phiếu, kiểm tra che tay).
  // v1.15: thay nội suy IDW (tạo vùng phẳng + gấp khúc giữa các ô phụ, cong ở mép giấy) bằng
  // một mặt cong trơn (đa thức bậc 3, có loại điểm lệch) khớp với sai lệch của các ô phụ so với 4 góc.
  // Ống kính điện thoại làm thẳng thành cong đều (méo thùng) → mặt trơn bù đúng cả vùng không có ô phụ.
  function fitResidual(pts, cu) {
    // pts: [{u:[x,y], dx, dy}], cu: 4 góc mẫu (sai lệch 0)
    var xs = cu.map(function (c) { return c[0]; }), ys = cu.map(function (c) { return c[1]; });
    var cx = (Math.min.apply(null, xs) + Math.max.apply(null, xs)) / 2, cy = (Math.min.apply(null, ys) + Math.max.apply(null, ys)) / 2;
    var hx = (Math.max.apply(null, xs) - Math.min.apply(null, xs)) / 2 || 1, hy = (Math.max.apply(null, ys) - Math.min.apply(null, ys)) / 2 || 1;
    var data = pts.map(function (p) { return { x: (p.u[0] - cx) / hx, y: (p.u[1] - cy) / hy, dx: p.dx, dy: p.dy, w: 1 }; });
    cu.forEach(function (c) { data.push({ x: (c[0] - cx) / hx, y: (c[1] - cy) / hy, dx: 0, dy: 0, w: 2 }); });
    function terms(x, y, deg) {
      var t = [1, x, y];
      if (deg >= 2) t.push(x * x, x * y, y * y);
      if (deg >= 3) t.push(x * x * x, x * x * y, x * y * y, y * y * y);
      return t;
    }
    function fit(use) {
      var n = use.length, deg = n >= 16 ? 3 : n >= 10 ? 2 : n >= 6 ? 1 : 0;
      if (!deg) return null;
      var m = terms(0, 0, deg).length, A = [], bx = [], by = [], i, j, k;
      for (i = 0; i < m; i++) { A.push(new Array(m).fill(0)); bx.push(0); by.push(0); }
      use.forEach(function (d) {
        var t = terms(d.x, d.y, deg);
        for (i = 0; i < m; i++) { bx[i] += d.w * t[i] * d.dx; by[i] += d.w * t[i] * d.dy; for (j = 0; j < m; j++) A[i][j] += d.w * t[i] * t[j]; }
      });
      for (k = 1; k < m; k++) A[k][k] += 0.02 * (k >= 6 ? 3 : 1); // chống dao động khi ô phụ thưa
      var cxs = solve(A.map(function (r) { return r.slice(); }), bx), cys = solve(A, by);
      if (!cxs || !cys || cxs.some(function (v) { return !isFinite(v); }) || cys.some(function (v) { return !isFinite(v); })) return null;
      return { deg: deg, cx: cxs, cy: cys };
    }
    function ev(f, x, y) { var t = terms(x, y, f.deg), a = 0, b = 0; for (var i = 0; i < t.length; i++) { a += t[i] * f.cx[i]; b += t[i] * f.cy[i]; } return [a, b]; }
    var use = data, f = fit(use);
    for (var it = 0; it < 3 && f; it++) {
      var err = use.map(function (d) { var e = ev(f, d.x, d.y); return Math.hypot(e[0] - d.dx, e[1] - d.dy); });
      var srt = err.slice().sort(function (a, b) { return a - b; }), med = srt[Math.floor(srt.length / 2)];
      var lim = Math.max(2.5, med * 3);
      var keep = use.filter(function (d, i) { return d.w > 1 || err[i] <= lim; }); // 4 góc luôn giữ
      if (keep.length === use.length) break;
      use = keep; f = fit(use);
    }
    if (!f) return null;
    return function (x, y) { return ev(f, (x - cx) / hx, (y - cy) / hy); };
  }
  function warpMapper(w) {
    var R = 0;
    if (w.res && w.res.length) {
      R = w._fit;
      if (R === undefined) {
        R = fitResidual(w.res, w.cu) || 0;
        try { Object.defineProperty(w, '_fit', { value: R, enumerable: false, configurable: true, writable: true }); } catch (e) {}
      }
    }
    return function (x, y) {
      var p = applyH(w.H, x, y);
      if (R) { var d = R(x, y); p[0] += d[0]; p[1] += d[1]; }
      return [p[0] * w.k, p[1] * w.k];
    };
  }
  var api = { _fitResidual: fitResidual, sharpness: sharpness, coverCheck: coverCheck, warpMapper: warpMapper, _components: components, processImageData: processImageData, quickDetect: quickDetect, detect: detect, read: read, homography: homography, applyH: applyH, grayFromRGBA: grayFromRGBA, downscale: downscale };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Scanner = api;
})(this);
