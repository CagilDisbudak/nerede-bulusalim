import { cityOf, fail, parsePoint } from "@/lib/api";
import { AREAS } from "@/lib/data";
import { travelRoads } from "@/lib/osrm";
import { areaKey } from "@/lib/rank";
import { MAX_PEOPLE, type Point } from "@/lib/types";

/** Araçla gelenlerin bir buluşma bölgesine yolu. Hedef yalnızca bilinen bir bölge olabilir. */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { people?: unknown; area?: unknown } | null;
  const list = Array.isArray(body?.people) && body.people.length <= MAX_PEOPLE ? body.people.map(parsePoint) : [];
  const people = list.filter((p): p is Point => p !== null);
  const city = people.length && people.length === list.length ? cityOf(people[0]) : null;
  const area = city && AREAS[city].find((a) => areaKey(a) === body?.area);
  if (!area || people.some((p) => cityOf(p) !== city)) return fail(400, "Geçersiz istek.");
  try {
    return Response.json({ roads: await travelRoads(people, area) });
  } catch (error) {
    console.error("roads:", error);
    return fail(503, "Yol çizgisi şu an alınamıyor.");
  }
}
