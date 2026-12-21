// Seedable RNG (mulberry32): zelfde seed → zelfde uitkomsten. Handig voor reproduceerbare playtests.

export function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** RNG voor een specifieke ronde, afgeleid van de game-seed. */
export function rngForRound(seed, round) {
  return createRng((seed ^ Math.imul(round, 0x9e3779b9)) >>> 0);
}
