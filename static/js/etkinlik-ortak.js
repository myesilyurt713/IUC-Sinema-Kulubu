/* Etkinlikler: yönetici paneli ve etkinlik sayfasının ortak yardımcıları (yalnızca yöneticiler kullanır) */
(function (w) {
  const API = "/.netlify/functions/events";

  async function api(method, query, body) {
    const t = await Auth.token();
    if (!t) throw Object.assign(new Error("Oturumun kapanmış. Yeniden giriş yap."), { status: 401 });
    const r = await fetch(API + (query || ""), {
      method,
      headers: { Authorization: "Bearer " + t, ...(body ? { "Content-Type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || `Sunucu hatası (${r.status})`), { status: r.status });
    return d;
  }

  // ---- front matter (panel.js ile aynı biçim)
  function scalar(v) {
    v = v.trim();
    if (v.startsWith("[") || v.startsWith('"')) { try { return JSON.parse(v); } catch (e) {} }
    if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
    if (v === "true") return true;
    if (v === "false") return false;
    if (v === "" || v === "null" || v === "~") return "";
    return v;
  }
  function parseFront(text) {
    const meta = {};
    let body = text;
    if (text.startsWith("---")) {
      const end = text.indexOf("\n---", 3);
      if (end !== -1) {
        body = text.slice(end + 4).replace(/^-*\r?\n/, "");
        let listKey = null;
        for (const raw of text.slice(3, end).split("\n")) {
          const line = raw.replace(/\r$/, "");
          const item = /^\s*-\s+(.*)$/.exec(line);
          if (item && listKey) { meta[listKey].push(scalar(item[1])); continue; }
          const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line);
          if (!kv) continue;
          if (kv[2] === "") { meta[kv[1]] = []; listKey = kv[1]; continue; }
          listKey = null;
          meta[kv[1]] = scalar(kv[2]);
        }
      }
    }
    return { meta, body };
  }
  function buildText(m, body) {
    const lines = ["---"];
    for (const [k, v] of Object.entries(m)) {
      if (Array.isArray(v)) {
        if (!v.length) { lines.push(`${k}: []`); continue; }
        lines.push(`${k}:`);
        v.forEach((x) => lines.push(`  - ${JSON.stringify(String(x))}`));
      } else if (typeof v === "number" || typeof v === "boolean") {
        lines.push(`${k}: ${v}`);
      } else {
        lines.push(`${k}: ${JSON.stringify(String(v == null ? "" : v))}`);
      }
    }
    lines.push("---", "");
    return lines.join("\n") + String(body || "").replace(/\r\n/g, "\n").trim() + "\n";
  }

  // ---- görseli tarayıcıda küçült ve JPEG'e çevir
  function shrink(file, max) {
    return new Promise((resolve, reject) => {
      if (!/^image\//.test(file.type)) return reject(new Error(`${file.name} bir görsel değil.`));
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve({ name: file.name.replace(/\.[^.]+$/, "") + ".jpg", dataUrl: c.toDataURL("image/jpeg", 0.84) });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(`${file.name} açılamadı.`)); };
      img.src = url;
    });
  }

  // küçültülmüş görselleri sırayla yükler, yeni yolları döndürür
  async function upload(items, onStep) {
    const paths = [];
    for (let i = 0; i < items.length; i++) {
      if (onStep) onStep(i + 1, items.length);
      const d = await api("POST", "", { action: "upload", name: items[i].name, data: items[i].dataUrl.split(",")[1] });
      paths.push(d.path);
    }
    return paths;
  }

  w.Etkinlik = { api, parseFront, buildText, shrink, upload, PHOTO_MAX: 1800, POSTER_MAX: 1200 };
})(window);
