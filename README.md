# AlivePlayer

Player de músicas, vídeos e streams para Chrome (Manifest V3), com biblioteca local, retomada de progresso e uma interface no estilo dos apps da Apple.

A biblioteca, os arquivos e o progresso ficam no dispositivo. Nenhum dado é enviado para servidores do AlivePlayer. Streams são acessados diretamente na origem escolhida por você.

## Versão 1.6.0

- Ícones de 192×192 e 512×512, com uma variante *maskable*, deixam o player instalável como app no ChromeOS.
- Atalhos do app instalado: **Buscar**, **Adicionar link** e **Configurações** abrem o player já na ação escolhida.
- O botão **Como instalar** fica sempre disponível e mostra os passos do menu do Chrome quando o prompt automático não aparece.
- Guia curto para colocar o AlivePlayer na gaveta de apps do Chromebook.

### Versão 1.5.1

- Permissões de acesso **por site**: o Chrome pede autorização apenas ao host do stream, no lugar do acesso a todos os sites.
- Cache do service worker restrito ao app shell; segmentos de mídia e requisições `Range` não são cacheados.
- Importação com memória limitada: arquivos até 24 MB são lidos inteiros; acima disso, só os primeiros 4 MB e o dedupe usa nome + tamanho.
- O progresso de reprodução é gravado independentemente da opção de retomar.
- Fila, aleatório, ordenação/busca, dedupe e preferências extraídos para `core.js`, com testes próprios.
- `npm run package` gera o zip de distribuição sem `dev/` e `tests/`.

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
4. Clique no ícone do AlivePlayer. A primeira execução abre o player em uma janela independente.

Para manter a extensão à mão no navegador, clique no menu de extensões do Chrome e fixe AlivePlayer na barra.

### Colocar na gaveta de apps do Chromebook

Extensões do Chrome não entram no launcher do ChromeOS — nem instaladas, nem carregadas em modo desenvolvedor. A gaveta lista sites instalados como app, apps Android e apps Linux. Para ter o AlivePlayer lá, instale a versão web como app:

1. Rode `npm run demo` e abra `http://localhost:8000`, ou abra o endereço HTTPS onde o player está publicado. A tela aberta em `chrome-extension://` não pode ser instalada como app.
2. No menu do Chrome, escolha **Instalar AlivePlayer**; se a opção não aparecer, use **Transmitir, salvar e compartilhar** → **Instalar página como app**.
3. Confirme a instalação.
4. Abra o launcher do Chromebook, clique com o botão direito em AlivePlayer e escolha **Fixar na prateleira**.

Os mesmos passos aparecem em **Configurações → Chromebook → Como instalar**, dentro do player. O app instalado tem armazenamento próprio, separado da biblioteca da extensão.

Depois de instalado, o app oferece atalhos no menu de contexto do launcher: **Buscar** abre a biblioteca com a busca em foco, **Adicionar link** abre o formulário de link direto/HLS e **Configurações** abre as preferências.

A versão mínima declarada é Chrome 109. Em versões anteriores ao Chrome 116, a localização da aba já aberta usa um fallback via `storage.session`; a partir da 116, a extensão encontra a página mesmo após reiniciar o navegador.

## Streaming

Cole um link direto em **Link** ou arraste um arquivo `.m3u8` para a página. O player identifica o tipo de mídia, busca metadados quando possível e integra o stream à biblioteca como qualquer outro item. Ao adicionar um link, o Chrome pede autorização de acesso **apenas ao site de origem**; sem ela o stream não é adicionado. A autorização fica salva e pode ser revogada em `chrome://extensions`. Streams adicionados antes de uma atualização que trouxe as permissões por site podem precisar ser removidos e adicionados de novo para conceder o acesso.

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

- **Retomar de onde parou:** restaura a posição da última mídia. O progresso continua sendo registrado para o histórico mesmo com a opção desligada.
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

Abra o botão de letra no player para ver a letra da mídia atual. Letras podem vir embutidas nos metadados, de arquivos `.lrc`/`.txt` importados junto com a música ou ser adicionadas no editor. Quando não houver letra local, **Buscar na internet** abre uma pesquisa com o título e o artista; essa consulta só é enviada ao Google após o clique e a letra não é baixada nem salva automaticamente. Para letras próprias ou de domínio público, **Traduzir letra** abre o Google Tradutor com destino em português; o texto só é enviado ao Google quando o botão é acionado, e a troca de idiomas permite voltar ao original. Arquivos LRC com timestamps acompanham a reprodução e permitem avançar ao clicar numa linha. O estilo escolhido — **Limpa**, **Karaokê** ou **Palco** — fica salvo nas preferências locais.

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
- **`chrome.storage.local`:** preferências (`ap:settings`), última mídia (`ap:state`) e progresso por arquivo (`ap:progress:*`), gravado a cada 15 s e ao pausar, independentemente da opção de retomada.
- **Cache do app (PWA):** o service worker guarda somente os arquivos da interface (`player.html`, scripts, estilos, ícones e hls.js). Segmentos de mídia, streams e requisições `Range` não são interceptados nem cacheados.
- **`chrome.storage.session`:** id da aba do player, usado como fallback para reabrir a mesma aba.
- **Migração:** biblioteca de `musicplay.tracks` e chaves `mp:*` são importadas automaticamente para os novos nomes na primeira execução.
- **Permissões:** `storage` e `unlimitedStorage`. O acesso HTTP/HTTPS é opcional e pedido por site no momento em que você adiciona um link ou stream; não há acesso amplo a todos os sites, `tabs`, scripts de conteúdo nem coleta de dados.
- A exclusão de uma mídia importada remove seu blob do IndexedDB; para uma mídia vinculada, remove apenas a referência. Desvincular ou limpar a biblioteca não apaga os arquivos originais. A limpeza também revoga capas e miniaturas em memória.

