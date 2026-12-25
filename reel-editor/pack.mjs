#!/usr/bin/env node
// Puts the editor and some reels into one folder that any web host can serve: node pack.mjs OUT_FOLDER projects/A.json projects/B.json
// Only the media that a reel uses goes along; films are made smaller, with a key frame every half second so that seeking is quick.
import { spawnSync } from "node:child_process";
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const [out, ...files] = process.argv.slice(2);
if (!files.length) {
  console.error("usage: node pack.mjs OUT_FOLDER PROJECT.json ...");
  process.exit(2);
}
mkdirSync(join(out, "media"), { recursive: true });
copyFileSync(join(here, "editor.html"), join(out, "index.html"));
copyFileSync(join(here, "engine.js"), join(out, "engine.js"));
for (const folder of ["fonts", "vendor"]) cpSync(join(here, folder), join(out, folder), { recursive: true });

const packed = new Map();
function pack(path) {
  if (packed.has(path)) return packed.get(path);
  const stem = basename(path, extname(path));
  const taken = new Set(packed.values());
  const film = /\.(mp4|mov|webm)$/i.test(path);
  const wave = /\.(wav|ogg|flac|m4a)$/i.test(path);
  let name;
  for (let n = 0; !name || taken.has(name); n++) name = `media/${stem}${n || ""}${film ? ".mp4" : wave ? ".mp3" : extname(path)}`;
  if (film || wave) {
    const how = film
      ? ["-an", "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-g", "15", "-pix_fmt", "yuv420p", "-movflags", "+faststart"]
      : ["-b:a", "192k"];
    const made = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", path, ...how, join(out, name)], { stdio: "inherit" });
    if (made.status) throw new Error(`ffmpeg could not read ${path}`);
  } else copyFileSync(path, join(out, name));
  packed.set(path, name);
  return name;
}

const reels = files.map((file) => {
  const project = JSON.parse(readFileSync(file, "utf8"));
  const base = dirname(resolve(file));
  const name = basename(file, ".json");
  const used = new Set([...project.clips, ...(project.sounds || []), project.music].map((x) => x?.src).filter(Boolean));
  project.media = Object.fromEntries(Object.entries(project.media).filter(([id]) => used.has(id)).map(([id, path]) => [id, pack(resolve(base, path))]));
  project.fonts = (project.fonts || []).map((f) => ({ ...f, src: pack(resolve(base, f.src)) }));
  writeFileSync(join(out, `${name}.json`), JSON.stringify(project, null, 1));
  return { name, title: project.title || name, file: `${name}.json` };
});
writeFileSync(join(out, "reels.json"), JSON.stringify({ reels }, null, 1));
console.log(`${out}: ${reels.length} reels, ${packed.size} media files`);
