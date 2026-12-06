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

## Yazı ekleme

En kolay yol yazar panelidir:

1. https://app.pagescms.org adresine gidip GitHub hesabıyla giriş yapın.
2. Bu depoyu seçin.
3. **Film yazıları → Yeni** ile yazıyı yazın, **Kaydet**'e basın.
4. Netlify siteyi 1–2 dakika içinde günceller.

Bir yazıyı yayınlamadan saklamak için **Taslak** kutusunu işaretleyin.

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
