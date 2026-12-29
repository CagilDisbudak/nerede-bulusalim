import { fail, guarded, keyOf } from "@/lib/api";
import { db } from "@/lib/db";
import { vote } from "@/lib/meetings";

export async function PUT(request: Request, ctx: RouteContext<"/api/meetings/[id]/vote">) {
  const { id } = await ctx.params;
  const key = keyOf(request);
  const area = ((await request.json().catch(() => null)) as { area?: unknown } | null)?.area;
  if (!key || !(area === null || (typeof area === "string" && area.length <= 120))) return fail(400, "Geçersiz istek.");
  return guarded(async () =>
    (await vote(await db(), id, key, area))
      ? new Response(null, { status: 204 })
      : fail(403, "Oy vermek için önce buluşmaya katıl."),
  );
}
