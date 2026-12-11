/* Yazı sayfası: üye puanları ve okur yorumları (yorum yazmak ve puan vermek üyelere özel) */
{
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  const trDate = (ms) => { const d = new Date(ms); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
  const back = encodeURIComponent(location.pathname);
  const loginUrl = `/uye/?geri=${back}`;
  const signupUrl = `/uye/kayit/?geri=${back}`;

  function note(el, text, kind) {
    el.textContent = text;
    el.className = "note" + (kind ? " note-" + kind : "");
    el.hidden = !text;
  }

  async function call(url, body) {
    const t = await Auth.token();
    const headers = { ...(t ? { Authorization: "Bearer " + t } : {}), ...(body ? { "Content-Type": "application/json" } : {}) };
    const r = await fetch(url, body ? { method: "POST", headers, body: JSON.stringify(body) } : { headers });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || "Sunucuya ulaşılamadı."), { status: r.status });
    return d;
  }

  const userReady = Auth.user();
  document.querySelectorAll("[data-geri]").forEach((a) => { a.href += `?geri=${back}`; });

  // ------------------------------------------------------------ üye puanı
  const rate = $("rate");
  if (rate) {
    const post = rate.dataset.post;
    const API = "/.netlify/functions/ratings";
    const buttons = [...rate.querySelectorAll("[data-stars]")];
    let member = null;

    function mark(n) {
      buttons.forEach((b) => {
        b.classList.toggle("is-on", +b.dataset.stars <= n);
        b.setAttribute("aria-checked", String(+b.dataset.stars === n));
      });
    }
    function show(d) {
      const avg = d.average;
      $("mrCount").textContent = d.count ? `(${d.count})` : "Henüz oy yok";
      const stars = $("mrStars");
      stars.firstElementChild.style.width = `${(avg || 0) * 10}%`;
      // ortalama kadar yıldız sarı dolar (ör. ortalama 3 yıldız → 5 yıldızın 3'ü dolu)
      const avg5 = avg == null ? null : Math.round(avg / 2 * 10) / 10;
      stars.title = avg5 == null ? "" : `Ortalama ${avg5} yıldız`;
      stars.setAttribute("aria-label", avg5 == null ? "Henüz oy yok" : `5 üzerinden ortalama ${avg5} yıldız, ${d.count} oy`);
      if (d.mine) {
        mark(d.mine);
        $("rateLabel").textContent = "Senin puanın:";
      }
    }

    userReady.then((u) => {
      member = u;
      if (!u) $("rateLabel").innerHTML = `Puan vermek için <a href="${loginUrl}">giriş yap</a>:`;
      return call(`${API}?post=${encodeURIComponent(post)}`);
    }).then(show).catch(() => { $("mrCount").textContent = "Puanlar şu an yüklenemedi"; });

    buttons.forEach((b) => {
      b.addEventListener("mouseenter", () => buttons.forEach((x) => x.classList.toggle("is-hover", +x.dataset.stars <= +b.dataset.stars)));
      b.addEventListener("click", async () => {
        if (!member) {
          $("rateMsg").innerHTML = `Puan vermek üyelere özel. <a href="${loginUrl}">Giriş yap</a> ya da <a href="${signupUrl}">üye ol</a>.`;
          return;
        }
        const n = +b.dataset.stars;
        mark(n);
        $("rateMsg").textContent = "Kaydediliyor…";
        try {
          show(await call(API, { post, stars: n }));
          $("rateMsg").textContent = "Teşekkürler! Puanını istediğin zaman değiştirebilirsin.";
        } catch (err) {
          $("rateMsg").textContent = err.status === 401 ? "Oturumun kapanmış, yeniden giriş yap." : err.message;
        }
      });
    });
    rate.querySelector(".rate-stars").addEventListener("mouseleave", () => buttons.forEach((x) => x.classList.remove("is-hover")));
  }

  // ------------------------------------------------------------ yorumlar
  const box = $("yorumlar");
  if (box) {
    const post = box.dataset.post;
    const API = "/.netlify/functions/comments";
    const form = $("commentForm");

    let list = [];
    let admin = false;
    let loaded = false;

    function render() {
      if (!loaded) return;
      $("commentCount").textContent = list.length ? `(${list.length})` : "";
      $("commentState").textContent = "Henüz yorum yok. İlk yorumu sen yaz!";
      $("commentState").hidden = list.length > 0;
      $("commentList").innerHTML = list.map((c) => `
        <li class="comment" data-id="${esc(c.id)}">
          <div class="comment-head"><span class="avatar avatar-sm" aria-hidden="true">${esc(c.name.charAt(0).toLocaleUpperCase("tr"))}</span>
            <strong>${esc(c.name)}</strong> <time class="muted" datetime="${new Date(c.created).toISOString()}">${trDate(c.created)}</time>
            ${admin ? `<button class="comment-del" type="button" data-del title="Bu yorumu sil (yönetici)">Sil</button>` : ""}</div>
          <p>${esc(c.text).replace(/\n/g, "<br>")}</p>
        </li>`).join("");
    }

    fetch(`${API}?post=${encodeURIComponent(post)}`).then((r) => r.json()).then((d) => {
      list = Yorum.merge(post, d.comments || []);
      loaded = true;
      render();
    }).catch(() => { $("commentState").textContent = "Yorumlar şu an yüklenemedi."; });

    userReady.then((u) => {
      $("commentLogin").hidden = !!u;
      form.hidden = !u;
      if (u) $("commentAs").textContent = Auth.displayName(u);
      if (u && Auth.isAdmin(u)) { admin = true; render(); }
    });

    // yönetici: yorumu sil
    $("commentList").addEventListener("click", async (e) => {
      const b = e.target.closest("[data-del]");
      if (!b) return;
      const id = b.closest("li").dataset.id;
      if (!confirm("Bu yorum siteden silinsin mi? Bu işlem geri alınamaz.")) return;
      b.disabled = true;
      try {
        await Yorum.remove(post, id);
        list = list.filter((c) => c.id !== id);
        render();
      } catch (err) {
        b.disabled = false;
        alert(err.message);
      }
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = form.elements.text.value.trim();
      const msg = $("commentMsg");
      if (text.length < 3) return note(msg, "Yorumun çok kısa.", "error");
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      btn.textContent = "Gönderiliyor…";
      try {
        const d = await call(API, { post, text });
        form.elements.text.value = "";
        if (d.comment) {
          Yorum.added(post, d.comment);
          list = list.filter((c) => c.id !== d.comment.id).concat(d.comment);
          render();
        }
        note(msg, "Teşekkürler! Yorumun yayınlandı.", "ok");
      } catch (err) {
        note(msg, err.status === 401 ? "Oturumun kapanmış, yeniden giriş yap." : err.message, "error");
      } finally {
        btn.disabled = false;
        btn.textContent = "Yorumu gönder";
      }
    });
  }
}
