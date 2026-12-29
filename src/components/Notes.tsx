import type { Mode } from "@/lib/types";

const out = { target: "_blank", rel: "noreferrer" };

/** Sürelerin ne anlama geldiği ve verinin kaynağı. */
export function Sources({ mode }: { mode: Mode }) {
  return (
    <p className="fine">
      {mode === "car" ? (
        <>
          Süreler araçla ve trafiksiz tahmindir. Yoğun saatte daha uzun sürer. Yol hesabı{" "}
          <a href="https://project-osrm.org" {...out}>OSRM</a>
        </>
      ) : (
        <>
          Süreler hafta içi akşamı için tahmindir. Yürüme ve bekleme dahil, minibüs ve dolmuş hariçtir. Yola çıkmadan
          tarifeye bak. Sefer verisi <a href="https://data.ibb.gov.tr/license" {...out}>İBB Açık Veri</a>
        </>
      )}
      , mekânlar <a href="https://www.openstreetmap.org/copyright" {...out}>OpenStreetMap</a>.
    </p>
  );
}

export function NoArea({ mode }: { mode: Mode }) {
  return (
    <p className="note">
      {mode === "car"
        ? "Herkesin araçla ulaşabildiği bir yer bulunamadı. Adalar gibi araç girmeyen bir konum varsa toplu taşımayı seç."
        : "Herkesin akşam toplu taşımayla ulaşabildiği bir yer bulunamadı. Şehir dışına yakın bir konum varsa araçla dene."}
    </p>
  );
}