## Estrutura

```
manifest.json         configuração da extensão
manifest.webmanifest  manifesto do app instalável: ícones, atalhos e modo independente
sw.js                 cache do app shell para o app instalado
background.js         abre/foca a aba do player
player.html           estrutura da interface
player.css            estilos, área de vídeo e responsividade
core.js               fila e aleatório, ordenação/busca, dedupe e preferências
metadata.js           parser de tags de mídia (sem dependências)
lyrics.js             parser de letras simples e LRC sincronizadas
player.js             IndexedDB, importação, streaming, persistência e atalhos
icons/                ícones da extensão e do app (16 a 512, com variante maskable)
vendor/hls.min.js     motor HLS hls.js 1.7.4
vendor/hls.LICENSE    licença do hls.js
dev/                  servidor, shim e empacotador para desenvolvimento
tests/                testes dos parsers e da lógica de fila, dedupe e preferências
```

## Desenvolvimento

Requer Node.js 18+ para testes, demonstração e empacotamento:

```bash
npm test
```

Os testes constroem arquivos de mídia em memória para validar os metadados, verificam a leitura de letras simples e LRC e cobrem a lógica pura de `core.js`: ordenação e busca, avanço/retrocesso na fila, aleatório sem repetir itens, deduplicação por fingerprint e validação de preferências. Não é necessário instalar dependências.

### Testar no navegador sem instalar a extensão

```bash
npm run demo
```

Abra `http://localhost:8000`. O servidor injeta `dev/web-shim.js`, que implementa `chrome.storage.local` sobre `localStorage`, permitindo testar importação, reprodução, miniaturas, fila, streaming e retomada. Nesse modo o service worker e o controle de aba única da extensão não são usados.

### Empacotar para distribuição

```bash
npm run package
```

Gera `AlivePlayer-<versão>.zip` a partir do `manifest.json`, com apenas os arquivos da extensão. `dev/`, `tests/`, `.git`, `node_modules` e zips antigos ficam de fora. O empacotador usa somente `zlib` do Node, sem dependências externas.

### Instalar como aplicativo no Chrome OS

Uma extensão não pode criar um ícone na gaveta de aplicativos do Chrome OS. Para ter um ícone real no launcher, hospede o projeto em HTTPS e abra a URL em `/`, ou use o servidor de demonstração em `localhost`, e siga os passos de [Colocar na gaveta de apps do Chromebook](#colocar-na-gaveta-de-apps-do-chromebook).

O manifesto PWA declara ícones de 192×192 e 512×512, além de uma variante *maskable* para o launcher, e o botão **Instalar app** em **Configurações** só dispara o prompt automático quando o Chrome considera o site instalável; sem o prompt, ele abre o guia com os passos do menu do Chrome.

O ChromeOS exige essa confirmação manual; um site não pode fixar a si próprio na prateleira. O aplicativo instalado usa o mesmo player em modo PWA independente, com armazenamento próprio no navegador.

No GitHub Codespaces, use a porta `8000` encaminhada pelo editor ou o endereço `https://<nome-do-codespace>-8000.app.github.dev`.

## Limitações conhecidas

- DASH (`.mpd`) e conteúdos protegidos por DRM não são suportados.
- Em HLS ao vivo, o seek fica desativado e o progresso não é salvo; a reprodução recomeça ao reabrir o item.
- A qualidade máxima de HLS depende do que o manifesto oferece e do suporte do Chrome aos codecs da variante.
- A lista é renderizada inteira; bibliotecas com milhares de itens podem ficar pesadas.
- A importação é sequencial e valida um arquivo por vez (há botão de cancelar).
- Pastas vinculadas dependem da API File System Access do Chrome e da permissão de leitura concedida pelo usuário; alterações só aparecem após atualizar a pasta.
- O dedupe usa SHA-256 do conteúdo até 24 MB. Acima disso o fingerprint é nome + tamanho e apenas os primeiros 4 MB são lidos: tags no início (MP3, FLAC, OGG, WAV) continuam disponíveis, mas metadados de MP4 com `moov` no final podem não ser encontrados. Itens grandes já importados continuam sendo reconhecidos por nome + tamanho.
- Metadados de vídeo são lidos em MP4/M4V; WebM usa o nome do arquivo e OGV depende dos comentários Vorbis/Opus presentes no contêiner.
- A miniatura de vídeos sem capa é extraída de um quadro próximo de 15% da duração; se o navegador não conseguir decodificar o quadro, usa-se a arte gerada.
- A tela cheia e o picture-in-picture usam os recursos do Chrome; em tela cheia, os controles nativos substituem os personalizados.
- Duas abas abertas manualmente não sincronizam o estado em tempo real; o botão da extensão sempre reutiliza a primeira aba encontrada.
- Tags em OGG só são lidas quando o pacote de comentários está nas primeiras 64 páginas (até 24 MB por pacote).

## Licença

Apache 2.0. Consulte [LICENSE](LICENSE). O motor HLS vendorizado mantém sua própria licença em [vendor/hls.LICENSE](vendor/hls.LICENSE).
