// Terna · color engine. Three colors (main, second, accent) from one, with no dependencies.
// Hue and lightness are worked out in OKLCH, where equal steps look equal to the eye.
// Contrast is always measured on the final HEX with the WCAG 2.2 formula.

/** @typedef {{ L: number, C: number, H: number }} Oklch */
/** @typedef {'golden'|'complementary'|'split'|'triadic'|'analogous'|'mono'} FormulaId */
/** @typedef {'soft'|'balanced'|'vivid'} MoodId */
/** @typedef {{ main: string, second: string, accent: string }} Palette */

export const PHI = (1 + Math.sqrt(5)) / 2;
/** 360° divided by phi squared: the angle between leaves on a stem. */
export const GOLDEN_ANGLE = 360 / PHI ** 2;

/** Hue offsets from the main color, in degrees.
 * @type {Record<FormulaId, { second: number, accent: number }>} */
export const FORMULAS = {
  golden: { second: GOLDEN_ANGLE, accent: GOLDEN_ANGLE * 2 },
  complementary: { second: 0, accent: 180 },
  split: { second: 150, accent: 210 },
  triadic: { second: 120, accent: 240 },
  analogous: { second: 30, accent: -30 },
  mono: { second: 0, accent: 0 },
};

/** Share of the surface for each role, in percent.
 * A golden rectangle cut twice gives 61.8 / 23.6 / 14.6. */
export const PROPORTIONS = {
  golden: { main: 100 / PHI, second: 100 / PHI ** 3, accent: 100 / PHI ** 4 },
  classic: { main: 60, second: 30, accent: 10 },
};

/** Accent chroma ceiling, and how much of the main chroma the second color keeps.
 * @type {Record<MoodId, { accent: number, second: number }>} */
export const MOODS = {
  soft: { accent: 0.09, second: 1 / PHI ** 3 },
  balanced: { accent: 0.16, second: 1 / PHI ** 2 },
  vivid: { accent: 0.3, second: 1 / PHI },
};

// ---------- color conversion ----------
const toLinear = (/** @type {number} */ v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (/** @type {number} */ v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** Accepts "#abc", "abc", "#aabbcc" or "aabbcc". Returns "#AABBCC", or null if it is not a color.
 * @param {string} input @returns {string | null} */
export function normalizeHex(input) {
  const m = String(input).trim().match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map(c => c + c).join('') : m[1];
  return '#' + h.toUpperCase();
}

/** @param {string} hex @returns {number[]} */
const hexToLinear = hex => [1, 3, 5].map(i => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));

/** @param {string} hex @returns {Oklch} */
export function hexToOklch(hex) {
  const [r, g, b] = hexToLinear(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    C: Math.hypot(A, B),
    H: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360,
  };
}

/** How different two colors look: distance in OKLab, 0 is identical. @param {string} a @param {string} b */
export function distance(a, b) {
  const x = hexToOklch(a), y = hexToOklch(b);
  const chroma = x.C ** 2 + y.C ** 2 - 2 * x.C * y.C * Math.cos(((x.H - y.H) * Math.PI) / 180);
  return Math.sqrt((x.L - y.L) ** 2 + Math.max(0, chroma));
}

/** @param {Oklch} c @returns {number[]} */
function oklchToLinear({ L, C, H }) {
  const a = C * Math.cos((H * Math.PI) / 180), b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = (/** @type {Oklch} */ c) => oklchToLinear(c).every(v => v >= -1e-5 && v <= 1 + 1e-5);

/** Highest chroma up to `wanted` that a screen (sRGB) can show at this lightness and hue.
 * @param {number} L @param {number} H @param {number} wanted */
function fitChroma(L, H, wanted) {
  if (inGamut({ L, C: wanted, H })) return wanted;
  let lo = 0, hi = wanted;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut({ L, C: mid, H })) lo = mid; else hi = mid;
  }
  return lo;
}

