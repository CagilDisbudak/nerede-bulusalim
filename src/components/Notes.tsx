import type { Mode } from "@/lib/types";

const out = { target: "_blank", rel: "noreferrer" };

/** Sürelerin ne anlama geldiği ve verinin kaynağı. */
export function Sources({ modes }: { modes: Mode[] }) {
  const car = modes.includes("car");
  const transit = modes.includes("transit");
  return (
    <p className="fine">
      {car && "Araç süreleri trafiksiz tahmindir, yoğun saatte uzar. "}
      {transit &&
        "Toplu taşıma süreleri hafta içi akşam seferlerine göredir; yürüme ve bekleme dahil, minibüs ve dolmuş hariçtir. Otobüsler trafikte gecikebilir. "}
      {car && transit && "Trafik varsa arabayla gelenin yolu göründüğünden uzun sürer. "}
      Kaynaklar: {car && <><a href="https://project-osrm.org" {...out}>OSRM</a>, </>}
      {transit && <><a href="https://data.ibb.gov.tr/license" {...out}>İBB Açık Veri</a>, </>}
      <a href="https://www.openstreetmap.org/copyright" {...out}>OpenStreetMap</a>.
    </p>
  );
}

export const NoArea = () => (
  <p className="note">
    Herkesin ulaşabildiği bir yer bulunamadı. Adalar’a araçla, şehir dışındaki bazı köylere akşam toplu taşımayla yol
    yok; o kişinin ulaşımını değiştirmeyi dene.
  </p>
);
