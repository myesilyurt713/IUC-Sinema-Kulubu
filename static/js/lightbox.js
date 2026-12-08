/* Fotoğraf görüntüleyici: sitedeki fotoğraflara (etkinlik fotoğrafları, kapak, yazı içindeki görseller)
   tıklayınca fotoğraf yavaşça büyür, arka plan koyulaşır; birden fazla fotoğraf varsa oklarla geçilir,
   iki yanda sıradaki fotoğraflar yarı karartılmış görünür. Afişler ve albüm kaydırıcısı bağlantı olarak kalır. */
(function () {
  var SECICI = ".event-photos img, .event-hero img, .prose img";
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var kutu, serit, onceki, sonraki, sayac, liste = [], at = 0, kaynak = null, acik = false;

  function fotolar() {
    var gorulen = {}, out = [];
    document.querySelectorAll(SECICI).forEach(function (img) {
      var src = img.currentSrc || img.src;
      if (!src || img.closest(".photo-grid")) return;
      if (!gorulen[src]) { gorulen[src] = true; out.push({ src: src, alt: img.alt || "", el: img }); }
    });
    return out;
  }

  function kur() {
    kutu = document.createElement("div");
    kutu.className = "lb";
    kutu.setAttribute("role", "dialog");
    kutu.setAttribute("aria-modal", "true");
    kutu.setAttribute("aria-label", "Fotoğraf görüntüleyici");
    kutu.innerHTML =
      '<div class="lb-serit"></div>' +
      '<button type="button" class="lb-ok lb-onceki" aria-label="Önceki fotoğraf"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '<button type="button" class="lb-ok lb-sonraki" aria-label="Sonraki fotoğraf"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>' +
      '<button type="button" class="lb-kapat" aria-label="Kapat">×</button>' +
      '<p class="lb-sayac" aria-live="polite"></p>';
    document.body.appendChild(kutu);
    serit = kutu.querySelector(".lb-serit");
    onceki = kutu.querySelector(".lb-onceki");
    sonraki = kutu.querySelector(".lb-sonraki");
    sayac = kutu.querySelector(".lb-sayac");
    onceki.addEventListener("click", function (e) { e.stopPropagation(); git(at - 1); });
    sonraki.addEventListener("click", function (e) { e.stopPropagation(); git(at + 1); });
    kutu.querySelector(".lb-kapat").addEventListener("click", kapat);
    serit.addEventListener("click", function (e) {
      var item = e.target.closest(".lb-item");
      if (item && +item.dataset.i !== at && e.target.tagName === "IMG") return git(+item.dataset.i); /* yandakine tıklayınca ona geç */
      if (e.target.tagName !== "IMG") kapat();                                                  /* boşluğa tıklayınca kapan */
    });
    var sx = null;
    kutu.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
    kutu.addEventListener("touchend", function (e) {
      if (sx == null) return;
      var dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 40) git(at + (dx < 0 ? 1 : -1));
      sx = null;
    });
  }

  function yerlestir(animasyonsuz) {
    var items = serit.children;
    if (!items.length) return;
    var w = items[0].offsetWidth, gap = parseFloat(getComputedStyle(serit).columnGap) || 0;
    if (animasyonsuz) serit.style.transition = "none";
    serit.style.transform = "translateX(" + (window.innerWidth / 2 - (at * (w + gap) + w / 2)) + "px)";
    if (animasyonsuz) { serit.getBoundingClientRect(); serit.style.transition = ""; }
    for (var i = 0; i < items.length; i++) {
      items[i].classList.toggle("is-on", i === at);
      items[i].classList.toggle("is-yan", Math.abs(i - at) === 1);
      items[i].setAttribute("aria-hidden", String(i !== at));
    }
    var tek = liste.length < 2;
    onceki.hidden = sonraki.hidden = sayac.hidden = tek;
    onceki.disabled = at === 0;
    sonraki.disabled = at === liste.length - 1;
    sayac.textContent = (at + 1) + " / " + liste.length;
  }

  function git(n) {
    if (!acik || n < 0 || n >= liste.length || n === at) return;
    at = n;
    yerlestir();
  }

  /* küçük fotoğrafın yerinden ortaya doğru büyüme (FLIP) */
  function farki(img, el) {
    var a = el.getBoundingClientRect(), b = img.getBoundingClientRect();
    if (!a.width || !b.width) return null;
    return "translate(" + (a.left + a.width / 2 - (b.left + b.width / 2)) + "px," + (a.top + a.height / 2 - (b.top + b.height / 2)) + "px) scale(" + (a.width / b.width) + ")";
  }

  function ac(img) {
    liste = fotolar();
    var src = img.currentSrc || img.src;
    at = Math.max(0, liste.findIndex(function (f) { return f.src === src; }));
    kaynak = img;
    if (!kutu) kur();
    serit.innerHTML = liste.map(function (f, i) {
      return '<figure class="lb-item" data-i="' + i + '"><img src="' + f.src.replace(/"/g, "&quot;") + '" alt="' + f.alt.replace(/"/g, "&quot;") + '"></figure>';
    }).join("");
    acik = true;
    document.documentElement.classList.add("lb-acik");
    kutu.classList.add("is-var");
    yerlestir(true);
    var buyuk = serit.children[at].querySelector("img");
    var bitti = false;
    var basla = function () {
      if (bitti) return;
      bitti = true;
      var t = still ? null : farki(buyuk, img);
      if (t) {
        buyuk.style.transition = "none";
        buyuk.style.transform = t;
        buyuk.getBoundingClientRect();
        buyuk.style.transition = "";
        buyuk.style.transform = "";
      }
      kutu.classList.add("is-acik");
      kutu.querySelector(".lb-kapat").focus({ preventScroll: true });
    };
    if (buyuk.complete) basla(); else { buyuk.onload = basla; setTimeout(basla, 400); }
  }

  function kapat() {
    if (!acik) return;
    acik = false;
    var buyuk = serit.children[at] && serit.children[at].querySelector("img");
    var hedef = liste[at] && liste[at].el;
    var t = !still && buyuk && hedef ? farki(buyuk, hedef) : null;
    if (t) buyuk.style.transform = t;
    kutu.classList.remove("is-acik");
    setTimeout(function () {
      kutu.classList.remove("is-var");
      document.documentElement.classList.remove("lb-acik");
      serit.innerHTML = "";
      if (kaynak && kaynak.focus) { try { (kaynak.closest("a") || kaynak).focus({ preventScroll: true }); } catch (e) {} }
    }, still ? 0 : 500);
  }

  document.addEventListener("keydown", function (e) {
    if (!acik) return;
    if (e.key === "Escape") kapat();
    else if (e.key === "ArrowLeft") git(at - 1);
    else if (e.key === "ArrowRight") git(at + 1);
  });
  window.addEventListener("resize", function () { if (acik) yerlestir(true); });

  document.addEventListener("click", function (e) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    var img = e.target.closest && e.target.closest("img");
    if (!img || !img.matches(SECICI) || img.closest(".photo-grid")) return;
    e.preventDefault();
    ac(img);
  });
  /* klavyeyle etkinlik fotoğrafı bağlantısında Enter */
  document.addEventListener("keydown", function (e) {
    if (acik || e.key !== "Enter") return;
    var a = e.target.closest && e.target.closest(".event-photos a");
    if (!a) return;
    e.preventDefault();
    ac(a.querySelector("img"));
  });
  /* tıklanabilir olduklarını göster */
  document.querySelectorAll(SECICI).forEach(function (img) { img.classList.add("lb-tik"); });
})();
