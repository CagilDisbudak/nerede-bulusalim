import type { Day } from "./types";

// Buluşma Türkiye'de: saatler, kişi nerede olursa olsun Türkiye saatiyle gösterilir ve girilir.
const day = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Istanbul" });
const hour = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

export const dayOf = (at: string) => day.format(new Date(at));
export const hourOf = (at: string) => hour.format(new Date(at));
/** Buluşma zamanı hangi günün seferlerine denk geliyor. */
export const dayKind = (at: string): Day => ([0, 6].includes(new Date(Date.parse(at) + 3 * 3_600_000).getUTCDay()) ? "weekend" : "weekday");
export const turkeyNow = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 16);
