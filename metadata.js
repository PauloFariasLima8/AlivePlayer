/*
 * Leitor de metadados de mídia sem dependências externas.
 *
 * Suporte:
 *  - MP3: ID3v2.2, ID3v2.3 e ID3v2.4 (título, artista, álbum, capa e letra)
 *  - M4A/MP4/M4V: átomos ©nam, ©ART, aART, ©alb, covr e ©lyr
 *  - FLAC: Vorbis comments (incluindo LYRICS) e blocos de imagem
 *  - OGG/Opus/OGV: Vorbis comments e METADATA_BLOCK_PICTURE
 *  - WAV: chunks LIST/INFO e chunk ID3
 *
 * O parser nunca lança: em caso de arquivo inválido ou formato não
 * reconhecido, retorna null e o chamador usa o nome do arquivo.
 */
(function (root) {
  "use strict";

  const MAX_ARTWORK_BYTES = 10 * 1024 * 1024;
  const MAX_PICTURE_BASE64 = 16 * 1024 * 1024;
  const MAX_OGG_PACKET = 24 * 1024 * 1024;
  const MAX_LYRICS_CHARS = 200000;

  const latin1 = new TextDecoder("iso-8859-1");
  const utf8 = new TextDecoder("utf-8", { fatal: true });
  const utf8Loose = new TextDecoder("utf-8");
  const utf16le = new TextDecoder("utf-16le");
  const utf16be = new TextDecoder("utf-16be");

  function bytesOf(input) {
    return input instanceof Uint8Array ? input : new Uint8Array(input);
  }

  function ascii(bytes, start, end) {
    return latin1.decode(bytes.subarray(start, end));
  }

  function readUint32BE(bytes, offset) {
    return (
      ((bytes[offset] << 24) >>> 0) +
      (bytes[offset + 1] << 16) +
      (bytes[offset + 2] << 8) +
      bytes[offset + 3]
    );
  }

  function readUint32LE(bytes, offset) {
    return (
      bytes[offset] +
      (bytes[offset + 1] << 8) +
      (bytes[offset + 2] << 16) +
      ((bytes[offset + 3] << 24) >>> 0)
    );
  }

  function readUint64BE(bytes, offset) {
    return readUint32BE(bytes, offset) * 0x100000000 + readUint32BE(bytes, offset + 4);
  }

  function readUint24BE(bytes, offset) {
    return (bytes[offset] << 16) | (bytes[offset + 1] << 8) | bytes[offset + 2];
  }

  function readUint24LE(bytes, offset) {
    return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
  }

  function decodeText(bytes, encoding) {
    if (!bytes || !bytes.length) return "";
    try {
      switch (encoding) {
        case 1: {
          if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return utf16be.decode(bytes);
          return utf16le.decode(bytes);
        }
        case 2:
          return utf16be.decode(bytes);
        case 3:
          return utf8Loose.decode(bytes);
        default:
          return latin1.decode(bytes);
      }
    } catch {
      return "";
    }
  }

  function cleanText(value) {
    return String(value || "")
      .replace(/\u0000+$/g, "")
      .split("\u0000")
      .map((part) => part.trim())
      .filter(Boolean)
      .join(", ")
      .trim();
  }

  function decodeBest(bytes) {
    if (!bytes || !bytes.length) return "";
    try {
      return utf8.decode(bytes).trim();
    } catch {
      return latin1.decode(bytes).trim();
    }
  }

  function sniffImage(bytes) {
    if (!bytes || !bytes.length) return "";
    if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
    if (
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return "image/png";
    }
    if (
      bytes.length >= 12 &&
      ascii(bytes, 0, 4) === "RIFF" &&
      ascii(bytes, 8, 12) === "WEBP"
    ) {
      return "image/webp";
    }
    if (ascii(bytes, 0, 3) === "GIF") return "image/gif";
    return "";
  }

  function pictureBlob(bytes, mime) {
    if (!bytes || !bytes.length || bytes.length > MAX_ARTWORK_BYTES) return null;
    let type = String(mime || "").toLowerCase();
    if (!type.startsWith("image/")) type = sniffImage(bytes);
    if (!type) type = "image/jpeg";
    try {
      return new Blob([bytes], { type });
    } catch {
      return null;
    }
  }

  function cleanLyrics(value) {
    return String(value || "")
      .replace(/\u0000+$/g, "")
      .replace(/\r\n?/g, "\n")
      .trim()
      .slice(0, MAX_LYRICS_CHARS);
  }

  function parseLyricsFrame(bytes, start, end) {
    if (end - start < 5) return "";
    const encoding = bytes[start];
    const wide = encoding === 1 || encoding === 2;
    let position = start + 4; // codificação + idioma

    const descriptionEnd = findNull(bytes, position, end, wide);
    if (descriptionEnd < 0) return "";
    position = descriptionEnd + (wide ? 2 : 1);
    if (position >= end) return "";

    return cleanLyrics(decodeText(bytes.subarray(position, end), encoding));
  }

  function createResult(fields) {
    const result = {};
    for (const key of ["title", "artist", "album"]) {
      const value = cleanText(fields[key]);
      if (value) result[key] = value;
    }
    if (fields.artwork) result.artwork = fields.artwork;
    const lyrics = cleanLyrics(fields.lyrics);
    if (lyrics) result.lyrics = lyrics;
    return Object.keys(result).length ? result : null;
  }

  function findNull(bytes, start, end, wide) {
    if (wide) {
      for (let index = start; index + 1 < end; index += 2) {
        if (bytes[index] === 0 && bytes[index + 1] === 0) return index;
      }
      return -1;
    }
    for (let index = start; index < end; index++) {
      if (bytes[index] === 0) return index;
    }
    return -1;
  }

  function frameText(bytes, start, end) {
    if (end <= start) return "";
    return cleanText(decodeText(bytes.subarray(start + 1, end), bytes[start]));
  }

  function parseApic(bytes, start, end) {
    if (end - start < 4) return null;
    const encoding = bytes[start];
    let position = start + 1;

    const mimeEnd = findNull(bytes, position, end, false);
    if (mimeEnd < 0) return null;
    const mime = decodeText(bytes.subarray(position, mimeEnd), 0);
    position = mimeEnd + 1;

    if (position >= end) return null;
    position++; // tipo da imagem (capa frontal, contracapa etc.)

    const wide = encoding === 1 || encoding === 2;
    const descriptionEnd = findNull(bytes, position, end, wide);
    if (descriptionEnd < 0) return null;
    position = descriptionEnd + (wide ? 2 : 1);

    if (position >= end) return null;
    return pictureBlob(bytes.subarray(position, end), mime);
  }

  function parsePicV22(bytes, start, end) {
    if (end - start < 5) return null;
    const encoding = bytes[start];
    const format = ascii(bytes, start + 1, start + 4).toUpperCase();
    let position = start + 5; // formato (3) + tipo de imagem (1)

    const wide = encoding === 1 || encoding === 2;
    const descriptionEnd = findNull(bytes, position, end, wide);
    if (descriptionEnd < 0) return null;
    position = descriptionEnd + (wide ? 2 : 1);

    const mime = format === "PNG" ? "image/png" : format === "GIF" ? "image/gif" : "image/jpeg";
    return pictureBlob(bytes.subarray(position, end), mime);
  }

  function id3SyncSafe(bytes, offset) {
    return (
      ((bytes[offset] & 0x7f) << 21) |
      ((bytes[offset + 1] & 0x7f) << 14) |
      ((bytes[offset + 2] & 0x7f) << 7) |
      (bytes[offset + 3] & 0x7f)
    );
  }

  function parseId3(buffer) {
    const bytes = bytesOf(buffer);
    if (
      bytes.length < 10 ||
      bytes[0] !== 0x49 ||
      bytes[1] !== 0x44 ||
      bytes[2] !== 0x33
    ) {
      return null;
    }

    const version = bytes[3];
    if (version < 2 || version > 4) return null;

    const flags = bytes[5];
    const tagSize = id3SyncSafe(bytes, 6);
    const tagEnd = Math.min(bytes.length, 10 + tagSize);
    let offset = 10;

    if (flags & 0x40 && offset + 4 <= tagEnd) {
      if (version === 4) {
        const extended = id3SyncSafe(bytes, offset);
        offset += Math.max(extended, 4);
      } else if (version === 3) {
        const extended = readUint32BE(bytes, offset);
        offset += 4 + extended;
      }
    }

    if (offset >= tagEnd) return null;

    const fields = {};

    if (version === 2) {
      let frames = 0;
      while (offset + 6 <= tagEnd && frames < 4096) {
        const id = ascii(bytes, offset, offset + 3);
        if (!/^[A-Z0-9]{3}$/.test(id)) break;

        const size = readUint24BE(bytes, offset + 3);
        const frameStart = offset + 6;
        const frameEnd = Math.min(frameStart + size, tagEnd);
        if (frameEnd <= frameStart) break;

        if (id === "TT2") fields.title = frameText(bytes, frameStart, frameEnd);
        else if (id === "TP1") fields.artist = frameText(bytes, frameStart, frameEnd);
        else if (id === "TAL") fields.album = frameText(bytes, frameStart, frameEnd);
        else if (id === "ULT" && !fields.lyrics) {
          fields.lyrics = parseLyricsFrame(bytes, frameStart, frameEnd);
        } else if (id === "PIC" && !fields.artwork) {
          fields.artwork = parsePicV22(bytes, frameStart, frameEnd);
        }

        offset = frameEnd;
        frames++;
      }
    } else {
      let frames = 0;
      while (offset + 10 <= tagEnd && frames < 4096) {
        const id = ascii(bytes, offset, offset + 4);
        if (!/^[A-Z0-9]{4}$/.test(id)) break;

        const size = version === 4 ? id3SyncSafe(bytes, offset + 4) : readUint32BE(bytes, offset + 4);
        const frameStart = offset + 10;
        const frameEnd = Math.min(frameStart + size, tagEnd);
        if (frameEnd <= frameStart) break;

        if (id === "TIT2") fields.title = frameText(bytes, frameStart, frameEnd);
        else if (id === "TPE1") fields.artist = frameText(bytes, frameStart, frameEnd);
        else if (id === "TALB") fields.album = frameText(bytes, frameStart, frameEnd);
        else if (id === "USLT" && !fields.lyrics) {
          fields.lyrics = parseLyricsFrame(bytes, frameStart, frameEnd);
        } else if (id === "APIC" && !fields.artwork) {
          fields.artwork = parseApic(bytes, frameStart, frameEnd);
        }

        offset = frameEnd;
        frames++;
      }
    }

    return createResult(fields);
  }

  function* boxes(bytes, start, end) {
    let offset = start;
    let count = 0;
    while (offset + 8 <= end && count < 10000) {
      count++;
      let size = readUint32BE(bytes, offset);
      const type = ascii(bytes, offset + 4, offset + 8);
      let header = 8;

      if (size === 1) {
        if (offset + 16 > end) break;
        size = readUint64BE(bytes, offset + 8);
        header = 16;
      } else if (size === 0) {
        size = end - offset;
      }

      if (size < header || offset + size > end) break;
      yield { type, start: offset, end: offset + size, dataStart: offset + header };
      offset += size;
    }
  }

  function findBox(bytes, start, end, target) {
    for (const box of boxes(bytes, start, end)) {
      if (box.type === target) return box;
    }
    return null;
  }

  function parseMp4(buffer) {
    const bytes = bytesOf(buffer);
    if (bytes.length < 12) return null;

    const moov = findBox(bytes, 0, bytes.length, "moov");
    if (!moov) return null;

    const udta = findBox(bytes, moov.dataStart, moov.end, "udta");
    let meta = udta ? findBox(bytes, udta.dataStart, udta.end, "meta") : null;
    if (!meta) meta = findBox(bytes, moov.dataStart, moov.end, "meta");
    if (!meta) return null;

    // O box "meta" começa com 4 bytes de versão/flags.
    const ilst = findBox(bytes, meta.dataStart + 4, meta.end, "ilst");
    if (!ilst) return null;

    const fields = {};

    for (const item of boxes(bytes, ilst.dataStart, ilst.end)) {
      if (
        item.type === "\u00a9nam" ||
        item.type === "\u00a9ART" ||
        item.type === "aART" ||
        item.type === "\u00a9alb" ||
        item.type === "\u00a9lyr" ||
        item.type === "covr"
      ) {
        const data = findBox(bytes, item.dataStart, item.end, "data");
        if (!data) continue;

        const valueStart = data.dataStart + 8;
        if (valueStart > data.end) continue;

        const dataType = readUint32BE(bytes, data.dataStart);
        const value = bytes.subarray(valueStart, data.end);

        if (item.type === "\u00a9nam") fields.title = decodeMp4Text(value, dataType);
        else if (item.type === "\u00a9ART") fields.artist = decodeMp4Text(value, dataType);
        else if (item.type === "aART" && !fields.artist) fields.artist = decodeMp4Text(value, dataType);
        else if (item.type === "\u00a9alb") fields.album = decodeMp4Text(value, dataType);
        else if (item.type === "\u00a9lyr" && !fields.lyrics) {
          fields.lyrics = decodeMp4Lyrics(value, dataType);
        } else if (item.type === "covr" && !fields.artwork) {
          const mime = dataType === 14 ? "image/png" : dataType === 13 ? "image/jpeg" : "";
          fields.artwork = pictureBlob(value, mime);
        }
      }
    }

    return createResult(fields);
  }

  function decodeMp4Text(bytes, dataType) {
    if (dataType === 2) return cleanText(decodeText(bytes, 2));
    return cleanText(decodeBest(bytes));
  }

  function decodeMp4Lyrics(bytes, dataType) {
    if (dataType === 2) return cleanLyrics(decodeText(bytes, 2));
    return cleanLyrics(decodeBest(bytes));
  }

  function applyVorbisComment(bytes, start, end, fields) {
    let position = start;
    if (position + 4 > end) return false;

    const vendorLength = readUint32LE(bytes, position);
    position += 4;
    if (vendorLength > end - position) return false;
    position += vendorLength;

    if (position + 4 > end) return false;
    const commentCount = readUint32LE(bytes, position);
    position += 4;

    let found = false;
    const limit = Math.min(commentCount, 4096);
    for (let index = 0; index < limit && position + 4 <= end; index++) {
      const length = readUint32LE(bytes, position);
      position += 4;
      if (length > end - position) break;

      const entry = decodeBest(bytes.subarray(position, position + length));
      position += length;

      const separator = entry.indexOf("=");
      if (separator <= 0) continue;

      const key = entry.slice(0, separator).toUpperCase();
      const value = entry.slice(separator + 1).trim();
      if (!value) continue;

      found = true;
      if (key === "TITLE") fields.title = value;
      else if (key === "ARTIST") {
        fields.artist = fields.artist ? `${fields.artist}, ${value}` : value;
      } else if (key === "ALBUM") fields.album = value;
      else if ((key === "LYRICS" || key === "UNSYNCEDLYRICS") && !fields.lyrics) {
        fields.lyrics = cleanLyrics(value);
      } else if (key === "METADATA_BLOCK_PICTURE" && !fields.artwork && value.length <= MAX_PICTURE_BASE64) {
        fields.artwork = parseBase64Picture(value);
      }
    }

    return found;
  }

  function parseBase64Picture(value) {
    try {
      if (typeof atob !== "function") return null;
      const binary = atob(value);
      if (binary.length > MAX_ARTWORK_BYTES * 2) return null;
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index++) {
        bytes[index] = binary.charCodeAt(index);
      }
      return parseFlacPicture(bytes, 0, bytes.length);
    } catch {
      return null;
    }
  }

  function parseFlacPicture(bytes, start, end) {
    let position = start;

    const readField = () => {
      if (position + 4 > end) throw new Error("invalid picture");
      const value = readUint32BE(bytes, position);
      position += 4;
      return value;
    };

    try {
      readField(); // tipo da imagem
      const mimeLength = readField();
      if (mimeLength > end - position) return null;
      const mime = ascii(bytes, position, position + mimeLength);
      position += mimeLength;

      const descriptionLength = readField();
      if (descriptionLength > end - position) return null;
      position += descriptionLength;

      readField(); // largura
      readField(); // altura
      readField(); // profundidade
      readField(); // cores

      const dataLength = readField();
      if (dataLength > end - position) return null;

      return pictureBlob(bytes.subarray(position, position + dataLength), mime);
    } catch {
      return null;
    }
  }

  function parseFlac(buffer) {
    const bytes = bytesOf(buffer);
    if (bytes.length < 8 || ascii(bytes, 0, 4) !== "fLaC") return null;

    let offset = 4;
    let last = false;
    let blocks = 0;
    const fields = {};

    while (!last && offset + 4 <= bytes.length && blocks < 128) {
      const header = bytes[offset];
      last = Boolean(header & 0x80);
      const type = header & 0x7f;
      const length = readUint24BE(bytes, offset + 1);
      const start = offset + 4;
      const end = Math.min(start + length, bytes.length);
      if (end < start || length > bytes.length - start) break;

      if (type === 4) applyVorbisComment(bytes, start, end, fields);
      else if (type === 6 && !fields.artwork) fields.artwork = parseFlacPicture(bytes, start, end);

      offset = end;
      blocks++;
    }

    return createResult(fields);
  }

  function assemblePacket(chunks, total) {
    const packet = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      packet.set(chunk, offset);
      offset += chunk.length;
    }
    return packet;
  }

  function parseOgg(buffer) {
    const bytes = bytesOf(buffer);
    if (bytes.length < 28 || ascii(bytes, 0, 4) !== "OggS") return null;

    let offset = 0;
    let pages = 0;
    let commentsParsed = false;
    let packetChunks = [];
    let packetTotal = 0;
    const fields = {};

    while (offset + 27 <= bytes.length && pages < 64 && !commentsParsed) {
      if (ascii(bytes, offset, offset + 4) !== "OggS") break;

      const segmentCount = bytes[offset + 26];
      const tableStart = offset + 27;
      const payloadStart = tableStart + segmentCount;
      if (payloadStart > bytes.length) break;

      let cursor = payloadStart;
      for (let index = 0; index < segmentCount; index++) {
        const length = bytes[tableStart + index];
        if (length > bytes.length - cursor) {
          cursor = bytes.length;
          break;
        }

        if (length > 0) {
          if (packetTotal + length > MAX_OGG_PACKET) {
            packetChunks = [];
            packetTotal = 0;
            cursor += length;
            continue;
          }
          packetChunks.push(bytes.subarray(cursor, cursor + length));
          packetTotal += length;
        }
        cursor += length;

        if (length < 255) {
          const packet = assemblePacket(packetChunks, packetTotal);
          packetChunks = [];
          packetTotal = 0;

          if (packet.length > 7 && packet[0] === 3 && ascii(packet, 1, 7) === "vorbis") {
            commentsParsed = applyVorbisComment(packet, 7, packet.length, fields);
          } else if (packet.length > 8 && ascii(packet, 0, 8) === "OpusTags") {
            commentsParsed = applyVorbisComment(packet, 8, packet.length, fields);
          }
        }
      }

      offset = cursor;
      pages++;
    }

    return createResult(fields);
  }

  function parseWav(buffer) {
    const bytes = bytesOf(buffer);
    if (bytes.length < 12 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 12) !== "WAVE") {
      return null;
    }

    let offset = 12;
    const fields = {};
    let chunks = 0;

    while (offset + 8 <= bytes.length && chunks < 4096) {
      chunks++;
      const id = ascii(bytes, offset, offset + 4);
      const size = readUint32LE(bytes, offset + 4);
      const start = offset + 8;
      if (size > bytes.length - start) break;
      const end = start + size;

      if (id === "LIST" && size >= 4 && ascii(bytes, start, start + 4) === "INFO") {
        let cursor = start + 4;
        while (cursor + 8 <= end) {
          const subId = ascii(bytes, cursor, cursor + 4);
          const subSize = readUint32LE(bytes, cursor + 4);
          const subStart = cursor + 8;
          if (subSize > end - subStart) break;
          const value = decodeBest(bytes.subarray(subStart, subStart + subSize)).replace(/\u0000+$/g, "").trim();

          if (value) {
            if (subId === "INAM") fields.title = value;
            else if (subId === "IART") fields.artist = value;
            else if (subId === "IPRD" || subId === "IALB") fields.album = value;
          }

          cursor = subStart + subSize + (subSize & 1);
        }
      } else if (id === "id3 " || id === "ID3 ") {
        const id3 = parseId3(bytes.subarray(start, end));
        if (id3) {
          if (!fields.title && id3.title) fields.title = id3.title;
          if (!fields.artist && id3.artist) fields.artist = id3.artist;
          if (!fields.album && id3.album) fields.album = id3.album;
          if (!fields.lyrics && id3.lyrics) fields.lyrics = id3.lyrics;
          if (!fields.artwork && id3.artwork) fields.artwork = id3.artwork;
        }
      }

      offset = end + (size & 1);
    }

    return createResult(fields);
  }

  function extensionOf(fileName) {
    const match = String(fileName || "").toLowerCase().match(/\.([a-z0-9]+)$/);
    return match ? match[1] : "";
  }

  function parse(fileName, buffer) {
    try {
      const bytes = bytesOf(buffer);
      if (!bytes.length) return null;

      if (ascii(bytes, 0, 3) === "ID3") return parseId3(bytes);
      if (ascii(bytes, 0, 4) === "fLaC") return parseFlac(bytes);
      if (bytes.length >= 12 && ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 12) === "WAVE") {
        return parseWav(bytes);
      }
      if (ascii(bytes, 0, 4) === "OggS") return parseOgg(bytes);
      if (bytes.length >= 12 && ascii(bytes, 4, 8) === "ftyp") return parseMp4(bytes);

      const extension = extensionOf(fileName);
      if (extension === "flac") return parseFlac(bytes);
      if (extension === "wav" || extension === "wave") return parseWav(bytes);
      if (extension === "ogg" || extension === "oga" || extension === "opus") return parseOgg(bytes);
      if (extension === "m4a" || extension === "mp4" || extension === "m4b") return parseMp4(bytes);
      if (extension === "mp3") return parseId3(bytes);
      return null;
    } catch {
      return null;
    }
  }

  const api = { parse };

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.AudioMetadata = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
