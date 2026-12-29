import type { Place } from "./types";

const PLAIN: Record<string, string> = { ı: "i", ğ: "g", ü: "u", ş: "s", ö: "o", ç: "c", â: "a", î: "i", û: "u" };

/** "Şişli", "sisli" ve "SISLI" aynı aramayı yapsın. */
export function fold(text: string) {
  return text
    .toLocaleLowerCase("tr")
    .replace(/[ığüşöçâîû]/g, (c) => PLAIN[c])
    .trim();
}

export function searchPlaces(query: string, places: Place[], limit = 6): Place[] {
  const words = fold(query).split(/[\s,/]+/).filter(Boolean);
  if (!words.length) return [];
  return places
    .flatMap((place, order) => {
      const name = fold(place.name);
      const all = `${name} ${fold(place.district)}`;
      if (!words.every((w) => all.includes(w))) return [];
      const fit = name === words.join(" ") ? 0 : name.startsWith(words[0]) ? 1 : name.includes(words[0]) ? 2 : 3;
      return [{ place, fit, order }];
    })
    .sort((a, b) => a.fit - b.fit || a.order - b.order)
    .slice(0, limit)
    .map((x) => x.place);
}
