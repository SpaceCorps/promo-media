#!/usr/bin/env node
// Opens a project in the editor: node serve.mjs projects/NAME.json [--port 5180]. "Save project" writes the same file.
import { createServer } from "node:http";
import { createReadStream, existsSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const at = process.argv.indexOf("--port");
const port = at > 0 ? Number(process.argv[at + 1]) : 5180;
const file = process.argv[2];
if (!file || !existsSync(file)) {
  console.error("usage: node serve.mjs PROJECT.json [--port 5180]");
  process.exit(2);
}
const base = dirname(resolve(file));
const read = () => JSON.parse(readFileSync(file, "utf8"));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2", ".mp4": "video/mp4",
  ".webm": "video/webm", ".jpg": "image/jpeg", ".png": "image/png", ".ogg": "audio/ogg", ".wav": "audio/wav", ".mp3": "audio/mpeg" };
// The page gets addresses in place of paths; saving turns them back.
const address = (id, path) => `media/${encodeURIComponent(id)}/${encodeURIComponent(basename(path))}`;
const toPage = (project) => ({ ...project,
  media: Object.fromEntries(Object.entries(project.media).map(([id, path]) => [id, address(id, path)])),
  fonts: (project.fonts || []).map((f, i) => ({ ...f, src: `font/${i}/${basename(f.src)}` })) });
function fromPage(project) {
  const old = read();
  const media = Object.fromEntries(Object.entries(project.media).filter(([, v]) => !v.startsWith("blob:")).map(([id, v]) => [id, old.media[id] ?? v]));
  return { ...project, media, fonts: old.fonts };
}
const json = (response, value) => response.setHeader("content-type", "application/json").end(JSON.stringify(value));

createServer(async (request, response) => {
  // Only this page may write: other sites can send requests to localhost too.
  const origin = request.headers.origin;
  if (origin && origin !== `http://${request.headers.host}`) return response.writeHead(403).end();
  if (!/^(127\.0\.0\.1|localhost):\d+$/.test(request.headers.host || "")) return response.writeHead(403).end();
  const path = decodeURIComponent(new URL(request.url, "http://x").pathname);
  const [, kind, id] = path.split("/");
  if (path === "/reels.json") return json(response, { local: true, reels: [{ name: basename(file, ".json"), file: "project.json" }] });
  if (path === "/project.json" && request.method === "PUT") {
    let text = "";
    for await (const part of request) text += part;
    try {
      const project = fromPage(JSON.parse(text));
      writeFileSync(`${file}.new`, `${JSON.stringify(project, null, 1)}\n`);
      renameSync(`${file}.new`, file);
      return response.end("saved");
    } catch (e) { return response.writeHead(400).end(String(e)); }
  }
  if (path === "/project.json") return json(response, toPage(read()));
  let found;
  if (path === "/") found = join(here, "editor.html");
  if (path === "/engine.js") found = join(here, "engine.js");
  if (kind === "vendor") found = join(here, "vendor", basename(path));
  if (kind === "fonts") found = join(here, "fonts", basename(path));
  if (kind === "font") found = resolve(base, read().fonts?.[Number(id)]?.src || "none");
  if (kind === "media") found = resolve(base, read().media[id] || "none");
  if (!found || !existsSync(found) || !statSync(found).isFile()) return response.writeHead(404).end();
  const size = statSync(found).size;
  response.setHeader("content-type", TYPES[extname(found).toLowerCase()] || "application/octet-stream");
  response.setHeader("accept-ranges", "bytes");
  // A browser can only seek in a film whose parts it can ask for.
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range || "");
  if (range) {
    const [from, to] = [Number(range[1]), range[2] ? Math.min(Number(range[2]), size - 1) : size - 1];
    if (from > to) return response.writeHead(416).end();
    response.writeHead(206, { "content-range": `bytes ${from}-${to}/${size}`, "content-length": to - from + 1 });
    return createReadStream(found, { start: from, end: to }).pipe(response);
  }
  response.setHeader("content-length", size);
  createReadStream(found).pipe(response);
}).listen(port, "127.0.0.1", () => console.log(`The editor is at http://127.0.0.1:${port}/`));
