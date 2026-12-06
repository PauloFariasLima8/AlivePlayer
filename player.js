const DB_NAME = "aliveplayer";
const LEGACY_DB_NAME = "musicplay";
const DB_VERSION = 2;
const STORE = "tracks";
const FOLDER_STORE = "folders";
const STORAGE_PREFIX = "ap:";
const LEGACY_STORAGE_PREFIX = "mp:";
const STATE_KEY = `${STORAGE_PREFIX}state`;
const SETTINGS_KEY = `${STORAGE_PREFIX}settings`;
const PROGRESS_PREFIX = `${STORAGE_PREFIX}progress:`;
const LEGACY_MIGRATION_KEY = `${STORAGE_PREFIX}legacy-migrated`;
const HLS_SCRIPT = "vendor/hls.min.js";
const STREAM_FINGERPRINT_PREFIX = "url:";
const AUDIO_EXTENSIONS = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba|webm)$/i;
const VIDEO_EXTENSIONS = /\.(mp4|m4v|webm|ogv)$/i;
const UNSUPPORTED_STREAM_HOSTS = /(^|\.)(youtube\.com|youtu\.be|netflix\.com|disneyplus\.com|spotify\.com|deezer\.com|twitch\.tv|vimeo\.com)$/i;

const Core = globalThis.AlivePlayerCore;
if (!Core) throw new Error("core.js precisa ser carregado antes de player.js.");

const {
  SORT_VALUES,
  REPEAT_VALUES,
  RATE_VALUES,
  STREAM_QUALITY_VALUES,
  LYRICS_STYLES,
  DEFAULT_SETTINGS,
  normalizeText,
  formatTime,
  parseTrackName,
  legacyFingerprint,
  sortTracks,
  filterTracks,
  buildFingerprintIndex,
  sanitizeSettings,
  MAX_HASH_BYTES,
  getAdjacentTrack: findAdjacentTrack,
  rememberShufflePosition: pushShuffleHistory,
  resetShuffleMemory: clearShuffleHistory
} = Core;
const PROGRESS_SAVE_INTERVAL = 15000;
const HEADER_INSPECT_BYTES = 4 * 1024 * 1024;
const MAX_LYRICS_CHARS = 200000;
const MAX_SIDECAR_COVER_BYTES = 12 * 1024 * 1024;
const LYRICS_EXTENSIONS = /\.(lrc|txt)$/i;
const IMAGE_EXTENSIONS = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
const COVER_NAMES = ["cover", "folder", "front", "album", "artwork"];

const $ = (id) => document.getElementById(id);

const els = {
  addFiles: $("addFiles"),
  addFolder: $("addFolder"),
  foldersBtn: $("foldersBtn"),
  addStream: $("addStream"),
  settingsBtn: $("settingsBtn"),
  emptyAddFiles: $("emptyAddFiles"),
  emptyAddFolder: $("emptyAddFolder"),
  emptyFoldersBtn: $("emptyFoldersBtn"),
  emptyAddStream: $("emptyAddStream"),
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
  videoLiveBadge: $("videoLiveBadge"),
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
  removeConfirm: $("removeConfirm"),
  streamDialog: $("streamDialog"),
  streamForm: $("streamForm"),
  streamUrl: $("streamUrl"),
  streamTitleInput: $("streamTitleInput"),
  streamError: $("streamError"),
  streamCancel: $("streamCancel"),
  streamSubmit: $("streamSubmit"),
  settingsDialog: $("settingsDialog"),
  settingsClose: $("settingsClose"),
  appInstallInfo: $("appInstallInfo"),
  appInstallBtn: $("appInstallBtn"),
  settingResume: $("settingResume"),
  settingRate: $("settingRate"),
  settingQuality: $("settingQuality"),
  settingConfirmRemove: $("settingConfirmRemove"),
  settingReduceMotion: $("settingReduceMotion"),
  clearHistoryBtn: $("clearHistoryBtn"),
  clearLibraryBtn: $("clearLibraryBtn"),
  settingsProgressInfo: $("settingsProgressInfo"),
  settingsLibraryInfo: $("settingsLibraryInfo"),
  settingsVersion: $("settingsVersion"),
  installDialog: $("installDialog"),
  installIntro: $("installIntro"),
  installClose: $("installClose"),
  confirmDialog: $("confirmDialog"),
  confirmTitle: $("confirmTitle"),
  confirmText: $("confirmText"),
  confirmCancel: $("confirmCancel"),
  confirmOk: $("confirmOk"),
  lyricsBtn: $("lyricsBtn"),
  lyricsDialog: $("lyricsDialog"),
  lyricsCloseBtn: $("lyricsCloseBtn"),
  lyricsTranslateBtn: $("lyricsTranslateBtn"),
  lyricsEditBtn: $("lyricsEditBtn"),
  lyricsStyles: $("lyricsStyles"),
  lyricsCover: $("lyricsCover"),
  lyricsTitle: $("lyricsTitle"),
  lyricsArtist: $("lyricsArtist"),
  lyricsStatus: $("lyricsStatus"),
  lyricsScroll: $("lyricsScroll"),
  lyricsEmpty: $("lyricsEmpty"),
  lyricsEmptyTitle: $("lyricsEmptyTitle"),
  lyricsEmptyText: $("lyricsEmptyText"),
  lyricsSearchBtn: $("lyricsSearchBtn"),
  lyricsAddBtn: $("lyricsAddBtn"),
  lyricsEditorDialog: $("lyricsEditorDialog"),
  lyricsEditorTitle: $("lyricsEditorTitle"),
  lyricsTextarea: $("lyricsTextarea"),
  lyricsEditorFile: $("lyricsEditorFile"),
  lyricsImportBtn: $("lyricsImportBtn"),
  lyricsClearBtn: $("lyricsClearBtn"),
  lyricsEditorCancel: $("lyricsEditorCancel"),
  lyricsEditorSave: $("lyricsEditorSave"),
  lyricsFileInput: $("lyricsFileInput"),
  foldersDialog: $("foldersDialog"),
  foldersClose: $("foldersClose"),
  foldersLink: $("foldersLink"),
  linkedFoldersEmpty: $("linkedFoldersEmpty"),
  linkedFoldersList: $("linkedFoldersList")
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
  importing: false,
  settings: { ...DEFAULT_SETTINGS }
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
let deferredInstallPrompt = null;
let importController = null;
let folderScanInProgress = false;
const shuffleMemory = Core.createShuffleMemory();
let hlsInstance = null;
let hlsLibraryPromise = null;
let hlsReady = false;
let pendingAutoplay = false;
let streamProbeController = null;
let pendingConfirmAction = null;
let lyricsView = { trackId: null, synced: false, lines: [], activeIndex: -1 };
let lyricsScrollFrame = 0;

const artworkCache = new Map();
const coverUrlCache = new Map();

function openNamedDatabase(name) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, DB_VERSION);

    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE)) {
        const store = database.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("addedAt", "addedAt");
      }
      if (!database.objectStoreNames.contains(FOLDER_STORE)) {
        database.createObjectStore(FOLDER_STORE, { keyPath: "id" });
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
      reject(request.error || new Error("Falha ao abrir o banco local."));
    };
    request.onblocked = () => {
      reject(new Error("O banco local está bloqueado por outra aba."));
    };
  });
}

async function hasLegacyDatabase() {
  if (typeof indexedDB.databases !== "function") return false;
  try {
    const databases = await indexedDB.databases();
    return databases.some((entry) => entry.name === LEGACY_DB_NAME);
  } catch {
    return false;
  }
}

async function markLegacyMigration() {
  try {
    await chrome.storage.local.set({ [LEGACY_MIGRATION_KEY]: true });
  } catch {
  }
}

async function migrateLegacyTracks(database) {
  try {
    const stored = await chrome.storage.local.get(LEGACY_MIGRATION_KEY);
    if (stored[LEGACY_MIGRATION_KEY]) return;
  } catch {
  }

  if (!(await hasLegacyDatabase())) {
    await markLegacyMigration();
    return;
  }

  let legacy;
  try {
    legacy = await new Promise((resolve, reject) => {
      const request = indexedDB.open(LEGACY_DB_NAME);
      request.onupgradeneeded = () => {
        try {
          request.transaction.abort();
        } catch {
        }
        reject(new Error("Banco legado não encontrado."));
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Falha ao abrir o banco legado."));
      request.onblocked = () => reject(new Error("O banco legado está bloqueado."));
    });

    if (!legacy.objectStoreNames.contains(STORE)) {
      legacy.close();
      await markLegacyMigration();
      return;
    }

    const legacyTracks = await new Promise((resolve, reject) => {
      const transaction = legacy.transaction(STORE, "readonly");
      const request = transaction.objectStore(STORE).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
      transaction.onabort = () => reject(transaction.error || new Error("Leitura legada cancelada."));
    });

    const existingIds = await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE, "readonly");
      const request = transaction.objectStore(STORE).getAllKeys();
      request.onsuccess = () => resolve(new Set(request.result || []));
      request.onerror = () => reject(request.error);
      transaction.onabort = () => reject(transaction.error || new Error("Leitura atual cancelada."));
    });

    const missing = legacyTracks.filter((track) => track?.id && !existingIds.has(track.id));
    if (missing.length) {
      await new Promise((resolve, reject) => {
        const transaction = database.transaction(STORE, "readwrite");
        const store = transaction.objectStore(STORE);
        for (const track of missing) store.put(track);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(transaction.error || new Error("Migração cancelada."));
      });
    }

    legacy.close();
    await markLegacyMigration();

    try {
      const request = indexedDB.deleteDatabase(LEGACY_DB_NAME);
      request.onsuccess = request.onerror = request.onblocked = () => {
      };
    } catch {
    }
  } catch (error) {
    try {
      legacy?.close();
    } catch {
    }
    throw error;
  }
}

