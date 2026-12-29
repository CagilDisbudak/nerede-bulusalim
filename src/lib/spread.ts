/** Haritadaki bir işaret: yatay bir kapsül. Yuvarlak işarette half sıfırdır. */
export type Pin = {
  x: number;
  y: number;
  /** Kapsülün düz kısmının yarısı. */
  half: number;
  r: number;
  /** Büyük olan daha çok kayar; 0 yerinden oynamaz. */
  weight: number;
};

const ROUNDS = 80;

/** Üst üste binen işaretleri birbirinden iter; her işaretin kendi yerinden ne kadar kayacağını verir. */
export function spread(pins: Pin[], gap = 4): { x: number; y: number }[] {
  const at = pins.map(({ x, y }) => ({ x, y }));
  for (let round = 0; round < ROUNDS; round++) {
    let moved = false;
    for (let i = 0; i < pins.length; i++)
      for (let j = i + 1; j < pins.length; j++) {
        const [a, b] = [pins[i], pins[j]];
        const total = a.weight + b.weight;
        if (!total) continue;
        const wide = at[j].x - at[i].x;
        const dx = Math.sign(wide) * Math.max(0, Math.abs(wide) - a.half - b.half);
        const dy = at[j].y - at[i].y;
        const far = Math.hypot(dx, dy);
        const missing = a.r + b.r + gap - far;
        if (missing < 0.5) continue;
        // Aynı noktadaysalar sonraki işaret aşağı kayar.
        const [ux, uy] = far ? [dx / far, dy / far] : [0, 1];
        at[i].x -= (ux * missing * a.weight) / total;
        at[i].y -= (uy * missing * a.weight) / total;
        at[j].x += (ux * missing * b.weight) / total;
        at[j].y += (uy * missing * b.weight) / total;
        moved = true;
      }
    if (!moved) break;
  }
  return at.map((p, i) => ({ x: p.x - pins[i].x, y: p.y - pins[i].y }));
}
