import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  expect(buf.subarray(0, 8).equals(PNG_SIGNATURE), `${filePath} must be a valid PNG`).toBe(true);
  expect(buf.subarray(12, 16).toString('ascii'), `${filePath} must start with IHDR`).toBe('IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe('PWA manifest icons', () => {
  const iconsDir = path.resolve(__dirname, '../../public/icons');
  const manifestSizes = [72, 96, 144, 192, 384, 512] as const;

  it.each(manifestSizes)('logo%d.png has exact %dx%d pixel dimensions', (size) => {
    const filePath = path.join(iconsDir, `logo${size}.png`);
    expect(fs.existsSync(filePath), `${filePath} must exist`).toBe(true);
    expect(readPngDimensions(filePath)).toEqual({ width: size, height: size });
  });
});
