const DB_NAME = "musicplay";
const DB_VERSION = 1;
const STORE = "tracks";
const STATE_KEY = "mp:state";
const PROGRESS_PREFIX = "mp:progress:";
const AUDIO_EXTENSIONS = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba|webm)$/i;
const VIDEO_EXTENSIONS = /\.(mp4|m4v|webm|ogv)$/i;
const SORT_VALUES = new Set(["recent", "name-asc", "name-desc", "duration"]);
const REPEAT_VALUES = new Set(["off", "all", "one"]);
const PROGRESS_SAVE_INTERVAL = 15000;
const MAX_INSPECT_BYTES = 180 * 1024 * 1024;
const collator = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

const $ = (id) => document.getElementById(id);

const els = {
  addFiles: $("addFiles"),
  addFolder: $("addFolder"),
  emptyAddFiles: $("emptyAddFiles"),
  emptyAddFolder: $("emptyAddFolder"),
  fileInput: $("fileInput"),
  folderInput: $("folderInput"),
  importStatus: $("importStatus"),
  importStatusText: $("importStatusText"),
  cancelImport: $("cancelImport"),
  searchInput: $("searchInput"),
  clearSearch: $("clearSearch"),
  clearSearchBtn: $("clearSearchBtn"),
  sortSelect: $("sortSelect"),
  libraryCount: $("libraryCount"),
  videoStage: $("videoStage"),
  videoPipBtn: $("videoPipBtn"),
  videoFullscreenBtn: $("videoFullscreenBtn"),
  emptyState: $("emptyState"),
  libraryBody: $("libraryBody"),
  trackList: $("trackList"),
  noResults: $("noResults"),
  noResultsText: $("noResultsText"),
  player: $("player"),
  nowKicker: $("nowKicker"),
  nowCover: $("nowCover"),
  nowTitle: $("nowTitle"),
  nowArtist: $("nowArtist"),
  shuffleBtn: $("shuffleBtn"),
  prevBtn: $("prevBtn"),
  playBtn: $("playBtn"),
  nextBtn: $("nextBtn"),
  repeatBtn: $("repeatBtn"),
  seek: $("seek"),
  currentTime: $("currentTime"),
  duration: $("duration"),
  volumeBtn: $("volumeBtn"),
  volumeIcon: $("volumeIcon"),
  volumeRange: $("volumeRange"),
  audio: $("audio"),
  toasts: $("toasts"),
  removeDialog: $("removeDialog"),
  removeDialogText: $("removeDialogText"),
  removeCancel: $("removeCancel"),
  removeConfirm: $("removeConfirm")
};

const audio = els.audio;

const state = {
  tracks: [],
  currentId: null,
  playing: false,
  repeat: "off",
  shuffle: false,
  volume: 0.8,
  muted: false,
  sort: "recent",
  importing: false
};

let savedState = {};
let searchTerm = "";
let searchTimer = 0;
let stateSaveTimer = 0;
let audioUrl = null;
let pendingResume = 0;
let announceResume = false;
let loadToken = 0;
let metadataReady = false;
let lastProgressSave = 0;
let discardProgressFor = null;
let lastAudibleVolume = 0.8;
let dragDepth = 0;
let pendingRemoval = null;
let dbPromise = null;
let importController = null;
let shuffleBag = [];
let shuffleHistory = [];

const artworkCache = new Map();
const coverUrlCache = new Map();

function openDatabase() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE)) {
        const store = database.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("addedAt", "addedAt");
      }
    };

    request.onsuccess = () => {
      const database = request.result;
      database.onversionchange = () => {
        database.close();
        dbPromise = null;
      };
      resolve(database);
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error("Falha ao abrir o banco local."));
    };
    request.onblocked = () => {
      dbPromise = null;
      reject(new Error("O banco local está bloqueado por outra aba."));
    };
  });

  return dbPromise;
}

async function getAllTracks() {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, "readonly");
    const request = transaction.objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
    transaction.onabort = () => reject(transaction.error || new Error("Leitura cancelada."));
  });
}

async function putTrack(track) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(track);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("Gravação cancelada."));
  });
}

async function deleteTrack(id) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).delete(id);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("Exclusão cancelada."));
  });
}

function detectMediaKind(type, fileName) {
  const mime = String(type || "").toLowerCase();
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  return VIDEO_EXTENSIONS.test(fileName || "") ? "video" : "audio";
}

function isMediaFile(file) {
  if (!file) return false;
  const type = (file.type || "").toLowerCase();
  if (type.startsWith("audio/") || type.startsWith("video/")) return true;
  const name = file.name || "";
  return AUDIO_EXTENSIONS.test(name) || VIDEO_EXTENSIONS.test(name);
}

function getTrackKind(track) {
  if (!track) return "audio";
  if (track.kind === "video" || track.kind === "audio") return track.kind;
  return detectMediaKind(track.type, track.fileName);
}

function isVideoTrack(track) {
  return getTrackKind(track) === "video";
}

function probeMedia(file, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve({ duration: null, hasVideo: false });
      return;
    }

    const url = URL.createObjectURL(file);
    const probe = document.createElement("video");
    let settled = false;
    let timer = 0;

    const finish = (duration, hasVideo = false) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      probe.removeAttribute("src");
      try {
        probe.load();
      } catch {
      }
      URL.revokeObjectURL(url);
      resolve({ duration, hasVideo });
    };

    const onAbort = () => finish(null);
    signal?.addEventListener("abort", onAbort, { once: true });

    timer = window.setTimeout(() => finish(null), 15000);
    probe.preload = "metadata";
    probe.muted = true;
    probe.addEventListener("loadedmetadata", () => {
      const duration = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : null;
      const hasVideo = probe.videoWidth > 0 && probe.videoHeight > 0;
      finish(duration, hasVideo);
    });
    probe.addEventListener("error", () => finish(null));
    probe.src = url;
  });
}

