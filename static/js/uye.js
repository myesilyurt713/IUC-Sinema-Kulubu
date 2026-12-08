/* Üst menüde üye girişi / çıkışı */
(function () {
  var el = document.getElementById("navUser");
  if (!el || !window.Auth) return;
  var here = location.pathname + location.hash;
  var esc = function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  Auth.user().then(function (u) {
    if (!u) {
      el.innerHTML = '<a href="/uye/?geri=' + encodeURIComponent(here) + '">Giriş yap</a>';
      return;
    }
    el.innerHTML = (Auth.isAdmin(u) ? '<a href="/yonetici/panel/">Panel</a>' : "") +
      '<span class="nav-name" title="' + esc(u.email || "") + '">' + esc(Auth.displayName(u)) + "</span>" +
      '<button type="button" class="nav-out">Çıkış</button>';
    el.querySelector(".nav-out").addEventListener("click", function () {
      Auth.logout().then(function () { location.reload(); });
    });
  });
})();
