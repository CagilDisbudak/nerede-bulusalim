import { CITIES, type City } from "@/lib/cities";
import { LITRES, PRICED } from "@/lib/cost";
import type { Day, Kind, Mode } from "@/lib/types";

const out = { target: "_blank", rel: "noreferrer" };
const TRANSIT_SOURCE: Record<City, { name: string; href: string } | null> = {
  istanbul: { name: "İBB Açık Veri", href: "https://data.ibb.gov.tr/license" },
  izmir: { name: "İzmir Büyükşehir Belediyesi Açık Veri", href: "https://acikveri.bizizmir.com/tr/license" },
  ankara: null,
};

/** Sürelerin ne anlama geldiği ve verinin kaynağı. */
export function Sources({ city, modes, day }: { city: City; modes: Mode[]; day: Day }) {
  const car = modes.includes("car");
  const transit = modes.includes("transit") && TRANSIT_SOURCE[city];
  const { traffic } = CITIES[city];
  const when = day === "weekend" ? "cumartesi öğleden sonra" : "hafta içi akşam";
  return (
    <p className="fine">
      {car && (traffic ? `Araç süreleri ${when} trafiğinin 2024 sonundaki ortalamasına göre tahmindir, o anki trafiği göstermez. ` : "Araç süreleri trafiksiz tahmindir, yoğun saatte uzar. ")}
      {transit &&
        `Toplu taşıma süreleri ve hatları ${day === "weekend" ? "cumartesi öğleden sonraki seferlere göredir, pazar günü daha seyrek olabilir" : "hafta içi akşam seferlerine göredir"}; yürüme ve bekleme dahil, minibüs ve dolmuş hariçtir. Otobüsler trafikte gecikebilir. `}
      {car && transit && !traffic && "Trafik varsa arabayla gelenin yolu göründüğünden uzun sürer. "}
      {!TRANSIT_SOURCE[city] && "Ankara’da şimdilik yalnızca araç süreleri var; kullanıma açık sefer verisi bulunamadı. "}
      {`Ücretler tek yön ve yaklaşıktır (${PRICED}): ${[transit && "tam bilet", car && `100 km’de ${LITRES} litre benzin`].filter(Boolean).join(", ")}. `}
      {car && "Otopark, köprü ve tünel ücreti dahil değildir. "}
      {car && "Haritada dolu çizgi araç yolu, noktalı çizgi yalnızca yöndür. "}
      Mekân listesi eksik olabilir. Kaynaklar: {car && <><a href="https://project-osrm.org" {...out}>OSRM</a>, </>}
      {car && traffic && !transit && <><a href="https://data.ibb.gov.tr/license" {...out}>İBB Açık Veri</a>, </>}
      {transit && <><a href={transit.href} {...out}>{transit.name}</a>, </>}
      <a href="https://www.openstreetmap.org/copyright" {...out}>OpenStreetMap</a>.
    </p>
  );
}

export const NoArea = ({ city, kind }: { city: City; kind: Kind }) => (
  <p className="note">
    Herkesin ulaşabildiği uygun bir yer bulunamadı.{" "}
    {kind !== "all"
      ? "Başka bir mekân türü seçmeyi dene."
      : city === "istanbul"
        ? "Adalar’a araçla, şehir dışındaki bazı köylere toplu taşımayla yol yok; o kişinin ulaşımını değiştirmeyi dene."
        : "Merkeze uzak bazı yerlere toplu taşımayla yol yok; o kişinin ulaşımını değiştirmeyi dene."}
  </p>
);
