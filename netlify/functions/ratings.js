// Üye puanları: üyeler filme 1–5 yıldız verir, sitede 10 üzerinden ortalama ve oy sayısı görünür.
//
//   GET  ?post=<yazı>              → { average, count, mine }  (mine yalnızca giriş yapmış üyeye)
//   POST { post, stars: 1..5 }     → oyu kaydeder; üye girişi gerekir, aynı üye tekrar oy verirse oyu güncellenir
//
// Saklama (Netlify Blobs, "ratings" deposu): <yazı> → { votes: { üye özeti: yıldız } }
const { json, store, hash, validSlug, postExists, parseBody, currentUser } = require("../lib/common");

function summary(data, voterKey) {
  const values = Object.values((data && data.votes) || {});
  const count = values.length;
  const avg5 = count ? values.reduce((a, b) => a + b, 0) / count : 0;
  return {
    count,
    average: count ? Math.round(avg5 * 2 * 10) / 10 : null, // 10 üzerinden, tek ondalık
    mine: (voterKey && data && data.votes && data.votes[voterKey]) || null,
  };
}

exports.handler = async (event, context) => {
  const q = event.queryStringParameters || {};
  const user = currentUser(context);
  const keyFor = (post) => (user ? hash(post, user.sub || user.email) : null);
  let s;
  try {
    s = store(event, "ratings");
  } catch (e) {
    console.error(e);
    return json(500, { error: "Puan sistemi şu an kullanılamıyor." });
  }

  try {
    if (event.httpMethod === "GET") {
      if (!validSlug(q.post)) return json(400, { error: "Geçersiz yazı." });
      const data = await s.get(q.post, { type: "json" });
      return json(200, summary(data, keyFor(q.post)));
    }

    if (event.httpMethod === "POST") {
      if (!user) return json(401, { error: "Puan vermek için üye girişi yapmalısın." });
      const body = parseBody(event);
      if (!body) return json(400, { error: "Geçersiz istek." });
      const { post } = body;
      const stars = Number(body.stars);
      if (!validSlug(post) || !(await postExists(post))) return json(400, { error: "Yazı bulunamadı." });
      if (!Number.isInteger(stars) || stars < 1 || stars > 5) return json(400, { error: "1 ile 5 yıldız arasında seç." });
      const voterKey = keyFor(post);

      // Aynı anda gelen oylar birbirini silmesin diye koşullu yazma, gerekirse yeniden dene.
      for (let attempt = 0; attempt < 6; attempt++) {
        const found = await s.getWithMetadata(post, { type: "json" });
        const data = { votes: {}, ...((found && found.data) || {}) };
        data.votes = { ...data.votes, [voterKey]: stars };
        const opts = found && found.etag ? { onlyIfMatch: found.etag } : { onlyIfNew: true };
        const res = await s.setJSON(post, data, opts);
        if (!res || res.modified !== false) return json(200, summary(data, voterKey));
        await new Promise((r) => setTimeout(r, 50 + Math.random() * 150));
      }
      return json(503, { error: "Şu an çok yoğun, tekrar dene." });
    }

    return json(405, { error: "Desteklenmeyen istek." });
  } catch (err) {
    console.error(err);
    return json(502, { error: "Bir sorun oluştu, biraz sonra tekrar dene." });
  }
};
