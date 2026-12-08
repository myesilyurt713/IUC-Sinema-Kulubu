/* Yönetici paneli: sabit sayfaları (ör. Hakkımızda) düzenleme */
{
  const $ = (id) => document.getElementById(id);
  const API = "/.netlify/functions/pages";
  const form = $("pageEditor");
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let current = null; // { file, sha, rest }  rest: başlık dışındaki diğer ön bilgi satırları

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

  function split(text) {
    let head = [], body = text;
    if (text.startsWith("---")) {
      const end = text.indexOf("\n---", 3);
      if (end !== -1) {
        head = text.slice(3, end).split("\n").filter((l) => l.trim());
        body = text.slice(end + 4).replace(/^-*\r?\n/, "");
      }
    }
    let title = "";
    const rest = head.filter((l) => {
      const m = /^title:\s*(.*)$/.exec(l);
      if (!m) return true;
      let v = m[1].trim();
      if (v.startsWith('"')) { try { v = JSON.parse(v); } catch (e) { /* düz metin */ } }
      title = v.replace(/^'|'$/g, "");
      return false;
    });
    return { title, rest, body: body.trim() };
  }

  async function loadPages() {
    $("pageState").hidden = false;
    $("pageState").textContent = "Sayfalar yükleniyor…";
    try {
      const { pages } = await api("GET");
      $("pageState").textContent = "Sayfa yok.";
      $("pageState").hidden = pages.length > 0;
      $("pageList").innerHTML = pages.map((p) => `
        <li>
          <div class="pl-main"><strong>${esc(p.title)}</strong></div>
          <button class="btn btn-ghost btn-sm" type="button" data-page="${esc(p.file)}">Düzenle</button>
        </li>`).join("");
    } catch (err) {
      $("pageState").textContent = err.message;
    }
  }

  async function open(file) {
    $("listView").hidden = true;
    form.hidden = false;
    window.scrollTo(0, 0);
    form.querySelector("[type=submit]").disabled = true;
    Auth.ui.note($("pageMsg"), "Sayfa yükleniyor…");
    try {
      const d = await api("GET", "?file=" + encodeURIComponent(file));
      const p = split(d.text);
      current = { file: d.file, sha: d.sha, rest: p.rest };
      form.title.value = p.title;
      form.body.value = p.body;
      Auth.ui.note($("pageMsg"), "");
    } catch (err) {
      Auth.ui.note($("pageMsg"), err.message, "error");
    } finally {
      form.querySelector("[type=submit]").disabled = false;
    }
  }
  function close() {
    form.hidden = true;
    $("listView").hidden = false;
    loadPages();
  }

  $("pageList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-page]");
    if (b) open(b.dataset.page);
  });
  $("pageCancel").addEventListener("click", close);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!current) return;
    const title = form.title.value.trim();
    if (!title) return Auth.ui.note($("pageMsg"), "Sayfa başlığını yaz.", "error");
    const text = ["---", `title: ${JSON.stringify(title)}`, ...current.rest, "---", ""].join("\n") +
      form.body.value.replace(/\r\n/g, "\n").trim() + "\n";
    Auth.ui.busy(form, true, "Kaydediliyor…");
    try {
      const d = await api("POST", "", { file: current.file, sha: current.sha, text });
      current.sha = d.sha;
      Auth.ui.note($("pageMsg"), "Kaydedildi. Değişiklik 1–2 dakika içinde sitede görünür.", "ok");
    } catch (err) {
      Auth.ui.note($("pageMsg"), err.message, "error");
    } finally {
      Auth.ui.busy(form, false);
    }
  });

  Auth.user().then((u) => { if (u && Auth.isAdmin(u)) loadPages(); });
}