function captureVideoThumbnail(file, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve(null);
      return;
    }

    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    let settled = false;
    let drawing = false;
    let timer = 0;
    let fallbackTimer = 0;

    const cleanup = () => {
      window.clearTimeout(timer);
      window.clearTimeout(fallbackTimer);
      signal?.removeEventListener("abort", onAbort);
      video.removeAttribute("src");
      try {
        video.load();
      } catch {
      }
      URL.revokeObjectURL(url);
    };

    const finish = (blob) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(blob || null);
    };

    const draw = () => {
      if (settled || drawing) return;
      if (!video.videoWidth || !video.videoHeight) {
        finish(null);
        return;
      }
      drawing = true;

      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 512 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));

      try {
        const context = canvas.getContext("2d");
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => finish(blob), "image/jpeg", 0.82);
      } catch {
        finish(null);
      }
    };

    const onAbort = () => finish(null);
    signal?.addEventListener("abort", onAbort, { once: true });

    timer = window.setTimeout(() => finish(null), 6000);
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.addEventListener(
      "loadeddata",
      () => {
        if (settled) return;
        const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
        const target = duration
          ? Math.min(Math.max(duration * 0.15, 0.1), 1.5)
          : 0.1;

        if (Math.abs(video.currentTime - target) < 0.01) {
          draw();
          return;
        }

        video.addEventListener("seeked", draw, { once: true });
        try {
          video.currentTime = Math.min(target, Math.max(duration - 0.05, 0));
        } catch {
          draw();
        }
        fallbackTimer = window.setTimeout(draw, 1500);
      },
      { once: true }
    );
    video.addEventListener("error", () => finish(null), { once: true });
    video.src = url;
  });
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

function abortError() {
  const error = new Error("Importação cancelada.");
  error.name = "AbortError";
  return error;
}

async function sha256Hex(buffer) {
  const digest = await crypto.subtle.digest("SHA-256", buffer);
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0");
  return hex;
}

async function inspectFile(file, signal) {
  const result = {
    fingerprint: legacyFingerprint(file.name, file.size),
    metadata: null
  };

  if (file.size > MAX_INSPECT_BYTES) return result;

  let buffer;
  try {
    buffer = await file.arrayBuffer();
  } catch {
    return result;
  }

  if (signal?.aborted) throw abortError();

  if (typeof crypto !== "undefined" && crypto.subtle) {
    try {
      result.fingerprint = `sha256:${await sha256Hex(buffer)}`;
    } catch {
      result.fingerprint = legacyFingerprint(file.name, file.size);
    }
  }

  if (signal?.aborted) throw abortError();

  try {
    if (typeof AudioMetadata !== "undefined") {
      result.metadata = AudioMetadata.parse(file.name, buffer);
    }
  } catch {
    result.metadata = null;
  }

  return result;
}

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

