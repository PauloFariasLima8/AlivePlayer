/*
 * Lógica pura do AlivePlayer.
 *
 * Reúne fila/aleatório, ordenação e busca, deduplicação por fingerprint e
 * validação de preferências. Não toca em DOM, IndexedDB ou chrome.* — por
 * isso pode ser testado no Node (tests/core.test.js) e reaproveitado pelo
 * player.js, que fica apenas com a orquestração e a interface.
 */
(function (root) {
  "use strict";

  const SORT_VALUES = new Set(["recent", "name-asc", "name-desc", "duration"]);
  const REPEAT_VALUES = new Set(["off", "all", "one"]);
  const RATE_VALUES = new Set([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]);
  const STREAM_QUALITY_VALUES = new Set(["auto", "1080", "720", "480", "360"]);
  const LYRICS_STYLES = new Set(["clean", "karaoke", "stage"]);
  const DEFAULT_SETTINGS = Object.freeze({
    resumePlayback: true,
    defaultRate: 1,
    streamQuality: "auto",
    confirmRemoval: true,
    reduceMotion: false,
    lyricsStyle: "karaoke"
  });
  const SHUFFLE_HISTORY_LIMIT = 100;

  /*
   * Acima deste tamanho o player não lê o arquivo inteiro: usa nome+tamanho
   * como fingerprint e lê apenas o cabeçalho para buscar metadados. Limita o
   * pico de memória da importação.
   */
  const MAX_HASH_BYTES = 24 * 1024 * 1024;

  const collator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

  function normalizeText(value) {
    return String(value || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }

  function formatTime(value) {
    if (!Number.isFinite(value) || value < 0) return "0:00";
    const total = Math.floor(value);
    const hours = Math.floor(total / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;

    if (hours > 0) {
      return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    }

    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  }

  function parseTrackName(fileName) {
    const base = String(fileName || "")
      .replace(/\.[^./\\]+$/, "")
      .replace(/^\d{1,3}[\s._-]+/, "")
      .trim();
    const parts = base.split(/\s+[-–—]\s+/);

    if (parts.length > 1) {
      const artist = parts.shift().trim();
      const title = parts.join(" - ").trim();
      if (artist && title) {
        return { artist, title };
      }
    }

    return {
      artist: "Artista desconhecido",
      title: base || fileName || "Mídia sem nome"
    };
  }

  function legacyFingerprint(fileName, size) {
    return `${fileName}:${size}`;
  }

  function sortTracks(tracks, sort) {
    const list = [...(tracks || [])];

    switch (sort) {
      case "name-asc":
        list.sort(
          (first, second) =>
            collator.compare(first.title, second.title) ||
            collator.compare(first.artist, second.artist)
        );
        break;
      case "name-desc":
        list.sort(
          (first, second) =>
            collator.compare(second.title, first.title) ||
            collator.compare(second.artist, first.artist)
        );
        break;
      case "duration":
        list.sort(
          (first, second) =>
            (first.duration || 0) - (second.duration || 0) ||
            collator.compare(first.title, second.title)
        );
        break;
      default:
        list.sort(
          (first, second) =>
            (second.addedAt || 0) - (first.addedAt || 0) ||
            collator.compare(first.title, second.title)
        );
        break;
    }

    return list;
  }

  function filterTracks(tracks, sort, searchTerm) {
    const sorted = sortTracks(tracks, sort);
    const query = normalizeText(String(searchTerm || "").trim());
    if (!query) return sorted;

    return sorted.filter((track) =>
      normalizeText(
        `${track.title} ${track.artist} ${track.album || ""} ${track.fileName || ""}`
      ).includes(query)
    );
  }

  /*
   * Índice de deduplicação: SHA-256 para arquivos inspecionados e
   * nome+tamanho para registros antigos ou maiores que o limite de leitura.
   * Itens grandes já importados com SHA-256 também entram pelo nome+tamanho,
   * para que reimportá-los não crie duplicatas.
   */
  function buildFingerprintIndex(tracks) {
    const seen = new Set();
    const legacySeen = new Set();

    for (const track of tracks || []) {
      if (track.fingerprint) seen.add(track.fingerprint);
      const usesLegacy =
        !track.fingerprint ||
        !track.fingerprint.startsWith("sha256:") ||
        (Number.isFinite(track.size) && track.size > MAX_HASH_BYTES);

      if (usesLegacy && track.fileName && Number.isFinite(track.size)) {
        legacySeen.add(legacyFingerprint(track.fileName, track.size));
      }
    }

    return { seen, legacySeen };
  }

  function sanitizeSettings(raw) {
    const source = raw && typeof raw === "object" ? raw : {};
    const rate = Number(source.defaultRate);

    return {
      resumePlayback:
        typeof source.resumePlayback === "boolean"
          ? source.resumePlayback
          : DEFAULT_SETTINGS.resumePlayback,
      defaultRate: RATE_VALUES.has(rate) ? rate : DEFAULT_SETTINGS.defaultRate,
      streamQuality: STREAM_QUALITY_VALUES.has(source.streamQuality)
        ? source.streamQuality
        : DEFAULT_SETTINGS.streamQuality,
      confirmRemoval:
        typeof source.confirmRemoval === "boolean"
          ? source.confirmRemoval
          : DEFAULT_SETTINGS.confirmRemoval,
      reduceMotion:
        typeof source.reduceMotion === "boolean"
          ? source.reduceMotion
          : DEFAULT_SETTINGS.reduceMotion,
      lyricsStyle: LYRICS_STYLES.has(source.lyricsStyle)
        ? source.lyricsStyle
        : DEFAULT_SETTINGS.lyricsStyle
    };
  }

  function createShuffleMemory() {
    return { bag: [], history: [] };
  }

  function resetShuffleMemory(memory) {
    if (!memory) return;
    memory.bag = [];
    memory.history = [];
  }

  function rememberShufflePosition(memory, currentId) {
    if (!memory || !currentId) return;
    memory.history.push(currentId);
    if (memory.history.length > SHUFFLE_HISTORY_LIMIT) memory.history.shift();
  }

  function refillShuffleBag(memory, queue, currentId) {
    memory.bag = queue.map((track) => track.id).filter((id) => id !== currentId);
  }

  function pickShuffleTrack(queue, currentId, memory) {
    const valid = new Set(queue.map((track) => track.id));
    memory.bag = memory.bag.filter((id) => valid.has(id) && id !== currentId);

    if (!memory.bag.length) refillShuffleBag(memory, queue, currentId);
    if (!memory.bag.length) return queue[0] || null;

    const index = Math.floor(Math.random() * memory.bag.length);
    const id = memory.bag.splice(index, 1)[0];
    return queue.find((track) => track.id === id) || null;
  }

  function pickShufflePrevious(queue, currentId, memory) {
    const valid = new Set(queue.map((track) => track.id));

    while (memory.history.length) {
      const id = memory.history.pop();
      if (!valid.has(id) || id === currentId) continue;
      const track = queue.find((item) => item.id === id);
      if (track) return track;
    }

    return null;
  }

  function getAdjacentTrack(
    queue,
    currentId,
    direction,
    { wrap = true, shuffle = false, memory = createShuffleMemory() } = {}
  ) {
    if (!Array.isArray(queue) || !queue.length) return null;
    if (queue.length === 1) return wrap ? queue[0] : null;

    if (shuffle) {
      if (direction < 0) {
        const previous = pickShufflePrevious(queue, currentId, memory);
        if (previous) return previous;

        const pool = queue.filter((track) => track.id !== currentId);
        return pool[Math.floor(Math.random() * pool.length)] || queue[0];
      }

      return pickShuffleTrack(queue, currentId, memory) || queue[0];
    }

    const index = queue.findIndex((track) => track.id === currentId);
    if (index === -1) return queue[0];
    const nextIndex = index + direction;

    if (nextIndex < 0) return wrap ? queue[queue.length - 1] : null;
    if (nextIndex >= queue.length) return wrap ? queue[0] : null;
    return queue[nextIndex];
  }

  const api = {
    SORT_VALUES,
    REPEAT_VALUES,
    RATE_VALUES,
    STREAM_QUALITY_VALUES,
    LYRICS_STYLES,
    DEFAULT_SETTINGS,
    SHUFFLE_HISTORY_LIMIT,
    MAX_HASH_BYTES,
    normalizeText,
    formatTime,
    parseTrackName,
    legacyFingerprint,
    sortTracks,
    filterTracks,
    buildFingerprintIndex,
    sanitizeSettings,
    createShuffleMemory,
    resetShuffleMemory,
    rememberShufflePosition,
    getAdjacentTrack
  };

  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.AlivePlayerCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
