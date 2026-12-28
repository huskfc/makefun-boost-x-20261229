// Entry for boost-x-daily-20261228-2000: validate POSTS.json and copy it out.
// Node 22 stdlib only, deterministic, no network.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const pattern = /^https:\/\/(?:www\.|mobile\.)?(?:x\.com|twitter\.com)\/([A-Za-z0-9_]{1,15})\/status\/(\d+)\/?$/;

function die(msg: string): never {
  console.error("error: " + msg);
  process.exit(1);
}

let data: unknown;
try {
  data = JSON.parse(readFileSync(join(here, "POSTS.json"), "utf8"));
} catch {
  die("POSTS.json missing or not valid JSON");
}
if (typeof data !== "object" || data === null || Array.isArray(data)) die("POSTS.json must be an object");
const posts = (data as { posts?: unknown }).posts;
if (!Array.isArray(posts) || posts.length < 1 || posts.length > 4) die("posts must be an array of 1 to 4 URLs");

const seen = new Set<string>();
let handle = "";
for (const p of posts) {
  if (typeof p !== "string") die("each post must be a string");
  const m = pattern.exec(p.trim());
  if (!m) die("bad X status URL: " + p);
  const who = m[1].toLowerCase();
  if (!handle) handle = who;
  else if (who !== handle) die("all posts must share one handle");
  if (seen.has(m[2])) die("duplicate post id " + m[2]);
  seen.add(m[2]);
}

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "POSTS.json"), JSON.stringify({ posts }, null, 2) + "\n");
console.log(`ok: ${posts.length} posts by @${handle}`);
