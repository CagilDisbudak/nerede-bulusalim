# Nerede Buluşalım?

[![Test](https://github.com/CagilDisbudak/nerede-bulusalim/actions/workflows/test.yml/badge.svg)](https://github.com/CagilDisbudak/nerede-bulusalim/actions/workflows/test.yml)

**Hemen dene / Live:** [nerede-bulusalim.vercel.app](https://nerede-bulusalim.vercel.app)

![İstanbul'da üç kişi için öneriler: Karaköy, Haseki Sultan ve Zincirlikuyu](docs/masaustu.png)

> **In English:** Finds the fairest place to meet in İstanbul, Ankara or İzmir. It compares real travel times by car or
> public transport for 2-8 people, instead of picking the midpoint on the map. Works alone or with a group link, no
> sign-up. Built with Next.js, React, TypeScript, MapLibre and Postgres. Public transport times are precomputed from
> open timetable data with a small routing script in this repo.

Arkadaşlarının geldiği yerleri ekle, İstanbul, Ankara ya da İzmir'de **yolu en adil paylaştıran** semtleri gör. Haritadaki orta nokta
çoğu zaman yanlıştır, çünkü arada köprü, deniz ve otoyol var. Bu uygulama gerçek yol sürelerini karşılaştırır.

- **Tek başına:** herkesin yerini sen gir, sonucu hemen gör. Beğendiğin öneriyi tek linkle gönder. Girdiğin yerler
  tarayıcında hatırlanır.
- **Grup linkiyle:** linki WhatsApp'tan gönder, herkes kendi yerini girsin, gün ve saat önersin,
  sonra zamanı ve semti birlikte seçin. Üyelik yok.
- **Araçla ya da toplu taşımayla:** herkes kendi ulaşımını seçer, karışık olabilir. Toplu taşımada
  süreyle birlikte binilecek hatlar da görünür ("**Marmaray** ile Yenikapı, **M2** ile Taksim"). Ankara'da yalnızca araç var.
- **Hafta içi ya da hafta sonu:** toplu taşıma süreleri hafta içi akşamına ya da hafta sonuna göre gösterilir. Grupta
  önerilen zaman hafta sonuna denk geliyorsa sayfa geçişi kendisi önerir.
- **Durak arama:** semt ve mahallelerin yanında metro istasyonu, iskele ve otobüs durağı da aranır (Ankara'da yalnızca semtler).
- **Haritada yol:** araçla gelenin geçeceği yol çizilir. Toplu taşımayla gelen noktalı düz çizgiyle bağlanır.
- **Karar:** çoğunluk aynı semtte anlaşınca yer ve saat hazır mesaj olarak paylaşılır, takvime eklenir.
- **Mekan türü:** kafe, restoran, bar, park ya da sinema seçince semtler o türün bolluğuna göre yeniden sıralanır.
- **Koyu tema:** telefon ya da bilgisayar koyu moddaysa sayfa ve harita da koyu açılır.

<p align="center">
  <img src="docs/telefon.png" width="260" alt="Telefonda İstanbul önerileri">
  <img src="docs/telefon-koyu.png" width="260" alt="Telefonda koyu temayla İzmir önerileri">
  <img src="docs/telefon-oneri.png" width="260" alt="Linkle gönderilen öneriyi açan kişinin gördüğü sayfa">
</p>

> Sınırlar: 2-8 kişi, herkes aynı şehirde, tahmini süreler. Araç süreleri trafiksizdir; toplu taşıma hafta içi akşam ya da
> cumartesi öğleden sonra seferlerine göredir (pazar daha seyrek olabilir), minibüs ve dolmuşu içermez.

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
| `npm run example` | İlk ekrandaki örneği açık olan uygulamadan yeniden hesaplar; `transit` sonrasında çalıştır |

## Nasıl karar veriyor?

1. OpenStreetMap'teki kafe ve restoranlardan, çevresinde yeterince mekân olan buluşma bölgeleri çıkarılır: İstanbul'da
   77, Ankara ve İzmir'de 41'er. Bu iki şehir haritada daha seyrek işlendiği için eşik düşüktür (14 yerine 6 mekân).
2. Her kişiden her bölgeye yol süresi bulunur: araç için OSRM'den, toplu taşıma için hazır tablodan.
3. **En uzun yolu en kısa yapan** bölge öne geçer; yakın sonuçlarda ortalama süreye bakılır. Mekânı bol semtler en çok
   3 dakikalık bir avantaj alır. Tür seçildiyse o türden yeterince mekânı olmayan semt önerilmez: en az
   5 kafe ya da restoran, 2 bar, 1 park ya da sinema.
4. Birbirine en az 2,5 km uzak, en çok üç öneri gösterilir. İlkinden 45 dakikadan fazla kötü olan yer eklenmez.

Kurallar [`src/lib/rank.ts`](src/lib/rank.ts) içinde.

## Toplu taşıma süreleri

Ücretsiz bir servis bu şehirleri yeterince kapsamadığı için süreler ve yollar önceden hesaplanır, uygulamayla birlikte
gelir: hafta içi için İstanbul'da 8.763, İzmir'de 12.027 kareden (yaklaşık 550 metre) her buluşma bölgesine. Hafta sonu
tablosu İstanbul'da 8.741, İzmir'de 9.171 karedir; İzmir'in kırsalında hafta sonu sefer belirgin biçimde azalır. Çalışırken dış servise istek gitmez, sonuç anında çıkar.

- [`scripts/fetch-transit.mjs`](scripts/fetch-transit.mjs) tarifeleri indirir. İETT'nin CSV dosyası Excel'in satır
  sınırında kesilmiş ve seferlerin yalnızca %14'ünü içeriyor; tam veri ZIP dosyasından alınır.
- [`scripts/build-transit.mjs`](scripts/build-transit.mjs) hafta içi akşam seferlerini (İstanbul 22.103, İzmir 10.247) tersten tarayarak "19:00-20:00
  arasında orada olmak için en geç ne zaman çıkmalıyım?" sorusunu yanıtlar ve ortancayı yazar. `--hafta-sonu`
  ile aynı hesabı cumartesi 13:00-18:00 için yapar (İstanbul 30.934, İzmir 13.674 sefer). Yol
  seçerken az aktarma tercih edilir: bir araca daha binmek ancak 4 dakikadan çok kazandırıyorsa seçilir.
- Bir yolu adım adım görmek için: `node scripts/build-transit.mjs istanbul --yol 40.9905,29.029 "Taksim|Beyoğlu"`

İETT ve ESHOT tarifelerinde bir hattın yolculuk süresi günün her saatinde aynıdır. Bu yüzden otobüs süreleri akşam trafiğini
yansıtmaz; yoğun saatte daha uzun sürebilir.

| Kaynak | Güncellik |
|---|---|
| İETT otobüs ve metrobüs | Mart 2026 tarifesi |
| Metro ve tramvay | Metro İstanbul servisi, 30 Aralık 2026 akşamı ve 2 Ocak 2027 cumartesi |
| Marmaray ve vapur | 2024'te biten eski dosya; saatler değişmiş olabilir |
| İzmir otobüs (ESHOT) | Aralık 2026 tarifesi |
| İzmir metro, tramvay | Temmuz 2026 tarifesi |
| İzmir vapur (İZDENİZ) | Belediyenin sefer servisi, 29 Aralık 2026 |
| İZBAN | Ocak 2025'te süresi biten dosya; saatler değişmiş olabilir |
| M11, T6, Tünel | İstasyonlar İBB'den, hız ve aralık yaklaşık değer |

**Ankara:** EGO'nun açık lisanslı sefer verisi bulunamadı. İnternette dolaşan bir dosya var, ama kullanım izni belirsiz
olduğu için kullanılmadı. İzinli veri bulunursa `scripts/build-transit.mjs` içindeki `loadGtfs` onu okuyabilir.

M7'nin Mecidiyeköy-Çağlayan arası onarım nedeniyle kapalı; yerine ring otobüsü hesaba katıldı. Hat açılınca tabloyu
yeniden hesapla.

## Gizlilik

- Konumlar yaklaşık 100 metreye yuvarlanıp, isimsiz olarak, yol sürelerini hesaplayan OSRM sunucusuna gönderilir. Toplu taşımayla
  gelenlerin konumu bu sunucuya hiç gitmez.
- Grupta başkasının yol çizgisi tam yerinden değil, ekranda görünen yaklaşık (1 km) konumundan başlar.
- Tek başına kullanımda isimler sunucuya gitmez ve hiçbir şey veritabanına yazılmaz. Girilen kişiler, konumu yaklaşık
  100 metreye yuvarlanarak yalnızca o tarayıcıda saklanır; **Temizle** hepsini siler.
- Öneri linkinde adlar, ulaşım ve tam konum yerine semt merkezleri vardır. Bunlar linkin `#` sonrasındadır, tarayıcı
  o bölümü sunucuya göndermez. Linki alan herkes görebilir.
- Grup buluşmasında ad, yuvarlanmış konum, ulaşım, oylar ve uygun zamanlar veritabanında tutulur. Linki açanlar adı ve semti görür, konumu
  yaklaşık 1 km hassasiyetle, toplu taşımayla gelenin bineceği hatları da birlikte görür.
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

İzmir tarifeleri [İzmir Büyükşehir Belediyesi Açık Veri Portalı](https://acikveri.bizizmir.com/dataset/toplu-ulasim-gtfs-verileri),
[CC BY 4.0](https://acikveri.bizizmir.com/tr/license) ile.
