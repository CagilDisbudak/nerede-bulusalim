import { fail, parseKind, parseMode, parsePoint, rankFor } from "@/lib/api";
import { MAX_PEOPLE, MIN_PEOPLE, type Point } from "@/lib/types";

function parsePeople(body: unknown): Point[] | null {
  const list = (body as { people?: unknown } | null)?.people;
  if (!Array.isArray(list) || list.length < MIN_PEOPLE || list.length > MAX_PEOPLE) return null;
  const points: Point[] = [];
  for (const item of list) {
    const p = parsePoint(item);
    if (!p) return null;
    points.push(p);
  }
  return points;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const people = parsePeople(body);
  const kind = parseKind(body?.kind ?? "all");
  const mode = parseMode(body?.mode ?? "car");
  if (!people) return fail(400, `İstanbul içinde ${MIN_PEOPLE}-${MAX_PEOPLE} konum gerekli.`);
  if (!kind) return fail(400, "Geçersiz mekan türü.");
  if (!mode) return fail(400, "Geçersiz ulaşım türü.");
  try {
    return Response.json({ areas: await rankFor(people, kind, mode) });
  } catch (error) {
    console.error("areas:", error);
    return fail(503, "Yol süreleri şu an alınamıyor. Birkaç saniye sonra tekrar dene.");
  }
}
