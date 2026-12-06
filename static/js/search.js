(function () {
  var input = document.getElementById("q");
  var list = document.getElementById("results");
  if (!input || !list) return;
  var data = null;

  function norm(s) {
    return (s || "").toLocaleLowerCase("tr")
      .replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g")
      .replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c");
  }
  function esc(s) {
    return String(s || "").replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }
  function show(q) {
    var words = norm(q).split(/\s+/).filter(Boolean);
    if (!words.length) { list.innerHTML = ""; return; }
    var hits = data.filter(function (p) {
      var hay = norm([p.t, p.f, p.d, p.y, p.a, (p.g || []).join(" "), p.s].join(" "));
      return words.every(function (w) { return hay.indexOf(w) !== -1; });
    });
    list.innerHTML = hits.length
      ? hits.slice(0, 30).map(function (p) {
          var sub = [p.f && (p.f + (p.y ? " (" + p.y + ")" : "")), p.d, p.a].filter(Boolean).join(" · ");
          return '<li><a href="' + esc(p.u) + '"><strong>' + esc(p.t) + "</strong><span>" + esc(sub) + "</span></a></li>";
        }).join("")
      : '<li class="muted" style="padding:12px 4px">Sonuç bulunamadı.</li>';
  }
  function load(cb) {
    if (data) return cb();
    fetch("/search.json").then(function (r) { return r.json(); })
      .then(function (d) { data = d; cb(); })
      .catch(function () { list.innerHTML = '<li class="muted">Arama şu an çalışmıyor.</li>'; });
  }
  input.addEventListener("input", function () { load(function () { show(input.value); }); });
  if (location.hash === "#ara") input.focus();
})();
