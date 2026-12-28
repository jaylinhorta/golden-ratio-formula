import test from 'node:test';
import assert from 'node:assert/strict';
import { FORMULAS, GOLDEN_ANGLE, MOODS, PROPORTIONS, buildPalette, contrast, distance, hexToOklch, normalizeHex, oklchToHex, randomMain, textOn } from '../src/terna.js';

// Every formula, mood and target over a spread of the RGB cube, plus black, white and gray.
const steps = ['00', '55', '7A', 'AA', 'FF'];
const mains = steps.flatMap(r => steps.flatMap(g => steps.map(b => `#${r}${g}${b}`)));
/** @param {(p: any, info: any) => void} check */
function everyPalette(check) {
  for (const main of mains) for (const formula of Object.keys(FORMULAS)) for (const mood of Object.keys(MOODS)) for (const target of [3, 4.5]) {
    check(buildPalette(main, { formula, mood, target }), { main, formula, mood, target });
  }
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
