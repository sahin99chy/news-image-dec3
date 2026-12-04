// 3 December 2026 in One Frame — make.fun news-image-20261203 entry (v4).
//
// A program that writes one image summing up the world news of Thursday
// 3 December 2026 to /output/entry.png. The image is held in this
// repository as entry.png (a 1024x1024 editorial front page: 48 stories
// across 13 regions, a day timeline, 20 drawn scenes, rendered from a
// hand-built HTML/CSS layout, so every headline stays crisp and legible);
// this program copies it to the output directory, deterministically:
// no network, no clock, no randomness, so two runs write byte-identical
// output.
//
// v4 is a cleanliness polish of v3, same 48 stories and facts: framed
// scenes, aligned brief columns, balanced medium headlines.
//
// Run outside the grader's container with MAKEFUN_OUTPUT_DIR standing
// in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Node 22, standard library only.

import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENTRY = new URL('./entry.png', import.meta.url);
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's limits for the picture: a whole PNG or JPEG of at most
// 1 MiB and at most 1024 by 1024 pixels.
const MAX_BYTES = 1_048_576;
const MAX_SIDE = 1024;

// The grader guarantees /output exists, but a local run may not have
// made its stand-in directory yet: create it rather than failing.
mkdirSync(OUT_DIR, { recursive: true });

const bytes = readFileSync(ENTRY);
const size = imageSize(bytes);
const problems = gateProblems(bytes.length, size);
if (problems.length > 0) {
  for (const problem of problems) console.error(`main.ts: ${problem}`);
  process.exit(1);
}

copyFileSync(ENTRY, join(OUT_DIR, 'entry.png'));

/**
 * Every way the picture at hand breaks the gate's limits, one line each,
 * or an empty list when it is within them. The pixel size comes from the
 * PNG's IHDR chunk or the JPEG's frame header; anything else is refused
 * as unreadable.
 */
function gateProblems(byteCount: number, size: { width: number; height: number } | null): string[] {
  const name = 'entry.png';
  const problems: string[] = [];
  if (byteCount > MAX_BYTES) {
    problems.push(`${name} is ${byteCount.toLocaleString('en-US')} bytes (max ${MAX_BYTES.toLocaleString('en-US')})`);
  }
  if (size === null) {
    problems.push(`${name} is neither a PNG nor a JPEG whose pixel size can be read`);
  } else if (size.width > MAX_SIDE || size.height > MAX_SIDE) {
    problems.push(`${name} is ${size.width}x${size.height} pixels (max ${MAX_SIDE}x${MAX_SIDE})`);
  } else if (size.width < 1 || size.height < 1) {
    problems.push(`${name} is ${size.width}x${size.height} pixels (min 1x1)`);
  }
  return problems;
}

/** A PNG's or a JPEG's width and height in pixels from its first bytes, or null when it is neither. */
function imageSize(b: Uint8Array): { width: number; height: number } | null {
  const be16 = (at: number): number => (b[at]! << 8) | b[at + 1]!;
  const be32 = (at: number): number => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 24 && pngMagic.every((v, i) => b[i] === v) && be32(8) === 13 && String.fromCharCode(...b.subarray(12, 16)) === 'IHDR') {
    return { width: be32(16), height: be32(20) };
  }
  if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  // A JPEG: walk its segments to the first frame header (SOF0-SOF15 except DHT, JPG and DAC).
  let at = 2;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const marker = b[at + 1]!;
    if (marker === 0xff) {
      at += 1;
    } else if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      at += 2;
    } else if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { width: be16(at + 7), height: be16(at + 5) };
    } else {
      at += 2 + be16(at + 2);
    }
  }
  return null;
}
