// Üye puanları: üyeler filme 1–5 yıldız verir, sitede ortalama kadar dolu yıldız ve oy sayısı görünür.
//
//   GET  ?post=<yazı>              → { average, count, mine }  (mine yalnızca giriş yapmış üyeye)
//   POST { post, stars: 1..5 }     → oyu kaydeder; üye girişi gerekir, aynı üye tekrar oy verirse oyu güncellenir
//
// Saklama (Netlify Blobs, "ratings" deposu): her oy ayrı bir anahtar, puan anahtarın içinde:
//   v/<yazı>/<üye özeti>/<yıldız>
// Böylece ortalama tek bir listeleme ile hesaplanır ve aynı anda gelen oylar birbirini ezmez.
const { json, store, hash, validSlug, postExists, parseBody, currentUser } = require("../lib/common");

async function votesOf(s, post) {
  const { blobs } = await s.list({ prefix: `v/${post}/` });
  const votes = {};
  for (const { key } of blobs) {
    const [, , voter, stars] = key.split("/");
    const n = Number(stars);
    if (voter && n >= 1 && n <= 5) votes[voter] = n;
  }
  return votes;
}

function summary(votes, voterKey) {
  const values = Object.values(votes);
  const count = values.length;
  const avg5 = count ? values.reduce((a, b) => a + b, 0) / count : 0;
  return {
    count,
    average: count ? Math.round(avg5 * 2 * 10) / 10 : null, // 10 üzerinden, tek ondalık
    mine: (voterKey && votes[voterKey]) || null,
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
      return json(200, summary(await votesOf(s, q.post), keyFor(q.post)));
    }

    if (event.httpMethod === "POST") {
      if (!user) return json(401, { error: "Puan vermek için üye girişi yapmalısın." });
      const body = parseBody(event);
      if (!body) return json(400, { error: "Geçersiz istek." });
      const { post } = body;
      const stars = Number(body.stars);
      if (!validSlug(post) || !(await postExists(post, event))) return json(400, { error: "Yazı bulunamadı." });
      if (!Number.isInteger(stars) || stars < 1 || stars > 5) return json(400, { error: "1 ile 5 yıldız arasında seç." });
      const voterKey = keyFor(post);

      // üyenin eski oyunu sil, yenisini yaz
      const { blobs } = await s.list({ prefix: `v/${post}/${voterKey}/` });
      await s.set(`v/${post}/${voterKey}/${stars}`, String(Date.now()));
      await Promise.all(blobs.filter((b) => b.key !== `v/${post}/${voterKey}/${stars}`).map((b) => s.delete(b.key)));

      const votes = await votesOf(s, post);
      votes[voterKey] = stars; // listeleme yeni oyu henüz göstermese de sonuç doğru olsun
      return json(200, summary(votes, voterKey));
    }

    return json(405, { error: "Desteklenmeyen istek." });
  } catch (err) {
    console.error(err);
    return json(502, { error: "Bir sorun oluştu, biraz sonra tekrar dene." });
  }
};
