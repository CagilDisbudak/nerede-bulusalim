import { BAD_ENTRY, cityOf, fail, GONE, guarded, keyOf, parseEntry } from "@/lib/api";
import { CITIES } from "@/lib/cities";
import { db } from "@/lib/db";
import { removePerson, saveMe } from "@/lib/meetings";
import { MAX_PEOPLE } from "@/lib/types";

type Ctx = RouteContext<"/api/meetings/[id]/person">;

export async function PUT(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const me = parseEntry(await request.json().catch(() => null));
  if (!me) return fail(400, BAD_ENTRY);
  return guarded(async () => {
    const saved = await saveMe(await db(), id, keyOf(request), cityOf(me)!, me);
    if (saved.status === "missing") return fail(404, GONE);
    if (saved.status === "elsewhere") return fail(400, `Bu buluşmanın şehri ${CITIES[saved.city].name}. O şehirden bir yer ekle.`);
    if (saved.status === "full") return fail(409, `Bu buluşma dolu: en çok ${MAX_PEOPLE} kişi katılabilir.`);
    return Response.json({ key: saved.key });
  });
}

export async function DELETE(request: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const key = keyOf(request);
  const slot = Number(new URL(request.url).searchParams.get("slot") ?? NaN);
  if (!key || !Number.isInteger(slot) || slot < 0 || slot >= MAX_PEOPLE) return fail(400, "Geçersiz istek.");
  return guarded(async () =>
    (await removePerson(await db(), id, key, slot))
      ? new Response(null, { status: 204 })
      : fail(403, "Bu kişiyi yalnızca kendisi ya da buluşmayı kuran çıkarabilir."),
  );
}
