// Netlify Identity bu fonksiyonu her yeni kayıtta otomatik çağırır.
// Kayıt formundaki "Yönetici kodu", Netlify'da ADMIN_INVITE_CODE adıyla kaydedilen kodla
// aynı değilse kayıt reddedilir. Kod ayarlanmamışsa hiç kimse kayıt olamaz.
const crypto = require("crypto");

function same(a, b) {
  const x = crypto.createHash("sha256").update(String(a)).digest();
  const y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

exports.handler = async (event) => {
  const secret = (process.env.ADMIN_INVITE_CODE || "").trim();
  let user = {};
  try {
    user = (JSON.parse(event.body || "{}").user) || {};
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ msg: "invite: bad request" }) };
  }
  const meta = user.user_metadata || {};
  const code = String(meta.invite_code || "").trim();

  if (!secret || !code || !same(code, secret)) {
    return { statusCode: 403, body: JSON.stringify({ msg: "invite code is wrong" }) };
  }
  return { statusCode: 200, body: JSON.stringify({}) };
};
