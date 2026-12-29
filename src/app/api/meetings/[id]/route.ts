import { fail, GONE, guarded, keyOf, rankFor } from "@/lib/api";
import { db } from "@/lib/db";
import { viewMeeting } from "@/lib/meetings";

export async function GET(request: Request, ctx: RouteContext<"/api/meetings/[id]">) {
  const { id } = await ctx.params;
  return guarded(async () => {
    const meeting = await viewMeeting(await db(), id, keyOf(request), rankFor);
    return meeting ? Response.json(meeting, { headers: { "Cache-Control": "no-store" } }) : fail(404, GONE);
  });
}
