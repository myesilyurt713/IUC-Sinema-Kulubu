/* Etkinlik albümü: etkinlik fotoğrafları rastgele sırayla, kayarak değişir; oklarla elle ilerlenebilir */
{
  const stage = document.getElementById("albumStage");
  if (stage) {
    const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const photos = JSON.parse(stage.dataset.photos || "[]");
    // karıştır (Fisher–Yates): her girişte farklı sıra
    for (let i = photos.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [photos[i], photos[j]] = [photos[j], photos[i]];
    }
    const still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const DELAY = 5000;
    let at = 0;
    let busy = false;
    let timer = null;

    function slide(p) {
      const a = document.createElement("a");
      a.className = "album-slide";
      a.href = p.u;
      a.innerHTML = `<img src="${esc(p.src)}" alt="${esc(p.t)} etkinliğinden bir fotoğraf">
        <span class="album-cap"><small>${esc(p.d)}${p.k ? " · " + esc(p.k) : ""}</small><strong>${esc(p.t)}</strong></span>`;
      return a;
    }
    // bir sonrakini önceden yükle
    const preload = (i) => { const im = new Image(); im.src = photos[(i + photos.length) % photos.length].src; };

    function show(n, dir) {
      if (busy || photos.length < 2) return;
      busy = true;
      at = (n + photos.length) % photos.length;
      const old = stage.querySelector(".album-slide.is-on");
      const next = slide(photos[at]);
      next.style.transform = `translateX(${dir * 100}%)`;
      stage.appendChild(next);
      const done = () => {
        if (old) old.remove();
        busy = false;
        preload(at + 1);
      };
      if (still) {
        next.style.transform = "";
        next.classList.add("is-on");
        done();
        return;
      }
      next.getBoundingClientRect(); // tarayıcı başlangıç konumunu görsün
      next.classList.add("is-on", "is-moving");
      next.style.transform = "translateX(0)";
      if (old) {
        old.classList.add("is-moving");
        old.classList.remove("is-on");
        old.style.transform = `translateX(${-dir * 100}%)`;
      }
      setTimeout(done, 750);
    }

    function restart() {
      clearInterval(timer);
      if (!still && photos.length > 1) timer = setInterval(() => show(at + 1, 1), DELAY);
    }

    if (photos.length) {
      // sayfadaki ilk fotoğrafı karışık listenin ilkiyle değiştir
      stage.innerHTML = "";
      const first = slide(photos[0]);
      first.classList.add("is-on");
      stage.appendChild(first);
      if (photos.length > 1) preload(1);
    }

    const prev = document.getElementById("albumPrev");
    const next = document.getElementById("albumNext");
    if (prev) prev.addEventListener("click", () => { show(at - 1, -1); restart(); });
    if (next) next.addEventListener("click", () => { show(at + 1, 1); restart(); });

    // fare üzerindeyken ya da klavyeyle odaklanınca dursun
    const frame = stage.parentElement;
    frame.addEventListener("mouseenter", () => clearInterval(timer));
    frame.addEventListener("mouseleave", restart);
    frame.addEventListener("focusin", () => clearInterval(timer));
    frame.addEventListener("focusout", restart);
    frame.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") { show(at - 1, -1); }
      if (e.key === "ArrowRight") { show(at + 1, 1); }
    });
    // dokunmatik kaydırma
    let sx = null;
    stage.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; clearInterval(timer); }, { passive: true });
    stage.addEventListener("touchend", (e) => {
      if (sx == null) return;
      const dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 40) {
        show(at + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
        // kaydırınca bağlantı açılmasın
        e.preventDefault();
      }
      sx = null;
      restart();
    });
    document.addEventListener("visibilitychange", () => (document.hidden ? clearInterval(timer) : restart()));
    restart();
  }
}
