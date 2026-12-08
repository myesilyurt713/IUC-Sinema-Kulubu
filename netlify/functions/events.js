// Etkinlik albümü: yöneticiler etkinlik ekler, düzenler, siler ve fotoğraf yükler.
// Etkinlikler content/events/ altında Markdown olarak GitHub deposuna yazılır; Netlify siteyi 1–2 dakikada yeniler.
// Yalnızca yöneticiler kullanabilir. Gerekli ortam değişkenleri posts.js ile aynı (GITHUB_TOKEN, GITHUB_REPO).
//
//   GET                         → etkinlik listesi
//   GET ?file=<ad>.md           → etkinliğin metni
//   POST { action: "upload", name, data }  → görsel yükle (site yeniden yayınlanmaz: [skip netlify])
//   POST { file, sha, text }    → etkinliği kaydet (yeni ya da güncelle)
//   DELETE ?file=&sha=          → etkinliği sil
const { isAdmin } = require("../lib/common");

const DIR = "content/events";
const UPLOAD_DIR = "static/uploads/etkinlik";
const MAX_TEXT = 200 * 1024;
const MAX_IMAGE = 4 * 1024 * 1024;

const json = (statusCode, data) => ({
  statusCode,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  body: JSON.stringify(data),
});
const branch = () => process.env.GITHUB_BRANCH || "main";
const validFile = (f) => typeof f === "string" && /^[a-z0-9][a-z0-9-]{0,120}\.md$/.test(f);

