// Üye puanları: okurlar filme 1–5 yıldız verir, sitede 10 üzerinden ortalama ve oy sayısı görünür.
//
//   GET  ?post=<yazı>&voter=<kimlik>        → { average, count, mine }
//   POST { post, voter, stars: 1..5 }       → oyu kaydeder (aynı kişi tekrar oy verirse oyu güncellenir)
//
// "voter", tarayıcıda saklanan rastgele bir kimliktir; sunucuda yalnızca özeti tutulur.
// Saklama (Netlify Blobs, "ratings" deposu): <yazı> → { votes: { kişi: yıldız }, ips: { ip: yeni oy sayısı } }
const { json, store, hash, clientIp, validSlug, postExists, parseBody } = require("../lib/common");

const validVoter = (s) => typeof s === "string" && /^[A-Za-z0-9-]{16,64}$/.test(s);
const MAX_VOTERS_PER_IP = 25; // aynı ağdan (ör. kampüs wifi) bir filme verilebilecek en fazla yeni oy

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

exports.handler = async (event) => {
  const q = event.queryStringParameters || {};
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
      const voterKey = validVoter(q.voter) ? hash(q.post, q.voter) : null;
      return json(200, summary(data, voterKey));
    }

    if (event.httpMethod === "POST") {
      const body = parseBody(event);
      if (!body) return json(400, { error: "Geçersiz istek." });
      const { post, voter } = body;
      const stars = Number(body.stars);
      if (!validSlug(post) || !(await postExists(post))) return json(400, { error: "Yazı bulunamadı." });
      if (!validVoter(voter)) return json(400, { error: "Geçersiz istek." });
      if (!Number.isInteger(stars) || stars < 1 || stars > 5) return json(400, { error: "1 ile 5 yıldız arasında seç." });

      const voterKey = hash(post, voter);
      const ipKey = hash("rate", clientIp(event));

      // Aynı anda gelen oylar birbirini silmesin diye koşullu yazma, gerekirse yeniden dene.
      for (let attempt = 0; attempt < 6; attempt++) {
        const found = await s.getWithMetadata(post, { type: "json" });
        const data = (found && found.data) || { votes: {}, ips: {} };
        data.votes = data.votes || {};
        data.ips = data.ips || {};
        const isNew = !(voterKey in data.votes);
        if (isNew) {
          if ((data.ips[ipKey] || 0) >= MAX_VOTERS_PER_IP) {
            return json(429, { error: "Bu ağdan bu filme çok fazla oy verildi." });
          }
          data.ips[ipKey] = (data.ips[ipKey] || 0) + 1;
        }
        data.votes[voterKey] = stars;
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
