/* Yönetici paneli: etkinlik ekleme, düzenleme, silme ve fotoğraf yükleme */
{
  const $ = (id) => document.getElementById(id);
  const form = $("eventEditor");
  const msg = $("eventMsg");
  const E = window.Etkinlik;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
  const trDate = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ""); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : s; };
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const slug = (s) => String(s || "").toLocaleLowerCase("tr")
    .replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "etkinlik";

  let current = null;  // { file, sha, meta }
  let photos = [];     // { path } yüklenmiş ya da { name, dataUrl } yeni
  let poster = null;   // { path } ya da { name, dataUrl } ya da null

  function flash(text, kind) { Auth.ui.note($("flash"), text, kind); if (text) window.scrollTo({ top: 0, behavior: "smooth" }); }

  async function loadList() {
    $("eventState").hidden = false;
    $("eventState").textContent = "Etkinlikler yükleniyor…";
    $("eventList").innerHTML = "";
    try {
      const { events } = await E.api("GET");
      $("eventState").textContent = "Henüz etkinlik yok. İlk etkinliği sen ekle!";
      $("eventState").hidden = events.length > 0;
      $("eventList").innerHTML = events.map((e) => `
        <li>
          <div class="pl-main">
            <strong>${esc(e.title)}</strong>
            <span class="muted">${esc([trDate(e.date), e.type, `${e.photos} fotoğraf`].filter(Boolean).join(" · "))}</span>
          </div>
          ${e.draft ? '<span class="tag-draft">Taslak</span>' : ""}
          <button class="btn btn-ghost btn-sm" type="button" data-event="${esc(e.file)}">Düzenle</button>
        </li>`).join("");
    } catch (err) {
      $("eventState").textContent = err.message;
    }
  }
  $("eventList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-event]");
    if (b) open(b.dataset.event);
  });

  // ---------------- fotoğraflar
  function renderPhotos() {
    $("evPhotos").innerHTML = photos.map((p, i) => `
      <li class="${i === 0 ? "is-cover" : ""}">
        <img src="${esc(p.dataUrl || p.path)}" alt="">
        ${p.dataUrl ? '<span class="photo-new">Yeni</span>' : ""}
        <button type="button" class="photo-cover" data-cover="${i}">${i === 0 ? "Kapak" : "Kapak yap"}</button>
        <button type="button" class="photo-x" data-x="${i}" aria-label="Fotoğrafı çıkar">×</button>
      </li>`).join("");
  }
  async function addPhotos(files) {
    Auth.ui.note(msg, "");
    for (const f of files) {
      try { photos.push(await E.shrink(f, E.PHOTO_MAX)); } catch (err) { Auth.ui.note(msg, err.message, "error"); }
    }
    renderPhotos();
  }
  $("evFiles").addEventListener("change", () => { addPhotos([...$("evFiles").files]); $("evFiles").value = ""; });
  $("evDrop").addEventListener("dragover", (e) => { e.preventDefault(); $("evDrop").classList.add("is-over"); });
  $("evDrop").addEventListener("dragleave", () => $("evDrop").classList.remove("is-over"));
  $("evDrop").addEventListener("drop", (e) => { e.preventDefault(); $("evDrop").classList.remove("is-over"); addPhotos([...e.dataTransfer.files]); });
  $("evPhotos").addEventListener("click", (e) => {
    const x = e.target.closest("[data-x]");
    const c = e.target.closest("[data-cover]");
    if (x) photos.splice(+x.dataset.x, 1);
    else if (c && +c.dataset.cover > 0) photos.unshift(...photos.splice(+c.dataset.cover, 1));
    else return;
    renderPhotos();
  });

  // ---------------- afiş
  function renderPoster() {
    const src = poster && (poster.dataUrl || poster.path);
    $("evPosterImg").hidden = !src;
    if (src) $("evPosterImg").src = src; else $("evPosterImg").removeAttribute("src");
    $("evPosterHint").hidden = !!src;
    $("evPosterRemove").hidden = !src;
  }
  $("evPosterFile").addEventListener("change", async () => {
    const f = $("evPosterFile").files[0];
    if (!f) return;
    try { poster = await E.shrink(f, E.POSTER_MAX); renderPoster(); } catch (err) { Auth.ui.note(msg, err.message, "error"); }
    $("evPosterFile").value = "";
  });
  $("evPosterRemove").addEventListener("click", () => { poster = null; renderPoster(); });

  // ---------------- aç / kapat
  async function open(file) {
    flash("");
    Auth.ui.note(msg, "");
    form.reset();
    current = null;
    photos = [];
    poster = null;
    renderPhotos();
    renderPoster();
    form.date.value = today();
    $("eventDelete").hidden = !file;
    $("eventEditorTitle").textContent = file ? "Etkinliği düzenle" : "Yeni etkinlik";
    $("listView").hidden = true;
    form.hidden = false;
    window.scrollTo(0, 0);
    if (!file) { form.title.focus(); return; }

    const submit = form.querySelector("[type=submit]");
    submit.disabled = true;
    Auth.ui.note(msg, "Etkinlik yükleniyor…");
    try {
      const d = await E.api("GET", "?file=" + encodeURIComponent(file));
      const { meta, body } = E.parseFront(d.text);
      current = { file: d.file, sha: d.sha, meta };
      form.title.value = meta.title || "";
      form.type.value = meta.type || "";
      form.date.value = /^\d{4}-\d{2}-\d{2}/.test(meta.date || "") ? String(meta.date).slice(0, 10) : today();
      form.clubs.value = (Array.isArray(meta.clubs) ? meta.clubs : []).join(", ");
      form.draft.checked = meta.draft === true;
      form.body.value = body.trim();
      photos = (Array.isArray(meta.photos) ? meta.photos : []).filter(Boolean).map((path) => ({ path }));
      poster = meta.poster ? { path: meta.poster } : null;
      renderPhotos();
      renderPoster();
      Auth.ui.note(msg, "");
    } catch (err) {
      Auth.ui.note(msg, err.message, "error");
    } finally {
      submit.disabled = false;
    }
  }
  function close() {
    form.hidden = true;
    $("listView").hidden = false;
    if (location.hash.startsWith("#etkinlik=")) history.replaceState(null, "", location.pathname);
    loadList();
  }
  $("newEvent").addEventListener("click", () => open(null));
  $("eventCancel").addEventListener("click", close);

  // ---------------- kaydet
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const title = form.title.value.trim();
    if (!title) return Auth.ui.note(msg, "Etkinliğin adını yaz.", "error");
    const date = form.date.value || today();
    Auth.ui.busy(form, true, "Kaydediliyor…");
    try {
      const fresh = photos.filter((p) => p.dataUrl);
      if (fresh.length) {
        const paths = await E.upload(fresh, (i, n) => Auth.ui.note(msg, `Fotoğraf yükleniyor (${i}/${n})…`));
        fresh.forEach((p, i) => { p.path = paths[i]; delete p.dataUrl; });
      }
      if (poster && poster.dataUrl) {
        Auth.ui.note(msg, "Afiş yükleniyor…");
        const [path] = await E.upload([poster]);
        poster = { path };
      }
      const meta = {
        ...(current ? current.meta : {}),
        title,
        date,
        type: form.type.value.trim(),
        clubs: form.clubs.value.split(",").map((s) => s.trim()).filter(Boolean),
        poster: poster ? poster.path : "",
        photos: photos.map((p) => p.path),
        draft: form.draft.checked,
      };
      const file = current ? current.file : `${date}-${slug(title)}.md`;
      Auth.ui.note(msg, "Etkinlik kaydediliyor…");
      await E.api("POST", "", { file, sha: current && current.sha, text: E.buildText(meta, form.body.value) });
      Auth.ui.note(msg, "");
      close();
      flash(meta.draft ? "Taslak kaydedildi. Sitede görünmeyecek." : "Etkinlik kaydedildi! Site 1–2 dakika içinde güncellenecek.", "ok");
    } catch (err) {
      renderPhotos();
      Auth.ui.note(msg, err.message, "error");
    } finally {
      Auth.ui.busy(form, false);
    }
  });

  // ---------------- sil
  $("eventDelete").addEventListener("click", async () => {
    if (!current) return;
    if (!window.confirm(`"${form.title.value}" etkinliği kalıcı olarak silinsin mi? Bu işlem geri alınamaz.`)) return;
    try {
      await E.api("DELETE", `?file=${encodeURIComponent(current.file)}&sha=${encodeURIComponent(current.sha)}`);
      close();
      flash("Etkinlik silindi. Site 1–2 dakika içinde güncellenecek.", "ok");
    } catch (err) {
      Auth.ui.note(msg, err.message, "error");
    }
  });

  Auth.user().then((u) => {
    if (!u || !Auth.isAdmin(u)) return;
    loadList();
    // etkinlik sayfasındaki "Etkinliği düzenle" bağlantısı: #etkinlik=<dosya>
    const m = /^#etkinlik=([a-z0-9-]+\.md)$/.exec(location.hash);
    if (m) open(m[1]);
  });
}