function openDatabase() {
  if (dbPromise) return dbPromise;

  dbPromise = openNamedDatabase(DB_NAME)
    .then(async (database) => {
      try {
        await migrateLegacyTracks(database);
      } catch {
      }
      return database;
    })
    .catch((error) => {
      dbPromise = null;
      throw error;
    });

  return dbPromise;
}

async function migrateLegacyStorage() {
  let all;
  try {
    all = await chrome.storage.local.get(null);
  } catch {
    return;
  }

  const updates = {};
  const removals = [];
  for (const [key, value] of Object.entries(all)) {
    if (!key.startsWith(LEGACY_STORAGE_PREFIX)) continue;
    const nextKey = `${STORAGE_PREFIX}${key.slice(LEGACY_STORAGE_PREFIX.length)}`;
    if (!(nextKey in all)) updates[nextKey] = value;
    removals.push(key);
  }

  if (!Object.keys(updates).length && !removals.length) return;

  try {
    if (Object.keys(updates).length) await chrome.storage.local.set(updates);
    if (removals.length) await chrome.storage.local.remove(removals);
  } catch {
  }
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

async function getAllFolders() {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(FOLDER_STORE, "readonly");
    const request = transaction.objectStore(FOLDER_STORE).getAll();
    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
    transaction.onabort = () => reject(transaction.error || new Error("Leitura de pastas cancelada."));
  });
}

async function putFolder(folder) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(FOLDER_STORE, "readwrite");
    transaction.objectStore(FOLDER_STORE).put(folder);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("Gravação de pasta cancelada."));
  });
}

async function deleteFolder(id) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction([STORE, FOLDER_STORE], "readwrite");
    transaction.objectStore(FOLDER_STORE).delete(id);
    const request = transaction.objectStore(STORE).openCursor();

    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (cursor.value.linkedFolderId === id) cursor.delete();
      cursor.continue();
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error || new Error("Desvinculação cancelada."));
  });
}

function getRelativePath(file) {
  return String(file?.alivePlayerRelativePath || file?.webkitRelativePath || file?.name || "")
    .replace(/\\/g, "/");
}

function pathParts(file) {
  const path = getRelativePath(file);
  const slash = path.lastIndexOf("/");
  const directory = slash >= 0 ? path.slice(0, slash) : "";
  const name = slash >= 0 ? path.slice(slash + 1) : path;
  const stem = name.replace(/\.[^./]+$/, "");
  return { directory, name, stem };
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

function isLyricsSidecar(file) {
  return Boolean(file && LYRICS_EXTENSIONS.test(file.name || ""));
}

function isImageSidecar(file) {
  const type = (file?.type || "").toLowerCase();
  return type.startsWith("image/") || Boolean(file && IMAGE_EXTENSIONS.test(file.name || ""));
}

function buildSidecarIndex(files) {
  const lyrics = new Map();
  const covers = new Map();

  for (const file of files) {
    if (!file) continue;
    const { directory, stem } = pathParts(file);
    const dir = directory.toLowerCase();
    const base = stem.toLowerCase();

    if (isLyricsSidecar(file)) {
      const key = `${dir}\u0000${base}`;
      if (!lyrics.has(key)) lyrics.set(key, file);
      continue;
    }

    if (isImageSidecar(file)) {
      if (!covers.has(dir)) covers.set(dir, new Map());
      const map = covers.get(dir);
      if (!map.has(base)) map.set(base, file);
    }
  }

  return { lyrics, covers };
}

function findLyricsSidecar(file, index) {
  const { directory, stem } = pathParts(file);
  return index.lyrics.get(`${directory.toLowerCase()}\u0000${stem.toLowerCase()}`) || null;
}

function findCoverSidecar(file, index) {
  const { directory, stem } = pathParts(file);
  const map = index.covers.get(directory.toLowerCase());
  if (!map) return null;

  const direct = map.get(stem.toLowerCase());
  if (direct) return direct;

  for (const name of COVER_NAMES) {
    const candidate = map.get(name);
    if (candidate) return candidate;
  }

  return null;
}

function getSidecarSignature(file, index) {
  return [
    findCoverSidecar(file, index),
    findLyricsSidecar(file, index)
  ]
    .map((sidecar) =>
      sidecar
        ? `${getRelativePath(sidecar)}:${sidecar.size}:${sidecar.lastModified}`
        : ""
    )
    .join("|");
}

function imageMimeFromName(name) {
  const extension = String(name || "").toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || "";
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  if (extension === "gif") return "image/gif";
  if (extension === "avif") return "image/avif";
  if (extension === "bmp") return "image/bmp";
  return "image/jpeg";
}

function sidecarCoverBlob(file) {
  if (!file || !Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_SIDECAR_COVER_BYTES) {
    return null;
  }

  const type = (file.type || imageMimeFromName(file.name)).toLowerCase();
  try {
    return file.slice(0, file.size, type);
  } catch {
    return null;
  }
}

async function readLyricsSidecar(file) {
  if (!file || !Number.isFinite(file.size) || file.size <= 0) return "";
  try {
    const text = await file.slice(0, MAX_LYRICS_CHARS * 4).text();
    return text.slice(0, MAX_LYRICS_CHARS);
  } catch {
    return "";
  }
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

function isStreamTrack(track) {
  return Boolean(track && typeof track.url === "string" && track.url);
}

function isHlsTrack(track) {
  return Boolean(
    track &&
      (track.streamType === "hls" || (track.url && isHlsUrl(track.url)))
  );
}

function isLiveTrack(track) {
  return Boolean(track && track.live);
}

function isHlsUrl(url) {
  try {
    return /\.m3u8$/i.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

function isDashUrl(url) {
  try {
    return /\.mpd$/i.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

function isKnownMediaUrl(url) {
  try {
    const pathname = new URL(url).pathname;
    return AUDIO_EXTENSIONS.test(pathname) || VIDEO_EXTENSIONS.test(pathname);
  } catch {
    return false;
  }
}

function normalizeStreamUrl(value) {
  const text = String(value || "").trim();
  if (!text) throw new Error("Informe a URL do stream.");

  let url;
  try {
    url = new URL(text);
  } catch {
    throw new Error("URL inválida. Inclua https:// ou http://.");
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Use apenas links HTTP ou HTTPS.");
  }

  if (UNSUPPORTED_STREAM_HOSTS.test(url.hostname)) {
    throw new Error("Links do YouTube, Netflix e outros serviços com DRM não são suportados. Use um link direto ou HLS.");
  }

  return url.href;
}

function describeStream(url, customTitle) {
  const parsedUrl = new URL(url);
  const custom = String(customTitle || "").trim();
  if (custom) {
    return { title: custom, artist: parsedUrl.hostname, fileName: custom };
  }

  const segments = parsedUrl.pathname.split("/").filter(Boolean);
  let name = segments.pop() || "";
  try {
    name = decodeURIComponent(name);
  } catch {
  }

  name = name
    .replace(/\.(m3u8|mpd|mp4|m4v|webm|ogv|mp3|m4a|aac|wav|ogg|oga|opus|flac|weba)$/i, "")
    .replace(/[_-]+/g, " ")
    .trim();

  const generic = !name || /^(index|playlist|master|manifest|stream|live|media|video|audio|chunklist)$/i.test(name);
  if (generic) {
    return { title: parsedUrl.hostname, artist: "Streaming", fileName: parsedUrl.hostname };
  }

  const parsed = parseTrackName(name);
  return {
    title: parsed.title,
    artist: parsed.artist === "Artista desconhecido" ? parsedUrl.hostname : parsed.artist,
    fileName: name
  };
}

function loadHlsLibrary() {
  if (typeof window.Hls !== "undefined") return Promise.resolve(window.Hls);
  if (hlsLibraryPromise) return hlsLibraryPromise;

  hlsLibraryPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = HLS_SCRIPT;
    script.async = true;
    script.onload = () => {
      if (typeof window.Hls !== "undefined") {
        resolve(window.Hls);
        return;
      }
      hlsLibraryPromise = null;
      reject(new Error("O suporte a HLS não ficou disponível."));
    };
    script.onerror = () => {
      hlsLibraryPromise = null;
      reject(new Error("Não foi possível carregar o suporte a HLS."));
    };
    document.head.append(script);
  });

  return hlsLibraryPromise;
}

function probeNativeStream(url, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }

    const probe = document.createElement("video");
    let settled = false;
    let timer = 0;

    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      probe.removeAttribute("src");
      try {
        probe.load();
      } catch {
      }
      callback(value);
    };

    const onAbort = () => finish(reject, abortError());
    signal?.addEventListener("abort", onAbort, { once: true });

    timer = window.setTimeout(() => {
      finish(reject, new Error("O link demorou para responder."));
    }, 20000);

    probe.preload = "metadata";
    probe.muted = true;
    probe.playsInline = true;

    probe.addEventListener("loadedmetadata", () => {
      const duration = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 0;
      finish(resolve, {
        duration,
        live: !Number.isFinite(probe.duration),
        hasVideo: probe.videoWidth > 0 && probe.videoHeight > 0,
        streamType: "direct",
        type: ""
      });
    });

    probe.addEventListener("error", () => {
      finish(reject, new Error("Não foi possível abrir este link."));
    });

    probe.src = url;
  });
}

