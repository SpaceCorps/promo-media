#!/usr/bin/env node
// Renders a project to a finished video: node render.mjs projects/NAME.json [OUT.mp4] [--still 1.5,4,9] [--from 0 --to 5]
// Pictures are drawn by engine.js in headless Chrome, frame by frame, so nothing is dropped however slow the machine is.
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, extname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const words = process.argv.slice(2);
const option = (name) => {
  const at = words.indexOf(`--${name}`);
  return at < 0 ? undefined : words.splice(at, 2)[1];
};
const stills = option("still")?.split(",").map(Number);
const from = Number(option("from") ?? 0);
const to = option("to");
const [file, target] = words;
if (!file) {
  console.error("usage: node render.mjs PROJECT.json [OUT.mp4] [--still 1.5,4,9] [--from S] [--to S]");
  process.exit(2);
}

require("./engine.js");
const Reel = globalThis.Reel;
const project = JSON.parse(readFileSync(file, "utf8"));
const base = dirname(resolve(file));
const pathOf = (src) => resolve(base, project.media[src]);
const run = (program, args) => execFileSync(program, args, { maxBuffer: 1 << 28 }).toString();
const isImage = (path) => /\.(png|jpe?g|webp)$/i.test(path);

const lengths = {};
for (const src of new Set(project.clips.map((c) => c.src))) {
  if (!project.media[src]) continue;
  if (!existsSync(pathOf(src))) throw new Error(`${src}: there is no ${pathOf(src)}`);
  lengths[src] = isImage(pathOf(src)) ? Infinity
    : Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", pathOf(src)]));
}
const wrong = Reel.check(project, lengths);
if (wrong.length) {
  console.error(wrong.join("\n"));
  process.exit(1);
}

const total = Reel.duration(project);
const end = Math.min(total, to ? Number(to) : total);
const times = stills ?? Array.from({ length: Math.round((end - from) * project.fps) }, (_, i) => from + i / project.fps);

// Every film is taken apart into the pictures that are needed, so each frame is exact.
const scratch = mkdtempSync(join(tmpdir(), "reel-"));
const RATE = project.sourceFps || 60;
const wanted = {};
for (const t of times) {
  const now = Reel.clipAt(project, t);
  (wanted[now.clip.src] ||= []).push(now.source);
}
for (const [src, seconds] of Object.entries(wanted)) {
  const folder = join(scratch, src);
  mkdirSync(folder, { recursive: true });
  if (isImage(pathOf(src))) continue;
  const [a, b] = [Math.max(0, Math.min(...seconds) - 0.1), Math.max(...seconds) + 0.1];
  wanted[src].start = a;
  const made = spawnSync("ffmpeg", ["-v", "error", "-ss", String(a), "-t", String(b - a), "-i", pathOf(src),
    "-vf", `fps=${RATE}`, "-q:v", "2", join(folder, "%05d.jpg")], { stdio: "inherit" });
  if (made.status) throw new Error(`ffmpeg could not read ${src}`);
  wanted[src].count = run("ls", [folder]).split("\n").filter(Boolean).length;
}
const pictureUrl = (src, second) => {
  if (isImage(pathOf(src))) return `/media/${encodeURIComponent(src)}`;
  const { start, count } = wanted[src];
  const n = Math.min(count, Math.max(1, Math.floor((second - start) * RATE + 1e-3) + 1));
  return `/frame/${encodeURIComponent(src)}/${String(n).padStart(5, "0")}.jpg`;
};

const TYPES = { ".js": "text/javascript", ".html": "text/html", ".woff2": "font/woff2", ".jpg": "image/jpeg", ".png": "image/png" };
const fontFaces = () => {
  const faces = [["Anton", 400, "anton.woff2"], ["Inter", 600, "inter-600.woff2"], ["Inter", 800, "inter-800.woff2"]]
    .map(([family, weight, name]) => [family, weight, `/fonts/${name}`]);
  for (const f of project.fonts || []) faces.push([f.family, f.weight || 400, `/own/${encodeURIComponent(f.src)}`]);
  return faces.map(([f, w, u]) => `@font-face{font-family:"${f}";font-weight:${w};src:url("${u}")}`).join("");
};
const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, "http://x").pathname);
  const [, kind, ...rest] = path.split("/");
  let found;
  if (path === "/") {
    response.setHeader("content-type", "text/html");
    return response.end(`<!doctype html><meta charset=utf-8><style>${fontFaces()}</style><canvas></canvas><script src="/engine.js"></script>`);
  }
  if (path === "/engine.js") found = join(here, "engine.js");
  if (kind === "fonts") found = join(here, "fonts", basename(path));
  if (kind === "own") found = resolve(base, rest.join("/"));
  if (kind === "frame") found = join(scratch, rest[0], basename(path));
  if (kind === "media" && project.media[rest[0]]) found = pathOf(rest[0]);
  if (!found || !existsSync(found) || !statSync(found).isFile()) return response.writeHead(404).end();
  response.setHeader("content-type", TYPES[extname(found)] || "application/octet-stream");
  createReadStream(found).pipe(response);
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));