function hashString(value) {
  let hash = 0;
  const text = String(value || "");
  for (let index = 0; index < text.length; index++) {
    hash = (hash * 31 + text.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

function trackHues(track) {
  const hash = hashString(`${track.title}${track.artist}`);
  return [hash % 360, (hash % 360 + 45 + (hash % 90)) % 360];
}

function initialOf(title) {
  const character = String(title || "?").trim().charAt(0);
  return character ? character.toUpperCase() : "♪";
}

function coverGradient(track) {
  const [first, second] = trackHues(track);
  return `linear-gradient(145deg, hsl(${first} 72% 55%), hsl(${second} 82% 42%))`;
}

function getCoverUrl(track) {
  if (!track || !track.artwork) return null;
  const cached = coverUrlCache.get(track.id);
  if (cached) return cached;

  try {
    const url = URL.createObjectURL(track.artwork);
    coverUrlCache.set(track.id, url);
    return url;
  } catch {
    return null;
  }
}

function releaseTrackArtwork(id) {
  artworkCache.delete(id);
  const url = coverUrlCache.get(id);
  if (url) {
    URL.revokeObjectURL(url);
    coverUrlCache.delete(id);
  }
}

function buildArtwork(track) {
  const coverUrl = getCoverUrl(track);
  if (coverUrl) return coverUrl;

  const cached = artworkCache.get(track.id);
  if (cached) return cached;

  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  const [first, second] = trackHues(track);
  const gradient = context.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, `hsl(${first}, 74%, 58%)`);
  gradient.addColorStop(1, `hsl(${second}, 82%, 42%)`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);

  context.globalAlpha = 0.16;
  context.fillStyle = "#ffffff";
  context.beginPath();
  context.arc(size * 0.84, size * 0.14, size * 0.34, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(size * 0.18, size * 0.9, size * 0.28, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 1;

  context.fillStyle = "rgba(255, 255, 255, 0.94)";
  context.font = "800 210px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(initialOf(track.title), size / 2, size / 2 + 8);

  const url = canvas.toDataURL("image/png");
  artworkCache.set(track.id, url);
  return url;
}

function icon(symbolId) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
  use.setAttribute("href", `#${symbolId}`);
  svg.append(use);
  return svg;
}

function currentTrack() {
  if (!state.currentId) return null;
  return state.tracks.find((track) => track.id === state.currentId) || null;
}

function getSortedTracks() {
  const tracks = [...state.tracks];

  switch (state.sort) {
    case "name-asc":
      tracks.sort((first, second) => collator.compare(first.title, second.title) || collator.compare(first.artist, second.artist));
      break;
    case "name-desc":
      tracks.sort((first, second) => collator.compare(second.title, first.title) || collator.compare(second.artist, first.artist));
      break;
    case "duration":
      tracks.sort((first, second) => (first.duration || 0) - (second.duration || 0) || collator.compare(first.title, second.title));
      break;
    default:
      tracks.sort((first, second) => (second.addedAt || 0) - (first.addedAt || 0) || collator.compare(first.title, second.title));
      break;
  }

  return tracks;
}

function getVisibleTracks() {
  const query = normalizeText(searchTerm.trim());
  const tracks = getSortedTracks();
  if (!query) return tracks;
  return tracks.filter((track) =>
    normalizeText(`${track.title} ${track.artist} ${track.album || ""} ${track.fileName || ""}`).includes(query)
  );
}

function getPlaybackQueue() {
  return getVisibleTracks();
}

function refillShuffleBag(queue) {
  shuffleBag = queue.map((track) => track.id).filter((id) => id !== state.currentId);
}

function pickShuffleTrack(queue) {
  const valid = new Set(queue.map((track) => track.id));
  shuffleBag = shuffleBag.filter((id) => valid.has(id) && id !== state.currentId);

  if (!shuffleBag.length) refillShuffleBag(queue);
  if (!shuffleBag.length) return queue[0] || null;

  const index = Math.floor(Math.random() * shuffleBag.length);
  const id = shuffleBag.splice(index, 1)[0];
  return queue.find((track) => track.id === id) || null;
}

function pickShufflePrevious(queue) {
  const valid = new Set(queue.map((track) => track.id));

  while (shuffleHistory.length) {
    const id = shuffleHistory.pop();
    if (!valid.has(id) || id === state.currentId) continue;
    const track = queue.find((item) => item.id === id);
    if (track) return track;
  }

  return null;
}

function rememberShufflePosition() {
  if (!state.shuffle || !state.currentId) return;
  shuffleHistory.push(state.currentId);
  if (shuffleHistory.length > 100) shuffleHistory.shift();
}

function resetShuffleMemory() {
  shuffleBag = [];
  shuffleHistory = [];
}

function getAdjacentTrack(direction, { wrap = true } = {}) {
  const queue = getPlaybackQueue();
  if (!queue.length) return null;
  if (queue.length === 1) return wrap ? queue[0] : null;

  if (state.shuffle) {
    if (direction < 0) {
      const previous = pickShufflePrevious(queue);
      if (previous) return previous;

      const pool = queue.filter((track) => track.id !== state.currentId);
      return pool[Math.floor(Math.random() * pool.length)] || queue[0];
    }

    return pickShuffleTrack(queue) || queue[0];
  }

  const index = queue.findIndex((track) => track.id === state.currentId);
  if (index === -1) return queue[0];
  const nextIndex = index + direction;

  if (nextIndex < 0) return wrap ? queue[queue.length - 1] : null;
  if (nextIndex >= queue.length) return wrap ? queue[0] : null;
  return queue[nextIndex];
}

function setRangeFill(element, percent) {
  const value = Math.min(100, Math.max(0, Number(percent) || 0));
  element.style.setProperty("--fill", `${value}%`);
}

function updateCounts(visibleCount, total) {
  const searching = searchTerm.trim().length > 0;

  if (!total) {
    els.libraryCount.textContent = "0 mídias";
    return;
  }

  if (searching && visibleCount !== total) {
    els.libraryCount.textContent = `${visibleCount} de ${total}`;
    return;
  }

  els.libraryCount.textContent = `${total} ${total === 1 ? "mídia" : "mídias"}`;
}

function createTrackRow(track, index) {
  const row = document.createElement("li");
  row.className = "track-row";
  row.dataset.id = track.id;

  const open = document.createElement("button");
  open.className = "track-open";
  open.type = "button";
  open.dataset.title = track.title;
  open.dataset.artist = track.artist;
  const video = isVideoTrack(track);
  open.dataset.kind = video ? "video" : "audio";
  open.setAttribute("aria-label", `Tocar ${video ? "vídeo " : ""}${track.title}, de ${track.artist}`);

  const indexBox = document.createElement("span");
  indexBox.className = "row-index";

  const number = document.createElement("span");
  number.className = "row-num";
  number.textContent = String(index + 1).padStart(2, "0");

  const play = document.createElement("span");
  play.className = "row-play";
  play.append(icon("i-play"));

  const equalizer = document.createElement("span");
  equalizer.className = "eq";
  for (let bar = 0; bar < 4; bar++) {
    equalizer.append(document.createElement("i"));
  }

  indexBox.append(number, play, equalizer);

  const main = document.createElement("span");
  main.className = "track-main";

  const cover = document.createElement("span");
  cover.className = "track-cover";
  cover.style.background = coverGradient(track);

  const coverUrl = getCoverUrl(track);
  if (coverUrl) {
    cover.classList.add("has-art");
    cover.style.backgroundImage = `url("${coverUrl}")`;
  } else {
    cover.textContent = initialOf(track.title);
  }

  if (video) {
    const badge = document.createElement("span");
    badge.className = "track-video-badge";
    badge.title = "Vídeo";
    badge.setAttribute("aria-hidden", "true");
    badge.append(icon("i-film"));
    cover.append(badge);
  }

  const text = document.createElement("span");
  text.className = "track-text";

  const title = document.createElement("span");
  title.className = "track-title";
  title.textContent = track.title;

  const artist = document.createElement("span");
  artist.className = "track-artist";
  artist.textContent = track.artist;

  text.append(title, artist);
  main.append(cover, text);

  const duration = document.createElement("span");
  duration.className = "track-duration";
  duration.textContent = formatTime(track.duration);

  open.append(indexBox, main, duration);

  const remove = document.createElement("button");
  remove.className = "row-remove";
  remove.type = "button";
  remove.title = "Remover da biblioteca";
  remove.setAttribute("aria-label", `Remover ${track.title} da biblioteca`);
  remove.append(icon("i-trash"));
  remove.addEventListener("click", () => {
    openRemoveDialog(track);
  });

  open.addEventListener("click", () => {
    activateTrack(track.id);
  });

  row.append(open, remove);
  return row;
}

function renderLibrary() {
  const visible = getVisibleTracks();
  const hasTracks = state.tracks.length > 0;

  els.emptyState.hidden = hasTracks;
  els.libraryBody.hidden = !hasTracks;

  if (!hasTracks) {
    els.trackList.textContent = "";
    els.noResults.hidden = true;
    updateCounts(0, 0);
    updatePlaybackUI();
    updateControlStates();
    return;
  }

  if (!visible.length) {
    els.trackList.textContent = "";
    els.trackList.hidden = true;
    els.noResults.hidden = false;
    els.noResultsText.textContent = `Nenhum item encontrado para “${searchTerm.trim()}”.`;
  } else {
    els.noResults.hidden = true;
    els.trackList.hidden = false;
    const fragment = document.createDocumentFragment();
    visible.forEach((track, index) => {
      fragment.append(createTrackRow(track, index));
    });
    els.trackList.replaceChildren(fragment);
  }

  updateCounts(visible.length, state.tracks.length);
  updatePlaybackUI();
  updateControlStates();
}

function updateKicker() {
  if (!state.currentId) {
    els.nowKicker.textContent = "Sua biblioteca";
    return;
  }

  const video = isVideoTrack(currentTrack());
  if (state.playing) {
    els.nowKicker.textContent = video ? "Reproduzindo vídeo" : "Tocando agora";
  } else {
    els.nowKicker.textContent = video ? "Vídeo pausado" : "Pausado";
  }
}

function updateNowPlaying() {
  const track = currentTrack();

  if (!track) {
    els.nowTitle.textContent = "Nenhuma mídia";
    els.nowArtist.textContent = "Adicione músicas ou vídeos para começar";
    els.nowCover.classList.remove("has-art");
    els.nowCover.style.backgroundImage = "";
    document.title = "MusicPlay";
    updateKicker();
    updateVideoPresentation(null);

    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = null;
    }
    return;
  }

  els.nowTitle.textContent = track.title;
  els.nowArtist.textContent = track.artist;
  const artworkUrl = buildArtwork(track);
  els.nowCover.style.backgroundImage = `url("${artworkUrl}")`;
  els.nowCover.classList.add("has-art");
  document.title = `${track.title} · MusicPlay`;
  updateKicker();
  updateVideoPresentation(track);

  if ("mediaSession" in navigator && typeof MediaMetadata !== "undefined") {
    try {
      const artwork = {
        src: artworkUrl,
        type: track.artwork?.type || "image/png"
      };
      if (!track.artwork) artwork.sizes = "512x512";

      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album || "MusicPlay",
        artwork: [artwork]
      });
    } catch {
    }
  }
}

