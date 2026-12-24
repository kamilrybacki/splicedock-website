import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RECORDINGS } from '../../src/data/recordings';

const file = (name: string) => readFileSync(new URL(`../../public/demos/${name}`, import.meta.url));

describe.each(RECORDINGS)('$id', ({ id, width, height, seconds }) => {
  const video = file(`${id}.mp4`);

  it('is as long and as large as the page says', () => {
    // Movie header: time units per second, then the length in those units.
    const header = video.indexOf('mvhd') + 16;
    expect(Math.abs(video.readUInt32BE(header + 4) / video.readUInt32BE(header) - seconds)).toBeLessThan(1);
    // Sample description of an H.264 track: width and height follow 24 bytes after the name.
    const frame = video.indexOf('avc1', video.indexOf('stsd')) + 28;
    expect([video.readUInt16BE(frame), video.readUInt16BE(frame + 2)]).toEqual([width, height]);
  });

  it('starts playing before it is fully loaded', () => {
    expect(video.indexOf('moov')).toBeLessThan(video.indexOf('mdat'));
  });

  it('has no sound, so it needs no captions', () => {
    expect(video.includes('soun')).toBe(false);
  });

  it('is small enough for a phone', () => {
    expect(video.length).toBeLessThan(3_000_000);
    expect(file(`${id}.webp`).length).toBeLessThan(100_000);
  });
});
