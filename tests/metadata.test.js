const test = require("node:test");
const assert = require("node:assert/strict");

const { parse } = require("../metadata.js");

function syncSafe(value) {
  return Buffer.from([
    (value >> 21) & 0x7f,
    (value >> 14) & 0x7f,
    (value >> 7) & 0x7f,
    value & 0x7f
  ]);
}

function be32(value) {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32BE(value, 0);
  return buffer;
}

function le32(value) {
  const buffer = Buffer.alloc(4);
  buffer.writeUInt32LE(value, 0);
  return buffer;
}

function id3TextFrame(id, text, encoding = 3) {
  const body =
    encoding === 3
      ? Buffer.concat([Buffer.from([3]), Buffer.from(text, "utf8")])
      : Buffer.concat([Buffer.from([0]), Buffer.from(text, "latin1")]);
  return Buffer.concat([Buffer.from(id, "latin1"), be32(body.length), Buffer.from([0, 0]), body]);
}

function id3PictureFrame(picture, mime = "image/png") {
  const body = Buffer.concat([
    Buffer.from([0]),
    Buffer.from(`${mime}\0`, "latin1"),
    Buffer.from([3]),
    Buffer.from("\0", "latin1"),
    picture
  ]);
  return Buffer.concat([Buffer.from("APIC"), be32(body.length), Buffer.from([0, 0]), body]);
}

function id3FrameV22(id, body) {
  const size = Buffer.alloc(3);
  size.writeUIntBE(body.length, 0, 3);
  return Buffer.concat([Buffer.from(id, "latin1"), size, body]);
}

function id3TextFrameV22(id, text) {
  return id3FrameV22(id, Buffer.concat([Buffer.from([0]), Buffer.from(text, "latin1")]));
}

function id3PictureFrameV22(picture, format = "PNG") {
  return id3FrameV22(
    "PIC",
    Buffer.concat([
      Buffer.from([0]),
      Buffer.from(format, "latin1"),
      Buffer.from([3]),
      Buffer.from("\0", "latin1"),
      picture
    ])
  );
}

function id3FrameV24(id, body) {
  return Buffer.concat([
    Buffer.from(id, "latin1"),
    syncSafe(body.length),
    Buffer.from([0, 0]),
    body
  ]);
}

function id3PictureFrameV24(picture) {
  const body = Buffer.concat([
    Buffer.from([0]),
    Buffer.from("image/png\0", "latin1"),
    Buffer.from([3]),
    Buffer.from("\0", "latin1"),
    picture
  ]);
  return id3FrameV24("APIC", body);
}

function id3TextFrameV24(id, text) {
  return id3FrameV24(id, Buffer.concat([Buffer.from([3]), Buffer.from(text, "utf8")]));
}

function id3LyricsFrame(id, text, encoding = 3) {
  const encoded =
    encoding === 3
      ? Buffer.from(text, "utf8")
      : Buffer.from(text, "latin1");
  const body = Buffer.concat([
    Buffer.from([encoding]),
    Buffer.from("eng", "latin1"),
    Buffer.from([0]),
    encoded
  ]);
  return Buffer.concat([Buffer.from(id, "latin1"), be32(body.length), Buffer.from([0, 0]), body]);
}

function id3LyricsFrameV22(text) {
  const body = Buffer.concat([
    Buffer.from([3]),
    Buffer.from("eng", "latin1"),
    Buffer.from([0]),
    Buffer.from(text, "utf8")
  ]);
  return id3FrameV22("ULT", body);
}

function id3LyricsFrameV24(text) {
  const body = Buffer.concat([
    Buffer.from([3]),
    Buffer.from("eng", "latin1"),
    Buffer.from([0]),
    Buffer.from(text, "utf8")
  ]);
  return id3FrameV24("USLT", body);
}

function id3Tag(frames, version = 3) {
  const body = Buffer.concat(frames);
  const header = Buffer.concat([
    Buffer.from("ID3", "latin1"),
    Buffer.from([version, 0, 0]),
    syncSafe(body.length)
  ]);
  return Buffer.concat([header, body]);
}

function box(type, payload) {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(payload.length + 8, 0);
  Buffer.from(type, "latin1").copy(header, 4);
  return Buffer.concat([header, payload]);
}

function dataBox(dataType, value) {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(dataType, 0);
  return box("data", Buffer.concat([header, value]));
}