async function exitVideoPip() {
  if (document.pictureInPictureElement !== audio) return;
  try {
    await document.exitPictureInPicture();
  } catch {
  }
}

function syncVideoPip() {
  const active = document.pictureInPictureElement === audio;
  els.videoPipBtn.setAttribute(
    "aria-label",
    active ? "Sair do picture-in-picture" : "Picture-in-picture"
  );
  els.videoPipBtn.title = active ? "Sair do picture-in-picture" : "Picture-in-picture";
}

async function toggleVideoPip() {
  const track = currentTrack();
  if (!track || !isVideoTrack(track)) return;

  try {
    if (document.fullscreenElement === audio) {
      await document.exitFullscreen();
    }

    if (document.pictureInPictureElement) {
      await document.exitPictureInPicture();
      return;
    }

    if (!document.pictureInPictureEnabled || typeof audio.requestPictureInPicture !== "function") {
      toast("Picture-in-picture não está disponível neste navegador.");
      return;
    }

    await audio.requestPictureInPicture();
  } catch {
    toast("Não foi possível abrir o picture-in-picture.");
  }
}

function updateVideoPresentation(track) {
  const video = Boolean(track && isVideoTrack(track));
  const wasHidden = els.videoStage.hidden;
  const pipSupported = Boolean(
    document.pictureInPictureEnabled && typeof audio.requestPictureInPicture === "function"
  );

  els.videoPipBtn.hidden = !video || !pipSupported;
  els.videoStage.hidden = !video;
  document.body.classList.toggle("is-video", video);

  if (video) {
    audio.setAttribute("aria-label", `Vídeo: ${track.title}, de ${track.artist}`);
    const poster = getCoverUrl(track) || buildArtwork(track);
    if (poster) audio.setAttribute("poster", poster);
    else audio.removeAttribute("poster");

    if (wasHidden && !document.fullscreenElement) {
      const reduceMotion =
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.requestAnimationFrame(() => {
        els.videoStage.scrollIntoView({
          behavior: reduceMotion ? "auto" : "smooth",
          block: "start"
        });
      });
    }
    return;
  }

  exitVideoPip();
  audio.removeAttribute("poster");
  audio.removeAttribute("aria-label");
  if (document.fullscreenElement === audio) {
    document.exitFullscreen().catch(() => {
      audio.controls = false;
    });
  } else {
    audio.controls = false;
  }
}

function syncVideoFullscreen() {
  const active = document.fullscreenElement === audio && isVideoTrack(currentTrack());
  audio.controls = active;
  els.videoFullscreenBtn.setAttribute("aria-label", active ? "Sair da tela cheia" : "Tela cheia");
  els.videoFullscreenBtn.title = active ? "Sair da tela cheia" : "Tela cheia";
}

async function toggleVideoFullscreen() {
  const track = currentTrack();
  if (!track || !isVideoTrack(track)) return;

  if (document.fullscreenElement) {
    try {
      await document.exitFullscreen();
    } catch {
    }
    return;
  }

  if (typeof audio.requestFullscreen !== "function") {
    toast("Tela cheia não está disponível neste navegador.");
    return;
  }

  try {
    await exitVideoPip();
    await audio.requestFullscreen();
  } catch {
    audio.controls = false;
    toast("Não foi possível entrar em tela cheia.");
  }
}

function updatePlaybackUI() {
  els.player.classList.toggle("is-playing", state.playing);
  document.body.classList.toggle("is-playing", state.playing);
  els.playBtn.setAttribute("aria-label", state.playing ? "Pausar" : "Reproduzir");
  els.playBtn.title = state.playing ? "Pausar" : "Reproduzir";

  els.trackList.querySelectorAll(".track-row").forEach((row) => {
    const current = row.dataset.id === state.currentId;
    row.classList.toggle("is-current", current);

    const open = row.querySelector(".track-open");
    if (!open) return;

    if (current) {
      open.setAttribute("aria-current", "true");
      const action = state.playing ? "Pausar" : "Retomar";
      const kind = open.dataset.kind === "video" ? "vídeo " : "";
      open.setAttribute("aria-label", `${action} ${kind}${open.dataset.title}, de ${open.dataset.artist}`);
    } else {
      open.removeAttribute("aria-current");
      const kind = open.dataset.kind === "video" ? "vídeo " : "";
      open.setAttribute("aria-label", `Tocar ${kind}${open.dataset.title}, de ${open.dataset.artist}`);
    }
  });

  updateKicker();

  if ("mediaSession" in navigator) {
    navigator.mediaSession.playbackState = state.currentId ? (state.playing ? "playing" : "paused") : "none";
  }
}

function updateVolumeUI() {
  els.volumeRange.value = String(state.volume);
  setRangeFill(els.volumeRange, state.volume * 100);
  const muted = audio.muted || state.volume === 0;
  els.volumeIcon.setAttribute("href", muted ? "#i-volume-x" : "#i-volume");
  els.volumeBtn.title = muted ? "Ativar som" : "Silenciar";
  els.volumeBtn.setAttribute("aria-label", muted ? "Ativar som" : "Silenciar");
  els.volumeBtn.classList.toggle("is-muted", muted);
}