const { chromium } = require("playwright");
/** How many dB bring it to -14 LUFS, as loud as the apps play everything else; quiet parts stay quiet. */
function louder(samples) {
  const said = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-f", "s16le", "-ar", "48000", "-ac", "2", "-i", samples, "-af", "ebur128", "-f", "null", "-"]);
  const loud = Number(String(said.stderr).match(/I:\s+(-?[\d.]+) LUFS(?![\s\S]*I:)/)?.[1]);
  return loud > -60 ? -14 - loud : 0;
}

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error(String(e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.evaluate(async (project) => {
    window.project = project;
    const canvas = document.querySelector("canvas");
    [canvas.width, canvas.height] = project.size;
    window.ctx = canvas.getContext("2d");
    for (const face of document.fonts) await face.load();
    window.frame = async (t, url) => {
      const image = new Image();
      image.src = url;
      await image.decode();
      Reel.draw(ctx, project, t, () => image);
      return canvas.toDataURL("image/jpeg", 0.95).slice(23);
    };
  }, project);
  const picture = async (t) => {
    const now = Reel.clipAt(project, t);
    return Buffer.from(await page.evaluate(([t, url]) => frame(t, url), [t, pictureUrl(now.clip.src, now.source)]), "base64");
  };

  if (stills) {
    const stem = target?.replace(/\.\w+$/, "") || basename(file, ".json");
    for (const t of stills) {
      writeFileSync(`${stem}-${t.toFixed(2)}.jpg`, await picture(t));
      console.log(`${stem}-${t.toFixed(2)}.jpg`);
    }
  } else {
    const result = target || `${basename(file, ".json")}.mp4`;
    // The same mixer as in the editor, but faster than real time.
    const sound = join(scratch, "sound.wav");
    const used = [...(project.sounds || []), ...(project.music?.src ? [project.music] : [])].map((s) => s.src);
    const wav = await page.evaluate(async ([used, from, end]) => {
      const rate = 48000;
      const audio = new OfflineAudioContext(2, Math.ceil((end - from) * rate), rate);
      const buffers = {};
      for (const src of new Set(used)) {
        const bytes = await (await fetch(`/media/${encodeURIComponent(src)}`)).arrayBuffer();
        buffers[src] = await audio.decodeAudioData(bytes);
      }
      Reel.schedule(audio, audio.destination, project, buffers, from, 0);
      const mixed = await audio.startRendering();
      const [l, r] = [mixed.getChannelData(0), mixed.getChannelData(1)];
      const samples = new Int16Array(l.length * 2);
      for (let i = 0; i < l.length; i++) {
        samples[2 * i] = Math.max(-1, Math.min(1, l[i])) * 32767;
        samples[2 * i + 1] = Math.max(-1, Math.min(1, r[i])) * 32767;
      }
      const reader = new FileReader();
      return new Promise((done) => {
        reader.onload = () => done(reader.result.split(",")[1]);
        reader.readAsDataURL(new Blob([samples.buffer]));
      });
    }, [used, from, end]);
    writeFileSync(sound, Buffer.from(wav, "base64"));
    const video = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-c:v", "mjpeg", "-r", String(project.fps), "-i", "-",
      "-f", "s16le", "-ar", "48000", "-ac", "2", "-i", sound,
      "-vf", "scale=in_range=full:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "19",
      "-maxrate", "14M", "-bufsize", "20M", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
      "-af", `volume=${louder(sound)}dB,aresample=192000,alimiter=limit=0.75:attack=1:level=false,aresample=48000`, "-c:a", "aac", "-b:a", "256k", "-ar", "48000",
      "-movflags", "+faststart", "-shortest", result], { stdio: ["pipe", "inherit", "inherit"] });
    const finished = new Promise((done) => video.on("close", done));
    for (const [i, t] of times.entries()) {
      if (!video.stdin.write(await picture(t))) await new Promise((r) => video.stdin.once("drain", r));
      if (i % 60 === 0) process.stderr.write(`\r${i}/${times.length}`);
    }
    video.stdin.end();
    if (await finished) throw new Error("ffmpeg could not write the video");
    console.log(`\r${result}: ${(times.length / project.fps).toFixed(1)} s, ${(statSync(result).size / 1e6).toFixed(1)} MB`);
  }
} finally {
  await browser.close();
  server.close();
  rmSync(scratch, { recursive: true, force: true });
}
