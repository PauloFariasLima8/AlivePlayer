const test = require("node:test");
const assert = require("node:assert/strict");

const {
  DEFAULT_SETTINGS,
  sanitizeSettings,
  sortTracks,
  filterTracks,
  parseTrackName,
  legacyFingerprint,
  buildFingerprintIndex,
  MAX_HASH_BYTES,
  createShuffleMemory,
  rememberShufflePosition,
  getAdjacentTrack
} = require("../core.js");

function track(id, title, extra = {}) {
  return {
    id,
    title,
    artist: "Artista",
    album: "",
    fileName: `${title}.mp3`,
    addedAt: 0,
    duration: 100,
    ...extra
  };
}

test("ordena por nome, duração e mais recentes", () => {
  const tracks = [
    track("a", "Zebra", { addedAt: 1, duration: 300 }),
    track("b", "Árvore", { addedAt: 3, duration: 120 }),
    track("c", "banana", { addedAt: 2, duration: 200 })
  ];

  assert.deepEqual(sortTracks(tracks, "name-asc").map((item) => item.id), ["b", "c", "a"]);
  assert.deepEqual(sortTracks(tracks, "name-desc").map((item) => item.id), ["a", "c", "b"]);
  assert.deepEqual(sortTracks(tracks, "duration").map((item) => item.id), ["b", "c", "a"]);
  assert.deepEqual(sortTracks(tracks, "recent").map((item) => item.id), ["b", "c", "a"]);
  assert.deepEqual(tracks.map((item) => item.id), ["a", "b", "c"], "não muta a lista original");
});

test("busca sem diferenciar acentos, caixa ou campos", () => {
  const tracks = [
    track("a", "Canção do Mar", { artist: "Gal Costa" }),
    track("b", "Oceano", { album: "Tropical" })
  ];

  assert.deepEqual(filterTracks(tracks, "name-asc", "cancao").map((item) => item.id), ["a"]);
  assert.deepEqual(filterTracks(tracks, "name-asc", "GAL").map((item) => item.id), ["a"]);
  assert.deepEqual(filterTracks(tracks, "name-asc", "tropical").map((item) => item.id), ["b"]);
  assert.equal(filterTracks(tracks, "name-asc", "").length, 2);
});

test("avança e volta na fila respeitando wrap", () => {
  const queue = [track("a", "A"), track("b", "B"), track("c", "C")];

  assert.equal(getAdjacentTrack(queue, "a", 1).id, "b");
  assert.equal(getAdjacentTrack(queue, "c", 1).id, "a");
  assert.equal(getAdjacentTrack(queue, "a", -1).id, "c");
  assert.equal(getAdjacentTrack(queue, "a", 1, { wrap: false }).id, "b");
  assert.equal(getAdjacentTrack(queue, "c", 1, { wrap: false }), null);
  assert.equal(getAdjacentTrack(queue, "a", -1, { wrap: false }), null);
  assert.equal(getAdjacentTrack(queue, "desconhecido", 1).id, "a");
  assert.equal(getAdjacentTrack([], "a", 1), null);
});

test("fila de um item só retorna o próprio item quando há wrap", () => {
  const queue = [track("a", "A")];

  assert.equal(getAdjacentTrack(queue, "a", 1).id, "a");
  assert.equal(getAdjacentTrack(queue, "a", 1, { wrap: false }), null);
});

test("aleatório percorre toda a fila antes de repetir", () => {
  const queue = ["a", "b", "c", "d"].map((id) => track(id, id.toUpperCase()));
  const memory = createShuffleMemory();
  const played = ["a"];

  for (let index = 0; index < 3; index++) {
    const next = getAdjacentTrack(queue, played[played.length - 1], 1, {
      shuffle: true,
      memory
    });
    assert.ok(next, "sempre escolhe um item");
    played.push(next.id);
  }

  assert.deepEqual([...played].sort(), ["a", "b", "c", "d"], "nenhum item repetido");
});

test("aleatório anterior usa o histórico e ignora itens removidos", () => {
  const queue = [track("a", "A"), track("b", "B"), track("c", "C")];
  const memory = createShuffleMemory();

  rememberShufflePosition(memory, "b");
  rememberShufflePosition(memory, "x");
  rememberShufflePosition(memory, "a");

  assert.equal(getAdjacentTrack(queue, "c", -1, { shuffle: true, memory }).id, "a");
  assert.equal(getAdjacentTrack(queue, "a", -1, { shuffle: true, memory }).id, "b");
});

test("índice de dedupe separa SHA-256 de registros legados", () => {
  const { seen, legacySeen } = buildFingerprintIndex([
    { fingerprint: "sha256:abc", fileName: "a.mp3", size: 10 },
    { fingerprint: "nome.mp3:20", fileName: "nome.mp3", size: 20 },
    { fingerprint: "sha256:def", fileName: "b.mp3", size: 30 },
    { fileName: "antigo.mp3", size: 40 },
    { fingerprint: "sha256:sem-nome", size: 50 }
  ]);

  assert.deepEqual([...seen].sort(), ["nome.mp3:20", "sha256:abc", "sha256:def", "sha256:sem-nome"]);
  assert.deepEqual([...legacySeen].sort(), ["antigo.mp3:40", "nome.mp3:20"]);
  assert.equal(legacyFingerprint("antigo.mp3", 40), "antigo.mp3:40");
  assert.equal(seen.has(legacyFingerprint("a.mp3", 10)), false);
});

test("itens grandes com SHA-256 também entram pelo nome+tamanho", () => {
  const { seen, legacySeen } = buildFingerprintIndex([
    {
      fingerprint: "sha256:grande",
      fileName: "grande.mp4",
      size: MAX_HASH_BYTES + 1
    },
    {
      fingerprint: "sha256:pequeno",
      fileName: "pequeno.mp4",
      size: MAX_HASH_BYTES
    }
  ]);

  assert.equal(seen.size, 2);
  assert.deepEqual([...legacySeen], ["grande.mp4:25165825"]);
  assert.equal(legacySeen.has("pequeno.mp4:25165824"), false);
});

test("configurações inválidas voltam ao padrão sem perder as válidas", () => {
  assert.deepEqual(sanitizeSettings(null), { ...DEFAULT_SETTINGS });

  const settings = sanitizeSettings({
    resumePlayback: false,
    defaultRate: 1.5,
    streamQuality: "720",
    confirmRemoval: false,
    reduceMotion: true,
    lyricsStyle: "stage"
  });
  assert.deepEqual(settings, {
    resumePlayback: false,
    defaultRate: 1.5,
    streamQuality: "720",
    confirmRemoval: false,
    reduceMotion: true,
    lyricsStyle: "stage"
  });

  const invalid = sanitizeSettings({
    resumePlayback: "sim",
    defaultRate: 3,
    streamQuality: "4k",
    confirmRemoval: 1,
    reduceMotion: "não",
    lyricsStyle: "neon"
  });
  assert.deepEqual(invalid, { ...DEFAULT_SETTINGS });

  assert.equal(sanitizeSettings({ defaultRate: "1.25" }).defaultRate, 1.25);
});

test("reconhece Artista - Título e remove numeração inicial", () => {
  assert.deepEqual(parseTrackName("07 Artista - Música.mp3"), {
    artist: "Artista",
    title: "Música"
  });
  assert.deepEqual(parseTrackName("01 - Só o nome.flac"), {
    artist: "Artista desconhecido",
    title: "Só o nome"
  });
  assert.deepEqual(parseTrackName("SemMetadados.mp3"), {
    artist: "Artista desconhecido",
    title: "SemMetadados"
  });
});
