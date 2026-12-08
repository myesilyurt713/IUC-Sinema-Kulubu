/* Üst menüde üye girişi / çıkışı.
   Menü, son bilinen giriş durumuyla hemen çizilir (sayfa her açıldığında menünün kayıp titremesini önler),
   ardından sunucudan doğrulanıp gerekirse güncellenir. */
(function () {
  var el = document.getElementById("navUser");
  if (!el || !window.Auth) return;
  var KEY = "iuc-nav-user";
  var here = location.pathname + location.hash;
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var shown = null;
  function draw(info) {
    var sig = JSON.stringify(info);
    if (sig === shown) return;
    shown = sig;
    if (!info) {
      el.innerHTML = '<a href="/uye/?geri=' + encodeURIComponent(here) + '">Giriş yap</a>';
      return;
    }
    el.innerHTML = (info.admin ? '<a href="/yonetici/panel/">Panel</a>' : "") +
      '<span class="nav-name" title="' + esc(info.email || "") + '">' + esc(info.name) + "</span>" +
      '<button type="button" class="nav-out">Çıkış</button>';
    el.querySelector(".nav-out").addEventListener("click", function () {
      try { localStorage.removeItem(KEY); } catch (e) {}
      Auth.logout().then(function () { location.reload(); });
    });
  }
  var cached = null;
  try {
    var hasSession = !!localStorage.getItem("iuc-admin-session");
    cached = hasSession ? JSON.parse(localStorage.getItem(KEY) || "null") : null;
  } catch (e) {}
  draw(cached);
  Auth.user().then(function (u) {
    var info = u ? { admin: Auth.isAdmin(u), name: Auth.displayName(u), email: u.email || "" } : null;
    try { if (info) localStorage.setItem(KEY, JSON.stringify(info)); else localStorage.removeItem(KEY); } catch (e) {}
    draw(info);
  });
})();
