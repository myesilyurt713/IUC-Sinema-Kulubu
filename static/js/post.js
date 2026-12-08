/* Yazı sayfası: üye puanları ve okur yorumları */
{
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  const trDate = (ms) => { const d = new Date(ms); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
  const fmt = (n) => String(n);

  async function call(url, body) {
    const r = await fetch(url, body ? {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    } : undefined);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Sunucuya ulaşılamadı.");
    return d;
  }

  // ------------------------------------------------------------ üye puanı
  const rate = $("rate");
  if (rate) {
    const post = rate.dataset.post;
    const API = "/.netlify/functions/ratings";
    const KEY = "iuc-voter";
    let voter = "";
    try {
      voter = localStorage.getItem(KEY) || "";
      if (!voter) {
        voter = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2));
        localStorage.setItem(KEY, voter);
      }
    } catch (e) { voter = ""; }
    const buttons = [...rate.querySelectorAll("[data-stars]")];

    function mark(n) {
      buttons.forEach((b) => {
        const on = +b.dataset.stars <= n;
        b.classList.toggle("is-on", on);
        b.setAttribute("aria-checked", String(+b.dataset.stars === n));
      });
    }
    function show(d) {
      const avg = d.average;
      $("mrAvg").textContent = avg == null ? "–" : fmt(avg);
      $("mrCount").textContent = d.count ? `(${d.count} kişi oyladı)` : "Henüz oy yok";
      const stars = $("mrStars");
      stars.firstElementChild.style.width = `${(avg || 0) * 10}%`;
      stars.setAttribute("aria-label", avg == null ? "Henüz oy yok" : `10 üzerinden ${fmt(avg)}, ${d.count} oy`);
      if (d.mine) {
        mark(d.mine);
        $("rateLabel").textContent = "Senin puanın:";
      }
    }

    call(`${API}?post=${encodeURIComponent(post)}&voter=${encodeURIComponent(voter)}`)
      .then((d) => { show(d); rate.hidden = !voter; })
      .catch(() => { $("mrCount").textContent = "Puanlar şu an yüklenemedi"; });

    buttons.forEach((b) => {
      b.addEventListener("mouseenter", () => buttons.forEach((x) => x.classList.toggle("is-hover", +x.dataset.stars <= +b.dataset.stars)));
      b.addEventListener("click", async () => {
        const n = +b.dataset.stars;
        mark(n);
        $("rateMsg").textContent = "Kaydediliyor…";
        try {
          show(await call(API, { post, voter, stars: n }));
          $("rateMsg").textContent = "Teşekkürler! Puanını istediğin zaman değiştirebilirsin.";
        } catch (err) {
          $("rateMsg").textContent = err.message;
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

    call(`${API}?post=${encodeURIComponent(post)}`).then((d) => {
      const list = d.comments || [];
      $("commentCount").textContent = list.length ? `(${list.length})` : "";
      $("commentState").textContent = "Henüz yorum yok. İlk yorumu sen yaz!";
      $("commentState").hidden = list.length > 0;
      $("commentList").innerHTML = list.map((c) => `
        <li class="comment">
          <div class="comment-head"><span class="avatar avatar-sm" aria-hidden="true">${esc(c.name.charAt(0).toLocaleUpperCase("tr"))}</span>
            <strong>${esc(c.name)}</strong> <time class="muted" datetime="${new Date(c.created).toISOString()}">${trDate(c.created)}</time></div>
          <p>${esc(c.text).replace(/\n/g, "<br>")}</p>
        </li>`).join("");
    }).catch(() => { $("commentState").textContent = "Yorumlar şu an yüklenemedi."; });

    try { form.elements.name.value = localStorage.getItem("iuc-comment-name") || ""; } catch (e) {}

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = form.elements.name.value.trim();
      const text = form.elements.text.value.trim();
      const msg = $("commentMsg");
      if (name.length < 2) return note(msg, "Lütfen adını yaz.", "error");
      if (text.length < 3) return note(msg, "Yorumun çok kısa.", "error");
      const btn = form.querySelector("button[type=submit]");
      btn.disabled = true;
      btn.textContent = "Gönderiliyor…";
      try {
        await call(API, { post, name, text, website: form.elements.website.value });
        try { localStorage.setItem("iuc-comment-name", name); } catch (err) {}
        form.elements.text.value = "";
        note(msg, "Teşekkürler! Yorumun yönetici onayından sonra burada görünecek.", "ok");
      } catch (err) {
        note(msg, err.message, "error");
      } finally {
        btn.disabled = false;
        btn.textContent = "Yorumu gönder";
      }
    });
  }

  function note(el, text, kind) {
    el.textContent = text;
    el.className = "note" + (kind ? " note-" + kind : "");
    el.hidden = !text;
  }
}
