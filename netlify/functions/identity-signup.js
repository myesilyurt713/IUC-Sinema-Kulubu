// Netlify Identity bu fonksiyonu yeni bir kullanıcı e-postasını onayladığında çağırır.
// Doğru yönetici koduyla kayıt olan "admin", diğer herkes "member" (üye) rolü alır.
// Yönetici kodu kullanıcının bilgilerinden silinir.
const { same } = require("./identity-validate");

exports.handler = async (event) => {
  let user = {};
  try {
    user = (JSON.parse(event.body || "{}").user) || {};
  } catch (e) {
    return { statusCode: 400, body: JSON.stringify({ msg: "signup: bad request" }) };
  }
  const secret = (process.env.ADMIN_INVITE_CODE || "").trim();
  const meta = { ...(user.user_metadata || {}) };
  const code = String(meta.invite_code || "").trim();
  delete meta.invite_code;
  const isAdmin = !!(secret && code && same(code, secret));
  const app = user.app_metadata || {};
  const roles = (app.roles || []).filter((r) => r !== "admin" && r !== "member");
  roles.push(isAdmin ? "admin" : "member");
  return {
    statusCode: 200,
    body: JSON.stringify({ app_metadata: { ...app, roles }, user_metadata: meta }),
  };
};