function mp4File(title, artist, album, cover, lyrics = "") {
  const items = [
    box("\u00a9nam", dataBox(1, Buffer.from(title, "utf8"))),
    box("\u00a9ART", dataBox(1, Buffer.from(artist, "utf8"))),
    box("\u00a9alb", dataBox(1, Buffer.from(album, "utf8")))
  ];
  if (cover) items.push(box("covr", dataBox(cover[0] === 0x89 ? 14 : 13, cover)));
  if (lyrics) items.push(box("\u00a9lyr", dataBox(1, Buffer.from(lyrics, "utf8"))));

  const ilst = box("ilst", Buffer.concat(items));
  const meta = box("meta", Buffer.concat([Buffer.alloc(4), box("hdlr", Buffer.alloc(24)), ilst]));
  const udta = box("udta", meta);
  const moov = box("moov", udta);
  const ftyp = box("ftyp", Buffer.from("M4A \0\0\0\0", "latin1"));
  return Buffer.concat([ftyp, moov]);
}

function flacFile(title, artist, album, cover, lyrics = "") {
  const comments = [
    `TITLE=${title}`,
    `ARTIST=${artist}`,
    `ALBUM=${album}`
  ];
  if (lyrics) comments.push(`LYRICS=${lyrics}`);
  const vendor = Buffer.from("AlivePlayer", "utf8");
  const commentBody = Buffer.concat([
    le32(vendor.length),
    vendor,
    le32(comments.length),
    ...comments.flatMap((entry) => {
      const value = Buffer.from(entry, "utf8");
      return [le32(value.length), value];
    })
  ]);

  const commentBlock = Buffer.concat([
    Buffer.from([0x04, 0x00, 0x00, 0x00]),
    commentBody
  ]);
  commentBlock[1] = (commentBody.length >> 16) & 0xff;
  commentBlock[2] = (commentBody.length >> 8) & 0xff;
  commentBlock[3] = commentBody.length & 0xff;

  const mime = Buffer.from("image/png", "latin1");
  const pictureBody = Buffer.concat([
    be32(3),
    be32(mime.length),
    mime,
    be32(0),
    be32(300),
    be32(300),
    be32(24),
    be32(0),
    be32(cover.length),
    cover
  ]);
  const pictureBlock = Buffer.concat([
    Buffer.from([0x86, 0x00, 0x00, 0x00]),
    pictureBody
  ]);
  pictureBlock[1] = (pictureBody.length >> 16) & 0xff;
  pictureBlock[2] = (pictureBody.length >> 8) & 0xff;
  pictureBlock[3] = pictureBody.length & 0xff;

  // O primeiro bloco não é o último; o bloco de imagem recebe o bit 0x80.
  pictureBlock[0] = 0x86;
  return Buffer.concat([Buffer.from("fLaC", "latin1"), commentBlock, pictureBlock]);
}

function oggPage(packets, sequence = 0) {
  const lacing = packets.map((packet) => {
    assert.ok(packet.length < 255);
    return packet.length;
  });
  const header = Buffer.alloc(27);
  header.write("OggS", 0, "latin1");
  header.writeUInt8(0, 4);
  header.writeUInt8(0, 5);
  header.writeBigUInt64LE(0n, 6);
  header.writeUInt32LE(1, 14);
  header.writeUInt32LE(sequence, 18);
  header.writeUInt32LE(0, 22);
  header.writeUInt8(lacing.length, 26);
  return Buffer.concat([
    header,
    Buffer.from(lacing),
    ...packets
  ]);
}

function opusFile(title, artist, album, lyrics = "") {
  const vendor = Buffer.from("AlivePlayer", "utf8");
  const comments = [`TITLE=${title}`, `ARTIST=${artist}`, `ALBUM=${album}`];
  if (lyrics) comments.push(`UNSYNCEDLYRICS=${lyrics}`);
  const tagsBody = Buffer.concat([
    Buffer.from("OpusTags", "latin1"),
    le32(vendor.length),
    vendor,
    le32(comments.length),
    ...comments.flatMap((entry) => {
      const value = Buffer.from(entry, "utf8");
      return [le32(value.length), value];
    })
  ]);

  const head = Buffer.concat([Buffer.from("OpusHead", "latin1"), Buffer.alloc(11)]);
  return Buffer.concat([oggPage([head, tagsBody])]);
}

function wavFile(title, artist, album) {
  const subchunks = [
    ["INAM", title],
    ["IART", artist],
    ["IPRD", album]
  ].map(([id, value]) => {
    const data = Buffer.from(value, "utf8");
    return Buffer.concat([
      Buffer.from(id, "latin1"),
      le32(data.length),
      data,
      data.length % 2 ? Buffer.from([0]) : Buffer.alloc(0)
    ]);
  });

  const info = Buffer.concat([Buffer.from("INFO", "latin1"), ...subchunks]);
  const list = Buffer.concat([
    Buffer.from("LIST", "latin1"),
    le32(info.length),
    info
  ]);
  const body = Buffer.concat([Buffer.from("WAVE", "latin1"), list]);
  return Buffer.concat([
    Buffer.from("RIFF", "latin1"),
    le32(body.length),
    body
  ]);
}

