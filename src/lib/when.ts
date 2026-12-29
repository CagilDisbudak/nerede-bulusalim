// Buluşma İstanbul'da: saatler, kişi nerede olursa olsun İstanbul saatiyle gösterilir ve girilir.
const day = new Intl.DateTimeFormat("tr-TR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Istanbul" });
const hour = new Intl.DateTimeFormat("tr-TR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Istanbul" });

export const dayOf = (at: string) => day.format(new Date(at));
export const hourOf = (at: string) => hour.format(new Date(at));
export const istanbulNow = () => new Date(Date.now() + 3 * 3_600_000).toISOString().slice(0, 16);
