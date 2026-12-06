# AlivePlayer

AlivePlayer é uma extensão de player de áudio, vídeo e streams para Google Chrome. É construída com APIs nativas do navegador e Manifest V3, sem processo de compilação e sem dependências de runtime, para que possa ser instalada diretamente como extensão descompactada.

Versão atual: 1.6.0 (instalação como app no ChromeOS com ícones 192/512 e atalhos, guia de instalação no player e permissões por site).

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
- Instalar como app no ChromeOS, com ícones próprios e atalhos para busca, link e configurações.
- Oferecer tela cheia, picture-in-picture e preferências de velocidade, qualidade HLS e acessibilidade.

## Arquitetura

- `manifest.json` declara a extensão Manifest V3, permissões e service worker.
- `manifest.webmanifest` descreve o app instalável: nome, ícones de 16 a 512 (com variante *maskable*), atalhos de busca, link e configurações, e modo independente.
- `sw.js` mantém o cache do app shell para o app instalado, sem interceptar mídia.
- `icons/` reúne os ícones da extensão e do app, gerados a partir de `icon.svg`.
- `background.js` abre ou foca a página do player quando o usuário aciona a extensão.
- `player.html` e `player.css` definem a interface responsiva.
- `player.js` coordena a biblioteca, IndexedDB, importação, streaming, reprodução e persistência.
- `core.js` concentra a lógica pura: fila e aleatório sem repetição, ordenação e busca, deduplicação por fingerprint e validação de preferências. Sem DOM ou APIs do Chrome, é testável no Node.
- Pastas vinculadas são guardadas no IndexedDB e podem ser atualizadas manualmente; o navegador pode solicitar autorização novamente.
- `metadata.js` lê metadados e capas de formatos de mídia suportados.
- `lyrics.js` interpreta letras simples e arquivos LRC sincronizados.
- `vendor/` contém hls.js e sua licença para reprodução HLS.
- `dev/` fornece um servidor local, um shim para experimentar o player sem instalar a extensão e o empacotador do zip de distribuição.
- `tests/` contém testes automatizados para os parsers de metadados e letras e para a lógica de fila, deduplicação e preferências de `core.js`.

## Armazenamento e privacidade

Os blobs de mídia e as capas são guardados no IndexedDB. Preferências, estado da reprodução e progresso são mantidos em `chrome.storage.local`; a identificação temporária da aba usa `chrome.storage.session`. A extensão não envia dados para servidores do AlivePlayer.

Pastas vinculadas guardam referências File System Access no IndexedDB e leem os arquivos da localização original. A permissão pode ser solicitada novamente pelo Chrome; o app não monitora mudanças em tempo real.

Para streams remotos, o navegador acessa a origem escolhida pelo usuário. O acesso HTTP/HTTPS é uma permissão opcional concedida por site ao adicionar um link, e não uma permissão ampla para todos os sites. CORS, autenticação, URLs expiradas ou codecs não suportados podem impedir a reprodução. O projeto não oferece suporte a DRM, DASH ou extração de mídia de plataformas protegidas.

## Requisitos e execução

- Google Chrome 109 ou superior para a instalação da extensão.
- Node.js 18 ou superior para executar os testes e o servidor de demonstração.

Carregue a pasta do projeto em `chrome://extensions` com o Modo do desenvolvedor ativado. Para validar os parsers e a lógica do player, execute:

```bash
npm test
```

Para iniciar a demonstração web local:

```bash
npm run demo
```

O servidor de demonstração não substitui a extensão: nesse modo, APIs de extensão são simuladas no navegador.

Para gerar o pacote de distribuição sem `dev/` e `tests/`:

```bash
npm run package
```

Para instalar o player como aplicativo no Chrome OS, execute `npm run demo` ou hospede o projeto em HTTPS. Use **Instalar app** nas configurações do player ou, quando o prompt automático não aparecer, **Como instalar**, que abre o passo a passo; o menu do Chrome faz o mesmo. Depois, fixe AlivePlayer manualmente na prateleira pelo launcher: o ChromeOS não permite que o app faça isso por conta própria. O manifesto PWA fornece nome, ícones de 192×192 e 512×512 (com variante *maskable*), atalhos para busca, link e configurações, e modo independente.

## Limitações conhecidas

- A compatibilidade de reprodução depende dos codecs oferecidos pelo Chrome.
- DASH e conteúdos protegidos por DRM não são suportados.
- Streams HLS ao vivo não oferecem busca nem retomada de progresso.
- Bibliotecas grandes podem pesar porque a lista é renderizada inteira.
- A importação de arquivos ocorre sequencialmente.
- Arquivos acima de 24 MB não são lidos inteiros: o dedupe usa nome + tamanho e os metadados vêm apenas dos primeiros 4 MB, o que limita o pico de memória da importação.

Consulte o [README.md](./README.md) para detalhes de instalação, formatos de metadados, configurações e limitações.
