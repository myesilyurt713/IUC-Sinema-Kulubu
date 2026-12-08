# İÜC-Sinema Kulübü – Film yazıları sitesi

Kulübün film yazılarının yayınlandığı sade ve hızlı bir site. Yazılar `content/posts/` klasöründe Markdown dosyaları olarak durur. Netlify her değişiklikte siteyi otomatik olarak yeniden oluşturur.

## Klasörler

| Klasör / dosya | Ne işe yarar |
|---|---|
| `content/posts/` | Film yazıları (her yazı bir `.md` dosyası) |
| `content/pages/` | Hakkımızda gibi sabit sayfalar |
| `content/events/` | Etkinlik albümündeki etkinlikler (panelden eklenir) |
| `data/site.yml` | Site adı, açıklama, Instagram adresi |
| `static/uploads/` | Panelden yüklenen afiş ve görseller |
| `templates/`, `static/css/` | Sitenin tasarımı |
| `build.py` | Siteyi oluşturan program |
| `.pages.yml` | Yazar paneli (Pages CMS) ayarları |
| `netlify.toml` | Netlify yayın ayarları |

## Sayfalar

- `/` – karşılama sayfası: **Okur olarak gir** ve **Yönetici girişi**
- `/yazilar/` – yazıların listelendiği ana sayfa
- `/uye/`, `/uye/kayit/` – üye girişi ve e-postayla üye olma
- `/yonetici/` – yönetici girişi, şifre yenileme ve kayıt
- `/etkinlikler/` – etkinlik albümü: etkinlik fotoğrafları rastgele sırayla kayarak değişir, altında etkinlik afişleri
- `/etkinlik/<ad>/` – etkinlik sayfası: kapak fotoğrafı, tarih, başlık, tür, ortak kulüpler, metin, fotoğraflar ve üyelerin düşünceleri
- `/yonetici/panel/` – yazı ve etkinlik ekleme, düzenleme ve silme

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

### Üyelik, yorumlar ve üye puanları

- **Üyelik:** Okurlar `/uye/kayit/` sayfasından e-posta ve şifreyle üye olur, e-postadaki bağlantıyla
  hesabını onaylar ve `/uye/` sayfasından giriş yapar. Üyelik de Netlify Identity'yi kullanır;
  yönetici kodu girmeden açılan hesaplar **üye** (member), doğru kodla açılanlar **yönetici** (admin)
  rolü alır (`netlify/functions/identity-signup.js`). Üyeler yönetici paneline giremez.
  Bu özellikten önce açılmış, rolü olmayan hesaplar yönetici sayılır. Bir hesabın rolünü
  Netlify'da Identity > kullanıcı > Roles bölümünden de değiştirebilirsiniz.
- **Yorumlar (yalnızca üyeler):** Her yazının altında yorum formu var; yorum üyenin adıyla gönderilir
  ama hemen yayınlanmaz. Yönetici panelinin en üstündeki **Onay bekleyen yorumlar** bölümünden
  **Onayla ve yayınla** ya da **Reddet** denir. Yayındaki bir yorum **Yayındaki yorumlar**dan kaldırılabilir.
- **Üye puanları (yalnızca üyeler):** Üyeler her filme 1–5 yıldız verir. Yazı sayfasında "Puanımız"ın
  yanında **Üyelerin puanı** yıldızlarla görünür: verilen oyların ortalaması kadar yıldızın içi sarıyla dolar
  (ör. 5 kişi 5, 5 kişi 1 yıldız verirse ortalama 3, yani 3 yıldız dolu), yanında parantez içinde oy sayısı.
  Üyeler yazı ekleyemez; yalnızca mevcut yazılara yorum yazıp puan verebilir.
  Her üyenin bir oyu vardır; tekrar tıklarsa oyu güncellenir.
- Yorumlar ve puanlar Netlify Blobs'ta saklanır (`netlify/functions/comments.js`, `ratings.js`).
  Ek bir ortam değişkeni gerekmez; Netlify `package.json`'daki paketi kendisi kurar.
- Onay e-postası şablonu (`/eposta/onay.html`) artık hem üyeler hem yöneticiler için genel bir metin içerir.

### Etkinlik albümü

- Yöneticiler panelin **Etkinlikler** bölümünden etkinlik ekler: ad, tarih, tür, ortak kulüpler (boş bırakılırsa
  sayfada görünmez), metin, afiş (yüklenmezse otomatik afiş oluşur) ve fotoğraflar. **Kapak** seçilen fotoğraf etkinlik
  sayfasının en üstünde geniş görünür; tüm fotoğraflar albüm sayfasında döner.
- Etkinlik sayfasının en altında, yalnızca yöneticilerin gördüğü **Fotoğraf yükle** bölümü vardır.
- Fotoğraflar tarayıcıda küçültülür ve `static/uploads/etkinlik/` klasörüne yüklenir. Her fotoğraf yüklemesi
  `[skip netlify]` ile kaydedilir; site, etkinlik kaydedilince bir kez yeniden yayınlanır.
- **Üyelerin düşünceleri** yorum sisteminin aynısıdır (yalnızca üyeler yazar, yönetici onayından sonra yayınlanır)
  ve panelin **Onay bekleyen yorumlar** bölümünde "Etkinlik: …" başlığıyla görünür.
- "Örnek:" ile başlayan iki etkinlik yalnızca örnektir; panelden silebilirsiniz.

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
