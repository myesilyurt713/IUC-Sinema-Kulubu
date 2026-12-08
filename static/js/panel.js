/* Yönetici paneli: yazı listesi ve düzenleyici */
{
  const $ = (id) => document.getElementById(id);
  const panel = $("panel");
  const GENRES = JSON.parse(panel.dataset.genres || "[]");
  const form = $("editor");
  const API = "/.netlify/functions/posts";
  let me = "";
  let current = null;        // { file, sha, author } düzenlenen yazı
  let poster = { path: "", file: null, dataUrl: "" };

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const slug = (s) => String(s || "").toLocaleLowerCase("tr")
    .replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "yazi";
  const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  const trDate = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : s; };

  function flash(text, kind) { Auth.ui.note($("flash"), text, kind); if (text) window.scrollTo({ top: 0, behavior: "smooth" }); }

  async function api(method, query, body) {
    const t = await Auth.token();
    if (!t) { location.replace("/yonetici/"); throw new Error("Oturum kapandı."); }
    const r = await fetch(API + (query || ""), {
      method,
      headers: { Authorization: "Bearer " + t, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = await r.json().catch(() => ({}));
    if (r.status === 401) { location.replace("/yonetici/"); throw new Error("Oturum kapandı."); }
    if (!r.ok) throw new Error(d.error || `Sunucu hatası (${r.status})`);
    return d;
  }

  // ---------------- front matter
  function parseFront(text) {
    const meta = {};
    let body = text;
    if (text.startsWith("---")) {
      const end = text.indexOf("\n---", 3);
      if (end !== -1) {
        const head = text.slice(3, end).split("\n");
        body = text.slice(end + 4).replace(/^-*\r?\n/, "");
        let listKey = null;
        for (const raw of head) {
          const line = raw.replace(/\r$/, "");
          const item = /^\s*-\s+(.*)$/.exec(line);
          if (item && listKey) { meta[listKey].push(scalar(item[1])); continue; }
          const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
          if (!kv) continue;
          if (kv[2] === "") { meta[kv[1]] = []; listKey = kv[1]; continue; }
          listKey = null;
          meta[kv[1]] = scalar(kv[2]);
        }
      }
    }
    return { meta, body };
  }
  function scalar(v) {
    v = v.trim();
    if (v.startsWith("[") || v.startsWith('"')) { try { return JSON.parse(v); } catch (e) {} }
    if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
    if (v === "true") return true;
    if (v === "false") return false;
    if (v === "" || v === "null" || v === "~") return "";
    return v;
  }
  function buildText(m, body) {
    const lines = ["---"];
    for (const [k, v] of Object.entries(m)) {
      if (Array.isArray(v)) {
        if (!v.length) { lines.push(`${k}: []`); continue; }
        lines.push(`${k}:`);
        v.forEach((x) => lines.push(`  - ${JSON.stringify(x)}`));
      } else if (typeof v === "number" || typeof v === "boolean") {
        lines.push(`${k}: ${v}`);
      } else {
        lines.push(`${k}: ${JSON.stringify(String(v))}`);
      }
    }
    lines.push("---", "");
    return lines.join("\n") + body.replace(/\r\n/g, "\n").trim() + "\n";
  }

  // ---------------- liste
  async function loadList() {
    $("listState").textContent = "Yazılar yükleniyor…";
    $("listState").hidden = false;
    $("postList").innerHTML = "";
    try {
      const d = await api("GET");
      const posts = d.posts || [];
      $("listState").hidden = posts.length > 0;
      $("listState").textContent = "Henüz yazı yok. İlk yazıyı sen ekle!";
      $("postList").innerHTML = posts.map((p) => `
        <li>
          <div class="pl-main">
            <strong>${esc(p.title)}</strong>
            <span class="muted">${esc([p.film, p.author, trDate(p.date)].filter(Boolean).join(" · "))}</span>
          </div>
          ${p.draft ? '<span class="tag-draft">Taslak</span>' : ""}
          <button class="btn btn-ghost btn-sm" type="button" data-edit="${esc(p.file)}">Düzenle</button>
        </li>`).join("");
    } catch (err) {
      $("listState").textContent = err.message;
    }
  }
  $("postList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-edit]");
    if (b) openEditor(b.dataset.edit);
  });

  // ---------------- düzenleyici
  $("genres").innerHTML = GENRES.map((g) =>
    `<label class="gbox"><input type="checkbox" value="${esc(g)}"><span>${esc(g)}</span></label>`).join("");

  function setPoster(path, dataUrl) {
    poster.path = path || "";
    const src = dataUrl || path;
    $("posterImg").hidden = !src;
    if (src) $("posterImg").src = src; else $("posterImg").removeAttribute("src");
    $("posterHint").hidden = !!src;
    $("posterRemove").hidden = !src;
  }

  async function openEditor(file) {
    flash("");
    Auth.ui.note($("editorMsg"), "");
    form.reset();
    poster = { path: "", file: null, dataUrl: "" };
    setPoster("");
    current = null;
    showTab("write");
    $("delete").hidden = !file;
    $("editorTitle").textContent = file ? "Yazıyı düzenle" : "Yeni yazı";
    form.date.value = today();
    $("authorName").textContent = me;
    $("listView").hidden = true;
    form.hidden = false;
    window.scrollTo(0, 0);
    if (!file) { form.title.focus(); return; }

    form.querySelector("[type=submit]").disabled = true;
    Auth.ui.note($("editorMsg"), "Yazı yükleniyor…");
    try {
      const d = await api("GET", "?file=" + encodeURIComponent(file));
      const { meta, body } = parseFront(d.text);
      current = { file: d.file, sha: d.sha, author: meta.author || me };
      for (const k of ["title", "film", "director", "country", "summary"]) form[k].value = meta[k] || "";
      form.year.value = meta.year || "";
      form.rating.value = meta.rating === "" || meta.rating == null ? "" : meta.rating;
      form.tags.value = (Array.isArray(meta.tags) ? meta.tags : []).join(", ");
      form.date.value = /^\d{4}-\d{2}-\d{2}/.test(meta.date || "") ? String(meta.date).slice(0, 10) : today();
      form.spoiler.checked = meta.spoiler === true;
      form.draft.checked = meta.draft === true;
      const g = Array.isArray(meta.genres) ? meta.genres : [];
      $("genres").querySelectorAll("input").forEach((i) => { i.checked = g.includes(i.value); });
      form.body.value = body.trim();
      setPoster(meta.poster || "");
      $("authorName").textContent = current.author;
      Auth.ui.note($("editorMsg"), "");
    } catch (err) {
      Auth.ui.note($("editorMsg"), err.message, "error");
    } finally {
      form.querySelector("[type=submit]").disabled = false;
    }
  }

  function closeEditor() {
    form.hidden = true;
    $("listView").hidden = false;
    loadList();
  }
  $("newPost").addEventListener("click", () => openEditor(null));
  $("cancel").addEventListener("click", closeEditor);

  // afiş: tarayıcıda küçült (en fazla 1000 px) ve JPEG'e çevir
  $("posterFile").addEventListener("change", () => {
    const f = $("posterFile").files[0];
    if (!f) return;
    if (!/^image\//.test(f.type)) return Auth.ui.note($("editorMsg"), "Lütfen bir görsel dosyası seç.", "error");
    const img = new Image();
    const url = URL.createObjectURL(f);
    img.onload = () => {
      const scale = Math.min(1, 1000 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      poster.dataUrl = c.toDataURL("image/jpeg", 0.85);
      poster.file = f.name.replace(/\.[^.]+$/, "") + ".jpg";
      setPoster(poster.path, poster.dataUrl);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => Auth.ui.note($("editorMsg"), "Bu görsel açılamadı.", "error");
    img.src = url;
  });
  $("posterRemove").addEventListener("click", () => {
    poster = { path: "", file: null, dataUrl: "" };
    $("posterFile").value = "";
    setPoster("");
  });

  // markdown araç çubuğu
  const body = $("body");
  function wrap(before, after, placeholder) {
    const s = body.selectionStart, e = body.selectionEnd;
    const sel = body.value.slice(s, e) || placeholder;
    body.setRangeText(before + sel + after, s, e, "end");
    body.focus();
  }
  function linePrefix(prefix) {
    const s = body.selectionStart;
    const start = body.value.lastIndexOf("\n", s - 1) + 1;
    body.setRangeText(prefix, start, start, "end");
    body.focus();
  }
  $("toolbar").addEventListener("click", (e) => {
    const b = e.target.closest("[data-md]");
    if (!b) return;
    const k = b.dataset.md;
    if (k === "bold") wrap("**", "**", "kalın yazı");
    if (k === "italic") wrap("*", "*", "italik yazı");
    if (k === "h2") linePrefix("## ");
    if (k === "quote") linePrefix("> ");
    if (k === "link") wrap("[", "](https://)", "bağlantı metni");
    if (k === "youtube") wrap("\n\n", "\n\n", "https://www.youtube.com/watch?v=VIDEO_KODU");
    if (k === "hr") wrap("\n\n---\n\n", "", "");
  });

  // önizleme
  function showTab(tab) {
    document.querySelectorAll(".md-tab").forEach((t) => t.classList.toggle("is-on", t.dataset.tab === tab));
    const prev = tab === "preview";
    body.hidden = prev;
    $("toolbar").hidden = prev;
    $("preview").hidden = !prev;
    if (prev) {
      const md = body.value.trim();
      $("preview").innerHTML = window.marked
        ? window.marked.parse(esc(md).replace(/&gt;/g, ">"))
        : `<p>${esc(md).replace(/\n\n/g, "</p><p>")}</p>`;
      if (!md) $("preview").innerHTML = '<p class="muted">Önizlenecek bir şey yok.</p>';
    }
  }
  document.querySelectorAll(".md-tab").forEach((t) => t.addEventListener("click", () => showTab(t.dataset.tab)));

  // kaydet
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const msg = $("editorMsg");
    const title = form.title.value.trim(), film = form.film.value.trim();
    if (!title) return Auth.ui.note(msg, "Yazının başlığını yaz.", "error");
    if (!film) return Auth.ui.note(msg, "Filmin adını yaz.", "error");
    if (!form.body.value.trim()) return Auth.ui.note(msg, "Yazı boş olamaz.", "error");
    const year = form.year.value.trim();
    if (year && !/^\d{4}$/.test(year)) return Auth.ui.note(msg, "Yılı dört haneli yaz (ör. 1970).", "error");
    const r = form.rating.value.trim();
    const rating = r === "" ? "" : Number(r);
    if (r !== "" && (isNaN(rating) || rating < 0 || rating > 10)) return Auth.ui.note(msg, "Puan 0 ile 10 arasında olmalı.", "error");
    const date = form.date.value || today();

    Auth.ui.busy(form, true, "Kaydediliyor…");
    try {
      if (poster.dataUrl) {
        Auth.ui.note(msg, "Afiş yükleniyor…");
        const up = await api("POST", "", { action: "upload", name: poster.file, data: poster.dataUrl.split(",")[1] });
        poster = { path: up.path, file: null, dataUrl: "" };
      }
      const meta = {
        title, film,
        director: form.director.value.trim(),
        year: year ? Number(year) : "",
        country: form.country.value.trim(),
        genres: [...$("genres").querySelectorAll("input:checked")].map((i) => i.value),
        tags: form.tags.value.split(",").map((s) => s.trim()).filter(Boolean),
        rating: rating === "" ? "" : rating,
        poster: poster.path,
        author: current ? current.author : me,
        date,
        summary: form.summary.value.trim(),
        spoiler: form.spoiler.checked,
        draft: form.draft.checked,
      };
      const file = current ? current.file : `${date}-${slug(film)}.md`;
      Auth.ui.note(msg, "Yazı kaydediliyor…");
      await api("POST", "", { file, sha: current && current.sha, text: buildText(meta, form.body.value) });
      Auth.ui.note(msg, "");
      closeEditor();
      flash(meta.draft
        ? "Taslak kaydedildi. Sitede görünmeyecek."
        : "Kaydedildi! Site 1–2 dakika içinde güncellenecek.", "ok");
    } catch (err) {
      Auth.ui.note(msg, err.message, "error");
    } finally {
      Auth.ui.busy(form, false);
    }
  });

  // sil
  $("delete").addEventListener("click", async () => {
    if (!current) return;
    if (!window.confirm(`"${form.title.value}" yazısı kalıcı olarak silinsin mi? Bu işlem geri alınamaz.`)) return;
    try {
      await api("DELETE", `?file=${encodeURIComponent(current.file)}&sha=${encodeURIComponent(current.sha)}`);
      closeEditor();
      flash("Yazı silindi. Site 1–2 dakika içinde güncellenecek.", "ok");
    } catch (err) {
      Auth.ui.note($("editorMsg"), err.message, "error");
    }
  });

  // çıkış
  $("logout").addEventListener("click", () => Auth.logout().then(() => location.replace("/")));

  // başlangıç: giriş yapılmamışsa giriş sayfasına
  Auth.user().then((u) => {
    if (!u || !Auth.isAdmin(u)) return location.replace("/yonetici/");
    me = Auth.displayName(u);
    $("hello").textContent = `Merhaba, ${me}`;
    loadList();
  });
}
