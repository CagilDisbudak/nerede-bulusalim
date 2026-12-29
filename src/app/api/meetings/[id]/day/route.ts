import { fail, guarded, keyOf, parseDay } from "@/lib/api";
import { db } from "@/lib/db";
import { setDay } from "@/lib/meetings";

export async function PUT(request: Request, ctx: RouteContext<"/api/meetings/[id]/day">) {
  const { id } = await ctx.params;
  const key = keyOf(request);
  const day = parseDay(((await request.json().catch(() => null)) as { day?: unknown } | null)?.day);
  if (!key || !day) return fail(400, "Geçersiz istek.");
  return guarded(async () =>
    (await setDay(await db(), id, key, day))
      ? new Response(null, { status: 204 })
      : fail(403, "Günü seçmek için önce buluşmaya katıl."),
  );
}