function wavFileWithId3(title, artist, album, cover) {
  const tag = id3Tag([
    id3TextFrame("TIT2", title),
    id3TextFrame("TPE1", artist),
    id3TextFrame("TALB", album),
    id3PictureFrame(cover)
  ]);
  const chunk = Buffer.concat([
    Buffer.from("id3 ", "latin1"),
    le32(tag.length),
    tag,
    tag.length % 2 ? Buffer.from([0]) : Buffer.alloc(0)
  ]);
  const body = Buffer.concat([Buffer.from("WAVE", "latin1"), chunk]);
  return Buffer.concat([
    Buffer.from("RIFF", "latin1"),
    le32(body.length),
    body
  ]);
}

const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
const jpeg = Buffer.from("ffd8ffe000104a46494600010100000100010000ffd9", "hex");

test("lê ID3v2.3 com texto e capa", () => {
  const metadata = parse(
    "faixa.mp3",
    id3Tag([
      id3TextFrame("TIT2", "Título ID3"),
      id3TextFrame("TPE1", "Artista ID3"),
      id3TextFrame("TALB", "Álbum ID3"),
      id3PictureFrame(png)
    ])
  );

  assert.equal(metadata.title, "Título ID3");
  assert.equal(metadata.artist, "Artista ID3");
  assert.equal(metadata.album, "Álbum ID3");
  assert.equal(metadata.artwork.type, "image/png");
  assert.ok(metadata.artwork.size > 0);
});

test("lê MP4/M4A com átomos de texto e covr", () => {
  const metadata = parse(
    "faixa.m4a",
    mp4File("Título MP4", "Artista MP4", "Álbum MP4", jpeg)
  );

  assert.equal(metadata.title, "Título MP4");
  assert.equal(metadata.artist, "Artista MP4");
  assert.equal(metadata.album, "Álbum MP4");
  assert.equal(metadata.artwork.type, "image/jpeg");
});

test("lê tags de vídeo MP4/M4V", () => {
  const metadata = parse(
    "video.m4v",
    mp4File("Título do Vídeo", "Artista do Vídeo", "Álbum do Vídeo", png)
  );

  assert.equal(metadata.title, "Título do Vídeo");
  assert.equal(metadata.artist, "Artista do Vídeo");
  assert.equal(metadata.album, "Álbum do Vídeo");
  assert.equal(metadata.artwork.type, "image/png");
});

test("lê FLAC com Vorbis comments e imagem", () => {
  const metadata = parse(
    "faixa.flac",
    flacFile("Título FLAC", "Artista FLAC", "Álbum FLAC", png)
  );

  assert.equal(metadata.title, "Título FLAC");
  assert.equal(metadata.artist, "Artista FLAC");
  assert.equal(metadata.album, "Álbum FLAC");
  assert.equal(metadata.artwork.type, "image/png");
});

test("lê OGG/OpusTags", () => {
  const metadata = parse(
    "faixa.opus",
    opusFile("Título Opus", "Artista Opus", "Álbum Opus")
  );

  assert.equal(metadata.title, "Título Opus");
  assert.equal(metadata.artist, "Artista Opus");
  assert.equal(metadata.album, "Álbum Opus");
});

test("lê tags de vídeo OGV pelo contêiner Ogg", () => {
  const metadata = parse(
    "video.ogv",
    opusFile("Título OGV", "Artista OGV", "Álbum OGV")
  );

  assert.equal(metadata.title, "Título OGV");
  assert.equal(metadata.artist, "Artista OGV");
  assert.equal(metadata.album, "Álbum OGV");
});

test("lê WAV INFO", () => {
  const metadata = parse(
    "faixa.wav",
    wavFile("Título WAV", "Artista WAV", "Álbum WAV")
  );

  assert.equal(metadata.title, "Título WAV");
  assert.equal(metadata.artist, "Artista WAV");
  assert.equal(metadata.album, "Álbum WAV");
});

test("lê ID3 embutido em WAV", () => {
  const metadata = parse(
    "faixa.wav",
    wavFileWithId3("Título WAV ID3", "Artista WAV ID3", "Álbum WAV ID3", png)
  );

  assert.equal(metadata.title, "Título WAV ID3");
  assert.equal(metadata.artist, "Artista WAV ID3");
  assert.equal(metadata.album, "Álbum WAV ID3");
  assert.equal(metadata.artwork.type, "image/png");
});

