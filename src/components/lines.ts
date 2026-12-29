// Hatların kendi renkleri: Metro İstanbul servisinden ve İzmir'in açık verisinden. Listede olmayan hat çerçeveli görünür.
const COLORS: Record<string, string> = {
  M1A: "#ee3124", M1B: "#ee3124", M2: "#009944", M3: "#00a8e1", M4: "#e91e76", M5: "#683064", M6: "#caa977",
  M7: "#f89aba", M8: "#447abe", M9: "#f0e514", M12: "#c1d32f", F1: "#7c7358", F4: "#7c7358",
  T1: "#004f7d", T3: "#a86528", T4: "#f47e46", T5: "#7c72b3", TF1: "#68bcb0", TF2: "#68bcb0",
  Metro: "#0038ef", "Konak tramvayı": "#ad1457", "Karşıyaka tramvayı": "#2e7d32",
};
const INK = "#2a1b36";

function light(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Tabelanın renkleri; yazı, zeminde daha okunur olan renktedir. */
export function lineStyle(line: string) {
  const color = COLORS[line] ?? COLORS[line.split(" ")[0]];
  if (!color) return undefined;
  const onWhite = 1.05 / (light(color) + 0.05);
  const onInk = (light(color) + 0.05) / (light(INK) + 0.05);
  return { background: color, borderColor: color, color: onWhite >= onInk ? "#fff" : INK };
}