function updateControlStates() {
  const hasTracks = state.tracks.length > 0;
  els.playBtn.disabled = !hasTracks;
  els.prevBtn.disabled = !hasTracks;
  els.nextBtn.disabled = !hasTracks;

  els.shuffleBtn.classList.toggle("is-active", state.shuffle);
  els.shuffleBtn.setAttribute("aria-pressed", String(state.shuffle));
  els.shuffleBtn.title = state.shuffle ? "Aleatório: ativado" : "Aleatório: desativado";

  els.repeatBtn.dataset.mode = state.repeat;
  els.repeatBtn.classList.toggle("is-active", state.repeat !== "off");
  els.repeatBtn.setAttribute("aria-pressed", String(state.repeat !== "off"));

  if (state.repeat === "one") {
    els.repeatBtn.title = "Repetir: um item";
  } else if (state.repeat === "all") {
    els.repeatBtn.title = "Repetir: toda a biblioteca";
  } else {
    els.repeatBtn.title = "Repetir: desativado";
  }

  els.seek.disabled = !state.currentId;
  updateVolumeUI();
}

function updateMediaSessionPosition() {
  if (!("mediaSession" in navigator) || typeof navigator.mediaSession.setPositionState !== "function") return;
  const duration = audio.duration;
  if (!state.currentId || !Number.isFinite(duration) || duration <= 0) return;

  try {
    navigator.mediaSession.setPositionState({
      duration,
      playbackRate: audio.playbackRate || 1,
      position: Math.min(Math.max(audio.currentTime || 0, 0), duration)
    });
  } catch {
  }
}

function updateTimeline() {
  const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
  const current = Math.min(Math.max(audio.currentTime || 0, 0), duration || 0);

  els.currentTime.textContent = formatTime(current);
  els.duration.textContent = formatTime(duration);
  els.seek.max = String(duration);
  els.seek.value = String(duration ? current : 0);
  els.seek.disabled = !state.currentId || !duration;
  setRangeFill(els.seek, duration ? (current / duration) * 100 : 0);
  updateMediaSessionPosition();
}

function getProgressKey(id) {
  return `${PROGRESS_PREFIX}${id}`;
}

async function getProgress(id) {
  try {
    const key = getProgressKey(id);
    const stored = await chrome.storage.local.get(key);
    const progress = stored[key];
    if (!progress || !Number.isFinite(progress.time)) return null;
    return progress;
  } catch {
    return null;
  }
}

async function clearProgress(id) {
  try {
    await chrome.storage.local.remove(getProgressKey(id));
  } catch {
  }
}

function saveProgressNow() {
  if (!metadataReady) return;
  const track = currentTrack();
  if (!track || track.id === discardProgressFor) return;
  const duration = audio.duration;
  if (!Number.isFinite(duration) || duration <= 0) return;

  const time = Math.min(Math.max(audio.currentTime || 0, 0), duration);
  const key = getProgressKey(track.id);
  lastProgressSave = Date.now();

  try {
    chrome.storage.local.set({
      [key]: { time, duration, updatedAt: Date.now() }
    }).catch(() => {
    });
  } catch {
  }
}

function persistState() {
  const payload = {
    volume: state.volume,
    muted: state.muted,
    repeat: state.repeat,
    shuffle: state.shuffle,
    sort: state.sort,
    lastTrackId: state.currentId
  };

  try {
    chrome.storage.local.set({ [STATE_KEY]: payload }).catch(() => {
    });
  } catch {
  }
}

function saveState() {
  window.clearTimeout(stateSaveTimer);
  stateSaveTimer = window.setTimeout(persistState, 120);
}

function flushState() {
  window.clearTimeout(stateSaveTimer);
  stateSaveTimer = 0;
  persistState();
}

async function playAudio() {
  if (!state.currentId) return;
  if (!audio.getAttribute("src")) return;

  try {
    await audio.play();
  } catch {
    state.playing = false;
    updatePlaybackUI();
    toast("Não foi possível iniciar a reprodução.");
  }
}

async function loadTrack(track, { autoplay = false, announceResume: shouldAnnounce = true } = {}) {
  if (!track) return;

  const token = ++loadToken;
  saveProgressNow();
  exitVideoPip();
  metadataReady = false;
  state.currentId = track.id;
  saveState();

  let progress = null;
  try {
    progress = await getProgress(track.id);
  } catch {
    progress = null;
  }

  if (token !== loadToken) return;

  pendingResume = progress && Number.isFinite(progress.time) ? Math.max(0, progress.time) : 0;
  announceResume = Boolean(shouldAnnounce && autoplay);

  if (audioUrl) {
    URL.revokeObjectURL(audioUrl);
    audioUrl = null;
  }

  audioUrl = URL.createObjectURL(track.blob);
  audio.src = audioUrl;
  audio.load();
  discardProgressFor = null;

  updateNowPlaying();
  updatePlaybackUI();
  updateControlStates();
  updateTimeline();

  if (autoplay) {
    try {
      await audio.play();
    } catch {
      state.playing = false;
      updatePlaybackUI();
      toast("Não foi possível iniciar a reprodução.");
    }
  }
}

function togglePlay() {
  if (!state.tracks.length) {
    toast("Adicione músicas ou vídeos para começar.");
    return;
  }

  if (!state.currentId) {
    const first = getVisibleTracks()[0] || getSortedTracks()[0];
    if (first) loadTrack(first, { autoplay: true, announceResume: true });
    return;
  }

  if (audio.paused || audio.ended) {
    playAudio();
  } else {
    audio.pause();
  }
}

function playNext() {
  if (!state.tracks.length) return;
  const next = getAdjacentTrack(1, { wrap: true });
  if (!next) return;

  if (next.id === state.currentId) {
    audio.currentTime = 0;
    updateTimeline();
    playAudio();
    return;
  }

  rememberShufflePosition();
  loadTrack(next, { autoplay: true, announceResume: false });
}

function playPrevious() {
  if (!state.tracks.length) return;

  if (state.currentId && audio.currentTime > 3) {
    audio.currentTime = 0;
    updateTimeline();
    saveProgressNow();
    return;
  }

  const previous = getAdjacentTrack(-1, { wrap: true });
  if (!previous) return;

  if (previous.id === state.currentId) {
    audio.currentTime = 0;
    updateTimeline();
    saveProgressNow();
    return;
  }

  loadTrack(previous, { autoplay: true, announceResume: false });
}