function gh(path, opts = {}) {
  return fetch(`https://api.github.com/repos/${process.env.GITHUB_REPO}/contents/${path}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      Accept: opts.raw ? "application/vnd.github.raw+json" : "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "iuc-sinema-kulubu-panel",
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
    },
  });
}

function frontValue(text, key) {
  const m = text.match(new RegExp(`^${key}:[ \\t]*(.*)$`, "m"));
  if (!m) return "";
  const v = m[1].trim();
  if (v.startsWith('"')) { try { return JSON.parse(v); } catch (e) { return v.slice(1, -1); } }
  return v.replace(/^'|'$/g, "");
}

async function getFile(path) {
  const r = await gh(`${path}?ref=${encodeURIComponent(branch())}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  const d = await r.json();
  return { sha: d.sha, text: Buffer.from(d.content || "", "base64").toString("utf-8") };
}

async function putFile(path, contentB64, message, sha) {
  const r = await gh(path, {
    method: "PUT",
    body: JSON.stringify({ message, content: contentB64, branch: branch(), ...(sha ? { sha } : {}) }),
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 409 || r.status === 422) throw Object.assign(new Error("conflict"), { code: r.status });
  if (!r.ok) throw new Error(`GitHub ${r.status}: ${d.message || ""}`);
  return d;
}

exports.handler = async (event, context) => {
  const user = context.clientContext && context.clientContext.user;
  if (!user) return json(401, { error: "Giriş yapman gerekiyor." });
  if (!isAdmin(user)) return json(403, { error: "Bu bölüm yalnızca yöneticiler için." });
  if (!process.env.GITHUB_TOKEN || !process.env.GITHUB_REPO) {
    return json(500, { error: "Sunucu ayarı eksik: GITHUB_TOKEN ve GITHUB_REPO Netlify'da tanımlanmalı." });
  }
  const q = event.queryStringParameters || {};
  const who = (user.user_metadata && user.user_metadata.full_name) || user.email;

  try {
    if (event.httpMethod === "GET") {
      if (q.file) {
        if (!validFile(q.file)) return json(400, { error: "Geçersiz dosya adı." });
        const f = await getFile(`${DIR}/${q.file}`);
        if (!f) return json(404, { error: "Etkinlik bulunamadı." });
        return json(200, { file: q.file, sha: f.sha, text: f.text });
      }
      const r = await gh(`${DIR}?ref=${encodeURIComponent(branch())}`);
      if (r.status === 404) return json(200, { events: [] });
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      const items = (await r.json()).filter((i) => i.type === "file" && i.name.endsWith(".md"));
      const events = await Promise.all(items.map(async (i) => {
        const rr = await gh(`${DIR}/${i.name}?ref=${encodeURIComponent(branch())}`, { raw: true });
        const text = rr.ok ? await rr.text() : "";
        return {
          file: i.name,
          title: frontValue(text, "title") || i.name,
          type: frontValue(text, "type"),
          date: frontValue(text, "date") || i.name.slice(0, 10),
          photos: (text.match(/^\s+-\s+"?\/uploads\//gm) || []).length,
          draft: /^draft:\s*true\s*$/m.test(text),
        };
      }));
      events.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      return json(200, { events, me: who });
    }

    let body;
    try { body = JSON.parse(event.body || "{}") || {}; } catch (e) { return json(400, { error: "Geçersiz istek." }); }

    if (event.httpMethod === "POST" && body.action === "upload") {
      const bytes = Buffer.from(String(body.data || ""), "base64");
      if (!bytes.length || bytes.length > MAX_IMAGE) return json(400, { error: "Görsel en fazla 4 MB olabilir." });
      const ext = (String(body.name || "").match(/\.(jpe?g|png|webp)$/i) || [, "jpg"])[1].toLowerCase();
      const base = String(body.name || "foto").replace(/\.[^.]+$/, "").toLowerCase()
        .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i")
        .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "foto";
      const name = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}-${base}.${ext}`;
      // [skip netlify]: her fotoğraf için ayrı yayın başlamasın; site, etkinlik kaydedilince bir kez güncellenir.
      await putFile(`${UPLOAD_DIR}/${name}`, bytes.toString("base64"), `Etkinlik fotoğrafı: ${name} (${who}) [skip netlify]`);
      return json(200, { path: `/uploads/etkinlik/${name}` });
    }

    if (event.httpMethod === "POST") {
      const text = String(body.text || "");
      if (!text.startsWith("---") || text.length > MAX_TEXT) return json(400, { error: "Etkinlik biçimi geçersiz." });
      let file = body.file;
      if (!validFile(file)) return json(400, { error: "Geçersiz dosya adı." });
      const title = frontValue(text, "title") || file;
      const content = Buffer.from(text, "utf-8").toString("base64");
      if (body.sha) {
        await putFile(`${DIR}/${file}`, content, `Etkinlik güncellendi: ${title} (${who})`, body.sha);
      } else {
        const stem = file.replace(/\.md$/, "");
        for (let n = 1; ; n++) {
          file = n === 1 ? `${stem}.md` : `${stem}-${n}.md`;
          if (!(await getFile(`${DIR}/${file}`))) break;
          if (n > 20) return json(409, { error: "Bu adda çok fazla etkinlik var." });
        }
        await putFile(`${DIR}/${file}`, content, `Yeni etkinlik: ${title} (${who})`);
      }
      const saved = await getFile(`${DIR}/${file}`);
      return json(200, { file, sha: saved && saved.sha });
    }

    if (event.httpMethod === "DELETE") {
      if (!validFile(q.file) || !q.sha) return json(400, { error: "Geçersiz istek." });
      const r = await gh(`${DIR}/${q.file}`, {
        method: "DELETE",
        body: JSON.stringify({ message: `Etkinlik silindi: ${q.file} (${who})`, sha: q.sha, branch: branch() }),
      });
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      return json(200, { ok: true });
    }

    return json(405, { error: "Desteklenmeyen istek." });
  } catch (err) {
    if (err.code === 409 || err.code === 422) {
      return json(409, { error: "Bu etkinlik sen düzenlerken başka biri tarafından değiştirilmiş. Sayfayı yenileyip tekrar dene." });
    }
    console.error(err);
    return json(502, { error: "Kaydedilemedi. GitHub bağlantısını kontrol et." });
  }
};
