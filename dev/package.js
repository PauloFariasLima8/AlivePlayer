/*
 * Empacota a extensão em AlivePlayer-<versão>.zip, incluindo apenas os
 * arquivos necessários para instalar: sem dev/, tests/, .git, node_modules
 * ou zips antigos.
 *
 * Gera o ZIP sem dependências externas (zlib + CRC32 próprios), para manter
 * o projeto instalável apenas com Node.js 18+.
 *
 * Uso: npm run package
 */
"use strict";

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const ROOT = path.resolve(__dirname, "..");
const EXCLUDED_DIRS = new Set(["dev", "tests", "node_modules", ".git", ".freebuff", "arquivos"]);
const EXCLUDED_FILE = /(^|\/)\.[^/]+$|\.zip$/i;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index++) {
    let value = index;
    for (let step = 0; step < 8; step++) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let index = 0; index < buffer.length; index++) {
    crc = CRC_TABLE[(crc ^ buffer[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const year = Math.max(date.getFullYear(), 1980);
  const time =
    (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

function collectFiles(directory, prefix = "", files = []) {
  const entries = fs.readdirSync(directory, { withFileTypes: true });

  for (const entry of entries) {
    const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (EXCLUDED_FILE.test(relativePath)) continue;

    if (entry.isDirectory()) {
      if (!prefix && EXCLUDED_DIRS.has(entry.name)) continue;
      collectFiles(path.join(directory, entry.name), relativePath, files);
      continue;
    }

    if (entry.isFile()) files.push(relativePath);
  }

  return files;
}

function localHeader(name, crc, compressedSize, size, method, { time, day }) {
  const buffer = Buffer.alloc(30);
  buffer.writeUInt32LE(0x04034b50, 0);
  buffer.writeUInt16LE(20, 4);
  buffer.writeUInt16LE(0x0800, 6); // nomes em UTF-8
  buffer.writeUInt16LE(method, 8);
  buffer.writeUInt16LE(time, 10);
  buffer.writeUInt16LE(day, 12);
  buffer.writeUInt32LE(crc, 14);
  buffer.writeUInt32LE(compressedSize, 18);
  buffer.writeUInt32LE(size, 22);
  buffer.writeUInt16LE(Buffer.byteLength(name), 26);
  buffer.writeUInt16LE(0, 28);
  return buffer;
}

function centralHeader(name, crc, compressedSize, size, method, stamp, offset) {
  const buffer = Buffer.alloc(46);
  buffer.writeUInt32LE(0x02014b50, 0);
  buffer.writeUInt16LE(20, 4);
  buffer.writeUInt16LE(20, 6);
  buffer.writeUInt16LE(0x0800, 8);
  buffer.writeUInt16LE(method, 10);
  buffer.writeUInt16LE(stamp.time, 12);
  buffer.writeUInt16LE(stamp.day, 14);
  buffer.writeUInt32LE(crc, 16);
  buffer.writeUInt32LE(compressedSize, 20);
  buffer.writeUInt32LE(size, 24);
  buffer.writeUInt16LE(Buffer.byteLength(name), 28);
  buffer.writeUInt16LE(0, 30);
  buffer.writeUInt16LE(0, 32);
  buffer.writeUInt16LE(0, 34);
  buffer.writeUInt16LE(0, 36);
  buffer.writeUInt32LE(0, 38);
  buffer.writeUInt32LE(offset, 42);
  return buffer;
}

function endOfCentralDirectory(count, size, offset) {
  const buffer = Buffer.alloc(22);
  buffer.writeUInt32LE(0x06054b50, 0);
  buffer.writeUInt16LE(0, 4);
  buffer.writeUInt16LE(0, 6);
  buffer.writeUInt16LE(count, 8);
  buffer.writeUInt16LE(count, 10);
  buffer.writeUInt32LE(size, 12);
  buffer.writeUInt32LE(offset, 16);
  buffer.writeUInt16LE(0, 20);
  return buffer;
}

function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8"));
  const version = String(manifest.version || "0.0.0");
  const output = path.join(ROOT, `AlivePlayer-${version}.zip`);

  const files = collectFiles(ROOT).sort();
  if (!files.includes("manifest.json")) {
    throw new Error("manifest.json não encontrado na raiz do projeto.");
  }

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const file of files) {
    const absolute = path.join(ROOT, file);
    const data = fs.readFileSync(absolute);
    const stats = fs.statSync(absolute);
    const stamp = dosDateTime(stats.mtime);
    const deflated = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const payload = useDeflate ? deflated : data;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(data);

    const name = Buffer.from(file, "utf8");

    localParts.push(
      localHeader(file, crc, payload.length, data.length, method, stamp),
      name,
      payload
    );
    centralParts.push(
      centralHeader(file, crc, payload.length, data.length, method, stamp, offset),
      name
    );

    offset += 30 + Buffer.byteLength(file) + payload.length;
  }

  const directory = Buffer.concat(centralParts);
  const archive = Buffer.concat([
    ...localParts,
    directory,
    endOfCentralDirectory(files.length, directory.length, offset)
  ]);

  fs.writeFileSync(output, archive);

  const size = (archive.length / 1024).toFixed(0);
  console.log(`${path.basename(output)} · ${files.length} arquivos · ${size} KB`);
  for (const file of files) console.log(`  ${file}`);
}

try {
  main();
} catch (error) {
  console.error(`Falha ao empacotar: ${error?.message || error}`);
  process.exitCode = 1;
}
