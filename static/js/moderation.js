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

  function row(c, buttons) {
    const title = titles[c.post] || c.post;
    return `
      <li data-id="${esc(c.id)}" data-post="${esc(c.post)}">
        <div class="mod-head">
          <strong>${esc(c.name)}</strong>${c.email ? ` <span class="muted">${esc(c.email)}</span>` : ""}
          <span class="muted">${when(c.created)} · <a href="/yazi/${esc(c.post)}/#yorumlar" target="_blank" rel="noopener">${esc(title)}</a></span>
        </div>
        <p class="mod-text">${esc(c.text).replace(/\n/g, "<br>")}</p>
        <div class="mod-actions">${buttons}</div>
      </li>`;
  }

  async function loadPending() {
    $("modState").hidden = false;
    $("modState").textContent = "Yorumlar yükleniyor…";
    try {
      const { comments } = await api("GET", "?admin=pending");
      $("pendingCount").textContent = comments.length;
      $("pendingCount").hidden = !comments.length;
      $("modState").textContent = "Onay bekleyen yorum yok.";
      $("modState").hidden = comments.length > 0;
      $("pendingList").innerHTML = comments.map((c) => row(c,
        `<button class="btn btn-sm" type="button" data-act="approve">Onayla ve yayınla</button>
         <button class="btn btn-danger btn-sm" type="button" data-act="reject">Reddet</button>`)).join("");
    } catch (err) {
      $("modState").textContent = err.message;
    }
  }

  async function loadApproved() {
    $("approvedState").hidden = false;
    $("approvedState").textContent = "Yükleniyor…";
    try {
      const { comments } = await api("GET", "?admin=approved");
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
      li.remove();
      loadPending();
      if (!$("approvedBox").hidden) loadApproved();
    } catch (err) {
      li.querySelectorAll("button").forEach((x) => { x.disabled = false; });
      Auth.ui.note($("flash"), err.message, "error");
    }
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
    loadPending();
  });
}
