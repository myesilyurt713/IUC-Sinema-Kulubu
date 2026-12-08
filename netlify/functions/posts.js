// Yönetici panelinin yazıları GitHub deposuna kaydetmesini sağlar.
// Yalnızca Netlify Identity ile giriş yapmış yöneticiler kullanabilir.
// Gerekli Netlify ortam değişkenleri:
//   GITHUB_TOKEN  – depoya "Contents: Read and write" izni olan GitHub erişim anahtarı
//   GITHUB_REPO   – örn. myesilyurt713/IUC-Sinema-Kulubu
//   GITHUB_BRANCH – (isteğe bağlı) varsayılan: main

const { isAdmin } = require("../lib/common");

const POSTS_DIR = "content/posts";
const UPLOAD_DIR = "static/uploads";
const MAX_TEXT = 300 * 1024;
const MAX_IMAGE = 4 * 1024 * 1024;

const json = (statusCode, data) => ({
  statusCode,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  body: JSON.stringify(data),
});

function gh(path, opts = {}) {
  const repo = process.env.GITHUB_REPO;
  const url = `https://api.github.com/repos/${repo}/contents/${path}`;
  return fetch(url, {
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

const branch = () => process.env.GITHUB_BRANCH || "main";
const validPost = (f) => typeof f === "string" && /^[a-z0-9][a-z0-9-]{0,120}\.md$/.test(f);

function frontValue(text, key) {
  const m = text.match(new RegExp(`^${key}:[ \\t]*(.*)$`, "m"));
  if (!m) return "";
  let v = m[1].trim();
  if (v.startsWith('"')) { try { return JSON.parse(v); } catch (e) { return v.slice(1, -1); } }
  if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  return v;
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
  if (r.status === 409 || r.status === 422) {
    const err = new Error("conflict");
    err.code = r.status;
    throw err;
  }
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
    // ---- liste / tek yazı
    if (event.httpMethod === "GET") {
      if (q.file) {
        if (!validPost(q.file)) return json(400, { error: "Geçersiz dosya adı." });
        const f = await getFile(`${POSTS_DIR}/${q.file}`);
        if (!f) return json(404, { error: "Yazı bulunamadı." });
        return json(200, { file: q.file, sha: f.sha, text: f.text });
      }
      const r = await gh(`${POSTS_DIR}?ref=${encodeURIComponent(branch())}`);
      if (r.status === 404) return json(200, { posts: [] });
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      const items = (await r.json()).filter((i) => i.type === "file" && i.name.endsWith(".md"));
      const posts = await Promise.all(items.map(async (i) => {
        const rr = await gh(`${POSTS_DIR}/${i.name}?ref=${encodeURIComponent(branch())}`, { raw: true });
        const text = rr.ok ? await rr.text() : "";
        return {
          file: i.name,
          title: frontValue(text, "title") || i.name,
          film: frontValue(text, "film"),
          author: frontValue(text, "author"),
          date: frontValue(text, "date") || i.name.slice(0, 10),
          draft: /^draft:\s*true\s*$/m.test(text),
        };
      }));
      posts.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      return json(200, { posts, me: who });
    }

    const body = JSON.parse(event.body || "{}");

    // ---- görsel yükleme
    if (event.httpMethod === "POST" && body.action === "upload") {
      const data = String(body.data || "");
      const bytes = Buffer.from(data, "base64");
      if (!bytes.length || bytes.length > MAX_IMAGE) return json(400, { error: "Görsel en fazla 4 MB olabilir." });
      const ext = (String(body.name || "").match(/\.(jpe?g|png|webp|gif)$/i) || [, "jpg"])[1].toLowerCase();
      const base = String(body.name || "gorsel").replace(/\.[^.]+$/, "").toLowerCase()
        .normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i")
        .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "gorsel";
      const name = `${Date.now().toString(36)}-${base}.${ext}`;
      await putFile(`${UPLOAD_DIR}/${name}`, bytes.toString("base64"), `Görsel yüklendi: ${name} (${who})`);
      return json(200, { path: `/uploads/${name}` });
    }

    // ---- kaydet (yeni ya da güncelle)
    if (event.httpMethod === "POST") {
      const text = String(body.text || "");
      if (!text.startsWith("---") || text.length > MAX_TEXT) return json(400, { error: "Yazı biçimi geçersiz." });
      let file = body.file;
      if (!validPost(file)) return json(400, { error: "Geçersiz dosya adı." });
      const title = frontValue(text, "title") || file;
      const content = Buffer.from(text, "utf-8").toString("base64");
      if (body.sha) {
        await putFile(`${POSTS_DIR}/${file}`, content, `Yazı güncellendi: ${title} (${who})`, body.sha);
      } else {
        // yeni yazı: aynı adda dosya varsa sonuna -2, -3… ekle
        const stem = file.replace(/\.md$/, "");
        for (let n = 1; ; n++) {
          file = n === 1 ? `${stem}.md` : `${stem}-${n}.md`;
          if (!(await getFile(`${POSTS_DIR}/${file}`))) break;
          if (n > 20) return json(409, { error: "Bu adda çok fazla yazı var." });
        }
        await putFile(`${POSTS_DIR}/${file}`, content, `Yeni yazı: ${title} (${who})`);
      }
      const saved = await getFile(`${POSTS_DIR}/${file}`);
      return json(200, { file, sha: saved && saved.sha });
    }

    // ---- sil
    if (event.httpMethod === "DELETE") {
      if (!validPost(q.file) || !q.sha) return json(400, { error: "Geçersiz istek." });
      const r = await gh(`${POSTS_DIR}/${q.file}`, {
        method: "DELETE",
        body: JSON.stringify({ message: `Yazı silindi: ${q.file} (${who})`, sha: q.sha, branch: branch() }),
      });
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      return json(200, { ok: true });
    }

    return json(405, { error: "Desteklenmeyen istek." });
  } catch (err) {
    if (err.code === 409 || err.code === 422) {
      return json(409, { error: "Bu yazı sen düzenlerken başka biri tarafından değiştirilmiş. Sayfayı yenileyip tekrar dene." });
    }
    console.error(err);
    return json(502, { error: "Kaydedilemedi. GitHub bağlantısını kontrol et." });
  }
};
