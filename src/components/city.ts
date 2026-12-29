import { useSyncExternalStore } from "react";
import { type City, CITY_KEYS } from "@/lib/cities";

// Son seçilen şehir tarayıcıda hatırlanır; grup linki sayfası da aynı şehirle açılır.
const KEY = "bulusma-sehir";
const listeners = new Set<() => void>();
let memory: City | null = null; // depolama kapalıysa

function read(): City {
  if (memory) return memory;
  try {
    const saved = localStorage.getItem(KEY);
    memory = CITY_KEYS.find((c) => c === saved) ?? null;
  } catch {}
  return (memory ??= "istanbul");
}

function write(city: City) {
  memory = city;
  try {
    localStorage.setItem(KEY, city);
  } catch {}
  listeners.forEach((f) => f());
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

export function useCity() {
  return [useSyncExternalStore(subscribe, read, (): City => "istanbul"), write] as const;
}
