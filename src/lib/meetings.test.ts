import { PGlite } from "@electric-sql/pglite";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type Db, SCHEMA } from "./db";
import { parseTime } from "./api";
import { createMeeting, removePerson, saveMe, setDay, setKind, setTime, viewMeeting, vote } from "./meetings";
import { areaKey } from "./rank";
import type { RankedArea } from "./types";

const ayse = { name: "Ayşe", lat: 40.987, lon: 29.028, mode: "car" as const };
const can = { name: "Can", lat: 41.061, lon: 28.987, mode: "car" as const };
const area: RankedArea = { name: "Moda", district: "Kadıköy", lat: 40.98, lon: 29.02, counts: { cafe: 10, restaurant: 10, bar: 0, park: 0, cinema: 0 }, venues: [], seconds: [300, 900], rides: [null, null], km: [3, 9], costs: [15, 50], tolls: [false, false] };
const rank = vi.fn(async () => [area]);
let lite: PGlite;
let db: Db;

beforeAll(async () => {
  lite = new PGlite();
  await lite.exec(SCHEMA);
  await lite.exec(SCHEMA); // ikinci kurulum zararsız olmalı
  db = lite as unknown as Db;
});
beforeEach(async () => {
  rank.mockClear();
  await lite.exec("TRUNCATE meetings CASCADE");
});

async function pair() {
  const { id, key } = await createMeeting(db, "istanbul", ayse);
  const joined = await saveMe(db, id, null, "istanbul", can);
  if (joined.status !== "ok") throw new Error("katılamadı");
  return { id, owner: key, guest: joined.key };
}

