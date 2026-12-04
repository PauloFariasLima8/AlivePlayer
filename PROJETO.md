# AlivePlayer

AlivePlayer é uma extensão de player de áudio, vídeo e streams para Google Chrome. É construída com APIs nativas do navegador e Manifest V3, sem processo de compilação e sem dependências de runtime, para que possa ser instalada diretamente como extensão descompactada.

## Objetivo

Reunir músicas, vídeos e streams escolhidos pelo usuário em uma biblioteca local, com reprodução, organização e retomada de progresso. O projeto não possui serviço de backend: arquivos, capas, preferências e histórico permanecem no dispositivo. Streams são carregados diretamente da origem indicada pelo usuário.

## Funcionalidades

- Importar arquivos ou pastas, inclusive por arrastar e soltar.
- Vincular pastas locais para acessar arquivos no local original sem copiá-los; a importação tradicional permanece disponível.
- Reproduzir formatos de áudio e vídeo suportados pelo Chrome, respeitando os codecs disponíveis no navegador.
- Adicionar links diretos de mídia e streams HLS, incluindo transmissões ao vivo.
- Mostrar metadados e capas incorporadas, imagens auxiliares e miniaturas de vídeo.
- Pesquisar e ordenar a biblioteca, controlar fila, repetição e reprodução aleatória.
- Salvar a última mídia e o ponto de retomada localmente.
- Exibir letras simples e sincronizadas em LRC, com estilos Limpa, Karaokê e Palco.
- Integrar controles de reprodução à Media Session, teclado e dispositivos compatíveis.
- Oferecer tela cheia, picture-in-picture e preferências de velocidade, qualidade HLS e acessibilidade.

## Arquitetura

- `manifest.json` declara a extensão Manifest V3, permissões e service worker.
- `background.js` abre ou foca a página do player quando o usuário aciona a extensão.
- `player.html` e `player.css` definem a interface responsiva.
- `player.js` coordena a biblioteca, IndexedDB, importação, streaming, reprodução, fila e persistência.
- Pastas vinculadas são guardadas no IndexedDB e podem ser atualizadas manualmente; o navegador pode solicitar autorização novamente.
- `metadata.js` lê metadados e capas de formatos de mídia suportados.
- `lyrics.js` interpreta letras simples e arquivos LRC sincronizados.
- `vendor/` contém hls.js e sua licença para reprodução HLS.
- `dev/` fornece um servidor local e um shim para experimentar o player em um navegador sem instalar a extensão.
- `tests/` contém testes automatizados para os parsers de metadados e letras.

## Armazenamento e privacidade

Os blobs de mídia e as capas são guardados no IndexedDB. Preferências, estado da reprodução e progresso são mantidos em `chrome.storage.local`; a identificação temporária da aba usa `chrome.storage.session`. A extensão não envia dados para servidores do AlivePlayer.

Pastas vinculadas guardam referências File System Access no IndexedDB e leem os arquivos da localização original. A permissão pode ser solicitada novamente pelo Chrome; o app não monitora mudanças em tempo real.

Para streams remotos, o navegador acessa a origem escolhida pelo usuário. CORS, autenticação, URLs expiradas ou codecs não suportados podem impedir a reprodução. O projeto não oferece suporte a DRM, DASH ou extração de mídia de plataformas protegidas.

## Requisitos e execução

- Google Chrome 109 ou superior para a instalação da extensão.
- Node.js 18 ou superior para executar os testes e o servidor de demonstração.

Carregue a pasta do projeto em `chrome://extensions` com o Modo do desenvolvedor ativado. Para validar os parsers, execute:

```bash
npm test
```

Para iniciar a demonstração web local:

```bash
npm run demo
```

O servidor de demonstração não substitui a extensão: nesse modo, APIs de extensão são simuladas no navegador.

## Limitações conhecidas

- A compatibilidade de reprodução depende dos codecs oferecidos pelo Chrome.
- DASH e conteúdos protegidos por DRM não são suportados.
- Streams HLS ao vivo não oferecem busca nem retomada de progresso.
- Bibliotecas grandes podem pesar porque a lista é renderizada inteira.
- A importação de arquivos ocorre sequencialmente.
- A leitura de metadados de arquivos muito grandes é limitada para controlar o uso de memória.

Consulte o [README.md](./README.md) para detalhes de instalação, formatos de metadados, configurações e limitações.
