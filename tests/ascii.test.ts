import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { BAYER_4X4, bayerThreshold, ditherIndex } from '../lib/ascii/bayer';
import { clamp01, flowField } from '../lib/ascii/field';
import {
  buildSloganMask,
  getSloganLines,
  MASK_ALPHA_THRESHOLD,
} from '../lib/ascii/mask';
import {
  BG_RAMP,
  BRIGHT_RAMP,
  DIM_RAMP,
  MASK_RAMP,
  pickMaskChar,
} from '../lib/ascii/ramp';

describe('ASCII footer pure functions', () => {
  it('defines a valid 4x4 Bayer matrix containing 0..15 exactly once', () => {
    assert.equal(BAYER_4X4.length, 4);
    for (const row of BAYER_4X4) {
      assert.equal(row.length, 4);
    }

    const flat = BAYER_4X4.flat().slice().sort((a, b) => a - b);
    assert.deepEqual(flat, [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);

    // Wraps negative and >= 4 coordinates cleanly
    assert.equal(bayerThreshold(4, 4), BAYER_4X4[0][0]);
    assert.equal(bayerThreshold(-1, -1), BAYER_4X4[3][3]);
  });

  it('keeps flowField output strictly within [0, 1] across coordinates and times', () => {
    assert.equal(clamp01(-0.5), 0);
    assert.equal(clamp01(1.5), 1);
    assert.equal(clamp01(0.42), 0.42);

    const times = [0, 0.5, 1.25, 10, 123.456];
    for (const t of times) {
      for (let row = 0; row < 25; row++) {
        for (let col = 0; col < 100; col += 3) {
          const v = flowField(col, row, t);
          assert.ok(v >= 0);
          assert.ok(v <= 1);
          assert.ok(Number.isFinite(v));
        }
      }
    }
  });

  it('keeps ditherIndex within [0, rampLength - 1] for boundary and intermediate values', () => {
    const values = [-0.5, 0, 0.001, 0.25, 0.5, 0.75, 0.999, 1, 1.5];
    for (const ramp of [BG_RAMP, MASK_RAMP]) {
      for (const v of values) {
        for (let row = 0; row < 4; row++) {
          for (let col = 0; col < 4; col++) {
            const idx = ditherIndex(v, col, row, ramp.length);
            assert.ok(Number.isInteger(idx));
            assert.ok(idx >= 0);
            assert.ok(idx < ramp.length);
          }
        }
      }
    }
  });

  it('builds a mask from RGBA pixels using alpha > 128 and splits narrow viewports', () => {
    assert.deepEqual(getSloganLines(390), ['made in', 'shadows']);
    assert.deepEqual(getSloganLines(599), ['made in', 'shadows']);
    assert.deepEqual(getSloganLines(600), ['made in shadows']);
    assert.deepEqual(getSloganLines(1200), ['made in shadows']);

    // 3 cols x 2 rows = 6 pixels * 4 RGBA bytes
    const pixels = new Uint8ClampedArray([
      // row 0
      0, 0, 0, 0,                           // (0,0) alpha 0 -> 0
      255, 255, 255, MASK_ALPHA_THRESHOLD,  // (1,0) alpha 128 (not > 128) -> 0
      255, 255, 255, 129,                   // (2,0) alpha 129 -> 1
      // row 1
      255, 255, 255, 255,                   // (0,1) alpha 255 -> 1
      10, 20, 30, 50,                       // (1,1) alpha 50 -> 0
      255, 255, 255, 200,                   // (2,1) alpha 200 -> 1
    ]);

    const mask = buildSloganMask(pixels, 3, 2);
    assert.deepEqual(Array.from(mask), [0, 0, 1, 1, 0, 1]);
  });

  it('picks dim chars at rest, bright chars at peak, and steps down through intermediate chars', () => {
    assert.equal(DIM_RAMP, '-=+*');
    assert.equal(BRIGHT_RAMP, '@#%&');

    const atRest = pickMaskChar(0, 0.5, 2, 1, 0);
    assert.ok(DIM_RAMP.includes(atRest));

    const atPeak = pickMaskChar(0.9, 0.5, 2, 1, 0);
    assert.ok(BRIGHT_RAMP.includes(atPeak));

    assert.equal(pickMaskChar(0.65, 0.5, 2, 1, 0), '*');
    assert.equal(pickMaskChar(0.45, 0.5, 2, 1, 0), '+');
    assert.equal(pickMaskChar(0.28, 0.5, 2, 1, 0), '=');
    assert.equal(pickMaskChar(0.1, 0.5, 2, 1, 0), '-');
  });
});
