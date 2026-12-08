/* Etkinlik sayfası: üyelerin düşünceleri (oklarla gezilen kaydırıcı), düşünce gönderme, yönetici fotoğraf yükleme */
{
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  const trDate = (ms) => { const d = new Date(ms); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
  const back = encodeURIComponent(location.pathname);
  const API = "/.netlify/functions/comments";
  const note = (el, text, kind) => Auth.ui.note(el, text, kind);
  const userReady = Auth.user();
  document.querySelectorAll("[data-geri]").forEach((a) => { a.href += `?geri=${back}`; });

  // ------------------------------------------------ üyelerin düşünceleri
  const box = $("dusunceler");
  if (box) {
    const post = box.dataset.post;
    const track = $("thoughtTrack");
    let list = [];
    let at = 0;

    function go(n) {
      if (!list.length) return;
      at = (n + list.length) % list.length;
      track.style.transform = `translateX(-${at * 100}%)`;
      [...track.children].forEach((el, i) => el.setAttribute("aria-hidden", String(i !== at)));
      $("thoughtCount").textContent = `${at + 1} / ${list.length}`;
    }

    fetch(`${API}?post=${encodeURIComponent(post)}`).then((r) => r.json()).then((d) => {
      list = d.comments || [];
      if (!list.length) { $("thoughtState").textContent = "Henüz düşünce paylaşılmadı. İlk yazan sen ol!"; return; }
      $("thoughtState").hidden = true;
      $("thoughtSlider").hidden = false;
      $("thoughtSlider").classList.toggle("is-single", list.length === 1);
      track.innerHTML = list.map((c) => `
        <figure class="thought">
          <blockquote>${esc(c.text).replace(/\n/g, "<br>")}</blockquote>
          <figcaption><span class="avatar avatar-sm" aria-hidden="true">${esc(c.name.charAt(0).toLocaleUpperCase("tr"))}</span>
            <span><strong>${esc(c.name)}</strong><time class="muted" datetime="${new Date(c.created).toISOString()}">${trDate(c.created)}</time></span></figcaption>
        </figure>`).join("");
      go(0);
    }).catch(() => { $("thoughtState").textContent = "Düşünceler şu an yüklenemedi."; });

    $("thoughtPrev").addEventListener("click", () => go(at - 1));
    $("thoughtNext").addEventListener("click", () => go(at + 1));
    $("thoughtSlider").addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") go(at - 1);
      if (e.key === "ArrowRight") go(at + 1);
    });
    // dokunmatik kaydırma
    let sx = null;
    track.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
    track.addEventListener("touchend", (e) => {
      if (sx == null) return;
      const dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 40) go(at + (dx < 0 ? 1 : -1));
      sx = null;
    });

    const form = $("commentForm");
    userReady.then((u) => {
      $("commentLogin").hidden = !!u;
      form.hidden = !u;
      if (u) $("commentAs").textContent = Auth.displayName(u);
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = form.elements.text.value.trim();
      const msg = $("commentMsg");
      if (text.length < 3) return note(msg, "Yazdığın çok kısa.", "error");
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      btn.textContent = "Gönderiliyor…";
      try {
        const t = await Auth.token();
        const r = await fetch(API, {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(t ? { Authorization: "Bearer " + t } : {}) },
          body: JSON.stringify({ post, text }),
        });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(r.status === 401 ? "Oturumun kapanmış, yeniden giriş yap." : d.error || "Gönderilemedi.");
        form.elements.text.value = "";
        note(msg, "Teşekkürler! Yazın yönetici onayından sonra burada görünecek.", "ok");
      } catch (err) {
        note(msg, err.message, "error");
      } finally {
        btn.disabled = false;
        btn.textContent = "Gönder";
      }
    });
  }

  // ------------------------------------------------ yönetici: fotoğraf yükleme
  const admin = $("eventAdmin");
  if (admin) {
    const msg = $("eaMsg");
    let picked = []; // { name, dataUrl }

    function render() {
      $("eaPreview").innerHTML = picked.map((p, i) => `
        <li><img src="${p.dataUrl}" alt=""><button type="button" class="photo-x" data-i="${i}" aria-label="Bu fotoğrafı çıkar">×</button></li>`).join("");
      $("eaUpload").hidden = !picked.length;
      $("eaUpload").textContent = picked.length > 1 ? `${picked.length} fotoğrafı yükle` : "Fotoğrafı yükle";
    }
    async function add(files) {
      note(msg, "");
      for (const f of files) {
        try { picked.push(await Etkinlik.shrink(f, Etkinlik.PHOTO_MAX)); } catch (err) { note(msg, err.message, "error"); }
      }
      render();
    }
    $("eaFiles").addEventListener("change", () => { add([...$("eaFiles").files]); $("eaFiles").value = ""; });
    $("eaDrop").addEventListener("dragover", (e) => { e.preventDefault(); $("eaDrop").classList.add("is-over"); });
    $("eaDrop").addEventListener("dragleave", () => $("eaDrop").classList.remove("is-over"));
    $("eaDrop").addEventListener("drop", (e) => {
      e.preventDefault();
      $("eaDrop").classList.remove("is-over");
      add([...e.dataTransfer.files]);
    });
    $("eaPreview").addEventListener("click", (e) => {
      const b = e.target.closest("[data-i]");
      if (b) { picked.splice(+b.dataset.i, 1); render(); }
    });

    $("eaUpload").addEventListener("click", async () => {
      const btn = $("eaUpload");
      btn.disabled = true;
      try {
        const paths = await Etkinlik.upload(picked, (i, n) => note(msg, `Fotoğraf yükleniyor (${i}/${n})…`));
        note(msg, "Etkinliğe ekleniyor…");
        const d = await Etkinlik.api("GET", "?file=" + encodeURIComponent(admin.dataset.file));
        const { meta, body } = Etkinlik.parseFront(d.text);
        meta.photos = [...(Array.isArray(meta.photos) ? meta.photos : []), ...paths];
        await Etkinlik.api("POST", "", { file: d.file, sha: d.sha, text: Etkinlik.buildText(meta, body) });
        picked = [];
        render();
        note(msg, `${paths.length} fotoğraf eklendi. Sayfa 1–2 dakika içinde güncellenecek.`, "ok");
      } catch (err) {
        note(msg, err.message, "error");
      } finally {
        btn.disabled = false;
      }
    });

    userReady.then((u) => { admin.hidden = !(u && Auth.isAdmin(u)); });
  }
}
