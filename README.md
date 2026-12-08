# İÜC-Sinema Kulübü – Film yazıları sitesi

Kulübün film yazılarının yayınlandığı sade ve hızlı bir site. Yazılar `content/posts/` klasöründe Markdown dosyaları olarak durur. Netlify her değişiklikte siteyi otomatik olarak yeniden oluşturur.

## Klasörler

| Klasör / dosya | Ne işe yarar |
|---|---|
| `content/posts/` | Film yazıları (her yazı bir `.md` dosyası) |
| `content/pages/` | Hakkımızda gibi sabit sayfalar |
| `data/site.yml` | Site adı, açıklama, Instagram adresi |
| `static/uploads/` | Panelden yüklenen afiş ve görseller |
| `templates/`, `static/css/` | Sitenin tasarımı |
| `build.py` | Siteyi oluşturan program |
| `.pages.yml` | Yazar paneli (Pages CMS) ayarları |
| `netlify.toml` | Netlify yayın ayarları |

## Sayfalar

- `/` – karşılama sayfası: **Okur olarak gir** ve **Yönetici girişi**
- `/yazilar/` – yazıların listelendiği ana sayfa
- `/yonetici/` – yönetici girişi, şifre yenileme ve kayıt
- `/yonetici/panel/` – yazı ekleme, düzenleme ve silme

## Yönetici sistemi

Yöneticiler e-posta ve şifreyle giriş yapar (Netlify Identity). Kayıt yalnızca **özel kodla** yapılabilir:
kod, Netlify'da `ADMIN_INVITE_CODE` ortam değişkeninde saklanır ve `netlify/functions/identity-validate.js`
her kayıtta bunu kontrol eder. Panelden kaydedilen yazılar `netlify/functions/posts.js` ile GitHub
deposuna yazılır; Netlify siteyi 1–2 dakika içinde yeniden yayınlar.

### Netlify'da gerekli ayarlar

| Ayar | Değer |
|---|---|
| Identity | Açık, kayıt (Registration) **Open** |
| `ADMIN_INVITE_CODE` | Yönetici kodu (yalnızca yöneticilerle paylaşın) |
| `GITHUB_TOKEN` | Bu depoya "Contents: Read and write" izni olan GitHub erişim anahtarı |
| `GITHUB_REPO` | `myesilyurt713/IUC-Sinema-Kulubu` |
| E-posta şablonları (isteğe bağlı) | Onay: `/eposta/onay.html`, Şifre yenileme: `/eposta/sifre.html` |

Yönetici kodunu değiştirmek için Netlify'da `ADMIN_INVITE_CODE` değerini güncelleyip siteyi yeniden yayınlamak yeterli.
Eski kodla artık kayıt yapılamaz; mevcut yöneticiler etkilenmez.

### Okur yorumları ve üye puanları

- **Yorumlar:** Her yazının altında bir yorum formu var. Gönderilen yorumlar hemen yayınlanmaz;
  yönetici panelinin en üstündeki **Onay bekleyen yorumlar** bölümüne düşer. **Onayla ve yayınla**
  denilen yorum yazının altında görünür, **Reddet** denilen silinir. Yayındaki bir yorum da
  **Yayındaki yorumlar** düğmesinden kaldırılabilir.
- **Üye puanları:** Okurlar her filme 1–5 yıldız verebilir. Yazı sayfasında "Puanımız"ın yanında
  **Üyelerin puanı** 10 üzerinden ortalama ve kaç kişinin oy verdiğiyle görünür. Aynı tarayıcıdan
  verilen oy tekrar tıklanınca güncellenir, ikinci oy sayılmaz.
- Yorumlar ve puanlar Netlify Blobs'ta saklanır (`netlify/functions/comments.js`, `ratings.js`).
  Ek bir ayar ya da ortam değişkeni gerekmez; Netlify `package.json`'daki paketi kendisi kurar.

### Alternatif: Pages CMS

GitHub hesabı olanlar https://app.pagescms.org üzerinden de yazı ekleyebilir (`.pages.yml`).

### Yazı alanları

- **Puan:** 10 üzerinden verilir, boş bırakılabilir.
- **Afiş:** Boş bırakılırsa film adıyla otomatik bir kapak oluşur.
- **Etiketler:** "Yeşilçam", "Kulüp gösterimi" gibi serbest etiketler.
- **YouTube:** Yazının içine bir YouTube bağlantısını tek başına bir satıra yapıştırırsanız video olarak görünür.

## Bilgisayarda deneme (isteğe bağlı)

```
pip install -r requirements.txt
python build.py
python -m http.server --directory dist
```

Ardından tarayıcıda http://localhost:8000 adresini açın.

## Örnek yazılar

`content/posts/` içindeki üç yazı ve "Örnek Yazar" adı yalnızca örnektir; kendi yazılarınızı ekledikten sonra silin.
