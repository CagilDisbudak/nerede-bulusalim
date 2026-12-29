import { fail, GONE, guarded, rankFor } from "@/lib/api";
import { CITIES } from "@/lib/cities";
import { db } from "@/lib/db";
import { calendar, decide } from "@/lib/decision";
import { viewMeeting } from "@/lib/meetings";

export async function GET(request: Request, ctx: RouteContext<"/api/meetings/[id]/takvim">) {
  const { id } = await ctx.params;
  return guarded(async () => {
    const meeting = await viewMeeting(await db(), id, null, rankFor);
    if (!meeting) return fail(404, GONE);
    const decision = decide(meeting);
    if (!decision?.at) return fail(409, "Buluşmanın yeri ve zamanı henüz belli değil.");
    return new Response(calendar(id, CITIES[meeting.city].name, decision.area, decision.at, new URL(`/b/${id}`, request.url).href), {
      headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'inline; filename="bulusma.ics"', "Cache-Control": "no-store" },
    });
  });
}
