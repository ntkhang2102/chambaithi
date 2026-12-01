/* Đồng bộ dữ liệu giữa các máy qua tài khoản Google (Firebase Auth + Firestore).
   Mỗi lớp / bài thi / mẫu phiếu / bài làm là một bản ghi riêng: users/{uid}/items/{khoá}.
   Máy nào sửa sau thì bản đó được giữ.
   Ảnh phiếu đã chấm: nén nhỏ (ảnh xám, cạnh dài ≤ 1000 px) rồi lưu ở users/{uid}/imgs/{mã bài làm}.
   Máy khác chỉ tải ảnh về khi mở xem bài đó (không tải hàng loạt) để tiết kiệm hạn mức miễn phí. */
(function (root) {
  'use strict';
  var SDK = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var META = 'cbt-sync';
  var A = null;            // các hàm của app: get, applied, toast
  var fb = null, db = null, user = null, unsub = null;
  var meta = loadMeta();
  var pushT = null, touchT = null, pending = {}, listeners = [];
  var state = { status: 'off', msg: '', last: meta.lastSync || 0 };

  function loadMeta() { try { return JSON.parse(localStorage.getItem(META) || 'null') || {}; } catch (e) { return {}; } }
  function saveMeta() { try { localStorage.setItem(META, JSON.stringify(meta)); } catch (e) { } }
  function resetMeta(uid) { meta = { uid: uid, h: {}, upd: {}, dirty: {}, lastTs: 0, lastSync: 0 }; saveMeta(); }
  function setState(st, msg) { state.status = st; state.msg = msg || ''; listeners.forEach(function (f) { try { f(state); } catch (e) { } }); }

  function hash(str) { var h = 2166136261; for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + ':' + str.length; }

  // ---- Tách dữ liệu app thành các bản ghi ----
  function entities(D) {
    var out = {};
    out['settings'] = D.settings || {};
    (D.classes || []).forEach(function (c) { out['class:' + c.id] = c; });
    (D.templates || []).forEach(function (t) { out['tpl:' + t.id] = t; });
    (D.exams || []).forEach(function (e) {
      out['exam:' + e.id] = e;
      (e.results || []).forEach(function (r) { if (r && r.id) out['res:' + e.id + ':' + r.id] = r; });
    });
    return out;
  }
  function ser(key, obj) {
    if (key.indexOf('exam:') === 0) { var o = {}; Object.keys(obj).forEach(function (k) { if (k !== 'results') o[k] = obj[k]; }); return JSON.stringify(o); }
    return JSON.stringify(obj);
  }
  function kindRank(key) { return key === 'settings' ? 0 : /^tpl:/.test(key) ? 1 : /^class:/.test(key) ? 2 : /^exam:/.test(key) ? 3 : 4; }

  // Gọi mỗi khi app lưu dữ liệu: đánh dấu bản ghi nào đã đổi
  function touch(now) {
    if (!A || !meta.uid) return;
    var ents = entities(A.get()), t = Date.now(), changed = false;
    meta.h = meta.h || {}; meta.upd = meta.upd || {}; meta.dirty = meta.dirty || {};
    Object.keys(ents).forEach(function (k) {
      var h = hash(ser(k, ents[k]));
      if (meta.h[k] !== h) { meta.h[k] = h; meta.upd[k] = now || t; meta.dirty[k] = 1; changed = true; }
    });
    Object.keys(meta.h).forEach(function (k) {
      if (!ents[k] && meta.h[k] !== 'del') { meta.h[k] = 'del'; meta.upd[k] = t; meta.dirty[k] = 1; changed = true; }
    });
    if (changed) { saveMeta(); schedulePush(); }
  }
  function changed() { if (!meta.uid) return; clearTimeout(touchT); touchT = setTimeout(function () { touch(); }, 600); }
  function schedulePush() { clearTimeout(pushT); pushT = setTimeout(push, 1500); }

  // ---- Áp dữ liệu từ máy khác vào app (sửa tại chỗ, giữ nguyên tham chiếu) ----
  function replaceInPlace(target, src) {
    Object.keys(target).forEach(function (k) { if (!(k in src) && k !== 'results') delete target[k]; });
    Object.keys(src).forEach(function (k) { if (k !== 'results') target[k] = src[k]; });
  }
  function applyOne(D, key, val) {
    var p = key.split(':'), i;
    if (key === 'settings') { if (val) replaceInPlace(D.settings, val); return true; }
    var list = p[0] === 'class' ? D.classes : p[0] === 'tpl' ? D.templates : p[0] === 'exam' ? D.exams : null;
    if (list) {
      for (i = 0; i < list.length; i++) if (list[i].id === p[1]) break;
      if (val == null) { if (i < list.length) list.splice(i, 1); return true; }
      if (i < list.length) replaceInPlace(list[i], val);
      else { if (p[0] === 'exam') { val.results = val.results || []; val.keys = val.keys || {}; val.maps = val.maps || {}; val.classIds = val.classIds || []; } list.push(val); }
      if (p[0] === 'exam') flushPending(D, p[1]);
      return true;
    }
    if (p[0] === 'res') {
      var ex = D.exams.filter(function (e) { return e.id === p[1]; })[0];
      if (!ex) { if (val != null) pending[key] = val; else delete pending[key]; return false; }
      ex.results = ex.results || [];
      for (i = 0; i < ex.results.length; i++) if (ex.results[i].id === p[2]) break;
      if (val == null) { if (i < ex.results.length) ex.results.splice(i, 1); if (A.imgDel) A.imgDel(p[2]); }
      else if (i < ex.results.length) ex.results[i] = val; else ex.results.push(val);
      return true;
    }
    return false;
  }
  function flushPending(D, examId) {
    Object.keys(pending).forEach(function (k) { if (k.indexOf('res:' + examId + ':') === 0) { var v = pending[k]; delete pending[k]; applyOne(D, k, v); } });
  }
  function applyRemote(docs) {
    if (!docs.length) return;
    var D = A.get(), any = false, ents;
    docs.sort(function (a, b) { return kindRank(a.k) - kindRank(b.k); });
    docs.forEach(function (d) {
      var k = d.k, lu = meta.upd[k] || 0;
      if (!meta.dirty[k] && meta.h[k] === (d.del ? 'del' : hash(d.j || ''))) { meta.upd[k] = Math.max(lu, d.upd || 0); return; } // đã giống trên máy này
      if (meta.dirty[k] && lu > (d.upd || 0)) return; // bản trên máy này mới hơn – sẽ gửi lên
      var val = null;
      if (!d.del) { try { val = JSON.parse(d.j); } catch (e) { return; } }
      applyOne(D, k, val);
      meta.upd[k] = d.upd || 0; delete meta.dirty[k];
      any = true;
    });
    if (!any) { saveMeta(); return; }
    // cập nhật dấu vân tay theo dữ liệu đang có trên máy, để không gửi ngược lại
    ents = entities(D);
    docs.forEach(function (d) {
      if (meta.dirty[d.k]) return;
      meta.h[d.k] = ents[d.k] ? hash(ser(d.k, ents[d.k])) : 'del';
    });
    saveMeta();
    A.applied();
  }

  // ---- Gửi lên / tải về ----
  function col() { return db.collection('users').doc(user.uid).collection('items'); }
  function docId(k) { return k.replace(/\//g, '_'); }
  function imgCol() { return db.collection('users').doc(user.uid).collection('imgs'); }
  function push() {
    if (!db || !user) return Promise.resolve();
    var keys = Object.keys(meta.dirty || {});
    if (!keys.length) { done(); return Promise.resolve(); }
    var ents = entities(A.get());
    setState('sync', 'Đang gửi ' + keys.length + ' thay đổi…');
    var chunks = []; for (var i = 0; i < keys.length; i += 240) chunks.push(keys.slice(i, i + 240)); // mỗi lô ≤ 480 thao tác (kèm xoá ảnh)
    var TS = fb.firestore.FieldValue.serverTimestamp();
    return chunks.reduce(function (p, ch) {
      return p.then(function () {
        var b = db.batch();
        ch.forEach(function (k) {
          var e = ents[k], rec = { k: k, upd: meta.upd[k] || Date.now(), ts: TS };
          if (e) { rec.j = ser(k, e); rec.del = false; } else { rec.j = ''; rec.del = true; }
          if (!e && /^res:/.test(k)) b.delete(imgCol().doc(docId(k.split(':')[2]))); // bài bị xoá → xoá luôn ảnh trên tài khoản
          if (rec.j.length > 950000) { console.warn('Bản ghi quá lớn, bỏ qua', k); return; }
          b.set(col().doc(docId(k)), rec);
        });
        return b.commit().then(function () { ch.forEach(function (k) { delete meta.dirty[k]; }); saveMeta(); });
      });
    }, Promise.resolve()).then(done).catch(fail);
  }
  function done() { meta.lastSync = state.last = Date.now(); saveMeta(); setState('on', ''); }
  function fail(err) {
    console.error(err);
    var m = err && err.code === 'permission-denied' ? 'Không có quyền ghi dữ liệu (kiểm tra Rules của Firestore).' : 'Lỗi đồng bộ: ' + (err && (err.message || err.code) || err) + '. Sẽ thử lại.';
    setState('err', m);
    clearTimeout(pushT); pushT = setTimeout(push, 20000);
  }
  function listen() {
    if (unsub) { unsub(); unsub = null; }
    var q = col().where('ts', '>', fb.firestore.Timestamp.fromMillis(meta.lastTs || 0)).orderBy('ts');
    unsub = q.onSnapshot(function (snap) {
      var docs = [], maxTs = meta.lastTs || 0;
      snap.docChanges().forEach(function (ch) {
        if (ch.type === 'removed') return;
        var d = ch.doc.data({ serverTimestamps: 'estimate' });
        if (ch.doc.metadata.hasPendingWrites) return; // của chính máy này
        if (d.ts && d.ts.toMillis) maxTs = Math.max(maxTs, d.ts.toMillis());
        docs.push(d);
      });
      applyRemote(docs);
      if (maxTs > (meta.lastTs || 0)) { meta.lastTs = maxTs; saveMeta(); }
      if (state.status !== 'err') { meta.lastSync = state.last = Date.now(); saveMeta(); setState('on'); }
    }, fail);
  }

  function start() {
    setState('sync', 'Đang tải dữ liệu từ tài khoản…');
    var first = meta.uid !== user.uid;
    if (first) resetMeta(user.uid);
    return col().where('ts', '>', fb.firestore.Timestamp.fromMillis(meta.lastTs || 0)).get().then(function (snap) {
      if (first) {
        var D = A.get();
        var has = false;
        snap.forEach(function (doc) { var d = doc.data(); if (d && !d.del && d.k !== 'settings') has = true; });
        if (has) {
          // Đăng nhập trên máy này lần đầu: tài khoản đã có dữ liệu → bỏ dữ liệu cũ trên máy, lấy đúng theo tài khoản
          D.classes.splice(0); D.exams.splice(0); D.templates.splice(0);
          if (A.cleared) A.cleared();
        } else {
          // Tài khoản còn trống: đưa dữ liệu đang có trên máy lên tài khoản
          var ents = entities(D);
          Object.keys(ents).forEach(function (k) { meta.h[k] = hash(ser(k, ents[k])); meta.upd[k] = Date.now(); meta.dirty[k] = 1; });
        }
        saveMeta();
      }
      return snap;
    }).then(function (snap) {
      var docs = [], maxTs = meta.lastTs || 0;
      snap.forEach(function (doc) { var d = doc.data(); if (d.ts && d.ts.toMillis) maxTs = Math.max(maxTs, d.ts.toMillis()); docs.push(d); });
      applyRemote(docs);
      if (first) A.applied();
      meta.lastTs = maxTs; saveMeta();
      touch(1);
      return push();
    }).then(listen).then(function () { setTimeout(scanUnsent, 3000); }).catch(fail);
  }

  // ---- Ảnh phiếu đã chấm ----
  var IMG_MAX = 1000, IMG_Q = 0.6;
  var imgQ = [], imgBusy = false, imgT = {}, imgRetry = null;
  function imgOn() { return !!(A && (!A.imgSyncOn || A.imgSyncOn())); }
  function r1(v) { return Math.round(v * 10) / 10; }
  function gz(str) {
    if (!root.CompressionStream) return Promise.resolve(null);
    try { return new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer().then(function (b) { return new Uint8Array(b); }).catch(function () { return null; }); } catch (e) { return Promise.resolve(null); }
  }
  function gunzip(u8) {
    if (!root.DecompressionStream) return Promise.reject(new Error('no gzip'));
    return new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  function loadImg(blob) {
    return new Promise(function (res, rej) {
      var im = new Image();
      im.onload = function () { URL.revokeObjectURL(im.src); res(im); };
      im.onerror = function () { URL.revokeObjectURL(im.src); rej(new Error('ảnh lỗi')); };
      im.src = URL.createObjectURL(blob);
    });
  }
  // Nén ảnh để gửi lên: thu nhỏ, chuyển ảnh xám, JPEG chất lượng vừa phải (~40–80 KB/ảnh)
  function packImg(rec) {
    return loadImg(rec.img).then(function (im) {
      var W = im.naturalWidth, H = im.naturalHeight, k = Math.min(1, IMG_MAX / Math.max(W, H));
      var cv = document.createElement('canvas'); cv.width = Math.round(W * k); cv.height = Math.round(H * k);
      var c = cv.getContext('2d'); c.drawImage(im, 0, 0, cv.width, cv.height);
      var d = c.getImageData(0, 0, cv.width, cv.height), p = d.data;
      for (var i = 0; i < p.length; i += 4) { var g = (p[i] * 0.3 + p[i + 1] * 0.59 + p[i + 2] * 0.11) | 0; p[i] = p[i + 1] = p[i + 2] = g; }
      c.putImageData(d, 0, 0);
      var marks = JSON.stringify((rec.marks || []).map(function (m) { return { x: r1(m.x * k), y: r1(m.y * k), r: r1(m.r * k), on: m.on ? 1 : 0, b: m.b }; }));
      return Promise.all([
        new Promise(function (res, rej) { cv.toBlob(function (b) { b ? res(b) : rej(new Error('không nén được ảnh')); }, 'image/jpeg', IMG_Q); }),
        gz(marks)
      ]).then(function (a) {
        return a[0].arrayBuffer().then(function (buf) {
          var o = { b: fb.firestore.Blob.fromUint8Array(new Uint8Array(buf)), w: cv.width, h: cv.height, at: Date.now() };
          if (a[1]) { o.mz = fb.firestore.Blob.fromUint8Array(a[1]); } else o.m = marks;
          return o;
        });
      });
    });
  }
  function queueImg(id) {
    if (!id || imgQ.indexOf(id) >= 0) return;
    imgQ.push(id); runImgQ();
  }
  function runImgQ() {
    if (imgBusy || !db || !user || !imgOn() || !navigator.onLine || !imgQ.length) return;
    imgBusy = true;
    var id = imgQ[0];
    A.imgGet(id).then(function (rec) {
      if (!rec || !rec.img || rec.up) return null;
      var exId = A.examOf && A.examOf(id);
      if (!exId) return null; // bài chưa lưu hoặc đã xoá
      return packImg(rec).then(function (o) {
        o.k = id; o.ex = exId; o.ts = fb.firestore.FieldValue.serverTimestamp();
        return imgCol().doc(docId(id)).set(o);
      }).then(function () {
        // đánh dấu đã gửi (chỉ khi ảnh trên máy chưa bị thay trong lúc gửi)
        return A.imgGet(id).then(function (cur) { if (cur && cur.img === rec.img) { cur.up = 1; return A.imgPut(id, cur); } });
      });
    }).then(function () {
      imgQ.shift(); imgBusy = false; notify(); runImgQ();
    }, function (e) {
      console.warn('Gửi ảnh lỗi', e); imgBusy = false;
      if (e && e.code === 'permission-denied') { imgQ.shift(); }
      clearTimeout(imgRetry); imgRetry = setTimeout(runImgQ, 20000);
    });
  }
  function notify() { listeners.forEach(function (f) { try { f(state); } catch (e) { } }); }
  // Tìm các ảnh trên máy chưa gửi (VD chấm lúc chưa đăng nhập / mất mạng / bản cũ)
  function scanUnsent() {
    if (!A || !A.imgKeys || !imgOn()) return;
    A.imgKeys().then(function (keys) { (keys || []).forEach(function (k) { if (A.examOf && A.examOf(k)) queueImg(k); }); });
  }
  function decodeImg(d) {
    var img = new Blob([d.b.toUint8Array()], { type: 'image/jpeg' });
    var mp = d.mz ? gunzip(d.mz.toUint8Array()) : Promise.resolve(d.m || '[]');
    return mp.then(function (t) { return JSON.parse(t); }).catch(function () { return []; }).then(function (marks) { return { img: img, marks: marks, up: 1, cloud: 1 }; });
  }
  // Tải ảnh của 1 bài từ tài khoản (khi máy này không có), lưu đệm vào máy
  function fetchImg(id) {
    if (!db || !user) return Promise.resolve(null);
    return imgCol().doc(docId(id)).get().then(function (snap) {
      if (!snap.exists) return null;
      return decodeImg(snap.data()).then(function (rec) { if (A.imgPut) A.imgPut(id, rec); return rec; });
    }).catch(function (e) { console.warn('Tải ảnh lỗi', e); return null; });
  }
  // Xoá ảnh trên tài khoản của các bài (giữ nguyên điểm)
  function deleteImgs(ids) {
    if (!db || !user) return Promise.reject(new Error('Chưa đăng nhập'));
    var chunks = []; for (var i = 0; i < ids.length; i += 400) chunks.push(ids.slice(i, i + 400));
    return chunks.reduce(function (p, ch) {
      return p.then(function () { var b = db.batch(); ch.forEach(function (id) { b.delete(imgCol().doc(docId(id))); }); return b.commit(); });
    }, Promise.resolve());
  }

  // ---- Nạp Firebase ----
  function loadScript(src) {
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(new Error('Không tải được thư viện đồng bộ – kiểm tra kết nối mạng rồi mở lại app.')); };
      document.head.appendChild(s);
    });
  }
  var loading = null;
  function ensureSdk() {
    if (loading) return loading;
    var cfg = root.FIREBASE_CONFIG;
    if (!cfg || !cfg.apiKey) return Promise.reject(new Error('chưa cấu hình'));
    loading = loadScript(SDK + 'firebase-app-compat.js')
      .then(function () { return Promise.all([loadScript(SDK + 'firebase-auth-compat.js'), loadScript(SDK + 'firebase-firestore-compat.js')]); })
      .then(function () {
        fb = root.firebase; fb.initializeApp(cfg); db = fb.firestore();
        fb.auth().onAuthStateChanged(function (u) {
          user = u;
          if (u) start();
          else { if (unsub) { unsub(); unsub = null; } setState('out'); }
        });
        return fb.auth().getRedirectResult().catch(function (e) { setState('err', authMsg(e)); });
      });
    loading.catch(function () { loading = null; });
    return loading;
  }
  function toEmail(name) {
    name = String(name || '').trim().toLowerCase();
    if (name.indexOf('@') >= 0) return name;
    return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9._-]/g, '') + '@chambaithi.app';
  }
  function authMsg(e) {
    var c = e && e.code || '';
    if (c === 'auth/invalid-credential' || c === 'auth/wrong-password' || c === 'auth/user-not-found' || c === 'auth/invalid-login-credentials') return 'Sai tên đăng nhập hoặc mật khẩu.';
    if (c === 'auth/email-already-in-use') return 'Tên đăng nhập này đã có người dùng – chọn tên khác hoặc bấm Đăng nhập.';
    if (c === 'auth/weak-password') return 'Mật khẩu cần ít nhất 6 ký tự.';
    if (c === 'auth/invalid-email') return 'Tên đăng nhập chỉ gồm chữ không dấu, số, dấu chấm hoặc gạch.';
    if (c === 'auth/too-many-requests') return 'Thử sai quá nhiều lần, đợi vài phút rồi thử lại.';
    if (c === 'auth/operation-not-allowed') return 'Chưa bật đăng nhập bằng mật khẩu trong Firebase (Authentication → Sign-in method → Email/Password).';
    if (c === 'auth/unauthorized-domain') return 'Tên miền chưa được cho phép trong Firebase (Authentication → Settings → Authorized domains: thêm ntkhang2102.github.io).';
    if (c === 'auth/popup-closed-by-user' || c === 'auth/cancelled-popup-request') return 'Đã đóng cửa sổ đăng nhập.';
    if (c === 'auth/network-request-failed') return 'Không có mạng.';
    return 'Không đăng nhập được: ' + (e && (e.message || c) || e);
  }

  var api = {
    configured: function () { return !!(root.FIREBASE_CONFIG && root.FIREBASE_CONFIG.apiKey); },
    init: function (app) {
      A = app;
      if (!api.configured()) { setState('none'); return; }
      if (!navigator.onLine) setState(meta.uid ? 'offline' : 'out');
      ensureSdk().catch(function (e) { setState('err', e.message); });
      root.addEventListener('online', function () { if (user) { push(); listen(); runImgQ(); } });
      root.addEventListener('offline', function () { if (user) setState('offline'); });
      document.addEventListener('visibilitychange', function () { if (!document.hidden && user && db) { touch(); push().then(listen); } });
    },
    changed: changed,
    // Tài khoản: nhập tên đăng nhập (VD: thaykhang) hoặc email. Tên không có @ được đổi thành email nội bộ.
    toEmail: toEmail,
    signInPass: function (name, pass) {
      return ensureSdk().then(function () { return fb.auth().signInWithEmailAndPassword(toEmail(name), pass); })
        .catch(function (e) { var m = authMsg(e); setState('err', m); throw new Error(m); });
    },
    signUp: function (name, pass) {
      return ensureSdk().then(function () { return fb.auth().createUserWithEmailAndPassword(toEmail(name), pass); })
        .catch(function (e) { var m = authMsg(e); setState('err', m); throw new Error(m); });
    },
    signIn: function () {
      return ensureSdk().then(function () {
        var prov = new fb.auth.GoogleAuthProvider(); prov.setCustomParameters({ prompt: 'select_account' });
        return fb.auth().signInWithPopup(prov).catch(function (e) {
          if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) return fb.auth().signInWithRedirect(prov);
          throw e;
        });
      }).catch(function (e) { setState('err', authMsg(e)); throw e; });
    },
    signOut: function () {
      if (!fb) return Promise.resolve();
      return push().then(function () { return fb.auth().signOut(); }).then(function () { resetMeta(null); setState('out'); });
    },
    syncNow: function () { if (!user) return Promise.resolve(); touch(); scanUnsent(); return push().then(listen); },
    // Ảnh phiếu: app gọi sau mỗi lần lưu ảnh; gửi sau vài giây (gom các lần sửa liên tiếp)
    imgSaved: function (id) {
      if (!meta.uid) return;
      clearTimeout(imgT[id]); imgT[id] = setTimeout(function () { delete imgT[id]; queueImg(id); }, 4000);
    },
    fetchImg: fetchImg,
    deleteImgs: deleteImgs,
    imgPending: function () { return imgQ.length + Object.keys(imgT).length; },
    user: function () { return user ? { email: user.email, name: user.displayName, photo: user.photoURL } : null; },
    state: function () { return state; },
    pendingCount: function () { return Object.keys(meta.dirty || {}).length; },
    onState: function (f) { listeners.push(f); }
  };
  root.CloudSync = api;
})(this);
