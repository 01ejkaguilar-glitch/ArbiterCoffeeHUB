import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(FRONTEND_DIR, 'dist');
const OTA_DIR = path.join(DIST_DIR, 'ota');
const BUNDLES_DIR = path.join(OTA_DIR, 'bundles');

const EXCLUDED_NAMES = new Set(['.htaccess', 'home.html', 'sw-v2.js']);

function shouldExclude(relPosix) {
  if (relPosix === 'ota' || relPosix.startsWith('ota/')) return true;
  if (relPosix === 'downloads' || relPosix.startsWith('downloads/')) return true;
  const base = path.posix.basename(relPosix);
  if (EXCLUDED_NAMES.has(base)) return true;
  if (/^workbox-[A-Za-z0-9_-]+\.js$/.test(base)) return true;
  return false;
}

function collectFiles(dir, baseDir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const relPosix = path.relative(baseDir, full).split(path.sep).join('/');
    if (shouldExclude(relPosix)) continue;
    if (entry.isDirectory()) {
      collectFiles(full, baseDir, out);
    } else if (entry.isFile()) {
      out.push({ full, relPosix });
    }
  }
  return out;
}

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** Builds a standards-compliant Deflate ZIP archive with POSIX forward-slash paths. */
function buildZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  const dosTime = 0;
  const dosDate = ((2026 - 1980) << 9) | (1 << 5) | 1;

  for (const file of files) {
    const nameBuf = Buffer.from(file.relPosix, 'utf8');
    const raw = fs.readFileSync(file.full);
    const checksum = crc32(raw);
    const compressed = zlib.deflateRawSync(raw, { level: 6 });
    const useStore = compressed.length >= raw.length;
    const data = useStore ? raw : compressed;
    const method = useStore ? 0 : 8;

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + data.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

function defaultVersion() {
  const pkg = JSON.parse(fs.readFileSync(path.join(FRONTEND_DIR, 'package.json'), 'utf8'));
  const now = new Date();
  const stamp = [
    now.getUTCFullYear(),
    String(now.getUTCMonth() + 1).padStart(2, '0'),
    String(now.getUTCDate()).padStart(2, '0'),
    String(now.getUTCHours()).padStart(2, '0'),
    String(now.getUTCMinutes()).padStart(2, '0'),
  ].join('');
  let sha = '';
  try {
    sha = execSync('git rev-parse --short=7 HEAD', { cwd: FRONTEND_DIR, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    sha = '';
  }
  return sha ? `${pkg.version}-${stamp}-${sha}` : `${pkg.version}-${stamp}`;
}

if (!fs.existsSync(DIST_DIR)) {
  console.error(`ERROR: ${DIST_DIR} does not exist. Run "npm run build" first.`);
  process.exit(1);
}

const version = (process.env.OTA_VERSION || '').trim() || defaultVersion();
const publicBase = (process.env.OTA_PUBLIC_BASE_URL || 'https://arbitercoffeeshop.com/ota').replace(/\/+$/, '');
const minNativeVersion = (process.env.OTA_MIN_NATIVE_VERSION || '1.0.0').trim();
const mandatory = String(process.env.OTA_MANDATORY || 'false').toLowerCase() === 'true';
const notes = (process.env.OTA_NOTES || '').trim() || undefined;

fs.rmSync(OTA_DIR, { recursive: true, force: true });
fs.mkdirSync(BUNDLES_DIR, { recursive: true });

const files = collectFiles(DIST_DIR, DIST_DIR).sort((a, b) => a.relPosix.localeCompare(b.relPosix));
if (files.length === 0) {
  console.error('ERROR: No distributable files found in dist/.');
  process.exit(1);
}

const zipBuffer = buildZip(files);
const zipFileName = `${version}.zip`;
const zipPath = path.join(BUNDLES_DIR, zipFileName);
fs.writeFileSync(zipPath, zipBuffer);

const sha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');

const manifest = {
  version,
  url: `${publicBase}/bundles/${zipFileName}`,
  sha256,
  minNativeVersion,
  mandatory,
  releasedAt: new Date().toISOString(),
  ...(notes ? { notes } : {}),
};

fs.writeFileSync(path.join(OTA_DIR, 'latest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

console.log(
  `OTA package created: ${zipPath} (${files.length} files, ${(zipBuffer.length / 1024 / 1024).toFixed(2)} MiB, sha256=${sha256.slice(0, 12)}...)`,
);
console.log(`OTA manifest written: ${path.join(OTA_DIR, 'latest.json')} -> ${manifest.url}`);
