import type { Decision } from "@/lib/decision";
import { dayOf, hourOf } from "@/lib/when";

/** Çoğunluk anlaştığında çıkan özet: hazır mesaj ve takvim. */
export function Decided({ id, decision: { area, title, at } }: { id: string; decision: Decision }) {
  const where = area.name === area.district ? area.name : `${area.name}, ${area.district}`;
  const message = [
    `Buluşma: ${where}`,
    at && `${dayOf(at)}, ${hourOf(at)}`,
    `Yol tarifi: https://www.google.com/maps/dir/?api=1&destination=${area.lat},${area.lon}`,
    typeof window !== "undefined" && `Ayrıntılar: ${window.location.href}`,
  ].filter(Boolean).join("\n");
  return (
    <section className="decided" aria-live="polite">
      <h2>{title}</h2>
      <p>
        {at ? (
          <>
            {dayOf(at)} <b>{hourOf(at)}</b>. Çoğunluk burada anlaştı.
          </>
        ) : (
          "Çoğunluk bu semtte anlaştı. Çoğunluğun uyduğu tek bir zaman çıkınca o da burada görünecek."
        )}
      </p>
      <div className="share">
        <a className="go" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
          Kararı paylaş
        </a>
        {at && (
          <a className="soft" href={`/api/meetings/${id}/takvim`}>
            Takvime ekle
          </a>
        )}
      </div>
    </section>
  );
}
