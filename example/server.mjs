import { createReadStream } from "node:fs";
import { access } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = fileURLToPath(new URL("..", import.meta.url));
const exampleDir = join(rootDir, "example");
const port = Number(process.env.PORT || 3000);
const amapKey = process.env.AMAP_JSAPI_KEY;
const baiduMapAk = process.env.BAIDU_MAP_AK;

if (!amapKey && !baiduMapAk) {
  console.error("Missing AMAP_JSAPI_KEY and BAIDU_MAP_AK. At least one key is required.");
  console.error("Start with `node --env-file=.env example/server.mjs` or export them in your shell.");
  process.exit(1);
}

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8"
};

createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host}`);

  if (url.pathname === "/env.js") {
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
    res.end(`window.__AMAP_JSAPI_KEY__ = ${JSON.stringify(amapKey)};`);
    return;
  }

  if (url.pathname === "/baidu-env.js") {
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8" });
    res.end(`window.__BAIDU_MAP_AK__ = ${JSON.stringify(baiduMapAk)};`);
    return;
  }

  if (url.pathname.startsWith("/dist/")) {
    await serveFile(resolveRequestPath(rootDir, url.pathname), res);
    return;
  }

  const requestPath = url.pathname === "/" ? "/index.html" : url.pathname;
  await serveFile(resolveRequestPath(exampleDir, requestPath), res);
}).listen(port, () => {
  console.log(`Example running at http://localhost:${port}`);
});

function resolveRequestPath(baseDir, requestPath) {
  return join(baseDir, normalize(requestPath).replace(/^([/\\])+/, ""));
}

async function serveFile(filePath, res) {
  try {
    await access(filePath);
    const extension = extname(filePath);
    res.writeHead(200, {
      "Content-Type": contentTypes[extension] || "application/octet-stream"
    });
    createReadStream(filePath).pipe(res);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not Found");
  }
}
