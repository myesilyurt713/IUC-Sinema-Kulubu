// Okur yorumları.
// Yalnızca üyeler yorum gönderebilir; yorum "onay bekliyor" olarak saklanır ve sitede görünmez.
// Yönetici panelinden onaylanan yorumlar yazının altında yayınlanır, reddedilenler silinir.
//
//   GET  ?post=<yazı>                 → yazının onaylı yorumları (herkese açık)
//   POST { post, text }               → yeni yorum gönder (üye girişi gerekir, onaya düşer)
//   GET  ?admin=pending | approved    → yönetici: onay bekleyen / yayındaki yorumlar
//   POST { action: approve | reject | remove, id, post } → yönetici işlemleri
//
// Saklama (Netlify Blobs, "comments" deposu):
//   pending/<id>            onay bekleyen yorum
//   approved/<yazı>/<id>    yayındaki yorum
//   rate/<üye özeti>        aynı üyenin kısa sürede çok yorum göndermesini engellemek için
const { json, store, hash, validSlug, postExists, parseBody, isAdmin, currentUser, displayName } = require("../lib/common");

const MAX_TEXT = 2000;
const RATE_WINDOW = 10 * 60 * 1000; // 10 dakika
const RATE_MAX = 5;                 // bu sürede en fazla 5 yorum
const validId = (s) => typeof s === "string" && /^[a-z0-9]{8,40}$/.test(s);
const clean = (s, max) => String(s || "").replace(/\r\n/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
  .replace(/\n{3,}/g, "\n\n").trim().slice(0, max);

async function readAll(s, prefix) {
  const { blobs } = await s.list({ prefix });
  const items = await Promise.all(blobs.map((b) => s.get(b.key, { type: "json" })));
  return items.filter(Boolean);
}

const publicView = (c) => ({ id: c.id, name: c.name, text: c.text, created: c.created });

exports.handler = async (event, context) => {
  const user = currentUser(context);
  const q = event.queryStringParameters || {};
  let s;
  try {
    s = store(event, "comments");
  } catch (e) {
    console.error(e);
    return json(500, { error: "Yorum sistemi şu an kullanılamıyor." });
  }

  try {
    // ------------------------------------------------ yönetici
    if (q.admin || (event.httpMethod === "POST" && parseBody(event) && parseBody(event).action)) {
      if (!user) return json(401, { error: "Giriş yapman gerekiyor." });
      if (!isAdmin(user)) return json(403, { error: "Bu bölüm yalnızca yöneticiler için." });
      const who = (user.user_metadata && user.user_metadata.full_name) || user.email || "yönetici";

      if (event.httpMethod === "GET") {
        const prefix = q.admin === "approved" ? "approved/" : "pending/";
        const items = await readAll(s, prefix);
        items.sort((a, b) => (q.admin === "approved" ? b.created - a.created : a.created - b.created));
        return json(200, { comments: items.slice(0, 200) });
      }

      const body = parseBody(event);
      if (body.action === "approve") {
        if (!validId(body.id)) return json(400, { error: "Geçersiz yorum." });
        const c = await s.get(`pending/${body.id}`, { type: "json" });
        if (!c) {
          // zaten onaylanmışsa hata verme (aynı yorum iki kez onaylanabilir)
          if (validSlug(body.post) && (await s.get(`approved/${body.post}/${body.id}`, { type: "json" }))) {
            return json(200, { ok: true });
          }
          return json(404, { error: "Yorum bulunamadı. Başka bir yönetici işlemiş olabilir." });
        }
        await s.setJSON(`approved/${c.post}/${c.id}`, { ...c, approvedBy: who, approvedAt: Date.now() });
        await s.delete(`pending/${c.id}`);
        return json(200, { ok: true });
      }
      if (body.action === "reject") {
        if (!validId(body.id)) return json(400, { error: "Geçersiz yorum." });
        await s.delete(`pending/${body.id}`);
        return json(200, { ok: true });
      }
      if (body.action === "remove") {
        if (!validId(body.id) || !validSlug(body.post)) return json(400, { error: "Geçersiz yorum." });
        await s.delete(`approved/${body.post}/${body.id}`);
        return json(200, { ok: true });
      }
      return json(400, { error: "Bilinmeyen işlem." });
    }

    // ------------------------------------------------ okur: yorumları oku
    if (event.httpMethod === "GET") {
      if (!validSlug(q.post)) return json(400, { error: "Geçersiz yazı." });
      const items = await readAll(s, `approved/${q.post}/`);
      items.sort((a, b) => a.created - b.created);
      return json(200, { comments: items.map(publicView) });
    }

    // ------------------------------------------------ okur: yorum gönder
    if (event.httpMethod === "POST") {
      if (!user) return json(401, { error: "Yorum yazmak için üye girişi yapmalısın." });
      const body = parseBody(event);
      if (!body) return json(400, { error: "Geçersiz istek." });

      const post = body.post;
      const name = displayName(user);
      const text = clean(body.text, MAX_TEXT);
      if (!validSlug(post) || !(await postExists(post, event))) return json(400, { error: "Yazı bulunamadı." });
      if (text.length < 3) return json(400, { error: "Yorum çok kısa." });

      const ipKey = `rate/${hash("comment", user.sub || user.email)}`;
      const now = Date.now();
      const recent = ((await s.get(ipKey, { type: "json" })) || []).filter((t) => now - t < RATE_WINDOW);
      if (recent.length >= RATE_MAX) {
        return json(429, { error: "Kısa sürede çok fazla yorum gönderdin. Biraz sonra tekrar dene." });
      }
      await s.setJSON(ipKey, [...recent, now]);

      const id = now.toString(36) + hash(Math.random(), now).slice(0, 10);
      await s.setJSON(`pending/${id}`, { id, post, name, email: user.email || "", user: user.sub || "", text, created: now });
      return json(202, { ok: true });
    }

    return json(405, { error: "Desteklenmeyen istek." });
  } catch (err) {
    console.error(err);
    return json(502, { error: "Bir sorun oluştu, biraz sonra tekrar dene." });
  }
};
