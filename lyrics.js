/*
 * Parser de letras para o AlivePlayer.
 *
 * Aceita texto simples e LRC com timestamps no formato [mm:ss.xx]. Também
 * entende múltiplos timestamps por linha, [offset:...] e tags de metadados
 * como [ar:...], [ti:...] e [al:...].
 */
(function (root) {
  "use strict";

  const TIMESTAMP = /^\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/;
  const METADATA_TAG = /^\[[a-z][a-z0-9_-]*:.*\]$/i;
  const MAX_LYRICS_CHARS = 200000;

  function clean(raw) {
    return String(raw || "")
      .replace(/\u0000+$/g, "")
      .replace(/\r\n?/g, "\n")
      .trim()
      .slice(0, MAX_LYRICS_CHARS);
  }

  function parse(raw) {
    const text = clean(raw);
    if (!text) return { synced: false, lines: [] };

    const offsetMatch = text.match(/^\s*\[offset:\s*([+-]?\d+)\s*\]\s*$/im);
    const offset = offsetMatch ? Number(offsetMatch[1]) / 1000 : 0;
    const timed = [];
    const plain = [];
    let hasTimed = false;

    for (const sourceLine of text.split("\n")) {
      const line = sourceLine.trim();
      if (!line) continue;

      const stamps = [];
      let rest = line;
      let match = TIMESTAMP.exec(rest);

      while (match) {
        const fraction = match[3] ? Number(match[3].padEnd(3, "0")) / 1000 : 0;
        stamps.push(Number(match[1]) * 60 + Number(match[2]) + fraction + offset);
        rest = rest.slice(match[0].length);
        match = TIMESTAMP.exec(rest);
      }

      if (stamps.length) {
        hasTimed = true;
        const content = rest.trim() || "♪";
        for (const time of stamps) {
          timed.push({
            time: Math.max(0, Math.round(time * 1000) / 1000),
            text: content
          });
        }
      } else if (!METADATA_TAG.test(line)) {
        plain.push(line);
      }
    }

    if (hasTimed) {
      timed.sort((first, second) => first.time - second.time);
      return { synced: true, lines: timed };
    }

    return {
      synced: false,
      lines: plain.map((line) => ({ time: null, text: line }))
    };
  }

  function findActive(lines, time) {
    if (!Array.isArray(lines) || !lines.length) return -1;

    let low = 0;
    let high = lines.length - 1;
    let result = -1;

    while (low <= high) {
      const middle = (low + high) >> 1;
      const lineTime = lines[middle]?.time;
      if (!Number.isFinite(lineTime) || lineTime > time) {
        high = middle - 1;
      } else {
        result = middle;
        low = middle + 1;
      }
    }

    return result;
  }

  function buildSearchUrl(title, artist) {
    const query = [artist, title, "letra", "lyrics"]
      .map((value) => String(value || "").trim())
      .filter(Boolean)
      .join(" ");
    return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
  }

  function buildTranslationUrl(text) {
    const params = new URLSearchParams({
      sl: "auto",
      tl: "pt",
      text: String(text || ""),
      op: "translate"
    });
    return `https://translate.google.com/?${params}`;
  }

  const api = { parse, findActive, buildSearchUrl, buildTranslationUrl, MAX_LYRICS_CHARS };

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.AudioLyrics = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
