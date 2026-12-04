/*
 * Servidor de desenvolvimento para testar o player no navegador sem instalar
 * a extensão. Ele injeta dev/web-shim.js antes de player.js e serve os demais
 * arquivos estáticos do projeto.
 *
 * Uso: npm run demo
 */
"use strict";

const fs = require("fs");
const http = require("http");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.PORT || 8000);
const HOST = process.env.HOST || "0.0.0.0";
const SHIM_TAG = '<script src="/dev/web-shim.js"></script>';
const PLAYER_TAG = '<script src="player.js"></script>';

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8"
};

function send(response, status, body, type = "text/plain; charset=utf-8") {
  response.writeHead(status, {
    "Content-Type": type,
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*"
  });
  response.end(body);
}

function servePlayer(response) {
  let html;
  try {
    html = fs.readFileSync(path.join(ROOT, "player.html"), "utf8");
  } catch {
    send(response, 500, "Não foi possível ler player.html.");
    return;
  }

  if (!html.includes(PLAYER_TAG)) {
    send(response, 500, "player.html não contém o script esperado.");
    return;
  }

  html = html.replace(PLAYER_TAG, `${SHIM_TAG}\n  ${PLAYER_TAG}`);
  send(response, 200, html, MIME_TYPES[".html"]);
}

function resolveStaticPath(pathname) {
  const decoded = decodeURIComponent(pathname);
  const target = path.resolve(ROOT, `.${decoded}`);
  if (target !== ROOT && !target.startsWith(`${ROOT}${path.sep}`)) return null;
  return target;
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  const pathname = url.pathname;

  if (pathname === "/" || pathname === "/index.html" || pathname === "/player.html") {
    servePlayer(response);
    return;
  }

  if (pathname === "/favicon.ico") {
    response.writeHead(204, { "Cache-Control": "no-store" });
    response.end();
    return;
  }

  const filePath = resolveStaticPath(pathname);
  if (!filePath) {
    send(response, 403, "Acesso negado.");
    return;
  }

  fs.stat(filePath, (statError, stat) => {
    if (statError || !stat.isFile()) {
      send(response, 404, "Arquivo não encontrado.");
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    response.writeHead(200, {
      "Content-Type": MIME_TYPES[extension] || "application/octet-stream",
      "Content-Length": stat.size,
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*"
    });

    if (request.method === "HEAD") {
      response.end();
      return;
    }

    const stream = fs.createReadStream(filePath);
    stream.on("error", () => {
      if (!response.headersSent) send(response, 500, "Erro ao ler o arquivo.");
      else response.destroy();
    });
    stream.pipe(response);
  });
});

server.listen(PORT, HOST, () => {
  const localUrl = `http://localhost:${PORT}`;
  console.log(`AlivePlayer em modo demonstração: ${localUrl}`);

  const codespace = process.env.CODESPACE_NAME;
  const domain = process.env.GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN;
  if (codespace && domain) {
    console.log(`Codespaces: https://${codespace}-${PORT}.${domain}`);
  }
});
