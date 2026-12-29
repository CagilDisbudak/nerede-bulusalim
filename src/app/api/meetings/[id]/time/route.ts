import { fail, guarded, keyOf, parseTime } from "@/lib/api";
import { db } from "@/lib/db";
import { setTime } from "@/lib/meetings";
import { MAX_DAYS_AHEAD, MAX_TIMES } from "@/lib/types";

export async function PUT(request: Request, ctx: RouteContext<"/api/meetings/[id]/time">) {
  const { id } = await ctx.params;
  const key = keyOf(request);
  const body = (await request.json().catch(() => null)) as { at?: unknown; fits?: unknown } | null;
  const at = parseTime(body?.at);
  if (!at) return fail(400, `Bugünden sonra, en çok ${MAX_DAYS_AHEAD} gün içinde bir zaman seç.`);
  if (!key || typeof body?.fits !== "boolean") return fail(400, "Geçersiz istek.");
  const fits = body.fits;
  return guarded(async () => {
    const result = await setTime(await db(), id, key, at, fits);
    if (result === "denied") return fail(403, "Zaman seçmek için önce buluşmaya katıl.");
    if (result === "full") return fail(409, `En çok ${MAX_TIMES} zaman önerilebilir. Listedekilerden birini seç.`);
    return new Response(null, { status: 204 });
  });
}
