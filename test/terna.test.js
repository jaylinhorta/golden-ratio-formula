import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMULAS, GOLDEN_ANGLE, MOODS, PROPORTIONS, buildPalette, contrast, distance, grade, hexToOklch, normalizeHex, oklchToHex, randomMain, textOn } from '../src/terna.js';

// Every formula, mood and target over a spread of the RGB cube, plus black, white and gray.
const steps = ['00', '55', '7A', 'AA', 'FF'];
const mains = steps.flatMap(r => steps.flatMap(g => steps.map(b => `#${r}${g}${b}`)));
/** @type {{ palette: any, info: any }[]} */
const all = [];
/** Builds them once and shares them between tests. @param {(p: any, info: any) => void} check */
function everyPalette(check) {
  if (!all.length) for (const main of mains) for (const formula of Object.keys(FORMULAS)) for (const mood of Object.keys(MOODS)) for (const target of [3, 4.5]) {
    all.push({ palette: buildPalette(main, { formula, mood, target }), info: { main, formula, mood, target } });
  }
  for (const { palette, info } of all) check(palette, info);
}

test('contrast matches the WCAG reference values', () => {
  assert.equal(contrast('#000000', '#FFFFFF'), 21);
  assert.equal(contrast('#777777', '#FFFFFF').toFixed(2), '4.48');
  assert.equal(contrast('#123456', '#123456'), 1);
});

test('hex to OKLCH matches the reference for pure red and survives the round trip', () => {
  const red = hexToOklch('#FF0000');
  assert.ok(Math.abs(red.L - 0.628) < 0.001 && Math.abs(red.C - 0.2577) < 0.001 && Math.abs(red.H - 29.23) < 0.05);
  for (const hex of mains) assert.equal(oklchToHex(hexToOklch(hex)), hex);
});

test('OKLCH matches the CSS Color 4 matrices: white is L 1 with a powerless hue', () => {
  const white = hexToOklch('#FFFFFF');
  assert.ok(Math.abs(white.L - 1) < 1e-9 && white.C <= 0.000004 && white.H === 0);
});

test('gamut mapping follows CSS Color 4: lightness and hue hold, chroma drops', () => {
  assert.equal(oklchToHex({ L: 1.2, C: 0.3, H: 40 }), '#FFFFFF');
  assert.equal(oklchToHex({ L: -0.1, C: 0.3, H: 40 }), '#000000');
  for (let H = 0; H < 360; H += 15) for (const L of [0.25, 0.5, 0.75, 0.9]) {
    const got = hexToOklch(oklchToHex({ L, C: 0.4, H }));
    // One just noticeable difference (0.02), plus the rounding of 8-bit HEX.
    assert.ok(Math.abs(got.L - L) <= 0.023, `L ${L} H ${H} got ${got.L}`);
    const turn = Math.abs(((got.H - H + 540) % 360) - 180);
    assert.ok(2 * got.C * Math.sin((turn * Math.PI) / 360) <= 0.025, `H ${H} L ${L} got ${got.H}`);
    assert.ok(got.C < 0.4);
  }
});

test('thresholds are compared without rounding: 4.499 is not 4.5', () => {
  assert.equal(grade(4.499), 'large');
  assert.equal(grade(4.5), 'text');
  assert.equal(grade(2.999), 'decor');
});

test('normalizeHex accepts short and long HEX and rejects the rest', () => {
  assert.equal(normalizeHex('abc'), '#AABBCC');
  assert.equal(normalizeHex(' #1f4d3a '), '#1F4D3A');
  for (const bad of ['', '#12', '#12345', 'red', '#GGGGGG']) assert.equal(normalizeHex(bad), null);
});

test('golden numbers are the real ones, and shares add up to 100', () => {
  assert.equal(GOLDEN_ANGLE.toFixed(3), '137.508');
  assert.deepEqual(Object.values(PROPORTIONS.golden).map(v => v.toFixed(1)), ['61.8', '23.6', '14.6']);
  for (const p of Object.values(PROPORTIONS)) assert.ok(Math.abs(p.main + p.second + p.accent - 100) < 1e-9);
});

test('every palette keeps main, reaches the contrast target and has three different colors', () => {
  everyPalette((p, info) => {
    const label = JSON.stringify({ ...info, ...p });
    assert.equal(p.main, info.main, label);
    assert.ok(contrast(p.accent, p.main) >= info.target, label);
    assert.ok(contrast(p.second, p.main) >= 1.5, label);
    // Same luminance is fine when the hue is clearly different, so this one is a perceptual distance.
    assert.ok(distance(p.second, p.accent) >= 0.1, label);
  });
});

test('text on any palette color is readable (4.5:1 or more)', () => {
  everyPalette((p, info) => {
    for (const bg of Object.values(p)) assert.ok(contrast(textOn(bg), bg) >= 4.5, JSON.stringify({ ...info, bg }));
  });
});

test('the accent keeps its color: it never falls to near black at the default target', () => {
  for (const main of ['#B5432A', '#C96F4A', '#D1495B', '#8A5CF6', '#7A7A7A']) for (const formula of Object.keys(FORMULAS)) {
    if (main === '#7A7A7A' && formula === 'mono') continue;
    const { accent } = buildPalette(main, { formula });
    assert.ok(hexToOklch(accent).C >= 0.04, `${main} ${formula} ${accent}`);
  }
});

test('randomMain gives usable brand colors', () => {
  for (let i = 0; i < 300; i++) {
    const { L, C } = hexToOklch(randomMain());
    assert.ok(L > 0.28 && L < 0.77 && C > 0.03);
  }
});
