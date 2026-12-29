import { fail, guarded, keyOf, parseKind } from "@/lib/api";
import { db } from "@/lib/db";
import { setKind } from "@/lib/meetings";

export async function PUT(request: Request, ctx: RouteContext<"/api/meetings/[id]/kind">) {
  const { id } = await ctx.params;
  const key = keyOf(request);
  const kind = parseKind(((await request.json().catch(() => null)) as { kind?: unknown } | null)?.kind);
  if (!key || !kind) return fail(400, "Geçersiz istek.");
  return guarded(async () =>
    (await setKind(await db(), id, key, kind))
      ? new Response(null, { status: 204 })
      : fail(403, "Mekan türünü seçmek için önce buluşmaya katıl."),
  );
}
