# AlivePlayer

Player de músicas, vídeos e streams para Chrome (Manifest V3), com biblioteca local, retomada de progresso e uma interface no estilo dos apps da Apple.

A biblioteca, os arquivos e o progresso ficam no dispositivo. Nenhum dado é enviado para servidores do AlivePlayer. Streams são acessados diretamente na origem escolhida por você.

## Recursos

- Importação de arquivos ou pastas inteiras, inclusive por arrastar e soltar.
- Pastas vinculadas: mantém referências aos arquivos no local original e permite atualizar a biblioteca sem copiá-los.
- Reprodução de áudio e vídeo em MP3, M4A, AAC, WAV, OGG, Opus, FLAC, WebM, WebA, MP4, M4V e OGV, conforme o suporte de codecs do Chrome.
- Links diretos de áudio e vídeo (`.mp3`, `.mp4`, `.webm` etc.) e streams HLS (`.m3u8`) ao vivo ou sob demanda.
- Área de vídeo integrada, com tela cheia e picture-in-picture quando o Chrome oferece suporte.
- Leitura de metadados e capa embutidos nos arquivos, com miniatura extraída do vídeo quando não há capa.
- Capas e miniaturas na biblioteca e no player, com arte gerada quando não há imagem disponível.
- Visualizador de letras simples ou sincronizadas, com estilos **Limpa**, **Karaokê** e **Palco**.
- Busca por título, artista, álbum ou nome do arquivo, com ordenação por recentes, nome e duração.
- Retomada automática da última faixa ou vídeo e da posição em que parou.
- Shuffle sem repetir itens até percorrer a fila, histórico de anterior/próxima e modos de repetição.
- Integração com Media Session: controles do sistema, teclado e fones Bluetooth.
- Atalhos: `/` foca a busca, `Espaço` reproduz/pausa, `←`/`→` avança ou volta 5 s, `M` silencia.
- Configurações de retomada, velocidade padrão, qualidade máxima de HLS, redução de movimento, confirmação de remoção e limpeza de dados.
- Interface responsiva, tema claro ou escuro automático, vidro fosco, confirmação de ações e mensagens de status.
- Funciona sem build e sem dependências de runtime.

## Instalação

1. Abra `chrome://extensions` no Chrome.
2. Ative o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e selecione a pasta deste projeto.
4. Clique no ícone do AlivePlayer. A primeira execução abre a página do player.

A versão mínima declarada é Chrome 109. Em versões anteriores ao Chrome 116, a localização da aba já aberta usa um fallback via `storage.session`; a partir da 116, a extensão encontra a página mesmo após reiniciar o navegador.

## Streaming

Cole um link direto em **Link** ou arraste um arquivo `.m3u8` para a página. O player identifica o tipo de mídia, busca metadados quando possível e integra o stream à biblioteca como qualquer outro item.

| Tipo | Suporte |
| --- | --- |
| Áudio/vídeo direto (HTTP/HTTPS) | Sim |
| HLS (`.m3u8`) | Sim, via hls.js 1.7.4 vendorizado |
| HLS ao vivo | Sim; selo **AO VIVO**, seek desativado e progresso não salvo |
| DASH (`.mpd`) | Não |
| DRM (YouTube, Netflix, Spotify etc.) | Não |

Alguns servidores bloqueiam acesso por CORS, autenticação, cookies de terceiros ou URLs assinadas. Nesses casos o stream não carrega, mesmo que abra em outra aba. A extensão não contorna proteções de DRM nem extrai mídia de páginas reprodutoras.

## Configurações

O botão de engrenagem abre as preferências, salvas localmente:

- **Retomar de onde parou:** restaura a posição da última mídia.
- **Velocidade padrão:** aplica 0,75× a 2× a cada nova reprodução.
- **Qualidade máxima (HLS):** limita a resolução máxima do stream.
- **Reduzir movimento:** desativa animações e transições.
- **Confirmar antes de remover:** pede confirmação ao excluir uma mídia.
- **Limpar histórico:** remove progresso, item atual e fila.
- **Limpar biblioteca:** apaga todas as mídias e capas do dispositivo.

## Pastas vinculadas

Use **Vincular pasta** para escolher uma pasta e adicionar suas músicas e vídeos à biblioteca sem copiá-los para o armazenamento do AlivePlayer. O vínculo e as referências aos arquivos ficam neste dispositivo; a importação normal de arquivos e pastas continua disponível e continua copiando os arquivos para a biblioteca local.

Na janela **Pastas vinculadas**, use **Atualizar** para reler uma pasta e detectar arquivos adicionados, alterados ou removidos. O Chrome pode pedir autorização novamente. Se um arquivo vinculado não puder ser acessado após reiniciar o navegador, atualize a pasta e conceda a permissão solicitada. **Desvincular** remove a pasta e seus itens da biblioteca, sem apagar os arquivos originais. A atualização é manual; o player não monitora mudanças em tempo real.

## Capas e letras

