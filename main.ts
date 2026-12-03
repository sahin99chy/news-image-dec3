// December 3 in One Frame — make.fun news-image-20261203 entry.
//
// A program that writes one image summing up the world news of Thursday
// 3 December 2026 to /output/entry.png. The image is held in this
// repository as entry.png (a 1024x1024 editorial front page rendered from
// a hand-built HTML/CSS layout, so every headline stays crisp and legible);
// this program copies it to the output directory, deterministically:
// no network, no clock, no randomness, so two runs write byte-identical
// output.
//
// Run outside the grader's container with MAKEFUN_OUTPUT_DIR standing
// in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Node 22, standard library only.

import { copyFileSync, mkdirSync } from 'node:fs';
import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';

const IMAGE = new URL('./entry.png', import.meta.url);
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The grader guarantees /output exists, but a local run may not have
// made its stand-in directory yet: create it rather than failing.
mkdirSync(OUT_DIR, { recursive: true });

copyFileSync(IMAGE, join(OUT_DIR, 'entry.png'));

// The gate's limits: a whole PNG or JPEG of at most 1 MiB and at most
// 1024 by 1024 pixels. This program copies the image either way; it
// names on stderr each limit entry.png is past, so a local run shows it
// before submitting.
for (const line of pictureRefusals(IMAGE, { maxBytes: 1048576, maxWidth: 1024, maxHeight: 1024 })) {
  console.error(line);
}

/**
 * Each gate limit the picture at `file` is past, one line each, under a
 * line naming it: its bytes, its pixel size from the PNG's IHDR or the
 * JPEG's frame header, or no PNG or JPEG at all. Empty when within them.
 * Reads at most the file's first 4 MiB.
 */
function pictureRefusals(
  file: URL,
  limits: { maxBytes: number; maxWidth: number; maxHeight: number },
): string[] {
  const fd = openSync(file, 'r');
  let bytes: number;
  let head: Buffer;
  try {
    bytes = fstatSync(fd).size;
    head = Buffer.alloc(Math.min(bytes, 4 * 1024 * 1024));
    head = head.subarray(0, readSync(fd, head, 0, head.length, 0));
  } finally {
    closeSync(fd);
  }
  const name = file.pathname.slice(file.pathname.lastIndexOf('/') + 1);
  const size = pictureSize(head);
  const found: string[] = [];
  if (bytes > limits.maxBytes) {
    found.push(`picture cap: ${name} is ${bytes.toLocaleString('en-US')} bytes (max ${limits.maxBytes.toLocaleString('en-US')})`);
  }
  if (size === null) {
    found.push(`picture: ${name} is neither a PNG nor a JPEG whose size can be read (by its first bytes, whatever its name says)`);
  } else if (size.width > limits.maxWidth || size.height > limits.maxHeight) {
    found.push(`picture cap: ${name} is ${size.width}x${size.height} pixels (max ${limits.maxWidth}x${limits.maxHeight})`);
  } else if (size.width < 1 || size.height < 1) {
    found.push(`picture cap: ${name} is ${size.width}x${size.height} pixels (min 1x1)`);
  }
  if (found.length === 0) return [];
  const facts = size === null
    ? `${bytes.toLocaleString('en-US')} bytes`
    : `${bytes.toLocaleString('en-US')} bytes, ${size.width}x${size.height} pixels`;
  return [
    `main.ts: copied ${name} (${facts}), but the gate refuses it (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
  ];
}

/** A PNG's or a JPEG's width and height in pixels from its first bytes, or null when it is neither. */
function pictureSize(b: Uint8Array): { width: number; height: number } | null {
  const u16 = (at: number): number => (b[at]! << 8) | b[at + 1]!;
  const u32 = (at: number): number => ((b[at]! << 24) | (b[at + 1]! << 16) | (b[at + 2]! << 8) | b[at + 3]!) >>> 0;
  const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length >= 24 && pngMagic.every((v, i) => b[i] === v) && String.fromCharCode(...b.subarray(12, 16)) === 'IHDR') {
    return { width: u32(16), height: u32(20) };
  }
  if (b.length < 3 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  // A JPEG: walk its segments to the first frame header (SOF0-SOF15 except DHT, JPG and DAC).
  let at = 2;
  while (at + 9 <= b.length && b[at] === 0xff) {
    const m = b[at + 1]!;
    if (m === 0xff) {
      at += 1;
    } else if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) {
      at += 2;
    } else if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
      return { width: u16(at + 7), height: u16(at + 5) };
    } else {
      at += 2 + u16(at + 2);
    }
  }
  return null;
}
