// Yönetici panelinden sabit sayfaları (ör. Hakkımızda) düzenlemek için.
// Yalnızca yöneticiler kullanabilir. Değişiklik GitHub deposuna yazılır, Netlify siteyi 1–2 dakikada yeniler.
//   GET                 → sayfa listesi
//   GET ?file=<ad>.md   → sayfanın metni
//   POST { file, sha, text } → sayfayı kaydet
const { isAdmin } = require("../lib/common");

const PAGES_DIR = "content/pages";
const MAX_TEXT = 100 * 1024;

const json = (statusCode, data) => ({
  statusCode,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  body: JSON.stringify(data),
});
const branch = () => process.env.GITHUB_BRANCH || "main";
const validFile = (f) => typeof f === "string" && /^[A-Za-z0-9ÇĞİÖŞÜçğıöşü][A-Za-z0-9ÇĞİÖŞÜçğıöşü _-]{0,80}\.md$/.test(f);

function gh(path, opts = {}) {
  return fetch(`https://api.github.com/repos/${process.env.GITHUB_REPO}/contents/${path}`, {
    ...opts,
    headers: {
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "iuc-sinema-kulubu-panel",
      ...(opts.body ? { "Content-Type": "application/json" } : {}),
    },
  });
}
const enc = (f) => f.split("/").map(encodeURIComponent).join("/");

async function getFile(file) {
  const r = await gh(`${PAGES_DIR}/${enc(file)}?ref=${encodeURIComponent(branch())}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  const d = await r.json();
  return { sha: d.sha, text: Buffer.from(d.content || "", "base64").toString("utf-8") };
}
function titleOf(text, fallback) {
  const m = text.match(/^title:[ \t]*(.*)$/m);
  if (!m) return fallback;
  const v = m[1].trim();
  if (v.startsWith('"')) { try { return JSON.parse(v); } catch (e) { /* düz metin */ } }
  return v.replace(/^'|'$/g, "") || fallback;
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
        if (!validFile(q.file)) return json(400, { error: "Geçersiz sayfa." });
        const f = await getFile(q.file);
        if (!f) return json(404, { error: "Sayfa bulunamadı." });
        return json(200, { file: q.file, sha: f.sha, text: f.text });
      }
      const r = await gh(`${PAGES_DIR}?ref=${encodeURIComponent(branch())}`);
      if (r.status === 404) return json(200, { pages: [] });
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      const items = (await r.json()).filter((i) => i.type === "file" && i.name.endsWith(".md"));
      const pages = await Promise.all(items.map(async (i) => {
        const f = await getFile(i.name);
        return { file: i.name, title: titleOf((f && f.text) || "", i.name.replace(/\.md$/, "")) };
      }));
      return json(200, { pages });
    }

    if (event.httpMethod === "POST") {
      let body;
      try { body = JSON.parse(event.body || "{}"); } catch (e) { return json(400, { error: "Geçersiz istek." }); }
      const text = String(body.text || "");
      if (!validFile(body.file) || !body.sha) return json(400, { error: "Geçersiz sayfa." });
      if (!text.startsWith("---") || text.length > MAX_TEXT) return json(400, { error: "Sayfa biçimi geçersiz." });
      const r = await gh(`${PAGES_DIR}/${enc(body.file)}`, {
        method: "PUT",
        body: JSON.stringify({
          message: `Sayfa güncellendi: ${titleOf(text, body.file)} (${who})`,
          content: Buffer.from(text, "utf-8").toString("base64"),
          sha: body.sha,
          branch: branch(),
        }),
      });
      if (r.status === 409 || r.status === 422) {
        return json(409, { error: "Bu sayfa sen düzenlerken başka biri tarafından değiştirilmiş. Sayfayı yenileyip tekrar dene." });
      }
      if (!r.ok) throw new Error(`GitHub ${r.status}`);
      const d = await r.json();
      return json(200, { file: body.file, sha: d.content && d.content.sha });
    }

    return json(405, { error: "Desteklenmeyen istek." });
  } catch (err) {
    console.error(err);
    return json(502, { error: "Kaydedilemedi. GitHub bağlantısını kontrol et." });
  }
};