function seekBy(delta) {
  if (!state.currentId) return;
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  if (!duration) return;

  audio.currentTime = Math.min(Math.max(audio.currentTime + delta, 0), Math.max(duration - 0.05, 0));
  updateTimeline();
  saveProgressNow();
}

function setVolume(value, { persist = true } = {}) {
  const volume = Math.min(1, Math.max(0, Number(value) || 0));
  state.volume = volume;
  audio.volume = volume;

  if (volume > 0) {
    audio.muted = false;
    state.muted = false;
    lastAudibleVolume = volume;
  }

  updateVolumeUI();
  if (persist) saveState();
}

function toggleMute() {
  if (audio.muted || state.volume === 0) {
    audio.muted = false;
    state.muted = false;
    setVolume(lastAudibleVolume || 0.8);
    return;
  }

  lastAudibleVolume = state.volume;
  audio.muted = true;
  state.muted = true;
  updateVolumeUI();
  saveState();
}

function handleSeekInput() {
  if (!state.currentId) return;
  const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
  if (!duration) return;

  const value = Math.min(Math.max(Number(els.seek.value) || 0, 0), Math.max(duration - 0.05, 0));
  audio.currentTime = value;
  els.currentTime.textContent = formatTime(value);
  setRangeFill(els.seek, (value / duration) * 100);
}

async function handleEnded() {
  const track = currentTrack();
  if (!track) return;

  const token = loadToken;

  if (state.repeat === "one") {
    discardProgressFor = track.id;
    await clearProgress(track.id);
    if (token !== loadToken) return;

    audio.currentTime = 0;
    discardProgressFor = null;
    updateTimeline();
    await playAudio();
    saveProgressNow();
    return;
  }

  discardProgressFor = track.id;
  await clearProgress(track.id);
  if (token !== loadToken) return;

  const next = getAdjacentTrack(1, { wrap: state.repeat === "all" || state.shuffle });

  if (next && next.id !== track.id) {
    rememberShufflePosition();
    await loadTrack(next, { autoplay: true, announceResume: false });
    discardProgressFor = null;
    return;
  }

  if (next && (state.repeat === "all" || state.shuffle)) {
    discardProgressFor = null;
    audio.currentTime = 0;
    updateTimeline();
    await playAudio();
    saveProgressNow();
    return;
  }

  audio.currentTime = 0;
  state.playing = false;
  updatePlaybackUI();
  updateTimeline();
  discardProgressFor = null;
}

function handleLoadedMetadata() {
  metadataReady = true;
  const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;

  if (pendingResume > 5 && duration && pendingResume < duration - 3) {
    const position = Math.min(pendingResume, Math.max(duration - 1, 0));
    audio.currentTime = position;

    if (announceResume) {
      const track = currentTrack();
      toast(`Retomando${track ? ` "${track.title}"` : ""} de ${formatTime(pendingResume)}.`);
    }
  }

  pendingResume = 0;
  announceResume = false;
  updateTimeline();
  updateControlStates();
  updateMediaSessionPosition();
}

function activateTrack(id) {
  if (id === state.currentId) {
    togglePlay();
    return;
  }

  const track = state.tracks.find((item) => item.id === id);
  if (!track) return;
  rememberShufflePosition();
  loadTrack(track, { autoplay: true, announceResume: true });
}

function clearSearch() {
  searchTerm = "";
  els.searchInput.value = "";
  els.clearSearch.hidden = true;
  renderLibrary();
  els.searchInput.focus();
}

function toast(message, { duration = 3400 } = {}) {
  const node = document.createElement("div");
  node.className = "toast";
  node.setAttribute("role", "status");

  const text = document.createElement("span");
  text.textContent = message;
  node.append(text);
  els.toasts.append(node);

  window.requestAnimationFrame(() => node.classList.add("show"));
  window.setTimeout(() => {
    node.classList.remove("show");
    window.setTimeout(() => node.remove(), 220);
  }, duration);

  while (els.toasts.children.length > 3) {
    const oldest = els.toasts.firstElementChild;
    if (oldest) oldest.remove();
  }
}

function setImportingUI(importing, total = 0) {
  els.addFiles.disabled = importing;
  els.addFolder.disabled = importing;
  els.emptyAddFiles.disabled = importing;
  els.emptyAddFolder.disabled = importing;
  els.importStatus.hidden = !importing;
  els.cancelImport.disabled = false;
  els.cancelImport.textContent = "Cancelar";

  if (importing) {
    els.importStatusText.textContent = `Importando 0/${total}`;
  } else {
    els.importStatusText.textContent = "";
  }
}

function updateImportProgress(done, total) {
  if (importController?.signal.aborted) return;
  els.importStatusText.textContent = `Importando ${done}/${total}`;
}

function cancelImport() {
  if (!state.importing || !importController) return;
  importController.abort();
  els.cancelImport.disabled = true;
  els.cancelImport.textContent = "Cancelando…";
  els.importStatusText.textContent = "Cancelando importação…";
}

