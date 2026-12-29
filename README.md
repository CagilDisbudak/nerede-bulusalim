# Nerede Buluşalım?

Arkadaşlarının geldiği yerleri ekle, İstanbul'da **yolu en adil paylaştıran** üç semti gör. Haritadaki orta nokta
çoğu zaman yanlıştır, çünkü arada köprü, deniz ve otoyol var. Bu uygulama gerçek yol sürelerini karşılaştırır.

- **Tek başına:** herkesin yerini sen gir, sonucu hemen gör.
- **Grup linkiyle:** linki WhatsApp'tan gönder, herkes kendi yerini girsin, gün ve saat önersin,
  sonra zamanı ve semti birlikte seçin. Üyelik yok.
- **Araçla ya da toplu taşımayla:** herkes kendi ulaşımını seçer, karışık olabilir. Toplu taşıma süreleri otobüs, metrobüs, metro, tramvay, Marmaray ve vapur tarifelerinden
  hesaplanır; yürüme, bekleme ve aktarma dahildir.
- **Karar:** çoğunluk aynı semtte anlaşınca yer ve saat hazır mesaj olarak paylaşılır, takvime eklenir.
- **Mekan türü:** kafe ya da restoran seçince semtler o türün bolluğuna göre yeniden sıralanır.

> Sınırlar: 2-5 kişi, yalnızca İstanbul, tahmini süreler. Araç süreleri trafiksizdir; toplu taşıma hafta içi akşam
> seferlerine göredir, minibüs ve dolmuşu içermez.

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
| `npm run transit` | Toplu taşıma süre tablosunu yeniden hesaplar (tazelemek için önce `.cache/transit` klasörünü sil). `npm run data` sonrasında da çalıştır |

## Nasıl karar veriyor?

1. OpenStreetMap'teki 9.258 kafe ve restorandan, çevresinde yeterince mekân olan 77 buluşma bölgesi çıkarılır.
2. Her kişiden her bölgeye yol süresi bulunur: araç için OSRM'den, toplu taşıma için hazır tablodan.
3. **En uzun yolu en kısa yapan** bölge öne geçer; yakın sonuçlarda ortalama süreye bakılır. Mekânı bol semtler en çok
   3 dakikalık bir avantaj alır. Tür seçildiyse o türden en az 5 mekânı olmayan semt önerilmez.
4. Birbirine en az 2,5 km uzak üç öneri gösterilir.

Kurallar [`src/lib/rank.ts`](src/lib/rank.ts) içinde.

## Toplu taşıma süreleri

Ücretsiz bir servis İstanbul'u yeterince kapsamadığı için süreler önceden hesaplanır ve uygulamayla birlikte gelir:
yaklaşık 550 metrelik 10.449 kareden 77 bölgeye. Çalışırken dış servise istek gitmez, sonuç anında çıkar.

- [`scripts/fetch-transit.mjs`](scripts/fetch-transit.mjs) tarifeleri indirir. İETT'nin CSV dosyası Excel'in satır
  sınırında kesilmiş ve seferlerin yalnızca %14'ünü içeriyor; tam veri ZIP dosyasından alınır.
- [`scripts/build-transit.mjs`](scripts/build-transit.mjs) hafta içi 22.103 akşam seferini tersten tarayarak "19:00-20:00
  arasında orada olmak için en geç ne zaman çıkmalıyım?" sorusunu yanıtlar ve ortancayı yazar.
- Bir yolu adım adım görmek için: `node scripts/build-transit.mjs --yol 40.9905,29.029 "Taksim|Beyoğlu"`

İETT tarifesinde bir hattın yolculuk süresi günün her saatinde aynıdır. Bu yüzden otobüs süreleri akşam trafiğini
yansıtmaz; yoğun saatte daha uzun sürebilir.

| Kaynak | Güncellik |
|---|---|
| İETT otobüs ve metrobüs | Mart 2026 tarifesi |
| Metro ve tramvay | Metro İstanbul servisi, 30 Aralık 2026 akşamı |
| Marmaray ve vapur | 2024'te biten eski dosya; saatler değişmiş olabilir |
| M11, T6, Tünel | İstasyonlar İBB'den, hız ve aralık yaklaşık değer |

M7'nin Mecidiyeköy-Çağlayan arası onarım nedeniyle kapalı; yerine ring otobüsü hesaba katıldı. Hat açılınca tabloyu
yeniden hesapla.

## Gizlilik

- Konumlar yaklaşık 100 metreye yuvarlanıp, isimsiz olarak, yol sürelerini hesaplayan OSRM sunucusuna gönderilir. Toplu taşımayla
  gelenlerin konumu bu sunucuya hiç gitmez.
- Tek başına kullanımda isimler tarayıcıdan çıkmaz ve hiçbir şey veritabanına yazılmaz.
- Grup buluşmasında ad, yuvarlanmış konum, ulaşım, oylar ve uygun zamanlar veritabanında tutulur. Linki açanlar adı ve semti görür, konumu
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
[OpenFreeMap](https://openfreemap.org), araç süreleri [OSRM](https://project-osrm.org).

Toplu taşıma tarifeleri [İBB Açık Veri Portalı](https://data.ibb.gov.tr/dataset/iett-gtfs-verisi) ve Metro İstanbul,
[İBB Açık Veri Lisansı](https://data.ibb.gov.tr/license) ile. Atıf 4.0 Uluslararası (CC BY 4.0) kapsamında lisanslanan
kamu sektörü bilgilerini içerir.
