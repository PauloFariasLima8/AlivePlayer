const test = require("node:test");
const assert = require("node:assert/strict");

const {
  parse,
  findActive,
  buildSearchUrl,
  buildTranslationUrl,
  MAX_LYRICS_CHARS
} = require("../lyrics.js");

test("lê LRC, múltiplos timestamps, offset e ordena as linhas", () => {
  const result = parse(
    "[ti:Faixa]\n[offset:-500]\n[00:02.5][00:01.00]Linha A\n[00:03.250]Linha B"
  );

  assert.deepEqual(result, {
    synced: true,
    lines: [
      { time: 0.5, text: "Linha A" },
      { time: 2, text: "Linha A" },
      { time: 2.75, text: "Linha B" }
    ]
  });
});

test("mantém letras simples e ignora tags de metadados", () => {
  assert.deepEqual(parse("[ar:Artista]\r\nPrimeira linha\r\n\r\nSegunda linha"), {
    synced: false,
    lines: [
      { time: null, text: "Primeira linha" },
      { time: null, text: "Segunda linha" }
    ]
  });
});

test("localiza a linha sincronizada ativa antes, entre e após timestamps", () => {
  const { lines } = parse("[00:01.00]Uma\n[00:04.00]Duas");

  assert.equal(findActive(lines, 0), -1);
  assert.equal(findActive(lines, 2), 0);
  assert.equal(findActive(lines, 4), 1);
  assert.equal(findActive(lines, 8), 1);
  assert.equal(findActive([], 0), -1);
});

test("gera busca web codificando título e artista", () => {
  const url = new URL(buildSearchUrl("Amor & Paz", "Artista/Banda"));

  assert.equal(url.origin, "https://www.google.com");
  assert.equal(url.pathname, "/search");
  assert.equal(url.searchParams.get("q"), "Artista/Banda Amor & Paz letra lyrics");
});

test("gera link do Google Tradutor com a letra e destino em português", () => {
  const url = new URL(buildTranslationUrl("Love & peace\nSecond line"));

  assert.equal(url.origin, "https://translate.google.com");
  assert.equal(url.searchParams.get("sl"), "auto");
  assert.equal(url.searchParams.get("tl"), "pt");
  assert.equal(url.searchParams.get("text"), "Love & peace\nSecond line");
  assert.equal(url.searchParams.get("op"), "translate");
});

test("limita o tamanho processado e retorna vazio para texto em branco", () => {
  assert.equal(parse(" \n ").lines.length, 0);
  assert.equal(parse("x".repeat(MAX_LYRICS_CHARS + 1)).lines[0].text.length, MAX_LYRICS_CHARS);
});
