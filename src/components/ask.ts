import type { Day, Kind, RankedArea, Traveller } from "@/lib/types";

export type Found = { areas: RankedArea[]; error?: string };

/** Önerileri sunucudan ister. İsimler gönderilmez. only: yalnızca bu semt (areaKey). */
export async function askAreas(people: Traveller[], kind: Kind, day: Day, signal: AbortSignal, only?: string): Promise<Found> {
  try {
    const res = await fetch("/api/areas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, day, only, people: people.map(({ lat, lon, mode }) => ({ lat, lon, mode })) }),
      signal,
    });
    const body = await res.json();
    return res.ok ? { areas: body.areas } : { areas: [], error: body.error };
  } catch {
    return { areas: [], error: "Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene." };
  }
}
