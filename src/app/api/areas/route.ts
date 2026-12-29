import { cityOf, fail, parseDay, parseKind, parseTraveller, rankFor } from "@/lib/api";
import { CITY_NAMES } from "@/lib/cities";
import { MAX_PEOPLE, MIN_PEOPLE, type Traveller } from "@/lib/types";

function parsePeople(body: unknown): Traveller[] | null {
  const list = (body as { people?: unknown } | null)?.people;
  if (!Array.isArray(list) || list.length < MIN_PEOPLE || list.length > MAX_PEOPLE) return null;
  const points: Traveller[] = [];
  for (const item of list) {
    const p = parseTraveller(item);
    if (!p) return null;
    points.push(p);
  }
  return points;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const people = parsePeople(body);
  const kind = parseKind(body?.kind ?? "all");
  const day = parseDay(body?.day ?? "weekday");
  if (!people) return fail(400, `${CITY_NAMES} içinde ${MIN_PEOPLE}-${MAX_PEOPLE} konum gerekli.`);
  const city = cityOf(people[0])!;
  if (people.some((p) => cityOf(p) !== city)) return fail(400, "Herkes aynı şehirde olmalı.");
  if (!kind) return fail(400, "Geçersiz mekan türü.");
  if (!day) return fail(400, "Geçersiz gün.");
  const only = body.only;
  if (only !== undefined && typeof only !== "string") return fail(400, "Geçersiz semt.");
  try {
    return Response.json({ areas: await rankFor(city, people, kind, day, only) });
  } catch (error) {
    console.error("areas:", error);
    return fail(503, "Yol süreleri şu an alınamıyor. Birkaç saniye sonra tekrar dene.");
  }
}
