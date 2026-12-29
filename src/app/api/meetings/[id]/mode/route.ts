import { fail, guarded, keyOf, parseMode } from "@/lib/api";
import { db } from "@/lib/db";
import { setMode } from "@/lib/meetings";

export async function PUT(request: Request, ctx: RouteContext<"/api/meetings/[id]/mode">) {
  const { id } = await ctx.params;
  const key = keyOf(request);
  const mode = parseMode(((await request.json().catch(() => null)) as { mode?: unknown } | null)?.mode);
  if (!key || !mode) return fail(400, "Geçersiz istek.");
  return guarded(async () =>
    (await setMode(await db(), id, key, mode))
      ? new Response(null, { status: 204 })
      : fail(403, "Ulaşımı seçmek için önce buluşmaya katıl."),
  );
}