async function probeHlsStream(url, signal) {
  const Hls = await loadHlsLibrary();
  if (signal?.aborted) throw abortError();

  if (!Hls.isSupported()) {
    if (audio.canPlayType("application/vnd.apple.mpegurl")) {
      const result = await probeNativeStream(url, signal);
      return { ...result, streamType: "hls" };
    }
    throw new Error("Este navegador não reproduz HLS.");
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }

    const probe = document.createElement("video");
    const instance = new Hls({ enableWorker: false, lowLatencyMode: true });
    let settled = false;
    let timer = 0;
    let manifestLive = null;

    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      try {
        instance.destroy();
      } catch {
      }
      probe.removeAttribute("src");
      try {
        probe.load();
      } catch {
      }
      callback(value);
    };

    const onAbort = () => finish(reject, abortError());
    signal?.addEventListener("abort", onAbort, { once: true });

    timer = window.setTimeout(() => {
      finish(reject, new Error("O stream demorou para responder."));
    }, 20000);

    instance.on(Hls.Events.ERROR, (event, data) => {
      if (!data.fatal) return;
      finish(reject, new Error("Não foi possível abrir este stream HLS."));
    });

    instance.on(Hls.Events.LEVEL_LOADED, (event, data) => {
      if (data?.details) manifestLive = Boolean(data.details.live);
    });

    probe.preload = "metadata";
    probe.muted = true;
    probe.playsInline = true;

    probe.addEventListener("loadedmetadata", () => {
      const duration = Number.isFinite(probe.duration) && probe.duration > 0 ? probe.duration : 0;
      const levelsLive =
        Array.isArray(instance.levels) &&
        instance.levels.some((level) => Boolean(level?.details?.live));
      const live = manifestLive === true || levelsLive || !Number.isFinite(probe.duration);
      finish(resolve, {
        duration: live ? 0 : duration,
        live,
        hasVideo: probe.videoWidth > 0 && probe.videoHeight > 0,
        streamType: "hls",
        type: "application/vnd.apple.mpegurl"
      });
    });

    instance.on(Hls.Events.MEDIA_ATTACHED, () => {
      instance.loadSource(url);
    });

    instance.attachMedia(probe);
  });
}

async function probeStream(url, signal) {
  if (isDashUrl(url)) {
    throw new Error("DASH (.mpd) ainda não é suportado. Use HLS (.m3u8) ou um link direto.");
  }

  if (isHlsUrl(url)) {
    return probeHlsStream(url, signal);
  }

  try {
    return await probeNativeStream(url, signal);
  } catch (error) {
    if (signal?.aborted || error?.name === "AbortError") throw error;
    if (!isKnownMediaUrl(url)) {
      try {
        return await probeHlsStream(url, signal);
      } catch {
      }
    }
    throw error;
  }
}

function streamOriginPattern(value) {
  try {
    // Match patterns não aceitam porta: o padrão cobre o host em qualquer porta.
    const url = new URL(value);
    return `${url.protocol}//${url.hostname}/*`;
  } catch {
    return "";
  }
}

/*
 * Pede acesso apenas ao site do stream (permissão opcional). Precisa ser
 * chamada durante o gesto do usuário, antes de qualquer await.
 */
function requestStreamSiteAccess(rawUrl) {
  if (!chrome.permissions || typeof chrome.permissions.request !== "function") {
    return Promise.resolve(true);
  }

  const pattern = streamOriginPattern(rawUrl);
  if (!pattern) return Promise.resolve(true);

  try {
    return chrome.permissions.request({ origins: [pattern] }).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

function warnMissingSiteAccess(track) {
  const pattern = track?.url ? streamOriginPattern(track.url) : "";
  if (!pattern || !chrome.permissions || typeof chrome.permissions.contains !== "function") return;

  chrome.permissions.contains({ origins: [pattern] }).then((granted) => {
    if (!granted) {
      toast("O acesso a este site não está autorizado. Remova e adicione o link novamente para conceder a permissão.", { duration: 6000 });
    }
  }).catch(() => {});
}

async function addStream(rawUrl, rawTitle) {
  const url = normalizeStreamUrl(rawUrl);
  const fingerprint = `${STREAM_FINGERPRINT_PREFIX}${url}`;
  if (state.tracks.some((track) => track.url === url || track.fingerprint === fingerprint)) {
    throw new Error("Este link já está na biblioteca.");
  }

  const controller = new AbortController();
  streamProbeController = controller;

  try {
    const info = await probeStream(url, controller.signal);
    if (controller.signal.aborted) return false;

    const parsed = describeStream(url, rawTitle);
    const track = {
      id: crypto.randomUUID(),
      title: parsed.title,
      artist: parsed.artist,
      album: "",
      fileName: parsed.fileName,
      fingerprint,
      duration: info.duration || 0,
      size: 0,
      lastModified: 0,
      type: info.type || "",
      kind: info.hasVideo ? "video" : "audio",
      url,
      streamType: info.streamType,
      live: Boolean(info.live),
      addedAt: Date.now()
    };

    await putTrack(track);
    state.tracks = await getAllTracks();
    renderLibrary();
    toast(`“${track.title}” adicionado à biblioteca.`);
    return true;
  } finally {
    if (streamProbeController === controller) streamProbeController = null;
  }
}

function setStreamBusy(busy) {
  els.streamSubmit.disabled = busy;
  els.streamSubmit.textContent = busy ? "Verificando…" : "Adicionar";
  els.streamUrl.disabled = busy;
  els.streamTitleInput.disabled = busy;
}

function showStreamError(message) {
  els.streamError.textContent = message;
  els.streamError.hidden = false;
}

function openStreamDialog() {
  streamProbeController?.abort();
  els.streamForm.reset();
  els.streamError.hidden = true;
  els.streamError.textContent = "";
  setStreamBusy(false);

  if (typeof els.streamDialog.showModal === "function") {
    els.streamDialog.showModal();
  } else {
    els.streamDialog.setAttribute("open", "");
  }

  window.setTimeout(() => els.streamUrl.focus(), 30);
}

async function submitStream(event) {
  event.preventDefault();
  if (streamProbeController) return;

  els.streamError.hidden = true;
  setStreamBusy(true);

  try {
    const permission = await requestStreamSiteAccess(els.streamUrl.value);
    if (!permission) {
      showStreamError("Autorize o acesso a este site para adicionar o stream.");
      return;
    }

    const added = await addStream(els.streamUrl.value, els.streamTitleInput.value);
    if (added) {
      els.streamDialog.close();
      els.addStream.focus();
    }
  } catch (error) {
    if (error?.name === "AbortError") return;
    showStreamError(error?.message || "Não foi possível adicionar este link.");
  } finally {
    setStreamBusy(false);
  }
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

  // Arquivos grandes: só o cabeçalho é lido e o dedupe usa nome+tamanho.
  const wholeFile = file.size <= MAX_HASH_BYTES;
  const source = wholeFile ? file : file.slice(0, HEADER_INSPECT_BYTES);

  let buffer;
  try {
    buffer = await source.arrayBuffer();
  } catch {
    return result;
  }

  if (signal?.aborted) throw abortError();

  if (wholeFile && typeof crypto !== "undefined" && crypto.subtle) {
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
  return sortTracks(state.tracks, state.sort);
}

function getVisibleTracks() {
  return filterTracks(state.tracks, state.sort, searchTerm);
}

function getPlaybackQueue() {
  return getVisibleTracks();
}

function rememberShufflePosition() {
  if (!state.shuffle) return;
  pushShuffleHistory(shuffleMemory, state.currentId);
}

function resetShuffleMemory() {
  clearShuffleHistory(shuffleMemory);
}

function getAdjacentTrack(direction, { wrap = true } = {}) {
  return findAdjacentTrack(getPlaybackQueue(), state.currentId, direction, {
    wrap,
    shuffle: state.shuffle,
    memory: shuffleMemory
  });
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

  if (isStreamTrack(track)) {
    const badge = document.createElement("span");
    badge.className = "track-stream-badge";
    if (track.live) badge.classList.add("is-live");
    badge.title = track.live ? "Streaming ao vivo" : "Streaming";
    badge.setAttribute("aria-hidden", "true");
    badge.append(icon("i-link"));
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
  if (track.live) {
    duration.classList.add("is-live");
    duration.textContent = "AO VIVO";
  } else if (isStreamTrack(track) && !track.duration) {
    duration.textContent = "—";
  } else {
    duration.textContent = formatTime(track.duration);
  }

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

  const track = currentTrack();
  if (isLiveTrack(track)) {
    els.nowKicker.textContent = state.playing ? "Ao vivo" : "Ao vivo · pausado";
    return;
  }

  const video = isVideoTrack(track);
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
    document.title = "AlivePlayer";
    updateKicker();
    updateVideoPresentation(null);
    if (els.lyricsDialog.open) els.lyricsDialog.close();
    if (els.lyricsEditorDialog.open) els.lyricsEditorDialog.close();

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
  document.title = `${track.title} · AlivePlayer`;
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
        album: track.album || "AlivePlayer",
        artwork: [artwork]
      });
    } catch {
    }
  }

  if (els.lyricsDialog.open) renderLyrics();
}

