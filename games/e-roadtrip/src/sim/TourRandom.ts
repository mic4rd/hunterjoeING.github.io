// Fixed 32-bit PRNG for reproducible tour events and forecasts.
export function tourRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export function randomBetween(random: () => number, [low, high]: readonly [number, number]): number {
  return Math.round(low + random() * (high - low));
}
