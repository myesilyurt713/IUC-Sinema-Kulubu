/* Yönetici paneli: okur yorumlarını onaylama / reddetme */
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
  let titles = {};

  // Netlify'ın veri deposu yeni değişiklikleri listeye en fazla 1 dakika gecikmeyle yansıtır.
  // Bu sürede işlenen yorumlar listede yeniden görünmesin diye burada hatırlanır.
  const HANDLED_KEY = "iuc-handled-comments";
  const HANDLED_TTL = 5 * 60 * 1000;
  function handled() {
    let m = {};
    try { m = JSON.parse(sessionStorage.getItem(HANDLED_KEY) || "{}"); } catch (e) {}
    const now = Date.now();
    for (const k of Object.keys(m)) if (now - m[k].at > HANDLED_TTL) delete m[k];
    return m;
  }
  function markHandled(id, action) {
    const m = handled();
    m[id] = { at: Date.now(), action };
    try { sessionStorage.setItem(HANDLED_KEY, JSON.stringify(m)); } catch (e) {}
  }
  function updateCount() {
    const n = $("pendingList").children.length;
    $("pendingCount").textContent = n;
    $("pendingCount").hidden = !n;
    $("modState").textContent = "Onay bekleyen yorum yok.";
    $("modState").hidden = n > 0;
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

  function row(c, buttons) {
    const title = titles[c.post] || c.post;
    return `
      <li data-id="${esc(c.id)}" data-post="${esc(c.post)}">
        <div class="mod-head">
          <strong>${esc(c.name)}</strong>${c.email ? ` <span class="muted">${esc(c.email)}</span>` : ""}
          <span class="muted">${when(c.created)} · <a href="${linkOf(c.post)}" target="_blank" rel="noopener">${esc(title)}</a></span>
        </div>
        <p class="mod-text">${esc(c.text).replace(/\n/g, "<br>")}</p>
        <div class="mod-actions">${buttons}</div>
      </li>`;
  }

  async function loadPending() {
    $("modState").hidden = false;
    $("modState").textContent = "Yorumlar yükleniyor…";
    try {
      const done = handled();
      const comments = (await api("GET", "?admin=pending")).comments.filter((c) => !done[c.id]);
      $("pendingList").innerHTML = comments.map((c) => row(c,
        `<button class="btn btn-sm" type="button" data-act="approve">Onayla ve yayınla</button>
         <button class="btn btn-danger btn-sm" type="button" data-act="reject">Reddet</button>`)).join("");
      updateCount();
    } catch (err) {
      $("modState").textContent = err.message;
    }
  }

  async function loadApproved() {
    $("approvedState").hidden = false;
    $("approvedState").textContent = "Yükleniyor…";
    try {
      const done = handled();
      const comments = (await api("GET", "?admin=approved")).comments.filter((c) => !done[c.id] || done[c.id].action === "approve");
      $("approvedState").textContent = "Yayında yorum yok.";
      $("approvedState").hidden = comments.length > 0;
      $("approvedList").innerHTML = comments.map((c) => row(c,
        `<button class="btn btn-danger btn-sm" type="button" data-act="remove">Yayından kaldır</button>`)).join("");
    } catch (err) {
      $("approvedState").textContent = err.message;
    }
  }

  async function act(e) {
    const b = e.target.closest("[data-act]");
    if (!b) return;
    const li = b.closest("li");
    const action = b.dataset.act;
    if (action === "remove" && !confirm("Bu yorum siteden kaldırılsın mı?")) return;
    li.querySelectorAll("button").forEach((x) => { x.disabled = true; });
    try {
      await api("POST", "", { action, id: li.dataset.id, post: li.dataset.post });
      markHandled(li.dataset.id, action);
      li.remove();
      updateCount();
      flashOk(action === "approve" ? "Yorum onaylandı ve yazının altında yayınlandı." :
        action === "reject" ? "Yorum reddedildi ve silindi." : "Yorum yayından kaldırıldı.");
    } catch (err) {
      li.querySelectorAll("button").forEach((x) => { x.disabled = false; });
      Auth.ui.note($("flash"), err.message, "error");
    }
  }
  function flashOk(text) {
    Auth.ui.note($("flash"), text, "ok");
    clearTimeout(flashOk.t);
    flashOk.t = setTimeout(() => { $("flash").hidden = true; }, 4000);
  }
  $("pendingList").addEventListener("click", act);
  $("approvedList").addEventListener("click", act);
  $("showApproved").addEventListener("click", () => {
    const box = $("approvedBox");
    box.hidden = !box.hidden;
    $("showApproved").textContent = box.hidden ? "Yayındaki yorumlar" : "Yayındakileri gizle";
    if (!box.hidden) loadApproved();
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
    loadPending();
  });
}