async function importFiles(fileList) {
  if (state.importing) {
    toast("A importação atual ainda está em andamento.");
    return;
  }

  const files = Array.from(fileList || []).filter(isMediaFile);
  if (!files.length) {
    toast("Nenhum arquivo de áudio ou vídeo compatível foi encontrado.");
    return;
  }

  state.importing = true;
  importController = new AbortController();
  const signal = importController.signal;
  setImportingUI(true, files.length);

  let added = 0;
  let duplicates = 0;
  let failed = 0;
  let importError = false;
  let cancelled = false;

  try {
    const existing = await getAllTracks();
    const seen = new Set();
    const legacySeen = new Set();

    for (const track of existing) {
      if (track.fingerprint) seen.add(track.fingerprint);
      if (
        (!track.fingerprint || !track.fingerprint.startsWith("sha256:")) &&
        track.fileName &&
        Number.isFinite(track.size)
      ) {
        legacySeen.add(legacyFingerprint(track.fileName, track.size));
      }
    }

    const base = Date.now();

    for (let index = 0; index < files.length; index++) {
      if (signal.aborted) {
        cancelled = true;
        break;
      }

      const file = files[index];
      updateImportProgress(index + 1, files.length);
      const legacy = legacyFingerprint(file.name, file.size);

      let inspection = { fingerprint: legacy, metadata: null };
      try {
        inspection = await inspectFile(file, signal);
      } catch (error) {
        if (error?.name === "AbortError") {
          cancelled = true;
          break;
        }
      }

      if (signal.aborted) {
        cancelled = true;
        break;
      }

      const fingerprint = inspection.fingerprint || legacy;
      const fallbackToLegacy = fingerprint === legacy;
      if (seen.has(fingerprint) || legacySeen.has(legacy)) {
        duplicates++;
        continue;
      }

      const media = await probeMedia(file, signal);
      if (signal.aborted) {
        cancelled = true;
        break;
      }

      if (!media.duration) {
        failed++;
        continue;
      }

      const parsed = parseTrackName(file.name);
      const metadata = inspection.metadata || {};
      const kind = media.hasVideo ? "video" : "audio";
      let artwork = metadata.artwork || null;

      if (!artwork && kind === "video") {
        artwork = await captureVideoThumbnail(file, signal);
        if (signal.aborted) {
          cancelled = true;
          break;
        }
      }

      const track = {
        id: crypto.randomUUID(),
        title: metadata.title || parsed.title,
        artist: metadata.artist || parsed.artist,
        album: metadata.album || "",
        fileName: file.name,
        fingerprint,
        duration: media.duration,
        size: file.size,
        lastModified: Number.isFinite(file.lastModified) ? file.lastModified : 0,
        type: file.type || "",
        kind,
        blob: file,
        addedAt: base + (files.length - index)
      };

      if (artwork) track.artwork = artwork;

      try {
        await putTrack(track);
        seen.add(fingerprint);
        if (fallbackToLegacy) {
          seen.add(legacy);
          legacySeen.add(legacy);
        }
        added++;
      } catch {
        failed++;
      }

      if (index % 8 === 0) {
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }
    }

    state.tracks = await getAllTracks();
    renderLibrary();
  } catch {
    importError = true;
    toast("Houve um problema ao importar os arquivos.");
    try {
      state.tracks = await getAllTracks();
      renderLibrary();
    } catch {
    }
  } finally {
    state.importing = false;
    importController = null;
    setImportingUI(false);
  }

  if (importError) return;

  const parts = [];
  if (cancelled) parts.push("Importação cancelada");
  if (added) parts.push(`${added} ${added === 1 ? "mídia adicionada" : "mídias adicionadas"}`);
  if (duplicates) parts.push(`${duplicates} já ${duplicates === 1 ? "estava" : "estavam"} na biblioteca`);
  if (failed) parts.push(`${failed} ${failed === 1 ? "não suportado" : "não suportados"}`);

  toast(parts.length ? parts.join(" · ") : "Nada foi importado.", { duration: 4600 });
}

function openRemoveDialog(track) {
  pendingRemoval = track;
  els.removeDialogText.textContent = `“${track.title}” será removido da sua biblioteca. Essa ação não pode ser desfeita.`;

  if (typeof els.removeDialog.showModal === "function") {
    els.removeDialog.showModal();
  } else {
    removeTrack(track.id);
  }
}

async function removeTrack(id) {
  const track = state.tracks.find((item) => item.id === id);
  if (!track) return;

  try {
    await deleteTrack(id);
    await clearProgress(id);
  } catch {
    toast("Não foi possível remover o item.");
    return;
  }

  if (id === state.currentId) {
    loadToken++;
    discardProgressFor = id;
    audio.pause();
    metadataReady = false;
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      audioUrl = null;
    }
    audio.removeAttribute("src");
    audio.load();
    state.currentId = null;
    state.playing = false;
    pendingResume = 0;
    discardProgressFor = null;
    updateNowPlaying();
    updatePlaybackUI();
    updateTimeline();
  }

  releaseTrackArtwork(id);
  state.tracks = state.tracks.filter((item) => item.id !== id);
  saveState();
  renderLibrary();
  updateNowPlaying();
  toast("Item removido da biblioteca.");
}

function handleGlobalKeydown(event) {
  if (els.removeDialog.open) return;

  const target = event.target;
  const interactive = target instanceof Element && Boolean(target.closest("input, textarea, select, button, a, [contenteditable='true']"));

  if (event.key === "/" && !interactive) {
    event.preventDefault();
    els.searchInput.focus();
    els.searchInput.select();
    return;
  }

  if (interactive || event.metaKey || event.ctrlKey || event.altKey) return;

  if (event.code === "Space") {
    event.preventDefault();
    togglePlay();
    return;
  }

  if (event.key === "ArrowRight") {
    event.preventDefault();
    seekBy(5);
    return;
  }

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    seekBy(-5);
    return;
  }

  if (event.key.toLowerCase() === "m") {
    event.preventDefault();
    toggleMute();
  }
}

function hasFilePayload(event) {
  return Array.from(event.dataTransfer?.types || []).includes("Files");
}

function setupMediaSession() {
  if (!("mediaSession" in navigator)) return;

  const handlers = [
    ["play", () => {
      if (audio.paused) togglePlay();
    }],
    ["pause", () => {
      audio.pause();
    }],
    ["previoustrack", playPrevious],
    ["nexttrack", playNext],
    ["seekbackward", (details) => {
      seekBy(-(details.seekOffset || 10));
    }],
    ["seekforward", (details) => {
      seekBy(details.seekOffset || 10);
    }],
    ["seekto", (details) => {
      if (!state.currentId || !Number.isFinite(details.seekTime)) return;
      audio.currentTime = Math.max(0, details.seekTime);
      updateTimeline();
    }],
    ["stop", () => {
      audio.pause();
      audio.currentTime = 0;
      updateTimeline();
    }]
  ];

  for (const [action, handler] of handlers) {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
    }
  }
}

function observePlayerHeight() {
  const sync = () => {
    document.documentElement.style.setProperty("--player-offset", `${els.player.offsetHeight}px`);
  };

  sync();

  if ("ResizeObserver" in window) {
    const observer = new ResizeObserver(sync);
    observer.observe(els.player);
  }

  window.addEventListener("resize", sync);
}

