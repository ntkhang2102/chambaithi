/* Chạy bộ quét ở luồng riêng để giao diện camera không bị giật. */
importScripts('scanner.js');
self.onmessage = function (e) {
  var m = e.data;
  try {
    if (m.type === 'quick') {
      var c = Scanner.quickDetect({ data: m.data, width: m.w, height: m.h }, m.tpl, Math.max(m.w, m.h));
      self.postMessage({ id: m.id, type: 'quick', corners: c });
    } else if (m.type === 'full') {
      var r = Scanner.processImageData({ data: m.data, width: m.w, height: m.h }, m.tpl, m.opts || {});
      self.postMessage({ id: m.id, type: 'full', result: r });
    }
  } catch (err) {
    self.postMessage({ id: m.id, type: m.type, error: String(err && err.message || err) });
  }
};