/** @param {Oklch} c @returns {string} */
export function oklchToHex({ L, C, H }) {
  return '#' + oklchToLinear({ L, C: fitChroma(L, H, C), H })
    .map(v => Math.round(toGamma(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0'))
    .join('').toUpperCase();
}

// ---------- contrast ----------
/** @param {string} hex */
const luminance = hex => {
  const [r, g, b] = hexToLinear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG 2.2 contrast ratio, from 1 to 21. @param {string} a @param {string} b */
export function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** What a pair can be used for: 'text' (4.5:1), 'large' text and icons (3:1) or 'decor' only.
 * @param {number} ratio @returns {'text'|'large'|'decor'} */
export const grade = ratio => (ratio >= 4.5 ? 'text' : ratio >= 3 ? 'large' : 'decor');

/** Readable text color for a background: a dark or light tint of it, always 4.5:1 or more.
 * @param {string} bg */
export function textOn(bg) {
  const { C, H } = hexToOklch(bg);
  const c = Math.min(C, 0.025);
  const best = (/** @type {string[]} */ list) => list.sort((a, b) => contrast(b, bg) - contrast(a, bg))[0];
  const tinted = best([oklchToHex({ L: 0.18, C: c, H }), oklchToHex({ L: 0.985, C: c / 2, H })]);
  return contrast(tinted, bg) >= 4.5 ? tinted : best(['#000000', '#FFFFFF']);
}

// ---------- palette ----------
/** Builds the palette. The main color is never changed.
 * `target` is the minimum contrast between accent and main (3 or 4.5).
 * @param {string} mainHex
 * @param {{ formula?: FormulaId, mood?: MoodId, target?: number }} [options]
 * @returns {Palette} */
export function buildPalette(mainHex, { formula = 'golden', mood = 'balanced', target = 3 } = {}) {
  const main = normalizeHex(mainHex);
  if (!main) throw new Error(`Not a HEX color: ${mainHex}`);
  const base = hexToOklch(main);
  const isGray = base.C < 0.015;
  const turn = FORMULAS[formula], strength = MOODS[mood];

  const wanted = isGray && formula === 'mono' ? 0 : strength.accent;
  const accentHue = base.H + turn.accent;

  // Second: quieter, and most of the way (1 - 1/phi^4) to an end of the lightness range.
  // Dark colors go light and light colors go dark. Mid tones try both and keep the better pair.
  const ends = [0.985, 0.14].filter(end => Math.abs(end - base.L) >= 0.3);
  // Accent: try every lightness, keep those that reach the target against main, and pick the one
  // with the most color that also separates from second.
  let second = main, top = -Infinity;
  let accent = contrast(main, '#FFFFFF') > contrast(main, '#000000') ? '#FFFFFF' : '#000000';
  for (const end of ends) {
    const candidate = oklchToHex({
      L: base.L + (end - base.L) * (1 - 1 / PHI ** 4),
      C: isGray ? 0 : Math.min(base.C, 0.16) * strength.second,
      H: base.H + turn.second,
    });
    for (let i = 0; i <= 100; i++) {
      const L = i / 100, C = fitChroma(L, accentHue, wanted), hex = oklchToHex({ L, C, H: accentHue });
      if (contrast(hex, main) < target) continue;
      const tooClose = Math.max(0, 0.16 - distance(hex, candidate)) / 0.16;
      const score = (wanted ? C / wanted : 0) + 0.6 * Math.min(contrast(hex, candidate), 3) / 3 - 0.8 * Math.abs(L - 0.68) - 3 * tooClose;
      if (score > top) { top = score; accent = hex; second = candidate; }
    }
  }
  return { main, second, accent };
}

/** A random main color that works as a brand color: never gray, never too close to black or white.
 * @param {() => number} [random] */
export function randomMain(random = Math.random) {
  const L = 0.3 + random() * 0.45;
  return oklchToHex({ L, C: 0.06 + random() * 0.14, H: random() * 360 });
}
