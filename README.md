# Nerede Buluşalım?

Arkadaşlarının geldiği yerleri ekle, İstanbul'da **yolu en adil paylaştıran** üç semti gör. Haritadaki orta nokta
çoğu zaman yanlıştır, çünkü arada köprü, deniz ve otoyol var. Bu uygulama gerçek yol sürelerini karşılaştırır.

- **Tek başına:** herkesin yerini sen gir, sonucu hemen gör.
- **Grup linkiyle:** linki WhatsApp'tan gönder, herkes kendi yerini girsin, gün ve saat önersin,
  sonra zamanı ve semti birlikte seçin. Üyelik yok.
- **Mekan türü:** kafe ya da restoran seçince semtler o türün bolluğuna göre yeniden sıralanır.

> Sınırlar: 2-5 kişi, yalnızca İstanbul, araçla ve trafiksiz tahmini süreler.

## Çalıştır

```bash
npm install
npm run dev
```

Sonra <http://localhost:3000> adresini aç. API anahtarı ya da veritabanı kurulumu gerekmez: grup buluşmaları
bilgisayarında `.data` klasöründeki gömülü Postgres'te ([PGlite](https://pglite.dev)) tutulur.

| Komut | Ne yapar |
|---|---|
| `npm test` | Sıralama, arama, veri ve grup buluşması testleri |
| `npm run lint` | Kod denetimi |
| `npm run build` | Yayın derlemesi |
| `npm run data` | Semt ve mekân verisini OpenStreetMap'ten yeniden hazırlar (tazelemek için önce `.cache` klasörünü sil) |

## Nasıl karar veriyor?

1. OpenStreetMap'teki 9.258 kafe ve restorandan, çevresinde yeterince mekân olan 77 buluşma bölgesi çıkarılır.
2. OSRM, her kişiden her bölgeye yol süresini tek istekte hesaplar.
3. **En uzun yolu en kısa yapan** bölge öne geçer; yakın sonuçlarda ortalama süreye bakılır. Mekânı bol semtler en çok
   3 dakikalık bir avantaj alır. Tür seçildiyse o türden en az 5 mekânı olmayan semt önerilmez.
4. Birbirine en az 2,5 km uzak üç öneri gösterilir.

Kurallar [`src/lib/rank.ts`](src/lib/rank.ts) içinde.

## Gizlilik

- Konumlar yaklaşık 100 metreye yuvarlanıp, isimsiz olarak, yol sürelerini hesaplayan OSRM sunucusuna gönderilir.
- Tek başına kullanımda isimler tarayıcıdan çıkmaz ve hiçbir şey veritabanına yazılmaz.
- Grup buluşmasında ad, yuvarlanmış konum, oylar ve uygun zamanlar veritabanında tutulur. Linki açanlar adı ve semti görür, konumu
  yaklaşık 1 km hassasiyetle görür.
- Buluşma 7 gün sonra, daha ileri bir zaman seçildiyse o zamandan bir gün sonra kapanır. Kayıtları, bundan sonra kurulan ilk buluşmada silinir.
- Herkesin düzenleme anahtarı yalnızca kendi tarayıcısında durur; sunucu anahtarın özetini saklar.

## Vercel'e yükleme

1. Projeyi GitHub'a gönder, Vercel'de **Add New > Project** ile bu depoyu seç. Ayarları değiştirmen gerekmez.
2. Vercel projesinde **Storage** sekmesinden bir **Neon** Postgres ekle ve bölge olarak Frankfurt'u seç. `DATABASE_URL`
   değişkeni projeye kendiliğinden eklenir, tablolar ilk istekte kurulur.
3. Yeniden yayınla (**Redeploy**). `DATABASE_URL` yoksa ana sayfa çalışır, yalnızca grup linki kapalı kalır.

Varsayılan yol servisi (`router.project-osrm.org`) herkese açık bir **deneme** sunucusudur: saniyede en çok 1 istek
kabul eder ve süreklilik sözü vermez. Kendin ve arkadaşların için yeter. Herkese duyurmadan önce kendi OSRM sunucunu
kurup adresini `OSRM_URL` ortam değişkenine yaz (bkz. [`.env.example`](.env.example)).

## Kaynaklar

Harita verisi © [OpenStreetMap](https://www.openstreetmap.org/copyright) katkıcıları (ODbL). Harita görünümü
[OpenFreeMap](https://openfreemap.org), yol süreleri [OSRM](https://project-osrm.org).
