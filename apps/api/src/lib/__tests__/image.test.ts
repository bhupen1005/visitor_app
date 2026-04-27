import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { normalizePhoto, PHOTO_MAX_DIMENSION } from '../image.js';

async function makeFixture(width: number, height: number, format: 'png' | 'jpeg' = 'png') {
  return sharp({
    create: { width, height, channels: 3, background: { r: 100, g: 150, b: 200 } },
  })[format]()
    .toBuffer();
}

describe('normalizePhoto', () => {
  it('downsizes images larger than the max dimension', async () => {
    const big = await makeFixture(2400, 1800);
    const out = await normalizePhoto(big);
    const meta = await sharp(out).metadata();
    expect(meta.width).toBeLessThanOrEqual(PHOTO_MAX_DIMENSION);
    expect(meta.height).toBeLessThanOrEqual(PHOTO_MAX_DIMENSION);
    expect(meta.format).toBe('jpeg');
  });

  it('does not enlarge small images', async () => {
    const small = await makeFixture(200, 150);
    const out = await normalizePhoto(small);
    const meta = await sharp(out).metadata();
    expect(meta.width).toBe(200);
    expect(meta.height).toBe(150);
  });

  it('throws on invalid input', async () => {
    await expect(normalizePhoto(Buffer.from('not an image'))).rejects.toThrow();
  });
});
