/* Üye ve yönetici girişi – Netlify Identity (GoTrue) istemcisi */
(function (w) {
  var API = "/.netlify/identity";
  var KEY = "iuc-admin-session";

  function save(s) {
    if (!s) { try { localStorage.removeItem(KEY); } catch (e) {} return; }
    s.expires_at = Date.now() + (s.expires_in || 3600) * 1000 - 60000;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
  }
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; }
  }

  var MESSAGES = [
    [/expired|invalid token|token.*(invalid|not found)/i, "Bağlantının süresi dolmuş ya da daha önce kullanılmış. Yeniden iste."],
    [/invalid|password invalid|no user found/i, "E-posta ya da şifre hatalı."],
    [/not confirmed/i, "Hesabın henüz onaylanmadı. E-postana gelen onay bağlantısına tıkla."],
    [/already (been )?registered|already exists/i, "Bu e-posta adresiyle zaten bir yönetici kaydı var."],
    [/webhook|validate|invite|kod/i, "Yönetici kodu hatalı. Kodu kulüp yönetiminden iste."],
    [/password.*(short|length|least)/i, "Şifre en az 8 karakter olmalı."],
    [/rate limit|too many/i, "Çok fazla deneme yapıldı. Biraz bekleyip tekrar dene."],
    [/identity.*(not enabled|disabled)|404/i, "Yönetici sistemi henüz açılmamış (Netlify Identity)."]
  ];
  function tr(msg) {
    for (var i = 0; i < MESSAGES.length; i++) if (MESSAGES[i][0].test(msg)) return MESSAGES[i][1];
    return "Bir sorun oluştu: " + msg;
  }

  function request(path, opts) {
    opts = opts || {};
    var headers = opts.headers || {};
    var body = opts.body;
    if (opts.json) { headers["Content-Type"] = "application/json"; body = JSON.stringify(opts.json); }
    if (opts.form) {
      headers["Content-Type"] = "application/x-www-form-urlencoded";
      body = Object.keys(opts.form).map(function (k) {
        return encodeURIComponent(k) + "=" + encodeURIComponent(opts.form[k]);
      }).join("&");
    }
    return fetch(API + path, { method: opts.method || "GET", headers: headers, body: body })
      .then(function (r) {
        return r.text().then(function (t) {
          var data = null;
          try { data = t ? JSON.parse(t) : null; } catch (e) { data = { msg: t }; }
          if (!r.ok) {
            var m = (data && (data.error_description || data.msg || data.message || data.error)) || ("" + r.status);
            var err = new Error(tr(m));
            err.status = r.status; err.raw = m;
            throw err;
          }
          return data;
        });
      }, function () { throw new Error("Sunucuya ulaşılamadı. İnternet bağlantını kontrol et."); });
  }

  var Auth = {
    signup: function (name, email, password, code) {
      return request("/signup", { method: "POST", json: {
        email: email, password: password, data: code ? { full_name: name, invite_code: code } : { full_name: name } } });
    },
    login: function (email, password) {
      return request("/token", { method: "POST", form: {
        grant_type: "password", username: email, password: password } })
        .then(function (s) { save(s); return s; });
    },
    recover: function (email) {
      return request("/recover", { method: "POST", json: { email: email } });
    },
    verify: function (token, type) {
      return request("/verify", { method: "POST", json: { token: token, type: type } })
        .then(function (s) { if (s && s.access_token) save(s); return s; });
    },
    token: function () {
      var s = load();
      if (!s) return Promise.resolve(null);
      if (Date.now() < s.expires_at) return Promise.resolve(s.access_token);
      return request("/token", { method: "POST", form: { grant_type: "refresh_token", refresh_token: s.refresh_token } })
        .then(function (n) { save(n); return n.access_token; }, function () { save(null); return null; });
    },
    user: function () {
      return Auth.token().then(function (t) {
        if (!t) return null;
        return request("/user", { headers: { Authorization: "Bearer " + t } })
          .catch(function () { return null; });
      });
    },
    setPassword: function (password) {
      return Auth.token().then(function (t) {
        if (!t) throw new Error("Oturumun kapanmış. Tekrar giriş yap.");
        return request("/user", { method: "PUT", headers: { Authorization: "Bearer " + t }, json: { password: password } });
      });
    },
    logout: function () {
      return Auth.token().then(function (t) {
        save(null);
        if (t) return request("/logout", { method: "POST", headers: { Authorization: "Bearer " + t } }).catch(function () {});
      });
    },
    /* Üyelik özelliğinden önce açılan yönetici hesaplarının rolü yoktur; onlar da yönetici sayılır. */
    isAdmin: function (u) {
      var roles = (u && u.app_metadata && u.app_metadata.roles) || [];
      return !!u && (roles.indexOf("admin") !== -1 || roles.length === 0);
    },
    displayName: function (u) {
      return (u && u.user_metadata && u.user_metadata.full_name) || (u && u.email) || "";
    }
  };

  /* küçük form yardımcıları */
  Auth.ui = {
    busy: function (form, on, label) {
      var b = form.querySelector("button[type=submit]");
      if (!b) return;
      if (on) { b.dataset.label = b.textContent; b.textContent = label || "Lütfen bekle…"; b.disabled = true; }
      else { b.textContent = b.dataset.label || b.textContent; b.disabled = false; }
    },
    note: function (el, text, kind) {
      el.textContent = text;
      el.className = "note" + (kind ? " note-" + kind : "");
      el.hidden = !text;
    }
  };

  w.Auth = Auth;
})(window);
