/* Yönetici paneli: son yorumlar / etkinlik düşünceleri ve silme */
{
  const $ = (id) => document.getElementById(id);
  const API = "/.netlify/functions/comments";
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  const when = (ms) => {
    const d = new Date(ms);
    return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };
  const NEW_MS = 7 * 24 * 60 * 60 * 1000; // son 7 günün yorumları sayılır
  let titles = {};
  let loaded = false;

  // Netlify'ın veri deposu silinen yorumu listeye en fazla 1 dakika gecikmeyle yansıtır.
  // Bu sürede silinen yorumlar listede yeniden görünmesin diye burada hatırlanır.
  const HANDLED_KEY = "iuc-handled-comments";
  const HANDLED_TTL = 5 * 60 * 1000;
  function handled() {
    let m = {};
    try { m = JSON.parse(sessionStorage.getItem(HANDLED_KEY) || "{}"); } catch (e) {}
    const now = Date.now();
    for (const k of Object.keys(m)) if (now - m[k].at > HANDLED_TTL) delete m[k];
    return m;
  }
  function markHandled(id) {
    const m = handled();
    m[id] = { at: Date.now(), action: "remove" };
    try { sessionStorage.setItem(HANDLED_KEY, JSON.stringify(m)); } catch (e) {}
  }
  function updateState() {
    const items = [...$("modList").children];
    const fresh = items.filter((li) => Date.now() - +li.dataset.created < NEW_MS).length;
    $("modCount").textContent = fresh ? `son 7 gün: ${fresh}` : "";
    $("modCount").hidden = !fresh;
    $("modState").textContent = "Henüz yorum ya da düşünce yok.";
    $("modState").hidden = items.length > 0;
  }

  async function api(method, query, body) {
    const t = await Auth.token();
    if (!t) throw new Error("Oturum kapandı.");
    const r = await fetch(API + (query || ""), {
      method,
      headers: { Authorization: "Bearer " + t, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || `Sunucu hatası (${r.status})`);
    return d;
  }

  // etkinlik düşünceleri "etkinlik--<ad>" anahtarıyla saklanır
  const linkOf = (post) => {
    const p = String(post);
    return p.startsWith("etkinlik--")
      ? `/etkinlik/${esc(p.slice(10))}/#dusunceler`
      : `/yazi/${esc(p)}/#yorumlar`;
  };

  function row(c) {
    const title = titles[c.post] || c.post;
    return `
      <li data-id="${esc(c.id)}" data-post="${esc(c.post)}" data-created="${+c.created || 0}">
        <div class="mod-head">
          <strong>${esc(c.name)}</strong>${c.email ? ` <span class="muted">${esc(c.email)}</span>` : ""}
          <span class="muted">${when(c.created)} · <a href="${linkOf(c.post)}" target="_blank" rel="noopener">${esc(title)}</a></span>
        </div>
        <p class="mod-text">${esc(c.text).replace(/\n/g, "<br>")}</p>
        <div class="mod-actions"><button class="btn btn-danger btn-sm" type="button" data-act="remove">Sil</button></div>
      </li>`;
  }

  async function load() {
    $("modState").hidden = false;
    $("modState").textContent = "Yorumlar yükleniyor…";
    try {
      const done = handled();
      const comments = (await api("GET", "?admin=recent")).comments.filter((c) => !done[c.id]);
      $("modList").innerHTML = comments.map(row).join("");
      loaded = true;
      updateState();
    } catch (err) {
      $("modState").textContent = err.message;
    }
  }

  $("modList").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const li = b.closest("li");
    if (!confirm("Bu yorum siteden silinsin mi? Bu işlem geri alınamaz.")) return;
    b.disabled = true;
    try {
      await api("POST", "", { action: "remove", id: li.dataset.id, post: li.dataset.post });
      markHandled(li.dataset.id);
      li.remove();
      updateState();
      flashOk("Yorum silindi.");
    } catch (err) {
      b.disabled = false;
      Auth.ui.note($("flash"), err.message, "error");
    }
  });
  function flashOk(text) {
    Auth.ui.note($("flash"), text, "ok");
    clearTimeout(flashOk.t);
    flashOk.t = setTimeout(() => { $("flash").hidden = true; }, 4000);
  }
  $("modToggle").addEventListener("click", () => {
    const box = $("modBox");
    box.hidden = !box.hidden;
    $("modToggle").textContent = box.hidden ? "Göster" : "Gizle";
    if (!box.hidden && !loaded) load();
  });

  Auth.user().then(async (u) => {
    if (!u || !Auth.isAdmin(u)) return;
    try {
      const list = await (await fetch("/search.json")).json();
      list.forEach((p) => { titles[String(p.u).replace(/^\/yazi\/|\/$/g, "")] = p.f ? `${p.t} (${p.f})` : p.t; });
    } catch (e) { /* başlıklar olmadan da çalışır */ }
    try {
      const events = await (await fetch("/etkinlikler.json")).json();
      events.forEach((e) => { titles[`etkinlik--${e.s}`] = `Etkinlik: ${e.t}`; });
    } catch (e) { /* başlıklar olmadan da çalışır */ }
    load();
  });
}
