/* Yorum / düşünce sayfaları için ortak yardımcılar.
   Netlify'ın veri deposu yeni eklenen ya da silinen yorumu listeye en fazla 1 dakika gecikmeyle yansıtır.
   Bu sürede sayfa yenilenirse yeni yorum kaybolmasın, silinen yorum geri gelmesin diye
   kısa süreliğine bu tarayıcıda hatırlanır. */
var Yorum = (function () {
  var API = "/.netlify/functions/comments";
  var KEY = "iuc-yorum-izleri";
  var TTL = 5 * 60 * 1000;

  function read() {
    var m = { added: {}, removed: {} };
    try { m = JSON.parse(sessionStorage.getItem(KEY)) || m; } catch (e) {}
    var now = Date.now();
    ["added", "removed"].forEach(function (k) {
      m[k] = m[k] || {};
      Object.keys(m[k]).forEach(function (id) { if (now - m[k][id].at > TTL) delete m[k][id]; });
    });
    return m;
  }
  function write(m) { try { sessionStorage.setItem(KEY, JSON.stringify(m)); } catch (e) {} }

  return {
    API: API,
    /* sunucudan gelen listeyi bu tarayıcının son işlemleriyle birleştirir */
    merge: function (post, list) {
      var m = read();
      var ids = {};
      list.forEach(function (c) { ids[c.id] = true; });
      Object.keys(m.added).forEach(function (id) {
        var x = m.added[id];
        if (x.post === post && !ids[id]) list.push(x.comment);
      });
      return list.filter(function (c) { return !m.removed[c.id]; })
        .sort(function (a, b) { return a.created - b.created; });
    },
    added: function (post, c) {
      var m = read();
      m.added[c.id] = { at: Date.now(), post: post, comment: c };
      write(m);
    },
    removed: function (id) {
      var m = read();
      delete m.added[id];
      m.removed[id] = { at: Date.now() };
      write(m);
    },
    /* yönetici: yorumu sil */
    remove: function (post, id) {
      return Auth.token().then(function (t) {
        if (!t) throw new Error("Oturumun kapanmış, yeniden giriş yap.");
        return fetch(API, {
          method: "POST",
          headers: { Authorization: "Bearer " + t, "Content-Type": "application/json" },
          body: JSON.stringify({ action: "remove", id: id, post: post }),
        });
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) throw new Error(d.error || "Silinemedi (" + r.status + ").");
          Yorum.removed(id);
        });
      });
    },
  };
})();