As capas embutidas nos arquivos são exibidas na biblioteca e no player. Também é possível importar uma imagem junto com a música: imagens com o mesmo nome-base ou nomes como `cover`, `folder`, `front`, `album` e `artwork` são associadas à mídia da mesma pasta. Vídeos sem capa usam uma miniatura extraída do próprio vídeo.

Abra o botão de letra no player para ver a letra da mídia atual. Letras podem vir embutidas nos metadados, de arquivos `.lrc`/`.txt` importados junto com a música ou ser adicionadas no editor. Arquivos LRC com timestamps acompanham a reprodução e permitem avançar ao clicar numa linha. O estilo escolhido — **Limpa**, **Karaokê** ou **Palco** — fica salvo nas preferências locais.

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

Na visualização normal, os controles personalizados do AlivePlayer continuam ativos. Em tela cheia, o Chrome exibe os controles nativos do vídeo. O botão de picture-in-picture aparece apenas quando o navegador oferece suporte.

## Armazenamento e privacidade

- **IndexedDB (`aliveplayer.tracks`):** arquivos importados, capas, referências de streams e referências aos arquivos de pastas vinculadas.
- **IndexedDB (`aliveplayer.folders`):** handles e nomes das pastas vinculadas.
- **`chrome.storage.local`:** preferências (`ap:settings`), última mídia (`ap:state`) e progresso por arquivo (`ap:progress:*`).
- **`chrome.storage.session`:** id da aba do player, usado como fallback para reabrir a mesma aba.
- **Migração:** biblioteca de `musicplay.tracks` e chaves `mp:*` são importadas automaticamente para os novos nomes na primeira execução.
- **Permissões:** `storage`, `unlimitedStorage` e acesso HTTP/HTTPS para carregar links e streams escolhidos por você. Não há `tabs`, scripts de conteúdo nem coleta de dados.
- A exclusão de uma mídia importada remove seu blob do IndexedDB; para uma mídia vinculada, remove apenas a referência. Desvincular ou limpar a biblioteca não apaga os arquivos originais. A limpeza também revoga capas e miniaturas em memória.

## Estrutura

```
manifest.json       configuração da extensão
background.js       abre/foca a aba do player
player.html         estrutura da interface
player.css          estilos, área de vídeo e responsividade
metadata.js         parser de tags de mídia (sem dependências)
lyrics.js           parser de letras simples e LRC sincronizadas
player.js           IndexedDB, importação, streaming, fila e persistência
vendor/hls.min.js   motor HLS hls.js 1.7.4
vendor/hls.LICENSE  licença do hls.js
dev/                servidor e shim para testar no navegador
tests/              testes unitários dos parsers de metadados e letras
```

## Desenvolvimento

Requer Node.js 18+ apenas para os testes:

```bash
npm test
```

Os testes constroem arquivos de mídia em memória para validar os metadados e verificam a leitura de letras simples e LRC. Não é necessário instalar dependências.

### Testar no navegador sem instalar a extensão

```bash
npm run demo
```

Abra `http://localhost:8000`. O servidor injeta `dev/web-shim.js`, que implementa `chrome.storage.local` sobre `localStorage`, permitindo testar importação, reprodução, miniaturas, fila, streaming e retomada. Nesse modo o service worker e o controle de aba única da extensão não são usados.

No GitHub Codespaces, use a porta `8000` encaminhada pelo editor ou o endereço `https://<nome-do-codespace>-8000.app.github.dev`.

## Limitações conhecidas

- DASH (`.mpd`) e conteúdos protegidos por DRM não são suportados.
- Em HLS ao vivo, o seek fica desativado e o progresso não é salvo; a reprodução recomeça ao reabrir o item.
- A qualidade máxima de HLS depende do que o manifesto oferece e do suporte do Chrome aos codecs da variante.
- A lista é renderizada inteira; bibliotecas com milhares de itens podem ficar pesadas.
- A importação é sequencial e valida um arquivo por vez (há botão de cancelar).
- Pastas vinculadas dependem da API File System Access do Chrome e da permissão de leitura concedida pelo usuário; alterações só aparecem após atualizar a pasta.
- O dedupe usa SHA-256 do conteúdo, mas arquivos maiores que 180 MB usam nome + tamanho e não têm metadados lidos.
- Metadados de vídeo são lidos em MP4/M4V; WebM usa o nome do arquivo e OGV depende dos comentários Vorbis/Opus presentes no contêiner.
- A miniatura de vídeos sem capa é extraída de um quadro próximo de 15% da duração; se o navegador não conseguir decodificar o quadro, usa-se a arte gerada.
- A tela cheia e o picture-in-picture usam os recursos do Chrome; em tela cheia, os controles nativos substituem os personalizados.
- Duas abas abertas manualmente não sincronizam o estado em tempo real; o botão da extensão sempre reutiliza a primeira aba encontrada.
- Tags em OGG só são lidas quando o pacote de comentários está nas primeiras 64 páginas (até 24 MB por pacote).

## Licença

Apache 2.0. Consulte [LICENSE](LICENSE). O motor HLS vendorizado mantém sua própria licença em [vendor/hls.LICENSE](vendor/hls.LICENSE).