test("lê ID3v2.2 com texto e imagem", () => {
  const metadata = parse(
    "faixa.mp3",
    id3Tag(
      [
        id3TextFrameV22("TT2", "Título v2.2"),
        id3TextFrameV22("TP1", "Artista v2.2"),
        id3TextFrameV22("TAL", "Álbum v2.2"),
        id3PictureFrameV22(png)
      ],
      2
    )
  );

  assert.equal(metadata.title, "Título v2.2");
  assert.equal(metadata.artist, "Artista v2.2");
  assert.equal(metadata.album, "Álbum v2.2");
  assert.equal(metadata.artwork.type, "image/png");
});

test("lê ID3v2.4 com tamanho de quadro syncsafe maior que 127 bytes", () => {
  const largeCover = Buffer.concat([png, Buffer.alloc(300)]);
  const metadata = parse(
    "faixa.mp3",
    id3Tag(
      [
        id3PictureFrameV24(largeCover),
        id3TextFrameV24("TIT2", "Título v2.4"),
        id3TextFrameV24("TPE1", "Artista v2.4")
      ],
      4
    )
  );

  // O APIC tem mais de 127 bytes; se o tamanho syncsafe fosse lido como
  // big-endian comum, ele engoliria os quadros seguintes.
  assert.equal(metadata.title, "Título v2.4");
  assert.equal(metadata.artist, "Artista v2.4");
  assert.equal(metadata.artwork.type, "image/png");
});

test("não lança com entradas truncadas ou inválidas", () => {
  const tag = id3Tag([id3TextFrame("TIT2", "Truncada")]);

  assert.doesNotThrow(() => parse("faixa.mp3", tag.subarray(0, 8)));
  assert.doesNotThrow(() => parse("faixa.mp4", Buffer.from([0, 0, 0, 8, 0x66, 0x74, 0x79, 0x70])));
  assert.doesNotThrow(() => parse("faixa.ogg", Buffer.from("OggS", "latin1")));
  assert.equal(parse("faixa.mp3", Buffer.alloc(0)), null);
});

test("retorna null para arquivo sem metadados", () => {
  assert.equal(parse("desconhecido.bin", Buffer.from([1, 2, 3, 4])), null);
});

test("lê letra USLT embutida em ID3v2.3", () => {
  const lyrics = "[00:01.00] Primeira linha\n[00:05.50] Segunda linha";
  const metadata = parse(
    "faixa.mp3",
    id3Tag([
      id3TextFrame("TIT2", "Com letra"),
      id3LyricsFrame("USLT", lyrics)
    ])
  );

  assert.equal(metadata.title, "Com letra");
  assert.equal(metadata.lyrics, lyrics);
});

test("lê letra ULT embutida em ID3v2.2", () => {
  const metadata = parse(
    "faixa.mp3",
    id3Tag([id3LyricsFrameV22("Letra v2.2")], 2)
  );

  assert.equal(metadata.lyrics, "Letra v2.2");
});

test("lê letra USLT embutida em ID3v2.4", () => {
  const metadata = parse(
    "faixa.mp3",
    id3Tag([id3LyricsFrameV24("Letra v2.4")], 4)
  );

  assert.equal(metadata.lyrics, "Letra v2.4");
});

test("lê letra ©lyr embutida em MP4", () => {
  const metadata = parse(
    "faixa.m4a",
    mp4File("Título MP4", "Artista MP4", "Álbum MP4", null, "Letra do MP4")
  );

  assert.equal(metadata.lyrics, "Letra do MP4");
});

test("lê letra LYRICS em FLAC", () => {
  const metadata = parse(
    "faixa.flac",
    flacFile("Título FLAC", "Artista FLAC", "Álbum FLAC", png, "Letra do FLAC")
  );

  assert.equal(metadata.lyrics, "Letra do FLAC");
});

test("lê letra UNSYNCEDLYRICS em OGG/Opus", () => {
  const metadata = parse(
    "faixa.opus",
    opusFile("Título Opus", "Artista Opus", "Álbum Opus", "Letra do Opus")
  );

  assert.equal(metadata.lyrics, "Letra do Opus");
});

test("ignora letra vazia nos metadados", () => {
  const metadata = parse(
    "faixa.mp3",
    id3Tag([
      id3TextFrame("TIT2", "Sem letra"),
      id3LyricsFrame("USLT", "   \n\n")
    ])
  );

  assert.equal(metadata.title, "Sem letra");
  assert.equal(metadata.lyrics, undefined);
});
