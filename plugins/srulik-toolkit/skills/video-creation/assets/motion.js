// Timing helpers. Every one is a pure function of time, so frames can render in any order.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, k) => a + (b - a) * k;

export const ease = {
  linear: (x) => x,
  in: (x) => x ** 3,
  out: (x) => 1 - (1 - x) ** 3,
  inOut: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (2 - 2 * x) ** 3 / 2),
  drift: (x) => x * x * (3 - 2 * x),
  // Overshoots, then settles. For things with weight that arrive.
  settle: (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 - Math.exp(-6 * x) * Math.cos(9 * x) * (1 - x)),
};

// 0 before `from`, 1 after `from + length`, eased between.
export const ramp = (t, from, length, e = ease.inOut) => e(clamp((t - from) / length));
// Rises at `from`, falls at `to`.
export const during = (t, from, to, fade = 0.25) => ramp(t, from, fade) * (1 - ramp(t, to - fade, fade));
// Seeded 0..1 noise. Math.random() would make every frame different.
export const hash = (i, seed = 1) => { const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return s - Math.floor(s); };
export const wander = (t, seed = 1) => Math.sin(t * 0.9 + seed) * 0.6 + Math.sin(t * 2.3 + seed * 2.1) * 0.3 + Math.sin(t * 4.1 + seed * 3.7) * 0.1;

// Where the narrator is. cue('grid', 'voltage') is the second that word starts.
export function narration(timing) {
  const find = (id) => { const l = timing.lines.find((x) => x.id === id); if (!l) throw new Error(`No line "${id}" in the script`); return l; };
  const bare = (w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  return {
    line: find,
    duration: timing.duration,
    cue(id, word, nth) {
      const line = find(id);
      if (!word) return line.start;
      const hits = line.words.filter((w) => bare(w.w) === bare(word)), hit = hits[(nth ?? 1) - 1];
      if (!hit) throw new Error(`Line "${id}" has no word "${word}" (${nth ?? 1}). It says: ${line.say}`);
      if (!nth && hits.length > 1) throw new Error(`Line "${id}" says "${word}" ${hits.length} times. Say which: cue('${id}', '${word}', 1)`);
      return hit.start;
    },
  };
}
