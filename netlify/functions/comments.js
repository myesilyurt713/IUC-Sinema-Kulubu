// Okur yorumları ve etkinlik düşünceleri.
// Yalnızca üyeler yazabilir; gönderilen yazı onay beklemeden hemen yayınlanır.
// Yöneticiler istedikleri yorumu sitedeki yorumun yanındaki "Sil" düğmesiyle ya da panelden kaldırabilir.
//
//   GET  ?post=<yazı>                 → yazının yorumları (herkese açık)
//   POST { post, text }               → yeni yorum gönder (üye girişi gerekir, hemen yayınlanır)
//   GET  ?admin=recent                → yönetici: son yorumlar (en yeni önce)
//   POST { action: "remove", id, post } → yönetici: yorumu sil
//
// Saklama (Netlify Blobs, "comments" deposu):
//   approved/<yazı>/<id>    yayındaki yorum
//   pending/<id>            eski onay sisteminden kalan yorum; yönetici paneli açılınca yayınlanır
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
        // onay sistemi kaldırıldı: o zamandan kalan bekleyen yorumlar şimdi yayınlanır
        const leftovers = await readAll(s, "pending/");
        for (const c of leftovers) {
          if (validSlug(c.post) && validId(c.id)) await s.setJSON(`approved/${c.post}/${c.id}`, c);
          await s.delete(`pending/${c.id}`);
        }
        const items = [...(await readAll(s, "approved/")), ...leftovers.filter((c) => validSlug(c.post) && validId(c.id))];
        const seen = new Set();
        const unique = items.filter((c) => !seen.has(c.id) && seen.add(c.id));
        unique.sort((a, b) => b.created - a.created);
        return json(200, { comments: unique.slice(0, 200) });
      }

      const body = parseBody(event);
      if (body.action === "remove") {
        if (!validId(body.id)) return json(400, { error: "Geçersiz yorum." });
        if (validSlug(body.post)) await s.delete(`approved/${body.post}/${body.id}`);
        await s.delete(`pending/${body.id}`);
        console.log(`yorum silindi: ${body.post}/${body.id} (${who})`);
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
      const c = { id, post, name, email: user.email || "", user: user.sub || "", text, created: now };
      await s.setJSON(`approved/${post}/${id}`, c);
      return json(201, { ok: true, comment: publicView(c) });
    }

    return json(405, { error: "Desteklenmeyen istek." });
  } catch (err) {
    console.error(err);
    return json(502, { error: "Bir sorun oluştu, biraz sonra tekrar dene." });
  }
};