function syncLyricsStyleUI() {
  const style = LYRICS_STYLES.has(state.settings.lyricsStyle)
    ? state.settings.lyricsStyle
    : DEFAULT_SETTINGS.lyricsStyle;

  els.lyricsDialog.dataset.style = style;
  els.lyricsStyles.querySelectorAll(".lyrics-style").forEach((button) => {
    const active = button.dataset.style === style;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function lyricsArtworkUrl(track) {
  if (!track) return "";
  return getCoverUrl(track) || buildArtwork(track);
}

function renderLyrics() {
  const track = currentTrack();
  const raw = String(track?.lyrics || "");
  const parsed = track ? AudioLyrics.parse(raw) : { synced: false, lines: [] };
  const effectiveSynced = parsed.synced && !isLiveTrack(track);

  lyricsView = {
    trackId: track?.id || null,
    synced: effectiveSynced,
    lines: [],
    activeIndex: -1
  };

  const artwork = lyricsArtworkUrl(track);
  if (artwork) {
    els.lyricsCover.style.backgroundImage = `url("${artwork}")`;
    els.lyricsCover.classList.add("has-art");
    els.lyricsDialog.style.setProperty("--lyrics-cover", `url("${artwork}")`);
  } else {
    els.lyricsCover.style.backgroundImage = "";
    els.lyricsCover.classList.remove("has-art");
    els.lyricsDialog.style.setProperty("--lyrics-cover", "none");
  }

  els.lyricsTitle.textContent = track?.title || "Nenhuma mídia";
  els.lyricsArtist.textContent = track?.artist || "Selecione uma música para ver a letra";
  els.lyricsEditBtn.disabled = !track;
  els.lyricsTranslateBtn.hidden = !parsed.lines.length;
  els.lyricsTranslateBtn.href = parsed.lines.length
    ? AudioLyrics.buildTranslationUrl(raw)
    : "https://translate.google.com/";
  els.lyricsSearchBtn.hidden = !track || Boolean(parsed.lines.length);
  els.lyricsSearchBtn.href = track
    ? AudioLyrics.buildSearchUrl(track.title, track.artist)
    : "https://www.google.com/";
  els.lyricsAddBtn.disabled = !track;
  els.lyricsEditBtn.textContent = track?.lyrics ? "Editar letra" : "Adicionar letra";
  els.lyricsStatus.textContent = !track
    ? "Sem mídia"
    : !parsed.lines.length
      ? "Sem letra"
      : effectiveSynced
        ? "Letra sincronizada"
        : "Texto simples";
  els.lyricsDialog.dataset.synced = String(effectiveSynced);
  els.lyricsDialog.classList.remove("has-active");

  const hasLyrics = parsed.lines.length > 0;
  els.lyricsScroll.hidden = !hasLyrics;
  els.lyricsEmpty.hidden = hasLyrics;
  els.lyricsScroll.replaceChildren();

  if (!hasLyrics) {
    els.lyricsEmptyTitle.textContent = track
      ? "Sem letra para esta música"
      : "Nenhuma mídia em reprodução";
    els.lyricsEmptyText.textContent = track
      ? "Adicione um arquivo .lrc sincronizado ou cole o texto para acompanhar a reprodução."
      : "Escolha uma música na biblioteca para ver ou adicionar a letra.";
  } else {
    const fragment = document.createDocumentFragment();
    for (const line of parsed.lines) {
      const node = document.createElement(effectiveSynced ? "button" : "p");
      node.className = "lyric-line";
      node.textContent = line.text || "♪";

      if (effectiveSynced) {
        node.type = "button";
        node.dataset.time = String(line.time);
        node.title = `Ir para ${formatTime(line.time)}`;
        node.setAttribute("aria-label", `${line.text || "Linha"} — ir para ${formatTime(line.time)}`);
        node.addEventListener("click", () => seekToLyric(line.time));
      }

      lyricsView.lines.push({ ...line, element: node });
      fragment.append(node);
    }
    els.lyricsScroll.append(fragment);
  }

  syncLyricsStyleUI();

  if (hasLyrics) {
    window.requestAnimationFrame(() => {
      updateLyricsProgress(true);
      if (state.settings.lyricsStyle !== "clean") scrollActiveLyric(true);
    });
  }
}

function scrollActiveLyric(instant = false) {
  if (state.settings.lyricsStyle === "clean") return;
  const line = lyricsView.lines[lyricsView.activeIndex]?.element;
  if (!line) return;

  window.cancelAnimationFrame(lyricsScrollFrame);
  lyricsScrollFrame = window.requestAnimationFrame(() => {
    if (!els.lyricsDialog.open) return;
    const reduceMotion =
      state.settings.reduceMotion ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const ratio = state.settings.lyricsStyle === "stage" ? 0.5 : 0.36;
    const top =
      line.offsetTop -
      els.lyricsScroll.clientHeight * ratio +
      line.offsetHeight / 2;

    els.lyricsScroll.scrollTo({
      top: Math.max(0, top),
      behavior: instant || reduceMotion ? "auto" : "smooth"
    });
  });
}

function updateLyricsProgress(force = false) {
  if (!els.lyricsDialog.open || !lyricsView.synced || !lyricsView.lines.length) return;

  const track = currentTrack();
  if (!track || track.id !== lyricsView.trackId || isLiveTrack(track)) return;

  const currentTime = Number(audio.currentTime);
  if (!Number.isFinite(currentTime)) return;

  const index = AudioLyrics.findActive(lyricsView.lines, currentTime + 0.08);
  if (index === lyricsView.activeIndex && !force) return;

  lyricsView.activeIndex = index;
  lyricsView.lines.forEach((line, lineIndex) => {
    line.element.classList.toggle("is-active", lineIndex === index);
    line.element.classList.toggle("is-near", Math.abs(lineIndex - index) === 1);
  });
  els.lyricsDialog.classList.toggle("has-active", index >= 0);

  if (index >= 0) scrollActiveLyric(force);
}

function seekToLyric(time) {
  const track = currentTrack();
  if (!track || isLiveTrack(track) || !Number.isFinite(time)) return;

  const duration = Number.isFinite(audio.duration) ? audio.duration : time;
  audio.currentTime = Math.min(Math.max(time, 0), Math.max(duration - 0.05, 0));
  updateTimeline();
  updateLyricsProgress(true);
  saveProgressNow();
}

function setLyricsStyle(style, { persist = true } = {}) {
  if (!LYRICS_STYLES.has(style)) return;
  state.settings.lyricsStyle = style;
  syncLyricsStyleUI();
  if (persist) saveSettings();
  if (style !== "clean") scrollActiveLyric(true);
}

function openLyricsDialog() {
  const track = currentTrack();
  if (!track) {
    toast("Escolha uma música para ver a letra.");
    return;
  }

  renderLyrics();
  if (typeof els.lyricsDialog.showModal === "function") {
    els.lyricsDialog.showModal();
  } else {
    els.lyricsDialog.setAttribute("open", "");
  }

  window.requestAnimationFrame(() => {
    updateLyricsProgress(true);
    if (state.settings.lyricsStyle !== "clean") scrollActiveLyric(true);
    els.lyricsCloseBtn.focus();
  });
}

function openLyricsEditor() {
  const track = currentTrack();
  if (!track) {
    toast("Escolha uma música para adicionar a letra.");
    return;
  }

  els.lyricsEditorTitle.textContent = track.lyrics
    ? `Editar letra · ${track.title}`
    : `Adicionar letra · ${track.title}`;
  els.lyricsTextarea.value = track.lyrics || "";
  els.lyricsEditorFile.hidden = true;
  els.lyricsEditorFile.textContent = "";
  els.lyricsClearBtn.hidden = !track.lyrics;
  els.lyricsFileInput.value = "";

  if (typeof els.lyricsEditorDialog.showModal === "function") {
    els.lyricsEditorDialog.showModal();
  } else {
    els.lyricsEditorDialog.setAttribute("open", "");
  }

  window.setTimeout(() => els.lyricsTextarea.focus(), 30);
}

async function readLyricsEditorFile(file) {
  if (!file) return;
  if (!Number.isFinite(file.size) || file.size > MAX_LYRICS_CHARS * 4) {
    toast("O arquivo de letra é muito grande.");
    return;
  }

  try {
    const text = await file.slice(0, MAX_LYRICS_CHARS * 4).text();
    els.lyricsTextarea.value = text.replace(/\r\n?/g, "\n").slice(0, MAX_LYRICS_CHARS);
    els.lyricsEditorFile.textContent = file.name;
    els.lyricsEditorFile.hidden = false;
    els.lyricsTextarea.focus();
  } catch {
    toast("Não foi possível ler o arquivo de letra.");
  }
}

async function saveLyrics() {
  const track = currentTrack();
  if (!track) return;

  const text = els.lyricsTextarea.value.replace(/\r\n?/g, "\n").trim();
  if (text.length > MAX_LYRICS_CHARS) {
    toast("A letra é muito longa.");
    return;
  }

  els.lyricsEditorSave.disabled = true;
  try {
    if (text) {
      track.lyrics = text;
      track.lyricsSource = "manual";
    } else {
      delete track.lyrics;
      delete track.lyricsSource;
    }
    await putTrack(track);
  } catch {
    toast("Não foi possível salvar a letra.");
    return;
  } finally {
    els.lyricsEditorSave.disabled = false;
  }

  els.lyricsEditorDialog.close();
  if (els.lyricsDialog.open) renderLyrics();
  toast(text ? "Letra salva." : "Letra removida.");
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
  els.videoLiveBadge.hidden = !video || !isLiveTrack(track);
  document.body.classList.toggle("is-video", video);

  if (video) {
    audio.setAttribute("aria-label", `${track.live ? "Vídeo ao vivo" : "Vídeo"}: ${track.title}, de ${track.artist}`);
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
  els.lyricsBtn.disabled = !state.currentId;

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

  els.seek.disabled = !state.currentId || isLiveTrack(currentTrack());
  updateVolumeUI();
}

function updateMediaSessionPosition() {
  if (!("mediaSession" in navigator) || typeof navigator.mediaSession.setPositionState !== "function") return;
  const track = currentTrack();
  if (isLiveTrack(track)) return;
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
  const track = currentTrack();
  if (isLiveTrack(track) || audio.duration === Infinity) {
    els.currentTime.textContent = "";
    els.duration.textContent = "AO VIVO";
    els.seek.max = "0";
    els.seek.value = "0";
    els.seek.disabled = true;
    setRangeFill(els.seek, 0);
    return;
  }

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
  // A preferência controla apenas a restauração; o histórico continua sendo
  // gravado para alimentar "Limpar histórico" e a retomada futura.
  if (!metadataReady) return;
  const track = currentTrack();
  if (!track || track.id === discardProgressFor || isLiveTrack(track)) return;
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

function destroyMediaSource() {
  if (hlsInstance) {
    try {
      hlsInstance.destroy();
    } catch {
    }
    hlsInstance = null;
  }

  hlsReady = false;
  pendingAutoplay = false;

  if (audioUrl) {
    URL.revokeObjectURL(audioUrl);
    audioUrl = null;
  }

  audio.removeAttribute("src");
  try {
    audio.load();
  } catch {
  }
}

function applyStreamQuality() {
  if (!hlsInstance || !Array.isArray(hlsInstance.levels) || !hlsInstance.levels.length) return;

  const setting = state.settings.streamQuality;
  if (setting === "auto") {
    hlsInstance.autoLevelCapping = -1;
    hlsInstance.nextLevel = -1;
    return;
  }

  const maxHeight = Number(setting);
  if (!Number.isFinite(maxHeight)) return;

  let best = -1;
  let hasHeight = false;
  hlsInstance.levels.forEach((level, index) => {
    if (Number.isFinite(level.height) && level.height > 0) {
      hasHeight = true;
      if (level.height <= maxHeight) best = index;
    }
  });

  if (!hasHeight) return;
  if (best < 0) best = 0;

  hlsInstance.autoLevelCapping = best;
  hlsInstance.nextLevel = -1;
}

async function attachHlsTrack(track, token, autoplay) {
  let Hls;
  try {
    Hls = await loadHlsLibrary();
  } catch (error) {
    toast(error?.message || "Não foi possível carregar o suporte a HLS.");
    return false;
  }

  if (token !== loadToken) return false;

  if (!Hls.isSupported()) {
    if (audio.canPlayType("application/vnd.apple.mpegurl")) {
      audio.src = track.url;
      audio.load();
      if (autoplay) playAudio();
      return true;
    }
    toast("Este navegador não reproduz HLS.");
    return false;
  }

  hlsReady = false;
  pendingAutoplay = Boolean(autoplay);

  const instance = new Hls({
    enableWorker: false,
    lowLatencyMode: true,
    backBufferLength: 90
  });
  hlsInstance = instance;

  instance.on(Hls.Events.MEDIA_ATTACHED, () => {
    if (hlsInstance !== instance) return;
    instance.loadSource(track.url);
  });

  instance.on(Hls.Events.MANIFEST_PARSED, () => {
    if (hlsInstance !== instance) return;
    hlsReady = true;
    applyStreamQuality();
    if (pendingAutoplay) {
      pendingAutoplay = false;
      playAudio();
    }
  });

  instance.on(Hls.Events.ERROR, (event, data) => {
    if (hlsInstance !== instance || !data.fatal) return;

    if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !instance.networkRetried) {
      instance.networkRetried = true;
      try {
        instance.startLoad();
      } catch {
      }
      return;
    }

    if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !instance.mediaRetried) {
      instance.mediaRetried = true;
      try {
        instance.recoverMediaError();
      } catch {
      }
      return;
    }

    hlsReady = false;
    pendingAutoplay = false;
    state.playing = false;
    updatePlaybackUI();
    toast("Não foi possível carregar este stream.");
    warnMissingSiteAccess(currentTrack());
    try {
      instance.destroy();
    } catch {
    }
    if (hlsInstance === instance) hlsInstance = null;
  });

  try {
    instance.attachMedia(audio);
  } catch {
    toast("Não foi possível preparar este stream.");
    try {
      instance.destroy();
    } catch {
    }
    if (hlsInstance === instance) hlsInstance = null;
    return false;
  }

  return true;
}

async function playAudio() {
  if (!state.currentId) return;

  const track = currentTrack();
  if (track && isHlsTrack(track) && hlsInstance && !hlsReady) {
    pendingAutoplay = true;
    return;
  }

  if (!audio.getAttribute("src") && !hlsInstance) return;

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
  audio.pause();
  await exitVideoPip();
  metadataReady = false;
  state.currentId = track.id;
  saveState();

  let progress = null;
  if (state.settings.resumePlayback && !isLiveTrack(track)) {
    try {
      progress = await getProgress(track.id);
    } catch {
      progress = null;
    }
  }

  if (token !== loadToken) return;

  pendingResume = progress && Number.isFinite(progress.time) ? Math.max(0, progress.time) : 0;
  announceResume = Boolean(shouldAnnounce && autoplay);

  destroyMediaSource();
  audio.playbackRate = state.settings.defaultRate;

  if (track.url) {
    if (isHlsTrack(track)) {
      const attached = await attachHlsTrack(track, token, autoplay);
      if (token !== loadToken) return;
      if (!attached) {
        updateNowPlaying();
        updatePlaybackUI();
        updateControlStates();
        updateTimeline();
        return;
      }
    } else {
      audio.src = track.url;
      audio.load();
    }
  } else if (track.blob) {
    audioUrl = URL.createObjectURL(track.blob);
    audio.src = audioUrl;
    audio.load();
  } else if (track.fileHandle) {
    try {
      const file = await track.fileHandle.getFile();
      if (token !== loadToken) return;
      audioUrl = URL.createObjectURL(file);
      audio.src = audioUrl;
      audio.load();
    } catch {
      toast("Não foi possível acessar o arquivo. Abra Pastas vinculadas e atualize a pasta para autorizar o acesso.");
      updateNowPlaying();
      updatePlaybackUI();
      updateControlStates();
      updateTimeline();
      return;
    }
  } else {
    toast("Esta mídia não tem uma fonte reproduzível.");
    updateNowPlaying();
    updatePlaybackUI();
    updateControlStates();
    updateTimeline();
    return;
  }

  discardProgressFor = null;

  updateNowPlaying();
  updatePlaybackUI();
  updateControlStates();
  updateTimeline();

  if (autoplay && !isHlsTrack(track)) {
    await playAudio();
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
  audio.playbackRate = state.settings.defaultRate;
  const track = currentTrack();
  const live = isLiveTrack(track) || audio.duration === Infinity;
  const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;

  if (!live && state.settings.resumePlayback && pendingResume > 5 && duration && pendingResume < duration - 3) {
    const position = Math.min(pendingResume, Math.max(duration - 1, 0));
    audio.currentTime = position;

    if (announceResume) {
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

async function collectFolderFiles(directoryHandle, prefix = "", files = [], fileHandles = new Map()) {
  for await (const [name, handle] of directoryHandle.entries()) {
    const relativePath = prefix ? `${prefix}/${name}` : name;
    if (handle.kind === "directory") {
      await collectFolderFiles(handle, relativePath, files, fileHandles);
      continue;
    }

    if (handle.kind !== "file") continue;
    const file = await handle.getFile();
    Object.defineProperty(file, "alivePlayerRelativePath", { value: relativePath });
    files.push(file);
    fileHandles.set(relativePath, handle);
  }
  return { files, fileHandles };
}

async function getFolderPermission(folder, request = false) {
  let permission = await folder.handle.queryPermission({ mode: "read" });
  if (permission !== "granted" && request) {
    permission = await folder.handle.requestPermission({ mode: "read" });
  }
  return permission;
}

async function refreshLinkedFolder(folder, { requestPermission = true } = {}) {
  if (state.importing || folderScanInProgress) {
    toast("Aguarde a importação atual terminar.");
    return;
  }

  folderScanInProgress = true;
  try {
    const permission = await getFolderPermission(folder, requestPermission);
    if (permission !== "granted") {
      toast("O acesso foi negado. Autorize a pasta para atualizá-la.");
      return;
    }

    const { files, fileHandles } = await collectFolderFiles(folder.handle);
    await importFiles(files, { folder, fileHandles });
  } catch (error) {
    if (error?.name === "AbortError") return;
    toast("Não foi possível ler esta pasta. Verifique se ela ainda está disponível.");
  } finally {
    folderScanInProgress = false;
    await renderLinkedFolders();
  }
}

async function linkFolder() {
  if (state.importing || folderScanInProgress) {
    toast("Aguarde a importação atual terminar.");
    return;
  }

  if (typeof window.showDirectoryPicker !== "function") {
    toast("A seleção de pastas vinculadas não é compatível com este navegador.");
    return;
  }

  try {
    const handle = await window.showDirectoryPicker({ mode: "read" });
    const folders = await getAllFolders();
    let folder = null;
    for (const existing of folders) {
      if (await existing.handle.isSameEntry(handle)) {
        folder = { ...existing, handle, name: handle.name, updatedAt: Date.now() };
        break;
      }
    }

    if (!folder) {
      folder = {
        id: crypto.randomUUID(),
        name: handle.name,
        handle,
        addedAt: Date.now(),
        updatedAt: Date.now()
      };
    }

    await putFolder(folder);
    await renderLinkedFolders();
    await refreshLinkedFolder(folder, { requestPermission: false });
  } catch (error) {
    if (error?.name !== "AbortError") {
      toast("Não foi possível vincular esta pasta.");
    }
  }
}

async function renderLinkedFolders() {
  let folders;
  try {
    folders = await getAllFolders();
  } catch {
    toast("Não foi possível carregar as pastas vinculadas.");
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const folder of folders) {
    const row = document.createElement("div");
    row.className = "folder-link-row";

    const info = document.createElement("div");
    info.className = "folder-link-info";

    const name = document.createElement("strong");
    name.textContent = folder.name;

    const status = document.createElement("small");
    const count = state.tracks.filter((track) => track.linkedFolderId === folder.id).length;
    try {
      const permission = await getFolderPermission(folder);
      status.textContent = permission === "granted"
        ? `${count} ${count === 1 ? "mídia" : "mídias"} · acesso permitido`
        : `${count} ${count === 1 ? "mídia" : "mídias"} · autorização necessária`;
    } catch {
      status.textContent = `${count} ${count === 1 ? "mídia" : "mídias"} · pasta indisponível`;
    }

    info.append(name, status);

    const actions = document.createElement("div");
    actions.className = "folder-link-actions";

    const refresh = document.createElement("button");
    refresh.className = "btn btn-small";
    refresh.type = "button";
    refresh.textContent = "Atualizar";
    refresh.addEventListener("click", () => refreshLinkedFolder(folder));

    const unlink = document.createElement("button");
    unlink.className = "btn btn-danger btn-small";
    unlink.type = "button";
    unlink.textContent = "Desvincular";
    unlink.addEventListener("click", () => {
      openConfirm({
        title: "Desvincular pasta?",
        text: `“${folder.name}” e suas mídias vinculadas serão removidas da biblioteca. Os arquivos originais não serão apagados.`,
        confirmLabel: "Desvincular",
        onConfirm: () => unlinkFolder(folder)
      });
    });

    actions.append(refresh, unlink);
    row.append(info, actions);
    fragment.append(row);
  }
  els.linkedFoldersEmpty.hidden = folders.length > 0;
  els.linkedFoldersList.replaceChildren(fragment);
}

function stopCurrentTrack(id) {
  if (id !== state.currentId) return false;
  loadToken++;
  discardProgressFor = id;
  audio.pause();
  metadataReady = false;
  state.currentId = null;
  state.playing = false;
  pendingResume = 0;
  destroyMediaSource();
  discardProgressFor = null;
  updateNowPlaying();
  updatePlaybackUI();
  updateTimeline();
  return true;
}

async function unlinkFolder(folder) {
  const linkedTracks = state.tracks.filter((track) => track.linkedFolderId === folder.id);
  const currentWasLinked = linkedTracks.some((track) => track.id === state.currentId);
  if (currentWasLinked) stopCurrentTrack(state.currentId);

  try {
    await deleteFolder(folder.id);
    for (const track of linkedTracks) {
      await clearProgress(track.id);
      releaseTrackArtwork(track.id);
    }
    state.tracks = await getAllTracks();
    saveState();
    renderLibrary();
    updateNowPlaying();
    updateSettingsInfo();
    await renderLinkedFolders();
    toast("Pasta desvinculada. Os arquivos originais foram mantidos.");
  } catch {
    toast("Não foi possível desvincular esta pasta.");
  }
}

function setImportingUI(importing, total = 0) {
  els.addFiles.disabled = importing;
  els.addFolder.disabled = importing;
  els.foldersBtn.disabled = importing;
  els.emptyAddFiles.disabled = importing;
  els.emptyAddFolder.disabled = importing;
  els.emptyFoldersBtn.disabled = importing;
  els.foldersLink.disabled = importing;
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

async function importFiles(fileList, { folder = null, fileHandles = new Map() } = {}) {
  if (state.importing || (folderScanInProgress && !folder)) {
    toast("A importação atual ainda está em andamento.");
    return;
  }

  const allFiles = Array.from(fileList || []);
  const files = allFiles.filter(isMediaFile);
  if (!files.length) {
    if (folder) {
      try {
        const linked = state.tracks.filter((track) => track.linkedFolderId === folder.id);
        for (const track of linked) {
          if (stopCurrentTrack(track.id)) saveState();
          await deleteTrack(track.id);
          await clearProgress(track.id);
          releaseTrackArtwork(track.id);
        }
        state.tracks = await getAllTracks();
        renderLibrary();
        toast("Nenhuma mídia compatível encontrada; a pasta vinculada foi atualizada.");
      } catch {
        toast("Não foi possível atualizar a biblioteca desta pasta.");
      }
      return;
    }

    toast("Nenhum arquivo de áudio ou vídeo compatível foi encontrado.");
    return;
  }

  const sidecars = buildSidecarIndex(allFiles);
  state.importing = true;
  importController = new AbortController();
  const signal = importController.signal;
  setImportingUI(true, files.length);

  let added = 0;
  let duplicates = 0;
  let failed = 0;
  let updated = 0;
  let importError = false;
  let cancelled = false;
  const encounteredFolderPaths = new Set();

  try {
    const existing = await getAllTracks();
    const { seen, legacySeen } = buildFingerprintIndex(existing);
    const linkedByPath = new Map(
      folder
        ? existing
            .filter((track) => track.linkedFolderId === folder.id)
            .map((track) => [track.relativePath, track])
        : []
    );

    const base = Date.now();

    for (let index = 0; index < files.length; index++) {
      if (signal.aborted) {
        cancelled = true;
        break;
      }

      const file = files[index];
      updateImportProgress(index + 1, files.length);
      const relativePath = folder ? getRelativePath(file) : "";
      const linkedTrack = folder ? linkedByPath.get(relativePath) : null;
      const sidecarSignature = folder ? getSidecarSignature(file, sidecars) : "";
      if (folder) encounteredFolderPaths.add(relativePath);

      if (
        folder &&
        linkedTrack &&
        linkedTrack.size === file.size &&
        linkedTrack.lastModified === file.lastModified &&
        linkedTrack.sidecarSignature === sidecarSignature
      ) {
        linkedTrack.fileHandle = fileHandles.get(relativePath);
        try {
          await putTrack(linkedTrack);
          duplicates++;
        } catch {
          failed++;
        }
        continue;
      }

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
      if (!folder && (seen.has(fingerprint) || legacySeen.has(legacy))) {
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
      let lyrics = String(metadata.lyrics || "").trim();
      let lyricsSource = lyrics ? "embedded" : "";

      if (!artwork) {
        const coverSidecar = findCoverSidecar(file, sidecars);
        if (coverSidecar) artwork = sidecarCoverBlob(coverSidecar);
      }

      if (!artwork && kind === "video") {
        artwork = await captureVideoThumbnail(file, signal);
        if (signal.aborted) {
          cancelled = true;
          break;
        }
      }

      if (!lyrics) {
        const lyricsSidecar = findLyricsSidecar(file, sidecars);
        if (lyricsSidecar) {
          lyrics = (await readLyricsSidecar(lyricsSidecar)).trim();
          if (lyrics) lyricsSource = "lrc";
          if (signal.aborted) {
            cancelled = true;
            break;
          }
        }
      }

      const track = {
        id: linkedTrack?.id || crypto.randomUUID(),
        title: metadata.title || parsed.title,
        artist: metadata.artist || parsed.artist,
        album: metadata.album || "",
        fileName: file.name,
        fingerprint: folder ? `folder:${folder.id}:${relativePath}` : fingerprint,
        duration: media.duration,
        size: file.size,
        lastModified: Number.isFinite(file.lastModified) ? file.lastModified : 0,
        type: file.type || "",
        kind,
        addedAt: base + (files.length - index)
      };

      if (folder) {
        track.linkedFolderId = folder.id;
        track.relativePath = relativePath;
        track.sidecarSignature = sidecarSignature;
        track.fileHandle = fileHandles.get(relativePath);
      } else {
        track.blob = file;
      }

      if (artwork) track.artwork = artwork;
      if (lyrics) {
        track.lyrics = lyrics;
        track.lyricsSource = lyricsSource;
      }

      try {
        await putTrack(track);
        if (folder) {
          if (linkedTrack) updated++;
          else added++;
        } else {
          seen.add(fingerprint);
          if (fallbackToLegacy) {
            seen.add(legacy);
            legacySeen.add(legacy);
          }
          added++;
        }
      } catch {
        failed++;
      }

      if (index % 8 === 0) {
        await new Promise((resolve) => window.setTimeout(resolve, 0));
      }
    }

    if (folder && !cancelled) {
      for (const track of linkedByPath.values()) {
        if (encounteredFolderPaths.has(track.relativePath)) continue;
        if (stopCurrentTrack(track.id)) saveState();
        await deleteTrack(track.id);
        await clearProgress(track.id);
        releaseTrackArtwork(track.id);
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
  if (cancelled) parts.push(folder ? "Atualização cancelada" : "Importação cancelada");
  if (added) parts.push(`${added} ${added === 1 ? "mídia adicionada" : "mídias adicionadas"}`);
  if (updated) parts.push(`${updated} ${updated === 1 ? "mídia atualizada" : "mídias atualizadas"}`);
  if (duplicates) {
    parts.push(
      folder
        ? `${duplicates} ${duplicates === 1 ? "mídia já estava atualizada" : "mídias já estavam atualizadas"}`
        : `${duplicates} já ${duplicates === 1 ? "estava" : "estavam"} na biblioteca`
    );
  }
  if (failed) parts.push(`${failed} ${failed === 1 ? "não suportado" : "não suportados"}`);

  toast(parts.length ? parts.join(" · ") : "Nada foi importado.", { duration: 4600 });
}

function openRemoveDialog(track) {
  pendingRemoval = track;

  if (!state.settings.confirmRemoval) {
    removeTrack(track.id);
    return;
  }

  els.removeDialogText.textContent = track.linkedFolderId
    ? `“${track.title}” será removido da biblioteca, mas voltará quando a pasta vinculada for atualizada. Desvincule a pasta para remover todos os itens dela.`
    : `“${track.title}” será removido da sua biblioteca. Essa ação não pode ser desfeita.`;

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
    state.currentId = null;
    state.playing = false;
    pendingResume = 0;
    destroyMediaSource();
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
  toast(
    track.linkedFolderId
      ? "Item removido da biblioteca até a próxima atualização da pasta."
      : "Item removido da biblioteca."
  );
}

function handleGlobalKeydown(event) {
  if (
    els.removeDialog.open ||
    els.foldersDialog.open ||
    els.streamDialog.open ||
    els.settingsDialog.open ||
    els.installDialog.open ||
    els.confirmDialog.open ||
    els.lyricsDialog.open ||
    els.lyricsEditorDialog.open
  ) {
    return;
  }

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

  if (event.key.toLowerCase() === "l") {
    event.preventDefault();
    openLyricsDialog();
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
      if (!state.currentId || isLiveTrack(currentTrack()) || !Number.isFinite(details.seekTime)) return;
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

async function loadSettings() {
  try {
    const stored = await chrome.storage.local.get(SETTINGS_KEY);
    state.settings = sanitizeSettings(stored[SETTINGS_KEY]);
  } catch {
    state.settings = { ...DEFAULT_SETTINGS };
  }
}

function applySettings() {
  document.body.classList.toggle("reduce-motion", Boolean(state.settings.reduceMotion));
  const rate = Number(state.settings.defaultRate) || 1;
  if (audio.playbackRate !== rate) audio.playbackRate = rate;
  applyStreamQuality();
  syncLyricsStyleUI();
}

function saveSettings() {
  try {
    chrome.storage.local.set({ [SETTINGS_KEY]: state.settings }).catch(() => {
    });
  } catch {
  }
  applySettings();
}

function syncSettingsUI() {
  els.settingResume.checked = state.settings.resumePlayback;
  els.settingRate.value = String(state.settings.defaultRate);
  els.settingQuality.value = state.settings.streamQuality;
  els.settingConfirmRemove.checked = state.settings.confirmRemoval;
  els.settingReduceMotion.checked = state.settings.reduceMotion;

  const version = document.querySelector('meta[name="aliveplayer-version"]')?.content || "1.6.0";
  els.settingsVersion.textContent = `Versão ${version}`;
  updateSettingsInfo();
}

async function updateSettingsInfo() {
  const total = state.tracks.length;
  els.settingsLibraryInfo.textContent = total
    ? `${total} ${total === 1 ? "mídia salva" : "mídias salvas"}.`
    : "Nenhuma mídia salva.";
  els.clearLibraryBtn.disabled = total === 0;

  try {
    const all = await chrome.storage.local.get(null);
    const count = Object.keys(all).filter((key) => key.startsWith(PROGRESS_PREFIX)).length;
    els.settingsProgressInfo.textContent = count
      ? `${count} ${count === 1 ? "ponto salvo" : "pontos salvos"}.`
      : "Nenhum ponto salvo.";
    els.clearHistoryBtn.disabled = count === 0;
  } catch {
    els.settingsProgressInfo.textContent = "Remove os pontos salvos de todas as mídias.";
    els.clearHistoryBtn.disabled = false;
  }
}

function openSettingsDialog() {
  syncSettingsUI();
  if (typeof els.settingsDialog.showModal === "function") {
    els.settingsDialog.showModal();
  } else {
    els.settingsDialog.setAttribute("open", "");
  }
  window.setTimeout(() => els.settingsClose.focus(), 30);
}

function isAppInstalled() {
  return (
    (typeof window.matchMedia === "function" &&
      window.matchMedia("(display-mode: standalone)").matches) ||
    navigator.standalone === true
  );
}

function updateAppInstallUI() {
  const installed = isAppInstalled();

  // O botão fica sempre disponível: sem beforeinstallprompt ele abre o guia com
  // os passos do menu do Chrome, que é o único caminho em chrome-extension://.
  els.appInstallBtn.hidden = installed;
  els.appInstallBtn.textContent = deferredInstallPrompt ? "Instalar app" : "Como instalar";

  if (installed) {
    els.appInstallInfo.textContent =
      "Para fixar: abra o launcher do ChromeOS, clique com o botão direito em AlivePlayer e escolha Fixar na prateleira.";
  } else if (deferredInstallPrompt) {
    els.appInstallInfo.textContent =
      "Instale o app e depois abra o launcher do ChromeOS, clique com o botão direito em AlivePlayer e escolha Fixar na prateleira.";
  } else if (location.protocol === "chrome-extension:") {
    els.appInstallInfo.textContent =
      "Extensões do Chrome nunca aparecem na gaveta de apps do ChromeOS. Use Como instalar para abrir a versão web e fixá-la na prateleira.";
  } else {
    els.appInstallInfo.textContent =
      "Use o menu do Chrome para instalar o AlivePlayer. Toque em Como instalar para ver os passos.";
  }
}

function openInstallGuide() {
  els.installIntro.textContent =
    location.protocol === "chrome-extension:"
      ? "Esta tela está aberta como extensão do Chrome, e o ChromeOS não coloca extensões na gaveta de apps. Para ter o AlivePlayer no launcher, instale a versão web como app."
      : "O ChromeOS só coloca na gaveta de apps os sites instalados como app. Siga os passos abaixo.";

  if (typeof els.installDialog.showModal === "function") {
    els.installDialog.showModal();
  } else {
    els.installDialog.setAttribute("open", "");
  }
  window.setTimeout(() => els.installClose.focus(), 30);
}

async function installApp() {
  if (!deferredInstallPrompt) {
    openInstallGuide();
    return;
  }

  const installPrompt = deferredInstallPrompt;
  deferredInstallPrompt = null;
  updateAppInstallUI();

  try {
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice && choice.outcome !== "accepted") openInstallGuide();
  } catch {
    openInstallGuide();
  }
}

const SHORTCUT_ACTIONS = {
  search: () => {
    els.searchInput.focus();
    els.searchInput.select();
  },
  link: () => openStreamDialog(),
  settings: () => openSettingsDialog()
};

// Os atalhos do app instalado chegam como ?action=...; a ação roda uma vez e
// sai da URL, para que recarregar ou trocar para o app não a repita.
function runShortcutAction() {
  let action = null;
  try {
    action = new URLSearchParams(location.search).get("action");
  } catch {
    return;
  }

  if (!action || !SHORTCUT_ACTIONS[action]) return;

  try {
    history.replaceState(null, "", location.pathname);
  } catch {
  }

  window.setTimeout(() => {
    try {
      SHORTCUT_ACTIONS[action]();
    } catch {
    }
  }, 120);
}

function openConfirm({ title, text, confirmLabel = "Confirmar", onConfirm }) {
  els.confirmTitle.textContent = title;
  els.confirmText.textContent = text;
  els.confirmOk.textContent = confirmLabel;
  pendingConfirmAction = onConfirm;

  if (typeof els.confirmDialog.showModal === "function") {
    els.confirmDialog.showModal();
  } else {
    const action = pendingConfirmAction;
    pendingConfirmAction = null;
    action?.();
  }
}

async function clearPlaybackHistory() {
  try {
    const all = await chrome.storage.local.get(null);
    const keys = Object.keys(all).filter((key) => key.startsWith(PROGRESS_PREFIX));
    if (keys.length) await chrome.storage.local.remove(keys);
    toast("Histórico de reprodução limpo.");
    updateSettingsInfo();
  } catch {
    toast("Não foi possível limpar o histórico.");
  }
}

async function clearLibrary() {
  if (state.importing) {
    toast("Aguarde a importação terminar antes de apagar a biblioteca.");
    return;
  }

  audio.pause();
  loadToken++;
  state.currentId = null;
  state.playing = false;
  metadataReady = false;
  pendingResume = 0;
  discardProgressFor = null;
  destroyMediaSource();

  try {
    const database = await openDatabase();
    await new Promise((resolve, reject) => {
      const transaction = database.transaction([STORE, FOLDER_STORE], "readwrite");
      transaction.objectStore(STORE).clear();
      transaction.objectStore(FOLDER_STORE).clear();
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error("Limpeza cancelada."));
    });

    const all = await chrome.storage.local.get(null);
    const keys = Object.keys(all).filter((key) => key.startsWith(PROGRESS_PREFIX));
    if (keys.length) await chrome.storage.local.remove(keys);
  } catch {
    toast("Não foi possível apagar a biblioteca.");
    return;
  }

  for (const url of coverUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  coverUrlCache.clear();
  artworkCache.clear();

  state.tracks = [];
  searchTerm = "";
  els.searchInput.value = "";
  els.clearSearch.hidden = true;
  persistState();
  renderLibrary();
  await renderLinkedFolders();
  updateNowPlaying();
  updateTimeline();
  updateControlStates();
  updateSettingsInfo();
  toast("Biblioteca apagada.");
}

function bindEvents() {
  const openFiles = () => els.fileInput.click();
  const openFolder = () => els.folderInput.click();
  const openFolders = () => {
    renderLinkedFolders();
    if (typeof els.foldersDialog.showModal === "function") {
      els.foldersDialog.showModal();
    } else {
      els.foldersDialog.setAttribute("open", "");
    }
  };

  els.addFiles.addEventListener("click", openFiles);
  els.emptyAddFiles.addEventListener("click", openFiles);
  els.addFolder.addEventListener("click", openFolder);
  els.emptyAddFolder.addEventListener("click", openFolder);
  els.foldersBtn.addEventListener("click", openFolders);
  els.emptyFoldersBtn.addEventListener("click", openFolders);
  els.foldersClose.addEventListener("click", () => els.foldersDialog.close());
  els.foldersLink.addEventListener("click", linkFolder);
  els.foldersDialog.addEventListener("click", (event) => {
    if (event.target === els.foldersDialog) els.foldersDialog.close();
  });
  els.addStream.addEventListener("click", openStreamDialog);
  els.emptyAddStream.addEventListener("click", openStreamDialog);
  els.settingsBtn.addEventListener("click", openSettingsDialog);
  els.appInstallBtn.addEventListener("click", installApp);
  els.installClose.addEventListener("click", () => els.installDialog.close());
  els.installDialog.addEventListener("click", (event) => {
    if (event.target === els.installDialog) els.installDialog.close();
  });
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    updateAppInstallUI();
  });
  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    updateAppInstallUI();
  });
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

  els.lyricsBtn.addEventListener("click", openLyricsDialog);

  els.lyricsCloseBtn.addEventListener("click", () => {
    els.lyricsDialog.close();
  });

  els.lyricsDialog.addEventListener("click", (event) => {
    if (event.target === els.lyricsDialog) {
      els.lyricsDialog.close();
    }
  });

  els.lyricsDialog.addEventListener("close", () => {
    window.cancelAnimationFrame(lyricsScrollFrame);
    lyricsView.activeIndex = -1;
  });

  els.lyricsStyles.addEventListener("click", (event) => {
    const button = event.target.closest(".lyrics-style");
    if (!button) return;
    setLyricsStyle(button.dataset.style);
  });

  els.lyricsEditBtn.addEventListener("click", openLyricsEditor);
  els.lyricsAddBtn.addEventListener("click", openLyricsEditor);

  els.lyricsEditorCancel.addEventListener("click", () => {
    els.lyricsEditorDialog.close();
  });

  els.lyricsEditorDialog.addEventListener("click", (event) => {
    if (event.target === els.lyricsEditorDialog) {
      els.lyricsEditorDialog.close();
    }
  });

  els.lyricsEditorSave.addEventListener("click", () => {
    saveLyrics().catch(() => {
      toast("Não foi possível salvar a letra.");
    });
  });

  els.lyricsImportBtn.addEventListener("click", () => {
    els.lyricsFileInput.click();
  });

  els.lyricsFileInput.addEventListener("change", () => {
    const file = els.lyricsFileInput.files?.[0];
    els.lyricsFileInput.value = "";
    if (file) readLyricsEditorFile(file);
  });

  els.lyricsClearBtn.addEventListener("click", () => {
    els.lyricsTextarea.value = "";
    els.lyricsEditorFile.hidden = true;
    els.lyricsEditorFile.textContent = "";
    els.lyricsTextarea.focus();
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
    updateLyricsProgress();
    if (Date.now() - lastProgressSave >= PROGRESS_SAVE_INTERVAL) {
      saveProgressNow();
    }
  });

  audio.addEventListener("loadedmetadata", handleLoadedMetadata);
  audio.addEventListener("loadedmetadata", () => updateLyricsProgress(true));
  audio.addEventListener("durationchange", updateTimeline);
  audio.addEventListener("seeked", () => {
    updateTimeline();
    updateLyricsProgress(true);
    saveProgressNow();
  });

  audio.addEventListener("ended", () => {
    handleEnded().catch(() => {
    });
  });

  audio.addEventListener("error", () => {
    if (!state.currentId) return;
    if (hlsInstance) return;
    if (!audio.getAttribute("src")) return;
    metadataReady = false;
    state.playing = false;
    updatePlaybackUI();
    toast("Esta mídia não pôde ser reproduzida.");
    warnMissingSiteAccess(currentTrack());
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

  els.streamForm.addEventListener("submit", submitStream);

  els.streamCancel.addEventListener("click", () => {
    streamProbeController?.abort();
    els.streamDialog.close();
  });

  els.streamDialog.addEventListener("close", () => {
    streamProbeController?.abort();
    setStreamBusy(false);
  });

  els.streamDialog.addEventListener("click", (event) => {
    if (event.target === els.streamDialog) {
      streamProbeController?.abort();
      els.streamDialog.close();
    }
  });

  els.settingsClose.addEventListener("click", () => {
    els.settingsDialog.close();
  });

  els.settingsDialog.addEventListener("click", (event) => {
    if (event.target === els.settingsDialog) {
      els.settingsDialog.close();
    }
  });

  els.settingResume.addEventListener("change", () => {
    state.settings.resumePlayback = els.settingResume.checked;
    saveSettings();
  });

  els.settingRate.addEventListener("change", () => {
    const rate = Number(els.settingRate.value);
    state.settings.defaultRate = RATE_VALUES.has(rate) ? rate : 1;
    saveSettings();
  });

  els.settingQuality.addEventListener("change", () => {
    state.settings.streamQuality = STREAM_QUALITY_VALUES.has(els.settingQuality.value)
      ? els.settingQuality.value
      : "auto";
    saveSettings();
  });

  els.settingConfirmRemove.addEventListener("change", () => {
    state.settings.confirmRemoval = els.settingConfirmRemove.checked;
    saveSettings();
  });

  els.settingReduceMotion.addEventListener("change", () => {
    state.settings.reduceMotion = els.settingReduceMotion.checked;
    saveSettings();
  });

  els.clearHistoryBtn.addEventListener("click", () => {
    openConfirm({
      title: "Limpar histórico?",
      text: "Todos os pontos de retomada serão removidos. A biblioteca e os arquivos continuam intactos.",
      confirmLabel: "Limpar",
      onConfirm: clearPlaybackHistory
    });
  });

  els.clearLibraryBtn.addEventListener("click", () => {
    const total = state.tracks.length;
    openConfirm({
      title: "Apagar biblioteca?",
      text: total
        ? `As ${total} ${total === 1 ? "mídia salva será removida" : "mídias salvas serão removidas"} deste dispositivo. Essa ação não pode ser desfeita.`
        : "A biblioteca já está vazia.",
      confirmLabel: "Apagar tudo",
      onConfirm: clearLibrary
    });
  });

  els.confirmCancel.addEventListener("click", () => {
    pendingConfirmAction = null;
    els.confirmDialog.close();
  });

  els.confirmOk.addEventListener("click", () => {
    const action = pendingConfirmAction;
    pendingConfirmAction = null;
    els.confirmDialog.close();
    action?.();
  });

  els.confirmDialog.addEventListener("close", () => {
    pendingConfirmAction = null;
  });

  els.confirmDialog.addEventListener("click", (event) => {
    if (event.target === els.confirmDialog) {
      els.confirmDialog.close();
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
  updateAppInstallUI();
  setupMediaSession();
  observePlayerHeight();
  await migrateLegacyStorage();
  await loadSettings();
  applySettings();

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
  audio.playbackRate = state.settings.defaultRate;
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
  runShortcutAction();
}

init().catch(() => {
  toast("Não foi possível iniciar o player.");
});