describe("buluşma", () => {
  it("herkes kendi ulaşımını seçer, değişince sıralama yenilenir", async () => {
    const { id, owner, guest } = await pair();
    await viewMeeting(db, id, owner, rank);
    await saveMe(db, id, guest, "istanbul", { ...can, mode: "transit" });
    expect((await viewMeeting(db, id, owner, rank))!.people.map((p) => p.mode)).toEqual(["car", "transit"]);
    expect(rank).toHaveBeenCalledTimes(2);
    const at = ({ lat, lon }: typeof can, mode: string) => ({ lat, lon, mode });
    expect(rank).toHaveBeenLastCalledWith("istanbul", [at(ayse, "car"), at(can, "transit")], "all", "weekday");
  });
  it("başka şehirden biri katılamaz, katılan başka şehre geçemez", async () => {
    const { id, key } = await createMeeting(db, "izmir", { ...ayse, lat: 38.456, lon: 27.12 });
    expect(await saveMe(db, id, null, "istanbul", can)).toEqual({ status: "elsewhere", city: "izmir" });
    expect(await saveMe(db, id, key, "istanbul", ayse)).toEqual({ status: "elsewhere", city: "izmir" });
    const view = (await viewMeeting(db, id, key, rank))!;
    expect([view.city, view.people.length, view.people[0].label]).toEqual(["izmir", 1, "Karşıyaka"]);
  });
  it("ikinci kişi katılınca öneri çıkar ve sonuç saklanır", async () => {
    const { id, key } = await createMeeting(db, "istanbul", ayse);
    expect((await viewMeeting(db, id, key, rank))!.areas).toEqual([]);
    expect(rank).not.toHaveBeenCalled();
    await saveMe(db, id, null, "istanbul", can);
    expect((await viewMeeting(db, id, key, rank))!.areas).toEqual([area]);
    await viewMeeting(db, id, null, rank);
    expect(rank).toHaveBeenCalledTimes(1);
  });

  it("biri yer değiştirince yeniden hesaplar, kişi sayısı artmaz", async () => {
    const { id, guest } = await pair();
    await viewMeeting(db, id, guest, rank);
    await saveMe(db, id, guest, "istanbul", { ...can, lat: 41.1 });
    const view = (await viewMeeting(db, id, guest, rank))!;
    expect(rank).toHaveBeenCalledTimes(2);
    expect(view.people).toHaveLength(2);
  });

  it("tam konumu yalnızca sahibi görür, anahtar hiç dönmez", async () => {
    const { id, owner, guest } = await pair();
    const [a, c] = (await viewMeeting(db, id, owner, rank))!.people;
    expect([a.lat, a.lon]).toEqual([40.987, 29.028]);
    expect([c.lat, c.lon]).toEqual([41.06, 28.99]);
    const stranger = JSON.stringify(await viewMeeting(db, id, "yanlış", rank));
    for (const hidden of ["40.987", "41.061", "hash", owner, guest]) expect(stranger).not.toContain(hidden);
  });

  it("aynı anda gelenlerden en çok 8 kişi girer", async () => {
    const { id } = await createMeeting(db, "istanbul", ayse);
    const all = await Promise.all(Array.from({ length: 11 }, () => saveMe(db, id, null, "istanbul", can)));
    expect(all.filter((r) => r.status === "ok")).toHaveLength(7);
    expect(all.filter((r) => r.status === "full")).toHaveLength(4);
    expect((await viewMeeting(db, id, null, rank))!.people.map((p) => p.slot)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it("oy sayılır; öneriden düşen semte verilen oy sayılmaz", async () => {
    const { id, owner, guest } = await pair();
    expect(await vote(db, id, owner, areaKey(area))).toBe(true);
    expect(await vote(db, id, guest, "Bebek|Beşiktaş")).toBe(true);
    expect(await vote(db, id, "yanlış", areaKey(area))).toBe(false);
    expect((await viewMeeting(db, id, null, rank))!.people.map((p) => p.vote)).toEqual([areaKey(area), null]);
  });

  it("misafir başkasını çıkaramaz, kuran çıkarabilir", async () => {
    const { id, owner, guest } = await pair();
    expect(await removePerson(db, id, guest, 0)).toBe(false);
    expect(await removePerson(db, id, owner, 1)).toBe(true);
    expect((await viewMeeting(db, id, guest, rank))!.me).toBeNull();
  });

  it("başka buluşmanın anahtarı işe yaramaz", async () => {
    const first = await pair();
    const second = await pair();
    expect(await removePerson(db, first.id, second.owner, 1)).toBe(false);
    expect((await viewMeeting(db, first.id, second.owner, rank))!.me).toBeNull();
  });

  it("süresi dolan buluşma açılmaz ve sonraki kurulumda silinir", async () => {
    const { id, owner } = await pair();
    await db.query("UPDATE meetings SET expires_at = now() - interval '1 minute' WHERE id = $1", [id]);
    expect(await viewMeeting(db, id, owner, rank)).toBeNull();
    expect((await saveMe(db, id, null, "istanbul", can)).status).toBe("missing");
    expect(await vote(db, id, owner, null)).toBe(false);
    await createMeeting(db, "istanbul", ayse);
    expect((await db.query("SELECT 1 FROM people WHERE meeting_id = $1", [id])).rows).toEqual([]);
  });

  it("günü yalnızca katılanlar değiştirir ve sıralama yenilenir", async () => {
    const { id, guest } = await pair();
    expect((await viewMeeting(db, id, guest, rank))!.day).toBe("weekday");
    expect(await setDay(db, id, "yanlış", "weekend")).toBe(false);
    expect(await setDay(db, id, guest, "weekend")).toBe(true);
    expect((await viewMeeting(db, id, guest, rank))!.day).toBe("weekend");
    expect(rank).toHaveBeenCalledTimes(2);
    expect(rank).toHaveBeenLastCalledWith("istanbul", expect.anything(), "all", "weekend");
  });

  it("5 kişilik eski tabloyu 8 kişiye açar", async () => {
    const old = new PGlite();
    await old.exec(SCHEMA.replace("slot smallint NOT NULL,\n    key_hash", "slot smallint NOT NULL CHECK (slot BETWEEN 0 AND 4),\n    key_hash").replace(/ALTER TABLE people DROP CONSTRAINT.*/, ""));
    const aged = old as unknown as Db;
    const { id } = await createMeeting(aged, "istanbul", ayse);
    for (let i = 0; i < 4; i++) await saveMe(aged, id, null, "istanbul", can);
    await expect(saveMe(aged, id, null, "istanbul", can)).rejects.toThrow("people_slot_check");
    await old.exec(SCHEMA);
    expect((await saveMe(aged, id, null, "istanbul", can)).status).toBe("ok");
  });

  it("mekan türünü yalnızca katılanlar değiştirir ve sıralama yenilenir", async () => {
    const { id, guest } = await pair();
    await viewMeeting(db, id, guest, rank);
    expect(await setKind(db, id, "yanlış", "cafe")).toBe(false);
    expect(await setKind(db, id, guest, "cafe")).toBe(true);
    expect((await viewMeeting(db, id, null, rank))!.kind).toBe("cafe");
    expect(rank).toHaveBeenCalledTimes(2);
    expect(rank).toHaveBeenLastCalledWith("istanbul", expect.any(Array), "cafe", "weekday");
  });

  const inDays = (n: number) => new Date(Math.floor(Date.now() / 60_000) * 60_000 + n * 86_400_000);

  it("zaman önerilir, oylanır; kimseye uymayan zaman listeden düşer", async () => {
    const { id, owner, guest } = await pair();
    const [late, soon] = [inDays(3), inDays(2)];
    expect(await setTime(db, id, owner, late, true)).toBe("ok");
    expect(await setTime(db, id, owner, late, true)).toBe("ok"); // iki kez basmak ikinci oy olmaz
    expect(await setTime(db, id, guest, late, true)).toBe("ok");
    expect(await setTime(db, id, guest, soon, true)).toBe("ok");
    expect(await setTime(db, id, "yanlış", soon, true)).toBe("denied");
    expect((await viewMeeting(db, id, null, rank))!.times).toEqual([
      { at: soon.toISOString(), slots: [1], over: false },
      { at: late.toISOString(), slots: [0, 1], over: false },
    ]);
    await setTime(db, id, guest, soon, false);
    await removePerson(db, id, guest, 1); // ayrılanın oyu da gider
    expect((await viewMeeting(db, id, null, rank))!.times).toEqual([{ at: late.toISOString(), slots: [0], over: false }]);
  });

  it("en çok 6 farklı zaman olur, var olan zamana oy vermek serbesttir", async () => {
    const { id, owner, guest } = await pair();
    for (let i = 1; i <= 6; i++) expect(await setTime(db, id, owner, inDays(i), true)).toBe("ok");
    expect(await setTime(db, id, guest, inDays(7), true)).toBe("full");
    expect(await setTime(db, id, guest, inDays(6), true)).toBe("ok");
  });

  it("ileri bir tarih seçilince buluşma o tarihten bir gün sonrasına dek açık kalır", async () => {
    const { id, owner } = await pair();
    const days = async () =>
      (await db.query<{ d: number }>("SELECT extract(epoch FROM expires_at - now())::float / 86400 AS d FROM meetings WHERE id = $1", [id])).rows[0].d;
    await setTime(db, id, owner, inDays(2), true);
    expect(await days()).toBeCloseTo(7, 1);
    await setTime(db, id, owner, inDays(20), true);
    expect(await days()).toBeCloseTo(21, 1);
  });

  it("geçmiş, çok uzak ve bozuk zamanları kabul etmez", () => {
    const now = Date.parse("2027-01-01T12:00:00Z");
    expect(parseTime("2027-01-02T16:30:45Z", now)?.toISOString()).toBe("2027-01-02T16:30:00.000Z");
    for (const bad of ["2027-01-01T11:59:00Z", "2027-02-15T12:00:00Z", "yarın", 5, null]) expect(parseTime(bad, now)).toBeNull();
  });

  it("yol servisi çalışmazsa kişiler yine görünür", async () => {
    const { id, owner } = await pair();
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const view = (await viewMeeting(db, id, owner, () => Promise.reject(new Error("kapalı"))))!;
    quiet.mockRestore();
    expect([view.failed, view.areas, view.people.length]).toEqual([true, [], 2]);
  });
});