function bindEvents() {
  const openFiles = () => els.fileInput.click();
  const openFolder = () => els.folderInput.click();

  els.addFiles.addEventListener("click", openFiles);
  els.emptyAddFiles.addEventListener("click", openFiles);
  els.addFolder.addEventListener("click", openFolder);
  els.emptyAddFolder.addEventListener("click", openFolder);
  els.cancelImport.addEventListener("click", cancelImport);

  els.fileInput.addEventListener("change", () => {
    const files = Array.from(els.fileInput.files || []);
    els.fileInput.value = "";
    if (files.length) importFiles(files);
  });

  els.folderInput.addEventListener("change", () => {
    const files = Array.from(els.folderInput.files || []);
    els.folderInput.value = "";
    if (files.length) importFiles(files);
  });

  els.searchInput.addEventListener("input", () => {
    searchTerm = els.searchInput.value;
    els.clearSearch.hidden = !searchTerm;
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(renderLibrary, 90);
  });

  els.searchInput.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      clearSearch();
    }
  });

  els.clearSearch.addEventListener("click", clearSearch);
  els.clearSearchBtn.addEventListener("click", clearSearch);

  els.sortSelect.addEventListener("change", () => {
    state.sort = els.sortSelect.value;
    saveState();
    renderLibrary();
  });

  els.playBtn.addEventListener("click", togglePlay);
  els.prevBtn.addEventListener("click", playPrevious);
  els.nextBtn.addEventListener("click", playNext);

  els.shuffleBtn.addEventListener("click", () => {
    state.shuffle = !state.shuffle;
    resetShuffleMemory();
    updateControlStates();
    saveState();
  });

  els.repeatBtn.addEventListener("click", () => {
    state.repeat = state.repeat === "off" ? "all" : state.repeat === "all" ? "one" : "off";
    updateControlStates();
    saveState();
  });

  els.volumeRange.addEventListener("input", () => {
    setVolume(Number(els.volumeRange.value));
  });

  els.volumeBtn.addEventListener("click", toggleMute);

  els.seek.addEventListener("input", handleSeekInput);
  els.seek.addEventListener("change", () => {
    updateTimeline();
    saveProgressNow();
  });

  els.videoFullscreenBtn.addEventListener("click", toggleVideoFullscreen);
  els.videoPipBtn.addEventListener("click", toggleVideoPip);

  audio.addEventListener("enterpictureinpicture", syncVideoPip);
  audio.addEventListener("leavepictureinpicture", syncVideoPip);

  audio.addEventListener("click", () => {
    if (document.fullscreenElement === audio) return;
    if (isVideoTrack(currentTrack())) togglePlay();
  });

  audio.addEventListener("play", () => {
    state.playing = true;
    updatePlaybackUI();
  });

  audio.addEventListener("pause", () => {
    state.playing = false;
    updatePlaybackUI();
    saveProgressNow();
  });

  audio.addEventListener("timeupdate", () => {
    updateTimeline();
    if (Date.now() - lastProgressSave >= PROGRESS_SAVE_INTERVAL) {
      saveProgressNow();
    }
  });

  audio.addEventListener("loadedmetadata", handleLoadedMetadata);
  audio.addEventListener("durationchange", updateTimeline);
  audio.addEventListener("seeked", () => {
    updateTimeline();
    saveProgressNow();
  });

  audio.addEventListener("ended", () => {
    handleEnded().catch(() => {
    });
  });

  audio.addEventListener("error", () => {
    if (!state.currentId) return;
    metadataReady = false;
    state.playing = false;
    updatePlaybackUI();
    toast("Este arquivo não pôde ser reproduzido.");
  });

  document.addEventListener("keydown", handleGlobalKeydown);
  document.addEventListener("fullscreenchange", syncVideoFullscreen);

  window.addEventListener("dragenter", (event) => {
    if (!hasFilePayload(event)) return;
    event.preventDefault();
    dragDepth++;
    document.body.classList.add("dragging");
  });

  window.addEventListener("dragover", (event) => {
    if (!hasFilePayload(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  });

  window.addEventListener("dragleave", (event) => {
    if (!hasFilePayload(event)) return;
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) {
      document.body.classList.remove("dragging");
    }
  });

  window.addEventListener("drop", (event) => {
    if (!hasFilePayload(event)) return;
    event.preventDefault();
    dragDepth = 0;
    document.body.classList.remove("dragging");
    const files = Array.from(event.dataTransfer?.files || []);
    if (files.length) importFiles(files);
  });

  els.removeCancel.addEventListener("click", () => {
    pendingRemoval = null;
    els.removeDialog.close();
  });

  els.removeConfirm.addEventListener("click", () => {
    const track = pendingRemoval;
    pendingRemoval = null;
    els.removeDialog.close();
    if (track) removeTrack(track.id);
  });

  els.removeDialog.addEventListener("close", () => {
    pendingRemoval = null;
  });

  els.removeDialog.addEventListener("click", (event) => {
    if (event.target === els.removeDialog) {
      els.removeDialog.close();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      saveProgressNow();
      flushState();
    }
  });

  const flushPlaybackState = () => {
    saveProgressNow();
    flushState();
  };

  window.addEventListener("pagehide", flushPlaybackState);
  window.addEventListener("beforeunload", flushPlaybackState);
}

function applySavedState(saved) {
  const volume = Number(saved.volume);
  if (Number.isFinite(volume)) {
    state.volume = Math.min(1, Math.max(0, volume));
  }

  if (REPEAT_VALUES.has(saved.repeat)) {
    state.repeat = saved.repeat;
  }

  if (typeof saved.shuffle === "boolean") {
    state.shuffle = saved.shuffle;
  }

  if (typeof saved.muted === "boolean") {
    state.muted = saved.muted;
  }

  if (SORT_VALUES.has(saved.sort)) {
    state.sort = saved.sort;
  }
}

async function init() {
  bindEvents();
  setupMediaSession();
  observePlayerHeight();

  try {
    const stored = await chrome.storage.local.get(STATE_KEY);
    savedState = stored[STATE_KEY] || {};
  } catch {
    savedState = {};
  }

  applySavedState(savedState);
  els.sortSelect.value = state.sort;
  audio.volume = state.volume;
  audio.muted = state.muted;
  lastAudibleVolume = state.volume || 0.8;
  updateVolumeUI();
  updateControlStates();

  try {
    state.tracks = await getAllTracks();
  } catch {
    toast("Não foi possível abrir a biblioteca local.");
  }

  renderLibrary();

  const lastTrack = state.tracks.find((track) => track.id === savedState.lastTrackId);
  if (lastTrack) {
    state.currentId = lastTrack.id;
    await loadTrack(lastTrack, { autoplay: false, announceResume: false });
  } else {
    updateNowPlaying();
  }

  updateControlStates();
}

init().catch(() => {
  toast("Não foi possível iniciar o player.");
});
