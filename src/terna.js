// Terna · color engine. Three colors (main, second, accent) from one, with no dependencies.
// Hue and lightness are worked out in OKLCH, where equal steps look close to equal to the eye.
//
// Standards (W3C):
// - Color conversion, powerless hue, color difference and gamut mapping: CSS Color Module Level 4
//   https://www.w3.org/TR/css-color-4/ (matrices from its sample code, section 14.2.2 for gamut mapping)
// - Contrast ratio and thresholds: WCAG 2.2, https://www.w3.org/TR/WCAG22/ (1.4.3 and 1.4.11),
//   always measured on the final HEX and compared without rounding.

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

/** @typedef {number[][]} Matrix */
/** @param {Matrix} m @param {number[]} v */
const multiply = (m, v) => m.map(r => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);

const LIN_SRGB_TO_XYZ = [
  [506752 / 1228815, 87881 / 245763, 12673 / 70218],
  [87098 / 409605, 175762 / 245763, 12673 / 175545],
  [7918 / 409605, 87881 / 737289, 1001167 / 1053270],
];
const XYZ_TO_LIN_SRGB = [
  [12831 / 3959, -329 / 214, -1974 / 3959],
  [-851781 / 878810, 1648619 / 878810, 36519 / 878810],
  [705 / 12673, -2585 / 12673, 705 / 667],
];
const XYZ_TO_LMS = [
  [0.819022437996703, 0.3619062600528904, -0.1288737815209879],
  [0.0329836539323885, 0.9292868615863434, 0.0361446663506424],
  [0.0481771893596242, 0.2642395317527308, 0.6335478284694309],
];
const LMS_TO_OKLAB = [
  [0.210454268309314, 0.7936177747023054, -0.0040720430116193],
  [1.9779985324311684, -2.42859224204858, 0.450593709617411],
  [0.0259040424655478, 0.7827717124575296, -0.8086757549230774],
];
const LMS_TO_XYZ = [
  [1.2268798758459243, -0.5578149944602171, 0.2813910456659647],
  [-0.0405757452148008, 1.112286803280317, -0.0717110580655164],
  [-0.0763729366746601, -0.4214933324022432, 1.5869240198367816],
];
const OKLAB_TO_LMS = [
  [1, 0.3963377773761749, 0.2158037573099136],
  [1, -0.1055613458156586, -0.0638541728258133],
  [1, -0.0894841775298119, -1.2914855480194092],
];

/** At or below this chroma an OKLCH hue is powerless: it carries no information. */
const POWERLESS_HUE = 0.000004;

const linearToOklab = (/** @type {number[]} */ rgb) => multiply(LMS_TO_OKLAB, multiply(XYZ_TO_LMS, multiply(LIN_SRGB_TO_XYZ, rgb)).map(Math.cbrt));
const oklabToLinear = (/** @type {number[]} */ lab) => multiply(XYZ_TO_LIN_SRGB, multiply(LMS_TO_XYZ, multiply(OKLAB_TO_LMS, lab).map(v => v ** 3)));
const oklchToOklab = (/** @type {Oklch} */ { L, C, H }) => [L, C * Math.cos((H * Math.PI) / 180), C * Math.sin((H * Math.PI) / 180)];
/** deltaEOK. @param {number[]} a @param {number[]} b */
const deltaEOK = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** A powerless hue is returned as 0. @param {string} hex @returns {Oklch} */
export function hexToOklch(hex) {
  const [L, a, b] = linearToOklab(hexToLinear(hex));
  const C = Math.hypot(a, b);
  return { L, C, H: C <= POWERLESS_HUE ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

/** How different two colors look (deltaEOK): 0 is identical, 0.02 is just noticeable.
 * @param {string} a @param {string} b */
export const distance = (a, b) => deltaEOK(linearToOklab(hexToLinear(a)), linearToOklab(hexToLinear(b)));

// Allows for floating point noise only.
const inGamut = (/** @type {number[]} */ rgb) => rgb.every(v => v >= -1e-9 && v <= 1 + 1e-9);
const clip = (/** @type {number[]} */ rgb) => rgb.map(v => Math.min(1, Math.max(0, v)));

/** CSS Color 4, "Binary Search Gamut Mapping with Local MINDE", with sRGB as the destination.
 * Keeps lightness and hue, and lowers chroma only as far as a screen needs.
 * @param {Oklch} color @returns {number[]} linear sRGB */
function mapToSrgb(color) {
  if (color.L >= 1) return [1, 1, 1];
  if (color.L <= 0) return [0, 0, 0];
  const JND = 0.02, epsilon = 0.0001;
  let lab = oklchToOklab(color), rgb = oklabToLinear(lab);
  if (inGamut(rgb)) return clip(rgb);
  let clipped = clip(rgb);
  if (deltaEOK(linearToOklab(clipped), lab) < JND) return clipped;
  let min = 0, max = color.C, minInGamut = true;
  while (max - min > epsilon) {
    const C = (min + max) / 2;
    lab = oklchToOklab({ ...color, C });
    rgb = oklabToLinear(lab);
    if (minInGamut && inGamut(rgb)) { min = C; continue; }
    clipped = clip(rgb);
    const E = deltaEOK(linearToOklab(clipped), lab);
    if (E < JND) {
      if (JND - E < epsilon) return clipped;
      minInGamut = false;
      min = C;
    } else max = C;
  }
  return clipped;
}

/** @param {Oklch} c @returns {string} */
export function oklchToHex(c) {
  return '#' + mapToSrgb(c).map(v => Math.round(toGamma(v) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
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
  // Wider than the powerless limit on purpose: a tint this faint reads as gray, so second stays gray too.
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
  const accents = Array.from({ length: 101 }, (_, i) => oklchToHex({ L: i / 100, C: wanted, H: accentHue }))
    .filter(hex => contrast(hex, main) >= target)
    .map(hex => ({ hex, ...hexToOklch(hex) }));
  for (const end of ends) {
    const candidate = oklchToHex({
      L: base.L + (end - base.L) * (1 - 1 / PHI ** 4),
      C: isGray ? 0 : Math.min(base.C, 0.16) * strength.second,
      H: base.H + turn.second,
    });
    for (const { hex, L, C } of accents) {
      const tooClose = Math.max(0, 0.16 - distance(hex, candidate)) / 0.16;
      const score = (wanted ? Math.min(1, C / wanted) : 0) + 0.6 * Math.min(contrast(hex, candidate), 3) / 3 - 0.8 * Math.abs(L - 0.68) - 3 * tooClose;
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
