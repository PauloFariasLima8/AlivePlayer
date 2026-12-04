# MusicPlay

Player offline de músicas e vídeos para Chrome (Manifest V3). A biblioteca, os arquivos e o progresso ficam somente no dispositivo — nenhum dado é enviado para a internet.

## Recursos

- Importação de arquivos ou pastas inteiras, inclusive por arrastar e soltar.
- Reprodução de áudio e vídeo em MP3, M4A, AAC, WAV, OGG, Opus, FLAC, WebM, WebA, MP4, M4V e OGV, conforme o suporte de codecs do Chrome.
- Área de vídeo integrada, com tela cheia e picture-in-picture quando o Chrome oferece suporte.
- Leitura de metadados e capa embutidos nos arquivos, com miniatura extraída do vídeo quando não há capa.
- Busca por título, artista, álbum ou nome do arquivo, com ordenação por recentes, nome e duração.
- Retomada automática da última faixa ou vídeo e da posição em que parou.
- Shuffle sem repetir itens até percorrer a fila, histórico de anterior/próxima e modos de repetição.
- Integração com Media Session: controles do sistema, teclado e fones Bluetooth.
- Atalhos: `/` foca a busca, `Espaço` reproduz/pausa, `←`/`→` avança ou volta 5 s, `M` silencia.
- Interface responsiva, tema escuro, diálogo de confirmação e mensagens de status.
- Funciona sem build e sem dependências de runtime.

## Instalação

1. Abra `chrome://extensions` no Chrome.
2. Ative o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta deste projeto.
4. Clique no ícone do MusicPlay. A primeira execução abre a página do player.

A versão mínima declarada é Chrome 109. Em versões anteriores ao Chrome 116, a localização da aba já aberta usa um fallback via `storage.session`; a partir da 116, a extensão encontra a página mesmo após reiniciar o navegador.

## Metadados suportados

| Formato | Título/artista/álbum | Capa |
| --- | --- | --- |
| MP3 | ID3v2.2, ID3v2.3, ID3v2.4 | APIC/PIC |
| M4A/MP4/M4V | átomos `©nam`, `©ART`, `aART`, `©alb` | `covr` |
| FLAC | Vorbis comments | bloco de imagem |
| OGG/Opus | Vorbis comments | `METADATA_BLOCK_PICTURE` |
| OGV | comentários Vorbis/Opus, quando presentes | `METADATA_BLOCK_PICTURE` |
| WAV | chunks `LIST/INFO` e ID3 embutido | ID3 embutido |
| WebM | nome do arquivo (sem leitura de tags) | capa gerada |

Quando não há tags, o nome do arquivo é usado como fallback. O padrão `Artista - Título` é reconhecido, com remoção de numeração inicial. Vídeos sem capa embutida usam um quadro do próprio vídeo como capa; se a extração falhar, usam uma arte gerada a partir do título.

## Vídeo

Vídeos usam o mesmo player, fila, busca, atalhos e retomada de progresso das músicas. O tipo é identificado pelo conteúdo do arquivo, então um WebM só de áudio continua sendo tratado como áudio. A reprodução depende dos codecs disponíveis no Chrome; arquivos com codecs não suportados não são importados.

Na visualização normal, os controles personalizados do MusicPlay continuam ativos. Em tela cheia, o Chrome exibe os controles nativos do vídeo. O botão de picture-in-picture aparece apenas quando o navegador oferece suporte.

## Armazenamento e privacidade

- **IndexedDB (`musicplay.tracks`):** arquivos de áudio/vídeo e capas.
- **`chrome.storage.local`:** preferências, última mídia e progresso por arquivo.
- **`chrome.storage.session`:** id da aba do player, usado como fallback para reabrir a mesma aba.
- Permissões: apenas `storage` e `unlimitedStorage`. Não há `tabs`, acesso a outros sites, scripts de conteúdo ou requisições de rede.
- A exclusão de uma mídia remove o blob do IndexedDB e o progresso associado.

## Estrutura

```
manifest.json      configuração da extensão
background.js      abre/foca a aba do player
player.html        estrutura da interface
player.css         estilos, área de vídeo e responsividade
metadata.js        parser de tags de mídia (sem dependências)
player.js          IndexedDB, importação, fila, reprodução e persistência
tests/             testes unitários do parser de metadados
```

## Desenvolvimento

Requer Node.js 18+ apenas para os testes:

```bash
npm test
```

Os testes constroem arquivos MP3/ID3, M4A/MP4/M4V, FLAC, OGG/Opus/OGV e WAV em memória e validam o parser. Não é necessário instalar dependências.

### Testar no navegador sem instalar a extensão

```bash
npm run demo
```

Abra `http://localhost:8000`. O servidor injeta `dev/web-shim.js`, que implementa `chrome.storage.local` sobre `localStorage`, permitindo testar importação, reprodução, miniaturas, fila e retomada. Nesse modo o service worker e o controle de aba única da extensão não são usados.

No GitHub Codespaces, use a porta `8000` encaminhada pelo editor ou o endereço `https://<nome-do-codespace>-8000.app.github.dev`.

## Limitações conhecidas

- A lista é renderizada inteira; bibliotecas com milhares de itens podem ficar pesadas.
- A importação é sequencial e valida um arquivo por vez (há botão de cancelar).
- O dedupe usa SHA-256 do conteúdo, mas arquivos maiores que 180 MB usam nome + tamanho e não têm metadados lidos.
- Metadados de vídeo são lidos em MP4/M4V; WebM usa o nome do arquivo e OGV depende dos comentários Vorbis/Opus presentes no contêiner.
- A miniatura de vídeos sem capa é extraída de um quadro próximo de 15% da duração; se o navegador não conseguir decodificar o quadro, usa-se a arte gerada.
- A tela cheia e o picture-in-picture usam os recursos do Chrome; em tela cheia, os controles nativos substituem os personalizados.
- Duas abas abertas manualmente não sincronizam o estado em tempo real; o botão da extensão sempre reutiliza a primeira aba encontrada.
- Tags em OGG só são lidas quando o pacote de comentários está nas primeiras 64 páginas (até 24 MB por pacote).

## Licença

Apache 2.0. Consulte [LICENSE](LICENSE).
