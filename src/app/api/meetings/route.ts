import { BAD_ENTRY, cityOf, fail, guarded, parseEntry } from "@/lib/api";
import { db } from "@/lib/db";
import { createMeeting } from "@/lib/meetings";

export async function POST(request: Request) {
  const me = parseEntry(await request.json().catch(() => null));
  if (!me) return fail(400, BAD_ENTRY);
  return guarded(async () => Response.json(await createMeeting(await db(), cityOf(me)!, me), { status: 201 }));
}
