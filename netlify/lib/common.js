// Yorum ve puan fonksiyonlarının ortak yardımcıları.
// Veriler Netlify Blobs'ta saklanır: ek bir hesap ya da ayar gerekmez.
const crypto = require("crypto");

const json = (statusCode, data) => ({
  statusCode,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  body: JSON.stringify(data),
});

// testlerde sahte depo kullanabilmek için
let storeFactory = null;
function setStoreFactory(fn) { storeFactory = fn; }

function store(event, name) {
  if (storeFactory) return storeFactory(name);
  const { connectLambda, getStore } = require("@netlify/blobs");
  connectLambda(event);
  // Not: Lambda uyumlu fonksiyonlarda "strong" okuma desteklenmiyor (her istekte hata verir),
  // bu yüzden varsayılan okuma kullanılır.
  return getStore(name);
}

const hash = (...parts) =>
  crypto.createHash("sha256").update(parts.join("|")).digest("hex").slice(0, 32);

const validSlug = (s) => typeof s === "string" && /^[a-z0-9][a-z0-9-]{0,120}$/.test(s);

// Sitede gerçekten var olan yazıları /search.json'dan öğren (5 dk önbellek).
let known = { at: 0, slugs: null };
async function postExists(slug) {
  const base = (process.env.URL || "").replace(/\/$/, "");
  if (!base) return true;
  if (!known.slugs || Date.now() - known.at > 5 * 60 * 1000) {
    try {
      const r = await fetch(`${base}/search.json`);
      if (!r.ok) return true;
      const list = await r.json();
      known = { at: Date.now(), slugs: new Set(list.map((p) => String(p.u || "").replace(/^\/yazi\/|\/$/g, ""))) };
    } catch (e) {
      return true;
    }
  }
  return known.slugs.has(slug);
}

// Kullanıcının rolleri (Netlify Identity app_metadata.roles).
// Üyelik özelliğinden önce açılmış yönetici hesaplarında hiç rol yoktur; onlar yönetici sayılır.
// Bu özellikten sonra açılan her hesap identity-signup.js ile "admin" ya da "member" rolü alır.
function rolesOf(user) {
  return (user && user.app_metadata && user.app_metadata.roles) || [];
}
function isAdmin(user) {
  if (!user) return false;
  const roles = rolesOf(user);
  return roles.includes("admin") || roles.length === 0;
}
const currentUser = (context) => (context && context.clientContext && context.clientContext.user) || null;
const displayName = (user) =>
  String((user.user_metadata && user.user_metadata.full_name) || (user.email || "").split("@")[0] || "Üye").trim().slice(0, 60);

function parseBody(event) {
  try { return JSON.parse(event.body || "{}") || {}; } catch (e) { return null; }
}

module.exports = { isAdmin, currentUser, displayName, json, store, setStoreFactory, hash, validSlug, postExists, parseBody };
